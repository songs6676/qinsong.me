"""Only website opts a note in. Its category and featured status are independent."""

import os
from pathlib import Path, PurePosixPath
import re
from typing import NamedTuple

import yaml

# Only opt-in Markdown can reach Quartz. Routing decides placement, never eligibility.
WORKBENCH_CATEGORIES = {"Projects": "Technical", "Reflections": "Reflections"}
FRONTMATTER = re.compile(rb"\A(?:\xef\xbb\xbf)?---[ \t]*\r?\n(.*?)^---[ \t]*\r?$(?:\n)?", re.M | re.S)


class WebsiteEntry(NamedTuple):
    body: bytes
    reference: bool | None
    featured: bool
    journal: bool


def website_entry(data):
    """Read all display options only after confirming the note is public."""
    header = FRONTMATTER.match(data)
    if not header or b"website" not in header[1]:
        return None
    try:
        metadata = yaml.compose(header[1], Loader=yaml.SafeLoader)
    except (yaml.YAMLError, UnicodeError, RecursionError):
        return None
    if not isinstance(metadata, yaml.MappingNode):
        return None

    def checkbox(key):
        values = [v for k, v in metadata.value if k.value == key]
        if len(values) == 1:
            flag = values[0]
            if (isinstance(flag, yaml.ScalarNode) and flag.tag == "tag:yaml.org,2002:bool"
                    and flag.style is None and flag.value.lower() in ("true", "false")):
                return flag.value.lower() == "true"
        return None

    if checkbox("website") is not True:
        return None
    return WebsiteEntry(
        body=data[header.end():],
        reference=checkbox("website_reference"),
        featured=checkbox("featured") is True,
        journal=checkbox("website_journal") is True,
    )


def website_body(data):
    entry = website_entry(data)
    return entry.body if entry is not None else None


def website_category(relative, reference, journal=False, *, source=None):
    # Display folders can change without changing Quartz URLs or translation keys.
    default = PurePosixPath(relative).parent.as_posix()
    if journal:
        return "Journal"
    if reference is True:
        return "References"
    if source:
        for folder in source.parents:
            if folder.parent.name == "Workbench" and folder.name in WORKBENCH_CATEGORIES:
                return WORKBENCH_CATEGORIES[folder.name]
    if default == "Journal" or (reference is False and default == "References"):
        return "Thoughts"
    return default


def website_path(path):
    if any(p.name == "Daily" and p.parent.name == "Journal" for p in path.parents):
        group = "Journal"
    elif path.parent.name == "References":
        group = "References"
    elif path.parent.name == "Thought Experiments":
        group = "Thoughts/Thought Experiments"
    else:
        group = "Thoughts"
    return f"{group}/{path.name}"


def stamp(path):
    stat = path.stat()
    return stat.st_mtime_ns, stat.st_size, stat.st_ino


class WebsiteSelection:
    """Keep only file stamps and opt-in decisions between polls, not a copy of private text."""
    def __init__(self, vault):
        self.vault = vault.resolve(strict=True)
        self.cache = {}

    def scan(self):
        current = {}
        selected = {}
        def fail(error):
            raise error

        for folder, dirs, files in os.walk(self.vault, onerror=fail):
            base = Path(folder)
            dirs[:] = [d for d in dirs if not d.startswith(".") and d != "node_modules"
                       and not (base / d).is_symlink() and not os.path.isjunction(base / d)]
            for name in files:
                if (name.startswith(".") or not name.lower().endswith(".md")
                        or name.lower().endswith(".excalidraw.md") or name.lower() == "agents.md"):
                    continue
                path = base / name
                if path.is_symlink():
                    continue
                token = stamp(path)
                old = self.cache.get(path)
                if old and token == old[0]:
                    include = old[1]
                else:
                    with path.open("rb") as stream:
                        first = stream.readline(256)
                        include = (first.removeprefix(b"\xef\xbb\xbf").rstrip() == b"---"
                                   and website_body(first + stream.read()) is not None)
                current[path] = token, include
                if include:
                    relative = website_path(path)
                    if relative in selected:
                        raise ValueError(f"Duplicate selected filename: {relative}")
                    selected[relative] = path
        self.cache = current
        return selected

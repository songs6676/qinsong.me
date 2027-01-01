"""Use Quartz to build articles and the site index from notes with the website flag enabled."""

import argparse
from collections import defaultdict, deque, namedtuple
from datetime import datetime, timezone
from difflib import SequenceMatcher
from hashlib import sha256
import json
from pathlib import Path, PurePosixPath
import posixpath
import re
import subprocess
from tempfile import TemporaryDirectory
import time
from urllib.parse import quote, unquote, urlsplit, urlunsplit

from bs4 import BeautifulSoup
import bleach
from bleach.css_sanitizer import CSSSanitizer

from site_paths import CONTENT, LIBRARY, OUTPUT, QUARTZ, VAULT
from note_selection import WebsiteSelection, stamp, website_category, website_entry
from note_translations import TRANSLATIONS, english_html, english_notes
from reading_index import reading_index

DIST = LIBRARY
HISTORY = OUTPUT / ".draft-history.json"
# Display categories can change without exposing project paths or breaking old URLs.
VISIBLE_FOLDERS = frozenset({"Thoughts", "Journal", "References"})
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"}
BLOCKS = "h1,h2,h3,h4,h5,h6,p,li,pre,table,blockquote,svg,figure,details,hr"
TAGS = """h1 h2 h3 h4 h5 h6 p br hr a em i strong b s del ins blockquote ol ul
li pre code span div table thead tbody tfoot tr th td details summary sup sub
mark kbd figure figcaption img input section svg g defs path rect line circle
ellipse polygon polyline text tspan marker clipPath title desc""".split()
ATTRS = {
    "*": ["id", "class", "title", "lang", "dir", "aria-label"],
    "a": ["href", "title", "rel", "target"],
    "img": ["src", "alt", "width", "height", "loading", "referrerpolicy"],
    "ol": ["start"], "li": ["value"], "details": ["open"],
    "input": ["type", "checked", "disabled"],
    "th": ["colspan", "rowspan", "align"], "td": ["colspan", "rowspan", "align"],
    "span": ["style"], "pre": ["style"], "code": ["style"],
}
SVG_ATTRIBUTES = """xmlns viewBox width height preserveAspectRatio cx cy r rx ry x y
x1 x2 y1 y2 d points fill fill-rule fill-opacity stroke stroke-width stroke-opacity
stroke-dasharray stroke-linecap stroke-linejoin transform opacity font-family
font-size font-weight text-anchor dominant-baseline dx dy xml:space clip-path
marker-end marker-start markerWidth markerHeight refX refY orient""".split()
for tag in "svg g defs path rect line circle ellipse polygon polyline text tspan marker clipPath".split():
    ATTRS[tag] = SVG_ATTRIBUTES

CLEANER = bleach.Cleaner(
    tags=TAGS, attributes=ATTRS, protocols=("https", "http", "mailto"), strip=True,
    css_sanitizer=CSSSanitizer(allowed_css_properties=("color", "background-color", "font-style", "font-weight")),
)


def iso(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc).isoformat(timespec="seconds")


def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_bytes(data if isinstance(data, bytes) else data.encode("utf-8"))
    temporary.replace(path)


def key_for(slug):
    return sha256(slug.encode("utf-8")).hexdigest()[:24]


def normalized_path(path):
    return unquote(path).replace("\\", "/").removesuffix(".html").strip("/")


def mapped_link(href, slug, aliases):
    try:
        url = urlsplit(href)
    except ValueError:
        return None
    if url.scheme:
        return href if url.scheme.lower() in ("https", "http", "mailto") and not url.username and not url.password else None
    if url.netloc:
        return None
    if url.path:
        path = normalized_path(url.path)
        candidate = (
            path if url.path.startswith("/") else
            posixpath.normpath(posixpath.join(posixpath.dirname(slug), path))
        )
        target = aliases.get(candidate.casefold())
        if target is None:
            return None
    else:
        target = slug
    return "#world/" + quote(target, safe="") + ("/" + quote(unquote(url.fragment), safe="") if url.fragment else "")


def attachment_key(name):
    return re.sub(r"\s+", "-", name.casefold())


def find_local_image(url, attachments, assets):
    if url.scheme or url.netloc:
        return None
    key = attachment_key(PurePosixPath(unquote(url.path)).name)
    candidates = attachments.get(key, [])
    if len(candidates) != 1:
        return None
    path = candidates[0]
    data = path.read_bytes()
    name = sha256(data).hexdigest()[:24] + path.suffix.lower()
    assets[name] = data
    return "./workbench/assets/" + name


def label(page, tag, zh, en):
    tag.clear()
    for lang, value in (("zh", zh), ("en", en)):
        part = page.new_tag("span", lang=lang)
        part.string = value
        tag.append(part)


def read_article(path, slug, aliases, attachments, assets, captions=()):
    page = BeautifulSoup(path.read_text(encoding="utf-8"), "lxml")
    article = page.find("article")
    if article is None:
        raise ValueError(f"Missing article for {slug}")
    # Strip Quartz's link decorations but keep heading IDs and authored links.
    for tag in article.select(
        "script,style,iframe,object,embed,form,.clipboard-button,.excalidraw-controls,.excalidraw-overlays,"
        'a[role="anchor"],a > svg.external-icon'
    ):
        tag.decompose()
    # Quartz leaves an internal link with a raw file name when it cannot
    # resolve a transclusion. Do not let that name or block ID reach the site.
    for link in article.select(".transclude-inner"):
        container = link.find_parent(class_="transclude")
        if container is None:
            continue
        fallback = page.new_tag("span", attrs={"class": "wb-unavailable"})
        label(page, fallback, "此处引用的笔记未收录。", "This note is not available here.")
        container.replace_with(fallback)
    for element in article.select("a[href]"):
        href = mapped_link(element["href"], slug, aliases)
        if href:
            element["href"] = href
            if href.startswith(("https:", "http:")):
                element["rel"] = "noopener noreferrer"
            if "transclude-src" in element.get("class", []):
                label(page, element, "查看原文", "View original")
        elif element.find_parent("svg"):
            # Link titles, labels and arrows may all identify an excluded drawing.
            element.decompose()
        elif element.get_text(strip=True) in captions:
            element.unwrap()
        elif (element.parent.name == "li" and element.parent.parent.name == "ul"
              and len(element.parent.contents) == 1 and "internal" in element.get("class", [])):
            # Omit a bare link to a withdrawn note. Preserve prose and explicit captions.
            element.parent.decompose()
        else:
            fallback = page.new_tag("span", attrs={"class": "wb-unavailable"})
            label(page, fallback, "〔引用未收录〕", "[unavailable reference]")
            element.replace_with(fallback)
    # Without a target Quartz can render an Excalidraw wiki link as plain SVG text.
    for text in article.select("svg text"):
        if not text.find_parent("a") and text.get_text(strip=True).lower().endswith(".excalidraw"):
            text.decompose()
    for svg in article.select("svg"):
        if not svg.find(["text", "path", "rect", "circle", "ellipse", "polygon", "polyline", "line"]):
            svg.decompose()
    for image in article.find_all("img"):
        url = urlsplit(image.get("src", ""))
        src = find_local_image(url, attachments, assets)
        if not src and url.scheme in ("http", "https") and url.hostname and not url.username and not url.password:
            src = urlunsplit(url)
        if not src:
            fallback = page.new_tag("span", attrs={"class": "wb-missing-image"})
            label(page, fallback, "附件未收录", "Attachment unavailable")
            image.replace_with(fallback)
        else:
            image["src"] = src
            image["loading"] = "lazy"
            image["referrerpolicy"] = "no-referrer"
            image.attrs.pop("srcset", None)
    for control in article.find_all("input"):
        if control.get("type") != "checkbox":
            control.decompose()
        else:
            control["disabled"] = ""
    return BeautifulSoup(CLEANER.clean(article.decode_contents()), "html.parser")


def extract_blocks(body):
    result = []
    for element in body.select(BLOCKS):
        # Embedded paragraphs belong to the source note's own history.
        if element.find_parent(class_="transclude"):
            continue
        if element.find_parent(["svg", "pre", "table", "blockquote", "figure", "details"]):
            continue
        if element.name != "li" and element.find_parent("li"):
            continue
        text = re.sub(r"\s+", " ", element.get_text(" ", strip=True))
        fingerprint = sha256((element.name + "\n" + str(element)).encode("utf-8")).hexdigest()
        result.append((element, {"hash": fingerprint, "text": text, "type": element.name}))
    return result


def track_blocks(blocks, previous, observed, source_changed):
    by_hash = defaultdict(deque)
    for index, old in enumerate(previous):
        by_hash[old["hash"]].append(index)
    matches = [by_hash[b["hash"]].popleft() if by_hash[b["hash"]] else None for b in blocks]
    remaining = set(range(len(previous))) - {i for i in matches if i is not None}
    for index, block in enumerate(blocks):
        if matches[index] is not None:
            old = previous[matches[index]]
            block.update(added=old.get("added"), updated=old.get("updated"))
            continue
        # A close text match in the same part of a note is a likely edit.
        best = None
        similarity = .60
        if block["text"]:
            for candidate in sorted(remaining):
                old = previous[candidate]
                if abs(candidate - index) > 3 or old["type"] != block["type"] or not old["text"]:
                    continue
                score = SequenceMatcher(None, old["text"], block["text"], autojunk=False).ratio()
                if score > similarity:
                    best, similarity = candidate, score
        if best is not None:
            remaining.remove(best)
            old = previous[best]
            block.update(added=old.get("added"), updated=observed if source_changed else old.get("updated"))
        else:
            block.update(added=observed if source_changed else None, updated=None)


SourceNote = namedtuple("SourceNote", "stat source_hash featured captions category")


def is_brief(category, body):
    # Use the same length cue in both languages, based only on the visible source.
    if category.split("/")[0] not in {"Technical", "Thoughts", "Reflections"}:
        return False
    length = len("".join(body.get_text().split()))
    return 0 < length <= 140


# Only select a sentence that still exists in the rendered note. These short
# beginnings preserve the chosen lines when paragraphs move.
EXCERPT_STARTS = (
    "但现在有了 AI", "Now that we have AI",
    "一个好的理论", "A good theory",
    "由智能和意识怎样产生", "Wondering how intelligence and consciousness",
)


def featured_excerpt(body, english=False):
    limit = 165 if english else 75
    first = ""
    for paragraph in body.select("p, li"):
        if paragraph.find_parent(["blockquote", "details", "table"]) or paragraph.find(["p", "ul", "ol"]):
            continue
        text = " ".join(paragraph.get_text().split())
        for sentence in re.split(r"(?<=[。！？])\s*|(?<=[.!?])\s+", text):
            if not 10 <= len(sentence) <= limit:
                continue
            if sentence.startswith(EXCERPT_STARTS):
                return sentence
            if not first:
                first = sentence
    return first


def export(source_files, attachments, generated, started):
    old_history = json.loads(HISTORY.read_text(encoding="utf-8")) if HISTORY.exists() else None
    previous = old_history["notes"] if old_history else {}
    index = json.loads((generated / "static/contentIndex.json").read_text(encoding="utf-8")) if source_files else {}
    notes = {slug: item for slug, item in index.items() if item.get("filePath", "").replace("\\", "/") in source_files}
    emitted = {n["filePath"].replace("\\", "/") for n in notes.values()}
    if emitted != source_files.keys():
        raise ValueError(f"Expected {len(source_files)} Workbench files, Quartz exposed {len(emitted)}")
    aliases = {normalized_path(s).casefold(): s for s in notes}
    for slug, item in notes.items():
        aliases.setdefault(normalized_path(item["filePath"]).removesuffix(".md").casefold(), slug)
    public = {}
    translations = english_notes(notes)
    titles = {item["title"]: translations.get(slug, {}).get("title") for slug, item in notes.items()}
    pending = {}
    # Embedded notes can also contain deliberately written link captions.
    captions_by_slug = {s: source_files[n["filePath"].replace("\\", "/")].captions for s, n in notes.items()}
    # Keep timestamp evidence for excluded folders private and recoverable.
    history = {path: record for path, record in previous.items()
               if path.split("/")[0] not in VISIBLE_FOLDERS}
    pages = {}
    assets = {}
    for slug, item in notes.items():
        relative = item["filePath"].replace("\\", "/")
        if relative.split("/")[0] not in VISIBLE_FOLDERS:
            raise ValueError("Unexpected source outside selected folders")
        stat, source_hash, featured, captions, category = source_files[relative]
        for target in item.get("links", []):
            captions = captions.union(captions_by_slug.get(target, ()))
        old = previous.get(relative)
        created = old.get("created") if old else iso(getattr(stat, "st_birthtime", stat.st_ctime))
        body = read_article(generated / (slug + ".html"), slug, aliases, attachments, assets, captions)
        # Paragraph history is private. Only note-level dates go to the site.
        blocks = [info for _, info in extract_blocks(body)]
        source_changed = old_history is not None and (old is None or old.get("sourceHash", source_hash) != source_hash)
        track_blocks(blocks, old["blocks"] if old else [], started, source_changed)
        file_key = key_for(slug)
        page = {"html": str(body)}
        missing = []
        translated = english_html(body, slug, translations, titles, missing=missing)
        if slug not in translations or missing:
            pending[slug] = {"title": item["title"], "needsTitle": slug not in translations,
                             "passages": list(dict.fromkeys(missing))}
        if translated:
            page["htmlEn"] = translated
        pages[file_key + ".json"] = json.dumps(page, ensure_ascii=False)
        history[relative] = {"created": created, "sourceHash": source_hash, "blocks": blocks}
        public[slug] = {
            "title": item["title"], "category": category,
            "related": list(dict.fromkeys(link for link in item.get("links", []) if link in notes and link != slug)),
            "created": created, "modified": iso(stat.st_mtime), "file": file_key,
        }
        if translated:
            public[slug]["titleEn"] = translations[slug]["title"]
        if featured:
            public[slug]["featured"] = True
            if excerpt := featured_excerpt(body):
                public[slug]["excerpt"] = excerpt
            if translated and (excerpt := featured_excerpt(BeautifulSoup(translated, "html.parser"), english=True)):
                public[slug]["excerptEn"] = excerpt
        if is_brief(category, body):
            public[slug]["brief"] = True
    for name, data in assets.items():
        path = DIST / "assets" / name
        if not path.exists():
            atomic_write(path, data)
    for name, data in pages.items():
        atomic_write(DIST / "pages" / name, data)
    atomic_write(DIST / "search.json", reading_index(public, pages))
    atomic_write(DIST / "notes.mjs", "export default " + json.dumps(public, ensure_ascii=False) + ";\n")
    atomic_write(HISTORY, json.dumps({"notes": history}, ensure_ascii=False))
    # Rebuild the list outside the web root so it stays private and drops deselected notes.
    atomic_write(HISTORY.with_name("pending-translations.json"), json.dumps(pending, ensure_ascii=False, indent=2))
    if pending:
        print(f"有 {len(pending)} 篇笔记待翻译，见 output/pending-translations.json", flush=True)
    for directory, active in (("pages", pages), ("assets", assets)):
        for file in (DIST / directory).glob("*"):
            if file.is_file() and file.name not in active and re.fullmatch(r"[0-9a-f]{24}\.[a-z]+", file.name):
                file.unlink()
    print(f"Workbench: {len(public)} notes, {sum(len(history[p]['blocks']) for p in source_files)} content blocks, {len(assets)} local images", flush=True)


def approved_images(folder):
    """Limit attachments to the site image folder so links cannot expose other vault files."""
    if not folder.is_dir() or folder.resolve() != folder:
        return set()
    return {
        path for path in folder.rglob("*")
        if path.suffix.lower() in IMAGE_TYPES and path.is_file() and path.resolve() == path
    }


def build(images, files):
    started = iso(time.time())
    attachments = defaultdict(list)
    for path in images:
        attachments[attachment_key(path.name)].append(path)
    with TemporaryDirectory(prefix="songs-workbench-") as tmp:
        stage = Path(tmp)
        contents = stage / "notes"
        output = stage / "quartz"
        source_files = {}
        for relative, path in files.items():
            stat = path.stat()
            data = path.read_bytes()
            if path.stat().st_mtime_ns != stat.st_mtime_ns:
                raise OSError("Workbench changed while copying, retrying on the next check")
            # The user may have deselected this note since the scan. Recheck before staging.
            entry = website_entry(data)
            if entry is None:
                raise OSError("Website selection changed while copying")
            body = entry.body
            text = body.decode("utf-8")
            captions = set(re.findall(r"\[\[[^\]\n|]+\|([^\]\n]+)\]\]", text))
            captions.update(re.findall(r"(?<!!)\[([^\]\n]+)\]\([^)]+\)", text))
            source_files[relative] = SourceNote(
                stat, sha256(body).hexdigest(), entry.featured, captions,
                website_category(relative, entry.reference, entry.journal, source=path),
            )
            dest = contents / relative
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(body)
        if files:
            subprocess.run(["node", str(QUARTZ / "quartz" / "bootstrap-cli.mjs"),
                            "build", "--directory", str(contents), "--output", str(output)],
                           cwd=QUARTZ, check=True)
        export(source_files, attachments, output, started)


def refresh(assets, website, prior=None):
    selected = website.scan()
    images = approved_images(assets)
    current = {path: stamp(path) for path in [*selected.values(), *images]}
    if TRANSLATIONS.is_file():
        current[TRANSLATIONS] = stamp(TRANSLATIONS)
    if current != prior:
        # Build even an empty selection so removing the last note clears it from the site.
        build(images, selected)
    return current


def watch(assets, website, prior):
    while True:
        time.sleep(4)
        try:
            prior = refresh(assets, website, prior)
        except (OSError, ValueError, subprocess.CalledProcessError) as error:
            print(f"Workbench build deferred: {error}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--watch", action="store_true")
    args = parser.parse_args()
    website = WebsiteSelection(VAULT)
    assets = CONTENT / "Assets"
    prior = refresh(assets, website)
    if args.watch:
        watch(assets, website, prior)


if __name__ == "__main__":
    main()

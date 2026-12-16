"""Translate only selected, sanitized text while preserving links, embeds and anchors."""

from copy import deepcopy
import json
import re
from urllib.parse import unquote

from site_paths import CONTENT, VAULT, OUTPUT

TRANSLATIONS = (CONTENT if VAULT == CONTENT / "example" else OUTPUT) / "notes.en.json"


def english_notes(notes):
    try:
        entries = json.loads(TRANSLATIONS.read_text(encoding="utf-8"))
        selected = {slug: entries[slug] for slug in notes if slug in entries}
        for entry in selected.values():
            if not isinstance(entry["title"], str) or not isinstance(entry["passages"], dict):
                raise ValueError
            if not all(isinstance(value, str) for value in entry["passages"].values()):
                raise ValueError
        return selected
    except FileNotFoundError:
        return {}
    except (KeyError, TypeError, ValueError, OSError):
        # Editing the translation file must never block a note from being withdrawn.
        print("无法读取 notes.en.json，暂用笔记原文。", flush=True)
        return {}


def english_html(body, slug, translations, titles, *, missing=None):
    """Show English only when all passages are translated. Embeds use their source note's translation."""
    complete = slug in translations
    page = deepcopy(body)
    # These controls already contain both languages.
    for label in page.select(".wb-unavailable > [lang=zh], .wb-missing-image > [lang=zh], .transclude-src > [lang=zh]"):
        label.decompose()
    for node in page.find_all(string=True):
        source = node.strip()
        if not source:
            continue
        owner = slug
        embed = node.find_parent(class_="transclude")
        if embed:
            link = embed.select_one(":scope > a.transclude-src")
            if not link or not link.get("href", "").startswith("#world/"):
                complete = False
                continue
            owner = unquote(link["href"].split("/")[1])
            if owner not in translations:
                complete = False
                continue
        value = translations[owner]["passages"].get(source) if owner in translations else None
        is_title = node.parent.name in ("a", "h1") and source in titles
        if not value and is_title:
            value = titles.get(source)
        if not value:
            if re.search(r"[\u3400-\u9fff]", source):
                complete = False
                if missing is not None and owner == slug and not is_title:
                    missing.append(source)
            continue
        # Text nodes only. Translations cannot introduce new links or markup.
        parts = []
        for line in value.split("\n"):
            if parts:
                parts.append(page.new_tag("br"))
            parts.append(line)
        node.replace_with(*parts)
    return str(page) if complete else None

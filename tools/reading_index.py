"""Extract searchable passages and direct citations from the selected, sanitized pages."""

import json
from urllib.parse import unquote

from bs4 import BeautifulSoup


# The reader resolves these ordinals before hiding any blank journal sections.
BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,pre,td,th,figcaption,summary"
SKIP = "svg,script,style,[hidden],.wb-unavailable,.wb-missing-image,.transclude-src"


def passages(html, targets, journal):
    doc = BeautifulSoup(html, "html.parser")
    blocks = doc.select(BLOCKS)
    for tag in doc.select(SKIP):
        tag.decompose()
    if journal:
        heading = doc.select_one(".markdown-preview-view > h1#journal:first-child")
        if heading and heading.get_text(strip=True) == "Journal":
            heading.decompose()
        for heading in doc.select("h1#what-made-my-day, h1#well-being"):
            items = heading.find_next_sibling()
            if not items or items.name != "ul" or items.get_text(strip=True) or items.find("img"):
                continue
            following = items.find_next_sibling()
            if not following or following.name == "h1":
                heading.decompose()
    text, links = {}, {}
    # Work from the inside out. A list item's own sentence excludes its nested list.
    for number, block in reversed(list(enumerate(blocks))):
        if not block.parent:
            continue
        line = " ".join(block.get_text().split())
        if line:
            text[number] = line
            for link in block.select('a[href^="#world/"]'):
                target = targets.get(unquote(link["href"].split("/")[1]))
                label = " ".join(link.get_text().split())
                if not target or not label or link.find_parent(class_="transclude"):
                    continue
                # A bare link provides a destination but no quotation.
                if target not in links or line != label:
                    links[target] = [number, label]
        block.extract()
    return {"text": dict(sorted(text.items())), "links": links}


def reading_index(notes, pages):
    index = {}
    for note in notes.values():
        page = json.loads(pages[note["file"] + ".json"])
        targets = {slug: notes[slug]["file"] for slug in note["related"] if slug in notes}
        record = {"modified": note["modified"]}
        for lang, field in (("zh", "html"), ("en", "htmlEn")):
            if page.get(field):
                record[lang] = passages(page[field], targets, note["category"] == "Journal")
        index[note["file"]] = record
    return json.dumps(index, ensure_ascii=False, separators=(",", ":"))

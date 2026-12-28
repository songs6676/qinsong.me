"""Build the home page from two Obsidian notes. Start with introduction()."""

from html import escape
import json
from pathlib import Path
import re
from urllib.parse import quote

from markdown_it import MarkdownIt
from markdown_it.tree import SyntaxTreeNode

from site_paths import WORKBENCH

ABOUT_SOURCES = {
    "zh": Path("Projects/qinsong.me/关于我.md"),
    "en": Path("Projects/qinsong.me/About.md"),
}

# Inline highlights can open effects even when no note is linked.
TOPICS = (
    "Develop my own system for understanding the world",
    "Understand and create intelligence",
    "Build my own computer from scratch",
    "objective", "subjective consciousness", "emergence",
    "Do what you enjoy", "Abstraction and encapsulation", "First-principles thinking",
    "Meditation", "Being content with and grateful for what we have",
    "Sports & exercise", "Simplicity & clarity",
)
TOPIC_LINKS = {
    "develop my own system for understanding the world": "thoughts/学习的方法",
    "understand and create intelligence": "thoughts/智能和意识",
    "build my own computer from scratch": "thoughts/ai-对于计算机抽象层级与计算架构的重构",
    "subjective consciousness": "thoughts/自由意志、感觉与意识",
    "emergence": "thoughts/自然选择、演化与涌现",
    "being content with and grateful for what we have": "thoughts/关于快乐、幸福和欲望",
}
ALIASES = {
    "objectively": "objective",
    "the world exists independently of us": "objective",
    "intelligence and consciousness": "subjective consciousness",
    "contentment & gratitude": "being content with and grateful for what we have",
    "sports and exercise": "sports & exercise",
    "simplicity and clarity": "simplicity & clarity",
}
ZH_TERMS = {
    "构建一套我真正相信的知识体系": "develop my own system for understanding the world",
    "理解并创造智能": "understand and create intelligence",
    "从最底层搭建自己的计算机": "build my own computer from scratch",
    "客观存在": "objective",
    "主观意识": "subjective consciousness",
    "涌现": "emergence",
    "做自己觉得有趣的事": "do what you enjoy",
    "做自己喜欢的事": "do what you enjoy",
    "抽象和封装": "abstraction and encapsulation",
    "第一性原理": "first-principles thinking",
    "从第一性原理出发想问题": "first-principles thinking",
    "冥想": "meditation",
    "知足和感恩": "being content with and grateful for what we have",
    "运动锻炼": "sports & exercise",
    "运动": "sports & exercise",
    "简洁直观": "simplicity & clarity",
    "简单、清楚": "simplicity & clarity",
}
HIGHLIGHT = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, [*TOPICS, *ALIASES])) + r")(?!\w)", re.I)
# Chinese terms can appear without spaces. Match the longest term first
# so a shorter prefix cannot hide the rest of a label.
ZH_HIGHLIGHT = re.compile("|".join(map(re.escape, sorted(ZH_TERMS, key=len, reverse=True))))
EFFECTS = {"meditation", "emergence"}
WORK_TOPICS = {
    "objective": "perception",
    "subjective consciousness": "consciousness", "meditation": "meditation",
}
WIKI = re.compile(r"(!?)\[\[([^\]\n]+)\]\]")
BOLD = re.compile(r"\*\*(.+?)\*\*")
CHAT_WORD = {"en": re.compile(r"\bchat\b", re.I), "zh": re.compile("交流")}


def introduction(root, notes, expanded=False):
    """Load each language separately so a missing introduction affects only that language."""
    outlines = {}
    missing = []
    for language in ABOUT_SOURCES:
        try:
            source = read_about(language, root)
            outlines[language] = outline_parts(source, notes, language)
        except (OSError, ValueError):
            message = "简介暂时无法加载。" if language == "zh" else "Introduction unavailable."
            missing.append(f'<div class="intro-{language}"><p>{message}</p></div>')

    content = render_about(outlines, expanded) if outlines else ""
    return content + "".join(missing)


def read_about(language, root=WORKBENCH):
    path = root / ABOUT_SOURCES[language]
    if path.resolve(strict=True) != path or not path.is_file():
        raise ValueError("Unexpected About source")
    return path.read_text(encoding="utf-8-sig")


def note_lookup(notes):
    """Resolve only unambiguous names present in the existing site manifest."""
    lookup = {}
    for slug, note in notes.items():
        title, category = note["title"], note["category"]
        for name in (slug, title, category + "/" + title, slug.rsplit("/", 1)[-1]):
            key = name.casefold()
            if lookup.setdefault(key, slug) != slug:
                lookup[key] = None
    return lookup


def split_explanation(text):
    # Only a final, balanced parenthesis is an explanation. Keep inner pairs
    # such as "(... (Euclid’s *Elements* ...) ...)" intact.
    if text.endswith((")", "）")):
        closing = text[-1]
        opening = "(" if closing == ")" else "（"
        depth = 0
        for i in range(len(text) - 1, -1, -1):
            if text[i] == closing:
                depth += 1
            elif text[i] == opening:
                depth -= 1
                if depth == 0 and i and (opening == "（" or text[i - 1].isspace()):
                    return text[:i].rstrip(), text[i + 1:-1].strip()
    return text, ""


def entries(parent):
    for group in parent.children:
        if group.type in ("bullet_list", "ordered_list"):
            yield from group.children


def item_text(item):
    return " ".join(child.content.strip() for p in item.children if p.type == "paragraph"
                    for child in p.children if child.type == "inline").strip()


def render_topic(item, md, lookup, notes, language):
    targets = []

    def take_link(match):
        if not match[1]:
            name = re.split(r"[|#]", match[2], maxsplit=1)[0].strip()
            name = name.replace("\\", "/").strip("/").casefold().removeprefix("workbench/")
            targets.append(lookup.get(name.removesuffix(".md")))
        return ""

    text = WIKI.sub(take_link, item_text(item)).strip()
    for nested in entries(item):
        WIKI.sub(take_link, item_text(nested))
    if not text:
        return ""
    label, detail = split_explanation(text)
    # Prefer an author's **highlight** over the original sentence highlights.
    match = BOLD.search(label)
    if not match and language == "zh":
        match = ZH_HIGHLIGHT.search(label)
    if not match:
        match = HIGHLIGHT.search(label)
    before = after = ""
    phrase = label
    if match:
        before, after = label[:match.start()], label[match.end():]
        phrase = match[1] if match.re == BOLD else match[0]
    key = ZH_TERMS.get(phrase, phrase.casefold())
    key = ALIASES.get(key, key)
    if not targets:
        targets.append(TOPIC_LINKS.get(key))
    links = list(dict.fromkeys(slug for slug in targets if slug in notes))
    work_topic = WORK_TOPICS.get(key)
    # The work key identifies the card, but these two beliefs are complete claims.
    if work_topic in ("perception", "consciousness"):
        phrase = before + phrase + after
        before = after = ""
    if links or key in EFFECTS or work_topic:
        detail = re.sub(r"\s*Related notes?\.?$", "", detail, flags=re.I).strip()
    # Swarm interactions are part of About even when the associated note is private.
    if not links and not detail and key not in EFFECTS and not work_topic:
        return f"<li>{md.renderInline(label)}</li>"

    # Keep the swarm button and the way into the article separate on touch screens.
    article = ""
    if key == "emergence" and len(links) == 1:
        slug = links.pop()
        note = notes[slug]
        title = note.get("titleEn") if language == "en" else None
        article = (f'<a class="topic-article" href="#world/{quote(slug, safe="")}">'
                   f'{escape(title or note["title"])}</a>')

    attrs = ""
    if links:
        attrs += f' data-notes="{escape(json.dumps(links, ensure_ascii=False))}"'
    if key in EFFECTS:
        attrs += f' data-swarm="{key}"'
    if work_topic:
        attrs += f' data-works="{work_topic}"'
    return (f'<li>{md.renderInline(before)}<button type="button"{attrs}>'
            f'{md.renderInline(phrase)}</button>{md.renderInline(after)}'
            f'<span class="explanation">{md.renderInline(detail)}</span>{article}</li>')


def outline_parts(source, notes, language):
    """Render the outline and its closing paragraph without following vault links."""
    source = source.replace("\r\n", "\n")
    if source.startswith("---\n"):
        source = re.sub(r"\A---\n.*?(?:^---[ \t]*$|\Z)", "", source, count=1, flags=re.S | re.M)
    source = re.sub(r"%%.*?(?:%%|\Z)|<!--.*?(?:-->|\Z)", "", source, flags=re.S)
    md = MarkdownIt("commonmark", {"html": False}).disable(["link", "image", "autolink"])
    outline = SyntaxTreeNode(md.parse(source))
    lookup = note_lookup(notes)
    lang_class = f"intro-{language}"
    hello, groups = [], []
    chat_added = False
    for item in entries(outline):
        text = WIKI.sub("", item_text(item)).strip()
        children = list(entries(item))
        if not text:
            continue
        if not children:
            if not groups:
                if not hello:
                    text = re.sub(r"(?<!\*)\bsong\b(?!\*)", "**song**", text, count=1)
                greeting = md.renderInline(text)
                # The invitation can follow several lines of introduction.
                if hello and not chat_added:
                    greeting, chat_added = CHAT_WORD[language].subn(
                        r'<button type="button" class="chat-trigger" popovertarget="chat-links">\g<0></button>',
                        greeting, count=1)
                hello.append(f'<li class="{lang_class}">{greeting}</li>')
            continue
        heading = BOLD.sub(r"\1", text)
        kind = "interests" if heading.casefold() in ("what i like", "我喜欢", "我喜欢的事") else "beliefs"
        rows = "".join(render_topic(child, md, lookup, notes, language) for child in children)
        if rows:
            groups.append(f'<h2 class="{lang_class}">{md.renderInline(heading)}</h2>'
                          f'<ul class="{kind} {lang_class}">{rows}</ul>')
    if not hello and not groups:
        raise ValueError("About contains no list items")
    # Keep a standalone closing paragraph directly after the list. Do not
    # collect arbitrary prose elsewhere in the document or pull in embeds.
    tail = outline.children[-2:]
    if (len(tail) == 2 and tail[0].type in ("bullet_list", "ordered_list")
            and tail[1].type == "paragraph"):
        closing = WIKI.sub("", tail[1].children[0].content).strip()
        if closing:
            groups.append(f'<p class="about-closing {lang_class}">{md.renderInline(closing)}</p>')
    return "".join(hello), "".join(groups)


def render_about(outlines, expanded=False):
    # Both languages share a single interactive region and particle response.
    wrapper = "about-outline" if len(outlines) == 2 else "intro-" + next(iter(outlines))
    hello = "".join(greeting for greeting, _ in outlines.values())
    groups = "".join(topics for _, topics in outlines.values())
    mode = ' class="expanded"' if expanded else ""
    return (f'<div class="{wrapper}"><ul id="about-hello">{hello}</ul>'
            f'<div id="about-topics"{mode}>{groups}</div></div>')

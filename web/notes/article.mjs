import { bilingual, localize, t, dateText } from "../language.mjs";
import { journalDate, readingTitle } from "./note-tree.mjs";
import { blocks, omitted, parsePassage } from "./passages.mjs";

export function noteTitle(note) {
  return readingTitle(note, t(note.title, note.titleEn ?? note.title));
}

export function bindNoteTitle(element, note, suffix = "") {
  return localize(element, (el) => {
    el.textContent = noteTitle(note) + suffix;
  });
}

function translationCredit() {
  const line = document.createElement("small");
  line.className = "translation-credit";
  line.lang = "en";
  line.textContent = "Translated by GPT, because translating all of this into English myself would be a lot of work...";
  return line;
}

// The preview can be pinned while switching languages. Only the full article owns anchor IDs.
export function renderNotePreview(container, data) {
  const content = document.createElement("div");
  container.replaceChildren(content);
  localize(content, (el) => {
    const translated = data.htmlEn && document.documentElement.lang === "en";
    el.innerHTML = translated ? data.htmlEn : data.html;
    for (const element of el.querySelectorAll("[id]")) element.removeAttribute("id");
    if (translated) el.append(translationCredit());
  });
}

// Both versions share the same list and heading structure. Keep the block
// nearest the middle of the viewport in place when the text reflows.
function switchArticle(article, data, credit) {
  let anchor = -1;
  let offset;
  if (article.getBoundingClientRect().top < 0) {
    let nearest = innerHeight / 2;
    article.querySelectorAll(blocks).forEach((block, index) => {
      const top = block.getBoundingClientRect().top;
      const distance = Math.abs(top - innerHeight / 2);
      if (distance < nearest) {
        nearest = distance;
        anchor = index;
        offset = top;
      }
    });
  }
  credit.hidden = document.documentElement.lang !== "en";
  article.innerHTML = t(data.html, data.htmlEn);
  if (anchor !== -1) {
    const target = article.querySelectorAll(blocks)[anchor];
    if (target) window.scrollBy({ top: target.getBoundingClientRect().top - offset, behavior: "instant" });
  }
  const passage = parsePassage(location.hash.split("/")[2]);
  if (passage) highlightPassage(article, passage);
}

function timeBadge(zh, en, iso) {
  const date = document.createElement("time");
  date.dateTime = iso;
  return localize(date, (el) => {
    el.textContent = [t(zh, en), dateText(iso)].filter(Boolean).join(" ");
  });
}

// Match the exporter's whitespace folding across inline links and emphasis.
// Ranges leave the actual note and its interactive links intact.
function textRange(block, start, length) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let offset = 0, space = false;
  for (let node; (node = walker.nextNode());) {
    if (node.parentElement.closest(blocks) !== block || node.parentElement.closest(omitted)) continue;
    for (let i = 0; i < node.length; i++) {
      if (/\s/.test(node.data[i])) {
        space = offset > 0;
        continue;
      }
      if (space) offset++;
      space = false;
      if (offset === start) range.setStart(node, i);
      if (++offset === start + length) {
        range.setEnd(node, i + 1);
        return range;
      }
    }
  }
}

function highlightPassage(article, passage) {
  const { number, start, length, lang } = passage;
  const block = article.querySelector('[data-passage="' + number + '"]') ??
    article.querySelectorAll(blocks)[number];
  if (!block) return;
  for (const details of article.querySelectorAll("details:not([open])")) {
    if (details.contains(block)) details.open = true;
  }
  const range = lang === t("zh", "en") && textRange(block, start, length);
  if (range && CSS.highlights) CSS.highlights.set("passage", new Highlight(range));
  else block.classList.add("passage-target");
  return range || block;
}

export function scrollToNoteAnchor(container, id) {
  CSS.highlights?.delete("passage");
  container.querySelector(".passage-target")?.classList.remove("passage-target");
  if (!id) return;
  const passage = parsePassage(id);
  if (!passage) {
    container.querySelector("#" + CSS.escape(id))?.scrollIntoView({ block: "start" });
    return;
  }
  const article = container.querySelector(".wb-note-content");
  const target = article && highlightPassage(article, passage);
  if (!target) return;
  const top = target.getBoundingClientRect().top;
  window.scrollBy({ top: top - Math.max(110, innerHeight * .32), behavior: "instant" });
}

// The daily template contains blank bullets and optional questions.
// Leave media, filled answers and any custom headings intact.
function journalBody(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  // Preserve the exported positions even when removing the template's first heading.
  root.querySelectorAll(blocks).forEach((el, i) => { el.dataset.passage = i; });
  const heading = root.querySelector(".markdown-preview-view > h1#journal:first-child");
  if (heading?.textContent.trim() === "Journal") heading.remove();
  for (const item of root.querySelectorAll("ul > li")) {
    if (!item.children.length && !item.textContent.trim()) item.remove();
  }
  for (const list of root.querySelectorAll("ul")) {
    if (list.children.length || list.textContent.trim()) continue;
    const label = list.previousElementSibling;
    if (label?.matches("h1#what-made-my-day, h1#well-being") &&
        (!list.nextElementSibling || list.nextElementSibling.matches("h1"))) label.remove();
    list.remove();
  }
  for (const label of root.querySelectorAll("h1#what-made-my-day, h1#well-being")) {
    const section = document.createElement("h2");
    section.id = label.id;
    section.dataset.passage = label.dataset.passage;
    section.append(...label.childNodes);
    label.replaceWith(section);
  }
  return template.innerHTML;
}

export async function loadWorkbenchNote(note, signal) {
  const url = new URL("../workbench/pages/" + note.file + ".json", import.meta.url);
  const response = await fetch(url, { cache: "no-cache", signal });
  if (!response.ok) throw new Error("Note could not load");
  const data = await response.json();
  if (note.category === "Journal") {
    data.html = journalBody(data.html);
    if (data.htmlEn) data.htmlEn = journalBody(data.htmlEn);
  }
  return data;
}

export async function fillWorkbenchNote(body, note, ready, request = loadWorkbenchNote(note)) {
  const dates = document.createElement("div");
  dates.className = "wb-note-dates";
  if (note.brief) dates.append(bilingual(document.createElement("span"), "短记", "Short note"));
  const day = journalDate(note);
  dates.append(day ? timeBadge("", "", day) : timeBadge("创建于", "Created", note.created));
  if (!day && dateText(note.created) !== dateText(note.modified)) {
    dates.append(timeBadge("更新于", "Updated", note.modified));
  }
  const article = document.createElement("div");
  article.className = "wb-note-content";
  body.append(dates, article);
  try {
    const data = await request;
    if (!body.isConnected) return;
    if (data.htmlEn) {
      const credit = translationCredit();
      dates.append(credit);
      localize(article, (el) => switchArticle(el, data, credit));
    } else {
      article.innerHTML = data.html;
    }
    ready();
  } catch {
    if (body.isConnected) bilingual(article, "暂时无法加载这篇笔记", "Couldn’t load this note.");
  }
}

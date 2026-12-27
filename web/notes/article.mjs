import { bilingual, localize, t, dateText } from "../language.mjs";

export function noteTitle(note) {
  return t(note.title, note.titleEn ?? note.title);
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
  const blocks = "li, p, h1, h2, h3, h4, h5, h6";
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
    const top = article.querySelectorAll(blocks)[anchor].getBoundingClientRect().top;
    window.scrollBy({ top: top - offset, behavior: "instant" });
  }
}

function timeBadge(zh, en, iso) {
  const date = document.createElement("time");
  date.dateTime = iso;
  return localize(date, (el) => {
    el.textContent = t(zh, en) + " " + dateText(iso);
  });
}

export function scrollToNoteAnchor(container, id) {
  if (!id) return;
  container.querySelector("#" + CSS.escape(id))?.scrollIntoView({ block: "start" });
}

export async function loadWorkbenchNote(note, signal) {
  const url = new URL("../workbench/pages/" + note.file + ".json", import.meta.url);
  const response = await fetch(url, { cache: "no-cache", signal });
  if (!response.ok) throw new Error("Note could not load");
  return response.json();
}

export async function fillWorkbenchNote(body, note, ready, request = loadWorkbenchNote(note)) {
  const dates = document.createElement("div");
  dates.className = "wb-note-dates";
  if (note.brief) dates.append(bilingual(document.createElement("span"), "短记", "Short note"));
  dates.append(timeBadge("创建于", "Created", note.created));
  if (dateText(note.created) !== dateText(note.modified)) {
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

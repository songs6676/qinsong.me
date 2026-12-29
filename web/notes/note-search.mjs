import { localize, t } from "../language.mjs";
import { loadWorkbenchNote } from "./article.mjs";
import { matchesNote } from "./note-tree.mjs";
import { blocks, citation, excerptParts, findPassage, omitted, passageAnchor, titleRank } from "./passages.mjs";

// The manifest and index can briefly belong to different exports. In that case
// read only the changed pages, always following the current manifest.
async function freshRecord(note, notes) {
  const data = await loadWorkbenchNote(note);
  const result = {};
  const targets = new Map(note.related.map(id => [encodeURIComponent(id), notes[id].file]));
  for (const [lang, html] of [["zh", data.html], ["en", data.htmlEn]]) {
    if (!html) continue;
    const template = document.createElement("template");
    template.innerHTML = html;
    const root = template.content;
    const text = {}, links = {};
    const items = Array.from(root.querySelectorAll(blocks));
    root.querySelectorAll(omitted).forEach(el => el.remove());
    // Nested bullets get their own result, never the full parent list.
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (!root.contains(item)) continue;
      const line = item.textContent.trim().replace(/\s+/g, " ");
      const number = item.dataset.passage ?? i;
      if (line) text[number] = line;
      for (const link of item.querySelectorAll('a[href^="#world/"]')) {
        const target = targets.get(link.hash.split("/")[1]);
        const label = link.textContent.trim().replace(/\s+/g, " ");
        if (target && label && !link.closest(".transclude") && (!links[target] || line !== label)) {
          links[target] = [number, label];
        }
      }
      item.remove();
    }
    result[lang] = { text, links };
  }
  return result;
}

// The index contains only text exported by the reader. Don't fetch it on the homepage.
export function createNoteSearch(notes) {
  let request, records;
  const subscribers = new Set();

  function load() {
    if (!request) {
      const url = new URL("../workbench/search.json", import.meta.url);
      request = fetch(url, { cache: "no-cache" }).then(async response => {
        if (!response.ok) throw new Error("Search index unavailable");
        const exported = await response.json();
        const current = {};
        await Promise.all(Object.values(notes).map(async note => {
          const record = exported[note.file];
          current[note.file] = record?.modified === note.modified
            ? record : await freshRecord(note, notes);
        }));
        records = current;
      }).catch(() => {
        request = null;
      }).then(() => {
        for (const update of subscribers) update();
        subscribers.clear();
      });
    }
    return request;
  }

  function query(input, redraw) {
    const term = input.value.trim().replace(/\s+/g, " ").toLowerCase();
    if (!term) {
      subscribers.delete(redraw);
      return;
    }
    if (!records && !subscribers.has(redraw)) {
      subscribers.add(redraw);
      load();
    }
    const hits = new Map();
    const ranks = new Map();
    return {
      term, hits,
      compare: (a, b) => ranks.get(b.id) - ranks.get(a.id),
      loading: !records && !!request,
      failed: !records && !request,
      matches(id, note) {
        ranks.set(id, titleRank(note, term));
        const hit = findPassage(records?.[note.file], term, t("zh", "en"), t(note.excerpt, note.excerptEn));
        if (hit) hits.set(id, hit);
        return !!hit || matchesNote(note, term);
      },
    };
  }

  async function addCitation(link, source, target) {
    await load();
    if (!link.isConnected || !records) return;
    const quote = document.createElement("span");
    const base = link.hash;
    link.append(localize(quote, el => {
      const hit = citation(records[source.file], target.file, t("zh", "en"));
      link.href = base + (hit ? passageAnchor(hit) : "");
      el.replaceChildren();
      if (hit && !hit.bare) renderExcerpt(el, hit, false, false);
    }));
  }

  return { query, addCitation };
}

function renderExcerpt(quote, hit, compact, highlight) {
  quote.className = "passage-excerpt";
  quote.lang = hit.lang;
  const [before, match, after] = excerptParts(hit, compact);
  const word = document.createElement(highlight ? "mark" : "span");
  word.textContent = match;
  quote.append(before, word, after);
}

export function appendHit(link, hit, compact = false) {
  link.href = link.hash + passageAnchor(hit);
  const quote = document.createElement("span");
  renderExcerpt(quote, hit, compact, true);
  link.append(quote);
}

export function searchKeys(input, results) {
  input.setAttribute("aria-controls", results.id);
  input.addEventListener("keydown", event => {
    if (event.isComposing || event.keyCode === 229 || !input.value.trim() ||
        event.shiftKey || event.metaKey || event.altKey || event.ctrlKey || results.hidden) return;
    const first = results.querySelector("a");
    if (!first || !["ArrowDown", "Enter"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "ArrowDown") first.focus();
    else {
      input.blur();
      first.click();
    }
  });
}

export function markTitle(title, term) {
  const text = title.textContent;
  const at = text.toLowerCase().indexOf(term);
  if (at < 0) return;
  const mark = document.createElement("mark");
  mark.textContent = text.slice(at, at + term.length);
  title.replaceChildren(text.slice(0, at), mark, text.slice(at + term.length));
}

export function searchStatus(result) {
  if (result?.loading) return ["正在搜索正文…", "Searching text…"];
  if (result?.failed) return ["正文暂时无法加载，仅搜索标题和分类", "Searching titles and categories only. Text unavailable."];
  return ["没有匹配的笔记", "No matching notes"];
}

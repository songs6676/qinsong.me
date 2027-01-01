import { bilingual } from "../language.mjs";
import { noteTree, folderName, folderRank, SELECTED } from "./note-tree.mjs";
import { appendHit, markTitle, searchKeys, searchStatus } from "./note-search.mjs";

// Keep folder and search state in the explorer so readers keep their place when switching notes.
export function createExplorer(orderedNotes, noteLink, preview, fullText, featured) {
  const explorer = document.querySelector("#world-explorer");
  const toggle = document.querySelector("#explorer-toggle");
  const panel = document.querySelector("#explorer-content");
  const search = document.querySelector("#note-search");
  searchKeys(search, explorer);
  let currentId;
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!open));
    if (open) preview.close();
  });
  search.addEventListener("input", () => {
    preview.close();
    drawExplorer();
  });
  window.addEventListener("site-language-change", () => {
    if (filtering && currentId) drawExplorer();
  });

  // Searching opens matching paths temporarily. Keep the reader's own expansions intact.
  let filtering = false;
  let expanded = new Set([SELECTED]);
  let treeScroll = 0;
  function drawExplorer() {
    if (!filtering && explorer.childElementCount) {
      const opened = new Set([...explorer.querySelectorAll("details[open]")].map(el => el.dataset.path));
      // Following a citation should only open its folder for the duration of that visit.
      if (!expanded.has("References") && explorer.querySelector('details[data-path="References"] a[aria-current]')) {
        opened.delete("References");
      }
      expanded = opened;
      treeScroll = explorer.scrollTop;
    }
    const result = fullText.query(search, drawExplorer);
    filtering = !!result;
    const entries = result ? orderedNotes.filter(([id, note]) => result.matches(id, note)) : orderedNotes;
    const tree = noteTree(entries, "", currentId);
    function appendChildren(container, parent) {
      const folders = [...parent.folders].sort(
        ([a], [b]) => folderRank(a) - folderRank(b) || a.localeCompare(b, "zh-CN")
      );
      for (const [name, folder] of folders) {
        const details = document.createElement("details");
        details.dataset.path = folder.path;
        details.open = filtering || folder.current || expanded.has(folder.path);
        const summary = document.createElement("summary");
        const label = document.createElement("span");
        bilingual(label, folderName(name), name);
        const count = document.createElement("small");
        count.textContent = folder.count;
        summary.append(label, count);
        const children = document.createElement("div");
        children.className = "folder-children";
        appendChildren(children, folder);
        details.append(summary, children);
        container.append(details);
      }
      const series = parent.path === SELECTED && !filtering;
      for (const id of series ? featured : parent.notes) {
        const link = noteLink(id, true);
        const hit = result?.hits.get(id);
        if (result) markTitle(link.querySelector("span"), result.term);
        if (hit) appendHit(link, hit, true);
        if (series) link.href = link.hash + "/featured";
        container.append(link);
      }
    }
    const list = document.createDocumentFragment();
    if (!filtering) list.append(noteLink("index", true));
    if (filtering && (!tree.count || result.failed)) {
      const p = document.createElement("p");
      p.className = "no-results";
      p.setAttribute("role", "status");
      list.append(bilingual(p, ...searchStatus(result)));
    }
    appendChildren(list, tree);
    explorer.replaceChildren(list);
    explorer.scrollTop = filtering ? 0 : treeScroll;
    if (!filtering && explorer.scrollHeight > explorer.clientHeight) {
      const current = explorer.querySelector("a[aria-current]");
      if (!current) return;
      const box = explorer.getBoundingClientRect(),
        row = current.getBoundingClientRect();
      if (row.top < box.top || row.bottom > box.bottom)
        explorer.scrollTop += row.top - box.top - box.height * 0.4;
    }
  }

  return function showExplorer(id, clearSearch) {
    currentId = id;
    toggle.setAttribute("aria-expanded", "false");
    if (clearSearch) search.value = "";
    // Finish folding the old path before inserting a potentially taller tree.
    const closing = panel.getAnimations().find((motion) => motion.transitionProperty === "grid-template-rows");
    if (!closing) return drawExplorer();
    closing.onfinish = closing.oncancel = () => {
      if (currentId === id) drawExplorer();
    };
  };
}

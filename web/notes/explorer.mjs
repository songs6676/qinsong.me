import { bilingual } from "../language.mjs";
import { noteTree, folderName, SELECTED } from "./note-tree.mjs";

const folderOrder = new Map([[SELECTED, -1], ["Journal", 1], ["References", 2]]);

// Keep folder and search state in the explorer so readers keep their place when switching notes.
export function createExplorer(orderedNotes, noteLink, preview) {
  const explorer = document.querySelector("#world-explorer");
  const toggle = document.querySelector("#explorer-toggle");
  const panel = document.querySelector("#explorer-content");
  const search = document.querySelector("#note-search");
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

  // Searching opens matching paths temporarily. Keep the reader's own expansions intact.
  let filtering = false;
  let expanded = new Set([SELECTED]);
  let treeScroll = 0;
  function drawExplorer() {
    if (!filtering && explorer.childElementCount) {
      expanded = new Set([...explorer.querySelectorAll("details[open]")].map((el) => el.dataset.path));
      treeScroll = explorer.scrollTop;
    }
    filtering = !!search.value.trim();
    const tree = noteTree(orderedNotes, search.value, currentId);
    function appendChildren(container, parent) {
      const folders = [...parent.folders].sort(
        ([a], [b]) => (folderOrder.get(a) ?? 0) - (folderOrder.get(b) ?? 0) || a.localeCompare(b, "zh-CN")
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
        if (!folder.count) {
          const empty = document.createElement("p");
          empty.className = "no-results";
          children.append(bilingual(empty, "暂无日记", "No entries yet"));
        }
        appendChildren(children, folder);
        details.append(summary, children);
        container.append(details);
      }
      for (const id of parent.notes) container.append(noteLink(id));
    }
    const list = document.createDocumentFragment();
    if (!filtering) list.append(noteLink("index", true));
    if (filtering && !tree.count) {
      const p = document.createElement("p");
      p.className = "no-results";
      p.setAttribute("role", "status");
      list.append(bilingual(p, "没有匹配的笔记", "No matching notes"));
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

  return function showExplorer(id, enteringWorld) {
    currentId = id;
    // Mobile expands the explorer only on the overview. Desktop keeps it open.
    toggle.setAttribute("aria-expanded", String(id === "index"));
    if (enteringWorld) search.value = "";
    // Finish collapsing before a new folder path can make the panel taller.
    const closing =
      id !== "index" &&
      panel.getAnimations().find((motion) => motion.transitionProperty === "grid-template-rows");
    if (!closing) return drawExplorer();
    closing.onfinish = closing.oncancel = () => {
      if (currentId === id) drawExplorer();
    };
  };
}

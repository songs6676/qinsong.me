import { bilingual } from "../language.mjs";
import { noteTree, folderName } from "./note-tree.mjs";

// 目录单独保存展开和搜索状态。切换文章不应让读者失去当前的目录位置。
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
  let expanded = new Set();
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
        ([a], [b]) =>
          Number(a === "References") - Number(b === "References") || a.localeCompare(b, "zh-CN")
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
      for (const id of parent.notes) container.append(noteLink(id));
    }
    const list = document.createDocumentFragment();
    if (!filtering) list.append(noteLink("index", true));
    if (!tree.count) {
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
    // 在总览直接显示搜索和目录。进入文章时收起，桌面目录始终可见。
    toggle.setAttribute("aria-expanded", String(id === "index"));
    if (enteringWorld) search.value = "";
    // 从图谱或最近更新选文章时，新路径可能更高。先收完原目录，避免中途撑开。
    const closing =
      id !== "index" &&
      panel.getAnimations().find((motion) => motion.transitionProperty === "grid-template-rows");
    if (!closing) return drawExplorer();
    closing.onfinish = closing.oncancel = () => {
      if (currentId === id) drawExplorer();
    };
  };
}

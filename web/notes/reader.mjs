import { bilingual } from "../language.mjs";
import { bindNoteTitle, fillWorkbenchNote, scrollToNoteAnchor } from "./article.mjs";
import { createExplorer } from "./explorer.mjs";
import { createNotePreview } from "./note-preview.mjs";
import { folderName } from "./note-tree.mjs";
import { createOverview } from "./overview.mjs";
import { addExperiment } from "./thought-experiments.mjs";
import { noteHref } from "../navigation.mjs";

// The overview, folder tree and article links use the same published notes.
export function createReader(view, workbench, collection, currentRoute) {
  const article = view.querySelector("#note-article");
  const context = view.querySelector(".garden-context");
  const backlinks = view.querySelector("#backlinks");
  const orderedNotes = Object.entries(workbench).sort((a, b) =>
    a[1].title.localeCompare(b[1].title, "zh-CN")
  );
  const notes = {
    index: { title: "The world I see", category: "", related: [] },
    ...workbench,
  };

  const preview = createNotePreview(
    document.querySelector("main"),
    document.querySelector("#note-preview"),
    notes
  );
  const indexView = view.querySelector("#world-index");
  const overview = createOverview(indexView, workbench, preview);
  const showExplorer = createExplorer(orderedNotes, noteLink, preview);

  function noteLink(id, inTree = false) {
    const link = document.createElement("a");
    link.href = noteHref(id);
    if (id === "index") {
      if (inTree) bilingual(link, "全部笔记", "All notes");
      else bilingual(link, "我眼中的世界", "The world I see");
    } else {
      bindNoteTitle(link, notes[id]);
    }
    if (currentRoute().id === id) link.setAttribute("aria-current", "page");
    return link;
  }

  function drawBacklinks(id) {
    backlinks.replaceChildren();
    for (const [source, note] of Object.entries(workbench)) {
      if (!note.related.includes(id)) continue;
      const item = document.createElement("li");
      item.append(noteLink(source));
      backlinks.append(item);
    }
    context.hidden = !backlinks.childElementCount;
  }

  function renderArticle(id, request) {
    const note = notes[id];
    article.innerHTML = '<div class="note-crumb"></div><h1></h1><div class="note-body"></div>';
    const crumb = article.querySelector(".note-crumb");
    const body = article.querySelector(".note-body");
    bindNoteTitle(article.querySelector("h1"), note);
    crumb.append(noteLink("index"));
    if (note.category !== ".") {
      for (const part of note.category.split("/")) {
        crumb.append(" / ", bilingual(document.createElement("span"), folderName(part), part));
      }
    }
    fillWorkbenchNote(
      body,
      note,
      () => {
        addExperiment(body, id);
        collection.related(body, id);
        const route = currentRoute();
        if (route.page === "world" && route.id === id) scrollToNoteAnchor(body, route.anchor);
      },
      request
    );
  }

  function show({ id }, { enteringWorld, request }) {
    const fromIndex = !indexView.hidden;
    const index = id === "index";
    view.classList.toggle("is-index", index);
    article.hidden = index;
    if (index) {
      article.replaceChildren();
      context.hidden = true;
      return overview.show(enteringWorld);
    }
    overview.hide();
    renderArticle(id, request);
    showExplorer(id, enteringWorld || fromIndex);
    drawBacklinks(id);
    return 0;
  }

  return { overview, preview, show };
}

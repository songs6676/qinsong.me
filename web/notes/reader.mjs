import { bilingual, localize, dateText } from "../language.mjs";
import { bindNoteTitle, fillWorkbenchNote, scrollToNoteAnchor } from "./article.mjs";
import { createExplorer } from "./explorer.mjs";
import { createNotePreview } from "./note-preview.mjs";
import { folderName } from "./note-tree.mjs";
import { createQuartzGraph } from "./quartz-graph.mjs";
import { addExperiment } from "./thought-experiments.mjs";
import { noteHref } from "../navigation.mjs";

// The explorer, overview and articles share one graph and one index of selected notes.
export function createReader(view, workbench, collection, currentRoute) {
  const article = view.querySelector("#note-article");
  const graphHost = view.querySelector("#world-graph");
  const backlinkTitle = view.querySelector(".backlink-title");
  const backlinks = view.querySelector("#backlinks");
  const orderedNotes = Object.entries(workbench).sort((a, b) =>
    a[1].title.localeCompare(b[1].title, "zh-CN")
  );
  const featuredNotes = orderedNotes.filter(([, note]) => note.featured === true);
  const recentNotes = [...orderedNotes]
    .sort((a, b) => b[1].modified.localeCompare(a[1].modified))
    .slice(0, 4);
  const notes = {
    index: { title: "The world I see", category: "", related: [] },
    ...workbench,
  };

  const preview = createNotePreview(
    document.querySelector("main"),
    document.querySelector("#note-preview"),
    notes
  );
  const graph = createQuartzGraph(
    graphHost,
    workbench,
    (id) => {
      location.hash = noteHref(id);
    },
    preview
  );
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
    backlinkTitle.hidden = !backlinks.childElementCount;
  }

  function indexList(entries, kind) {
    const list = document.createElement("ul");
    list.className = `index-notes ${kind}-notes`;
    for (const [id, note] of entries) {
      const li = document.createElement("li");
      li.append(noteLink(id));
      if (kind === "recent") {
        const time = document.createElement("time");
        time.dateTime = note.modified;
        localize(time, (el) => {
          el.textContent = dateText(note.modified);
        });
        li.append(time);
      }
      list.append(li);
    }
    return list;
  }

  // Move the same graph below the overview heading or into the sidebar when reading a note.
  function renderIndex() {
    view.classList.add("is-index");
    const heading = bilingual(document.createElement("h1"), "我眼中的世界", "The world I see");
    const body = document.createElement("div");
    body.className = "note-body";
    const header = document.createElement("div");
    header.className = "world-heading";
    const stats = document.createElement("span");
    bilingual(
      stats,
      orderedNotes.length + " 篇笔记 · " + graph.edgeCount + " 条连接",
      orderedNotes.length + " notes · " + graph.edgeCount + " links"
    );
    article.replaceChildren(header, body);
    header.append(heading, stats);
    body.append(graphHost);
    if (featuredNotes.length) {
      const title = bilingual(document.createElement("h2"), "精选笔记", "Selected Notes");
      body.append(title, indexList(featuredNotes, "featured"));
    }
    const recent = bilingual(document.createElement("h2"), "最近更新", "Recently updated");
    body.append(recent, indexList(recentNotes, "recent"));
  }

  function renderArticle(id, request) {
    const note = notes[id];
    view.classList.remove("is-index");
    if (article.contains(graphHost)) backlinkTitle.before(graphHost);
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

  function show({ id, prepared }, { enteringWorld, enter, request }) {
    view.classList.remove("preparing");
    if (id !== "index") renderArticle(id, request);
    else if (!prepared) renderIndex();

    showExplorer(id, enteringWorld);
    drawBacklinks(id);
    graph.show(id, enter);
  }

  return { article, graph, preview, renderIndex, show };
}

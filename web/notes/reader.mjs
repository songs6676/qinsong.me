import { bilingual } from "../language.mjs";
import { bindNoteTitle, fillWorkbenchNote, scrollToNoteAnchor } from "./article.mjs";
import { createExplorer } from "./explorer.mjs";
import { createNotePreview } from "./note-preview.mjs";
import { createNoteSearch } from "./note-search.mjs";
import { folderName, journalDate } from "./note-tree.mjs";
import { createOverview } from "./overview.mjs";
import { addExperiment } from "./thought-experiments.mjs";
import { noteHref } from "../navigation.mjs";

// The overview, folder tree and article links use the same published notes.
export function createReader(view, workbench, collection, currentRoute) {
  const article = view.querySelector("#note-article");
  const context = view.querySelector(".garden-context");
  const backlinks = view.querySelector("#backlinks");
  const next = view.querySelector("#featured-next");
  const fullText = createNoteSearch(workbench);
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
  const overview = createOverview(indexView, workbench, preview, fullText);
  const showExplorer = createExplorer(orderedNotes, noteLink, preview, fullText, overview.featured);

  function noteLink(id, inTree = false) {
    const link = document.createElement("a");
    link.href = noteHref(id);
    const day = journalDate(notes[id]);
    if (id === "index") {
      if (inTree) bilingual(link, "全部笔记", "All notes");
      else if (overview.searching) bilingual(link, "← 搜索结果", "← Search results");
      else bilingual(link, "我眼中的世界", "The world I see");
    } else if (inTree && day && notes[id].title !== day) {
      const time = document.createElement("time");
      time.dateTime = time.textContent = day;
      link.append(time, bindNoteTitle(document.createElement("span"), notes[id]));
    } else {
      link.append(bindNoteTitle(document.createElement("span"), notes[id]));
    }
    if (currentRoute().id === id) link.setAttribute("aria-current", "page");
    return link;
  }

  function showContext({ id, anchor }) {
    next.replaceChildren();
    const index = anchor === "featured" ? overview.featured.indexOf(id) : -1;
    if (index !== -1) {
      const following = overview.featured[index + 1];
      if (following) {
        const label = bilingual(document.createElement("h2"), "下一篇精选", "Next featured note");
        label.className = "eyebrow";
        const count = document.createElement("small");
        count.textContent = (index + 2) + " / " + overview.featured.length;
        const link = noteLink(following);
        link.className = "next-note";
        link.href = link.hash + "/featured";
        const note = notes[following];
        const quote = bilingual(document.createElement("span"), note.excerpt || "", note.excerptEn || "");
        quote.className = "passage-excerpt";
        link.append(quote);
        next.append(label, count, link);
      }
      const back = bilingual(document.createElement("a"), "← 返回精选", "← Back to featured");
      back.href = noteHref("index") + "/featured";
      next.append(back);
    }
    next.hidden = !next.childElementCount;
    backlinks.replaceChildren();
    for (const [source, note] of Object.entries(workbench)) {
      if (!note.related.includes(id)) continue;
      const item = document.createElement("li");
      const link = noteLink(source);
      item.append(link);
      backlinks.append(item);
      fullText.addCitation(link, note, notes[id]);
    }
    view.querySelector(".backlink-title").hidden = backlinks.hidden = !backlinks.childElementCount;
    context.hidden = next.hidden && backlinks.hidden;
  }

  function locate(route) {
    const panel = view.querySelector("#explorer-content");
    const closing = panel.getAnimations().find(motion => motion.transitionProperty === "grid-template-rows");
    function jump() {
      if (currentRoute() === route) scrollToNoteAnchor(article, route.anchor);
    }
    if (closing) closing.finished.then(jump, jump);
    else jump();
  }

  function followAnchor(route) {
    if (route.id === "index") {
      window.scrollTo(0, overview.show(false, route.anchor));
      return;
    }
    view.querySelector("#explorer-toggle").setAttribute("aria-expanded", "false");
    showContext(route);
    locate(route);
  }
  view.addEventListener("click", event => {
    const link = event.target.closest('#world-explorer a[href*="/read-"]');
    if (link?.hash !== location.hash || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    followAnchor(currentRoute());
  });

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
        if (route.page === "world" && route.id === id) locate(route);
      },
      request
    );
  }

  function show(route, { enteringWorld, request }) {
    const { id, anchor } = route;
    const fromIndex = !indexView.hidden;
    const index = id === "index";
    view.classList.toggle("is-index", index);
    article.hidden = index;
    if (index) {
      article.replaceChildren();
      context.hidden = true;
      return overview.show(enteringWorld, anchor);
    }
    overview.hide();
    renderArticle(id, request);
    showExplorer(id, enteringWorld || fromIndex);
    showContext(route);
    return 0;
  }

  return { overview, preview, show, followAnchor };
}

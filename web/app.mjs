import { createCollection } from "./collections/collection.mjs";
import { noteHref, readRoute, selectTab } from "./navigation.mjs";
import { loadWorkbenchNote, scrollToNoteAnchor } from "./notes/article.mjs";
import workbench from "./workbench/notes.mjs";

// All three views share one index of selected notes and the same navigation state.
const qs = (s, root = document) => root.querySelector(s);
const all = (s, root = document) => [...root.querySelectorAll(s)];
const collection = createCollection(workbench);
const views = {
  about: qs("#about-view"),
  world: qs("#world-view"),
  collection: qs("#collection-view"),
};
let active = { page: "about", id: null };
const noteArticle = qs("#note-article");
let reader;

// Use the same translated heading for the page, history and browser tab.
function updateTitle() {
  const title = qs("h1", views[active.page])?.textContent.trim();
  document.title = title ? title + " · Song" : "Song";
}
window.addEventListener("site-language-change", updateTitle);

// Warm the module on intent. Create the graph and its listeners only on entry.
const worldLink = qs('[data-page="world"]');
for (const event of ["pointerenter", "focus", "pointerdown"]) {
  worldLink.addEventListener(event, () => import("./notes/reader.mjs").catch(() => {}), { once: true });
}
const shelf = qs("#favourites");
const topics = qs("#about-topics");
if (topics) {
  import("./about-topics.mjs").then(({ enableTopics }) =>
    enableTopics(topics, workbench, collection.topicWorks)
  );
}

// Clip only the content that scrolls behind the header. Keep the particle canvas full screen.
const main = qs("main");
function clipArticle() {
  main.style.clipPath = scrollY > 0 ? `inset(calc(var(--head) + ${scrollY}px) 0 0)` : "";
}
window.addEventListener("scroll", clipArticle, { passive: true });
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let departure;

qs(".wordmark").addEventListener("click", (event) => {
  if (
    active.page !== "about" ||
    active.id ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "instant" : "smooth" });
});

// Cancel the previous transition before handling a link click, Back or Forward.
function applyRoute(first = false) {
  if (location.hash === "#main") return;
  const card = reader?.preview.expansion;
  cancelTransition();
  const next = readRoute(workbench, !!topics),
    old = active,
    changed = next.page !== old.page;
  if (next.page === "world" && !reader) {
    // A second click or Back can change the destination during the download.
    const hash = location.hash;
    import("./notes/reader.mjs").then(({ createReader }) => {
      if (location.hash !== hash || reader) return;
      reader = createReader(views.world, workbench, collection, () => active);
      applyRoute(first);
    }, (error) => {
      console.warn("Reader could not load", error);
      if (location.hash === hash) location.hash = "#about";
    });
    return;
  }
  selectTab(next.page);
  if (!first && !changed && next.id === old.id) {
    active = next;
    if (next.anchor !== old.anchor) scrollToNoteAnchor(noteArticle, next.anchor);
    return;
  }
  const animate = !first && !reducedMotion.matches && !document.hidden;
  if (changed && (next.page === "collection" || old.page === "collection")) {
    if (next.page === "collection") {
      shelfTop = old.page === "about" && !first ? shelf.getBoundingClientRect().top : undefined;
    }
    if (!first && old.page === "collection" && next.page === "about" && shelfTop != null)
      next.restore = shelfTop;
    switchCollection(next, animate);
  } else if (!changed && next.page === "world" && card?.hash === location.hash) {
    showView(next, { request: Promise.resolve(card.data) });
    if (animate) expandPreview(card);
  } else if (animate && !changed && next.page === "world") {
    changeNote(next);
  } else if (animate && changed) {
    switchPage(old, next);
  } else showView(next, { first });
}

function cancelTransition() {
  if (coverTransition) {
    coverTransition.skipTransition();
    coverTransition = null;
    document.documentElement.classList.remove("moving-covers");
  }
  collection.dismiss();
  pendingNote?.abort();
  pendingNote = null;
  reader?.preview.close();
  for (const animation of views.world.getAnimations({ subtree: true })) {
    if (animation.id === "topic-arrival" || animation.id === "preview-arrival") animation.cancel();
  }
  if (departure) {
    departure.cancel();
    reader?.graph.cancelDeparture();
    views.world.classList.remove("preparing");
  }
  departure = null;
}

function switchPage(old, next) {
  if (old.page === "world") reader.graph.depart();
  else if (next.id !== "index") next.origin = topicOrigin(next.id);
  const shift = next.page === "world" ? -12 : 12;
  const out = views[old.page].animate(
    { opacity: [1, 0], transform: ["none", `translateX(${shift}px)`] },
    { duration: 100, easing: "ease-in", fill: "forwards" }
  );
  departure = out;
  if (next.page === "world" && next.id === "index") prepareIndex(out, next);
  out.onfinish = () => {
    if (departure !== out) return;
    departure = null;
    out.cancel();
    showView(next, { enter: true });
  };
}

// Update the active view, explorer and graph before the particle canvas measures the layout.
function showView(next, { enter = false, first = false, request } = {}) {
  const changed = active.page !== next.page;
  if (active.page === "world" && changed) reader.graph.hide({ returningHome: next.page === "about" });
  active = next;
  document.body.dataset.view = active.page;
  for (const [key, el] of Object.entries(views)) {
    el.hidden = key !== active.page;
    el.classList.toggle("enter", enter && !el.hidden && !next.origin);
  }
  if (active.page === "world") reader.show(next, { enteringWorld: changed, enter, request });
  updateTitle();
  if (next.restore != null) {
    window.scrollBy(0, shelf.getBoundingClientRect().top - next.restore);
  } else if (active.page === "about" && active.id === "beliefs") {
    window.scrollBy(0, topics.getBoundingClientRect().top - innerHeight * 0.32);
  } else if (active.page === "about" && active.id) {
    shelf.scrollIntoView({ block: "start" });
  } else if (!first) window.scrollTo(0, 0);
  clipArticle();
  if (next.origin) arriveFromTopic(next.origin);
  window.dispatchEvent(new Event("site-view-change"));
}

// Prepare the overview across frames as About fades out. Stop if another navigation takes over.
function prepareIndex(out, next) {
  const stages = [
    () => views.world.classList.add("preparing", "is-index"),
    () => {
      reader.renderIndex();
      next.prepared = true;
    },
    () => reader.graph.prepareIndex(),
  ];
  function advance() {
    if (departure !== out) return;
    stages.shift()();
    if (stages.length) requestAnimationFrame(advance);
  }
  requestAnimationFrame(advance);
}

// Capture the preview title’s position so it can move into place as the article heading.
function topicOrigin(id) {
  const link = all("#topic-detail .topic-note").find((a) => a.hash === noteHref(id));
  if (!link) return;
  const panel = link.closest("#topic-detail"),
    bounds = panel.getBoundingClientRect();
  // A long preview can scroll its original title out of view.
  for (const source of [link, qs(".topic-open", panel)]) {
    const range = document.createRange();
    range.selectNodeContents(source);
    const box = range.getClientRects()[0];
    if (!box || box.bottom < bounds.top || box.top > bounds.bottom) continue;
    const style = getComputedStyle(source);
    panel.animate({ opacity: [1, 0] }, { duration: 100, easing: "ease-in" });
    return { left: box.left, top: box.top, size: parseFloat(style.fontSize), color: style.color };
  }
}

function arriveFromTopic(origin) {
  const title = qs("h1", noteArticle),
    box = title.getBoundingClientRect();
  const style = getComputedStyle(title),
    scale = origin.size / parseFloat(style.fontSize);
  const dx = origin.left - box.left,
    dy = origin.top - box.top;
  title.animate(
    [
      { transform: `translate(${dx}px,${dy}px) scale(${scale})`, color: origin.color },
      { transform: "none", color: style.color },
    ],
    { id: "topic-arrival", duration: 440, easing: "cubic-bezier(.22,.75,.22,1)" }
  );
  for (const el of all(".explorer,.garden-context,.note-crumb,.note-body", views.world)) {
    el.animate(
      { opacity: [0, 1] },
      { id: "topic-arrival", delay: 200, duration: 250, easing: "ease-out", fill: "backwards" }
    );
  }
}

// Start at the preview's actual edges. Size the heading independently so it
// stays attached to the same line even when the article column is narrow.
function expandPreview(card) {
  const heading = qs("h1", noteArticle);
  const box = noteArticle.getBoundingClientRect();
  const title = heading.getBoundingClientRect();
  const scale = card.bounds.width / box.width;
  const x = card.bounds.left - box.left, y = card.bounds.top - box.top;
  const dx = (card.title.left - card.bounds.left) / scale - (title.left - box.left);
  const dy = (card.title.top - card.bounds.top) / scale - (title.top - box.top);
  const ratio = card.size / parseFloat(getComputedStyle(heading).fontSize) / scale;
  const timing = { id: "preview-arrival", duration: 410, easing: "cubic-bezier(.21,.74,.2,1)" };
  noteArticle.animate([
    {
      transform: `translate(${x}px,${y}px) scale(${scale})`,
      clipPath: `inset(0 0 calc(100% - ${card.bounds.height / scale}px) round 9px)`,
      backgroundColor: "var(--surface)", zIndex: 3, boxShadow: "inset 0 0 0 1px var(--line)",
    },
    {
      transform: "none", clipPath: "inset(0 0 0 round 0px)",
      backgroundColor: "var(--surface)", zIndex: 3, boxShadow: "inset 0 0 0 1px transparent",
    },
  ], timing);
  heading.animate({ transform: [`translate(${dx}px,${dy}px) scale(${ratio})`, "none"] }, timing);
  qs(".note-body", noteArticle).animate({ opacity: [.36, 1] }, timing);
  for (const el of all(".note-crumb, .garden-context", views.world)) {
    el.animate({ opacity: [0, 1] }, { ...timing, delay: 90, duration: 280, fill: "backwards" });
  }
}

// Load the next note before fading out the current one. Navigating again cancels both steps.
let pendingNote;
function changeNote(next) {
  const controller = (pendingNote = new AbortController());
  const { signal } = controller;
  const request = next.id === "index" ? null : loadWorkbenchNote(workbench[next.id], signal);
  function fade() {
    if (signal.aborted) return;
    const panels = [noteArticle, qs(".garden-context")];
    const outgoing = panels.map((el) =>
      el.animate(
        { opacity: [getComputedStyle(el).opacity, 0] },
        { id: "note-out", duration: 85, easing: "ease-in", fill: "forwards" }
      )
    );
    // Reversing a selection mid-fade must not flash the old page at full opacity.
    function reveal() {
      panels.forEach((el, i) => {
        const from = signal.aborted ? getComputedStyle(el).opacity : 0;
        outgoing[i].cancel();
        if (!reducedMotion.matches && !document.hidden) {
          el.animate({ opacity: [from, 1] }, { id: "note-in", duration: 175, easing: "ease-out" });
        }
      });
    }
    signal.addEventListener("abort", reveal, { once: true });
    outgoing[0].onfinish = () => {
      if (signal.aborted) return;
      pendingNote = null;
      showView(next, { request });
      reveal();
    };
  }
  // The renderer handles failed requests with its usual bilingual message.
  if (request) request.then(fade, fade);
  else fade();
}

// Restore the shelf’s position on return, even if a language change shifted the text above it.
let shelfTop, coverTransition;
function switchCollection(next, animate) {
  const root = document.documentElement;
  const render = () => showView(next);
  if (!animate || !document.startViewTransition) {
    render();
    if (animate)
      views[next.page].animate({ opacity: [0, 1] }, { duration: 230, easing: "ease-out" });
    return;
  }
  root.classList.add("moving-covers");
  const transition = document.startViewTransition(() => {
    if (coverTransition === transition) render();
  });
  coverTransition = transition;
  transition.finished.finally(() => {
    if (coverTransition !== transition) return;
    root.classList.remove("moving-covers");
    coverTransition = null;
  });
}

// A single navigation can fire both popstate and hashchange. Handle each hash change once.
applyRoute(true);
let lastHash = location.hash;
function followLocation() {
  if (location.hash === lastHash) return;
  applyRoute();
  lastHash = location.hash;
}
window.addEventListener("popstate", followLocation);
window.addEventListener("hashchange", followLocation);

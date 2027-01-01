import { bilingual, localize, t } from "../language.mjs";
import { noteHref } from "../navigation.mjs";
import { bindNoteTitle } from "./article.mjs";
import { folderName, readingDate } from "./note-tree.mjs";
import { appendHit, markTitle, searchKeys, searchStatus } from "./note-search.mjs";
import { noteNetwork, overviewSections } from "./note-layout.mjs";
import { startFlight, endFlight } from "./note-lens.mjs";
import { listGeometry, moveMarkers, screenPoints } from "./index-motion.mjs";
import { createQuartzGraph } from "./quartz-graph.mjs";

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
});
const monthFormat = new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "long",
});

function setColor(element, group) {
  element.style.setProperty("--day", group.day);
  element.style.setProperty("--night", group.night);
}

function entry(node, note, day, result, featured) {
  const row = document.createElement("li");
  const link = document.createElement("a");
  link.href = noteHref(node.id) + (featured ? "/featured" : "");
  link.className = node.featured ? "note-entry featured" : "note-entry";
  const dot = document.createElement("span");
  dot.className = "note-dot";
  dot.setAttribute("aria-hidden", "true");
  setColor(dot, node.group);
  const title = document.createElement("span");
  title.className = "note-title";
  bindNoteTitle(title, note);
  link.append(dot, title);
  const hit = result?.hits.get(node.id);
  if (result) {
    markTitle(title, result.term);
    const group = node.group.name;
    const label = bilingual(document.createElement("small"), folderName(group), group);
    label.className = "result-source";
    link.append(label);
  } else {
    const time = bilingual(document.createElement("time"), day + " 日", String(day));
    time.dateTime = readingDate(note);
    link.append(time);
  }
  if (hit) appendHit(link, hit);
  else if (node.featured && (note.excerpt || note.excerptEn)) {
    const quote = bilingual(document.createElement("span"), note.excerpt || "", note.excerptEn || "");
    quote.className = "note-excerpt";
    link.append(quote);
  }
  row.append(link);
  return row;
}

function renderList(list, selection, notes, result, featured) {
  const fragment = document.createDocumentFragment();
  if (result && selection.length) {
    const count = selection.length;
    const heading = bilingual(document.createElement("h2"), count + " 篇笔记", count + (count === 1 ? " note" : " notes"));
    heading.setAttribute("role", "status");
    const items = document.createElement("ul");
    for (const node of selection) items.append(entry(node, notes[node.id], null, result, false));
    list.replaceChildren(heading, items);
    return;
  }
  let previous, group;
  for (const node of selection) {
    const date = new Date(readingDate(notes[node.id]));
    const { year, month, day } = Object.fromEntries(
      dayFormat.formatToParts(date).map(part => [part.type, part.value])
    );
    if (previous !== year + month) {
      previous = year + month;
      const heading = bilingual(document.createElement("h2"),
        year + " 年 " + Number(month) + " 月", monthFormat.format(date));
      group = document.createElement("ul");
      fragment.append(heading, group);
    }
    group.append(entry(node, notes[node.id], Number(day), null, featured));
  }
  list.replaceChildren(fragment);
}

export function createOverview(root, notes, preview, fullText) {
  const list = root.querySelector("#note-list");
  const map = root.querySelector("#world-graph");
  const empty = root.querySelector(".no-results");
  const search = root.querySelector("#index-search");
  const searchButton = root.querySelector("#show-search");
  const toggle = root.querySelector("#switch-view");
  const filters = root.querySelector(".index-filters");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const network = noteNetwork(notes);
  const graph = createQuartzGraph(map, notes, network, preview);
  const { all, timeline, featured, categories } = overviewSections(network, notes);
  const allNotes = { zh: "全部", en: "All", nodes: all };
  const featuredOnly = { zh: "精选", en: "Featured", nodes: featured };
  let selected = allNotes, mapOpen = false, result;
  let selection = all, rows = timeline;
  let listTop = 0, restoreTop = 0, stopMotion, leaving;

  const options = [
    allNotes,
    featuredOnly,
    ...categories.map(group => ({
      zh: folderName(group.name), en: group.name, group, nodes: all.filter(n => n.group === group),
    })),
  ].filter(option => option === allNotes || option.nodes.length);

  for (const option of options) {
    const button = document.createElement("button");
    button.type = "button";
    const count = document.createElement("small");
    count.textContent = option.nodes.length;
    option.count = count;
    const label = bilingual(document.createElement("span"), option.zh, option.en);
    if (option.group) {
      label.className = "group-name";
      setColor(label, option.group);
    }
    button.append(label, count);
    button.addEventListener("click", () => {
      selected = option;
      refresh();
      window.scrollTo(0, 0);
    });
    filters.append(button);
  }

  function cancelMotion() {
    leaving?.cancel();
    leaving = undefined;
    stopMotion?.();
    stopMotion = undefined;
    endFlight();
  }

  function updateLabel() {
    toggle.querySelector("span").textContent = mapOpen ? t("列表", "List") : t("图谱", "Graph");
    root.classList.toggle("map-mode", mapOpen);
  }
  localize(toggle.querySelector("span"), updateLabel);

  function present() {
    updateLabel();
    toggle.disabled = !all.length;
    allNotes.count.textContent = mapOpen || result ? all.length : timeline.length;
    empty.hidden = (mapOpen ? selection : rows).length > 0 && !result?.failed;
    list.hidden = mapOpen;
    if (mapOpen && selection.length) graph.show(selection);
    else graph.hide(selection);
  }

  function refresh() {
    preview.close();
    cancelMotion();
    listTop = 0;
    result = fullText.query(search, refresh);
    selection = result
      ? selected.nodes.filter(n => result.matches(n.id, notes[n.id])).sort(result.compare)
      : selected.nodes;
    rows = selected === allNotes && !result ? timeline : selection;
    Array.from(filters.children).forEach((button, i) =>
      button.setAttribute("aria-pressed", String(options[i] === selected))
    );
    bilingual(empty, ...searchStatus(result));
    renderList(list, rows, notes, result, selected === featuredOnly);
    if (!root.hidden) present();
  }

  // Shorten the hint without changing the full accessible label or the query.
  const titleRow = matchMedia("(740px < width < 960px)");
  const compactSidebar = matchMedia("(960px <= width < 1141px)");
  function updateSearchHint() {
    const label = compactSidebar.matches ? searchButton : search;
    search.placeholder = titleRow.matches ? t("搜索", "Search") : label.getAttribute("aria-label");
  }
  updateSearchHint();
  titleRow.addEventListener("change", updateSearchHint);
  compactSidebar.addEventListener("change", updateSearchHint);
  window.addEventListener("site-language-change", () => {
    updateSearchHint();
    if (search.value.trim()) refresh();
  });

  function geometry() {
    return mapOpen ? graph.capture() : listGeometry(list, rows);
  }

  function switchView() {
    preview.close();
    const reversing = Boolean(leaving);
    cancelMotion();
    if (reversing) return;
    if (reduced.matches || document.hidden || !selection.length) return swap(false);
    const source = mapOpen ? map : list;
    leaving = source.animate({ opacity: [1, 0] }, { duration: 95, easing: "ease-in" });
    leaving.onfinish = () => {
      leaving = undefined;
      swap(true);
    };
  }

  function swap(animate) {
    const before = animate && screenPoints(geometry());
    if (!mapOpen) listTop = window.scrollY;
    mapOpen = !mapOpen;
    present();
    window.scrollTo(0, mapOpen ? 0 : listTop);
    if (animate) stopMotion = moveMarkers(before, screenPoints(geometry()), mapOpen ? map : list);
  }
  toggle.addEventListener("click", switchView);
  searchKeys(search, list);
  for (const event of ["pointerenter", "focus", "pointerdown"])
    toggle.addEventListener(event, graph.warm, { once: true });
  search.addEventListener("input", () => {
    // Keep a desktop query visible if the toolbar collapses on resize.
    if (search.value) searchButton.setAttribute("aria-expanded", "true");
    refresh();
    if (root.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
  });
  searchButton.addEventListener("click", () => {
    const open = searchButton.getAttribute("aria-expanded") !== "true";
    searchButton.setAttribute("aria-expanded", String(open));
    if (open) search.focus();
    else if (search.value) {
      search.value = "";
      refresh();
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented || root.hidden ||
        document.body.dataset.view !== "world" || document.querySelector("dialog[open]")) return;
    if (searchButton.offsetWidth && searchButton.getAttribute("aria-expanded") === "true") {
      searchButton.click();
      searchButton.focus();
    } else if (mapOpen && event.target !== search) switchView();
  });

  return {
    featured: featured.map(node => node.id),
    get searching() { return !!search.value.trim(); },
    show(enteringWorld, anchor) {
      root.hidden = false;
      // Enter the series once. Back should restore any search made in that list.
      const returnToFeatured = anchor === "featured" && featured.length &&
        (enteringWorld || !history.state?.openedFeatured);
      if (returnToFeatured) history.replaceState({ ...history.state, openedFeatured: true }, "");
      if (enteringWorld || returnToFeatured || !filters.querySelector("[aria-pressed]")) {
        selected = returnToFeatured ? featuredOnly : allNotes;
        mapOpen = false;
        restoreTop = 0;
        search.value = "";
        searchButton.setAttribute("aria-expanded", "false");
        refresh();
      } else present();
      return restoreTop;
    },
    hide(returningHome = false) {
      if (!root.hidden) restoreTop = window.scrollY;
      if (!returningHome) cancelMotion();
      graph.hide();
      root.hidden = true;
    },
    swarm(arriving) {
      if (root.hidden || reduced.matches) return;
      leaving?.cancel();
      leaving = undefined;
      stopMotion?.();
      const { slot, layout } = geometry();
      if (layout?.nodes.length) startFlight(slot, layout, arriving);
    },
    cancelMotion,
  };
}

import { bilingual, localize, t } from "../language.mjs";
import { folderName } from "./note-tree.mjs";
import { bindNoteTitle, noteTitle } from "./article.mjs";
import { renderGraph } from "../vendor/quartz-graph/render.mjs";
import { noteNetwork, placeNotes, placeNeighbors, noteAppearance } from "./note-layout.mjs";
import { startFlight, endFlight } from "./note-lens.mjs";

let library;
function loadD3() {
  if (!library)
    library = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("../vendor/quartz-graph/d3-7.9.0.min.js", import.meta.url);
      script.onload = resolve;
      script.onerror = (error) => {
        library = null;
        reject(error);
      };
      document.head.append(script);
    });
  return library;
}

export function createQuartzGraph(host, siteNotes, navigate, preview) {
  const local = host.querySelector(".quartz-local-graph");
  const dialog = host.querySelector("dialog");
  const global = dialog.querySelector(".quartz-global-graph");
  const expand = host.querySelector(".quartz-graph-expand");
  const related = host.querySelector(".quartz-graph-links");
  const reset = host.querySelector(".quartz-graph-reset");
  const legend = host.querySelector(".graph-legend");
  const network = noteNetwork(siteNotes);
  const byId = new Map(network.nodes.map((n) => [n.id, n]));
  const positions = new Map();
  // Parse D3 away from the transition, without loading a second renderer.
  if (window.requestIdleCallback) requestIdleCallback(() => loadD3().catch(() => {}));
  let current = null,
    filter = "";
  let previousSize;

  // The directory can point into the graph without starting a second preview.
  const directory = document.getElementById("world-explorer");
  function pointToLink(target) {
    const link = target?.closest?.('a[href^="#world/"]');
    const id = link && directory.contains(link) ? decodeURIComponent(link.hash.slice(7)) : null;
    local.graphCleanup?.focusNote(id);
  }
  directory.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") pointToLink(e.target);
  });
  directory.addEventListener("pointerleave", () => pointToLink(null));
  directory.addEventListener("focusin", (e) => {
    if (e.target.matches(":focus-visible")) pointToLink(e.target);
  });
  directory.addEventListener("focusout", () => pointToLink(null));
  document.getElementById("note-search").addEventListener("input", () => pointToLink(null));

  function highlight(name) {
    filter = name;
    for (const b of legend.children) b.setAttribute("aria-pressed", String(b.dataset.group === name));
    local.graphCleanup?.highlight(name);
  }
  for (const group of network.groups) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.group = group.name;
    const { name, count, selected } = group;
    bilingual(
      b,
      `${folderName(name)} ${count}` + (selected ? `（含精选 ${selected}）` : ""),
      `${name} ${count}` + (selected ? ` (incl. ${selected} selected)` : "")
    );
    b.style.setProperty("--day", group.day);
    b.style.setProperty("--night", group.night);
    b.addEventListener("click", () => highlight(filter === group.name ? "" : group.name));
    legend.append(b);
  }
  reset.addEventListener("click", () => {
    highlight("");
    local.graphCleanup?.reset();
  });

  function layoutFor(slot, overview) {
    const paper = document.documentElement.dataset.theme === "paper";
    const compact = matchMedia("(max-width: 690px)").matches;
    const active = byId.get(current);
    const members = overview ? network.nodes : [active, ...active.neighbors];
    const nodes = members.map((note) => ({
      id: note.id,
      index: note.index,
      title: noteTitle(siteNotes[note.id]),
      featured: note.featured,
      group: note.group,
      ...noteAppearance(note, paper, compact, overview),
      visible: true,
    }));
    const lookup = new Map(nodes.map((n) => [n.id, n]));
    const links = [];
    for (const [a, b] of network.links) {
      if (lookup.has(a.id) && lookup.has(b.id)) links.push([lookup.get(a.id), lookup.get(b.id)]);
    }
    const layout = { nodes, links, overview, line: paper ? "#a4b4c5" : "#526477" };
    const width = slot.offsetWidth, height = slot.offsetHeight;
    if (overview) {
      const key = width + "x" + height;
      if (!positions.has(key)) {
        for (const n of nodes) n.order = network.nodes[n.index].order;
        placeNotes(layout, width, height);
        if (positions.size >= 4) positions.delete(positions.keys().next().value);
        positions.set(
          key,
          nodes.map((n) => [n.x, n.y])
        );
      }
      const coords = positions.get(key);
      for (const n of nodes) {
        [n.x, n.y] = coords[n.index];
      }
    } else {
      nodes[0].radius += 4;
      layout.distance = placeNeighbors(nodes, width, height);
    }
    for (const n of nodes) {
      n.screenX = n.x;
      n.screenY = n.y;
      n.screenRadius = n.radius;
    }
    return layout;
  }

  function stop(slot) {
    slot.graphJob?.abort();
    slot.graphJob = null;
    slot.graphCleanup?.destroy();
    slot.graphCleanup = null;
    slot.layout = null;
    slot.replaceChildren();
  }

  // Change captions in place so a language switch keeps dragged nodes and zoom.
  function updateCaptions(slot) {
    if (!slot.layout) return;
    for (const node of slot.layout.nodes) {
      node.title = noteTitle(siteNotes[node.id]);
    }
    slot.graphCleanup?.redraw();
  }

  async function start(slot, enter = false, keepZoom = false) {
    const previous = keepZoom ? slot.graphCleanup?.transform : null;
    stop(slot);
    if (!current || !slot.offsetWidth) return;
    const overview = slot === global || current === "index";
    if (slot === local) previousSize = [slot.offsetWidth, slot.offsetHeight];
    slot.layout = layoutFor(slot, overview);
    if (enter) startFlight(slot, slot.layout, true);
    const job = new AbortController();
    slot.graphJob = job;
    const slug = current;
    try {
      await loadD3();
      if (job.signal.aborted) return;
      const cleanup = await renderGraph(slot, {
        slug,
        signal: job.signal,
        layout: slot.layout,
        preview,
        navigate(id) {
          if (!byId.has(id)) return;
          if (dialog.open) dialog.close();
          navigate(id);
        },
      });
      if (job.signal.aborted) cleanup?.destroy();
      else {
        slot.graphCleanup = cleanup;
        if (previous) cleanup.reset(previous);
        if (slot === local) cleanup.highlight(filter);
      }
    } catch (error) {
      if (job.signal.aborted) return;
      if (slot === local) endFlight();
      console.warn("Quartz graph could not start", error);
      slot.replaceChildren(
        bilingual(
          document.createElement("p"),
          "当前浏览器无法绘制图谱",
          "This browser couldn’t draw the graph."
        )
      );
      if (slot === local) related.classList.add("graph-links-visible");
    }
  }

  function expandGraph() {
    if (!current || dialog.open) return;
    preview.mount(dialog);
    dialog.showModal();
    start(global);
  }

  expand.addEventListener("click", expandGraph);
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) {
      preview.mount();
      stop(global);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (
      current &&
      event.key.toLowerCase() === "g" &&
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey
    ) {
      event.preventDefault();
      if (dialog.open) dialog.close();
      else expandGraph();
    }
  });
  document.documentElement.addEventListener("site-theme-change", () => {
    if (!current) return;
    endFlight();
    start(local, false, true);
    if (dialog.open) start(global, false, true);
  });
  new ResizeObserver(() => {
    if (
      current &&
      local.offsetWidth &&
      (local.offsetWidth !== previousSize?.[0] || local.offsetHeight !== previousSize?.[1])
    ) {
      endFlight();
      start(local);
    }
  }).observe(local);
  new ResizeObserver(() => {
    if (
      dialog.open &&
      global.offsetWidth &&
      global.graphCleanup &&
      (global.offsetWidth !== global.graphCleanup.width ||
        global.offsetHeight !== global.graphCleanup.height)
    )
      start(global);
  }).observe(global);

  return {
    edgeCount: network.links.length,
    hasNeighbors: (id) => byId.get(id)?.neighbors.size > 0,
    prepareIndex() {
      if (local.offsetWidth && local.offsetHeight) layoutFor(local, true);
    },
    show(id, enter) {
      if (dialog.open) dialog.close();
      pointToLink(null);
      endFlight();
      highlight("");
      const overview = id === "index";
      legend.hidden = !overview;
      localize(host, (el) => {
        el.setAttribute(
          "aria-label",
          overview
            ? t("全部笔记关系图", "Graph of all notes")
            : t("当前笔记的直接链接图", "Notes linked to this note")
        );
        updateCaptions(local);
        updateCaptions(global);
      });
      current = id;
      related.classList.remove("graph-links-visible");
      related.replaceChildren();
      for (const note of byId.get(id)?.neighbors ?? []) {
        const other = note.id;
        const link = document.createElement("a");
        link.href = "#world/" + encodeURIComponent(other);
        bindNoteTitle(link, siteNotes[other]);
        related.append(link);
      }
      start(local, enter);
    },
    depart() {
      if (local.layout) startFlight(local, local.layout, false);
    },
    cancelDeparture: endFlight,
    hide({ returningHome = false } = {}) {
      // A quick jump to an unlinked article can interrupt the overview's arrival.
      if (!returningHome) endFlight();
      current = null;
      if (dialog.open) dialog.close();
      stop(local);
    },
  };
}

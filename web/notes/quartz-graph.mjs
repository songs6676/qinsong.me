import { bilingual, localize } from "../language.mjs";
import { bindNoteTitle, noteTitle } from "./article.mjs";
import { noteHref } from "../navigation.mjs";
import { folderName, journalDate } from "./note-tree.mjs";
import { renderGraph } from "../vendor/quartz-graph/render.mjs";
import { noteAppearance, placeNotes } from "./note-layout.mjs";

const graphTitle = note => journalDate(note) || noteTitle(note);
let library;
function loadD3() {
  if (!library)
    library = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("../vendor/quartz-graph/d3-7.9.0.min.js", import.meta.url);
      script.onload = resolve;
      script.onerror = () => {
        library = null;
        script.remove();
        reject(new Error("Could not load D3"));
      };
      document.head.append(script);
    });
  return library;
}

// Keep the original note index on a filtered map. Only the visible nodes and
// the links between them take part in the simulation.
export function mapLayout(network, selection, notes, slot) {
  const paper = document.documentElement.dataset.theme === "paper";
  const compact = slot.offsetWidth < 480;
  const nodes = selection.map((note, order) => ({
    id: note.id, index: note.index, order, group: note.group, featured: note.featured,
    title: graphTitle(notes[note.id]), visible: true,
    ...noteAppearance(note, paper, compact, true),
  }));
  const lookup = new Map(nodes.map(n => [n.id, n]));
  const links = [];
  for (const [a, b] of network.links) {
    if (lookup.has(a.id) && lookup.has(b.id)) links.push([lookup.get(a.id), lookup.get(b.id)]);
  }
  const layout = { nodes, links, overview: true, line: paper ? "#a4b4c5" : "#526477" };
  placeNotes(layout, slot.offsetWidth, slot.offsetHeight);
  for (const n of nodes) {
    n.screenX = n.x;
    n.screenY = n.y;
    n.screenRadius = n.radius;
  }
  return layout;
}

export function createQuartzGraph(host, notes, network, preview) {
  const local = host.querySelector(".quartz-local-graph");
  const dialog = document.querySelector(".quartz-graph-dialog");
  const global = dialog.querySelector(".quartz-global-graph");
  const related = host.querySelector(".quartz-graph-links");
  const legend = host.querySelector(".graph-legend");
  let selection = network.nodes;
  let filter = "";

  function highlight(name) {
    filter = name;
    for (const b of legend.querySelectorAll("button"))
      b.setAttribute("aria-pressed", String(b.dataset.group === name));
    local.graphCleanup?.highlight(name);
  }

  function updateLegend() {
    legend.replaceChildren();
    for (const group of network.groups) {
      const count = selection.filter(n => n.group === group).length;
      if (!count) continue;
      const b = bilingual(document.createElement("button"),
        folderName(group.name) + " " + count, group.name + " " + count);
      b.type = "button";
      b.dataset.group = group.name;
      b.style.setProperty("--day", group.day);
      b.style.setProperty("--night", group.night);
      b.addEventListener("click", () => highlight(filter === group.name ? "" : group.name));
      legend.append(b);
    }
    const total = local.layout?.links.length ?? 0;
    legend.append(bilingual(document.createElement("span"),
      total + " 条连接", total + (total === 1 ? " link" : " links")));
    highlight("");
  }

  host.querySelector(".quartz-graph-reset").addEventListener("click", () => {
    highlight("");
    local.graphCleanup?.reset();
  });

  function stop(slot) {
    slot.graphJob?.abort();
    slot.graphCleanup?.destroy();
    slot.graphJob = slot.graphCleanup = slot.layout = null;
    slot.replaceChildren();
  }

  function updateCaptions(slot) {
    if (!slot.layout) return;
    for (const node of slot.layout.nodes) node.title = graphTitle(notes[node.id]);
    slot.graphCleanup?.redraw();
  }

  async function start(slot, keepZoom = false) {
    const previous = keepZoom && slot.graphCleanup?.transform;
    stop(slot);
    if (!selection.length || !slot.offsetWidth) return;
    slot.layout = mapLayout(network, selection, notes, slot);
    const job = new AbortController();
    slot.graphJob = job;
    try {
      await loadD3();
      if (job.signal.aborted) return;
      slot.graphCleanup = renderGraph(slot, {
        slug: "index", signal: job.signal, layout: slot.layout, preview,
        navigate(id) {
          if (!Object.hasOwn(notes, id)) return;
          if (dialog.open) dialog.close();
          location.hash = noteHref(id);
        },
      });
      if (previous) slot.graphCleanup.reset(previous);
      if (slot === local) slot.graphCleanup.highlight(filter);
    } catch (error) {
      if (job.signal.aborted) return;
      console.warn("Quartz graph could not start", error);
      slot.replaceChildren(bilingual(document.createElement("p"),
        "当前浏览器无法绘制图谱", "This browser couldn’t draw the graph."));
      if (slot === local) related.classList.add("graph-links-visible");
    }
  }

  function expand() {
    if (dialog.open || !selection.length) return;
    preview.mount(dialog);
    dialog.showModal();
    start(global);
  }
  host.querySelector(".quartz-graph-expand").addEventListener("click", expand);
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    preview.mount();
    stop(global);
  });
  document.addEventListener("keydown", (event) => {
    if (document.body.dataset.view !== "world" || event.key.toLowerCase() !== "g" ||
        !(event.ctrlKey || event.metaKey) || event.shiftKey) return;
    event.preventDefault();
    if (dialog.open) dialog.close();
    else expand();
  });

  for (const slot of [local, global]) {
    localize(slot, updateCaptions);
    new ResizeObserver(() => {
      const chart = slot.graphCleanup;
      if (chart && slot.offsetWidth &&
          (slot.offsetWidth !== chart.width || slot.offsetHeight !== chart.height)) start(slot);
    }).observe(slot);
  }
  document.documentElement.addEventListener("site-theme-change", () => {
    if (local.layout) start(local, true);
    if (dialog.open) start(global, true);
  });

  return {
    warm: () => loadD3().catch(() => {}),
    show(nodes) {
      selection = nodes;
      host.hidden = false;
      related.classList.remove("graph-links-visible");
      related.replaceChildren();
      for (const note of nodes) {
        const link = document.createElement("a");
        link.href = noteHref(note.id);
        bindNoteTitle(link, notes[note.id]);
        related.append(link);
      }
      start(local);
      updateLegend();
    },
    capture() {
      local.graphCleanup?.capture();
      return { slot: local, layout: local.layout };
    },
    hide(nodes = network.nodes) {
      if (dialog.open) dialog.close();
      host.hidden = true;
      selection = nodes;
      stop(local);
    },
  };
}

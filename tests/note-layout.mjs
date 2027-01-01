import assert from "node:assert/strict";
import { noteNetwork, overviewSections, placeNotes, placeNeighbors, noteAppearance } from "../web/notes/note-layout.mjs";
import workbench from "../web/workbench/notes.mjs";

const note = (related, modified) => ({ related, modified, category: "Projects/Ideas" });
const sample = noteNetwork({
  a: note(["a", "b", "c", "missing"], "2026-10-01"),
  b: note(["a"], "2026-12-03"),
  c: note([], "2026-12-08"),
  d: note([], "2026-12-08"),
});
assert.equal(sample.links.length, 2);
assert.equal(sample.nodes[0].neighbors.size, 2);
assert.equal(sample.nodes[3].neighbors.size, 0);
assert.equal(sample.groups.length, 1);
// Extract just this subfolder for the overview. A title or a similarly named
// folder elsewhere must not change a note's category or its links.
const split = noteNetwork({
  r: { category: "References/Thought Experiments", related: [] },
  e: { category: "Thoughts/Thought Experiments", related: ["t"], featured: true },
  child: { category: "Thoughts/Thought Experiments/More", related: [] },
  t: { category: "Thoughts", title: "Thought Experiments", related: ["e"] },
});
assert.deepEqual(split.groups.map(g => [g.name, g.count]), [
  ["Thoughts", 1], ["Thought Experiments", 2], ["References", 1],
]);
assert.equal(split.groups[1].selected, 1);
assert.equal(split.links.length, 1);
assert.equal(split.nodes[1].group, split.groups[1]);
assert.equal(new Set(split.groups.map(g => g.day)).size, 3);
assert.equal(new Set(split.groups.map(g => g.night)).size, 3);
assert(!noteNetwork({ t: { category: "Thoughts", related: [] } }).groups.some(g => g.name === "Thought Experiments"));
assert(sample.nodes[0].activity < sample.nodes[1].activity);
const [hub, , , isolated] = sample.nodes;
assert.deepEqual(noteAppearance(hub, true, false), { tint: hub.group.day, radius: 4 + Math.sqrt(2) });
assert.deepEqual(noteAppearance(hub, false, false), { tint: hub.group.night, radius: 4 + Math.sqrt(2) });
assert.equal(noteAppearance(hub, true, true).radius, 3 + Math.sqrt(2));
assert.equal(noteAppearance(isolated, true, false).radius, 4);
assert.equal(noteAppearance(isolated, true, false, true).radius, 6);

// An isolated selection keeps its category and never gains a fake edge.
const example = noteNetwork(Object.fromEntries(Array.from({length:19}, (_, i) => [
  String(i), {
    category: "Thoughts",
    related: i < 10 ? [String(i + 1)] : [],
    featured: i >= 16
  }
])));
assert.equal(example.groups[0].selected, 3);
assert.equal(example.groups[0].count, 19);
for (const [width, height] of [[280,304], [350,338], [931,353]]) {
  placeNotes(example, width, height);
  const xs = example.nodes.map(n => n.x), ys = example.nodes.map(n => n.y);
  assert(Math.max(...xs) - Math.min(...xs) > width * .5);
  assert(Math.max(...ys) - Math.min(...ys) > height * .45);
  assert.equal(example.links.length, 10);
  for (const n of example.nodes.filter(n => n.featured)) {
    assert.equal(n.neighbors.size, 0);
    assert(n.y >= 55 && height - n.y >= 55);
  }
}
const near = [{}, {}, {}, {}];
for (const width of [120, 222, 350]) {
  const distance = placeNeighbors(near, width, 248);
  assert.equal(distance, width < 200 ? width * .28 : 60);
  for (const n of near.slice(1)) {
    assert(Math.abs(Math.hypot(n.x - width/2, n.y - 124) - distance) < 1e-6);
  }
}
const categories = ["Journal", "References", "Thoughts/Thought Experiments", "Reflections", "Thoughts", "Technical"];
const { groups } = noteNetwork(Object.fromEntries(categories.map((category) => [
  category, { category, related: [] },
])));
assert.deepEqual(groups.map(g => g.name), ["Thoughts", "Technical", "Reflections", "Journal", "Thought Experiments", "References"]);
for (const mode of ["day", "night"]) assert.equal(new Set(groups.map((g) => g[mode])).size, categories.length);

// A reference can have an old Thoughts URL. Only its display category matters.
const library = {
  "thoughts/qualia": { category: "References", related: [], modified: "2027-01-02" },
  article: { category: "Thoughts", related: ["thoughts/qualia"], featured: true, modified: "2027-01-01" },
  entry: { category: "Journal", title: "2026-12-30", related: [], modified: "2027-01-03" },
};
const network = noteNetwork(library);
const sections = overviewSections(network, library);
assert.deepEqual(sections.categories.map(g => g.name), ["Thoughts", "Journal"]);
assert.deepEqual(sections.timeline.map(n => n.id), ["article", "entry"]);
assert.deepEqual(sections.featured.map(n => n.id), ["article"]);
assert.deepEqual(sections.all.map(n => n.id), ["thoughts/qualia", "article", "entry"]);
assert.equal(network.links.length, 1);
assert(network.nodes[1].neighbors.has(network.nodes[0]));

const graph = noteNetwork(workbench);
assert.equal(graph.nodes.length, Object.keys(workbench).length);
assert.equal(
  graph.groups.reduce((sum, g) => sum + g.count, 0),
  graph.nodes.length
);
for (const [a, b] of graph.links) {
  assert(workbench[a.id].related.includes(b.id) || workbench[b.id].related.includes(a.id));
  assert(a.neighbors.has(b) && b.neighbors.has(a));
}
for (const width of [272, 342, 650]) {
  placeNotes(graph, width, 336);
  for (const n of graph.nodes) {
    assert(n.x > 0 && n.x < width && n.y > 0 && n.y < 336);
  }
}

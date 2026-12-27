import assert from "node:assert/strict";
import { noteNetwork, placeNotes, noteAppearance } from "../web/notes/note-layout.mjs";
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
assert(sample.nodes[0].activity < sample.nodes[1].activity);
const [hub, , , isolated] = sample.nodes;
assert.deepEqual(noteAppearance(hub, true, false), { tint: hub.group.day, radius: 4 + Math.sqrt(2) });
assert.deepEqual(noteAppearance(hub, false, false), { tint: hub.group.night, radius: 4 + Math.sqrt(2) });
assert.equal(noteAppearance(hub, true, true).radius, 3 + Math.sqrt(2));
assert.equal(noteAppearance(isolated, true, false).radius, 4);
const categories = ["Thoughts", "Journal", "References"];
const { groups } = noteNetwork(Object.fromEntries(categories.map((category) => [
  category, { category, related: [] },
])));
for (const mode of ["day", "night"]) assert.equal(new Set(groups.map((g) => g[mode])).size, 3);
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

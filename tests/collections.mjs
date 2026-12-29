import assert from "node:assert/strict";

import catalog from "../web/covers/catalog.mjs";
import { turnsPage } from "../web/collections/cover-swipe.mjs";
import { works, picks, groups, bladeRunner, brain, mindWorks, topicGroups, referenced } from "../web/collections/works.mjs";

assert(!turnsPage(21, 340, 16), "a tap with drift");
assert(!turnsPage(45, 340, 460), "a tentative drag");
assert(turnsPage(45, 340, 65), "a short flick");
assert(turnsPage(130, 340, 600), "a deliberate drag");

assert.deepEqual(new Set(works.map(work => work.id)), new Set(Object.keys(catalog)));
for (const id of picks) assert.ok(catalog[id], id);
for (const work of works) assert.ok(groups[work.group], work.group);
for (const id of Object.values(referenced).flat()) assert.ok(catalog[id], id);
for (const work of Object.values(topicGroups).flat()) assert.ok(works.includes(work));
for (const [pair, sequence] of [[bladeRunner, works], [brain, mindWorks]]) {
  const [first, second] = pair.versions;
  assert.ok(first && second && first !== second);
  assert.equal(sequence.indexOf(second), sequence.indexOf(first) + 1);
  assert.equal(pair.labels.length, pair.versions.length);
}

for (const { id } of works) {
  for (const lang of ["zh", "en"]) {
    const image = catalog[id][lang];
    assert.match(image, /^data:image\/svg\+xml,/);
    const svg = decodeURIComponent(image.split(",")[1]);
    assert.match(svg, /<svg /);
    assert.doesNotMatch(svg, /&(?!amp;|lt;)/);
  }
}

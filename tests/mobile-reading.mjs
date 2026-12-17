import assert from "node:assert/strict";
import { readingField, readingAlpha, restoreReading } from "../web/particles/mobile-reading.mjs";
import { clearField } from "../web/particles/field-layout.mjs";

// A restored high-DPI surface must keep the swarm centred without a resize event.
const surface = {
  canvas: { width: 824, height: 1678 },
  setTransform(x, b, c, y, dx, dy) {
    this.scale = [x, y];
    assert.deepEqual([b, c, dx, dy], [0, 0, 0, 0]);
  },
  clearRect(x, y, w, h) {
    assert.deepEqual([x, y, w, h], [0, 0, 340, 692]);
    assert.deepEqual(this.scale, [824 / w, 1678 / h]);
  },
};
for (const previous of [[1, 1], [2, 2]]) {
  surface.scale = previous;
  clearField(surface, 340, 692);
}

const field = (y) => readingField(y, 80, 960, 820, 300);
assert.equal(field(0).count, 300);
assert.equal(readingAlpha(field(80), 299), 1);
assert.equal(field(620).count, 108);
assert.equal(field(960).count, 0);
assert.equal(field(1700).count, 0);
assert.equal(readingAlpha(field(1700), 0), 0);

// Reversing direction must not change the thresholds. A point that leaves
// the active prefix must already be imperceptible at the previous pixel.
let previous = field(0);
for (let y = 1; y <= 960; ++y) {
  const current = field(y);
  assert.ok(current.count <= previous.count);
  assert.ok(current.opacity <= previous.opacity);
  if (current.count < previous.count) {
    assert.ok(readingAlpha(previous, current.count) < 0.004);
  }
  previous = current;
}
assert.equal(readingAlpha(field(0), 299), 1);
const shelf = field(960), opening = field(0);
let restored = restoreReading(shelf, opening, 500);
assert.ok(restored.count > 0 && restored.count < 100);
for (let i = 0; i < 12; i++) {
  const next = restoreReading(restored, opening, 16);
  assert.ok(next.count >= restored.count && next.count <= restored.count + 30);
  restored = next;
}
assert.equal(restored, opening);
assert.equal(restoreReading(restored, shelf, 16), shelf);
assert.equal(restoreReading(opening, null, 16), null);
assert.equal(restoreReading(null, opening, 16), opening);
console.log("PASS: mobile opening, reading budget, soft removal and full stop at covers");

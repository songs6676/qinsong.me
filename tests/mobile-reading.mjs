import assert from "node:assert/strict";
import { readingField, readingAlpha } from "../web/particles/mobile-reading.mjs";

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
console.log("PASS: mobile opening, reading budget, soft removal and full stop at covers");

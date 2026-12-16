import assert from "node:assert/strict";
import { ScrollSwarm } from "../web/particles/scroll-swarm.mjs";
import { updateSwarm, PRESETS } from "../web/particles/swarmalators.mjs";

const field = new ScrollSwarm();
field.setRange(360, 180);
field.layout(
  { left: 300, right: 900, top: 120, bottom: 240 },
  [
    { left: 300, right: 590, top: 650, bottom: 1010 },
    { left: 610, right: 900, top: 650, bottom: 1040 },
  ],
  0,
  1,
  3,
  70
);

const tick = (offset, count) => {
  for (let i = 0; i < count; i++) field.advance(offset);
};
tick(0, 60);
assert.equal(field.release, 0);
tick(90, 1);
assert(field.release > 0 && field.release < 0.5 && field.impulse > 0);
tick(90, 90);
assert.equal(field.release, 0.5);
tick(180, 250);
assert.equal(field.release, 1);
assert.equal(field.impulse, 0);

// The heading is a text obstacle only. The row starts at the artwork.
const besideTitle = { x: 780, y: 445, radius: 3 };
field.avoid(besideTitle, 900);
assert.equal(besideTitle.y, 445);
assert.equal(field.boxes[1].top, 650 - 180 - 3);

// Both sides of the navigation divider belong to the same viewport.
for (const y of [1, 46, 69, 71, 899]) {
  const p = { x: 40, y, radius: 3 };
  field.avoid(p, 900);
  assert.equal(p.y, y);
}

const dots = (distance) =>
  [0, distance].map((x) => ({
    x,
    y: 0,
    phase: x / 2,
    driftX: 0,
    driftY: 0,
    frequencyOffset: 0,
  }));
const opening = dots(4),
  loose = dots(4),
  close = dots(0.05);
const settings = { ...PRESETS[0], noise: 0 };
updateSwarm(opening, 1, settings);
updateSwarm(loose, 1, settings, field.release);
updateSwarm(close, 1, settings, field.release);
assert(opening[0].fx > 0 && loose[0].fx === 0 && close[0].fx < 0);
assert.deepEqual(
  loose.map((p) => p.phase),
  opening.map((p) => p.phase)
);

// A fast scroll can bring an entire cover or the gap between two covers
// over a dot. Neither should trap it or interpolate through the artwork.
for (const [x, y] of [
  [330, 510],
  [600, 500],
  [715, 843],
]) {
  const p = { x, y, radius: 3, pace: 0.5, turn: 1 };
  field.avoid(p, 900);
  assert(p.x < 300 || p.x > 900 || p.y < 470 || p.y > 860);
  assert.deepEqual([p.x, p.y], [p.oldX, p.oldY]);
}
tick(0, 25);
assert(field.returnPull > 0 && field.release < 0.1);
const left = { x: 490, y: 90 },
  right = { x: 715, y: 90 };
field.steer(left, 5);
field.steer(right, 5);
assert(left.vx < 0 && right.vx > 0 && left.vy > 0);
tick(0, 240);
assert.equal(field.release + field.impulse + field.returnPull, 0);
tick(180, 8);
field.setRange(360, 0);
tick(300, 60);
assert.equal(field.release + field.impulse + field.returnPull, 0);
console.log("PASS: scroll dispersion, phase continuity, library bounds, return and non-About isolation");

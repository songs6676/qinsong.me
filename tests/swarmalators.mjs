import assert from "node:assert/strict";
import { phaseColor, PRESETS, TURN, updateSwarm } from "../web/particles/swarmalators.mjs";

const makePair = (distance, offset) => [
  { x: 0, y: 0, phase: 0, frequencyOffset: 0, driftX: 0, driftY: 0 },
  { x: distance, y: 0, phase: offset, frequencyOffset: 0, driftX: 0, driftY: 0 },
];
const settings = { ...PRESETS[0], freeze: false, noise: 0 };

const aligned = makePair(1, 0);
const opposed = makePair(1, Math.PI);
updateSwarm(aligned, 1, settings);
updateSwarm(opposed, 1, settings);
assert.equal(aligned[0].fx, 0.05);
assert.equal(opposed[0].fx, -0.05);
assert.equal(aligned[0].fx + aligned[1].fx, 0);

const close = makePair(0.05, 0);
updateSwarm(close, 1, settings);
assert(close[0].fx < 0, "nearby particles separate even if their phases match");

const pair = makePair(1, 1);
updateSwarm(pair, 1, settings);
assert(pair[1].phase - pair[0].phase < 1, "positive synchronization reduces phase differences");

const negative = makePair(1, 1);
updateSwarm(negative, 1, { ...settings, sync: -0.5 });
assert(negative[1].phase - negative[0].phase > 1, "negative sync separates phases");

const fixed = makePair(1, 1);
fixed[0].frequencyOffset = 0.3;
updateSwarm(fixed, 1, { ...settings, ...PRESETS.find((p) => p.name === "Rainbow Ring"), freeze: true });
assert.deepEqual(
  fixed.map((p) => p.phase),
  [0, 1],
  "freezing common rotation leaves only relative phase"
);
updateSwarm(fixed, 1, { ...settings, freeze: true, sync: 0 });
assert(fixed[0].phase > 0);
assert.equal(fixed[1].phase, 1);
for (const choice of PRESETS) {
  const coincident = makePair(0, 0.1);
  updateSwarm(coincident, 1, { ...settings, ...choice });
  assert(coincident.every((p) => [p.fx, p.fy, p.phase].every(Number.isFinite)));
}

assert.equal(phaseColor(0), "rgb(78,25,61)");
assert.equal(phaseColor(0), phaseColor(TURN));
assert.equal(phaseColor(-0.2), phaseColor(TURN - 0.2));
assert.notEqual(phaseColor(0.3), phaseColor(Math.PI));
assert.notEqual(phaseColor(0, true), phaseColor(0));
const slower = makePair(1, 0);
updateSwarm(slower, 1, settings, 0, 0.25);
assert.equal(slower[0].fx, aligned[0].fx / 4);
assert.equal(slower[0].phase, aligned[0].phase / 4);

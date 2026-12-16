import assert from "node:assert/strict";
import { AboutSwarm, openingBand } from "../web/particles/about-swarm.mjs";
import { PRESETS, updateSwarm } from "../web/particles/swarmalators.mjs";

for (const [start, end, width] of [
  [191, 665, 1220],
  [201, 708, 390],
  [190, 354, 568],
]) {
  const band = openingBand(start, end, width);
  assert(band.top >= start && band.bottom <= end);
  assert(Math.abs(band.top + band.bottom - start - end) < 1e-6);
  assert(band.bottom - band.top <= width);
}

const adaptive = new AboutSwarm("adaptive");
const classic = new AboutSwarm("classic");
const rows = [250, 280, 310, 340].map((top) => ({ left: 300, right: 535, top, bottom: top + 20 }));
adaptive.layout(rows, 0, 1, [{ left: 420, right: 490, top: 20, bottom: 37 }]);
const dot = (x, y, phase = 0) => ({
  x,
  y,
  phase,
  frequencyOffset: 0.35,
  driftX: 0,
  driftY: 0,
  fx: 0,
  fy: 0,
});
const at = (mode, x, y) => {
  const p = dot(x, y);
  mode.steer(p, 1000, 600, 1, 65);
  return p;
};
const source = [dot(10, 20), dot(20, 30, 1), dot(32, 41, 2)];
function step(model, release, topic) {
  const p = structuredClone(source);
  const options = model.advance(topic, release, 0, 1);
  updateSwarm(p, 100, options, release, options.speed);
  return p;
}
for (const release of [0, 1]) {
  const original = structuredClone(source);
  updateSwarm(original, 100, { ...PRESETS[0], noise: 0 }, release);
  assert.deepEqual(step(classic, release), original);
  if (!release) assert.deepEqual(step(adaptive, release), original);
}

adaptive.advance(null, 1, 0, 1);
assert(at(adaptive, 284, 300).fx < 0); // move left, against the weak central pull
assert(at(adaptive, 545, 300).fx > 0);
assert(at(adaptive, 310, 275).fx < 0); // no trap in the gap between rows
assert.equal(at(adaptive, 315, 263).clearance, 0);
assert.equal(at(adaptive, 460, 28).clearance, 0);
assert.equal(at(adaptive, 910, 28).clearance, 1);
assert(at(adaptive, 70, 170).fx > 0);
assert.equal(at(classic, 284, 300).fx, 0);
adaptive.advance(null, 1, 120, 1);
assert.equal(at(adaptive, 315, 143).clearance, 0);
// Full colour in the gaps, with only a narrow fade along the actual lines.
const edge = at(adaptive, 315, 250).clearance;
assert(edge > 0 && edge < 1);
assert.equal(at(adaptive, 315, 310).clearance, 1);
const columns = [
  { left: 200, right: 380, top: 150, bottom: 210 },
  { left: 540, right: 800, top: 255, bottom: 460 },
];
for (const scene of [adaptive, new AboutSwarm()]) {
  scene.layout(columns, 0, 1);
  assert.equal(scene.advance(null, 1, 0, 1).speed, 1);
  assert.equal(scene.opacity, 1);
  assert.equal(at(scene, 460, 232).clearance, 1);
  assert(at(scene, 392, 180).fx > 0);
  assert(at(scene, 525, 290).fx < 0);
}

const quietMode = new AboutSwarm("quiet");
quietMode.layout(rows, 0, 1);
quietMode.advance(null, 1, 120, 1);
const margin = at(quietMode, 315, 310).clearance;
assert(margin > 0 && margin < 1);
assert.equal(at(quietMode, 315, 360).clearance, 1);
quietMode.layout(columns, 0, 1);
quietMode.advance(null, 1, 0, 1);
assert.equal(at(quietMode, 460, 232).clearance, 0);
assert(quietMode.opacity < 0.5);
assert.equal(quietMode.advance(null, 0, 0, 1).speed, 1);
assert.equal(quietMode.opacity, 1);

for (const mode of ["classic", "adaptive", "flock", "quiet"]) {
  const model = new AboutSwarm(mode);
  const normal = step(model, 1);
  for (let i = 0; i < 60; i++) model.advance("meditation", 1, 0, 1);
  const quiet = step(model, 1, "meditation");
  assert(model.settings.sync > PRESETS[0].sync);
  // A lagging dot can speed up to catch its neighbours. Compare the mean
  // phase advance and the remaining phase difference across the group.
  const sum = (list) => list.reduce((total, p) => total + p.phase, 0);
  const span = (list) => list.at(-1).phase - list[0].phase;
  assert(sum(quiet) < sum(normal) && span(quiet) < span(normal) && model.wind < 0.2);
  for (let i = 0; i < 100; i++) model.advance("emergence", 1, 0, 1);
  // Equal phase attracts, opposite phase repels at the same distance.
  const pair = (angle) => {
    const p = [dot(20, 0), dot(60, 0, angle)];
    updateSwarm(p, 100, model.settings, 1);
    return p[0].fx;
  };
  assert(pair(0) > 0 && pair(Math.PI) < 0);
  for (let i = 0; i < 160; i++) model.advance(null, 1, 0, 1);
  assert.deepEqual(step(model, 1), normal);
}
const flock = new AboutSwarm("flock");
assert.deepEqual(step(flock, 0), step(classic, 0));
flock.layout([{ left: 300, right: 700, top: 600, bottom: 1600 }], 0, 1);
flock.advance(null, 1, 400, 1);
assert.equal(flock.opacity, 1);
assert.equal(at(flock, 150, 300).clearance, 1);
assert.equal(at(flock, 850, 300).clearance, 1);
assert.equal(at(flock, 480, 300).clearance, 0);
assert(at(flock, 425, 300).fx < 0 && at(flock, 575, 300).fx > 0);
assert(Math.abs(at(flock, 499.99, 300).fx - at(flock, 500.01, 300).fx) < 0.001);
flock.layout([{ left: 24, right: 366, top: 700, bottom: 1600 }], 0, 1);
const phone = dot(195, 200);
flock.advance(null, 1, 380, 1);
flock.steer(phone, 390, 844, 1, 96);
assert.equal(phone.clearance, 1);
flock.advance(null, 1, 610, 1);
flock.steer(phone, 390, 844, 1, 96);
assert.equal(phone.clearance, 0);

// Two dense groups as seen after a slow scroll. Exercise the actual pair
// forces before the cursor, wind or final speed clamp can hide overshoot.
function denseSwarm(mode) {
  const scene = new AboutSwarm(mode);
  let seed = 312739;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const dense = Array.from({ length: 600 }, (_, i) => {
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * 78;
    const p = dot((i < 400 ? 1000 : 300) + r * Math.cos(a), 500 + r * Math.sin(a), random() * 5);
    p.frequencyOffset = 2 * random() - 1;
    return p;
  });
  for (const topic of [null, "emergence", null]) {
    for (let frame = 0; frame < 200; frame++) {
      const model = scene.advance(topic, 1, 540, 1);
      updateSwarm(dense, 160, model, 1, model.speed);
      for (const p of dense) {
        if (p.vx !== undefined) {
          assert(Math.hypot(p.fx - p.vx, p.fy - p.vy) < 1, "no abrupt velocity change in a dense group");
        }
        p.x += p.fx;
        p.y += p.fy;
        p.vx = p.fx;
        p.vy = p.fy;
      }
    }
  }
}
denseSwarm("adaptive");
denseSwarm("quiet");
denseSwarm("flock");
console.log("PASS: original opening, reading margins, topic responses, dense groups and hover release");

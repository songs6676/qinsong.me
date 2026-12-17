import assert from "node:assert/strict";
import * as m from "../web/particles/frame-clock.mjs";
assert.equal(typeof m.FrameClock, "function", "Missing independent render and simulation clocks.");
function run(hz, lite) {
  const c = new m.FrameClock(lite ? 30 : 45, lite);
  let steps = 0,
    paints = 0,
    prev = -1;
  for (let i = 0; i <= hz * 2; i++) {
    const tick = c.advance((i * 1000) / hz, () => steps++);
    assert(tick.mix >= 0 && tick.mix <= 1);
    if (tick.paint) {
      paints++;
      if (prev !== -1) assert.equal(i - prev, lite ? Math.round(hz / 30) : 1);
      prev = i;
    }
  }
  assert(Math.abs(steps - (lite ? 60 : 90)) <= 1);
  assert(Math.abs(paints - (lite ? 60 : hz * 2)) <= 2);
}
run(60, false);
run(120, false);
run(60, true);
run(120, true);
const c = new m.FrameClock(45, false);
let steps = 0;
c.advance(1, () => steps++);
c.advance(700, () => steps++);
assert(steps <= 3);
const mobile = new m.FrameClock(60, false);
let mobileSteps = 0;
const count = () => mobileSteps++;
for (let i = 0; i <= 120; i++) mobile.advance(i * 1000 / 120, count, 1, true);
assert.equal(mobileSteps, 30);
assert.equal(mobile.advance(1050, count, 1).steps, 1);
assert.equal(mobile.advance(1051, count, 1).steps, 0);
const fraction = mobile.advance(1058, count, 1).mix;
assert.equal(mobile.advance(1058, count, 1, true).mix, fraction);
assert.equal(mobile.advance(1058, count, 1).mix, fraction);
assert.equal(m.lerp(4, 10, 0.5), 7);
assert(Math.abs((1 - m.fade(1000 / 45 / 2, 45)) ** 2 - 0.58) < 1e-10);
console.log(
  "PASS: evenly spaced 60/120 Hz output, mobile divisor, bounded catch-up, interpolation and trail decay"
);

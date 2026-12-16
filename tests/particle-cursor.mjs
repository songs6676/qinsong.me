import assert from "node:assert/strict";
import {
  PointerDot,
  nearbyColor,
  releaseParticles,
  steerAroundPointer,
} from "../web/particles/particle-cursor.mjs";

const at = (x, y, phase = 0) => ({
  x,
  y,
  fx: 0,
  fy: 0,
  kickX: 0,
  kickY: 0,
  sin: Math.sin(phase),
  cos: Math.cos(phase),
});
const mouse = { x: 0, y: 0 };
const near = at(17, 0),
  far = at(400, 0);
steerAroundPointer(near, mouse, 1, false);
steerAroundPointer(far, mouse, 1, true);
assert(near.fx > 0 && near.fy === 0);
assert.equal(far.fx + far.fy, 0);
const orbit = at(110, 0);
steerAroundPointer(orbit, mouse, 1, true);
assert(orbit.fx < 0 && orbit.fy > 0);
releaseParticles([orbit, far], mouse, 1, true);
assert(orbit.kickX > 0 && orbit.kickY === 0);
assert.equal(far.kickX, 0);
const averaged = nearbyColor([at(1, 0, 0.1), at(0, 1, -0.1)], 0, 0, 86, true);
assert.deepEqual(averaged, nearbyColor([at(1, 0), at(0, 1)], 0, 0, 86, true));
assert.notDeepEqual(averaged, nearbyColor([far], 0, 0, 86, true));
assert.deepEqual(nearbyColor([far], 0, 0, 86, true, averaged), averaged);
assert.notDeepEqual(nearbyColor([at(1, 0, 3)], 0, 0, 86, true, averaged), averaged);
const dot = new PointerDot();
dot.move(0, 0, 0);
dot.move(10, 10, 7);
dot.step(17, averaged, false);
assert(dot.stretch > 0 && dot.angle === Math.PI / 4);
let bounced = false;
for (let n = 2; n <= 60; n++) {
  dot.step(n * 17, averaged, false);
  if (dot.stretch < 0) bounced = true;
}
assert(bounced && Math.abs(dot.stretch) < 0.001);
const cover = { x: 130, y: 130, color: [161, 234, 202] };
dot.move(100, 150, 1050, cover);
for (let n = 1; n < 40; n++) dot.step(1050 + n * 17, cover.color, false);
assert(dot.offsetX > 0 && dot.offsetY < 0 && dot.size > 1);
assert.deepEqual(dot.color.map(Math.round), cover.color);
dot.resetColor(false);
assert.deepEqual(dot.color, nearbyColor([], 0, 0, 86, false));
dot.resetColor(true);
assert.deepEqual(dot.color, nearbyColor([], 0, 0, 86, true));

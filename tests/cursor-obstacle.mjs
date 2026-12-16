import assert from "node:assert/strict";
import {
  CURSOR_RADIUS,
  RING_WIDTH,
  particleRadius,
  resolveCursorContact,
  sweepCursor,
} from "../web/particles/cursor-obstacle.mjs";

const particle = (x, y, vx = 0, vy = 0) => ({ x, y, vx, vy, density: 12 });
const outsideRadius = CURSOR_RADIUS + RING_WIDTH / 2 + particleRadius(12);
const close = (a, b) => assert(Math.abs(a - b) < 1e-8);

const sliding = particle(10, 0, -2, 1);
resolveCursorContact(sliding, 0, 0);
close(sliding.x, outsideRadius);
close(sliding.vx, 0);
close(sliding.vy, 1);

const departing = particle(10, 0, 2, 1);
resolveCursorContact(departing, 0, 0);
close(departing.vx, 2);
close(departing.vy, 1);

const headOn = particle(10, 0, -2);
resolveCursorContact(headOn, 0, 0);
close(headOn.x, outsideRadius);
close(headOn.vx, 0);
assert(Math.abs(headOn.vy) > 0.2, "A head-on hit should leave a little movement along the ring.");

for (const centered of [particle(50, 50), particle(50, 50, 1, 1)]) {
  resolveCursorContact(centered, 50, 50);
  close(Math.hypot(centered.x - 50, centered.y - 50), outsideRadius);
}

const onPath = particle(40, 0);
const offPath = particle(40, 60, 1, 2);
sweepCursor([onPath, offPath], 0, 0, 100, 0);
close(onPath.x, 100 + outsideRadius);
assert.deepEqual(offPath, particle(40, 60, 1, 2));

// Every displayed outer radius is both a contact and a swept-drag boundary.
for (const radius of [17, 14.5, 12.01, 5.3, 8.5, 10.99]) {
  const clearance = radius + RING_WIDTH / 2 + particleRadius(12);
  const touching = particle(clearance - 0.1, 0, -2, 1);
  resolveCursorContact(touching, 0, 0, radius);
  close(touching.x, clearance);
  close(touching.vx, 0);
  close(touching.vy, 1);
  const outside = particle(clearance + 0.1, 0);
  resolveCursorContact(outside, 0, 0, radius);
  close(outside.x, clearance + 0.1);
  const onStroke = particle(40, 0);
  sweepCursor([onStroke], 0, 0, 100, 0, radius);
  close(onStroke.x, 100 + clearance);
}

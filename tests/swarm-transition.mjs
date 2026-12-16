import assert from "node:assert/strict";
import { remainderOpacity, startTransfer } from "../web/particles/swarm-transition.mjs";

const dots = [
  { x: 15, y: 384, phase: 0.5 },
  { x: 45, y: 444, phase: 3 },
];
const advance = (next) => {
  const step = next();
  for (const p of dots) {
    p.x += step.dx;
    p.y += step.dy;
  }
  return step;
};
const close = (actual, expected) => assert(Math.abs(actual - expected) < 1e-8);
const forward = startTransfer(dots, 60, 75, 30, 699, 100);
let frame = advance(forward);
assert(frame.dy > 0 && frame.dy < 1, "start without teleporting");
let last = frame;
while (!frame.done) {
  last = frame;
  frame = advance(forward);
  assert(frame.dy > 0 && frame.dy < 11);
  assert(frame.scale > last.scale && frame.offset < last.offset);
}
close(frame.offset, 0);
close(frame.scale, 75);
close(dots[0].y, 669);
close(dots[1].y, 729);
assert(frame.dy < 1);

// Reverse in flight. The new path starts at the live centre and size.
const back = startTransfer(dots, 75, 60, 30, 414);
for (let i = 0; i < 20; i++) frame = advance(back);
close(dots[0].y, 526.5);
const redirect = startTransfer(dots, frame.scale, 75, 30, 699);
frame = advance(redirect);
assert(frame.dy > 0 && frame.dy < 1);
while (!frame.done) frame = advance(redirect);
close(dots[0].y, 669);
close(dots[1].y, 729);
assert.deepEqual(
  dots.map((p) => p.phase),
  [0.5, 3]
);

// No residual dots or travelling side bands on either reading view.
assert.equal(remainderOpacity(0), 1);
assert.equal(remainderOpacity(0.2), 0.5);
assert.equal(remainderOpacity(0.4), 0);
assert.equal(remainderOpacity(1), 0);

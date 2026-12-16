import assert from "node:assert/strict";
import { createContentCollider } from "../web/particles/content-collision.mjs";

const width = 40,
  height = 36;
const rgba = new Uint8ClampedArray(width * height * 4);
for (let y = 5; y < 27; y++) rgba[(y * width + 16) * 4 + 3] = 255;
const collider = createContentCollider({ data: rgba, width, height }, 1, 1);

const throughStroke = { x: 19, y: 15, vx: 6, vy: 1 };
collider.move(throughStroke, 13, 14, 1.4);
assert(throughStroke.x < 15.1);
assert(throughStroke.vx < 1e-8);
assert(throughStroke.vy > 0.9);
assert(throughStroke.y > 14.9, "The particle spends the rest of the step sliding along the stroke.");

const pressedAgainstStroke = { x: 14.6, y: 12, vx: 0, vy: 0 };
for (let i = 0; i < 12; i++) {
  const { x, y } = pressedAgainstStroke;
  pressedAgainstStroke.vx += 1.2;
  pressedAgainstStroke.x += pressedAgainstStroke.vx;
  pressedAgainstStroke.y += pressedAgainstStroke.vy;
  collider.move(pressedAgainstStroke, x, y, 1.4);
  assert(pressedAgainstStroke.x <= 14.600001, "The stroke remains solid while the particle slides.");
}
assert(
  Math.abs(pressedAgainstStroke.y - 12) > 4,
  "Repeated inward force must let the particle move along the stroke."
);

const attractedAroundStroke = { x: 14.6, y: 12, vx: 0, vy: 0 };
for (let i = 0; i < 36; i++) {
  const { x, y } = attractedAroundStroke;
  const distance = Math.hypot(28 - x, 12 - y);
  if (distance < 2) break;
  attractedAroundStroke.vx = 0.72 * attractedAroundStroke.vx + (28 - x) / distance;
  attractedAroundStroke.vy = 0.72 * attractedAroundStroke.vy + (12 - y) / distance;
  attractedAroundStroke.x += attractedAroundStroke.vx;
  attractedAroundStroke.y += attractedAroundStroke.vy;
  collider.move(attractedAroundStroke, x, y, 1.4);
  if (attractedAroundStroke.y >= 5 && attractedAroundStroke.y <= 27) {
    assert(attractedAroundStroke.x <= 14.600001 || attractedAroundStroke.x >= 18.399999);
  }
}
assert(
  attractedAroundStroke.x > 18.4,
  "A particle can reach an attractive point from around the end of the stroke."
);

const throughGap = { x: 19, y: 30, vx: 6, vy: 0 };
collider.move(throughGap, 13, 30, 1.4);
assert.deepEqual(throughGap, { x: 19, y: 30, vx: 6, vy: 0 });

const covered = { x: 16.5, y: 15, vx: 0, vy: 0 };
collider.move(covered, 16.5, 15, 1.4);
assert(Math.abs(covered.x - 16.5) >= 1.4);

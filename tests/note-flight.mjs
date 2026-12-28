import assert from "node:assert/strict";
import { startFlight, prepareFlight, endFlight } from "../web/notes/note-lens.mjs";

// Simulate the hand-off between the viewport canvas and a moving zoomed
// graph. This must not write any layout coordinates into the live swarm.
let now = 0;
Object.defineProperty(globalThis, "performance", { value: { now: () => now }, configurable: true });
const canvas = { classList: new Set(), getBoundingClientRect: () => ({ left: 0, top: 10 }) };
canvas.classList.contains = canvas.classList.has;
globalThis.document = { getElementById: () => canvas, hidden: false };
globalThis.innerHeight = 900;
let hidden = false,
  left = 120;
const slot = {
  classList: {
    add() {
      hidden = true;
    },
    remove() {
      hidden = false;
    },
  },
  getBoundingClientRect: () => ({ left, top: 150, bottom: 550 }),
  graphCleanup: { capture() {} },
};
const a = {
  index: 0, screenX: 20, screenY: 60, screenRadius: 8, visible: true,
  featured: true, tint: "#cb6844",
};
const b = { index: 1, screenX: 40, screenY: 70, screenRadius: 10, visible: true };
const layout = { nodes: [a, b], links: [[a, b]], line: "#ccc", overview: true };
const particles = [
  { x: 12, y: 16, oldX: 8, oldY: 12 },
  { x: 16, y: 22, oldX: 12, oldY: 18 },
];
const baseline = structuredClone(particles);
let lines = 0;
const rings = [];
const ctx = {
  save() {},
  restore() {},
  beginPath() {},
  arc(x, y, radius) {
    rings.push({ x, y, radius, color: this.strokeStyle, width: this.lineWidth });
  },
  moveTo() {},
  lineTo() {
    lines++;
  },
  stroke() {},
};
const draw = (still = false) => prepareFlight(ctx, canvas, particles, 0.5, 0.5, still);
startFlight(slot, layout, true);
assert(hidden);
assert.equal(draw().amount, 0);
assert.deepEqual([a.px, a.py], [10, 14]);
now += 410;
left = 100;
assert.equal(draw().amount, 0.5);
assert.deepEqual([a.px, a.py, a.r], [35, 57, 4]);
assert.equal(rings.length, 2);
assert.deepEqual(rings.at(-1), { x: a.px, y: a.py, radius: a.r + 1.25, color: a.tint, width: 0.5 });
assert.equal(lines, 2);
now += 410;
assert.equal(draw(), undefined);
assert(!hidden);
startFlight(slot, layout, false);
left = 0;
assert.equal(draw().amount, 1);
assert.deepEqual([a.px, a.py], [60, 100]);
now += 410;
assert.equal(draw().amount, 0.5);
startFlight(slot, layout, true);
assert.equal(draw().amount, 0.5);
assert.equal(draw(true), undefined);
assert(!hidden);
assert.deepEqual(particles, baseline);

// A single note has its original network index, not necessarily zero.
// It can be shown before D3 has measured the graph, or below a long article.
const note = { index: 1, radius: 6, visible: true };
const local = { nodes: [note], links: [], overview: false };
const small = {
  ...slot,
  graphCleanup: null,
  getBoundingClientRect: () => ({ left: 100, top: 150, bottom: 350, width: 240, height: 200 }),
};
startFlight(small, local, true);
now += 410;
const partial = draw();
assert.equal(partial.nodes[0], undefined);
assert.equal(partial.nodes[1], note);
assert.equal(partial.focus, note);
assert.deepEqual([note.px, note.py, note.r], [62, 70, 3]);
small.graphCleanup = slot.graphCleanup;
Object.assign(note, { screenX: 80, screenY: 100, screenRadius: 12 });
small.getBoundingClientRect = () => ({ left: 100, top: 850, bottom: 1050 });
assert.equal(draw().focus, null);
assert.deepEqual([note.px, note.py, note.r], [52, 245, 6]);
small.getBoundingClientRect = () => ({ left: 100, top: 950, bottom: 1150 });
assert.deepEqual(draw(), { nodes: [], amount: 0.5, focus: null });
now += 410;
assert.equal(draw(), undefined);
assert(!hidden);
assert.deepEqual(particles, baseline);

// List markers are already measured. They should never wait for a D3 canvas.
startFlight({ ...slot, graphCleanup: null }, { ...layout, list: true }, true);
now += 410;
assert.equal(draw().amount, 0.5);
now += 410;
assert.equal(draw(), undefined);
assert(!hidden);
assert.deepEqual(particles, baseline);

canvas.classList.add("paused");
startFlight(slot, layout, true);
assert.equal(draw(), undefined);
assert(!hidden);
endFlight();
console.log("PASS: note graph hand-off, reverse, interrupted navigation and paused motion");

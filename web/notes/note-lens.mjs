import { drawFeaturedRing } from "../vendor/quartz-graph/render.mjs";

// Only the transition uses the swarm canvas. Quartz takes over the same
// positions for interaction. The home simulation rests during reading.
let flight;
export const inFlight = () => Boolean(flight);
export function endFlight() {
  flight?.reveal?.cancel();
  flight?.slot.classList.remove("in-flight");
  flight = null;
}

export function startFlight(slot, layout, arriving) {
  const canvas = document.getElementById("ecology-field");
  if (!canvas || canvas.classList.contains("paused") || document.hidden) return;
  const box = slot.getBoundingClientRect();
  if (!arriving && (box.bottom < 0 || box.top >= innerHeight)) return;
  slot.graphCleanup?.capture?.();
  const progress = flight ? flight.progress : arriving ? 0 : 1;
  endFlight();
  // A local graph is a subset. Keep each note paired with the same home
  // particle as in the overview, even when it is the only visible node.
  const byParticle = [];
  for (const n of layout.nodes) byParticle[n.index] = n;
  flight = {
    slot,
    layout,
    byParticle,
    box,
    arriving,
    progress,
    from: progress,
    time: performance.now(),
  };
  slot.classList.add("in-flight");
  // Let the unassigned home particles clear before revealing the titles.
  if (layout.list && arriving && !progress) {
    flight.reveal = slot.animate?.({ opacity: [0, 1] }, {
      delay: 220, duration: 290, fill: "backwards", easing: "ease-out",
    });
  }
  canvas.dispatchEvent?.(new Event("graph-flight"));
}

export function prepareFlight(ctx, canvas, particles, mix, units, still) {
  if (!flight) return;
  if (still) return endFlight();
  const { slot, layout, arriving, from, time } = flight;
  const duration = 820 * (arriving ? 1 - from : from);
  const elapsed = performance.now() - time;
  const t = Math.min(1, elapsed / Math.max(1, duration));
  if (t === 1 && (!arriving || layout.list || slot.graphCleanup || elapsed > 2200)) return endFlight();
  const k = (flight.progress = from + ((arriving ? 1 : 0) - from) * t * t * (3 - 2 * t));
  if (arriving) slot.graphCleanup?.capture?.();
  const box = arriving ? slot.getBoundingClientRect() : flight.box;
  // A long note can push the mobile graph below the fold. Dissolve the
  // whole swarm in place instead of crossing the text on the way offscreen.
  if (!layout.overview && (box.top >= innerHeight || box.bottom <= 0)) {
    return { nodes: [], amount: k, focus: null };
  }
  const origin = canvas.getBoundingClientRect();
  for (const n of layout.nodes) {
    const p = particles[n.index];
    if (!p) continue;
    const x = p.oldX + (p.x - p.oldX) * mix;
    const y = p.oldY + (p.y - p.oldY) * mix;
    // The first frame can precede D3's initial layout.
    n.targetX = (box.left + (n.screenX ?? box.width / 2) - origin.left) * units;
    n.targetY = (box.top + (n.screenY ?? box.height / 2) - origin.top) * units;
    n.px = x + (n.targetX - x) * k;
    n.py = y + (n.targetY - y) * k;
    n.r = (n.screenRadius ?? n.radius) * units;
    n.alpha = n.visible ? 1 : 1 - k;
  }
  ctx.save();
  ctx.lineWidth = units;
  ctx.strokeStyle = layout.line;
  ctx.globalAlpha = k * k;
  ctx.beginPath();
  for (const [a, b] of layout.links) {
    if (!a.visible || !b.visible || !particles[a.index] || !particles[b.index]) continue;
    ctx.moveTo(a.px, a.py);
    ctx.lineTo(b.px, b.py);
  }
  ctx.stroke();
  for (const n of layout.nodes) {
    if (n.featured && n.visible && particles[n.index]) {
      drawFeaturedRing(ctx, n.px, n.py, n.r, n.tint, units);
    }
  }
  ctx.restore();
  const active = layout.overview ? null : layout.nodes[0];
  const y = active && box.top + (active.screenY ?? box.height / 2);
  const focus = active?.visible && particles[active.index] && y > 0 && y < innerHeight ? active : null;
  return { nodes: flight.byParticle, amount: k, focus };
}

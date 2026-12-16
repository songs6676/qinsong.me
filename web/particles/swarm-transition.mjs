import { lerp } from "./frame-clock.mjs";

const smooth = (t) => t * t * (3 - 2 * t);

// Unassigned home particles dissolve in place early in the transition.
export function remainderOpacity(morph) {
  return 1 - smooth(Math.min(1, Math.max(0, morph) * 2.5));
}

// Travel at the simulation's fixed 60 Hz. Move the centre only. Each dot
// keeps its own motion and phase while the interaction radius changes.
export function startTransfer(particles, startScale, endScale, x, y, offset = 0) {
  let cx = 0,
    cy = 0;
  for (const p of particles) {
    cx += p.x;
    cy += p.y;
  }
  const dx = x - cx / particles.length;
  const dy = y - cy / particles.length;
  const duration = 40;
  let tick = 0,
    previous = 0;
  return () => {
    const t = Math.min(1, ++tick / duration);
    const eased = t * t * (3 - 2 * t);
    const step = eased - previous;
    previous = eased;
    return {
      dx: dx * step,
      dy: dy * step,
      scale: lerp(startScale, endScale, eased),
      offset: offset * (1 - eased),
      done: t === 1,
    };
  };
}

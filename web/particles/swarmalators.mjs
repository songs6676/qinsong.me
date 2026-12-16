// Adapted for a full-page canvas from Dirk Brockmann's Swarmalators v2.0.6 (CC BY 4.0).
// https://github.com/dirkbrockmann/swarmalators/tree/01659a392801a14270a5bf4f0e6b90cad8285229
import vikO from "../vendor/swarmalators/vik-o.mjs";

export const TURN = Math.PI * 2;
export const MODEL_SIZE = 2.6;
// J, K and frequency spread from the source's src/presets.js. All start without noise.
export const PRESETS = [
  { name: "Makes Me Dizzy", like: 1, sync: 0.51, spread: 0.4439 },
  { name: "Fractions", like: 1, sync: -0.12, spread: 0 },
  { name: "Rainbow Ring", like: 0.5, sync: 0, spread: 0 },
  { name: "Dancing Circus", like: 0.93, sync: -0.88, spread: 0 },
  { name: "Schizo Wobble", like: 1, sync: 0.51, spread: 0.8 },
  { name: "Solar Convection", like: 0.1, sync: 1, spread: 0.8 },
];
const TIME_STEP = 0.1;
// A cursor collision can place multiple centres at the same coordinates.
const MIN_DISTANCE = 0.001;
const SHADES = 1024;
const rgb = vikO.map((hex) => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
});

// Sample the original piecewise RGB interpolator once for inexpensive canvas painting.
const colors = Array.from({ length: SHADES }, (_, i) => {
  const position = (i * (rgb.length - 1)) / (SHADES - 1);
  const index = Math.min(Math.floor(position), rgb.length - 2);
  const amount = position - index;
  return rgb[index].map((from, channel) => Math.round(from + (rgb[index + 1][channel] - from) * amount));
});
const palette = colors.map((c) => "rgb(" + c.join(",") + ")");
// Lift the darkest phases off the winter-blue surface.
const night = colors.map(
  (c) => "rgb(" + c.map((v, i) => Math.round(v * 0.82 + [36, 40, 46][i])).join(",") + ")"
);

function shade(phase) {
  const wrapped = phase % TURN;
  const turn = (wrapped < 0 ? wrapped + TURN : wrapped) / TURN;
  return Math.round(turn * (SHADES - 1));
}

export function phaseChannels(phase) {
  return colors[shade(phase)];
}

export function phaseColor(phase, dark = false) {
  return (dark ? night : palette)[shade(phase)];
}

export function randomFrequencyOffset() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TURN * Math.random());
}

// Scratch space for one synchronous step, reused across frames.
let stiffness = new Float64Array(0);

export function updateSwarm(
  particles,
  scale,
  {
    like,
    sync,
    spread,
    freeze,
    noise,
    nearPull = 0,
    nearAffinity = 0,
    separation = 0,
    phaseRate = 1,
    softCore = 0,
    damping = 0,
  },
  release = 0,
  speed = 1
) {
  const count = particles.length;
  if (damping) {
    if (stiffness.length < count) stiffness = new Float64Array(count);
    else stiffness.fill(0, 0, count);
  }
  // Bound both the force gradient and phase coupling when neighbours overlap.
  // A zero soft core retains the original opening and non-About equations.
  const minimumDistance2 = (scale * Math.max(MIN_DISTANCE, softCore)) ** 2;
  // Attraction fades first. In the open field only close neighbours push
  // apart, so distant particles no longer drive one another to the edges.
  const cohesion = (1 - release) ** 3;
  for (const p of particles) {
    p.cos = Math.cos(p.phase);
    p.sin = Math.sin(p.phase);
    p.phaseStep = (freeze ? 0 : phaseRate) + spread * p.frequencyOffset;
    p.fx = p.driftX;
    p.fy = p.driftY;
  }

  // Both sides of each pair get equal and opposite motion and phase coupling.
  for (let i = 0; i < count; i++) {
    const a = particles[i];
    for (let j = i + 1; j < count; j++) {
      const b = particles[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const inverse = scale / Math.sqrt(Math.max(minimumDistance2, dx * dx + dy * dy));
      const cosDifference = a.cos * b.cos + a.sin * b.sin;
      const sinDifference = a.cos * b.sin - a.sin * b.cos;
      const near = Math.max(0, inverse - 3);
      // A compact neighbourhood keeps attraction local when the page opens up.
      // At its edge (distance = .8 * scale) the extra force falls to zero.
      const local =
        nearPull && inverse > 1.25
          ? (1 - 1.25 / inverse) * (nearPull + nearAffinity * cosDifference)
          : 0;
      const force =
        (local +
          cohesion * (1 + like * cosDifference * inverse) -
          (1 - release) * inverse * inverse -
          release * (1 + separation) * near * near) /
        count;
      const phaseCoupling = (sync * sinDifference * inverse) / count;
      if (damping && force !== 0) {
        // Opposing forces can cancel even in a tightly packed cluster.
        const magnitude = Math.abs(force);
        stiffness[i] += magnitude;
        stiffness[j] += magnitude;
      }
      a.fx += dx * force;
      a.fy += dy * force;
      b.fx -= dx * force;
      b.fy -= dy * force;
      a.phaseStep += phaseCoupling;
      b.phaseStep -= phaseCoupling;
    }
  }

  const dt = TIME_STEP * speed;
  const wiggle = noise * Math.sqrt(dt) * scale;
  const limit = damping ? (0.006 * scale) / damping : Infinity;
  for (let i = 0; i < count; i++) {
    const p = particles[i];
    // Shorten the spatial step near stiff neighbours, keeping the phase
    // clock, scroll impulse, pointer and text contacts independent.
    const step = damping ? dt / (1 + (dt * damping * stiffness[i]) / 3.4) : dt;
    p.fx *= step;
    p.fy *= step;
    if (damping) {
      // Limit sudden changes of velocity, not sustained movement.
      const dx = p.fx - p.driftX,
        dy = p.fy - p.driftY;
      const change = Math.hypot(dx, dy);
      if (change > limit) {
        p.fx = p.driftX + (dx * limit) / change;
        p.fy = p.driftY + (dy * limit) / change;
      }
    }
    p.driftX = p.fx;
    p.driftY = p.fy;
    if (wiggle) {
      p.fx += wiggle * (Math.random() - 0.5);
      p.fy += wiggle * (Math.random() - 0.5);
    }
    p.oldPhase = p.phase;
    p.phase += p.phaseStep * dt;
  }
}

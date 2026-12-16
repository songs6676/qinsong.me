import { phaseChannels } from "./swarmalators.mjs";

export const DOT_SIZE = 12;
const ink = [0, 0, 0],
  ice = [255, 255, 255];
const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));

// Circular mean keeps neighbours on either side of phase zero the same hue.
export function nearbyColor(particles, x, y, reach, paper, carried) {
  let sin = 0,
    cos = 0;
  for (const p of particles) {
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d2 >= reach * reach) continue;
    const weight = (1 - Math.sqrt(d2) / reach) ** 2;
    sin += p.sin * weight;
    cos += p.cos * weight;
  }
  const base = paper ? ink : ice;
  const mix = Math.min(paper ? 0.88 : 0.68, Math.hypot(sin, cos) * 0.7);
  // Once clear of the swarm, carry its colour across empty space to the switch.
  if (carried && mix < 0.14) return carried;
  if (!mix) return base;
  const tint = phaseChannels(Math.atan2(sin, cos));
  return base.map((v, i) => v + (tint[i] - v) * mix);
}

export class PointerDot {
  constructor(paper = true) {
    this.resetColor(paper);
  }
  resetColor(paper) {
    this.color = [...(paper ? ink : ice)];
  }
  angle = 0;
  stretch = 0;
  velocity = 0;
  speed = 0;
  size = 1;
  offsetX = 0;
  offsetY = 0;

  move(x, y, now, cover) {
    const dt = now - this.time;
    if (dt > 0 && dt < 120) {
      const dx = x - this.x,
        dy = y - this.y;
      const speed = Math.hypot(dx, dy) / Math.max(dt, 5);
      this.speed = Math.min(1, Math.max(0, speed - 0.35) / 1.35);
      if (this.speed) this.angle = Math.atan2(dy, dx);
    } else this.speed = 0;
    this.x = x;
    this.y = y;
    this.time = now;
    this.cover = cover;
  }

  // Fixed 60 Hz spring. Only the silhouette and magnetic offset lag the mouse.
  step(now, tint, pressed) {
    const target = now - this.time < 38 ? this.speed * 0.44 : 0;
    this.velocity = (this.velocity + (target - this.stretch) * 0.26) * 0.66;
    this.stretch += this.velocity;
    const cover = this.cover;
    const dx = cover ? clamp((cover.x - this.x) * 0.2, 16) : 0;
    const dy = cover ? clamp((cover.y - this.y) * 0.2, 16) : 0;
    this.offsetX += (dx - this.offsetX) * 0.28;
    this.offsetY += (dy - this.offsetY) * 0.28;
    this.size += ((cover ? 1.42 : pressed ? 0.9 : 1) - this.size) * 0.28;
    const rgb = cover?.color ?? tint;
    for (let i = 0; i < 3; i++) this.color[i] += (rgb[i] - this.color[i]) * 0.2;
  }

  paint(element) {
    const w = this.size * (1 + this.stretch),
      h = this.size / (1 + this.stretch * 0.7);
    const x = this.x + this.offsetX - DOT_SIZE / 2,
      y = this.y + this.offsetY - DOT_SIZE / 2;
    element.style.transform = `translate3d(${x}px,${y}px,0) rotate(${this.angle}rad) scale(${w},${h})`;
    element.style.backgroundColor = "rgb(" + this.color.map(Math.round).join(",") + ")";
  }
}

// Keep the interaction radius in screen pixels.
export function steerAroundPointer(p, mouse, units, holding) {
  const dx = p.x - mouse.x,
    dy = p.y - mouse.y;
  const distance = Math.hypot(dx, dy) / units;
  const reach = holding ? 360 : 54;
  if (distance < 0.01 || distance >= reach) return;
  const weight = 1 - distance / reach;
  const radial = holding ? clamp((48 - distance) * 0.15, 7) * weight : 5.8 * weight ** 2;
  const angular = holding ? Math.min(distance * 0.086, 6.2) * weight : 0;
  p.fx += (dx * radial - dy * angular) / distance;
  p.fy += (dy * radial + dx * angular) / distance;
}

export function releaseParticles(particles, mouse, units, held) {
  const reach = (held ? 340 : 105) * units;
  for (const p of particles) {
    const dx = p.x - mouse.x,
      dy = p.y - mouse.y;
    const distance = Math.hypot(dx, dy);
    if (!distance || distance >= reach) continue;
    const speed = (units * (held ? 18 : 5) * (1 - distance / reach)) / distance;
    p.kickX = dx * speed;
    p.kickY = dy * speed;
  }
}

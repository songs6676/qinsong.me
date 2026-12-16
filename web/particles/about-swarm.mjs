// All coordinates except CSS layout and scroll distances use simulation units.
import { PRESETS } from "./swarmalators.mjs";

// Keep the opening round even if a short screen or a long greeting limits its height.
export function openingBand(start, end, width) {
  const height = Math.min(Math.max(1, end - start), width * 0.76, 416);
  const top = (start + end - height) / 2;
  return { top, bottom: top + height };
}

const smooth = (t) => {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
};

function distance(x, y, box) {
  const dx = Math.max(box.left - x, 0, x - box.right);
  const dy = Math.max(box.top - y, 0, y - box.bottom);
  return Math.hypot(dx, dy);
}

export class AboutSwarm {
  calm = 0;
  explore = 0;
  rows = [];
  reverseRows = [];
  labels = [];
  settings = { ...PRESETS[0], freeze: false, noise: 0 };

  constructor(mode) {
    this.flock = mode === "flock";
    this.wholeColumn = this.flock || mode === "quiet";
    this.adaptive = !this.wholeColumn && mode !== "classic";
  }

  layout(rects, scroll, units, labels = []) {
    const box = (r, offset) => ({
      left: r.left * units,
      right: r.right * units,
      top: (r.top + offset) * units,
      bottom: (r.bottom + offset) * units,
    });
    this.rows = rects.map((r) => box(r, scroll));
    this.labels = labels.map((r) => box(r, 0));
    if (this.adaptive) this.reverseRows = [...this.rows].reverse();
    // Only the quiet and flock comparisons avoid the entire column.
    if (this.wholeColumn && this.rows.length) {
      this.rows = [
        this.rows.reduce((a, b) => ({
          left: Math.min(a.left, b.left),
          right: Math.max(a.right, b.right),
          top: Math.min(a.top, b.top),
          bottom: Math.max(a.bottom, b.bottom),
        })),
      ];
    }
  }

  advance(topic, release, scroll, units) {
    // At 60 Hz, ramp the active response up over several frames.
    const rise = this.adaptive ? 0.07 : 0.038;
    const fall = this.adaptive ? 0.945 : 0.955;
    const ease = (v, on) => (on ? v + rise * (1 - v) : v < 0.001 ? 0 : v * fall);
    const calm = (this.calm = ease(this.calm, topic === "meditation"));
    const explore = (this.explore = ease(this.explore, topic === "emergence"));
    const reading = this.wholeColumn ? release : 0;
    const quiet = this.wholeColumn ? release : release * (calm + explore);
    const original = PRESETS[0];
    const s = this.settings;
    s.speed = this.adaptive ? 1 - 0.62 * calm : (1 - 0.62 * quiet) * (1 - 0.48 * calm);
    if (this.adaptive) {
      // Keep the original phase and gust speeds. Ease only the strong local
      // pull on Emergence and soften the response inside a dense cluster.
      s.sync = original.sync + 3.8 * calm + 0.6 * explore;
      s.spread = original.spread * (1 - 0.55 * calm) + 0.24 * explore;
      s.phaseRate = 1 - 0.7 * calm;
      s.nearPull = release * (2.2 + 1.5 * calm + 6 * explore);
      s.nearAffinity = release * (1.9 + 14 * explore);
      s.separation = release * (1.7 + calm + 1.6 * explore);
      s.softCore = 0.035 * release;
      s.damping = release;
      this.wind = 0.94 * (1 - 0.9 * calm);
      this.opacity = 1;
    } else if (this.flock) {
      // Retain full colour away from the copy. On Emergence, favour
      // like-coloured neighbours but let their phases drift apart.
      s.sync = original.sync + 3.8 * calm + 0.18 * explore - reading * (0.08 + 0.73 * explore);
      s.phaseRate = (1 - 0.36 * reading) * (1 - 0.65 * calm);
      s.spread = original.spread * (1 - 0.42 * reading) * (1 - 0.55 * calm - 0.9 * explore);
      s.nearPull = reading * (1.66 + 0.45 * calm - 1.42 * explore);
      s.nearAffinity = reading * (2.14 + 3.62 * explore);
      s.separation = reading * (1.14 + 0.18 * calm - 0.1 * explore);
      s.softCore = 0.036 * reading;
      this.wind = (1 - 0.9 * calm) * (1 - 0.36 * reading - 0.22 * explore);
      this.gust = 0.158 * (1 - 0.9 * calm);
      this.opacity = 1;
    } else {
      s.sync = original.sync + calm * 3.8 + explore * 0.18;
      s.spread = original.spread * (1 - 0.4 * quiet) * (1 - 0.55 * calm) + 0.08 * explore;
      s.phaseRate = (1 - 0.65 * quiet) * (1 - 0.65 * calm);
      s.softCore = 0.03 * quiet;
      s.nearPull = 0.42 * reading + release * (0.45 * calm + 0.8 * explore);
      s.nearAffinity = 0.38 * reading + release * 3.2 * explore;
      s.separation = 0.32 * reading + release * (0.18 * calm + 0.4 * explore);
      this.wind = (1 - 0.9 * calm) * (1 - 0.65 * reading);
      this.opacity = 1 - 0.59 * smooth(reading);
      this.gust = this.wholeColumn ? 0.72 * (1 - 0.9 * calm) : this.wind;
    }
    this.release = release;
    this.strength = release * (1 - 0.74 * calm);
    this.offset = scroll * units;
    return s;
  }

  steer(p, width, height, units, clipTop, impulse = 0) {
    p.clearance = 1;
    if (!this.release) return;
    if (this.adaptive) return this.steerPastText(p, width, height, units, clipTop);
    // The navigation is not a wall. Dots fade around individual labels.
    if (p.y < clipTop) {
      for (const label of this.labels) {
        p.clearance = Math.min(p.clearance, smooth(distance(p.x, p.y, label) / (15 * units)));
      }
    }
    const x = p.x,
      y = p.y + this.offset;
    if (!this.wholeColumn) {
      for (const row of this.rows) {
        p.clearance = Math.min(p.clearance, smooth((distance(x, y, row) / units - 4) / 20));
      }
      return;
    }
    const area = this.rows[0];
    if (!area) return;
    const d = distance(x, y, area) / units;
    if (this.flock) {
      p.clearance = Math.min(p.clearance, smooth((d - 14) / 52));
      // Steer towards either margin with a continuous force across the
      // centre. A dot can cross over without a change of group or phase.
      const mid = (area.left + area.right) / 2;
      const side = Math.tanh((x - mid) / (50 * units));
      const margin = Math.min(area.left, width - area.right) / units;
      // On tablets move out past the text first, then descend along it.
      const across = smooth((margin - 95) / 35);
      const room = smooth((margin - 130) / 42);
      const left = area.left / 2,
        right = (area.right + width) / 2;
      const sideX = left + ((right - left) * (1 + side)) / 2;
      const top = area.top - this.offset;
      const sideY = height * (0.54 - 0.115 * side) + Math.max(-height, top - height * 0.4) * 0.16;

      // Narrow viewports have space above the copy instead. As it scrolls
      // away, fade the swarm there rather than squeezing it into the header.
      const gap = top - clipTop;
      const gapX = mid + side * width * 0.21 * smooth((width / units - 490) / 205);
      const gapY = clipTop + Math.max(0, gap) / 2;
      const open = smooth((gap / units - 32) / 115) * smooth((p.y - clipTop) / (38 * units));
      p.clearance *= room + (1 - room) * open;
      const xGoal = across * sideX + (1 - across) * gapX;
      const yGoal = room * sideY + (1 - room) * gapY;
      p.fx += this.strength * (0.005 + 0.046 * impulse) * (xGoal - p.x);
      p.fy += this.strength * (0.0048 + 0.02 * impulse + 0.024 * (1 - room)) * (yGoal - p.y);
      return;
    }
    // Let the page pass over a dot without kicking it to the other side.
    // Feather the margin even when the column fills a narrow screen.
    p.clearance = Math.min(p.clearance, smooth((d - 18) / 92));
    const side = Math.max(-1, Math.min(1, (x - (area.left + area.right) / 2) / (70 * units)));
    const drift = 0.32 * units * side * (1 - smooth(d / 148));
    p.fx += this.strength * (drift + (width / 2 - x) * 0.0001);
    p.fy += this.strength * (height / 2 - p.y) * 0.0001;
  }

  // Find the shortest unobstructed way through adjacent text rows. The
  // buffer joins narrow gaps so they cannot become traps for a moving dot.
  steerPastText(p, width, height, units, clipTop) {
    const gain = this.strength;
    p.fx += (width / 2 - p.x) * 0.00065 * gain;
    p.fy += (height / 2 - p.y) * 0.00065 * gain;
    // Only the actual controls repel particles, never a header-wide bar.
    if (p.y < clipTop) {
      for (const label of this.labels) {
        const dx = p.x - Math.max(label.left, Math.min(p.x, label.right));
        const dy = p.y - Math.max(label.top, Math.min(p.y, label.bottom));
        const distance = Math.hypot(dx, dy) / units;
        if (distance >= 15) continue;
        const push = this.release * (1 - distance / 15);
        p.fx += dx * push * 0.35;
        p.fy += dy * push * 0.35;
        p.clearance = Math.min(p.clearance, distance / 9);
      }
      return;
    }
    const x = p.x,
      y = p.y + this.offset;
    const pad = Math.max(8 * units, Math.min(24 * units, width * 0.04));
    let nearest = 54 * units;
    let dx = 0,
      dy = 0;
    for (const r of this.rows) {
      const a = x - Math.max(r.left, Math.min(x, r.right));
      const b = y - Math.max(r.top, Math.min(y, r.bottom));
      if (Math.abs(a) >= nearest || Math.abs(b) >= nearest) continue;
      const distance = Math.hypot(a, b);
      if (distance < nearest) {
        nearest = distance;
        dx = a;
        dy = b;
      }
    }
    if (nearest < pad) {
      // Scroll can move text over an existing particle. Fade only while
      // crossing a line, without teleporting the dot or smearing the type.
      p.clearance = Math.max(0, (nearest - 4 * units) / (pad - 4 * units));
      let left = x,
        right = x,
        top = y,
        bottom = y;
      for (let pass = 0; pass < 2; pass++) {
        const rows = pass ? this.reverseRows : this.rows;
        for (const r of rows) {
          if (y > r.top - pad && y < r.bottom + pad && left < r.right + pad && right > r.left - pad) {
            left = Math.min(left, r.left - pad);
            right = Math.max(right, r.right + pad);
          }
          if (x > r.left - pad && x < r.right + pad && top < r.bottom + pad && bottom > r.top - pad) {
            top = Math.min(top, r.top - pad);
            bottom = Math.max(bottom, r.bottom + pad);
          }
        }
      }
      dx = x - left < right - x ? left - x : right - x;
      dy = y - top < bottom - y ? top - y : bottom - y;
      if (Math.abs(dx) < Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    const fade = 1 - nearest / (54 * units);
    const push = (this.release * 2.65 * units * fade * fade) / (Math.hypot(dx, dy) || 1);
    p.fx += dx * push;
    p.fy += dy * push;
  }
}

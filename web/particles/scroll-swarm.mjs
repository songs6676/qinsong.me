// Advance at 60 Hz, independently of wheel event rate.
export class ScrollSwarm {
  release = 0;
  impulse = 0;
  returnPull = 0;
  range = 0;
  boxes = [];

  setRange(gap, maxScroll) {
    this.range = Math.max(0, Math.min(gap * 0.62, maxScroll));
    if (!this.range) this.release = this.impulse = this.returnPull = 0;
  }

  advance(scroll) {
    if (!this.range || (!scroll && !this.release && !this.impulse && !this.returnPull)) return;
    const target = Math.min(1, Math.max(0, scroll / this.range));
    const change = (target - this.release) * 0.12;
    this.release = Math.abs(change) < 0.0001 ? target : this.release + change;
    this.impulse = this.impulse * (change < 0 ? 0.75 : 0.96) + Math.max(0, change);
    this.returnPull = this.returnPull * (change > 0 ? 0.75 : 0.955) + Math.max(0, -change);
    if (this.impulse < 0.0001) this.impulse = 0;
    if (this.returnPull < 0.0001) this.returnPull = 0;
    for (const box of this.boxes) {
      box.top = box.start - scroll * this.scale;
      box.bottom = box.end - scroll * this.scale;
    }
  }

  // Use the whole caption and cover as one obstacle. Adjacent covers share
  // an edge so a moving row can't squeeze dots into its narrow gutters.
  layout(intro, cards, scroll, scale, radius, clipTop = 0) {
    this.scale = scale;
    this.clipTop = clipTop * scale;
    const box = (r) => ({
      left: r.left * scale - 2 * radius,
      right: r.right * scale + 2 * radius,
      start: (r.top + scroll) * scale - 2 * radius,
      end: (r.bottom + scroll) * scale + 2 * radius,
    });
    this.boxes = [box(intro)];
    let previous;
    for (const card of cards) {
      const bounds = box(card);
      bounds.start = (card.top + scroll) * scale - radius;
      if (previous && previous.top === card.top) {
        const row = this.boxes.at(-1);
        row.right = Math.max(row.right, bounds.right);
        row.end = Math.max(row.end, bounds.end);
      } else {
        this.boxes.push(bounds);
      }
      previous = card;
    }
  }

  // A straight line back to the opening can run through the introduction.
  // Follow the nearer side until there is a clear path to the gap.
  steer(p, speed) {
    for (const box of this.boxes) {
      const above = box === this.boxes[0];
      const dy = above ? box.bottom - p.y : p.y - box.top;
      if (dy <= 0) continue;
      const side = p.x < (box.left + box.right) / 2 ? -1 : 1;
      const inside = p.x > box.left && p.x < box.right;
      const behind = above ? p.y <= box.top : p.y >= box.bottom;
      p.vx = inside && behind ? side * speed : 0;
      p.vy = (above ? 1 : -1) * Math.min(dy + 0.1, speed);
      return;
    }
  }

  avoid(p, height) {
    // Content scrolled underneath the navigation is clipped out of the page.
    if (p.y < this.clipTop) return;
    const margin = p.radius * 2;
    for (const b of this.boxes) {
      if (p.x <= b.left || p.x >= b.right || p.y <= b.top || p.y >= b.bottom) continue;
      const left = p.x - b.left,
        right = b.right - p.x;
      const up = b.top > margin ? p.y - b.top : Infinity;
      const down = b.bottom < height - margin ? b.bottom - p.y : Infinity;
      const nearest = Math.min(left, right, up, down);
      if (nearest === left || nearest === right) {
        p.x = nearest === left ? b.left - margin : b.right + margin;
        const angle = 0.4 + p.pace;
        p.direction = nearest === left ? Math.PI - angle : angle;
      } else {
        p.y = nearest === up ? b.top - 0.05 : b.bottom + margin;
        p.direction = (nearest === up ? -1 : 1) * (Math.PI / 2 + p.turn * p.pace);
      }
      p.oldX = p.x;
      p.oldY = p.y;
    }
  }
}

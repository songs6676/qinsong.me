const directions = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [0.707, 0.707],
  [-0.707, 0.707],
  [-0.707, -0.707],
  [0.707, -0.707],
];

export function createContentCollider({ data, width, height }, scaleX, scaleY) {
  function overlaps(x, y, radius, normal) {
    const cx = x * scaleX;
    const cy = y * scaleY;
    const rx = radius * scaleX;
    const ry = radius * scaleY;
    let found = false;
    for (let row = Math.max(0, Math.floor(cy - ry)); row < Math.min(height, cy + ry); row++) {
      const dy = (cy - Math.max(row, Math.min(row + 1, cy))) / ry;
      for (let col = Math.max(0, Math.floor(cx - rx)); col < Math.min(width, cx + rx); col++) {
        if (data[(row * width + col) * 4 + 3] < 96) continue;
        const dx = (cx - Math.max(col, Math.min(col + 1, cx))) / rx;
        const distance = dx * dx + dy * dy;
        if (distance >= 1) continue;
        if (!normal) return true;
        if (distance < normal.distance) {
          normal.distance = distance;
          normal.x = dx;
          normal.y = dy;
        }
        found = true;
      }
    }
    return found;
  }

  function stopInward(p, nx, ny) {
    const length = Math.hypot(nx, ny);
    if (!length) return;
    nx /= length;
    ny /= length;
    const inward = Math.min(0, p.vx * nx + p.vy * ny);
    p.vx -= inward * nx;
    p.vy -= inward * ny;
  }

  function trace(x, y, dx, dy, radius) {
    const samples = Math.ceil(Math.max(Math.abs(dx * scaleX), Math.abs(dy * scaleY)) * 2);
    for (let i = 1; i <= samples; i++) {
      let hit = i / samples;
      if (!overlaps(x + dx * hit, y + dy * hit, radius)) continue;
      let clear = (i - 1) / samples;
      for (let j = 0; j < 4; j++) {
        const middle = (clear + hit) / 2;
        if (overlaps(x + dx * middle, y + dy * middle, radius)) hit = middle;
        else clear = middle;
      }
      const normal = { x: 0, y: 0, distance: 1 };
      overlaps(x + dx * hit, y + dy * hit, radius, normal);
      const length = Math.hypot(normal.x, normal.y);
      const stepLength = Math.hypot(dx, dy);
      return {
        x: x + dx * clear,
        y: y + dy * clear,
        nx: length ? normal.x / length : -dx / stepLength,
        ny: length ? normal.y / length : -dy / stepLength,
        remaining: 1 - clear,
      };
    }
    return null;
  }

  function eject(p, radius, cursor) {
    const limit = Math.hypot(width, height);
    for (let distance = 1; distance <= limit; distance++) {
      for (const [nx, ny] of directions) {
        const x = p.x + (nx * distance) / scaleX;
        const y = p.y + (ny * distance) / scaleY;
        if (cursor && Math.hypot(x - cursor.x, y - cursor.y) < cursor.radius + radius) continue;
        if (overlaps(x, y, radius)) continue;
        p.x = x;
        p.y = y;
        stopInward(p, nx / scaleX, ny / scaleY);
        return true;
      }
    }
    return false;
  }

  return {
    move(p, fromX, fromY, radius, cursor = null) {
      if (overlaps(fromX, fromY, radius)) {
        // The layout may move over a particle when it scrolls or changes.
        if (overlaps(p.x, p.y, radius)) {
          if (eject(p, radius, cursor)) p.trail?.splice(0);
        }
        return;
      }
      const dx = p.x - fromX;
      const dy = p.y - fromY;
      const hit = trace(fromX, fromY, dx, dy, radius);
      if (!hit) return;

      const { nx, ny, remaining } = hit;
      const tx = -ny;
      const ty = nx;
      const tangent = dx * tx + dy * ty;
      const inward = -(dx * nx + dy * ny);
      const nudge = Math.min(0.5, inward * 0.6);
      const nearlyHeadOn = nudge > Math.abs(tangent);
      const slide = nearlyHeadOn ? (p.turn ?? (p.type === 1 ? -1 : 1)) * nudge : tangent;
      stopInward(p, nx, ny);
      if (nearlyHeadOn) {
        const sideways = slide - (p.vx * tx + p.vy * ty);
        p.vx += sideways * tx;
        p.vy += sideways * ty;
      }

      // Spend the rest of this step along the edge. Sweep again near corners.
      const slideX = (tx * slide + nx * 0.04) * remaining;
      const slideY = (ty * slide + ny * 0.04) * remaining;
      const corner = trace(hit.x, hit.y, slideX, slideY, radius);
      p.x = corner?.x ?? hit.x + slideX;
      p.y = corner?.y ?? hit.y + slideY;
      if (corner) stopInward(p, corner.nx, corner.ny);
      if (cursor && Math.hypot(p.x - cursor.x, p.y - cursor.y) < cursor.radius + radius) {
        if (eject(p, radius, cursor)) p.trail?.splice(0);
      }
      return hit;
    },
  };
}

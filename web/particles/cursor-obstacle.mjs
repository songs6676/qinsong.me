export const CURSOR_RADIUS = 11;
export const RING_WIDTH = 0.9;

export function particleRadius(density) {
  return 1.35 + 0.22 * Math.min(1, density / 12);
}

// Project onto the rim and deflect near head-on hits along the circle.
export function resolveCursorContact(p, x, y, radius = CURSOR_RADIUS) {
  const dx = p.x - x;
  const dy = p.y - y;
  const clearance = radius + RING_WIDTH / 2 + (p.radius ?? particleRadius(p.density));
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared >= clearance * clearance) return;

  const distance = Math.sqrt(distanceSquared);
  const speed = distance === 0 ? Math.hypot(p.vx, p.vy) : 0;
  const nx = distance ? dx / distance : speed ? -p.vx / speed : 1;
  const ny = distance ? dy / distance : speed ? -p.vy / speed : 0;
  p.x = x + nx * clearance;
  p.y = y + ny * clearance;
  const inward = Math.min(0, p.vx * nx + p.vy * ny);
  p.vx -= inward * nx;
  p.vy -= inward * ny;
  const tangent = -p.vx * ny + p.vy * nx;
  const slip = Math.min(0.25, -inward * 0.35);
  if (slip > Math.abs(tangent)) {
    const correction = (p.turn ?? (p.type === 1 ? -1 : 1)) * slip - tangent;
    p.vx -= correction * ny;
    p.vy += correction * nx;
  }
}

// Sample the pointer path so a fast stroke can push particles between events.
export function sweepCursor(particles, fromX, fromY, toX, toY, radius = CURSOR_RADIUS, onPush) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (radius / 2)));
  for (let i = 1; i <= steps; i++) {
    const x = fromX + (dx * i) / steps;
    const y = fromY + (dy * i) / steps;
    for (const particle of particles) {
      const { x: oldX, y: oldY } = particle;
      resolveCursorContact(particle, x, y, radius);
      if (onPush && (particle.x !== oldX || particle.y !== oldY)) onPush(particle, oldX, oldY, x, y);
    }
  }
}

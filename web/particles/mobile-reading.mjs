const smooth = (x) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

// Keep the particle order stable. Fade each batch out before taking it out
// of the simulation so scrolling back reveals the same points, in reverse.
const feather = 36;
export function readingField(y, start, end, height, total) {
  if (y >= end) return { count: 0, cutoff: 0, opacity: 0 };
  const span = end - start;
  const reading = smooth((y - start) / Math.min(height * 0.6, span * 0.55));
  const remaining = smooth((end - y) / Math.min(height * 0.36, span * 0.45));
  const cutoff = total + feather - (total + feather - 108) * reading;
  return {
    count: Math.min(total, Math.ceil(cutoff)),
    cutoff,
    opacity: (1 - 0.24 * reading) * remaining,
  };
}

export function readingAlpha(field, index) {
  return field.opacity * smooth((field.cutoff - index) / feather);
}

// A fling can cross the entire reading area between frames. Remove particles
// immediately on the way down, but let them rejoin over at most 180 ms on return.
export function restoreReading(previous, target, elapsed) {
  if (!previous || !target || target.cutoff <= previous.cutoff) return target;
  const cutoff = previous.cutoff + (Math.min(32, elapsed) * (300 + feather)) / 180;
  if (cutoff >= target.cutoff) return target;
  return { ...target, cutoff, count: Math.min(target.count, Math.ceil(cutoff)) };
}

export const lerp = (from, to, mix) => from + (to - from) * mix;
export const fade = (elapsed, hz) =>
  1 - Math.pow(0.58, (Math.min(100, Math.max(0, elapsed)) * hz) / 1000);

export class FrameClock {
  constructor(hz, lite) {
    this.hz = hz;
    this.lite = lite;
    this.period = 1000 / hz;
    this.reset();
  }
  reset() {
    this.last = null;
    this.lastPaint = null;
    this.debt = 0;
    this.stepPeriod = this.period;
    this.beat = 0;
    this.refresh = 0;
  }
  advance(now, step, maxSteps = 3, halfRate = false) {
    const raw = this.last === null ? 0 : Math.max(0, now - this.last);
    this.last = now;
    if (raw > 3 && raw < 36) {
      if (!this.refresh) this.refresh = raw;
      else if (raw < this.refresh * 1.5) this.refresh += (raw - this.refresh) * 0.12;
    }
    const dt = Math.min(67, raw);
    // Preserve the interpolation fraction when a fast swipe changes cadence.
    const period = halfRate ? this.period * 2 : this.period;
    this.debt = this.debt * (period / this.stepPeriod) + dt;
    this.stepPeriod = period;
    let steps = 0;
    while (this.debt + 1e-7 >= period && steps < maxSteps) {
      this.debt = Math.max(0, this.debt - period);
      step();
      steps++;
    }
    // Discard missed whole steps instead of carrying a stall into the next frame.
    if (this.debt >= period) this.debt %= period;
    const divisor = this.lite
      ? Math.max(1, Math.round(1000 / ((this.refresh || 1000 / 60) * 30)))
      : 1;
    let paint = this.lastPaint === null;
    if (!paint && ++this.beat >= divisor) paint = true;
    let elapsed = 0;
    if (paint) {
      elapsed = this.lastPaint === null ? 0 : now - this.lastPaint;
      this.lastPaint = now;
      this.beat = 0;
    }
    return { dt, mix: this.debt / period, paint, elapsed, steps };
  }
}

// Collect samples only with ?perf=1. Reset the clock when the tab’s visibility changes.
export function createFrameMonitor(canvas) {
  let start = null;
  let paints = 0,
    steps = 0,
    slowFrames = 0;
  function reset(time = null) {
    start = time;
    paints = steps = slowFrames = 0;
  }
  function sample(time, tick) {
    if (start === null) return reset(time);
    paints++;
    steps += tick.steps;
    if (tick.elapsed > 33.34) slowFrames++;
    const elapsed = time - start;
    if (elapsed < 1200) return;
    canvas.dataset.performance = JSON.stringify({
      renderHz: Math.round((paints * 1000) / elapsed),
      simHz: Math.round((steps * 1000) / elapsed),
      slowFrames,
      profile: document.documentElement.dataset.ecologyQuality === "lite" ? "mobile" : "desktop",
    });
    reset(time);
  }
  return { reset, sample };
}

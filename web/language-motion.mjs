// Project three meridians 60° apart. A one-step turn has the same resting silhouette.
export function createGlobeTurn(button) {
  const lines = button.querySelectorAll(".meridians path");
  const radius = 9.6;
  let frame, phase;

  function draw(position) {
    lines.forEach((line, i) => {
      const angle = (i - 1.5 + position) * Math.PI / 3;
      const x = radius * Math.sin(angle);
      const width = Math.abs(x);
      line.setAttribute("d", `M12 2.4A${width} 9.6 0 0 ${x > 0 ? 1 : 0} 12 21.6`);
      // Blend into the rim without squeezing the stroke to zero at the centre.
      line.setAttribute("opacity", Math.min(1, (radius - width) / 2.4));
    });
  }

  return (lang, animate) => {
    const to = lang === "en" ? 0 : 1;
    const from = phase ?? 1 - to;
    cancelAnimationFrame(frame);
    if (!animate || from === to) {
      phase = undefined;
      draw(to);
      return;
    }
    const start = performance.now();
    const duration = 450 * Math.sqrt(Math.abs(to - from));
    function tick(now) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      phase = from + (to - from) * t * (1 + t - t * t);
      draw(phase);
      if (t < 1) frame = requestAnimationFrame(tick);
      else phase = undefined;
    }
    phase = from;
    frame = requestAnimationFrame(tick);
  };
}

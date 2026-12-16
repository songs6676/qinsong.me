import { bilingual, localize, t } from "../language.mjs";

function append(parent, tag, zh, en) {
  const el = document.createElement(tag);
  parent.append(el);
  if (zh) bilingual(el, zh, en);
  return el;
}

export function addExperiment(body, id) {
  if (id !== "thoughts/thought-experiments/红绿色盲") return;
  const panel = document.createElement("div");
  panel.className = "thought-experiment";
  body.querySelector(".wb-note-content").before(panel);
  const pair = append(panel, "div");
  pair.className = "thought-colours";
  const switcher = document.createElement("button");
  switcher.type = "button";
  switcher.setAttribute("aria-pressed", "false");
  switcher.textContent = "⇄";
  localize(switcher, (el) => el.setAttribute("aria-label", t("交换红绿两色", "Swap red and green")));
  for (const [zh, en] of [
    ["红色", "Red"],
    ["绿色", "Green"],
  ]) {
    const figure = append(pair, "figure");
    const canvas = append(figure, "canvas");
    canvas.width = canvas.height = 316;
    canvas.setAttribute("aria-hidden", "true");
    append(figure, "figcaption", zh, en);
    if (zh === "红色") pair.append(switcher);
  }
  append(
    panel,
    "p",
    "如果你我从小看到的红和绿正好相反，我们能发现吗？",
    "If we’d always experienced red and green the other way around, could we tell?"
  );
  const canvases = [...pair.querySelectorAll("canvas")];
  let phase = 0,
    animation = 0;
  function paint(value) {
    canvases.forEach((canvas, side) => {
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, 316, 316);
      for (let i = 0; i < 262; i++) {
        const a = i * 2.399963,
          r = Math.sqrt((i + 0.5) / 262);
        const x = r * Math.cos(a),
          y = r * Math.sin(a);
        const wave = Math.sin(x * 4 - y * 3) * 0.7 + Math.cos(y * 5) * 0.3;
        const f = Math.max(0, Math.min(1, value * 2 - r));
        const green = Boolean(side) !== f > 0.5;
        ctx.fillStyle = green
          ? `hsl(${162 + wave * 9} 64% ${39 + wave * 9 + r * 6}%)`
          : `hsl(${7 + wave * 9} 78% ${48 + wave * 11 + r * 5}%)`;
        const radius = 141 + 4 * Math.sin(3 * a);
        ctx.beginPath();
        ctx.arc(158 + x * radius, 158 + y * radius, 6.6 * Math.abs(2 * f - 1), 0, 2 * Math.PI);
        ctx.fill();
      }
    });
  }
  function swap(reversed) {
    switcher.setAttribute("aria-pressed", String(reversed));
    const target = Number(reversed);
    cancelAnimationFrame(animation);
    const start = performance.now(),
      from = phase;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function tick(now) {
      const progress = still || target === from ? 1 : Math.min(1, Math.max(0, (now - start) / 480));
      phase = from + (target - from) * progress;
      paint(phase);
      if (progress < 1 && panel.isConnected) animation = requestAnimationFrame(tick);
    }
    tick(start);
  }
  switcher.onclick = () => swap(switcher.getAttribute("aria-pressed") !== "true");
  swap(false);
}

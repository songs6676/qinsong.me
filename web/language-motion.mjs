// Keep the links intact and let the browser lay out both translations first.
// The temporary letters borrow real glyph positions, including spaces and kerning.
let layer;
let hidden = [];

export function clearHeadings() {
  layer?.remove();
  layer = null;
  for (const animation of hidden) animation.cancel();
  hidden = [];
}

function measure(el) {
  if (el.closest("[inert]")) return;
  const text = el.firstChild;
  if (!text || text.nodeType !== Node.TEXT_NODE || el.childNodes.length !== 1) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  const box = range.getBoundingClientRect();
  const ceiling = el.closest(".top") ? 0 : document.querySelector(".top").offsetHeight;
  if (!box.width || box.top < ceiling || box.bottom > innerHeight || range.getClientRects().length > 1) return;
  const style = getComputedStyle(el);
  if (style.visibility !== "visible") return;
  const letters = [];
  let i = 0;
  for (const char of text.data) {
    range.setStart(text, i);
    i += char.length;
    range.setEnd(text, i);
    if (char.trim()) letters.push({ char, x: range.getBoundingClientRect().left - box.left });
  }
  return {
    text: text.data, lang: el.lang || document.documentElement.lang, letters,
    x: box.left, y: box.top + box.height / 2, width: box.width,
    font: style.font, color: style.color,
  };
}

function roll(word, incoming, delay, drift) {
  const row = document.createElement("span");
  row.lang = word.lang;
  Object.assign(row.style, {
    position: "absolute", font: word.font, color: word.color,
    left: word.x + "px", top: word.y + "px",
  });
  layer.append(row);
  const stagger = Math.min(33, 165 / Math.max(1, word.letters.length - 1));
  let last;
  for (const [index, { char, x }] of word.letters.entries()) {
    const glyph = document.createElement("span");
    glyph.textContent = char;
    glyph.style.left = x + "px";
    row.append(glyph);
    const rest = { transform: "translateY(-50%) rotateX(0deg)", opacity: 1, filter: "blur(0)" };
    const edge = {
      transform: "translate(" + drift + "px," + (incoming ? "15%" : "-115%") +
        ") rotateX(" + (incoming ? "-78deg" : "78deg") + ")",
      opacity: 0, filter: "blur(.095em)",
    };
    last = glyph.animate(incoming ? [edge, rest] : [rest, edge], {
      delay: delay + index * stagger + (incoming ? 65 : 0),
      duration: incoming ? 305 : 184, fill: "both",
      easing: incoming ? "cubic-bezier(.16,.78,.22,1)" : "cubic-bezier(.47,0,.76,.53)",
    });
  }
  return last;
}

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

export function turnHeadings(sync) {
  const mobile = matchMedia("(max-width:690px)").matches;
  const selectors = [".primary [data-page=world]", ".primary [data-page=about]"];
  if (!mobile) selectors.push("#name", "#favourites-title a", "#collection-title", ".world-heading h1");
  const titles = selectors.map((s) => document.querySelector(s)).filter(Boolean);
  const before = titles.map(measure);
  sync();
  const after = titles.map(measure);
  layer = document.createElement("div");
  layer.className = "language-roll";
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  let delay = 0;
  const ends = [];
  for (const [i, el] of titles.entries()) {
    const old = before[i], next = after[i];
    if (!old || !next || old.text === next.text || Math.abs(old.y - next.y) > 8) continue;
    const shift = Math.max(-12, Math.min(12, (next.x - old.x) * .6));
    hidden.push(el.animate({ opacity: [0, 0] }, { duration: 850, fill: "both" }));
    ends.push(roll(old, false, delay, shift), roll(next, true, delay, -shift));
    delay += 53;
  }
  const active = layer;
  Promise.allSettled(ends.map((a) => a?.finished)).then(() => {
    if (layer === active) clearHeadings();
  });
}

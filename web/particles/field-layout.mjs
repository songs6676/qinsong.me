import { openingBand } from "./about-swarm.mjs";

// Measure the opening in document coordinates to handle deep links and screen rotation.
export function measureOpening(rect, onAbout, intro, library, topics) {
  const introRect = intro.getBoundingClientRect();
  const shelfTop = onAbout ? library.getBoundingClientRect().top + scrollY : rect.height;
  const header = document.querySelector(".top").getBoundingClientRect().bottom;
  let top = introRect.bottom + scrollY;
  let bottom = shelfTop;

  if (!onAbout) {
    const span = Math.min(rect.height * 0.66, rect.width * 0.76, 416);
    top = (rect.height - span) / 2;
    bottom = top + span;
  } else if (topics) {
    const hello = document.getElementById("about-hello");
    introRect.height = hello.getBoundingClientRect().bottom - introRect.top;
    const start = introRect.bottom + scrollY;
    const end = topics.getBoundingClientRect().top + scrollY;
    ({ top, bottom } = openingBand(start, end, rect.width));
  }

  const available = onAbout ? rect.height - header : rect.height;
  const gap = Math.max(1, Math.min(bottom - top, available));
  return { introRect, shelfTop, header, top, gap };
}

export function coverBoxes(library) {
  return Array.from(library.querySelectorAll(".favourite"), (card) => {
    const { left, right, bottom } = card.getBoundingClientRect();
    const { top } = card.querySelector(".favourite-cover").getBoundingClientRect();
    return { left, right, top, bottom };
  });
}

// Merge text and links into one collision area per line, leaving the gaps between lines open.
function textLines(topics, range) {
  const areas = [];
  for (const el of topics.querySelectorAll(
    ":scope > h2, :scope > ul > li, :scope > .about-closing"
  )) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let line;
    for (let text; (text = walker.nextNode());) {
      if (!text.data.trim() || text.parentElement.closest(".topic-detail")) continue;
      range.selectNodeContents(text);
      for (const box of range.getClientRects()) {
        if (!box.width || !box.height) continue;
        if (line && box.top < line.bottom && box.bottom > line.top) {
          line.right = Math.max(line.right, box.right);
          line.bottom = Math.max(line.bottom, box.bottom);
        } else {
          const left = line ? box.left : el.getBoundingClientRect().left;
          line = { left, top: box.top, right: box.right, bottom: box.bottom };
          areas.push(line);
        }
      }
    }
  }
  return areas;
}

export function measureObstacles(topics, library, cards, wholeColumn) {
  const range = document.createRange();
  const areas = wholeColumn
    ? [topics.getBoundingClientRect(), library.getBoundingClientRect()]
    : [...cards, ...textLines(topics, range)];
  if (!wholeColumn) {
    range.selectNodeContents(library.querySelector("h2"));
    areas.push(...range.getClientRects());
    areas.push(library.querySelector("#view-all").getBoundingClientRect());
  }
  const labels = [];
  for (const el of document.querySelectorAll(".wordmark, .primary a, #language-toggle")) {
    range.selectNodeContents(el);
    labels.push(...range.getClientRects());
  }
  for (const svg of document.querySelectorAll(".top svg")) labels.push(svg.getBoundingClientRect());

  return { areas, labels };
}

// Cap the pixel count on high-density screens without changing simulation coordinates.
export function resizeCanvas(canvas, rect, lite) {
  const dpr = Math.min(
    devicePixelRatio || 1,
    2,
    Math.sqrt((lite ? 1600000 : 8000000) / (rect.width * rect.height))
  );

  const width = Math.round(rect.width * dpr),
    height = Math.round(rect.height * dpr);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

// Mobile browsers can restore a canvas with its transform reset between frames.
export function clearField(ctx, worldWidth, worldHeight) {
  const { canvas } = ctx;
  ctx.setTransform(canvas.width / worldWidth, 0, 0, canvas.height / worldHeight, 0, 0);
  ctx.clearRect(0, 0, worldWidth, worldHeight);
}

// Original edition designs for the public demo. To use licensed artwork,
// return a site-relative URL for each language instead of the SVG below.
import { groups, works } from "../collections/works.mjs";

const editions = [
  ["#f6ede3", "#a23821", "#202747"],
  ["#fbce8e", "#293443", "#bf4329"],
  ["#174c49", "#e9cd8c", "#91beb2"],
  ["#18274a", "#a9d9ee", "#ff956a"],
  ["#793745", "#f6caa8", "#ee8d7b"],
  ["#333e63", "#d2bcf5", "#bcdce0"],
];

const escapeText = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

function lines(title, lang) {
  const words = lang === 0 ? [...title] : title.split(" ");
  const max = lang === 0 ? 7 : 15;
  const result = [""];
  for (const word of words) {
    const end = result.length - 1;
    const next = [result[end], word].join(lang === 0 ? "" : " ").trim();
    if (result[end] && next.length > max) result.push(word);
    else result[end] = next;
  }
  return result;
}

function cover({ id, title, group }, lang) {
  const [paper, ink, accent] = editions[(Number(id) - 1) % editions.length];
  const text = lines(title[lang], lang);
  const size = Math.min(39, 455 / Math.max(...text.map(line => line.length)));
  const arcs = Array.from({ length: 18 }, (_, i) =>
    `<ellipse rx="133" ry="${36 + i * 3}" transform="rotate(${i * (4 + id % 8)})"/>`
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="540" viewBox="0 0 360 540">
    <rect width="360" height="540" fill="${paper}"/>
    <g fill="${ink}">
      <text x="26" y="40" font-family="sans-serif" font-size="14" letter-spacing="2">${escapeText(groups[group][lang].toUpperCase())}</text>
      <text x="334" y="40" text-anchor="end" font-family="monospace" font-size="16">${id}</text>
      <path d="M26 58H334" stroke="${ink}"/>
      <text font-family="Georgia,serif" font-size="${size}" font-weight="bold">
        ${text.map((line, i) => `<tspan x="25" y="${112 + i * size * 1.12}">${escapeText(line)}</tspan>`).join("")}
      </text>
    </g>
    <g transform="translate(180 375)" fill="none" stroke="${accent}" stroke-width="1.4">${arcs.join("")}</g>
    <circle cx="180" cy="375" r="12" fill="${ink}"/>
  </svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

export default Object.fromEntries(works.map(work => [work.id, { zh: cover(work, 0), en: cover(work, 1) }]));

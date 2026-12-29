// Offsets refer to the rendered text, never to tags or the original Markdown.
export const blocks = "p,li,h1,h2,h3,h4,h5,h6,pre,td,th,figcaption,summary";
export const omitted = "svg,script,style,[hidden],.wb-unavailable,.wb-missing-image,.transclude-src";

export function titleRank(note, term) {
  const scores = [note.title, note.titleEn].map(value => {
    const title = value?.toLowerCase() ?? "";
    if (title === term) return 3;
    if (title.startsWith(term) || title.startsWith("the " + term)) return 2;
    return title.includes(term) ? 1 : 0;
  });
  return Math.max(...scores);
}

export function findPassage(record, term, language, excerpt) {
  if (!record || !term) return;
  for (const lang of [language, language === "zh" ? "en" : "zh"]) {
    let first;
    for (const [number, text] of Object.entries(record[lang]?.text ?? {})) {
      const start = text.toLowerCase().indexOf(term);
      if (start < 0) continue;
      const hit = { number, text, lang, start, length: term.length };
      // Prefer a familiar line from the list if it contains the query.
      if (excerpt && text.includes(excerpt) && excerpt.toLowerCase().includes(term)) return hit;
      first ??= hit;
    }
    if (first) return first;
  }
}

export function citation(record, target, lang) {
  const page = record?.[lang];
  const direct = page?.links[target];
  if (!direct) return;
  const [number, label] = direct;
  const text = page.text[number];
  const start = text.indexOf(label);
  if (start < 0) return;
  return { number, text, lang, start, length: label.length, bare: text === label };
}

// Keep the whole sentence when possible. Longer passages get a window around the hit.
export function excerptParts(hit, compact = false) {
  const { text, start, length, lang } = hit;
  const end = start + length;
  const size = (lang === "zh" ? 72 : 155) * (compact ? 0.54 : 1);
  let left = 0, right = text.length;
  for (const stop of text.matchAll(/[。！？!?]|\.(?=\s|$)/g)) {
    if (stop.index < start) left = stop.index + 1;
    else if (stop.index >= end) {
      right = stop.index + 1;
      break;
    }
  }
  const room = Math.max(0, Math.round(size) - length);
  let from = Math.max(left, Math.min(right - length - room, start - Math.round(room * .42)));
  let to = Math.min(right, Math.max(end, from + length + room));
  // Keep short remainders, and cut longer English passages between words.
  if (from - left < size * .15) from = left;
  if (right - to < size * .15) to = right;
  if (lang === "zh" && to < right) {
    const last = text.slice(Math.max(end, to - 18), to).match(/[，；：][^，；：]*$/);
    if (last) to -= last[0].length;
  }
  while (from > left && /[\w’'-]/.test(text[from - 1]) && /[\w’'-]/.test(text[from])) from--;
  while (to < right && /[\w’'-]/.test(text[to - 1]) && /[\w’'-]/.test(text[to])) to++;
  if (/[\uDC00-\uDFFF]/.test(text[from])) from--;
  if (/[\uDC00-\uDFFF]/.test(text[to])) to++;
  const before = (from > left ? "…" : "") + text.slice(from, start).trimStart();
  const after = text.slice(end, to).trimEnd() + (to < right ? "…" : "");
  return [before, text.slice(start, end), after];
}

export function passageAnchor(hit) {
  // Keep the query out of the URL, including across Back and Forward.
  return "/read-" + [hit.lang, hit.number, hit.start, hit.length].join("-");
}

export function parsePassage(anchor) {
  const parts = /^read-(zh|en)-(\d+)-(\d+)-(\d+)$/.exec(anchor);
  if (!parts) return;
  const [, lang, number, start, length] = parts;
  return { lang, number, start: Number(start), length: Number(length) };
}

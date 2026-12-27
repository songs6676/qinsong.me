import { clearHeadings, createGlobeTurn, turnHeadings } from "./language-motion.mjs";

// URL previews do not override the reader's saved choice.
export function chooseLanguage(preferences, requested, saved) {
  for (const value of [requested, saved, ...preferences]) {
    const code = String(value).split("-")[0].toLowerCase();
    if (code === "zh" || code === "en") return code;
  }
  return "en";
}

export const t = (zh, en) => (document.documentElement.lang === "en" ? en : zh);

// Only live UI is updated. Removed notes and previews can be garbage collected.
const bindings = new WeakMap();
export function localize(element, render) {
  bindings.set(element, render);
  element.dataset.localize = "";
  render(element);
  return element;
}

export function bilingual(element, zh, en) {
  return localize(element, (el) => {
    el.textContent = t(zh, en);
  });
}

const formats = new Map();
export function dateText(iso, withTime = false) {
  const lang = t("zh-CN", "en-GB");
  const key = lang + withTime;
  if (!formats.has(key))
    formats.set(
      key,
      new Intl.DateTimeFormat(lang, {
        timeZone: "Asia/Shanghai",
        year: "numeric",
        month: t("2-digit", "short"),
        day: "2-digit",
        ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
      })
    );
  return formats.get(key).format(new Date(iso));
}

// Keep the first visible cover, or the About line a quarter down the screen,
// in place when the translation wraps differently.
function readingAnchor() {
  if (!scrollY || document.body.dataset.view === "world") return;
  const header = document.querySelector(".top").offsetHeight;
  for (const card of document.querySelectorAll(".favourite, .collection-item")) {
    const box = card.getBoundingClientRect();
    if (box.top < innerHeight && box.bottom > header) return { target: card, top: box.top };
  }
  const topics = document.getElementById("about-topics");
  if (!topics || topics.getBoundingClientRect().top > innerHeight / 2) return;
  const lines = lang => topics.querySelectorAll(
    `:scope > .intro-${lang}:is(h2,p), :scope > ul.intro-${lang} > li`
  );
  const source = lines(t("zh", "en"));
  const translated = lines(t("en", "zh"));
  if (source.length !== translated.length) return;
  const readingLine = innerHeight / 4;
  let nearest = Infinity;
  let anchor;
  source.forEach((line, i) => {
    const top = line.getBoundingClientRect().top;
    const distance = Math.abs(top - readingLine);
    if (top >= header && top < innerHeight && distance < nearest) {
      nearest = distance;
      anchor = { target: translated[i], top };
    }
  });
  return anchor;
}

export function initLanguage() {
  const root = document.documentElement;
  const button = document.getElementById("language-toggle");
  const key = "song-language";
  const url = new URL(location.href);
  let requested = url.searchParams.get("lang"),
    saved;
  try {
    saved = localStorage.getItem(key);
  } catch {}
  function language() {
    const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
    return chooseLanguage(prefs, requested, saved);
  }
  function sync() {
    const next = language() === "zh" ? "zh-CN" : "en";
    const anchor = next !== root.lang && readingAnchor();
    root.lang = next;
    button.lang = t("en", "zh-CN");
    button.setAttribute("aria-label", t("Switch to English", "切换到中文"));
    for (const el of document.querySelectorAll("[data-localize]")) bindings.get(el)?.(el);
    if (anchor) window.scrollBy({ top: anchor.target.getBoundingClientRect().top - anchor.top, behavior: "instant" });
    window.dispatchEvent(new Event("site-language-change"));
  }
  sync();
  for (const el of document.querySelectorAll("[data-en]")) bilingual(el, el.textContent, el.dataset.en);
  for (const el of document.querySelectorAll("[data-en-label]")) {
    const zh = el.getAttribute("aria-label"),
      en = el.dataset.enLabel;
    localize(el, (node) => {
      const label = t(zh, en);
      node.setAttribute("aria-label", label);
      if (node.hasAttribute("placeholder")) node.placeholder = label;
    });
  }
  const description = document.querySelector('meta[name="description"]');
  const original = description.content;
  localize(description, (el) => {
    el.content = t(original, "song’s personal site. The particles move and synchronise in real time.");
  });

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const turnGlobe = createGlobeTurn(button);
  let fades = [];
  function stopFades() {
    for (const fade of fades) {
      fade.onfinish = null;
      fade.cancel();
    }
    fades = [];
  }

  // Short headings turn separately. Only the visible body copy fades.
  function fadeText(from, to, duration) {
    const copy = document.querySelectorAll(
      "#about-hello, #about-topics, #view-all span[data-en], .work-caption, " +
        "#collection-view [data-localize]:not([data-en-label], .work-art, h1), " +
        "#world-view [data-localize]:not([data-en-label], #world-graph, .world-heading h1)"
    );
    const visible = Array.from(copy).filter(el => {
      const box = el.getBoundingClientRect();
      return box.width && box.top < innerHeight && box.bottom > 0;
    });
    return visible.map(el => el.animate({ opacity: [from, to] }, {
      id: "language-fade", duration, easing: to === 1 ? "ease-out" : "ease-in", fill: "forwards",
    }));
  }

  function switchCopy() {
    const next = language();
    const animate = !reduceMotion.matches && !document.hidden && !!button.animate &&
      url.searchParams.get("langMotion") !== "none";
    turnGlobe(next, animate);
    clearHeadings();
    stopFades();
    // Two taps during fade-out cancel each other before the text changes.
    if (next === t("zh", "en")) return;
    if (!animate) {
      sync();
      return;
    }
    function replace() {
      stopFades();
      turnHeadings(sync);
      fades = fadeText(0, 1, 150);
      if (fades.length) fades[0].onfinish = stopFades;
    }
    fades = fadeText(1, 0, 80);
    if (fades.length) fades[0].onfinish = replace;
    else replace();
  }
  button.addEventListener("click", () => {
    saved = language() === "en" ? "zh" : "en";
    try {
      localStorage.setItem(key, saved);
    } catch {}
    // Read the current URL so a theme change or a note link is never undone.
    const current = new URL(location.href);
    if (current.searchParams.has("lang")) {
      requested = saved;
      current.searchParams.set("lang", saved);
      history.replaceState(history.state, "", current);
    }
    switchCopy();
  });
  window.addEventListener("popstate", () => {
    const previous = new URLSearchParams(location.search).get("lang");
    if (requested === previous) return;
    requested = previous;
    // The route transition already animates the incoming page.
    clearHeadings();
    stopFades();
    sync();
  });
  window.addEventListener("languagechange", () => {
    if (!requested && !saved) sync();
  });
}

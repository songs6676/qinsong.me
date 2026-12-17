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
    // The two introductions have different lengths. When the reader is
    // already browsing the collection, keep their current cover in place.
    const anchor =
      scrollY > 0 &&
      Array.from(document.querySelectorAll(".favourite, .collection-item")).find((el) => {
        const bounds = el.getBoundingClientRect();
        return bounds.top < innerHeight && bounds.bottom > document.querySelector(".top").offsetHeight;
      });
    const top = anchor && anchor.getBoundingClientRect().top;
    root.lang = language() === "zh" ? "zh-CN" : "en";
    button.textContent = t("EN", "中文");
    button.lang = t("en", "zh-CN");
    button.title = t("Switch to English", "切换到中文");
    button.setAttribute("aria-label", button.title);
    for (const el of document.querySelectorAll("[data-localize]")) bindings.get(el)?.(el);
    if (anchor) window.scrollBy({ top: anchor.getBoundingClientRect().top - top, behavior: "instant" });
  }
  sync();
  for (const el of document.querySelectorAll("[data-en]")) bilingual(el, el.textContent, el.dataset.en);
  for (const el of document.querySelectorAll("[data-en-label]")) {
    const zh = el.getAttribute("aria-label"),
      en = el.dataset.enLabel;
    localize(el, (node) => {
      const label = t(zh, en);
      node.setAttribute("aria-label", label);
      if (node.hasAttribute("title")) node.title = label;
      if (node.hasAttribute("placeholder")) node.placeholder = label;
    });
  }
  const description = document.querySelector('meta[name="description"]');
  const original = description.content;
  localize(description, (el) => {
    el.content = t(original, "song’s personal site. The particles move and synchronise in real time.");
  });

  // Fade translated copy only. Keep the particle simulation and graph live.
  let fades = [];
  function switchCopy(animate = true) {
    for (const animation of fades) animation.cancel();
    fades = [];
    if (
      !animate ||
      url.searchParams.get("langMotion") === "none" ||
      document.hidden ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !button.animate
    ) {
      sync();
      return;
    }
    const copy = document.querySelectorAll(
      ".primary [data-en], .about-copy, #favourites [data-localize]:not(.work-art), " +
        ".work-caption, #collection-view [data-localize]:not([data-en-label], .work-art), " +
        "#world-view [data-localize]:not([data-en-label], #world-graph)"
    );
    const elements = [button, ...Array.from(copy).filter((el) => el.getClientRects().length)];
    const fade = (opacity, duration, easing) =>
      elements.map((el) =>
        el.animate({ opacity }, { id: "language-fade", duration, easing, fill: "forwards" })
      );
    const outgoing = (fades = fade([1, 0], 80, "ease-in"));
    outgoing[0].onfinish = () => {
      if (outgoing !== fades) return;
      for (const animation of outgoing) animation.cancel();
      sync();
      const incoming = (fades = fade([0, 1], 150, "ease-out"));
      incoming[0].onfinish = () => {
        if (incoming !== fades) return;
        for (const animation of incoming) animation.cancel();
        fades = [];
      };
    };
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
    switchCopy(false);
  });
  window.addEventListener("languagechange", () => {
    if (!requested && !saved) sync();
  });
}

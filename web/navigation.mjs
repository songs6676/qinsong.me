import { clearHeadings } from "./language-motion.mjs";

const toggle = document.getElementById("menu-toggle");
const menu = document.getElementById("site-menu");
const language = document.getElementById("language-toggle");
const links = document.getElementById("social-links");
const mobile = matchMedia("(max-width:690px)");

function setOpen(open) {
  if (!open) clearHeadings();
  toggle.setAttribute("aria-expanded", String(open));
  menu.inert = mobile.matches && !open;
  if (open) menu.scrollTop = 0;
}

function close() {
  if (toggle.getAttribute("aria-expanded") === "true") setOpen(false);
}

function outside(event) {
  if (language.contains(event.target)) return;
  if (!toggle.contains(event.target) && !menu.contains(event.target)) close();
}

function syncWidth() {
  // Keep the same language button usable even when the mobile menu is inert.
  if (mobile.matches) toggle.before(language);
  else links.prepend(language);
  toggle.hidden = !mobile.matches;
  setOpen(false);
}

toggle.addEventListener("click", () => setOpen(menu.inert));
menu.addEventListener("click", (event) => {
  if (event.target.closest(".primary a")) close();
});
document.addEventListener("pointerdown", outside);
document.addEventListener("focusin", outside);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && mobile.matches && !menu.inert) {
    close();
    toggle.focus({ preventScroll: true });
  }
});
// Reflowing the translation can scroll the page to preserve the active cover
// or paragraph. Only a subsequent scroll should dismiss the menu.
let translatedY;
window.addEventListener("site-language-change", () => { translatedY = scrollY; });
window.addEventListener("scroll", () => {
  if (translatedY === scrollY) return;
  translatedY = undefined;
  clearHeadings();
  close();
}, { passive: true });
window.addEventListener("resize", clearHeadings);
window.addEventListener("site-view-change", () => {
  clearHeadings();
  close();
});
mobile.addEventListener("change", syncWidth);
syncWidth();

// The menu only changes the URL. Parse its hash here to find the page, note and paragraph anchor.
export const noteHref = (id) => "#world/" + encodeURIComponent(id);

// Keep bookmarks working only while the renamed note is still published.
const renamed = new Map([
  ["references/quantifiable_pleasure", "thoughts/quantifiable-pleasure"],
  ["thoughts/thought-experiments/超级红绿色盲", "thoughts/thought-experiments/红绿色盲"],
  ["thoughts/thought-experiments/去掉外部约束", "thoughts/thought-experiments/去掉约束"],
  ["thoughts/关于理解", "thoughts/关于理解的偏差"],
  ["thoughts/涌现", "thoughts/自然选择、演化与涌现"],
]);

function decodePart(value) {
  try {
    return value && decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function readRoute(notes, hasTopics) {
  const [page, rawId, rawAnchor] = location.hash.slice(1).split("/");
  const id = decodePart(rawId);
  if (page === "favorites" || page === "favourites") return { page: "collection", id: null };
  if (page !== "world") {
    const section = id === "favorites" || id === "favourites" || (id === "beliefs" && hasTopics);
    return { page: "about", id: page === "about" && section ? id : null };
  }

  const anchor = decodePart(rawAnchor);
  if (id === "index" || Object.hasOwn(notes, id)) return { page, id, anchor };

  const replacement = renamed.get(id);
  if (replacement && Object.hasOwn(notes, replacement)) {
    history.replaceState(
      history.state,
      "",
      noteHref(replacement) + (rawAnchor ? "/" + rawAnchor : "")
    );
    return { page, id: replacement, anchor };
  }
  history.replaceState(history.state, "", noteHref("index"));
  return { page, id: "index" };
}

// Favorites stays under About. Realign the underline when translated labels change tab widths.
const primary = menu.querySelector(".primary");
const nav = Object.fromEntries(
  Array.from(primary.querySelectorAll("[data-page]"), (a) => [a.dataset.page, a])
);
let tab = nav.about;
function alignTab() {
  const previous = primary.querySelector("a[aria-current]");
  if (previous !== tab) {
    previous?.removeAttribute("aria-current");
    tab.setAttribute("aria-current", "page");
  }
  primary.style.setProperty("--tab-x", tab.offsetLeft + "px");
  primary.style.setProperty("--tab-width", tab.offsetWidth + "px");
}
const tabSize = new ResizeObserver(alignTab);
for (const link of Object.values(nav)) tabSize.observe(link);
tabSize.observe(primary);

export function selectTab(page) {
  tab = page === "collection" ? nav.about : nav[page];
  alignTab();
}

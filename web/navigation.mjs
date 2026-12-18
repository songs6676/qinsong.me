const toggle = document.getElementById("menu-toggle");
const menu = document.getElementById("site-menu");
const mobile = matchMedia("(max-width:690px)");

function setOpen(open) {
  toggle.setAttribute("aria-expanded", String(open));
  menu.inert = mobile.matches && !open;
  if (open) menu.scrollTop = 0;
}

function close() {
  if (toggle.getAttribute("aria-expanded") === "true") setOpen(false);
}

function outside(event) {
  if (!toggle.contains(event.target) && !menu.contains(event.target)) close();
}

function syncWidth() {
  toggle.hidden = !mobile.matches;
  setOpen(false);
}

toggle.addEventListener("click", () => setOpen(menu.inert));
menu.addEventListener("click", (event) => {
  if (event.target.closest(".primary a, #language-toggle")) close();
});
document.addEventListener("pointerdown", outside);
document.addEventListener("focusin", outside);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && mobile.matches && !menu.inert) {
    close();
    toggle.focus({ preventScroll: true });
  }
});
window.addEventListener("scroll", close, { passive: true });
window.addEventListener("site-view-change", close);
mobile.addEventListener("change", syncWidth);
syncWidth();

// The menu only changes the URL. Parse its hash here to find the page, note and paragraph anchor.
export const noteHref = (id) => "#world/" + encodeURIComponent(id);

// Keep bookmarks working only while the renamed note is still published.
const renamed = new Map([
  ["references/quantifiable_pleasure", "thoughts/quantifiable-pleasure"],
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
    history.replaceState(history.state, "", noteHref(replacement) + (rawAnchor ? "/" + rawAnchor : ""));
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

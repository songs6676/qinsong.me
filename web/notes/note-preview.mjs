import { folderName, journalDate } from "./note-tree.mjs";
import { localize, t, dateText } from "../language.mjs";
import { bindNoteTitle, loadWorkbenchNote, renderNotePreview } from "./article.mjs";

const NOTE_LINK =
  ':is(#world-explorer, #note-list, #note-article, #backlinks, #featured-next) a[href^="#world/"]:not([aria-current="page"])';
const EDGE = 12;
const GAP = 10;

export function createNotePreview(scope, panel, notes) {
  const title = panel.querySelector("h2 a");
  const content = panel.querySelector(".wb-note-content");
  const pin = panel.querySelector(".preview-pin");
  const meta = panel.querySelector(".preview-meta");
  let pinned = false;
  let point = null;
  let anchor = null;
  let request;
  let loaded, expansion;
  let showTimer;
  let hideTimer;
  let nextTarget;
  let exit;
  let above = false;

  function updatePin() {
    const label = pinned ? t("取消固定", "Unpin preview") : t("固定预览", "Pin preview");
    pin.setAttribute("aria-label", label);
  }
  localize(pin, updatePin);
  function setPinned(value) {
    pinned = value;
    clearTimeout(hideTimer);
    exit = null;
    pin.setAttribute("aria-pressed", String(value));
    updatePin();
  }

  function close() {
    loaded = expansion = null;
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    nextTarget = null;
    request?.abort();
    if (anchor) {
      anchor.removeAttribute("aria-controls");
      anchor.removeAttribute("aria-expanded");
    }
    anchor = null;
    point = null;
    setPinned(false);
    panel.hidden = true;
    content.replaceChildren();
  }

  function position() {
    if (panel.hidden) return;
    if (pinned) {
      panel.style.setProperty("--preview-room", Math.min(innerHeight - 2 * EDGE, 400) + "px");
      const box = panel.getBoundingClientRect();
      panel.style.top =
        Math.max(EDGE, Math.min(box.top, innerHeight - panel.offsetHeight - EDGE)) + "px";
      panel.style.left =
        Math.max(EDGE, Math.min(box.left, innerWidth - panel.offsetWidth - EDGE)) + "px";
      return;
    }
    const rect = anchor.getBoundingClientRect();
    const source = point
      ? {
          left: rect.left + point.x - 24,
          width: rect.width,
          top: rect.top + point.y - 9,
          bottom: rect.top + point.y + 9,
        }
      : rect;
    if (!anchor.isConnected || !source.width || source.bottom <= 0 || source.top >= innerHeight) {
      close();
      return;
    }

    const header = panel.closest("dialog")
      ? 0
      : document.querySelector(".top").getBoundingClientRect().bottom;
    // On a wide screen the empty margin can hold the preview without
    // covering the next titles. Keep the full row as a bridge to the card.
    const space = document.documentElement.clientWidth - rect.right - EDGE - GAP;
    const beside = anchor.classList.contains("note-entry") && space >= 320;
    panel.style.maxWidth = beside ? space + "px" : "";
    if (beside) {
      panel.style.setProperty("--preview-room", innerHeight - header - 2 * EDGE + "px");
      const bottomLimit = innerHeight - EDGE - panel.offsetHeight;
      panel.style.top = Math.max(header + EDGE, Math.min(rect.top, bottomLimit)) + "px";
      panel.style.left = rect.right + GAP + "px";
      return;
    }
    const roomAbove = source.top - header - EDGE - GAP;
    const roomBelow = innerHeight - source.bottom - EDGE - GAP;
    above = roomBelow < 320 && roomAbove > roomBelow;
    panel.style.setProperty("--preview-room", Math.max(0, above ? roomAbove : roomBelow) + "px");
    const left = Math.max(EDGE, Math.min(source.left, innerWidth - panel.offsetWidth - EDGE));
    const top = above ? source.top - GAP - panel.offsetHeight : source.bottom + GAP;
    panel.style.left = left + "px";
    panel.style.top = top + "px";
  }

  async function show(link, note) {
    request = new AbortController();
    const { signal } = request;
    title.href = point ? "#world/" + encodeURIComponent(point.id) : link.hash;
    localize(meta, (el) => {
      const category = note.category
        .split("/")
        .map((name) => t(folderName(name), name))
        .join(" / ");
      const kind = note.brief ? t("短记", "Short note") : category;
      const day = journalDate(note);
      el.textContent = kind + (day ? " · " + dateText(day) : t(" · 更新于 ", " · Updated ") + dateText(note.modified));
    });
    bindNoteTitle(title, note);
    content.textContent = t("正在加载笔记…", "Loading note…");
    panel.hidden = false;
    panel.scrollTop = 0;
    link.setAttribute("aria-controls", panel.id);
    link.setAttribute("aria-expanded", "true");
    position();
    try {
      const data = await loadWorkbenchNote(note, signal);
      if (signal.aborted) return;
      loaded = data;
      renderNotePreview(content, data);
    } catch {
      if (!signal.aborted) content.textContent = t("暂时无法加载这篇笔记", "Couldn’t load this note.");
    }
    if (!signal.aborted) position();
  }

  function start(link, delay, node = null) {
    if (!link || pinned) return;
    if (link === anchor && point?.id === node?.id) {
      clearTimeout(hideTimer);
      exit = null;
      return;
    }
    let id = node?.id;
    if (!id) {
      try {
        id = decodeURIComponent(link.hash.split("/")[1]);
      } catch {
        return;
      }
    }
    if (!Object.hasOwn(notes, id) || !notes[id].file) return;
    if (exit) {
      // Crossing another hit target on the way into a panel must not
      // replace that panel. If the pointer stops there, honour the new one.
      nextTarget = () => start(link, delay - 120, node);
      return;
    }
    close();
    anchor = link;
    point = node;
    showTimer = setTimeout(() => show(link, notes[id]), delay);
  }

  function closeSoon() {
    if (pinned) return;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      const next = nextTarget;
      close();
      next?.();
    }, 180);
  }

  // Canvas nodes share one DOM target. Keep the hit point relative to it
  // so the panel follows page scroll without stealing a drag or a short click.
  function overNode(id, canvas, x, y) {
    if (pinned) return;
    const rect = canvas.getBoundingClientRect();
    start(canvas, 390, { id, x: x - rect.left, y: y - rect.top });
  }

  function leaveNode(id, x, y) {
    if (point?.id !== id) {
      nextTarget = null;
      return;
    }
    if (pinned) return;
    if (panel.hidden) return close();
    exit = { x, y };
    closeSoon();
  }

  function dismiss() {
    if (!pinned) close();
  }
  pin.addEventListener("click", (event) => {
    setPinned(!pinned);
    if (!pinned && event.detail) pin.blur();
  });
  panel.querySelector(".preview-close").addEventListener("click", close);
  panel.addEventListener("click", (e) => {
    const link = e.target.closest('a[href^="#world/"]');
    if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (link === title && loaded && location.hash !== title.hash) {
      // The router consumes the same data and the on-screen card before closing it.
      expansion = {
        hash: title.hash, data: loaded, bounds: panel.getBoundingClientRect(),
        title: title.getBoundingClientRect(), size: parseFloat(getComputedStyle(title).fontSize),
      };
      return;
    }
    panel.closest("dialog")?.close();
    setTimeout(close, 0);
  });
  document.addEventListener("pointerdown", (e) => {
    if (anchor && !panel.contains(e.target) && !anchor.contains(e.target)) dismiss();
  });

  // Closing a preview or rebuilding the tree can put a new link under a still
  // pointer. Only start another hover preview when the reader actually moves.
  scope.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || panel.contains(event.target)) return;
    const link = event.target.closest(NOTE_LINK);
    if (link?.classList.contains("note-entry")) {
      if (event.target.closest(".note-title, .note-dot") || link === anchor) start(link, 420);
    } else start(link, 280);
  });
  scope.addEventListener("pointerout", (event) => {
    if (event.target.closest(NOTE_LINK) && !anchor?.contains(event.target)) nextTarget = null;
    if (point || pinned || event.pointerType !== "mouse" || !anchor?.contains(event.target)) return;
    const next = event.relatedTarget;
    if (anchor.contains(next) || panel.contains(next)) return;
    if (panel.hidden) {
      if (!anchor.matches(":focus-visible")) close();
      return;
    }
    if (anchor.matches(":focus-visible") || panel.contains(document.activeElement)) return;
    exit = { x: event.clientX, y: event.clientY };
    closeSoon();
  });

  // Widen a triangle from the pointer's exit point to the nearest edge of the panel.
  window.addEventListener(
    "pointermove",
    (event) => {
      if (!exit) return;
      const bounds = panel.getBoundingClientRect();
      const edge = above ? bounds.bottom : bounds.top;
      const distance = edge - exit.y;
      const progress = distance ? (event.clientY - exit.y) / distance : -1;
      const cross = event.clientX;
      const low = exit.x + (bounds.left - exit.x) * progress - 6;
      const high = exit.x + (bounds.right - exit.x) * progress + 6;
      if (progress >= 0 && progress <= 1 && cross >= low && cross <= high) {
        closeSoon();
      } else {
        exit = null;
      }
    },
    { passive: true }
  );

  panel.addEventListener("pointerenter", () => {
    nextTarget = null;
    clearTimeout(hideTimer);
    exit = null;
  });
  panel.addEventListener("pointerleave", (event) => {
    if ((point || !anchor?.contains(event.relatedTarget)) && !panel.contains(document.activeElement))
      closeSoon();
  });
  scope.addEventListener("focusin", (event) => {
    if (!panel.contains(event.target)) start(event.target.closest(NOTE_LINK + ":focus-visible"), 150);
  });
  document.addEventListener("focusout", (event) => {
    const next = event.relatedTarget;
    if (!anchor || (!anchor.contains(event.target) && !panel.contains(event.target))) return;
    if (!anchor.contains(next) && !panel.contains(next) && !panel.matches(":hover")) closeSoon();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && anchor) {
      if (!panel.hidden) event.preventDefault();
      if (panel.contains(document.activeElement)) {
        event.preventDefault();
        anchor.focus({ preventScroll: true });
      }
      close();
    } else if (!panel.hidden && event.target === anchor && event.key === "ArrowDown") {
      event.preventDefault();
      title.focus({ preventScroll: true });
    }
  });
  window.addEventListener("resize", position);
  scope.addEventListener(
    "scroll",
    () => {
      if (!pinned) position();
    },
    { passive: true, capture: true }
  );
  window.addEventListener(
    "scroll",
    () => {
      if (!pinned) position();
    },
    { passive: true }
  );
  content.addEventListener("load", position, true);
  // A modal makes the rest of the document inert. Move the same panel
  // into its top layer, so previews and their keyboard controls still work.
  function mount(parent = document.body) {
    close();
    if (panel.parentElement !== parent) parent.append(panel);
  }
  return { close, dismiss, overNode, leaveNode, mount, get expansion() { return expansion; } };
}

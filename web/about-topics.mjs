import { bindNoteTitle, loadWorkbenchNote, renderNotePreview } from "./notes/article.mjs";
import { t } from "./language.mjs";

// Keep the explanation, the linked titles and the preview in a single panel.
// A manual popover stays next to the term in tab order, above the scrolling page.
export function enableTopics(root, notes, topicWorks) {
  const viewer = document.getElementById("work-viewer");
  const panel = document.createElement("aside");
  panel.id = "topic-detail";
  panel.className = "topic-detail";
  panel.popover = "manual";
  panel.innerHTML = `
    <div class="topic-copy">
      <button class="topic-close">×</button>
      <p></p>
      <div class="topic-links"></div>
    </div>
    <div class="topic-reading" hidden>
      <div class="wb-note-content"></div>
      <a class="topic-open"></a>
    </div>`;
  const links = panel.querySelector(".topic-links");
  const noteIds = (button) =>
    (button.dataset.notes ? JSON.parse(button.dataset.notes) : [button.dataset.note]).filter((id) =>
      Object.hasOwn(notes, id)
    );
  const reading = panel.querySelector(".topic-reading");
  const content = reading.firstElementChild;
  const full = panel.querySelector(".topic-open");
  let active,
    request,
    timer,
    noteTimer,
    pinned = false,
    restoring = false;

  function close(restore = false) {
    clearTimeout(timer);
    clearTimeout(noteTimer);
    if (!active) return;
    request?.abort();
    const button = active;
    active = null;
    delete root.dataset.response;
    pinned = false;
    if (button.hasAttribute("aria-pressed")) {
      button.setAttribute("aria-pressed", "false");
    } else {
      button.setAttribute("aria-expanded", "false");
      button.removeAttribute("aria-controls");
      panel.hidePopover();
      panel.remove();
      reading.hidden = true;
      content.replaceChildren();
    }
    if (restore) {
      restoring = true;
      button.focus({ preventScroll: true });
      restoring = false;
    }
  }

  function position() {
    if (!active) return;
    const box = active.getBoundingClientRect();
    const header = document.querySelector(".top").getBoundingClientRect().bottom;
    if (!box.width || box.bottom <= header || box.top >= innerHeight) return close();
    if (!panel.isConnected) return;
    const { left } = box;
    // Leave the rest of a wrapped sentence visible on touch screens.
    const line = active.parentElement.getBoundingClientRect();
    const { top, bottom } =
      active.dataset.works &&
      innerWidth <= 560 &&
      Math.max(line.top - header, innerHeight - line.bottom) >= panel.scrollHeight + 18
        ? line
        : box;
    const below = innerHeight - bottom - 18;
    const above = top - header - 18;
    // Open away from the other belief when the available space permits.
    const preferAbove = active.dataset.works === "perception" && above >= panel.scrollHeight;
    const roomBelow = active.dataset.works === "consciousness" && below >= panel.scrollHeight;
    const up = preferAbove || (!roomBelow && below < 340 && above > below);
    panel.classList.toggle("above", up);
    panel.style.maxHeight = Math.max(0, up ? above : below) + "px";
    panel.style.top = up ? "auto" : bottom + 6 + "px";
    panel.style.bottom = up ? innerHeight - top + 6 + "px" : "auto";
    panel.style.left =
      Math.max(12, Math.min(left - 12, document.documentElement.clientWidth - panel.offsetWidth - 12)) +
      "px";
  }

  function show(button) {
    clearTimeout(timer);
    if (active === button || !button.getClientRects().length) return;
    close();
    active = button;
    const effect = button.dataset.swarm;
    if (effect) root.dataset.response = effect;
    if (button.hasAttribute("aria-pressed")) {
      button.setAttribute("aria-pressed", "true");
      return;
    }
    panel.querySelector(".topic-close").setAttribute("aria-label", t("关闭解释", "Close explanation"));
    full.textContent = t("阅读完整笔记 ↗", "Open full note ↗");
    button.setAttribute("aria-expanded", "true");
    button.setAttribute("aria-controls", panel.id);
    panel.setAttribute("aria-label", button.textContent);
    const explanation = button.parentElement.querySelector(".explanation");
    const copy = panel.querySelector(".topic-copy p");
    copy.hidden = !explanation.textContent || Boolean(explanation.getClientRects().length);
    copy.replaceChildren();
    if (!copy.hidden) copy.append(...Array.from(explanation.childNodes, (el) => el.cloneNode(true)));
    links.replaceChildren();
    full.removeAttribute("href");
    const ids = noteIds(button);
    for (const id of ids) {
      const link = document.createElement("a");
      link.className = "topic-note";
      link.href = "#world/" + encodeURIComponent(id);
      bindNoteTitle(link, notes[id]);
      link.setAttribute("aria-expanded", "false");
      // Give the pointer time to cross a title on its way into the card.
      link.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "mouse") noteTimer = setTimeout(() => showNote(link, id), 180);
      });
      link.addEventListener("pointerleave", () => clearTimeout(noteTimer));
      link.addEventListener("focus", () => {
        if (link.matches(":focus-visible")) showNote(link, id);
      });
      link.addEventListener("click", (e) => {
        if (link.getAttribute("aria-expanded") !== "true" && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
          e.preventDefault();
          showNote(link, id);
        }
      });
      links.append(link);
    }
    if (button.dataset.works && topicWorks) links.append(topicWorks(button.dataset.works));
    button.parentElement.append(panel);
    panel.showPopover();
    // A lone note is already the whole explanation. Show it on the first tap.
    if (copy.hidden && !button.dataset.works && ids.length === 1)
      showNote(links.firstElementChild, ids[0]);
    position();
    panel.scrollTop = 0;
  }

  async function showNote(link, id) {
    clearTimeout(noteTimer);
    if (!active || link.getAttribute("aria-expanded") === "true") return;
    request?.abort();
    links.querySelector('[aria-expanded="true"]')?.setAttribute("aria-expanded", "false");
    full.href = link.href;
    request = new AbortController();
    const { signal } = request;
    link.setAttribute("aria-expanded", "true");
    reading.hidden = false;
    reading.scrollTop = 0;
    content.textContent = t("正在加载…", "Loading…");
    try {
      const data = await loadWorkbenchNote(notes[id], signal);
      if (signal.aborted) return;
      renderNotePreview(content, data);
      // A full-size drawing is easier to read on its own page.
      for (const drawing of content.querySelectorAll(".excalidraw-container")) {
        const excerpt = [...drawing.querySelectorAll("svg text")]
          .filter((el) => el.textContent.trim().length > 60)
          .flatMap((el) =>
            (el.querySelector("tspan")
              ? [...el.querySelectorAll("tspan")].map((line) => line.textContent.trim()).join("\n")
              : el.textContent
            ).split(/\n{2,}/)
          )
          .map((text) =>
            text
              .replace(/([^\s\u3400-\u9fff])\n(?=[^\s\u3400-\u9fff])/g, "$1 ")
              .replaceAll("\n", "")
              .trim()
          )
          .filter(Boolean);
        if (excerpt.length)
          drawing.replaceWith(
            ...excerpt.map((line) => {
              const p = document.createElement("p");
              p.textContent = line;
              return p;
            })
          );
      }
    } catch {
      if (!signal.aborted) content.textContent = t("暂时无法加载预览。", "Couldn’t load this preview.");
    }
  }

  function leave() {
    clearTimeout(timer);
    if (!pinned)
      timer = setTimeout(() => {
        if (!viewer.open && !active?.matches(":focus-visible") && !panel.matches(":focus-within,:hover")) close();
      }, 230);
  }
  for (const button of root.querySelectorAll(":scope > ul > li > button")) {
    // Inline explanations need an interactive label only when a note is available.
    const inline = root.classList.contains("expanded");
    const hasNotes = noteIds(button).length > 0;
    const hasWorks = button.dataset.works && topicWorks;
    if (inline && !hasNotes && !button.dataset.swarm && !hasWorks) {
      const label = document.createElement("strong");
      label.textContent = button.textContent;
      button.replaceWith(label);
      continue;
    }
    const hasCopy = !inline && button.parentElement.querySelector(".explanation")?.textContent.trim();
    button.setAttribute(hasNotes || hasCopy || hasWorks ? "aria-expanded" : "aria-pressed", "false");
    if (button.dataset.swarm) {
      const line = document.createElement("span");
      line.className = "swarm-cue";
      line.setAttribute("aria-hidden", "true");
      for (let i = 0; i < 15; i++) line.append(document.createElement("i"));
      button.append(line);
    }
    button.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse" || pinned) return;
      clearTimeout(timer);
      timer = setTimeout(() => show(button), 140);
    });
    button.addEventListener("pointerleave", leave);
    button.addEventListener("focus", () => {
      if (!restoring && button.matches(":focus-visible")) show(button);
    });
    button.addEventListener("click", () => {
      if (active === button && pinned) return close();
      show(button);
      pinned = true;
    });
  }
  panel.addEventListener("pointerenter", () => clearTimeout(timer));
  panel.addEventListener("pointerleave", leave);
  panel.querySelector(".topic-close").addEventListener("click", () => close(true));
  document.addEventListener("keydown", (e) => {
    if (active && !viewer.open && e.key === "Escape") {
      e.preventDefault();
      close(true);
    }
  });
  // The modal borrows a cover from this popover. Preserve its position until
  // the modal returns it, even when focus moves to the dialog's close button.
  function outside(e) {
    if (!active || viewer.open || viewer.contains(e.target)) return;
    if (!active.contains(e.target) && !panel.contains(e.target)) close();
  }
  document.addEventListener("focusin", outside);
  document.addEventListener("pointerdown", outside);
  viewer.addEventListener("close", leave);
  document.getElementById("language-toggle").addEventListener("click", () => close());
  window.addEventListener("site-view-change", () => close());
  window.addEventListener("scroll", position, { passive: true });
  window.addEventListener("resize", position);
}

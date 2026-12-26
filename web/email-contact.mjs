import { t } from "./language.mjs";

const contact = document.querySelector(".email-contact");
const link = contact.querySelector("a");
const address = contact.querySelector("#email-address");
const copy = contact.querySelector("#copy-email");
const status = contact.querySelector('[role="status"]');
address.textContent = link.getAttribute("href").slice("mailto:".length);

let timer,
  pinned = false;
function show() {
  clearTimeout(timer);
  contact.dataset.open = "";
}
function hide() {
  pinned = false;
  clearTimeout(timer);
  contact.removeAttribute("data-open");
  resetCopy(copy, status);
}

// Leave mailto navigation to the browser. A click cannot tell us whether
// an external mail app actually opened, so keep the address within reach.
link.addEventListener("click", () => {
  show();
  pinned = true;
  resetCopy(copy, status);
});
contact.addEventListener("pointerenter", (e) => {
  if (e.pointerType !== "touch") show();
});
contact.addEventListener("pointerleave", (e) => {
  if (!pinned && e.pointerType !== "touch" && !contact.matches(":has(:focus-visible)")) {
    timer = setTimeout(hide, 240);
  }
});
contact.addEventListener("focusin", (e) => {
  if (e.target.matches(":focus-visible")) show();
});
contact.addEventListener("focusout", (e) => {
  if (e.relatedTarget ? !contact.contains(e.relatedTarget) : !pinned && !contact.matches(":hover"))
    hide();
});
document.addEventListener("pointerdown", (e) => {
  if (!contact.contains(e.target)) hide();
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !contact.hasAttribute("data-open")) return;
  if (document.activeElement === copy) link.focus({ preventScroll: true });
  hide();
});
window.addEventListener("site-view-change", hide);
window.addEventListener("scroll", hide, { passive: true });

function resetCopy(button, feedback) {
  clearTimeout(button.resetTimer);
  button.classList.remove("copied");
  feedback.classList.remove("copy-success");
  feedback.textContent = "";
}

async function copyAddress(button, text, feedback) {
  resetCopy(button, feedback);
  try {
    await navigator.clipboard.writeText(text.textContent);
    if (!text.getClientRects().length) return false;
    button.classList.add("copied");
    feedback.classList.add("copy-success");
    feedback.textContent = t("已复制", "Copied");
    button.resetTimer = setTimeout(() => resetCopy(button, feedback), 1500);
    return true;
  } catch {
    if (text.getClientRects().length) {
      feedback.textContent = t("请手动复制", "Copy manually");
      window.getSelection()?.selectAllChildren(text);
    }
    return false;
  }
}

copy.addEventListener("click", async () => {
  show();
  if ((await copyAddress(copy, address, status)) && !copy.matches(":focus-visible")) {
    clearTimeout(timer);
    timer = setTimeout(hide, 2000);
  }
});

// Use the same destinations and icons as the header, even after a profile edit.
const triggers = document.querySelectorAll("#about-hello .chat-trigger");
if (triggers.length) enableChat();

function enableChat() {
  const panel = document.getElementById("chat-links");
  const mail = panel.querySelector(".chat-email");
  const social = panel.querySelector(".chat-x");
  const profile = document.querySelector('.social a[href^="https://x.com/"]');
  const feedback = panel.querySelector('[role="status"]');
  const chatCopy = panel.querySelector(".chat-copy");
  chatCopy.prepend(copy.querySelector("svg").cloneNode(true));
  const text = document.createElement("span");
  text.textContent = address.textContent;
  mail.href = link.href;
  mail.append(link.querySelector("svg").cloneNode(true), text);
  if (profile) {
    social.href = profile.href;
    social.append(profile.querySelector("svg").cloneNode(true), "@" + profile.pathname.split("/")[1]);
  } else social.remove();

  let anchor,
    delay,
    pinned = false;
  function close() {
    clearTimeout(delay);
    if (panel.matches(":popover-open")) panel.hidePopover();
  }
  function position() {
    if (!anchor) return;
    const box = anchor.getBoundingClientRect();
    const head = document.querySelector(".top").getBoundingClientRect().bottom;
    if (!box.width || box.bottom <= head || box.top >= innerHeight) return close();
    const left = box.left + (box.width - panel.offsetWidth) / 2;
    const below = box.bottom + 6;
    const above = box.top - panel.offsetHeight - 6;
    panel.style.left =
      Math.max(12, Math.min(left, document.documentElement.clientWidth - panel.offsetWidth - 12)) + "px";
    panel.style.top =
      (below + panel.offsetHeight > innerHeight - 12 && above > head ? above : below) + "px";
  }
  function open(button, pin) {
    clearTimeout(delay);
    anchor = button;
    pinned = pin;
    if (!panel.matches(":popover-open")) panel.showPopover({ source: button });
    button.setAttribute("aria-expanded", "true");
    position();
  }
  function leave() {
    clearTimeout(delay);
    if (!pinned && !panel.matches(":focus-within")) delay = setTimeout(close, 240);
  }
  for (const button of triggers) {
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(delay);
      if (!anchor) delay = setTimeout(() => open(button, false), 140);
    });
    button.addEventListener("pointerleave", leave);
    button.addEventListener("click", (e) => {
      // First click pins a hover preview. Native light dismiss and Escape still apply.
      e.preventDefault();
      if (pinned) close();
      else open(button, true);
    });
  }
  panel.addEventListener("beforetoggle", (e) => {
    if (e.newState !== "closed") return;
    clearTimeout(delay);
    anchor?.setAttribute("aria-expanded", "false");
    anchor = null;
    pinned = false;
    resetCopy(chatCopy, feedback);
  });
  panel.addEventListener("pointerenter", () => clearTimeout(delay));
  panel.addEventListener("pointerleave", leave);
  chatCopy.addEventListener("click", async () => {
    await copyAddress(chatCopy, text, feedback);
    position();
  });
  document.addEventListener("focusin", (e) => {
    if (anchor && e.target !== anchor && !panel.contains(e.target)) close();
  });
  document.getElementById("language-toggle").addEventListener("click", close);
  window.addEventListener("site-view-change", close);
  window.addEventListener("scroll", position, { passive: true });
  window.addEventListener("resize", position);
}

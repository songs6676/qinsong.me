import { PointerDot } from "../particles/particle-cursor.mjs";
import {
  channels,
  presetCursor,
  readingColors,
  spectrum,
  themeIndicator,
  themeValue,
  toHex,
} from "./theme-colors.mjs";
import { setTabColor } from "./phase-icon.mjs";

const root = document.documentElement;
const picker = document.getElementById("theme-picker");
const toggle = document.getElementById("theme-toggle");
const options = document.getElementById("theme-choices");
const custom = document.getElementById("theme-custom");
const wheel = document.getElementById("color-wheel");
const ring = document.getElementById("color-ring");
const swap = document.getElementById("color-swap");
const pointer = document.getElementById("field-pointer");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const dark = matchMedia("(prefers-color-scheme: dark)");
const themeKey = "songs-ecology-theme",
  slotKey = "song-palette-color";
const read = (key) => {
  try {
    return themeValue(localStorage.getItem(key));
  } catch {
    return null;
  }
};
const requested = () => themeValue(new URL(location.href).searchParams.get("theme"));
let preference = requested() || read(themeKey);
const selection = () => preference || (dark.matches ? "dark" : "light");
let active;
let slot;

// The field and the palette use the same dot. Sample it only when the palette
// opens, so animating hundreds of particles never invalidates the header styles.
export const cursor = new PointerDot();
function take(color) {
  cursor.color = channels(color);
  picker.style.setProperty("--held", color);
  swap.style.color = readingColors(color).ink;
  if (!pointer.hidden) cursor.paint(pointer);
}

function render(value) {
  active = value;
  const colored = value.startsWith("#");
  const colors = colored ? readingColors(value) : null;
  const paper = colored ? colors.paper : value === "light";
  // Reflect the last mode, not a colour sampled while moving the pointer.
  const indicator = themeIndicator(value);
  picker.style.setProperty("--indicator-color", indicator);
  setTabColor(indicator);
  root.dataset.theme = paper ? "paper" : "dark";
  root.toggleAttribute("data-custom", colored);
  if (colored) {
    root.style.setProperty("--chosen", value);
    for (const key of ["ink", "copy", "muted"]) root.style.setProperty("--chosen-" + key, colors[key]);
  }
  // The stored colour can match a preset, even when that preset isn't selected.
  const swatches = { dark: "#111111", light: "#ffffff", custom: slot };
  const background = channels(colored ? value : swatches[value]);
  for (const [name, fill] of Object.entries(swatches)) {
    const button = document.getElementById("theme-" + name);
    const blendsIn = channels(fill).every((n, i) => Math.abs(n - background[i]) < 48);
    button.style.setProperty("--fill", fill);
    button.toggleAttribute("data-low-contrast", blendsIn);
    button.setAttribute("aria-pressed", String(name === (colored ? "custom" : value)));
  }
  root.dispatchEvent(new Event("site-theme-change"));
}

// Expand only a background layer. A document transition would suspend hit
// testing and interrupt a second click while the first colour is spreading.
let wash;
function reveal(value, origin) {
  wash?.remove();
  if (reduced.matches || !origin.animate || document.hidden) return render(value);
  const box = origin.getBoundingClientRect();
  const x = box.left + box.width / 2,
    y = box.top + box.height / 2;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.065;
  const layer = (wash = document.createElement("div"));
  layer.className = "theme-wash";
  layer.style.background = getComputedStyle(document.body).backgroundColor;
  const wave = document.createElement("i");
  Object.assign(wave.style, {
    left: x - r + "px",
    top: y - r + "px",
    width: 2 * r + "px",
    height: 2 * r + "px",
  });
  layer.append(wave);
  document.body.prepend(layer);
  render(value);
  const animation = wave.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], {
    duration: 440,
    fill: "forwards",
    easing: "cubic-bezier(.28,.62,.36,1)",
  });
  animation.onfinish = animation.oncancel = () => {
    layer.remove();
    if (wash === layer) wash = null;
  };
}

function choose(value, origin) {
  if (value.startsWith("#")) {
    take(slot);
    slot = value;
  } else {
    // This also restores the cursor after sampling on the current background.
    take(presetCursor[value]);
  }
  preference = value;
  try {
    localStorage.setItem(themeKey, value);
    if (value.startsWith("#") || active.startsWith("#")) localStorage.setItem(slotKey, slot);
  } catch {}
  const url = new URL(location.href);
  url.searchParams.set("theme", value);
  history.replaceState(history.state, "", url);
  if (active !== value) reveal(value, origin);
}
function restore() {
  const value = selection();
  const stored = read(slotKey);
  slot = value.startsWith("#") ? value : stored?.startsWith("#") ? stored : "#246bff";
  render(value);
  take(presetCursor[root.dataset.theme === "paper" ? "light" : "dark"]);
}
restore();
dark.addEventListener("change", () => {
  if (!preference) restore();
});
window.addEventListener("popstate", () => {
  const value = requested() || read(themeKey);
  if (value === preference) return;
  preference = value;
  restore();
});

let closeTimer, ringTimer;
function showWheel(open) {
  clearTimeout(ringTimer);
  wheel.inert = !open;
  custom.setAttribute("aria-expanded", String(open));
}
function expand() {
  clearTimeout(closeTimer);
  if (!options.inert) return;
  take(toHex(cursor.color));
  picker.setAttribute("data-open", "");
  toggle.setAttribute("aria-expanded", "true");
  toggle.inert = true;
  options.inert = false;
}
function fold() {
  clearTimeout(closeTimer);
  showWheel(false);
  picker.removeAttribute("data-open");
  options.inert = true;
  toggle.inert = false;
  toggle.setAttribute("aria-expanded", "false");
}
picker.addEventListener("pointerenter", (e) => {
  if (e.pointerType === "mouse") expand();
});
picker.addEventListener("pointerleave", (e) => {
  if (e.pointerType === "mouse" && !picker.matches(":has(:focus-visible)")) {
    closeTimer = setTimeout(fold, 300);
  }
});
toggle.addEventListener("click", (e) => {
  expand();
  if (e.detail) showWheel(true);
  else document.getElementById("theme-dark").focus();
});
for (const id of ["dark", "light"]) {
  const button = document.getElementById("theme-" + id);
  button.addEventListener("click", () => choose(id, button));
}
custom.addEventListener("pointerenter", (e) => {
  if (e.pointerType === "mouse") ringTimer = setTimeout(() => showWheel(true), 450);
});
custom.addEventListener("pointerleave", () => clearTimeout(ringTimer));
custom.addEventListener("focus", () => {
  if (custom.matches(":focus-visible")) showWheel(true);
});
for (const button of [custom, swap]) {
  button.addEventListener("click", () => choose(toHex(cursor.color), button));
}
function outside(e) {
  if (!options.inert && !picker.contains(e.target)) fold();
}
document.addEventListener("pointerdown", outside, true);
document.addEventListener("focusin", outside);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !options.inert) {
    fold();
    toggle.focus({ preventScroll: true });
  }
});
window.addEventListener("site-view-change", fold);
window.addEventListener("blur", fold);

const brush = ring.getContext("2d");
let hue = 0,
  tone = 1;
if (brush) {
  brush.scale(2, 2);
  for (let t = 0; t < 3; t++) {
    const radius = 42 + 18 * t,
      count = 18 + 8 * t;
    for (let i = 0; i < count; i++) {
      const angle = (i * 2 * Math.PI) / count;
      brush.fillStyle = spectrum((i * 360) / count, t);
      brush.beginPath();
      brush.arc(92 + Math.sin(angle) * radius, 92 - Math.cos(angle) * radius, 6.5, 0, 2 * Math.PI);
      brush.fill();
    }
  }
}
function updateSlider() {
  ring.setAttribute("aria-valuenow", String(hue));
  ring.setAttribute("aria-valuetext", spectrum(hue, tone));
}
updateSlider();
function sample(e) {
  const box = ring.getBoundingClientRect();
  const x = ((e.clientX - box.left) / box.width) * 184 - 92;
  const y = ((e.clientY - box.top) / box.height) * 184 - 92;
  const r = Math.hypot(x, y);
  if (r < 29) return;
  hue = Math.round(360 + (Math.atan2(x, -y) * 180) / Math.PI) % 360;
  tone = r < 51 ? 0 : r < 69 ? 1 : 2;
  take(spectrum(hue, tone));
  updateSlider();
}
ring.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  ring.setPointerCapture(e.pointerId);
  sample(e);
});
ring.addEventListener("pointermove", (e) => {
  if (ring.hasPointerCapture(e.pointerId)) sample(e);
});
ring.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    swap.click();
    return;
  }
  if (e.key === "ArrowLeft") hue = (hue + 355) % 360;
  else if (e.key === "ArrowRight") hue = (hue + 5) % 360;
  else if (e.key === "ArrowUp") tone = Math.max(0, tone - 1);
  else if (e.key === "ArrowDown") tone = Math.min(2, tone + 1);
  else return;
  e.preventDefault();
  take(spectrum(hue, tone));
  updateSlider();
});

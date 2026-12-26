import { cursor as dot } from "../theme/theme-picker.mjs";
import { RING_WIDTH, sweepCursor } from "./cursor-obstacle.mjs";
import { DOT_SIZE, nearbyColor, releaseParticles } from "./particle-cursor.mjs";

// Map pointer, touch, cover snapping and palette interactions to the simulation’s mouse state.
// Read the canvas size and active particles at event time to account for scrolling and rotation.
export function bindFieldInput(readField, pageObstacles) {
  const root = document.documentElement;
  let pointerId = null;
  const holdDelay = 180;
  const tapSlop = 8;
  const picker = document.getElementById("theme-picker");
  const pointer = document.getElementById("field-pointer");
  pointer.style.width = pointer.style.height = DOT_SIZE + "px";
  let onSwitch = false;

  const mouse = {
    x: 0,
    y: 0,
    active: false,
    down: false,
    touch: false,
    start: 0,
    startX: 0,
    startY: 0,
    dragged: false,
  };

  function isHolding(now) {
    return mouse.active && mouse.down && now - mouse.start >= holdDelay;
  }

  // Convert the cursor’s screen pixels to simulation coordinates.
  function projectMouse({ unitsPerPixel, offset }) {
    mouse.x = dot.x * unitsPerPixel;
    mouse.y = (dot.y - offset) * unitsPerPixel;
  }

  function advance(now, particles, paper) {
    if (onSwitch || (pointer.hidden && !mouse.active)) return;
    const field = readField();
    if (mouse.active) projectMouse(field);
    if (pointer.hidden) return;
    const units = field.unitsPerPixel;
    dot.step(
      now,
      dot.cover?.color ?? nearbyColor(particles, mouse.x, mouse.y, 86 * units, paper, dot.color),
      mouse.down
    );
  }

  function paint() {
    if (!pointer.hidden) dot.paint(pointer);
  }

  function inField(e) {
    const { active, currentView } = readField();
    return (
      active.length > 0 &&
      currentView === "about" &&
      !e.target.closest?.(
        "a, button, input, select, textarea, [contenteditable], summary, .email-contact, #chat-links, .note-preview, .topic-detail, #work-viewer, #work-hint, #theme-picker"
      )
    );
  }

  function onText(e) {
    const { currentView, width, height } = readField();
    return currentView === "about" && pageObstacles.nearText(e.clientX, e.clientY, width, height);
  }

  function clearPointer() {
    onSwitch = false;
    pointerId = null;
    mouse.active = false;
    mouse.down = false;
    if (!pointer.hidden) {
      pointer.hidden = true;
      root.classList.remove("field-cursor");
    }
  }

  function track(e, cover = null) {
    const wasActive = mouse.active;
    const fromX = mouse.x,
      fromY = mouse.y;
    mouse.touch = e.pointerType !== "mouse";
    mouse.active = !cover;
    let magnet = null;
    if (cover) {
      const box = cover.getBoundingClientRect();
      const color = getComputedStyle(cover)
        .getPropertyValue("--cursor-tint")
        .trim()
        .split(/\s+/)
        .map(Number);
      magnet = { x: box.left + box.width / 2, y: box.top + box.height / 2, color };
    }
    if (pointer.hidden) dot.offsetX = dot.offsetY = 0;
    dot.move(e.clientX, e.clientY, performance.now(), magnet);
    if (!mouse.touch) {
      dot.paint(pointer);
      pointer.hidden = false;
      root.classList.add("field-cursor");
    }
    if (cover) return;
    const field = readField();
    projectMouse(field);
    const { active, unitsPerPixel, dotRadius, width, height } = field;
    if (mouse.down && Math.hypot(e.clientX - mouse.startX, e.clientY - mouse.startY) > tapSlop) {
      mouse.dragged = true;
    }
    const radius = (DOT_SIZE / 2) * unitsPerPixel;
    const content = pageObstacles.read(width, height);
    sweepCursor(
      active,
      wasActive ? fromX : mouse.x,
      wasActive ? fromY : mouse.y,
      mouse.x,
      mouse.y,
      radius,
      (p, oldX, oldY, x, y) => {
        content?.move(p, oldX, oldY, dotRadius, { x, y, radius: radius + RING_WIDTH / 2 });
        p.oldX = p.x;
        p.oldY = p.y;
      }
    );
  }

  let hoverPoint = null;
  function hover(e) {
    onSwitch =
      e.pointerType === "mouse" && picker.contains(e.target) && !e.target.closest?.("#color-wheel");
    if (onSwitch) {
      mouse.active = false;
      // Keep the dot centred on the actual hit point on both sides of the palette.
      dot.move(e.clientX, e.clientY, performance.now(), null);
      dot.size = 1;
      dot.stretch = dot.velocity = dot.offsetX = dot.offsetY = 0;
      dot.paint(pointer);
      pointer.hidden = false;
      root.classList.add("field-cursor");
      return;
    }
    const cover =
      e.pointerType === "mouse" && !mouse.down && e.target.closest?.(".favourite-cover");
    if (cover) return track(e, cover);
    if (!inField(e) || (!mouse.down && onText(e))) return clearPointer();
    track(e);
  }
  window.addEventListener("pointermove", (e) => {
    if (
      !readField().playing ||
      !e.isPrimary ||
      (e.pointerType !== "mouse" && pointerId !== e.pointerId)
    )
      return;
    hoverPoint =
      e.pointerType === "mouse" && !e.buttons ? { clientX: e.clientX, clientY: e.clientY } : null;
    if (e.buttons && pointerId !== e.pointerId && !picker.contains(e.target)) return clearPointer();
    hover(e);
  });

  picker.addEventListener("pointerleave", () => {
    if (onSwitch) clearPointer();
  });
  window.addEventListener("pointerdown", (e) => {
    if (e.isPrimary) hoverPoint = null;
    if (!readField().playing || !e.isPrimary || e.button !== 0 || !inField(e) || onText(e)) return;
    if (e.pointerType === "mouse") {
      e.preventDefault();
      const selection = window.getSelection();
      if (selection?.type === "Range") selection.removeAllRanges();
    } else clearPointer();
    track(e);
    pointerId = e.pointerId;
    mouse.down = true;
    mouse.start = performance.now();
    mouse.startX = e.clientX;
    mouse.startY = e.clientY;
    mouse.dragged = false;
  });

  window.addEventListener("pointerup", (e) => {
    if (e.isPrimary && e.pointerType === "mouse")
      hoverPoint = { clientX: e.clientX, clientY: e.clientY };
    if (e.pointerId !== pointerId) return;
    if (!inField(e)) return clearPointer();
    track(e);
    const held = isHolding(performance.now());
    pointerId = null;
    mouse.down = false;
    if (held || !mouse.dragged) {
      const { active, unitsPerPixel } = readField();
      releaseParticles(active, mouse, unitsPerPixel, held);
    }
    if (mouse.touch || onText(e)) clearPointer();
  });

  function forgetPointer() {
    hoverPoint = null;
    clearPointer();
  }
  window.addEventListener("pointercancel", (e) => {
    if (e.isPrimary) forgetPointer();
  });
  window.addEventListener("pointerout", (e) => {
    if (e.isPrimary && !e.relatedTarget) forgetPointer();
  });
  window.addEventListener("blur", forgetPointer);

  // Scrolling can change what’s under a stationary cursor.
  function refreshHover() {
    if (!readField().playing || !hoverPoint) return clearPointer();
    const target = document.elementFromPoint(hoverPoint.clientX, hoverPoint.clientY);
    if (target) hover({ ...hoverPoint, pointerType: "mouse", target });
    else forgetPointer();
  }
  window.addEventListener("hashchange", forgetPointer);

  return { mouse, isHolding, advance, paint, clearPointer, refreshHover };
}

// Fit the actual painted image, including square podcasts and tall books.
function fitted(box, ratio, bottom) {
  const width = Math.min(box.width, box.height * ratio);
  const height = width / ratio;
  const x = box.left + (box.width - width) / 2;
  const y = box.top + (box.height - height) * (bottom ? 1 : .5);
  return { x, y, width, height };
}

export function moveCover(viewer, thumb, closing) {
  if (!thumb?.naturalWidth || !thumb.isConnected) return;
  const bounds = thumb.getBoundingClientRect();
  if (!bounds.width || bounds.bottom < 0 || bounds.top >= innerHeight) return;
  const frame = viewer.querySelector(".work-art");
  const box = viewer.getBoundingClientRect();
  const ratio = thumb.naturalWidth / thumb.naturalHeight;
  const small = fitted(bounds, ratio, getComputedStyle(thumb).objectPosition.endsWith("100%"));
  const large = fitted(frame.getBoundingClientRect(), ratio, false);
  const scale = small.width / large.width;
  const left = large.x - box.left, top = large.y - box.top;
  const x = small.x - box.left - left * scale;
  const y = small.y - box.top - top * scale;
  const right = box.width - left - large.width, bottom = box.height - top - large.height;
  // Keep the thumbnail on screen until the high-resolution image decodes.
  const full = frame.querySelector("img");
  if (!closing && !full.naturalWidth) {
    const placeholder = new Image();
    placeholder.src = thumb.currentSrc;
    placeholder.alt = "";
    frame.prepend(placeholder);
    full.decode().then(() => {
      if (placeholder.parentNode === frame) placeholder.remove();
    }, () => {});
  }
  const smallFrame = {
    transform: "translate(" + x + "px," + y + "px) scale(" + scale + ")",
    clipPath: "inset(" + [top, right, bottom, left].map(n => n + "px").join(" ") + " round 0px)",
  };
  const fullFrame = { transform: "none", clipPath: "inset(0px round 8px)" };
  const timing = {
    id: "cover-flight", duration: closing ? 290 : 410, fill: "both",
    easing: closing ? "cubic-bezier(.4,0,.35,1)" : "cubic-bezier(.22,.75,.22,1)",
  };
  // The shelf only hands off a cover during opening and closing. Browsing
  // inside the dialog must not punch holes in the shelf behind it.
  const source = thumb.parentElement.animate({
    opacity: closing ? [1, 1, 0] : [0, 0, 1], offset: [0, .68, 1],
  }, { ...timing, id: "shelf-handoff" });
  const panel = viewer.animate(closing ? [fullFrame, smallFrame] : [smallFrame, fullFrame], timing);
  return { panel, source };
}

export function resizeScene(scene, oldHeight, timing) {
  const newHeight = scene.offsetHeight;
  if (oldHeight !== newHeight)
    scene.animate({ height: [oldHeight + "px", newHeight + "px"] }, timing);
}

export function changeCover(scene, frame, info, direction) {
  const art = scene.querySelector(".work-art");
  const previous = art.lastElementChild.naturalWidth ? art.lastElementChild : art.firstElementChild;
  const next = frame.firstElementChild;
  const oldHeight = scene.offsetHeight;
  // Both images now share the same object-fit box, even on a narrow screen.
  frame.prepend(previous);
  scene.replaceChildren(frame, info);
  const timing = { duration: 285, easing: "cubic-bezier(.22,.75,.22,1)" };
  const shift = distance => "translateX(" + direction * distance + "px)";
  const exit = previous.animate({
    opacity: [1, 0], transform: ["none", shift(-18)],
  }, { ...timing, fill: "forwards" });
  exit.onfinish = () => previous.remove();
  // Add the two complementary opacities only while the covers overlap.
  next.animate({
    opacity: [0, 1], transform: [shift(18), "none"], mixBlendMode: ["plus-lighter", "plus-lighter"],
  }, timing);
  info.animate({ opacity: [0, 1], transform: [shift(8), "none"] }, timing);
  resizeScene(scene, oldHeight, timing);
  return exit;
}

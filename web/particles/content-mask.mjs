import { createContentCollider } from "./content-collision.mjs";

function visible(element) {
  const collapsed = element.closest("details:not([open])");
  if (collapsed && !collapsed.querySelector(":scope > summary")?.contains(element)) return false;
  return (
    element.checkVisibility?.({ checkVisibilityCSS: true }) ??
    (element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible")
  );
}

function setFont(ctx, style) {
  ctx.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(" ");
  ctx.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
  ctx.wordSpacing = style.wordSpacing === "normal" ? "0px" : style.wordSpacing;
}

function drawText(ctx, text, left, top, height, width) {
  if (!text.trim() || width <= 0) return;
  const metrics = ctx.measureText(text);
  if (!metrics.width) return;
  const baseline =
    top + (height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
  ctx.save();
  ctx.translate(left, baseline);
  ctx.scale(width / metrics.width, 1);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function drawPageText(ctx, rect, textBoxes, scope) {
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.data;
    const parent = node.parentElement;
    if (
      !text.trim() ||
      !parent ||
      parent.closest(
        "svg, script, style, canvas, .quartz-graph-links:not(:focus-within,.graph-links-visible)"
      ) ||
      !visible(parent)
    )
      continue;
    range.setStart(node, 0);
    range.setEnd(node, text.length);
    const boxes = Array.from(range.getClientRects()).filter((box) => box.width);
    if (!boxes.some((box) => box.bottom > rect.top && box.top < rect.bottom)) continue;
    textBoxes.push(...boxes);
    const style = getComputedStyle(parent);
    setFont(ctx, style);
    const draw = (value, box, right) => {
      const width = right - box.left;
      drawText(ctx, value.replace(/\s+/g, " ").trim(), box.left, box.top, box.height, width);
      if (style.textDecorationLine.includes("underline")) {
        const offset = parseFloat(style.textUnderlineOffset) || 2;
        ctx.fillRect(box.left, box.bottom - 3 + offset, width, 1);
      }
    };
    if (boxes.length === 1) {
      draw(text, boxes[0], boxes[0].right);
      continue;
    }

    // DOM ranges locate the line breaks made by the browser, including CJK wraps.
    let line = null;
    let start = 0;
    let offset = 0;
    let end = 0;
    let right = 0;
    for (const char of text) {
      range.setStart(node, offset);
      range.setEnd(node, offset + char.length);
      const box = range.getBoundingClientRect();
      if (box.width) {
        if (!line || Math.abs(box.top - line.top) > 1) {
          if (line) draw(text.slice(start, end), line, right);
          line = box;
          start = offset;
        }
        right = box.right;
        end = offset + char.length;
      }
      offset += char.length;
    }
    if (line) draw(text.slice(start, end), line, right);
  }
}

function svgPath(element) {
  const tag = element.localName;
  const number = (name) => element[name].baseVal.value;
  if (tag === "path") return new Path2D(element.getAttribute("d") || "");
  const path = new Path2D();
  if (tag === "circle" || tag === "ellipse") {
    const rx = number(tag === "circle" ? "r" : "rx");
    const ry = tag === "circle" ? rx : number("ry");
    path.ellipse(number("cx"), number("cy"), rx, ry, 0, 0, Math.PI * 2);
  } else if (tag === "rect") {
    path.roundRect(number("x"), number("y"), number("width"), number("height"), {
      x: number("rx"),
      y: number("ry") || number("rx"),
    });
  } else if (tag === "line") {
    path.moveTo(number("x1"), number("y1"));
    path.lineTo(number("x2"), number("y2"));
  } else if (element.points.numberOfItems) {
    const first = element.points.getItem(0);
    path.moveTo(first.x, first.y);
    for (let i = 1; i < element.points.numberOfItems; i++) {
      const { x, y } = element.points.getItem(i);
      path.lineTo(x, y);
    }
    if (tag === "polygon") path.closePath();
  }
  return path;
}

function drawSvgs(ctx, scope) {
  for (const svg of scope.querySelectorAll("svg")) {
    if (!visible(svg)) continue;
    for (const element of svg.querySelectorAll(
      "path, circle, ellipse, rect, line, polyline, polygon"
    )) {
      if (element.closest("defs, clipPath, mask, .graph-echo")) continue;
      const matrix = element.getScreenCTM();
      if (!matrix || !element.getClientRects().length) continue;
      const style = getComputedStyle(element);
      if (style.visibility !== "visible" || Number(style.opacity) === 0) continue;
      const path = svgPath(element);
      ctx.save();
      ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
      if (style.fill !== "none") {
        ctx.globalAlpha = Number(style.opacity) * Number(style.fillOpacity);
        ctx.fillStyle = style.fill;
        ctx.fill(path, style.fillRule);
      }
      const strokeWidth = parseFloat(style.strokeWidth);
      if (style.stroke !== "none" && strokeWidth > 0) {
        ctx.globalAlpha = Number(style.opacity) * Number(style.strokeOpacity);
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = strokeWidth;
        ctx.lineCap = style.strokeLinecap;
        ctx.lineJoin = style.strokeLinejoin;
        ctx.stroke(path);
      }
      ctx.restore();
    }
  }
}

function drawImagesAndDetails(ctx) {
  for (const img of document.images) {
    if (!visible(img) || img.style.opacity === "0") continue;
    const r = img.getBoundingClientRect();
    if (!img.naturalWidth || new URL(img.currentSrc, location.href).origin !== location.origin)
      continue;
    const style = getComputedStyle(img);
    const border = parseFloat(style.borderLeftWidth) || 0;
    const scale = Math.min(
      (r.width - 2 * border) / img.naturalWidth,
      (r.height - 2 * border) / img.naturalHeight
    );
    const width = img.naturalWidth * scale;
    const height = img.naturalHeight * scale;
    if (scale > 0)
      ctx.drawImage(
        img,
        r.left + (r.width - width) / 2,
        r.top + (r.height - height) / 2,
        width,
        height
      );
  }
  // Only the header's lettering and icons are solid. Decorative rules under
  // the header and the active tab must not divide the simulation in two.
  for (const element of document.querySelectorAll(".favourites, .favourite, .about-copy img")) {
    if (!visible(element)) continue;
    const style = getComputedStyle(element);
    const r = element.getBoundingClientRect();
    const [top, right, bottom, left] = ["Top", "Right", "Bottom", "Left"].map(
      (side) => parseFloat(style["border" + side + "Width"]) || 0
    );
    if (style.borderTopColor !== "rgba(0, 0, 0, 0)") ctx.fillRect(r.left, r.top, r.width, top);
    if (style.borderBottomColor !== "rgba(0, 0, 0, 0)")
      ctx.fillRect(r.left, r.bottom - bottom, r.width, bottom);
    ctx.fillRect(r.left, r.top, left, r.height);
    ctx.fillRect(r.right - right, r.top, right, r.height);
  }
  const marker = document.createRange();
  for (const element of document.querySelectorAll("summary, .note-body li")) {
    if (!visible(element)) continue;
    marker.selectNodeContents(element);
    const line = marker.getClientRects()[0];
    if (!line) continue;
    const x = line.left - 9;
    const y = (line.top + line.bottom) / 2;
    ctx.beginPath();
    if (element.localName === "li") ctx.arc(x + 2, y, 1.6, 0, Math.PI * 2);
    else if (element.parentElement.open) {
      ctx.moveTo(x - 3, y - 3);
      ctx.lineTo(x + 4, y - 3);
      ctx.lineTo(x + 0.5, y + 3);
    } else {
      ctx.moveTo(x - 2, y - 4);
      ctx.lineTo(x + 4, y);
      ctx.lineTo(x - 2, y + 4);
    }
    ctx.fill();
  }
}

export function createPageObstacles(canvas) {
  const header = document.querySelector(".top");
  const main = document.getElementById("about-view");
  const preview = document.querySelector("#note-preview");
  let dirty = true;
  // Keep at most two surfaces. Scrolling changes the visible text, but
  // returning to the same opening needs neither layout nor a pixel readback.
  const mobile = matchMedia("(max-width: 689px), (pointer: coarse)");
  let opening, other, current;
  const invalidate = () => {
    dirty = true;
    if (opening) opening.collider = null;
  };
  const observer = new MutationObserver((records) => {
    // Loading a shelf thumbnail below the mobile opening cannot move text.
    if (opening && records.every(({ target }) => target.closest?.(".favourites .work-art"))) {
      dirty = true;
    } else invalidate();
  });
  for (const tree of [main, header])
    observer.observe(tree, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "hidden", "aria-current", "open"],
    });
  window.addEventListener("scroll", () => { dirty = true; }, { passive: true, capture: true });
  window.addEventListener("load", (event) => {
    if (opening && event.target.closest?.(".favourites .work-art")) dirty = true;
    else invalidate();
  }, true);
  for (const name of ["resize", "animationend", "input", "focusin", "focusout"]) {
    window.addEventListener(name, invalidate, { passive: true, capture: true });
  }
  window.addEventListener("hashchange", invalidate);
  document.getElementById("theme-toggle")?.addEventListener("transitionend", invalidate);
  document.fonts.ready.then(invalidate);

  return {
    invalidate,
    // As a new layout appears, let the travelling swarm pass behind it
    // without ejecting particles from underneath new text or images.
    occlude(field, worldWidth, worldHeight) {
      if (!current || dirty) return;
      field.save();
      field.globalCompositeOperation = "destination-out";
      field.drawImage(current.mask, 0, 0, worldWidth, worldHeight);
      field.restore();
    },
    nearText(x, y, worldWidth, worldHeight) {
      if (!this.read(worldWidth, worldHeight)) return false;
      const padding = 4;
      return current.textBoxes.some(
        (box) =>
          x >= box.left - padding &&
          x <= box.right + padding &&
          y >= box.top - padding &&
          y <= box.bottom + padding
      );
    },
    read(worldWidth, worldHeight) {
      if (!dirty) return current.collider;
      const atOpening = mobile.matches && scrollY === 0;
      if (atOpening && opening?.collider) {
        current = opening;
        dirty = false;
        return current.collider;
      }
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      current = atOpening ? (opening ??= surface()) : (other ??= surface());
      const { mask, ctx, textBoxes } = current;
      dirty = false;
      const scale = Math.min(1.5, Math.sqrt(1100000 / (r.width * r.height)));
      const width = Math.max(1, Math.round(r.width * scale));
      const height = Math.max(1, Math.round(r.height * scale));
      mask.width = width;
      mask.height = height;
      ctx.setTransform(width / r.width, 0, 0, height / r.height, 0, 0);
      ctx.translate(-r.left, -r.top);
      ctx.fillStyle = "#fff";
      textBoxes.length = 0;
      const visibleTop = Math.max(r.top, header.getBoundingClientRect().bottom);
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.left, visibleTop, r.width, Math.max(0, r.bottom - visibleTop));
      ctx.clip();
      drawPageText(ctx, { top: visibleTop, bottom: r.bottom }, textBoxes, main);
      drawSvgs(ctx, main);
      drawImagesAndDetails(ctx);
      ctx.restore();
      drawPageText(ctx, r, textBoxes, header);
      drawSvgs(ctx, header);
      if (preview && !preview.hidden) {
        drawPageText(ctx, r, textBoxes, preview);
        drawSvgs(ctx, preview);
      }
      current.collider = createContentCollider(
        ctx.getImageData(0, 0, width, height),
        width / worldWidth,
        height / worldHeight
      );
      return current.collider;
    },
  };
}

function surface() {
  const mask = document.createElement("canvas");
  const ctx = mask.getContext("2d", { willReadFrequently: true });
  return { mask, ctx, textBoxes: [], collider: null };
}

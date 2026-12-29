// A deliberate drag or a short, quick flick turns one page. Vertical movement
// and pinch zoom belong to the browser.
export function turnsPage(distance, width, elapsed) {
  return distance >= width * .23 || (distance >= 32 && distance / Math.max(1, elapsed) >= .5);
}

export function enableCoverSwipe(scene, { available, neighbor, commit, step, reduced }) {
  let drag;

  function detach(incoming) {
    incoming?.remove();
    incoming?.style.removeProperty("translate");
    incoming?.removeAttribute("aria-hidden");
  }

  function reset() {
    if (!drag) return;
    const { art, image, incoming, motion } = drag;
    drag = null;
    motion?.forEach(animation => animation.cancel());
    art.classList.remove("swiping");
    image.style.removeProperty("translate");
    detach(incoming);
  }

  scene.addEventListener("pointerdown", event => {
    if (!event.isPrimary) return reset();
    if (event.pointerType !== "touch" || drag || !available()) return;
    const art = scene.querySelector(".work-art");
    if (!art.contains(event.target)) return;
    drag = {
      art, image: art.firstElementChild, id: event.pointerId, width: art.clientWidth,
      start: event.clientX, y: event.clientY, time: event.timeStamp, x: 0,
    };
    scene.setPointerCapture(event.pointerId);
  });

  scene.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId || drag.motion) return;
    const dx = event.clientX - drag.start;
    const dy = event.clientY - drag.y;
    if (!drag.direction) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.25) return reset();
      drag.art.classList.add("swiping");
    }
    const direction = dx < 0 ? 1 : -1;
    if (direction !== drag.direction) {
      detach(drag.incoming);
      drag.direction = direction;
      drag.incoming = neighbor(direction);
      drag.incoming.setAttribute("aria-hidden", "true");
      drag.art.append(drag.incoming);
    }
    // Never pull a blank cover into view on a slow connection.
    const ready = drag.incoming.firstElementChild.naturalWidth;
    const limit = ready ? drag.width : 12;
    drag.x = Math.max(-limit, Math.min(limit, dx));
    drag.image.style.translate = drag.x + "px";
    drag.incoming.style.translate = (drag.x + direction * drag.width) + "px";
  });

  async function finish(event) {
    if (event.pointerId !== drag?.id || drag.motion) return;
    if (!drag.direction) return reset();
    const { direction, width, image, incoming, start, time } = drag;
    const distance = (start - event.clientX) * direction;
    const turn = event.type === "pointerup" && turnsPage(distance, width, event.timeStamp - time);
    if (turn && !incoming.firstElementChild.naturalWidth) {
      reset();
      return step(direction);
    }
    const end = turn ? -direction * width : 0;
    const active = drag;
    if (!reduced.matches) {
      const duration = Math.min(235, 95 + Math.abs(end - drag.x) * .48);
      drag.motion = [image, incoming].map((el, i) => el.animate(
        [{ translate: el.style.translate }, { translate: end + i * direction * width + "px" }],
        { duration, fill: "forwards", easing: "cubic-bezier(.2,.68,.28,1)" }
      ));
      await drag.motion[0].finished.catch(() => {});
    }
    if (drag !== active) return;
    reset();
    if (turn) commit(direction, incoming);
  }
  scene.addEventListener("pointerup", finish);
  scene.addEventListener("pointercancel", finish);
  scene.addEventListener("lostpointercapture", finish);
  return reset;
}

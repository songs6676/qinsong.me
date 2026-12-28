// The list shares the swarm's particle indices. Only measured, on-screen
// title markers take part, so a long archive never flies across the screen.
export function listGeometry(list, nodes) {
  const bounds = list.getBoundingClientRect();
  const markers = list.querySelectorAll(".note-dot");
  const visible = [];
  for (let i = 0; i < markers.length; i++) {
    const marker = markers[i];
    const box = marker.getBoundingClientRect();
    if (!box.width || box.bottom < 0 || box.top > innerHeight) continue;
    const { id, index } = nodes[i];
    visible.push({
      id, index, visible: true, tint: getComputedStyle(marker).backgroundColor,
      screenX: box.left + box.width / 2 - bounds.left,
      screenY: box.top + box.height / 2 - bounds.top,
      screenRadius: box.width / 2,
    });
  }
  return { slot: list, layout: { list: true, overview: true, nodes: visible, links: [] } };
}

export function screenPoints({ slot, layout }) {
  const { left, top } = slot.getBoundingClientRect();
  const points = new Map();
  for (const node of layout?.nodes ?? []) {
    if (!node.visible) continue;
    points.set(node.id, {
      x: left + node.screenX, y: top + node.screenY, radius: node.screenRadius, tint: node.tint,
    });
  }
  return points;
}

// Animate temporary dots in viewport coordinates. The real canvas can start
// its simulation immediately and the list can return to its old scroll offset.
export function moveMarkers(from, to, target) {
  const layer = document.createElement("div");
  layer.className = "marker-flight";
  layer.setAttribute("aria-hidden", "true");
  const duration = 470;
  for (const [id, end] of to) {
    const start = from.get(id);
    if (!start || end.y < 0 || end.y > innerHeight) continue;
    const dot = document.createElement("i");
    dot.style.left = end.x + "px";
    dot.style.top = end.y + "px";
    dot.style.width = dot.style.height = end.radius * 2 + "px";
    dot.style.background = end.tint;
    layer.append(dot);
    const shift = "translate(" + (start.x - end.x) + "px," + (start.y - end.y) + "px)";
    dot.animate([
      { transform: shift + " scale(" + start.radius / end.radius + ")" },
      { transform: "none" },
    ], { duration, easing: "cubic-bezier(.25,.72,.21,1)" });
  }
  document.body.append(layer);
  const reveal = target.animate({ opacity: [0, 1] }, {
    delay: layer.childElementCount ? 250 : 0, duration: 230, fill: "backwards",
  });
  function clear() {
    layer.remove();
    reveal.cancel();
  }
  reveal.onfinish = clear;
  return clear;
}

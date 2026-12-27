// Colour groups follow the top-level Workbench directory. Coordinates are
// layout hints, never links. Unknown directories get their own colour.
const styles = {
  Thoughts: [0.64, 0.45, "#cb6844", "#ff9e75"],
  Journal: [0.36, 0.62, "#397d69", "#87c8ae"],
  Methods: [0.31, 0.68, "#8963b0", "#c6a5f1"],
  Problems: [0.25, 0.24, "#bc8a25", "#f3cc72"],
  Essays: [0.82, 0.77, "#b04772", "#fea6c8"],
};

export function noteNetwork(notes) {
  const groups = new Map();
  const nodes = Object.entries(notes).map(([id, note], index) => {
    const name = note.category.split("/")[0];
    if (!groups.has(name)) {
      const [x, y, day, night] = styles[name] ?? [0.5, 0.5, "#52738a", "#bcdae9"];
      groups.set(name, { name, x, y, day, night, count: 0 });
    }
    const group = groups.get(name);
    return {
      id,
      index,
      title: note.title,
      modified: Date.parse(note.modified),
      group,
      order: group.count++,
      neighbors: new Set(),
    };
  });
  const lookup = new Map(nodes.map((n) => [n.id, n]));
  const links = [];
  for (const node of nodes) {
    for (const id of notes[node.id].related) {
      const other = lookup.get(id);
      if (!other || node === other || node.neighbors.has(other)) continue;
      links.push([node, other]);
      node.neighbors.add(other);
      other.neighbors.add(node);
    }
  }
  // Relative to the snapshot, so the same latest edits stay visible offline.
  const latest = nodes.reduce((max, n) => Math.max(max, n.modified || 0), 0);
  for (const n of nodes) {
    n.activity = Math.exp(-Math.max(0, latest - n.modified) / (7 * 86400000)) || 0;
  }
  return { nodes, links, groups: [...groups.values()].sort((a, b) => b.count - a.count) };
}

// All views use the full degree of a note, even if some neighbours are
// absent from a local graph. Tint and radius also drive the flying dots.
export function noteAppearance(note, paper, compact) {
  return {
    tint: paper ? note.group.day : note.group.night,
    radius: (compact ? 3 : 4) + Math.min(2.4, Math.sqrt(note.neighbors.size)),
  };
}

// Settle once per map size. The spring between linked notes is stronger
// than the weak tendency to stay near others in the same directory.
export function placeNotes({ nodes, links }, width, height) {
  const space = Math.min(24, Math.sqrt((width * height) / Math.max(1, nodes.length)) * 0.78);
  const compact = width < 470;
  const padding = Math.min(16, space * 0.8);
  for (const n of nodes) {
    const a = n.order * 2.399963;
    const r = Math.sqrt(n.order + 0.5) * space * 0.58;
    n.homeX = (compact ? n.group.y : n.group.x) * width;
    n.homeY = (compact ? n.group.x : n.group.y) * height;
    n.x = n.homeX + r * Math.cos(a);
    n.y = n.homeY + r * Math.sin(a);
  }
  for (let tick = 0; tick < 140; tick++) {
    for (const n of nodes) {
      n.dx = (n.homeX - n.x) * 0.018;
      n.dy = (n.homeY - n.y) * 0.018;
    }
    for (const [a, b] of links) {
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const k = 0.16 * (1 - (space * 1.36) / Math.max(0.1, Math.hypot(dx, dy)));
      a.dx += dx * k;
      a.dy += dy * k;
      b.dx -= dx * k;
      b.dy -= dy * k;
    }
    const reach = space * 2.75;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = 0; j < i; j++) {
        const b = nodes[j],
          dx = b.x - a.x,
          dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;
        const d = Math.sqrt(d2) || 0.01;
        const repel = (0.44 * Math.max(0, space - d) + 0.016 * (reach - d)) / d;
        a.dx -= dx * repel;
        a.dy -= dy * repel;
        b.dx += dx * repel;
        b.dy += dy * repel;
      }
    }
    for (const n of nodes) {
      n.x = Math.min(width - padding, Math.max(padding, n.x + n.dx * 0.6));
      n.y = Math.min(height - padding, Math.max(padding, n.y + n.dy * 0.6));
    }
  }
  return space;
}

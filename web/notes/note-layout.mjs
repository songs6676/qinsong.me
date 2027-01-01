import { folderRank, readingDate } from "./note-tree.mjs";

// The list and graph share one colour per category. Positions never imply links.
const styles = {
  Technical: [0.64, 0.65, "#aa791d", "#e9c16e"],
  Thoughts: [0.64, 0.45, "#cb6844", "#ff9e75"],
  Reflections: [0.38, 0.34, "#7861ae", "#bea7ec"],
  "Thought Experiments": [0.56, 0.5, "#9b5173", "#e69cb9"],
  Journal: [0.36, 0.62, "#397d69", "#87c8ae"],
  Methods: [0.31, 0.68, "#8963b0", "#c6a5f1"],
  Problems: [0.25, 0.24, "#bc8a25", "#f3cc72"],
  Essays: [0.82, 0.77, "#b04772", "#fea6c8"],
};

export function noteNetwork(notes) {
  const groups = new Map();
  const nodes = Object.entries(notes).map(([id, note], index) => {
    // Split the overview only. The reader still follows the original folder path.
    const [folder, child] = note.category.split("/");
    const name = folder === "Thoughts" && child === "Thought Experiments" ? child : folder;
    if (!groups.has(name)) {
      const [x, y, day, night] = styles[name] ?? [0.5, 0.5, "#52738a", "#bcdae9"];
      groups.set(name, { name, x, y, day, night, count: 0, selected: 0 });
    }
    const group = groups.get(name);
    const featured = note.featured === true;
    if (featured) group.selected++;
    return {
      id,
      index,
      featured,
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
  const ordered = [...groups.values()].sort((a, b) => folderRank(a.name) - folderRank(b.name) || b.count - a.count);
  return { nodes, links, groups: ordered };
}

// References stay in search and on the graph, but have no timeline or filter of their own.
export function overviewSections({ nodes, groups }, notes) {
  const timestamp = node => Date.parse(readingDate(notes[node.id]));
  const all = [...nodes].sort((a, b) => timestamp(b) - timestamp(a));
  const timeline = all.filter(node => node.group.name !== "References");
  const featured = all.filter(node => node.featured);
  const categories = groups.filter(group => group.name !== "References");
  return { all, timeline, featured, categories };
}

// All views use the full degree of a note, even if some neighbours are
// absent from a local graph. Tint and radius also drive the flying dots.
export function noteAppearance(note, paper, compact, overview = false) {
  return {
    tint: paper ? note.group.day : note.group.night,
    radius: (compact ? 3 : 4) + (overview ? 2 : 0) + Math.min(2.4, Math.sqrt(note.neighbors.size)),
  };
}

// The article is first. Start its neighbours evenly spaced before D3
// accounts for links between neighbours and the reader's dragging.
export function placeNeighbors(nodes, width, height) {
  const distance = Math.min(60, Math.min(width, height) * .28);
  const [current, ...neighbors] = nodes;
  current.x = width / 2;
  current.y = height / 2;
  neighbors.forEach((n, i) => {
    const angle = 2 * Math.PI * i / neighbors.length - Math.PI / 4;
    n.x = current.x + distance * Math.cos(angle);
    n.y = current.y + distance * Math.sin(angle);
  });
  return distance;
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
  fitOverview(nodes, links, width, height);
}

// Frame the settled points themselves, not the directory's suggested centre.
// Keep the zoom transform free for the reader and the same positions for flight.
function fitOverview(nodes, links, width, height) {
  if (nodes.length === 1) {
    nodes[0].x = width / 2;
    nodes[0].y = height / 2;
    return;
  }
  const linked = new Set(links.flat());
  const detached = [], core = [];
  for (const n of nodes) {
    if (n.featured && !linked.has(n)) detached.push(n);
    else core.push(n);
  }
  const compact = width < 470 && detached.length > 0;
  // Leave space for two lines of text, or three on narrow displays.
  const edge = Math.min(height / 3, compact ? 78 : 58);
  if (core.length) {
    const xs = core.map(n => n.x), ys = core.map(n => n.y);
    const left = Math.min(...xs), top = Math.min(...ys);
    const dx = Math.max(...xs) - left, dy = Math.max(...ys) - top;
    const sx = Math.min(5, width * (compact ? .63 : .7) / Math.max(dx, 1));
    const padding = detached.length ? Math.max(edge, height * .17) + 20 : height * .12;
    const sy = Math.min(5, Math.max(height * .36, height - padding * 2) / Math.max(dy, 1));
    for (const n of core) {
      n.x = width * (compact ? .45 : .5) + (n.x - left - dx / 2) * Math.min(sx, sy * 2.2);
      n.y = height * .5 + (n.y - top - dy / 2) * Math.min(sy, sx * 1.6);
    }
  }
  // Spread unlinked, selected notes along the perimeter without adding edges.
  detached.forEach((n, i) => {
    const a = 2 * Math.PI * (i + .5) / detached.length - Math.PI;
    n.x = width * (.5 + .41 * Math.cos(a));
    n.y = Math.max(edge, Math.min(height - edge, height * (.5 + .39 * Math.sin(a))));
  });
}

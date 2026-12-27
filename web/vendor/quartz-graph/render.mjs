/* Quartz Community Graph v1.0.3, MIT. Source: https://github.com/quartz-community/graph/blob/v1.0.3/src/components/scripts/graph.inline.ts
   Quartz D3 force, drag and zoom behaviours, adapted for local notes.
   Canvas 2D shares geometry with the homepage hand-off and paints on demand. */
// Keep the same fine outline on the graph and on the homepage transition canvas.
export function drawFeaturedRing(ctx, x, y, radius, tint, unit = 1) {
  ctx.strokeStyle = tint;
  ctx.lineWidth = unit;
  ctx.beginPath();
  ctx.arc(x, y, radius + 2.5 * unit, 0, Math.PI * 2);
  ctx.stroke();
}

export function renderGraph(graph, { slug, navigate, signal, layout, preview }) {
  const { d3 } = window;
  const { overview } = layout;
  const width = graph.offsetWidth, height = graph.offsetHeight;
  const canvas = document.createElement("canvas");
  const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(width*ratio);
  canvas.height = Math.round(height*ratio);
  canvas.style.width = width+"px";
  canvas.style.height = height+"px";
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  // Let the browser typeset titles independently of the canvas backing resolution.
  const captions = document.createElement("div");
  captions.className = "graph-captions";
  captions.setAttribute("aria-hidden", "true");
  graph.replaceChildren(canvas, captions);
  const nodes = layout.nodes.map(point => ({
    point, id:point.id,
    x:point.x-width/2,
    y:point.y-height/2
  }));
  const byId = new Map(nodes.map(n=>[n.id,n]));
  const links = layout.links.map(([a,b])=>({source:byId.get(a.id),target:byId.get(b.id)}));
  const simulation = d3.forceSimulation(nodes);
  if (overview) {
    simulation.force("charge",d3.forceManyBody().strength(-2).distanceMax(48))
      .force("x",d3.forceX(n=>n.point.x-width/2).strength(.12))
      .force("y",d3.forceY(n=>n.point.y-height/2).strength(.12))
      .force("link",d3.forceLink(links).distance(({source:a, target:b}) =>
        Math.hypot(a.x-b.x, a.y-b.y)).strength(.12))
      .force("collide",d3.forceCollide(n=>n.point.radius+2.2).iterations(2));
  } else {
    simulation.force("charge",d3.forceManyBody().strength(-50))
      .force("center",d3.forceCenter().strength(.3))
      .force("link",d3.forceLink(links).distance(layout.distance))
      .force("collide",d3.forceCollide(n=>n.point.radius+3).iterations(3));
  }

  let hoveredNodeId = null, directoryId = null, category = "";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let lastPaint = 0;
  let dragStartTime = 0, dragged = false, dragging = false;
  let currentTransform = d3.zoomIdentity;
  let paintFrame = 0;
  function schedulePaint() {
    if (!paintFrame && !signal.aborted) paintFrame = requestAnimationFrame(paint);
  }

  // Use the actual Quartz positions during a transition, including user zoom.
  function capture() {
    for (const n of nodes) {
      const p = n.point;
      p.screenX = currentTransform.applyX(n.x + width/2);
      p.screenY = currentTransform.applyY(n.y + height/2);
      p.screenRadius = p.radius * currentTransform.k;
      p.visible = p.screenX >= 0 && p.screenX <= width && p.screenY >= 0 && p.screenY <= height;
    }
  }

  const hasSelection = layout.nodes.some(n => n.featured);
  const labelOrder = [...layout.nodes]
    .sort((a,b)=>b.featured-a.featured || b.radius-a.radius)
    .map((point, i) => ({
      point, label: document.createElement("span"),
      persistent: overview && (hasSelection ? point.featured : i < 3)
    }));
  // Batch measurements on first use and language changes, never on each drag tick.
  function measureLabels() {
    if (!captions.childElementCount) captions.append(...labelOrder.map(item => item.label));
    for (const item of labelOrder) {
      if (item.label.textContent === item.point.title) continue;
      item.label.textContent = item.point.title;
      item.label.hidden = false;
      item.label.classList.toggle("featured", item.point.featured);
      item.width = 0;
    }
    for (const item of labelOrder) {
      if (item.width) continue;
      item.width = item.label.offsetWidth;
      item.height = item.label.offsetHeight;
    }
  }

  function labels(focusId) {
    const k = currentTransform.k;
    captions.hidden = !focusId && k <= (overview ? .55 : 1.55);
    if (captions.hidden) return;
    captions.style.opacity = focusId || overview ? 1 : Math.min(1, k - 1.55);
    measureLabels();
    const occupied = [{left:width-64,right:width,top:0,bottom:34}];
    for (const p of layout.nodes) {
      if (category && p.group.name !== category) continue;
      const r=p.screenRadius+3, x=p.screenX, y=p.screenY;
      occupied.push({left:x-r,right:x+r,top:y-r,bottom:y+r});
    }
    // On a filtered map label the chosen group, even if it has no selections.
    // Otherwise start with selected titles and reveal more as the reader zooms.
    for (const item of labelOrder) {
      const {point:p, label, width:w, height:h, persistent} = item;
      const focus = p.id === focusId;
      const show = category ? category === p.group.name : persistent || (!focusId && k >= 1.4);
      if (!p.visible || !(focus || show)) {
        label.hidden = true;
        continue;
      }
      const center = Math.max(2, Math.min(width-w-2, Math.round(p.screenX-w/2)));
      const dy=p.screenRadius+(p.featured ? 8 : 5);
      const above = p.screenY-dy-h, below = p.screenY+dy;
      const positions = p.screenY < height/2 ? [above,below] : [below,above];
      if (persistent) positions.push(above-6,below+6);
      item.bounds = null;
      for (const y of positions) {
        const top = Math.round(y), bottom = top+h;
        if (top<0 || bottom>height) continue;
        const shift = Math.round(w / 4);
        const left = [center, center-shift, center+shift].find(x =>
          x >= 2 && x+w <= width-2 &&
          !occupied.some(b => x<b.right && x+w>b.left && top<b.bottom && bottom>b.top)
        );
        if (left === undefined) continue;
        item.bounds = {left,right:left+w,top,bottom};
        occupied.push(item.bounds);
        break;
      }
      if (focus && !item.bounds) {
        const top = Math.max(0, Math.min(height-h, Math.round(positions[0])));
        item.bounds = {left:center,right:center+w,top,bottom:top+h};
      }
      label.hidden = !item.bounds;
      if (item.bounds) {
        label.style.left = item.bounds.left+"px";
        label.style.top = item.bounds.top+"px";
        label.style.opacity = p.alpha;
        label.style.zIndex = focus ? 1 : 0;
      }
    }
  }

  function paint() {
    paintFrame = 0;
    if (signal.aborted) return;
    capture();
    ctx.setTransform(canvas.width/width, 0, 0, canvas.height/height, 0, 0);
    ctx.clearRect(0,0,width,height);
    const focusId = hoveredNodeId ?? directoryId;
    const adjacent = new Set([focusId]);
    const now = performance.now();
    const step = reduced.matches ? 1 : Math.min(32, now - lastPaint) / 220;
    lastPaint = now;
    ctx.lineWidth = currentTransform.k;
    for (const [a,b] of layout.links) {
      const active = a.id === focusId || b.id === focusId;
      if (active) { adjacent.add(a.id); adjacent.add(b.id); }
      const dim = category && a.group.name !== category && b.group.name !== category;
      ctx.globalAlpha = focusId ? (active ? 1 : .2) : dim ? .12 : 1;
      ctx.strokeStyle = active ? a.tint : layout.line;
      ctx.beginPath();
      ctx.moveTo(a.screenX,a.screenY);
      ctx.lineTo(b.screenX,b.screenY);
      ctx.stroke();
    }
    const dim = hoveredNodeId ? .2 : .53;
    for (const p of layout.nodes) {
      const filtered = category && category !== p.group.name;
      const target = focusId ? (adjacent.has(p.id) ? 1 : dim) : filtered ? .13 : 1;
      const previous = p.alpha ?? 1;
      const delta = target - previous;
      p.alpha = Math.abs(delta) <= step ? target : previous + Math.sign(delta) * step;
      if (p.alpha !== target) schedulePaint();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.tint;
      ctx.beginPath();
      ctx.arc(p.screenX,p.screenY,p.screenRadius,0,Math.PI*2);
      ctx.fill();
      if (p.featured) drawFeaturedRing(ctx, p.screenX, p.screenY, p.screenRadius, p.tint);
    }
    labels(focusId);
    ctx.globalAlpha = 1;
  }

  // Share the hit test for hover, drag and tap even on a zoomed graph.
  function pick(x,y) {
    // A caption can cover a dimmed point when a group is highlighted.
    if (!captions.hidden) {
      for (const {point, label, bounds:b} of labelOrder) {
        if (!label.hidden && b && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom)
          return byId.get(point.id);
      }
    }
    const px=currentTransform.invertX(x)-width/2;
    const py=currentTransform.invertY(y)-height/2;
    let nearest=null, distance=Infinity;
    for (const n of nodes) {
      const d = Math.hypot(px-n.x,py-n.y);
      if (d<distance && d<=n.point.radius+5/currentTransform.k) {
        nearest=n;
        distance=d;
      }
    }
    return nearest;
  }
  function hover(node,e) {
    const id = node?.id ?? null;
    if (dragging || id === hoveredNodeId) return;
    if (hoveredNodeId) preview?.leaveNode(hoveredNodeId,e.clientX,e.clientY);
    hoveredNodeId = id;
    canvas.classList.toggle("over-node",!!node);
    if (node && id !== slug) preview?.overNode(id,canvas,e.clientX,e.clientY);
    schedulePaint();
  }
  canvas.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || e.buttons) return;
    hover(pick(...d3.pointer(e,canvas)),e);
  }, {signal});
  canvas.addEventListener("pointerleave", e => hover(null,e), {signal});

  const dragSubject = event => pick(event.x,event.y);

  const dragStarted = function (event) {
    preview?.dismiss();
    if (!event.active) simulation.alphaTarget(1).restart();
    event.subject.fx = event.subject.x;
    event.subject.fy = event.subject.y;
    const mouseSimX = (event.x - currentTransform.x) / currentTransform.k - width / 2;
    const mouseSimY = (event.y - currentTransform.y) / currentTransform.k - height / 2;
    event.subject.__dragOffset = {
      x: mouseSimX - event.subject.x,
      y: mouseSimY - event.subject.y,
    };
    dragStartTime = Date.now();
    dragged = false;
    dragging = true;
    hoveredNodeId = event.subject.id;
    schedulePaint();
  };

  const dragDragged = function (event) {
    dragged = true;
    const mouseSimX = (event.x - currentTransform.x) / currentTransform.k - width / 2;
    const mouseSimY = (event.y - currentTransform.y) / currentTransform.k - height / 2;
    event.subject.fx = mouseSimX - event.subject.__dragOffset.x;
    event.subject.fy = mouseSimY - event.subject.__dragOffset.y;
  };

  const dragEnded = function (event) {
    if (!event.active) simulation.alphaTarget(0);
    event.subject.fx = null;
    event.subject.fy = null;
    dragging = false;
    canvas.classList.remove("over-node");
    hoveredNodeId = null;
    schedulePaint();

    if (!dragged && Date.now() - dragStartTime < 500) {
      const target = event.subject.id;
      navigate(target);
    }
  };

  const drag = d3
    .drag()
    .container(canvas)
    .subject(dragSubject)
    .on("start", dragStarted)
    .on("drag", dragDragged)
    .on("end", dragEnded);

  d3.select(canvas).call(drag);

  const zoomed = function (event) {
    preview?.dismiss();
    if (hoveredNodeId) {
      canvas.classList.remove("over-node");
      hoveredNodeId = null;
      schedulePaint();
    }
    currentTransform = event.transform;

    schedulePaint();
  };

  const zoom = d3
    .zoom()
    .extent([
      [0, 0],
      [width, height],
    ])
    .scaleExtent([0.25, 4])
    .on("zoom", zoomed);

  d3.select(canvas).call(zoom);

  canvas.addEventListener("contextrestored", schedulePaint, {signal});
  simulation.on("tick",schedulePaint);
  if (reduced.matches) simulation.stop().tick(120);
  paint();
  return {
    width, height, capture,
    redraw: schedulePaint,
    focusNote(id) {
      const next = byId.has(id) ? id : null;
      if (directoryId === next) return;
      directoryId = next;
      schedulePaint();
    },
    highlight(name) {
      if (category === name) return;
      category = name;
      schedulePaint();
    },
    get transform() { return currentTransform; },
    reset(transform = d3.zoomIdentity) {
      d3.select(canvas).call(zoom.transform, transform);
    },
    destroy() {
      cancelAnimationFrame(paintFrame);
      simulation.stop();
      d3.select(canvas).on(".drag",null).on(".zoom",null);
    }
  };
}

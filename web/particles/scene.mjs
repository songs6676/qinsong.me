import { prepareFlight, inFlight } from "../notes/note-lens.mjs";
import { RING_WIDTH, resolveCursorContact } from "./cursor-obstacle.mjs";
import { createPageObstacles } from "./content-mask.mjs";
import { DOT_SIZE, steerAroundPointer } from "./particle-cursor.mjs";
import { bindFieldInput } from "./field-input.mjs";
import { measureOpening, coverBoxes, measureObstacles, resizeCanvas, clearField } from "./field-layout.mjs";
import { FrameClock, createFrameMonitor, lerp } from "./frame-clock.mjs";
import { AboutSwarm } from "./about-swarm.mjs";
import {
  MODEL_SIZE,
  PRESETS,
  TURN,
  phaseColor,
  randomFrequencyOffset,
  updateSwarm,
} from "./swarmalators.mjs";
import { ScrollSwarm } from "./scroll-swarm.mjs";
import { readingField, readingAlpha, restoreReading } from "./mobile-reading.mjs";
import { startTransfer, remainderOpacity } from "./swarm-transition.mjs";

// Setup is at the end of startScene. Each frame handles scrolling, physics and drawing.
function startScene() {
  const canvas = document.getElementById("ecology-field");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const root = document.documentElement;
  const pageObstacles = createPageObstacles(canvas);
  const settings = { ...PRESETS[0], freeze: false, noise: 0 };
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const compact = matchMedia("(max-width: 689px), (pointer: coarse)");
  const query = new URLSearchParams(location.search);
  const monitor = query.get("perf") === "1" ? createFrameMonitor(canvas) : null;
  const clock = new FrameClock(60, false);
  let playing = !reducedMotion.matches;
  let frame = 0;
  let paper = root.dataset.theme === "paper";

  const worldArea = 600 * 390;
  let W = 600;
  let H = 390;
  let dotRadius;
  let modelScale;
  let spawnTop, spawnHeight;
  let leadIn = 0;
  let currentView,
    transfer = null,
    travelOffset = 0;
  let passingBehind = false;
  let unitsPerPixel;

  const particles = [];
  let active = particles,
    reading = null,
    targetReading = null,
    readingEnd = Infinity,
    scrollUntil = 0,
    fastUntil = 0;
  let lastScroll = scrollY, lastScrollTime = performance.now();
  const scrollSwarm = new ScrollSwarm();
  const intro = document.querySelector(".about-copy");
  const library = document.getElementById("favourites");
  const topics = document.getElementById("about-topics");
  const aboutSwarm = topics ? new AboutSwarm(query.get("swarm")) : null;
  let scene = null;

  const input = bindFieldInput(
    () => ({
      active,
      currentView,
      playing,
      unitsPerPixel,
      dotRadius,
      width: W,
      height: H,
      offset: fieldOffset(),
    }),
    pageObstacles
  );
  const { mouse, clearPointer } = input;

  // Particles that cross an edge reappear on the opposite side.
  function wrap(x, w) {
    return ((x % w) + w) % w;
  }

  function fieldOffset() {
    return Math.max(0, leadIn - scrollY) + travelOffset;
  }

  function positionField() {
    const offset = fieldOffset();
    canvas.style.translate = offset ? `0 ${offset}px` : "";
  }

  // Size the simulation to the viewport and keep positions in document coordinates.
  function resize() {
    const lite = compact.matches || query.get("quality") === "low";
    root.dataset.ecologyQuality = lite ? "lite" : "full";
    const view = document.body.dataset.view;
    const onAbout = view === "about";
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pageObstacles.invalidate();
    unitsPerPixel = Math.sqrt(worldArea / (rect.width * Math.min(rect.height, innerHeight)));
    const nextWidth = rect.width * unitsPerPixel;
    const nextHeight = rect.height * unitsPerPixel;
    scene = onAbout && topics?.offsetWidth ? aboutSwarm : null;
    const { introRect, shelfTop, header, top, gap } = measureOpening(
      rect,
      onAbout,
      intro,
      library,
      scene ? topics : null
    );
    // For long introductions, let the swarm scroll into view before it starts to spread.
    leadIn = onAbout && playing ? Math.max(0, top + gap - rect.height) : 0;
    scrollSwarm.setRange(
      gap,
      onAbout && playing ? document.documentElement.scrollHeight - innerHeight - leadIn : 0
    );
    const nextTop = (top - leadIn) * unitsPerPixel;
    const nextBand = gap * unitsPerPixel;
    const nextScale = Math.min(nextWidth, nextBand) / MODEL_SIZE;
    const scaleX = nextWidth / W;
    const scaleY = nextHeight / H;
    const viewportChanged = nextWidth !== W || nextHeight !== H;
    const bandChanged = nextTop !== spawnTop || nextBand !== spawnHeight;
    // A view change and a ResizeObserver notification can describe the same
    // switch. Start once, from the live positions, including on fast reversals.
    if (
      onAbout &&
      particles.length &&
      playing &&
      !reducedMotion.matches &&
      (view !== currentView || (!viewportChanged && bandChanged))
    ) {
      travelOffset = rect.top - Math.max(0, leadIn - scrollY);
      transfer = startTransfer(
        particles,
        modelScale,
        nextScale,
        nextWidth / 2,
        nextTop + nextBand / 2,
        travelOffset
      );
    } else if (!onAbout && !viewportChanged) {
      // The flight starts at the exact home positions. Do not move the swarm
      // behind the graph or change its scale while the reader is away.
      currentView = view;
      transfer = null;
      if (particles.length) return;
    } else if (spawnHeight && (viewportChanged || bandChanged || view !== currentView)) {
      transfer = null;
      travelOffset = 0;
      const ratio = nextScale / modelScale;
      for (const p of particles) {
        p.x = wrap(nextWidth / 2 + (p.x - W / 2) * ratio, nextWidth);
        p.y = wrap(nextTop + nextBand / 2 + (p.y - spawnTop - spawnHeight / 2) * ratio, nextHeight);
        p.driftX *= ratio;
        p.driftY *= ratio;
        p.oldX = p.x;
        p.oldY = p.y;
      }
      mouse.x *= scaleX;
      mouse.y *= scaleY;
    }
    currentView = view;
    positionField();
    W = nextWidth;
    H = nextHeight;
    spawnTop = nextTop;
    spawnHeight = nextBand;
    if (!transfer) modelScale = nextScale;
    dotRadius = (lite ? 2.2 : 3.2) * unitsPerPixel;
    if (scrollSwarm.range) {
      const cards = coverBoxes(library);
      const scroll = scrollY - leadIn;
      scrollSwarm.layout(introRect, cards, scroll, unitsPerPixel, dotRadius, header);
      if (scene) {
        const { areas, labels } = measureObstacles(topics, library, cards, scene.wholeColumn);
        scene.layout(areas, scroll, unitsPerPixel, labels);
      }
    }
    for (const p of particles) p.radius = dotRadius;
    resizeCanvas(canvas, rect, lite);
    matchPopulation();
    if (onAbout) {
      // The two-column shelf has no space for a swarm down either side.
      const phone = compact.matches && Math.min(rect.width, rect.height) <= 690;
      readingEnd = phone ? Math.max(0, shelfTop - innerHeight) : Infinity;
      updateReading(true);
    }
  }

  function updateReading(layout = false) {
    const start = Math.min(leadIn + 0.35 * scrollSwarm.range, readingEnd * 0.35);
    targetReading =
      playing && Number.isFinite(readingEnd)
        ? readingField(scrollY, start, readingEnd, innerHeight, particles.length)
        : null;
    // The first point wakes the loop when the previous frame had none.
    if (layout || !reading || !targetReading || targetReading.cutoff <= reading.cutoff) {
      setReading(targetReading);
    } else if (!active.length) {
      setReading(restoreReading(reading, targetReading, 1));
    }
  }

  function setReading(field) {
    reading = field;
    const count = field?.count ?? particles.length;
    if (monitor) canvas.dataset.active = String(count);
    if (count === active.length) return;
    const asleep = !active.length;
    if (count === particles.length) active = particles;
    else active = particles.slice(0, count);
    if (asleep === !count) return;
    clock.reset();
    if (count) {
      wake();
    } else {
      clearPointer();
      if (!inFlight()) {
        cancelAnimationFrame(frame);
        frame = 0;
        clearField(ctx, W, H);
      }
    }
  }

  function matchPopulation() {
    const count = root.dataset.ecologyQuality === "lite" ? 300 : 600;
    if (particles.length >= count) {
      particles.length = count;
      return;
    }
    pageObstacles.invalidate();
    while (particles.length < count) {
      const x = Math.random() * W;
      const y = spawnTop + Math.random() * spawnHeight;
      const phase = Math.random() * TURN;
      particles.push({
        x,
        y,
        oldX: x,
        oldY: y,
        vx: 0,
        vy: 0,
        driftX: 0,
        driftY: 0,
        kickX: 0,
        kickY: 0,
        fx: 0,
        fy: 0,
        phase,
        oldPhase: phase,
        phaseStep: 0,
        frequencyOffset: randomFrequencyOffset(),
        cos: 0,
        sin: 0,
        direction: phase,
        pace: Math.sqrt(x / W),
        radius: dotRadius,
        turn: particles.length % 2 ? -1 : 1,
      });
    }
  }

  // Advance by one fixed time step. Scrolling, text and the pointer all affect particle velocity.
  function step() {
    const now = performance.now();
    const holding = input.isHolding(now);
    const scroll = Math.max(0, scrollY - leadIn);
    scrollSwarm.advance(scroll);
    const { release, impulse, returnPull } = scrollSwarm;
    const motion = transfer?.();
    if (motion) {
      modelScale = motion.scale;
      if (travelOffset !== motion.offset) {
        travelOffset = motion.offset;
        positionField();
      }
      if (motion.done) transfer = null;
    }
    const model =
      scene?.advance(topics.dataset.response, release, scroll, unitsPerPixel) ?? settings;
    updateSwarm(active, modelScale, model, release, model.speed);
    const wind = scene?.wind ?? 1;
    // Keep the first scroll expressive without sustaining a fast breeze.
    const gustScale = scene?.gust ?? wind;
    const scrolling = release || impulse || returnPull;
    const returning = returnPull > 0 && release < 0.15 && scroll < 2;
    passingBehind = false;
    // The model has no absolute centre. Correct its translation after a
    // scroll, then leave the original phase and motion equations in control.
    let correctionX = 0,
      correctionY = 0;
    if (returning) {
      for (const p of active) {
        correctionX += W / 2 - p.x;
        correctionY += spawnTop + spawnHeight / 2 - p.y;
      }
      const gain = (0.1 * Math.min(1, returnPull * 100)) / active.length;
      correctionX *= gain;
      correctionY *= gain;
    }

    const units = unitsPerPixel;
    const radius = (DOT_SIZE / 2) * units;
    // While the text is moving, steer with the cached line rectangles.
    // Rebuild the pixel-accurate glyph mask once the scroll settles.
    const content =
      reading && scene?.adaptive && now < scrollUntil ? null : pageObstacles.read(W, H);
    input.advance(now, particles, paper);
    const disk = mouse.active ? { x: mouse.x, y: mouse.y, radius: radius + RING_WIDTH / 2 } : null;
    const maxSpeed = modelScale * 0.115 + impulse * Math.max(W, H) * 0.015;

    for (const p of active) {
      if (scene) scene.steer(p, W, H, units, scrollSwarm.clipTop, impulse);
      p.visibility = scene ? p.clearance * scene.opacity : 1;
      if (mouse.active) steerAroundPointer(p, mouse, units, holding);
      let vx = p.fx + correctionX + p.kickX;
      let vy = p.fy + correctionY + p.kickY;
      p.kickX *= 0.9;
      p.kickY *= 0.9;
      if (release || impulse) {
        // Scrolling imparts a short gust. Different headings and speeds keep
        // the dots drifting between the covers after the gust has subsided.
        p.direction += 0.006 * p.turn;
        const breeze = wind * release * (0.09 + 0.17 * p.pace);
        const gust = gustScale * impulse * 0.027 * p.pace;
        vx += Math.cos(p.direction) * (breeze + W * gust);
        vy += Math.sin(p.direction) * (breeze + 1.35 * H * gust);
      }
      if (returnPull) {
        const pull = returnPull * 0.08;
        vx += (W / 2 - p.x) * pull;
        vy += (spawnTop + spawnHeight / 2 - p.y) * pull;
      }

      const speed = Math.hypot(vx, vy);
      const limit = speed > maxSpeed ? maxSpeed / speed : 1;
      p.vx = vx * limit;
      p.vy = vy * limit;
      if (returning && !holding) scrollSwarm.steer(p, maxSpeed);
      p.oldX = p.x;
      p.oldY = p.y;
      const targetX = p.x + p.vx + (motion?.dx ?? 0);
      const targetY = p.y + p.vy + (motion?.dy ?? 0);
      p.x = wrap(targetX, W);
      p.y = wrap(targetY, H);
      const wrapped = targetX < 0 || targetX >= W || targetY < 0 || targetY >= H;
      if (wrapped) {
        p.oldX = p.x;
        p.oldY = p.y;
      }

      if (disk) resolveCursorContact(p, mouse.x, mouse.y, radius);
      if (scrolling) scrollSwarm.avoid(p, H);
      // Dots returning from the header must be able to slip behind its
      // lettering. Otherwise a few trapped in a glyph drag the entire group up.
      if (returning && p.oldY < scrollSwarm.clipTop) {
        passingBehind = true;
      } else if (
        !transfer &&
        !(scene && p.clearance < 1) &&
        content?.move(p, p.oldX, p.oldY, dotRadius, disk)
      ) {
        p.driftX = p.vx;
        p.driftY = p.vy;
      }
      if (p.x < 0 || p.x >= W || p.y < 0 || p.y >= H) {
        p.x = wrap(p.x, W);
        p.y = wrap(p.y, H);
        p.oldX = p.x;
        p.oldY = p.y;
      }
    }
  }

  // Interpolate between physics steps to keep motion smooth across display refresh rates.
  function draw(mix = 1) {
    clearField(ctx, W, H);
    const flight = prepareFlight(
      ctx,
      canvas,
      particles,
      mix,
      unitsPerPixel,
      !playing || reducedMotion.matches
    );
    const morph = flight?.amount ?? 0;
    if (!flight && currentView !== "about") return;
    const remainder = remainderOpacity(morph);
    const count = flight ? particles.length : active.length;
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const node = flight?.nodes[i];
      // Transition from the actual reading opacity without flashing the
      // obscured dots when the graph takes over the canvas.
      const visibility = playing && (scene || flight) ? (p.visibility ?? 1) : 1;
      const clearance = lerp(
        reading ? visibility * readingAlpha(reading, i) : visibility,
        1,
        morph
      );
      const alpha = (node?.alpha ?? remainder) * clearance;
      if (!alpha) continue;
      let x = node?.px ?? lerp(p.oldX, p.x, mix);
      let y = node?.py ?? lerp(p.oldY, p.y, mix);
      if (!node && flight?.focus) {
        x = lerp(x, flight.focus.targetX, morph);
        y = lerp(y, flight.focus.targetY, morph);
      }
      const radius = node ? lerp(dotRadius, node.r, morph) : dotRadius;
      if (x < -radius || x > W + radius || y < -radius || y > H + radius) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = node && morph === 1 ? node.tint : phaseColor(lerp(p.oldPhase, p.phase, mix));
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TURN);
      ctx.fill();
      if (node && morph < 1) {
        ctx.globalAlpha = alpha * morph;
        ctx.fillStyle = node.tint;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (!flight && (transfer || passingBehind)) pageObstacles.occlude(ctx, W, H);
    input.paint();
  }

  window.addEventListener(
    "scroll",
    () => {
      if (leadIn) positionField();
      if (currentView === "about" && reading) {
        const now = performance.now();
        const dy = Math.abs(scrollY - lastScroll);
        if (dy > Math.max(1, now - lastScrollTime) * 1.5) fastUntil = now + 72;
        lastScroll = scrollY;
        lastScrollTime = now;
        scrollUntil = now + 120;
        updateReading();
      }
      input.refreshHover();
    },
    { passive: true }
  );

  // Pause the frame loop in hidden tabs and when mobile readers reach Favorites.
  function animate(time) {
    frame = 0;
    if (reading !== targetReading && currentView === "about") {
      const elapsed = clock.last === null ? 0 : Math.max(0, time - clock.last);
      setReading(restoreReading(reading, targetReading, elapsed));
    }
    const tick =
      currentView === "about" && active.length
        ? clock.advance(time, step, reading ? 1 : 3, reading && time < fastUntil)
        : { mix: 1, steps: 0, elapsed: 0 };
    draw(tick.mix);
    monitor?.sample(time, tick);
    wake();
  }

  function wake() {
    if (
      frame ||
      !playing ||
      document.hidden ||
      ((currentView !== "about" || !active.length) && !inFlight())
    )
      return;
    frame = requestAnimationFrame(animate);
  }

  function syncPlayback() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (canvas.classList.contains("paused") === playing) {
      canvas.classList.toggle("paused", !playing);
      resize();
    }
    clock.reset();
    monitor?.reset();
    for (const p of particles) {
      p.oldX = p.x;
      p.oldY = p.y;
      p.oldPhase = p.phase;
    }
    clearPointer();
    draw();
    wake();
  }

  reducedMotion.addEventListener("change", (e) => {
    playing = !e.matches;
    syncPlayback();
  });
  function resizeAndDraw() {
    resize();
    draw();
    wake();
  }
  // Browser chrome and the observed elements can resize in the same frame.
  // Measure the resulting layout once, without delaying route changes.
  let pendingResize = 0;
  function scheduleResize() {
    if (pendingResize) return;
    pendingResize = requestAnimationFrame(() => {
      pendingResize = 0;
      resizeAndDraw();
    });
  }
  window.addEventListener("resize", scheduleResize);
  canvas.addEventListener("contextrestored", resizeAndDraw);
  canvas.addEventListener("graph-flight", wake);
  window.addEventListener("site-view-change", () => {
    clock.reset();
    resizeAndDraw();
  });
  document.getElementById("about-view").addEventListener("animationend", (e) => {
    if (e.animationName === "arrive") resizeAndDraw();
  });
  const layout = new ResizeObserver(scheduleResize);
  layout.observe(canvas);
  layout.observe(intro);
  layout.observe(library);
  if (topics) layout.observe(topics);
  compact.addEventListener("change", scheduleResize);
  root.addEventListener("site-theme-change", () => {
    paper = root.dataset.theme === "paper";
    pageObstacles.invalidate();
    draw();
  });
  document.addEventListener("visibilitychange", syncPlayback);
  canvas.classList.toggle("paused", !playing);
  resize();
  syncPlayback();
}

startScene();

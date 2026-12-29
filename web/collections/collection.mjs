import covers from "../covers/catalog.mjs";
import { bilingual, localize, t } from "../language.mjs";
import { bindNoteTitle } from "../notes/article.mjs";
import { changeCover, moveCover, resizeScene } from "./cover-motion.mjs";
import { enableCoverSwipe } from "./cover-swipe.mjs";

import {
  picks,
  groups,
  works,
  byId,
  featured,
  bladeRunner,
  brain,
  mindWorks,
  topicGroups,
  referenced,
  tints,
} from "./works.mjs";

function element(tag, cls, labels) {
  const el = document.createElement(tag);
  el.className = cls;
  return labels ? bilingual(el, ...labels) : el;
}

function harrisEpisode() {
  const block = element("div", "topic-podcast");
  const link = (url, labels) => {
    const a = element("a", "", labels);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  };
  const episode = link("https://lexfridman.com/sam-harris/");
  episode.textContent = "Lex Fridman × Sam Harris";
  episode.append(element("small", "", ["播客 #185 ↗", "Podcast #185 ↗"]));
  const chapters = element("div", "podcast-chapters");
  const video = "https://www.youtube.com/watch?v=4dC_nRYIDZU&t=";
  chapters.append(
    link(video + "858s", ["意识 14:18 ↗", "Consciousness 14:18 ↗"]),
    link(video + "3489s", ["自由意志 58:09 ↗", "Free will 58:09 ↗"])
  );
  block.append(episode, chapters);
  return block;
}

// Start the four home thumbnails shortly before the shelf enters the screen.
// The full gallery can use native lazy loading as its rows become visible.
const deferred = new WeakMap();
const approaching = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    approaching.unobserve(target);
    deferred.get(target)();
    deferred.delete(target);
  }
}, { rootMargin: "800px 0px" });

function artwork(work, mode = "tile") {
  const frame = element("span", "work-art");
  frame.dataset.work = work.id;
  const { zh, en } = covers[work.id];
  const shared = zh === en || (zh.full && zh.full === en.full);
  const editions = new Map();
  let selected;
  function show() {
    const edition = t(zh, en);
    selected = edition;
    if (editions.has(edition)) {
      const existing = editions.get(edition);
      if (existing.naturalWidth) reveal(existing);
      return;
    }
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.loading = mode === "tile" ? "lazy" : "eager";
    img.style.opacity = editions.size ? "0" : "1";
    img.onload = () => {
      if (selected === edition) reveal(img);
    };
    editions.set(edition, img);
    frame.append(img);
    // Development uses the original paths. Publication adds responsive variants.
    if (mode !== "full" && edition.srcset) {
      img.sizes = mode === "mini" ? "64px" : "(max-width: 690px) 43vw, 180px";
      img.srcset = edition.srcset;
      img.src = edition.thumb;
    } else img.src = edition.full ?? edition;
    if (mode === "home") img.decode().catch(() => {});
  }
  function reveal(active) {
    for (const img of editions.values()) img.style.opacity = img === active ? "1" : "0";
  }
  const load = () => shared ? show() : localize(frame, show);
  if (mode === "home") {
    deferred.set(frame, load);
    approaching.observe(frame);
  } else load();
  return frame;
}

function stackedArt(pair, mode) {
  const stack = element("span", "work-pair");
  const [front, back] = pair.versions;
  stack.append(artwork(back, mode), artwork(front, mode));
  return stack;
}

export function createCollection(notes) {
  const home = document.getElementById("favourites-list");
  const wall = document.getElementById("collection-list");
  const viewer = document.getElementById("work-viewer");
  const scene = viewer.querySelector(".work-scene");
  const position = viewer.querySelector(".work-position");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let current, sequence, hovered;
  let shelf, flight, pending, turning;
  let lastGallery, returning;
  const nearby = new Map();

  function adjacent(delta, from = current) {
    const index = sequence.indexOf(from);
    return sequence[(index + delta + sequence.length) % sequence.length];
  }

  function prepared(work) {
    if (!nearby.has(work)) nearby.set(work, artwork(work, "full"));
    return nearby.get(work);
  }

  const cancelSwipe = enableCoverSwipe(scene, {
    reduced,
    available: () => viewer.open && sequence.length > 1 && !flight && !pending &&
      turning?.playState !== "running" && !viewer.hasAttribute("data-closing"),
    neighbor: delta => prepared(adjacent(delta)),
    commit(delta, frame) {
      const height = scene.offsetHeight;
      display(adjacent(delta), frame);
      if (reduced.matches) return;
      const timing = { duration: 165, easing: "ease-out" };
      scene.querySelector(".work-info").animate({ opacity: [0, 1] }, timing);
      resizeScene(scene, height, timing);
    },
    step,
  });

  function thumbnail(work) {
    const frame = shelf?.querySelector('[data-work="' + work.id + '"]');
    return frame && [...frame.children].find(img => img.style.opacity === "1");
  }

  function cancelFlight() {
    if (!flight) return;
    flight.panel.cancel();
    flight.source?.cancel();
    flight = null;
  }

  function travel(closing) {
    cancelFlight();
    viewer.toggleAttribute("data-closing", closing);
    if (!reduced.matches && !document.hidden) {
      flight = moveCover(viewer, thumbnail(current), closing);
      // A long browse can end several rows beyond the visible shelf.
      if (!flight && closing) {
        flight = { panel: viewer.animate({ opacity: [1, 0] }, { duration: 190, fill: "both" }) };
      }
    }
    if (!flight) {
      if (closing) dismiss();
      return;
    }
    flight.panel.onfinish = closing ? dismiss : cancelFlight;
  }

  function details(work) {
    const copy = element("div", "work-info");
    const title = element("h2", "work-title", work.title);
    title.id = "work-name";
    const pair = sequence === works ? bladeRunner : sequence === mindWorks ? brain : null;
    if (pair?.versions.includes(work)) {
      const formats = element("div", "work-formats");
      for (const [index, version] of pair.versions.entries()) {
        const button = element("button", "work-type", pair.labels[index]);
        button.type = "button";
        button.setAttribute("aria-pressed", String(version === work));
        button.onclick = () => select(version, index ? 1 : -1);
        formats.append(button);
      }
      copy.append(formats);
    } else {
      copy.append(element("small", "work-type", groups[work.group]));
    }
    copy.append(title, element("span", "work-credit", work.credit));
    for (const [id, ids] of Object.entries(referenced)) {
      if (!ids.includes(work.id) || !Object.hasOwn(notes, id)) continue;
      const link = element("a", "work-note");
      link.href = "#world/" + encodeURIComponent(id);
      bindNoteTitle(link, notes[id], " ↗");
      link.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (location.hash.split("/")[1] === link.hash.split("/")[1]) return closeViewer();
        // Replace the dialog's entry so Back from the note lands on this cover.
        lastGallery.resume = thumbnail(current)?.closest("button");
        dismiss();
        location.replace(link.href);
      });
      copy.append(link);
    }
    return copy;
  }

  function clearHover() {
    hovered?.classList.remove("browsing");
    hovered = null;
  }

  function reveal(button) {
    if (!button?.getClientRects().length) return;
    const box = button.getBoundingClientRect();
    const header = document.querySelector(".top").getBoundingClientRect();
    if (box.top < header.bottom || box.bottom > innerHeight) {
      button.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }

  function focusCover(button) {
    if (!button?.getClientRects().length) return;
    button.focus({ preventScroll: true });
    button.classList.add("work-return");
    setTimeout(() => button.classList.remove("work-return"), 1500);
  }

  function dismiss() {
    clearHover();
    cancelSwipe();
    cancelFlight();
    nearby.clear();
    pending = shelf = turning = null;
    viewer.removeAttribute("data-closing");
    if (viewer.open) viewer.close();
    focusCover(returning);
    returning = null;
  }
  window.addEventListener("site-view-change", () => {
    dismiss();
    if (lastGallery?.resume && lastGallery.hash === location.hash) {
      reveal(lastGallery.resume);
      focusCover(lastGallery.resume);
      lastGallery.resume = null;
    }
  });
  window.addEventListener("scroll", clearHover, { passive: true });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") clearHover();
  });

  function display(work, frame, direction = 0) {
    cancelSwipe();
    const restoreFocus = scene.contains(document.activeElement);
    current = work;
    position.textContent = sequence.length > 1 ? (sequence.indexOf(work) + 1) + " / " + sequence.length : "";
    const info = details(work);
    if (direction && !reduced.matches) turning = changeCover(scene, frame, info, direction);
    else scene.replaceChildren(frame, info);
    if (viewer.open) history.replaceState({ ...history.state, work: work.id }, "");
    nearby.clear();
    if (sequence.length > 1 && navigator.maxTouchPoints && !navigator.connection?.saveData) {
      for (const delta of [-1, 1]) {
        const img = prepared(adjacent(delta)).firstElementChild;
        img.fetchPriority = "low";
        img.decode().catch(() => {});
      }
    }
    // Replacing the focused version button would send the next arrow key to the page.
    if (restoreFocus) {
      const button = scene.querySelector('[aria-pressed="true"]') ?? viewer.querySelector(".work-close");
      button.focus({ preventScroll: true });
    }
  }

  // Keep the current image and caption together until their replacements are
  // decoded. Rapid clicks advance from the last request, even on a slow link.
  async function select(work, direction) {
    if (viewer.hasAttribute("data-closing")) return;
    cancelSwipe();
    if (work === current) {
      pending = null;
      return;
    }
    const frame = prepared(work);
    const request = (pending = { work });
    try {
      await frame.firstElementChild.decode();
    } catch {
      const fallback = thumbnail(work);
      if (!fallback?.naturalWidth) {
        if (pending === request) pending = null;
        return;
      }
      frame.firstElementChild.src = fallback.currentSrc;
    }
    const animation = flight?.panel ?? turning;
    if (animation?.playState === "running") await animation.finished.catch(() => {});
    if (pending !== request || !viewer.open) return;
    pending = null;
    display(work, frame, direction);
  }
  function open(work, items, button, forward = false) {
    clearHover();
    shelf = button.closest("#favourites-list, #collection-list, .topic-works, .mentioned-works");
    sequence = items;
    lastGallery = { items, button, hash: location.hash };
    if (!forward) history.pushState({ ...history.state, work: work.id }, "");
    display(work, artwork(work, "full"));
    viewer.querySelector(".work-controls").hidden = items.length < 2;
    viewer.showModal();
    travel(false);
  }
  function closeViewer() {
    if (!viewer.open || viewer.hasAttribute("data-closing")) return;
    viewer.setAttribute("data-closing", "");
    if (history.state?.work) history.back();
    else returnToShelf();
  }
  function returnToShelf() {
    if (!viewer.open) return;
    cancelSwipe();
    pending = null;
    const thumb = thumbnail(current);
    returning = thumb?.closest("button");
    reveal(returning);
    if (flight) {
      flight.panel.onfinish = dismiss;
      flight.panel.reverse();
      flight.source?.reverse();
    } else travel(true);
  }
  // A gallery visit owns one history entry, no matter how many covers turn.
  window.addEventListener("popstate", event => {
    if (lastGallery?.hash !== location.hash) return;
    if (!event.state?.work && viewer.open) {
      viewer.setAttribute("data-closing", "");
      // Native scroll restoration happens after popstate.
      requestAnimationFrame(returnToShelf);
    } else if (event.state?.work && !viewer.open && lastGallery.button.getClientRects().length) {
      const work = lastGallery.items.find(item => item.id === event.state.work);
      if (work) open(work, lastGallery.items, lastGallery.button, true);
    }
  });
  function step(delta) {
    select(adjacent(delta, pending?.work ?? current), delta);
  }
  viewer.querySelector(".work-close").onclick = closeViewer;
  viewer.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeViewer();
  });
  viewer.querySelector(".work-previous").onclick = () => step(-1);
  viewer.querySelector(".work-next").onclick = () => step(1);
  viewer.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  viewer.addEventListener("click", (e) => {
    if (e.target === viewer) closeViewer();
  });

  function tile(work, onHome) {
    const li = element("li", onHome ? "favourite" : "collection-item");
    li.dataset.group = work.group;
    const button = element("button", "work-button");
    button.type = "button";
    button.setAttribute("aria-haspopup", "dialog");
    const stacked = !onHome && work === bladeRunner.versions[0];
    const art = stacked ? stackedArt(bladeRunner) : artwork(work, onHome ? "home" : "tile");
    const title = stacked ? bladeRunner.title : work.title;
    if (onHome) {
      art.classList.add("favourite-cover");
      art.style.setProperty("--cursor-tint", tints[work.id] ?? "110 149 179");
    }
    if (picks.includes(work.id)) art.style.setProperty("--work-name", "cover-" + work.id);
    // Reserve the taller of the two titles so subsequent rows stay put.
    const caption = element("span", "work-caption");
    for (const [index, lang] of ["zh-CN", "en"].entries()) {
      const label = element("span", "");
      label.lang = lang;
      label.textContent = title[index];
      caption.append(label);
    }
    const credit = element("span", "tile-credit", stacked ? bladeRunner.credit : work.credit);
    button.append(art, caption, credit);
    button.onclick = () => open(work, onHome ? featured : works, button);
    // A new shelf may appear under a motionless cursor. Wait for real movement.
    button.onpointermove = event => {
      if (hovered === button || event.pointerType !== "mouse" || viewer.open ||
          document.documentElement.classList.contains("moving-covers")) return;
      clearHover();
      hovered = button;
      button.classList.add("browsing");
    };
    button.onpointerleave = clearHover;
    li.append(button);
    return li;
  }
  for (const work of featured) home.append(tile(work, true));
  for (const [key, labels] of Object.entries(groups)) {
    const items = works.filter((work) => work.group === key && work !== bladeRunner.versions[1]);
    if (!items.length) continue;
    const section = element("section", "collection-section");
    const heading = element("h2", "shelf-heading", labels);
    heading.id = "shelf-" + key;
    section.setAttribute("aria-labelledby", heading.id);
    const list = element("ul", "collection-grid");
    for (const item of items) list.append(tile(item, false));
    section.append(heading, list);
    wall.append(section);
  }

  function mini(work, items, compact = false) {
    const button = element("button", "work-mini");
    button.type = "button";
    button.setAttribute("aria-haspopup", "dialog");
    const copy = element("span", "");
    const paired = items === mindWorks && work === brain.versions[0];
    button.append(paired ? stackedArt(brain, "mini") : artwork(work, "mini"));
    copy.append(element("strong", "", paired ? brain.title : work.title));
    if (!compact) copy.append(element("small", "", work.credit));
    button.append(copy);
    button.onclick = () => open(work, items, button);
    return button;
  }
  return {
    dismiss,
    topicWorks(key) {
      const items = topicGroups[key];
      if (!items) return document.createDocumentFragment();
      const row = element("div", "topic-works");
      for (const work of items) {
        if (items === mindWorks && work === brain.versions[1]) continue;
        row.append(mini(work, items, true));
      }
      if (key === "consciousness") row.append(harrisEpisode());
      return row;
    },
    related(body, id) {
      if (!referenced[id] || !Object.hasOwn(notes, id)) return;
      const items = referenced[id].map((code) => byId.get(code));
      const section = element("section", "mentioned-works");
      section.append(element("h2", "", ["文中作品", "Works mentioned"]));
      for (const work of items) section.append(mini(work, items));
      body.append(section);
    },
  };
}

import covers from "../covers/catalog.mjs";
import { bilingual } from "../language.mjs";
import { bindNoteTitle } from "../notes/article.mjs";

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

function artwork(work, eager = false) {
  const frame = element("span", "work-art");
  const { zh, en } = covers[work.id];
  for (const src of new Set([zh, en])) {
    const img = new Image();
    img.alt = "";
    img.loading = eager ? "eager" : "lazy";
    img.decoding = "async";
    if (zh !== en) img.className = src === zh ? "art-zh" : "art-en";
    img.src = src;
    frame.append(img);
  }
  return frame;
}

function stackedArt(pair, eager = false) {
  const stack = element("span", "work-pair");
  const [front, back] = pair.versions;
  stack.append(artwork(back, eager), artwork(front, eager));
  return stack;
}

export function createCollection(notes) {
  const home = document.getElementById("favourites-list");
  const wall = document.getElementById("collection-list");
  const viewer = document.getElementById("work-viewer");
  const scene = viewer.querySelector(".work-scene");
  const hint = document.getElementById("work-hint");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let current, sequence, timer, owner;

  function details(work, large) {
    const copy = element("div", "work-info");
    const title = element(large ? "h2" : "strong", "work-title", work.title);
    if (large) title.id = "work-name";
    const pair = sequence === works ? bladeRunner : sequence === mindWorks ? brain : null;
    if (large && pair?.versions.includes(work)) {
      const formats = element("div", "work-formats");
      for (const [index, version] of pair.versions.entries()) {
        const button = element("button", "work-type", pair.labels[index]);
        button.type = "button";
        button.setAttribute("aria-pressed", String(version === work));
        button.onclick = () => {
          if (current !== version) display(version);
        };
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
      link.addEventListener("click", dismiss);
      copy.append(link);
    }
    return copy;
  }

  function hideHint() {
    clearTimeout(timer);
    if (hint.hidePopover && hint.matches(":popover-open")) hint.hidePopover();
    owner = null;
  }
  function dismiss() {
    hideHint();
    if (viewer.open) viewer.close();
  }
  function leaveHint() {
    clearTimeout(timer);
    timer = setTimeout(hideHint, 170);
  }
  function showHint(button, work) {
    hideHint();
    timer = setTimeout(() => {
      if (!button.matches(":hover") || viewer.open) return;
      owner = button;
      hint.replaceChildren(details(work, false));
      hint.showPopover();
      const r = button.getBoundingClientRect(),
        w = hint.offsetWidth,
        h = hint.offsetHeight;
      const left = r.right + w + 16 < innerWidth ? r.right + 8 : r.left - w - 8;
      hint.style.left = Math.max(8, Math.min(innerWidth - w - 8, left)) + "px";
      hint.style.top =
        Math.max(
          document.querySelector(".top").offsetHeight + 6,
          Math.min(innerHeight - h - 10, r.top + (r.height - h) / 2)
        ) + "px";
    }, 280);
  }
  hint.onpointerenter = () => clearTimeout(timer);
  hint.onpointerleave = leaveHint;
  window.addEventListener("scroll", hideHint, { passive: true });
  window.addEventListener("resize", hideHint);
  window.addEventListener("site-view-change", dismiss);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && owner) hideHint();
  });
  document.getElementById("language-toggle").addEventListener("click", hideHint);

  function display(work) {
    const restoreFocus = scene.contains(document.activeElement);
    current = work;
    scene.replaceChildren(artwork(work, true), details(work, true));
    // Replacing the focused version button would send the next arrow key to the page.
    if (restoreFocus) {
      const button = scene.querySelector('[aria-pressed="true"]') ?? viewer.querySelector(".work-close");
      button.focus({ preventScroll: true });
    }
    if (!reduced.matches) scene.animate({ opacity: [0, 1] }, { duration: 180, easing: "ease-out" });
  }
  function open(work, items) {
    hideHint();
    sequence = items;
    display(work);
    viewer.querySelector(".work-controls").hidden = items.length < 2;
    viewer.showModal();
  }
  function step(delta) {
    display(sequence[(sequence.indexOf(current) + delta + sequence.length) % sequence.length]);
  }
  viewer.querySelector(".work-close").onclick = dismiss;
  viewer.querySelector(".work-previous").onclick = () => step(-1);
  viewer.querySelector(".work-next").onclick = () => step(1);
  viewer.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  viewer.addEventListener("click", (e) => {
    if (e.target === viewer) dismiss();
  });

  function tile(work, onHome) {
    const li = element("li", onHome ? "favourite" : "collection-item");
    li.dataset.group = work.group;
    const button = element("button", "work-button");
    button.type = "button";
    button.setAttribute("aria-haspopup", "dialog");
    const stacked = !onHome && work === bladeRunner.versions[0];
    const art = stacked ? stackedArt(bladeRunner) : artwork(work, picks.includes(work.id));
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
    button.append(art, caption);
    button.onclick = () => open(work, onHome ? featured : works);
    button.onpointerenter = (e) => {
      if (
        e.pointerType === "mouse" &&
        hint.showPopover &&
        innerWidth > 690 &&
        !document.documentElement.classList.contains("moving-covers")
      )
        showHint(button, stacked ? { ...work, title, credit: bladeRunner.credit } : work);
    };
    button.onpointerleave = leaveHint;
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
    button.append(paired ? stackedArt(brain, true) : artwork(work, true));
    copy.append(element("strong", "", paired ? brain.title : work.title));
    if (!compact) copy.append(element("small", "", work.credit));
    button.append(copy);
    button.onclick = () => open(work, items);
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

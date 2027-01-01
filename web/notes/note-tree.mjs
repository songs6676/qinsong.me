export const SELECTED = "Selected Notes";
const order = [SELECTED, "Thoughts", "Technical", "Reflections", "Journal", "Thought Experiments", "References"];
export function folderRank(name) {
  const index = order.indexOf(name);
  return index < 0 ? order.length : index;
}

const labels = new Map(
  Object.entries({
    [SELECTED]: "精选笔记",
    Thoughts: "思考",
    Technical: "技术",
    Reflections: "反思",
    Journal: "日记",
    "Thought Experiments": "思想实验",
    Methods: "方法",
    Essays: "随笔",
    Problems: "问题",
    Sports: "运动",
    Basketball: "篮球",
    References: "引用",
  })
);
export const folderName = (name) => labels.get(name) ?? name;

// The file can be created the night before and selected for the site much later.
export function journalDate(note) {
  if (note.category !== "Journal") return "";
  const day = note.title.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (!day || !Number.isFinite(Date.parse(day))) return "";
  return new Date(day).toISOString().startsWith(day) ? day : "";
}

export const readingDate = note => journalDate(note) || note.modified;

export function readingTitle(note, title) {
  const day = journalDate(note);
  if (!day || !title.startsWith(day)) return title;
  return title.slice(day.length).trim() || title;
}

// The index and the article directory search exactly the same public fields.
export function matchesNote(note, term) {
  if (!term) return true;
  const path = note.category.split("/").map(folderName).join("/");
  const fields = [note.title, note.titleEn, note.category, path];
  if (note.featured) fields.push(SELECTED, folderName(SELECTED), "Featured");
  return fields.join(" ").toLowerCase().includes(term);
}

// The exported category is a path. Intermediate folders may have no files of their own.
export function noteTree(entries, query, activeId) {
  const term = query.trim().toLowerCase();
  const folder = (path) => ({ path, folders: new Map(), notes: [], count: 0, current: false });
  const root = folder("");
  const journalDates = new Map();
  for (const [id, note] of entries) {
    const category = note.category === "." ? "" : note.category;
    const featured = note.featured === true;
    if (!matchesNote(note, term)) continue;
    let parent = root;
    root.count++;
    const path = featured ? [SELECTED] : category.split("/").filter(Boolean);
    for (const part of path) {
      if (!parent.folders.has(part)) {
        parent.folders.set(part, folder(parent.path ? parent.path + "/" + part : part));
      }
      parent = parent.folders.get(part);
      parent.count++;
      if (id === activeId) parent.current = true;
    }
    parent.notes.push(id);
    if (category === "Journal") {
      journalDates.set(id, journalDate(note));
    }
  }
  // Keep dated entries in reading order even when an older entry is edited.
  const journal = root.folders.get("Journal");
  if (journal) {
    journal.notes.sort((a, b) => journalDates.get(b).localeCompare(journalDates.get(a)));
  }
  return root;
}

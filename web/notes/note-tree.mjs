const labels = new Map(
  Object.entries({
    Thoughts: "思考",
    "Thought Experiments": "思想实验",
    Methods: "方法",
    Essays: "随笔",
    Problems: "问题",
    Sports: "运动",
    Basketball: "篮球",
    References: "参考",
    Reflections: "感想",
  })
);
export const folderName = (name) => labels.get(name) ?? name;

// The exported category is a path. Intermediate folders may have no files of their own.
export function noteTree(entries, query, activeId) {
  const term = query.trim().toLowerCase();
  const folder = (path) => ({ path, folders: new Map(), notes: [], count: 0, current: false });
  const root = folder("");
  for (const [id, note] of entries) {
    const category = note.category === "." ? "" : note.category;
    if (
      term &&
      ![note.title, note.titleEn, category, category.split("/").map(folderName).join("/")]
        .join(" ")
        .toLowerCase()
        .includes(term)
    )
      continue;
    let parent = root;
    root.count++;
    for (const part of category.split("/").filter(Boolean)) {
      if (!parent.folders.has(part)) {
        parent.folders.set(part, folder(parent.path ? parent.path + "/" + part : part));
      }
      parent = parent.folders.get(part);
      parent.count++;
      if (id === activeId) parent.current = true;
    }
    parent.notes.push(id);
  }
  return root;
}

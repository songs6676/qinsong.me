import assert from "node:assert/strict";
import { chooseLanguage } from "../web/language.mjs";
import { noteTree, folderName, journalDate, readingDate, readingTitle } from "../web/notes/note-tree.mjs";
import notes from "../web/workbench/notes.mjs";

assert.equal(chooseLanguage(["fr", "zh-Hant-TW", "en-GB"]), "zh");
assert.equal(chooseLanguage(["en-US", "zh-CN"]), "en");
assert.equal(chooseLanguage(["es"]), "en");
assert.equal(chooseLanguage([]), "en");
assert.equal(chooseLanguage(["zh-CN"], null, "en"), "en");
assert.equal(chooseLanguage(["en-US"], "zh", "en"), "zh");
assert.equal(chooseLanguage(["zh"], "unknown", "invalid"), "zh");

const sample = [
  ["root", { category: ".", title: "Welcome" }],
  ["a", { category: "A", title: "Intro" }],
  ["b", { category: "A/Sports/Basketball", title: "Shooting" }],
  ["c", { category: "B/Sports", title: "Running" }],
];
const tree = noteTree(sample, "", "b");
assert.deepEqual(tree.notes, ["root"]);
assert.equal(tree.folders.get("A").count, 2);
const sports = tree.folders.get("A").folders.get("Sports");
assert.equal(sports.current, true);
assert.equal(sports.path, "A/Sports");
assert.deepEqual(sports.notes, []);
assert.deepEqual(sports.folders.get("Basketball").notes, ["b"]);
assert.equal(tree.folders.get("B").folders.get("Sports").current, false);
assert.equal(noteTree(sample, " sports ").count, 2);
assert.equal(noteTree(sample, "A/SPORTS").count, 1);
assert.equal(noteTree(sample, "shoot").count, 1);
assert.equal(noteTree(sample, "no such note").folders.size, 0);
assert.equal(folderName("References"), "引用");
const cited = [["thoughts/qualia", { category: "References", title: "感质倒置", titleEn: "Inverted Qualia" }]];
for (const query of ["引用", "references", "感质", "qualia"]) {
  const result = noteTree(cited, query, "thoughts/qualia");
  assert.equal(result.folders.get("References").current, true);
  assert.deepEqual(result.folders.get("References").notes, ["thoughts/qualia"]);
}
assert.equal(folderName("Technical"), "技术");
assert.equal(folderName("Thoughts"), "思考");
assert.equal(folderName("Reflections"), "反思");
const articles = [
  ["thoughts/a", { category: "Reflections", title: "A" }],
  ["thoughts/b", { category: "Reflections", title: "B", featured: true }],
  ["thoughts/c", { category: "Thoughts", title: "C" }],
  ["thoughts/d", { category: "Technical", title: "D" }],
];
for (const query of ["技术", "technical"]) {
  const result = noteTree(articles, query, "thoughts/d");
  assert.equal(result.count, 1);
  assert.equal(result.folders.get("Technical").current, true);
  assert.deepEqual(result.folders.get("Technical").notes, ["thoughts/d"]);
}
for (const query of ["思考", "thoughts"]) {
  const result = noteTree(articles, query);
  assert.equal(result.count, 1);
  assert.deepEqual(result.folders.get("Thoughts").notes, ["thoughts/c"]);
}
for (const query of ["反思", "reflections"]) {
  const result = noteTree(articles, query, "thoughts/a");
  assert.equal(result.count, 2);
  assert.equal(result.folders.get("Reflections").current, true);
  assert.deepEqual(result.folders.get("Reflections").notes, ["thoughts/a"]);
  assert.deepEqual(result.folders.get("Selected Notes").notes, ["thoughts/b"]);
}
assert.equal(folderName("Journal"), "日记");
assert(!tree.folders.has("Journal"));
assert(!noteTree(sample, "shoot").folders.has("Journal"));
const journals = [
  ["first", { category: "Journal", title: "2026-12-01" }],
  ["last", { category: "Journal", title: "2026-12-03 旅行" }],
  ["pick", { category: "Journal", title: "2026-12-02", featured: true }],
];
const dated = { category: "Journal", title: "2026-12-21旅行", modified: "2026-12-29" };
assert.equal(readingDate(dated), "2026-12-21");
assert.equal(readingTitle(dated, dated.title), "旅行");
assert.equal(readingTitle(dated, "2026-12-21 Trip"), "Trip");
assert.equal(readingTitle(dated, "2026-12-21"), "2026-12-21");
assert.equal(journalDate({ ...dated, title: "2026-02-30" }), "");
assert.equal(readingDate({ ...dated, category: "Thoughts" }), dated.modified);
assert.equal(readingDate({ ...dated, title: "Spring" }), dated.modified);
for (const query of ["", "日记", "journal"]) {
  const tree = noteTree(journals, query, "last");
  assert.equal(tree.count, 3);
  assert.equal(tree.folders.get("Journal").current, true);
  assert.deepEqual(tree.folders.get("Journal").notes, ["last", "first"]);
  assert.deepEqual(tree.folders.get("Selected Notes").notes, ["pick"]);
}
assert(!noteTree([journals[2]], "").folders.has("Journal"));
const bilingualPaths = [
  ["id", { category: "Thoughts/Thought Experiments", title: "红绿色盲", titleEn: "Red–Green Color Blindness" }],
];
for (const query of ["思想实验", "思考/思想实验", "thought experiments", "红绿", "color blindness"]) {
  assert.equal(noteTree(bilingualPaths, query).count, 1);
}

const selected = [
  ["a", { category: "Thoughts/Thought Experiments", title: "红绿色盲", featured: true }],
  ["b", { category: "References", title: "感质倒置", featured: true }],
  ["c", { category: "Thoughts", title: "其他", featured: false }],
];
const overview = noteTree(selected, "", "b");
const picks = overview.folders.get("Selected Notes");
assert.equal(folderName(picks.path), "精选笔记");
assert.deepEqual(picks.notes, ["a", "b"]);
assert.equal(picks.current, true);
assert.equal(overview.folders.get("Thoughts").count, 1);
assert.deepEqual(flatten(overview).sort(), ["a", "b", "c"]);
assert.equal(noteTree(selected, "精选笔记").count, 2);
assert.equal(noteTree(selected, "selected notes").count, 2);
assert.equal(noteTree(selected, "Featured").count, 2);
assert.equal(noteTree(selected, "思想实验").count, 1);
assert.equal(noteTree(selected, "References").count, 1);
assert(!noteTree(selected, "其他").folders.has(picks.path));
assert(!tree.folders.has(picks.path));
assert.equal(selected[0][1].category, "Thoughts/Thought Experiments");

const exported = noteTree(Object.entries(notes), "");
function flatten(node) {
  const files = [...node.notes];
  for (const [name, child] of node.folders) {
    assert(!name.includes("/"));
    files.push(...flatten(child));
  }
  assert.equal(files.length, node.count);
  return files;
}
assert.deepEqual(flatten(exported).sort(), Object.keys(notes).sort());

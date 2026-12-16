import assert from "node:assert/strict";
import { chooseLanguage } from "../web/language.mjs";
import { noteTree, folderName } from "../web/notes/note-tree.mjs";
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
assert.equal(folderName("References"), "参考");
const bilingualPaths = [
  ["id", { category: "Thoughts/Thought Experiments", title: "红绿色盲", titleEn: "Red–Green Color Blindness" }],
];
for (const query of ["思想实验", "思考/思想实验", "thought experiments", "红绿", "color blindness"]) {
  assert.equal(noteTree(bilingualPaths, query).count, 1);
}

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

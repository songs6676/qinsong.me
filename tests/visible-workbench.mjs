import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import notes from "../web/workbench/notes.mjs";

const root = new URL("../web/workbench/", import.meta.url);
const search = JSON.parse(readFileSync(new URL("search.json", root), "utf8"));
assert.deepEqual(new Set(Object.keys(search)), new Set(Object.values(notes).map(n => n.file)));
const folders = new Set(["Technical", "Thoughts", "Reflections", "Journal", "References"]);
const files = new Set(),
  assets = new Set();
for (const [id, note] of Object.entries(notes)) {
  assert(folders.has(note.category.split("/")[0]));
  assert.match(note.file, /^[\da-f]{24}$/);
  for (const other of note.related) assert(Object.hasOwn(notes, other));
  const filename = note.file + ".json";
  files.add(filename);
  const page = JSON.parse(readFileSync(new URL("pages/" + filename, root), "utf8"));
  const record = search[note.file];
  assert(record.zh);
  assert.equal(record.modified, note.modified);
  assert.equal(Boolean(record.en), Boolean(page.htmlEn), id);
  for (const { text, links } of [record.zh, record.en].filter(Boolean)) {
    for (const [file, [ordinal, label]] of Object.entries(links)) {
      assert(note.related.some(other => notes[other].file === file), id);
      assert(text[ordinal].includes(label), id);
    }
  }
  assert.equal(Boolean(note.titleEn), Boolean(page.htmlEn), id);
  if (note.excerpt || note.excerptEn) assert.equal(note.featured, true, id);
  if (note.excerptEn) assert(page.htmlEn, id);
  if (page.htmlEn) {
    const links = (html) => html.match(/(?:href|src)="[^"]*"/g) ?? [];
    assert.deepEqual(links(page.htmlEn), links(page.html), id);
  }
  for (const html of [page.html, page.htmlEn].filter(Boolean)) {
    assert.doesNotMatch(
      html,
      /Transclude of |class="transclude-inner|#world\/(?:research|projects)(?:%2f|\/)/i
    );
    for (const [, key] of html.matchAll(/href="#world\/([^"/]+)/g))
      assert(Object.hasOwn(notes, decodeURIComponent(key)), id);
    for (const [, key] of html.matchAll(/src="\.\/workbench\/assets\/([^"]+)"/g)) assets.add(key);
  }
}
function generatedFiles(folder) {
  const url = new URL(folder, root);
  return new Set(existsSync(url) ? readdirSync(url) : []);
}
assert.deepEqual(generatedFiles("pages/"), files);
assert.deepEqual(generatedFiles("assets/"), assets);
const home = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
assert.match(home, /id="about-topics"/);

// About is rendered separately and never indexed as a note.
assert(!Object.keys(notes).some((id) => id.startsWith("projects/")));
assert.match(home, /id="about-hello"/);
for (const [, links] of home.matchAll(/data-notes="([^"]+)"/g)) {
  const list = JSON.parse(links.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  for (const id of list) assert(Object.hasOwn(notes, id), id);
}
for (const note of Object.values(notes)) assert.ok(note.titleEn);

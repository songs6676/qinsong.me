import assert from "node:assert/strict";
import { citation, excerptParts, findPassage, parsePassage, passageAnchor, titleRank } from "../web/notes/passages.mjs";

const record = {
  zh: { text: { 0: "一种理论。", 2: "先观察。好的理论解释现象。再检验。", 5: "实验" },
        links: { source: [2, "理论"], bare: [5, "实验"] } },
  en: { text: { 0: "One theory.", 2: "Observe. A good theory explains a lot. Test it." }, links: {} },
};
const zh = findPassage(record, "理论", "zh", "好的理论解释现象。");
assert.equal(titleRank({ title: "理论" }, "理论"), 3);
assert.equal(titleRank({ title: "实验", titleEn: "The Experiment" }, "experiment"), 2);
assert.equal(titleRank({ title: "另一个理论" }, "理论"), 1);
assert.equal(titleRank({ title: "另一个实验" }, "理论"), 0);
assert.deepEqual(excerptParts(zh), ["好的", "理论", "解释现象。"]);
assert.deepEqual(parsePassage(passageAnchor(zh).slice(1)), { lang: "zh", number: "2", start: 6, length: 2 });
assert(!passageAnchor(zh).includes("理论"));
assert(!parsePassage("an-ordinary-heading"));
assert(!findPassage(record, "missing", "en"));
assert(!findPassage(undefined, "theory", "en"));
assert.equal(findPassage(record, "理论", "en").lang, "zh");
const en = findPassage(record, "theory", "en", "A good theory explains a lot.");
assert.deepEqual(excerptParts(en), ["A good ", "theory", " explains a lot."]);
assert.equal(citation(record, "source", "zh").start, 6);
assert.equal(citation(record, "bare", "zh").bare, true);
assert(!citation(record, "missing", "zh"));
const long = "The quick brown fox jumped ".repeat(10) + "over the lazy dog.";
const match = findPassage({ en: { text: { 0: long } } }, "lazy", "en");
assert.match(excerptParts(match)[0], /^…(The|quick|brown|fox|jumped|over) /);
assert.equal(excerptParts(match)[2], " dog.");
console.log("PASS: bilingual search, excerpts, passage anchors and direct citations");

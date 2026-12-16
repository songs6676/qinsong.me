import assert from "node:assert/strict";
import {
  channels,
  luminance,
  presetCursor,
  readingColors,
  spectrum,
  themeIndicator,
  themeValue,
  toHex,
} from "../web/theme/theme-colors.mjs";
import { PointerDot } from "../web/particles/particle-cursor.mjs";

for (const mode of ["light", "dark"]) {
  const expected = mode === "light" ? "#000000" : "#ffffff";
  assert.equal(presetCursor[mode], expected);
  assert.equal(themeIndicator(mode), expected);
  assert.equal(toHex(new PointerDot(mode === "light").color), expected);
  assert.equal(themeValue(mode), mode);
}
assert.equal(themeIndicator("#ffffff"), "#000000");
assert.equal(themeIndicator("#111111"), "#ffffff");
assert.equal(themeIndicator("#000000"), "#ffffff");
assert.equal(themeIndicator("#246bff"), "#246bff");
assert.equal(themeValue("#A0f4CF"), "#a0f4cf");
for (const value of ["#zz0000", "red", "fff", "#fff", "#abcdef00", "custom", null]) {
  assert.equal(themeValue(value), null);
}
function check(background) {
  assert.equal(toHex(channels(background)), background);
  const { ink, copy, muted } = readingColors(background);
  for (const text of [ink, copy, muted]) {
    const ratio = (luminance(text) + 0.05) / (luminance(background) + 0.05);
    assert.ok(Math.max(ratio, 1 / ratio) >= 4.5, background + " with " + text);
  }
}
for (let i = 0; i <= 255; i++) check(toHex([i, i, i]));
for (let h = 0; h < 360; h++) for (let t = 0; t < 3; t++) check(spectrum(h, t));
console.log("PASS: theme presets, URL colour validation and custom text contrast");

export const presetCursor = { dark: "#ffffff", light: "#000000" };
export function themeIndicator(value) {
  // Swapping the cursor directly can also produce a white or black page.
  if (value === "#ffffff") return presetCursor.light;
  if (value === "#000000" || value === "#111111") return presetCursor.dark;
  return presetCursor[value] ?? value;
}
export const toHex = (rgb) => "#" + rgb.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("");
export const channels = (hex) =>
  hex
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16));

export function themeValue(value) {
  if (value === "dark" || value === "light") return value;
  return /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : null;
}

export function luminance(color) {
  const [r, g, b] = channels(color).map((n) => {
    const v = n / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Keep the background exact. As it approaches mid-grey, bring even secondary
// text towards solid black or white until the two colours have enough contrast.
export function readingColors(background) {
  const l = luminance(background);
  const paper = l > 0.179;
  const base = paper ? 0 : 255;
  const tint = (fraction, minimum) => {
    for (; fraction > 0; fraction -= 0.02) {
      const color = toHex(channels(background).map((c) => base + (c - base) * fraction));
      const ratio = (luminance(color) + 0.05) / (l + 0.05);
      if (Math.max(ratio, 1 / ratio) >= minimum) return color;
    }
    return paper ? "#000000" : "#ffffff";
  };
  return { paper, ink: tint(0.1, 7), copy: tint(0.21, 5.5), muted: tint(0.36, 4.5) };
}

export function spectrum(hue, tone) {
  const l = [0.77, 0.54, 0.32][tone],
    a = 0.69 * Math.min(l, 1 - l);
  return toHex(
    [0, 8, 4].map((n) => {
      const k = (n + hue / 30) % 12;
      return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    })
  );
}

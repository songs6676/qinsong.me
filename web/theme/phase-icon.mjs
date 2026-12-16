import { luminance } from "./theme-colors.mjs";

const link = document.getElementById("phase-icon");
const dot = document.createElement("canvas");
dot.width = dot.height = 64;
const ctx = dot.getContext("2d");

// Use the same colour as the collapsed theme indicator.
export function setTabColor(color) {
  if (!ctx) return;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, 2 * Math.PI);
  ctx.fill();
  // Keep the circle visible on browser chrome of the same colour.
  ctx.lineWidth = 3;
  ctx.strokeStyle = luminance(color) < 0.18 ? "#ffffff80" : "#00000066";
  ctx.stroke();
  link.type = "image/png";
  link.sizes = "64x64";
  link.href = dot.toDataURL();
}

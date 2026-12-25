import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// Render via vitest/tsx is unnecessary: compile the generator with a tiny dynamic import after build.
// This script expects `npx tsx` if available; otherwise it is invoked through vitest's vite-node.

const rhythms = [
  "nsr",
  "sinus_brady",
  "sinus_tach",
  "afib",
  "aflutter",
  "avnrt",
  "avrt",
  "vt",
  "vf",
  "avb1",
  "mobitz1",
  "mobitz2",
  "avb3",
];

function svgFor(strip, title) {
  const pxPerMm = 4;
  const seconds = 6;
  const width = seconds * 25 * pxPerMm;
  const height = 40 * pxPerMm;
  const mid = height / 2;
  const count = Math.floor(seconds * strip.sampleRate);
  let path = "";
  for (let i = 0; i < count; i += 1) {
    const x = (i / strip.sampleRate) * 25 * pxPerMm;
    const y = mid - strip.samples[i] * 10 * pxPerMm;
    path += `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)} `;
  }
  let grid = "";
  for (let x = 0; x <= width; x += pxPerMm) {
    const major = Math.round(x / pxPerMm) % 5 === 0;
    grid += `<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="${major ? "#e08984" : "#f3c7c2"}" stroke-width="${major ? 1 : 0.6}"/>`;
  }
  for (let y = 0; y <= height; y += pxPerMm) {
    const major = Math.round(y / pxPerMm) % 5 === 0;
    grid += `<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="${major ? "#e08984" : "#f3c7c2"}" stroke-width="${major ? 1 : 0.6}"/>`;
  }
  return `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height + 24}" viewBox="0 0 ${width} ${height + 24}">
  <rect width="100%" height="100%" fill="#fff8f6"/>
  <text x="8" y="16" font-family="sans-serif" font-size="14" fill="#1c2430">${title}</text>
  <g transform="translate(0,24)">${grid}<path d="${path}" fill="none" stroke="#1a1a1a" stroke-width="1.4"/></g>
</svg>`;
}

const { generateStrip } = await import("../src/lib/ecg/generate.ts");
await mkdir("/tmp/ekg-strips", { recursive: true });
for (const rhythm of rhythms) {
  const strip = generateStrip(rhythm, "beginner", 42);
  await writeFile(`/tmp/ekg-strips/${rhythm}.svg`, svgFor(strip, rhythm));
}
console.log("wrote", rhythms.length, "strips");
void require;

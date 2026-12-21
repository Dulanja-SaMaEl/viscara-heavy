import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const outDir = path.join(process.cwd(), "public", "icons");
fs.mkdirSync(outDir, { recursive: true });

// Standard icon (rounded dark carbon tile + viscous amber oil drop)
const standardSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1c1c20"/>
      <stop offset="100%" stop-color="#0f0f11"/>
    </linearGradient>
    <linearGradient id="amber" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="#e38112"/>
      <stop offset="100%" stop-color="#b55d05"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <rect x="24" y="24" width="464" height="464" rx="92" fill="none" stroke="#c26a08" stroke-opacity="0.28" stroke-width="6"/>
  <rect x="96" y="96" width="320" height="320" rx="76" fill="url(#amber)"/>
  <path d="M256 144 C256 144 176 236 176 300 C176 344.18 211.82 380 256 380 C300.18 380 336 344.18 336 300 C336 236 256 144 256 144 Z" fill="none" stroke="#ffffff" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M222 303 C222 322.5 237 338 256 338" fill="none" stroke="#ffffff" stroke-width="22" stroke-linecap="round"/>
</svg>`;

// Maskable / Apple Touch icon (full-bleed carbon canvas + centered safe-zone emblem)
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="amberM" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="#e38112"/>
      <stop offset="100%" stop-color="#b55d05"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="#141416"/>
  <rect x="116" y="116" width="280" height="280" rx="64" fill="url(#amberM)"/>
  <path d="M256 164 C256 164 190 240 190 293 C190 329.45 219.55 359 256 359 C292.45 359 322 329.45 322 293 C322 240 256 164 256 164 Z" fill="none" stroke="#ffffff" stroke-width="21" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M228 296 C228 312 240.5 325 256 325" fill="none" stroke="#ffffff" stroke-width="19" stroke-linecap="round"/>
</svg>`;

fs.writeFileSync(path.join(outDir, "icon.svg"), standardSvg);

const stdBuf = Buffer.from(standardSvg);
const maskBuf = Buffer.from(maskableSvg);

await sharp(stdBuf).resize(512, 512).png().toFile(path.join(outDir, "icon-512.png"));
await sharp(stdBuf).resize(192, 192).png().toFile(path.join(outDir, "icon-192.png"));
await sharp(maskBuf).resize(512, 512).png().toFile(path.join(outDir, "icon-maskable-512.png"));
await sharp(maskBuf).resize(180, 180).png().toFile(path.join(outDir, "apple-touch-icon.png"));
await sharp(stdBuf).resize(32, 32).png().toFile(path.join(process.cwd(), "public", "favicon.png"));

console.log("PWA icons generated successfully.");

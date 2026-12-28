// Builds the PWA icons from our own SVG art. Run: node scripts/make-icons.mjs
import sharp from "sharp";
import { mkdir, readFile } from "node:fs/promises";

const out = "public/icons";
await mkdir(out, { recursive: true });

const svg = await readFile("public/icons/source.svg");

await sharp(svg).resize(192, 192).png().toFile(`${out}/icon-192.png`);
await sharp(svg).resize(512, 512).png().toFile(`${out}/icon-512.png`);
await sharp(svg).resize(180, 180).png().toFile(`${out}/apple-touch-icon.png`);
await sharp(svg).resize(512, 512).png().toFile(`${out}/maskable-512.png`);
await sharp(svg).resize(64, 64).png().toFile(`${out}/favicon-64.png`);
console.log("icons written to", out);

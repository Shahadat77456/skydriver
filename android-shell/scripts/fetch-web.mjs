// Copy the current deployed web build into www/ so Capacitor can bundle it in the APK.
// This is the CI path for the first shell: the full app source stays in the main workspace
// until it is pushed. The app calls the Worker through window.SKYDRIVER_API_BASE.

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const WEB_URL = (process.env.SKYDRIVER_WEB_URL || "https://skydriver-itl0eo-preview.freebuff.site")
  .trim()
  .replace(/\/+$/, "");
const base = new URL(WEB_URL);
if (base.protocol !== "https:") throw new Error("SKYDRIVER_WEB_URL must use https");

const OUT = path.resolve(process.cwd(), "www");
const downloaded = new Set();

function cleanPath(raw) {
  const pathname = raw.split(/[?#]/)[0];
  if (!pathname.startsWith("/")) throw new Error(`Not a local asset path: ${raw}`);
  const clean = path.posix.normalize(pathname);
  if (clean.includes("..")) throw new Error(`Unsafe asset path: ${raw}`);
  return clean;
}

async function saveFile(raw, { optional = false } = {}) {
  const pathname = cleanPath(raw);
  if (downloaded.has(pathname)) return null;
  const url = new URL(pathname, base);
  if (url.origin !== base.origin) throw new Error(`Asset is outside the web origin: ${raw}`);
  const res = await fetch(url, { headers: { "cache-control": "no-cache" } });
  if (!res.ok) {
    if (optional) return null;
    throw new Error(`GET ${url} failed with ${res.status}`);
  }
  const data = Buffer.from(await res.arrayBuffer());
  const relative = pathname === "/" ? "index.html" : pathname.slice(1);
  const dest = path.join(OUT, relative);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, data);
  downloaded.add(pathname);
  return data;
}

function localRefs(text) {
  const refs = new Set();
  for (const match of text.matchAll(/(?:src|href)=["'](\/[^"'#?]+)(?:[?#][^"']*)?["']/g)) {
    refs.add(match[1]);
  }
  return refs;
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const htmlBuffer = await saveFile("/");
if (!htmlBuffer) throw new Error("The web UI home page is empty");
let html = htmlBuffer.toString("utf8");
if (!html.includes("</head>")) throw new Error("The web UI home page has no </head>");

const refs = localRefs(html);
for (const name of [
  "/manifest.webmanifest",
  "/icons/source.svg",
  "/icons/favicon-64.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
]) {
  refs.add(name);
}

for (const ref of refs) await saveFile(ref, { optional: true });

// Icons named only inside the web manifest.
try {
  const manifest = JSON.parse(await readFile(path.join(OUT, "manifest.webmanifest"), "utf8"));
  for (const icon of manifest.icons ?? []) {
    if (typeof icon?.src === "string" && icon.src.startsWith("/")) {
      await saveFile(icon.src, { optional: true });
    }
  }
} catch {
  // The manifest is optional for the shell.
}

// Any local files referenced from downloaded CSS (for example fonts).
for (const ref of [...downloaded]) {
  if (!ref.endsWith(".css")) continue;
  const css = await readFile(path.join(OUT, ref.slice(1)), "utf8");
  for (const match of css.matchAll(/url\(["']?(\/[^)"'\s]+)["']?\)/g)) {
    await saveFile(match[1], { optional: true });
  }
}

// Point the bundled UI at the Worker, not at https://localhost.
const runtimeConfig =
  `    <script>window.SKYDRIVER_API_BASE=${JSON.stringify(WEB_URL)};</script>\n`;
html = html.replace("</head>", `${runtimeConfig}</head>`);
await writeFile(path.join(OUT, "index.html"), html);

console.log(`Bundled web UI from ${WEB_URL}: ${downloaded.size} files`);

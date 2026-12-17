// Run in the release scratch directory. Reuse Quartz's pinned build tools.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(join(process.argv[3], "package.json"));
const sharp = require("sharp");
const esbuild = require("esbuild");
const outdir = join(process.argv[2], "static");
await mkdir(outdir, { recursive: true });

async function asset(data, extension) {
  const hash = createHash("sha256").update(data).digest("hex").slice(0, 20);
  const file = hash + extension;
  await writeFile(join(outdir, file), data);
  return "./static/" + file;
}

async function variants(path) {
  // The public repository ships original SVG examples instead of personal artwork.
  const svg = "data:image/svg+xml,";
  if (path.startsWith(svg)) return asset(Buffer.from(decodeURIComponent(path.slice(svg.length))), ".svg");
  if (!/^\.\/covers\/[\w.-]+\.jpg$/.test(path)) throw new Error("Unexpected cover path: " + path);
  const original = await readFile(path);
  const full = await asset(original, ".jpg");
  const image = sharp(original).autoOrient();
  const { width } = await image.metadata();
  const sizes = [...new Set([240, 480, 720].map(w => Math.min(w, width)))];
  const choices = [];
  let thumb;
  for (const w of sizes) {
    const data = await image.clone().resize({ width: w }).webp({ quality: 82 }).toBuffer();
    const url = await asset(data, ".webp");
    thumb ??= url;
    choices.push(url + " " + w + "w");
  }
  return { full, thumb, srcset: choices.join(", ") };
}

const { default: catalog } = await import(pathToFileURL(resolve("covers/catalog.mjs")));
const images = new Map();
for (const work of Object.values(catalog)) {
  for (const lang of ["zh", "en"]) {
    const file = work[lang];
    if (!images.has(file)) images.set(file, await variants(file));
    work[lang] = images.get(file);
  }
}

const bundle = await esbuild.build({
  entryPoints: ["header.mjs", "home.mjs", "site.css"],
  outdir,
  entryNames: "[name]-[hash]",
  chunkNames: "part-[hash]",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  splitting: true,
  format: "esm",
  target: "es2022",
  minify: true,
  legalComments: "inline",
  metafile: true,
  plugins: [{
    name: "site-data",
    setup(build) {
      // Notes can change or be withdrawn independently of a frontend release.
      build.onResolve({ filter: /^\.\/workbench\/notes\.mjs$/ }, () =>
        ({ path: "../workbench/notes.mjs", external: true }));
      build.onLoad({ filter: /[\\/]covers[\\/]catalog\.mjs$/ }, () =>
        ({ contents: "export default " + JSON.stringify(catalog) }));
    },
  }],
});
const entries = {};
const preload = new Set();
function collectImports(info) {
  for (const item of info.imports) {
    if (item.kind !== "import-statement" || item.external || preload.has(item.path)) continue;
    preload.add(item.path);
    collectImports(bundle.metafile.outputs[item.path]);
  }
}
for (const [file, info] of Object.entries(bundle.metafile.outputs)) {
  if (info.entryPoint) entries[info.entryPoint] = "./static/" + basename(file);
  if (["header.mjs", "home.mjs"].includes(info.entryPoint)) collectImports(info);
}
entries.preload = Array.from(preload, path => "./static/" + basename(path));
console.log(JSON.stringify(entries));

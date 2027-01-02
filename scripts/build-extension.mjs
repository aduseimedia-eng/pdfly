import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { zipSync } from "fflate";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "dist-extension");
const vite = join(root, "node_modules", "vite", "bin", "vite.js");
const built = spawnSync(process.execPath, [vite, "build", "--base=./", "--outDir", output, "--emptyOutDir"], { cwd: root, stdio: "inherit" });
if (built.status !== 0) process.exit(built.status ?? 1);
const copy = (source, destination) => { mkdirSync(dirname(destination), { recursive: true }); cpSync(source, destination); };
const manifest = JSON.parse(readFileSync(join(root, "extension", "manifest.json"), "utf8"));
manifest.version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
writeFileSync(join(output, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
copy(join(root, "extension", "background.js"), join(output, "background.js"));
copy(join(root, "extension", "README.txt"), join(output, "README.txt"));
for (const size of [32, 128]) copy(join(root, "src-tauri", "icons", `${size}x${size}.png`), join(output, "icons", `${size}.png`));
copy(join(root, "node_modules", "tesseract.js", "dist", "worker.min.js"), join(output, "ocr", "worker.min.js"));
copy(join(root, "node_modules", "tesseract.js", "dist", "worker.min.js.LICENSE.txt"), join(output, "ocr", "worker.min.js.LICENSE.txt"));
copy(join(root, "node_modules", "tesseract.js-core", "LICENSE"), join(output, "ocr", "core", "LICENSE"));
for (const variant of ["lstm", "simd-lstm", "relaxedsimd-lstm"]) {
  const name = `tesseract-core-${variant}.wasm.js`;
  copy(join(root, "node_modules", "tesseract.js-core", name), join(output, "ocr", "core", name));
}
copy(join(root, "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int", "eng.traineddata.gz"), join(output, "ocr", "lang", "eng.traineddata.gz"));
copy(join(root, "node_modules", "@tesseract.js-data", "eng", "package.json"), join(output, "ocr", "lang", "package.json"));
copy(join(root, "node_modules", "@tesseract.js-data", "eng", "README.md"), join(output, "ocr", "lang", "README.md"));
// Extension pages cannot load remote fonts. Use the existing CSS fallback fonts.
const htmlPath = join(output, "index.html");
const html = readFileSync(htmlPath, "utf8").replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com" \/>/, "").replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin \/>/, "").replace(/\s*<link\s+href="https:\/\/fonts\.googleapis\.com\/css2\?[^\"]+"\s+rel="stylesheet"\s*\/>/, "");
if (html.includes("fonts.googleapis.com")) throw new Error("Remote font reference was not removed from the extension.");
writeFileSync(htmlPath, html);
const files = {};
function collect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) collect(absolute);
    else if (entry.isFile()) files[relative(output, absolute).replaceAll("\\", "/")] = new Uint8Array(readFileSync(absolute));
  }
}
collect(output);
const archive = join(root, "artifacts", `PDFly-Chrome-Extension-${manifest.version}.zip`);
mkdirSync(dirname(archive), { recursive: true });
writeFileSync(archive, zipSync(files, { level: 6 }));
console.log(`Chrome extension: ${archive}`);

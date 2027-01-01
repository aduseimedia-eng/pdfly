import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/nativePdfPrint.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { openOriginalPdfForPrinting } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`);

function withBrowserMocks(run) {
  const descriptors = Object.fromEntries(["window", "navigator", "URL"].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  try { run(); } finally {
    for (const [name, descriptor] of Object.entries(descriptors)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}

test("opens the exact PDF and keeps it available until its viewer closes", () => withBrowserMocks(() => {
  const original = new Blob(["original PDF bytes"], { type: "application/pdf" });
  const viewer = { closed: false, opener: {} };
  const revoked = [];
  let tick;
  let cleared;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { pdfViewerEnabled: true } });
  globalThis.URL = { createObjectURL: (file) => { assert.equal(file, original); return "blob:original"; }, revokeObjectURL: (url) => revoked.push(url) };
  globalThis.window = { open: (url, target) => { assert.equal(url, "blob:original"); assert.equal(target, "_blank"); return viewer; }, setInterval: (callback) => { tick = callback; return 7; }, clearInterval: (id) => { cleared = id; } };
  openOriginalPdfForPrinting(original);
  assert.equal(viewer.opener, null);
  tick();
  assert.deepEqual(revoked, []);
  viewer.closed = true;
  tick();
  assert.equal(cleared, 7);
  assert.deepEqual(revoked, ["blob:original"]);
}));

test("reports a blocked viewer and releases the temporary URL", () => withBrowserMocks(() => {
  const revoked = [];
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { pdfViewerEnabled: true } });
  globalThis.URL = { createObjectURL: () => "blob:original", revokeObjectURL: (url) => revoked.push(url) };
  globalThis.window = { open: () => null };
  assert.throws(() => openOriginalPdfForPrinting(new Blob()), /blocked the PDF tab/);
  assert.deepEqual(revoked, ["blob:original"]);
}));

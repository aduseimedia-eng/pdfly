import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { unzipSync } from "fflate";
import { PDFDocument, degrees } from "pdf-lib";

const bundled = await build({ entryPoints: ["src/lib/splitPdf.ts"], bundle: true, write: false, platform: "node", format: "esm" });
const { parsePageSelection, splitSelectedPages } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString("base64")}`);

async function sourceFile() {
  const doc = await PDFDocument.create();
  doc.addPage([200, 300]);
  doc.addPage([300, 200]).setRotation(degrees(90));
  doc.addPage([400, 400]);
  return new File([await doc.save()], "sample.pdf", { type: "application/pdf" });
}

test("page ranges are validated, deduplicated, and sorted", () => {
  assert.deepEqual(parsePageSelection("3, 1-2, 3", 3), [1, 2, 3]);
  for (const input of ["", "0", "3-2", "1,,2", "1-4", "2a"]) assert.throws(() => parsePageSelection(input, 3));
});

test("selected pages retain their original dimensions and rotation", async () => {
  const file = await sourceFile();
  const output = await splitSelectedPages(file, [3, 2, 2], false);
  const pdf = await PDFDocument.load(await output.download.arrayBuffer());
  assert.equal(pdf.getPageCount(), 2);
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 300, height: 200 });
  assert.equal(pdf.getPage(0).getRotation().angle, 90);
  assert.deepEqual(pdf.getPage(1).getSize(), { width: 400, height: 400 });
  await assert.rejects(splitSelectedPages(file, [], false));
  await assert.rejects(splitSelectedPages(file, [4], false));
});

test("separate output includes only selected single-page PDFs", async () => {
  const output = await splitSelectedPages(await sourceFile(), [3, 1], true);
  const archive = unzipSync(new Uint8Array(await output.download.arrayBuffer()));
  assert.deepEqual(Object.keys(archive), ["sample-page-01.pdf", "sample-page-03.pdf"]);
  for (const [name, width] of [["sample-page-01.pdf", 200], ["sample-page-03.pdf", 400]]) {
    const pdf = await PDFDocument.load(archive[name]);
    assert.equal(pdf.getPageCount(), 1);
    assert.equal(pdf.getPage(0).getWidth(), width);
  }
  const preview = await PDFDocument.load(await output.preview.arrayBuffer());
  assert.equal(preview.getPageCount(), 2);
});

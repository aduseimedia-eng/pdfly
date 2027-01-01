import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/presentationLayout.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { estimateTextColor, hasUnmappedTextPixels } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`);

function image(color, width = 4, height = 4) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < data.length; index += 4) data.set([...color, 255], index);
  return { width, height, data };
}

test("estimates visible text color from the original and text-free background", () => {
  const background = image([25, 50, 125]);
  const original = image([25, 50, 125]);
  original.data.set([255, 255, 255, 255], 4 * 5);
  original.data.set([255, 255, 255, 255], 4 * 6);
  assert.equal(estimateTextColor(original, background, { x: 0, y: 0, width: 4, height: 4 }), "FFFFFF");
});

test("flags removed visible content outside reconstructed text boxes", () => {
  const original = image([255, 255, 255], 8, 8);
  const background = image([255, 255, 255], 8, 8);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) original.data.set([0, 0, 0, 255], (y * 8 + x) * 4);
  assert.equal(hasUnmappedTextPixels(original, background, [{ x: 0, y: 0, width: 5, height: 5 }]), false);
  assert.equal(hasUnmappedTextPixels(original, background, []), true);
  assert.equal(hasUnmappedTextPixels(original, background, [{ x: -10, y: 0, width: 2, height: 2 }]), true);
});

test("does not mistake an invisible OCR layer for visible editable text", () => {
  const original = image([240, 220, 180]);
  const background = image([240, 220, 180]);
  assert.equal(estimateTextColor(original, background, { x: 0, y: 0, width: 4, height: 4 }), null);
});

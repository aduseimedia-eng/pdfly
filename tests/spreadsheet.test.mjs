import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { unzipSync, strFromU8 } from "fflate";

const bundled = await build({ entryPoints: ["src/lib/spreadsheet.ts"], bundle: true, write: false, platform: "node", format: "esm" });
const { extractPageRows, createWorkbook, columnName } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString("base64")}`);
const item = (text, x, y, width = 20) => ({ text, x, y, width, fontSize: 10 });

test("aligns missing cells with columns found across the page", () => {
  const rows = extractPageRows([
    item("Name", 10, 10), item("Count", 100, 10), item("Total", 200, 10),
    item("Alice", 10, 30), item("$5", 200, 30),
  ]);
  assert.deepEqual(rows, [["Name", "Count", "Total"], ["Alice", "", "$5"]]);
});

test("exports separate worksheet XML with safe literal strings and escaped text", () => {
  const archive = unzipSync(createWorkbook([{ rows: [["<Name>", "", "=2+2"], ["A & B"]] }, { rows: [["Second"]] }]));
  const book = strFromU8(archive["xl/workbook.xml"]);
  const first = strFromU8(archive["xl/worksheets/sheet1.xml"]);
  const second = strFromU8(archive["xl/worksheets/sheet2.xml"]);
  assert.match(book, /name="Page 1"/);
  assert.match(book, /name="Page 2"/);
  assert.match(first, /r="A1" t="inlineStr"[^]*&lt;Name&gt;/);
  assert.match(first, /r="C1" t="inlineStr"[^]*=2\+2/);
  assert.doesNotMatch(first, /<f>/);
  assert.match(first, /A &amp; B/);
  assert.match(second, /Second/);
  assert.equal(columnName(25), "Z");
  assert.equal(columnName(26), "AA");
});

test("exports simple numbers as usable cells while preserving IDs and precision", () => {
  const archive = unzipSync(createWorkbook([{ rows: [["12", "3.50", "00123", "1234567890123456", "=2+2", "-0.00"]] }]));
  const sheet = strFromU8(archive["xl/worksheets/sheet1.xml"]);
  const styles = strFromU8(archive["xl/styles.xml"]);
  assert.match(sheet, /<c r="A1"><v>12<\/v><\/c>/);
  assert.match(sheet, /<c r="B1" s="2"><v>3\.50<\/v><\/c>/);
  assert.match(sheet, /<c r="C1" t="inlineStr">[^]*00123/);
  assert.match(sheet, /<c r="D1" t="inlineStr">[^]*1234567890123456/);
  assert.match(sheet, /<c r="E1" t="inlineStr">[^]*=2\+2/);
  assert.match(sheet, /<c r="F1" t="inlineStr">[^]*-0\.00/);
  assert.match(styles, /formatCode="0\.00"/);
});

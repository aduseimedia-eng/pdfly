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

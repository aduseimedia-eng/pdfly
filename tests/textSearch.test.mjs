import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/textSearch.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { pageText, findTextMatches } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`);

test("finds case-insensitive occurrences across PDF text fragments and lines", () => {
  const text = pageText({ items: [
    { str: "Hel", hasEOL: false }, { str: "lo", hasEOL: true },
    { str: "world HELLO world", hasEOL: false },
  ] });
  assert.equal(text, "Hello world HELLO world");
  assert.deepEqual(findTextMatches(text, "hello world", 2), [
    { page: 2, start: 0, end: 11 }, { page: 2, start: 12, end: 23 },
  ]);
});

test("treats search punctuation literally and supports empty input", () => {
  assert.deepEqual(findTextMatches("a.b a+b a.b", "a.b", 1), [
    { page: 1, start: 0, end: 3 }, { page: 1, start: 8, end: 11 },
  ]);
  assert.deepEqual(findTextMatches("abc", "", 1), []);
});

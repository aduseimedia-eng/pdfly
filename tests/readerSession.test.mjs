import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/readerSession.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { readReaderSession, writeReaderSession, clearReaderSession } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`);

test("reader session remembers the current document and page until cleared", () => {
  const values = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  writeReaderSession({ id: "document-1", page: 7 });
  assert.deepEqual(readReaderSession(), { id: "document-1", page: 7 });
  clearReaderSession();
  assert.equal(readReaderSession(), null);
});

test("invalid and unavailable session storage does not crash the app", () => {
  globalThis.sessionStorage = { getItem: () => '{"id":"document-1","page":0}' };
  assert.equal(readReaderSession(), null);
  globalThis.sessionStorage = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
  assert.equal(readReaderSession(), null);
  assert.doesNotThrow(() => writeReaderSession({ id: "document-1", page: 1 }));
  assert.doesNotThrow(clearReaderSession);
});

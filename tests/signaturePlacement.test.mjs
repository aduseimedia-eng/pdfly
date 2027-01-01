import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({ entryPoints: ["src/lib/signaturePlacement.ts"], bundle: true, write: false, platform: "node", format: "esm" });
const { signatureOrigin } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`);

test("signature remains centered at its chosen PDF coordinate at every page rotation", () => {
  for (const [rotation, expected] of [[0, [80, 90]], [90, [110, 80]], [180, [120, 110]], [270, [90, 120]]]) {
    const origin = signatureOrigin({ x: 100, y: 100, width: 40, height: 20, rotation });
    assert.ok(Math.abs(origin.x - expected[0]) < 1e-8);
    assert.ok(Math.abs(origin.y - expected[1]) < 1e-8);
  }
});
test("rejects invalid coordinates or dimensions", () => {
  for (const position of [{ x: NaN, y: 0, width: 1, height: 1, rotation: 0 }, { x: 0, y: 0, width: 0, height: 1, rotation: 0 }]) assert.throws(() => signatureOrigin(position));
});

import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const temporaryRoot = resolve(tmpdir());
const checkout = mkdtempSync(join(temporaryRoot, "pdfly-publish-"));
const git = (...args) => {
  const result = spawnSync("git", args, { cwd: root, stdio: "inherit" });
  if (result.status !== 0) throw new Error(`Git failed (${args[0]}).`);
};
try {
  git("clone", "--quiet", "--single-branch", "--branch", "pdfly-pages", "--", "https://github.com/aduseimedia-eng/pdfly.git", checkout);
  git("-C", checkout, "rm", "-r", "-q", "--ignore-unmatch", "--", ".");
  cpSync(join(root, "dist"), checkout, { recursive: true });
  writeFileSync(join(checkout, ".nojekyll"), "");
  git("-C", checkout, "add", "-A");
  const diff = spawnSync("git", ["-C", checkout, "diff", "--cached", "--quiet"]);
  if (diff.status === 0) {
    console.log("The published branch already matches this build.");
  } else if (diff.status === 1) {
    git("-C", checkout, "commit", "-q", "-m", "Publish PDFly website");
    git("-C", checkout, "push", "origin", "pdfly-pages");
    console.log("Published PDFly to the GitHub Pages branch.");
  } else throw new Error("Could not check the publication changes.");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  const expectedPrefix = join(temporaryRoot, "pdfly-publish-");
  if (resolve(checkout).startsWith(expectedPrefix) && dirname(resolve(checkout)) + sep === temporaryRoot + sep) {
    rmSync(checkout, { recursive: true, force: true });
  }
}

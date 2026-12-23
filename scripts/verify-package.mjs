// Verify the archive a consumer receives, including subpaths and declarations.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-package-"));
try {
  const result = JSON.parse(execFileSync("pnpm", ["pack", "--json", "--pack-destination", dir], { encoding: "utf8" }));
  const root = path.join(dir, "node_modules", "vayu");
  fs.mkdirSync(root, { recursive: true });
  execFileSync("tar", ["-xzf", path.resolve(dir, result.filename), "--strip-components", "1", "-C", root]);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const ts = path.dirname(require.resolve("typescript/package.json"));
  fs.symlinkSync(ts, path.join(dir, "node_modules", "typescript"), "dir");
  const catalog = await import(pathToFileURL(path.join(root, "dist/icons/catalog.js")));
  const entries = Object.entries(pkg.exports).flatMap(([name, entry]) => name.includes("*")
    ? catalog.IconsManifest.map(pack => [name.replace("*", pack.id), { types: entry.types.replace("*", pack.id), default: entry.default.replace("*", pack.id) }])
    : [[name, entry]]);
  assert.ok(entries.length >= catalog.IconsManifest.length + 20, "icon subpaths expanded");
  for (const [name, entry] of entries) {
    if (typeof entry === "string") {
      assert.ok(fs.existsSync(path.join(root, entry)), name);
      continue;
    }
    assert.ok(fs.existsSync(path.join(root, entry.types)), entry.types);
    const module = await import(pathToFileURL(path.join(root, entry.default)));
    if (name === ".") assert.equal(module.VERSION, pkg.version);
  }
  const cli = path.join(root, pkg.bin["vayu"]);
  const version = execFileSync(process.execPath, [cli, "--version"], { cwd: dir, encoding: "utf8" });
  assert.equal(version.trim(), "vayu " + pkg.version);
  fs.copyFileSync("tests/types.ts", path.join(dir, "consumer.mts"));
  execFileSync(process.execPath, [path.join(ts, "bin", "tsc"), "--strict", "--noEmit",
    "--target", "ES2022", "--module", "NodeNext", "consumer.mts"], { cwd: dir, stdio: "inherit" });
  console.log("Verified", result.filename, "including exports, CLI and TypeScript consumer");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

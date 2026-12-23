// Per-subpath Brotli budgets. Each entry re-exports one public module (the
// worst case for that subpath), plus one "tree-shake" probe that imports a
// single function from the all-in-one main entry. A feature that stops being
// tree-shakeable shows up as the probe growing.
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
// [label, source, Brotli budget in bytes]
const probes = [
  ["probe: signal() from main entry", `import { signal } from "${dist}/index.js"; console.log(signal(1)());`, 1100],
  ["probe: createApp+h from main entry", `import { createApp, h } from "${dist}/index.js"; createApp(() => h("p", null, "x")).mount(document.body);`, 4500],
  ["vayu/reactive", `export * from "${dist}/reactive.js";`, 2000],
  ["vayu/dom", `export * from "${dist}/dom.js";`, 9100],
  ["vayu/router", `export * from "${dist}/router.js";`, 7600],
  ["vayu/store", `export * from "${dist}/store.js";`, 2500],
  ["vayu/data", `export * from "${dist}/data.js";`, 3750],
  ["vayu/forms", `export * from "${dist}/forms.js";`, 4600],
  ["vayu/hooks", `export * from "${dist}/hooks.js";`, 1750],
];
const budgetScale = Number(process.env.VAYU_SUBPATH_BUDGET_SCALE ?? 1);
const report = process.argv.includes("--report");
let failed = false;
for (const [label, contents, budget] of probes) {
  const result = await build({
    stdin: { contents, resolveDir: root, loader: "js" },
    bundle: true, minify: true, format: "esm", platform: "browser", write: false,
    conditions: ["browser", "production"], define: { "process.env.NODE_ENV": '"production"' },
    external: ["node:*", "typescript"], logLevel: "silent",
  });
  const code = result.outputFiles[0].contents;
  const brotli = zlib.brotliCompressSync(code, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  const limit = Math.round(budget * budgetScale);
  const over = brotli > limit;
  console.log(`${label.padEnd(38)} ${String(brotli).padStart(6)} B brotli  (budget ${limit})${over ? "  OVER" : ""}`);
  if (over && !report) failed = true;
}
if (failed) { console.error("SUBPATH BUDGET FAILED"); process.exitCode = 1; }

// Full benchmark: bundle sizes + happy-dom row operations for
// Vayu UI vs Lithe / React / Solid / Vue / Svelte (exact versions from bench/package.json).
// Writes bench/results.json and bench/results.md.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { buildAll } from "./build.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const benchPkg = JSON.parse(fs.readFileSync(path.join(root, "bench/package.json"), "utf8"));
const versions = {
  vayu: pkg.version,
  react: benchPkg.devDependencies.react,
  solid: benchPkg.devDependencies["solid-js"],
  lithe: benchPkg.devDependencies["@oarkflow/lithe"],
  vue: benchPkg.devDependencies.vue,
  svelte: benchPkg.devDependencies.svelte,
};

const sizes = await buildAll();
const frameworks = ["vayu", "lithe", "solid", "svelte", "vue", "react"];
const ops = {};
for (const name of frameworks) {
  const run = spawnSync("node", [path.join(root, "bench/run-one.mjs"), name],
    { encoding: "utf8", timeout: 180000 });
  if (run.status !== 0) {
    console.error(`${name} benchmark failed:\n${run.stderr || run.stdout}`);
    ops[name] = null;
    continue;
  }
  ops[name] = JSON.parse(run.stdout.trim().split("\n").pop()).results;
}

const date = new Date().toISOString().slice(0, 10);
const machine = `${os.cpus()[0]?.model || "unknown CPU"} x${os.cpus().length}, Node ${process.version}, happy-dom ${pkg.devDependencies["happy-dom"]}`;
const table = (headers, rows) =>
  `| ${headers.join(" | ")} |\n| ${headers.map(() => "---").join(" | ")} |\n` +
  rows.map((r) => `| ${r.join(" | ")} |`).join("\n");

let md = `# Benchmark results\n\nMeasured ${date} on ${machine}.\n\n`;
md += `Versions: Vayu UI ${versions.vayu}, Lithe ${versions.lithe}, React ${versions.react}, Solid ${versions.solid} (+ @solidjs/web ${benchPkg.devDependencies["@solidjs/web"]}), Vue ${versions.vue}, Svelte ${versions.svelte}. Bundled with esbuild ${pkg.devDependencies.esbuild}, minified, production.\n\n`;
md += `Methodology: identical rows app (buttons + keyed table) per framework. Vayu and Svelte compiled from TSX/.svelte source; Vayu enables keyed For reuseItems so same-key object replacements retain row DOM; Lithe uses its native keyed For controller and signal API; React and Vue via their runtime h()/createElement; Solid via @solidjs/h hyperscript (no Solid JSX babel plugin in this bench, which may disadvantage Solid). Update replaces every 10th row object with a new object (same id).\n\n`;
md += `**Caveat:** DOM operations ran in happy-dom, not a real browser. ` +
  `Treat timings as directional; background machine load and DOM emulation affect them. ` +
  `Bundle sizes are for these exact package versions and build settings. For a browser verdict run ` +
  `\`bench/browser.html\` in Chrome on dedicated hardware (js-framework-benchmark style).\n\n`;
md += `## Counter app bundle size\n\n` + table(
  ["Framework", "Raw", "Gzip", "Brotli"],
  frameworks.map((n) => {
    const s = sizes[n + "-counter"];
    return [`${n} ${versions[n]}`, `${s.raw} B`, `${s.gzip} B`, `${s.brotli} B`];
  })) + "\n\n";
md += `## Rows app bundle size (1,000-row table workload)\n\n` + table(
  ["Framework", "Raw", "Gzip", "Brotli"],
  frameworks.map((n) => {
    const s = sizes[n];
    return [`${n} ${versions[n]}`, `${s.raw} B`, `${s.gzip} B`, `${s.brotli} B`];
  })) + "\n\n";
md += `## Row operations, median ms (happy-dom, lower is better)\n\n` + table(
  ["Framework", "Create 1k", "Update 10th", "Swap", "Select", "Clear", "Create 10k"],
  frameworks.map((n) => {
    const r = ops[n];
    if (!r) return [`${n} ${versions[n]}`, "failed", "", "", "", "", ""];
    return [`${n} ${versions[n]}`, r.create1000, r.update, r.swap, r.select, r.clear, r.create10000];
  })) + "\n";

fs.writeFileSync(path.join(root, "bench/results.md"), md);
fs.writeFileSync(path.join(root, "bench/results.json"),
  JSON.stringify({ date, machine, versions, sizes, ops }, null, 2));
console.log(md);

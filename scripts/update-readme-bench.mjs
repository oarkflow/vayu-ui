// Regenerate the README comparison table from bench/results.json so the
// published numbers can never drift from the last `pnpm bench` run.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const results = JSON.parse(fs.readFileSync(root + "bench/results.json", "utf8"));
const readme = fs.readFileSync(root + "README.md", "utf8");
const order = ["vayu", "solid", "svelte", "vue", "react"];
const label = n => n === "vayu" ? `Vayu ${results.versions.vayu}` : `${n[0].toUpperCase() + n.slice(1)} ${results.versions[n]}`;
const b = n => `${results.sizes[n].brotli.toLocaleString("en-US")} B`;
const bold = (n, v) => (n === "vayu" ? `**${v}**` : v);
const row = (title, suffix) => `| ${title} | ${order.map(n => bold(n, b(n + suffix))).join(" | ")} |`;
const table = [
  `| | ${order.map(label).join(" | ")} |`,
  `| --- | ${order.map(() => "---").join(" | ")} |`,
  row("Counter app, Brotli", "-counter"),
  row("Rows app, Brotli", ""),
  `| Virtual DOM | No | No | No | Yes | Yes |`,
  `| Component re-renders | Never | Never | Never | Yes | Yes |`,
  `| Runtime dependencies | 0 | 0 | 0 | 0 | 0 |`,
  "",
  `Measured ${results.date} (${results.machine}); see [methodology and row-operation timings](bench/results.md).`,
  `Regenerate with \`pnpm bench && pnpm bench:readme\`.`,
].join("\n");
const next = readme.replace(/<!-- bench:start -->[\s\S]*<!-- bench:end -->/, `<!-- bench:start -->\n${table}\n<!-- bench:end -->`);
if (!next.includes("bench:start")) throw new Error("README markers missing");
if (process.argv.includes("--check")) {
  if (next !== readme) { console.error("README benchmark table is stale; run pnpm bench:readme"); process.exit(1); }
} else fs.writeFileSync(root + "README.md", next);

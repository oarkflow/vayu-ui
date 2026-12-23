// Drive bench/browser.html in a real browser for every framework and write
// bench/browser-results.md. BROWSER=chromium|firefox|webkit, CHROME_BIN optional.
// Treat numbers as relative: run on idle, dedicated hardware.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit } from "playwright-core";
import { buildAll } from "./build.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await buildAll();
const types = { ".html": "text/html", ".js": "text/javascript" };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(0, "127.0.0.1");
await new Promise(resolve => server.once("listening", resolve));
const origin = "http://127.0.0.1:" + server.address().port;

const name = process.env.BROWSER || "chromium";
const engine = { chromium, firefox, webkit }[name];
const executablePath = name === "chromium" ? (process.env.CHROME_BIN || (process.platform === "darwin" && !process.env.CI
  ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined)) : undefined;
const browser = await engine.launch({ headless: true, executablePath });
const frameworks = ["vayu", "lithe", "solid", "svelte", "vue", "react"];
const rounds = Number(process.env.BENCH_RUNS ?? 3);
const results = {};
try {
  for (const fw of frameworks) {
    const runs = [];
    for (let i = 0; i < rounds; i++) {
      const page = await browser.newPage();
      await page.goto(origin + "/bench/browser.html");
      await page.selectOption("#fw", fw);
      await page.click("#load");
      await page.waitForFunction(() => !document.getElementById("run-all").disabled);
      await page.click("#run-all");
      await page.waitForFunction(() => document.getElementById("out").textContent.includes("create 10,000"), null, { timeout: 120000 });
      const text = await page.textContent("#out");
      const row = {};
      // "dom" is click-to-last-DOM-mutation time; "paint" is click-to-second-frame and is
      // quantized by the display refresh rate, so ratios use dom time.
      for (const m of text.matchAll(/^([a-z0-9 ,]+): ([\d.]+) ms \(median of \d+\); dom ([\d.]+) ms/gm)) row[m[1]] = Number(m[3]);
      runs.push(row);
      await page.close();
    }
    // Median across fresh page loads to dampen JIT warm-up and GC noise.
    results[fw] = Object.fromEntries(Object.keys(runs[0]).map(k => [k, runs.map(r => r[k]).sort((a, b) => a - b)[Math.floor(runs.length / 2)]]));
  }
} finally { await browser.close(); server.close(); }

const ops = Object.keys(results.vayu);
const md = [
  `# Real-browser benchmark (${name} ${browser.version?.() ?? ""})`.trim(),
  "", `Measured ${new Date().toISOString().slice(0, 10)} on ${process.platform}/${process.arch}, Node ${process.version}; median of ${rounds} fresh page loads, click-to-last-DOM-mutation time per operation (frame-quantized paint time is shown in the page UI). Lower is better.`,
  "", `| Framework | ${ops.join(" | ")} |`, `| --- | ${ops.map(() => "---").join(" | ")} |`,
  ...frameworks.map(fw => `| ${fw} | ${ops.map(op => results[fw][op]?.toFixed(1)).join(" | ")} |`), "",
].join("\n");
fs.writeFileSync(path.join(root, "bench", `browser-results.${name}.md`), md);
fs.writeFileSync(path.join(root, "bench", `browser-results.${name}.json`), JSON.stringify(results, null, 2));
console.log(md);

// Optional regression gate: fail if Vayu is slower than the best of the
// reference frameworks by more than BENCH_MAX_RATIO on any operation.
const ratio = Number(process.env.BENCH_MAX_RATIO ?? 0);
if (ratio > 0) {
  const bad = ops.filter(op => results.vayu[op] > ratio * Math.min(...frameworks.filter(f => f !== "vayu").map(f => results[f][op])));
  if (bad.length) { console.error(`Vayu slower than ${ratio}x the fastest framework on: ${bad.join(", ")}`); process.exitCode = 1; }
}

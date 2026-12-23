// Exercise the actual playground output with Chrome's headless CLI.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { chromium, firefox, webkit, devices } from "playwright-core";
import { buildApp, previewServer } from "../dist/cli.js";

const require = createRequire(import.meta.url);

async function exercise() {
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const find = async selector => {
    for (let i = 0; i < 150; i++) {
      const node = document.querySelector(selector);
      if (node) return node;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw Error("Missing " + selector);
  };
  const count = await find("main button");
  for (let i = 0; i < 5; i++) count.click();
  check(count.textContent.includes("Double: 10"), count.textContent);
  check(document.body.textContent.includes("Show works"), "conditional rendering");
  (await find('header a[href="/router"]')).click();
  (await find('main a[href="/router/users/42"]')).click();
  check(location.pathname === "/router/users/42", "nested history route");
  check(document.querySelector("main p").textContent.includes("42"), "route parameter");
  (await find('header a[href="/forms"]')).click();
  const form = await find("main form");
  form.requestSubmit();
  await new Promise(resolve => setTimeout(resolve, 50));
  check(form.textContent.includes("Name is required"), "form validation");
  (await find('header a[href="/icons"]')).click();
  const svg = await find("[data-icon-grid] svg");
  check(svg.namespaceURI === "http://www.w3.org/2000/svg" && svg.getBBox().width > 0, "visible SVG");
  const search = await find('input[aria-label="Search common icons"]');
  search.value = "FiHeart";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  const github = await find('[data-icon-grid] button[title="FiHeart"]');
  github.click();
  check([...document.querySelectorAll("pre code")].at(-1).textContent.includes("FiHeart"), "pack selection");
  const slider = await find('input[type="range"]');
  slider.value = "42";
  slider.dispatchEvent(new Event("input", { bubbles: true }));
  check(github.querySelector("svg").getAttribute("width") === "42", "reactive icon size");
  (await find('header a[href="/"]')).click();
  check((await find("main button")).textContent.includes("Count: 0"), "route remount");
  document.documentElement.dataset.smoke ??= "passed";
}

// BROWSER=chromium|firefox|webkit (default chromium). DEVICE="iPhone 13" | "Pixel 7" emulates a phone
// (use webkit for iPhone, chromium for Pixel). CHROME_BIN points the
// chromium run at an installed Chrome; otherwise Playwright's own build is used
// (install with `pnpm exec playwright-core install chromium firefox webkit`).
const name = process.env.BROWSER || "chromium";
const engine = { chromium, firefox, webkit }[name];
if (!engine) throw new Error("Unknown BROWSER " + name);
const executablePath = name === "chromium" ? (process.env.CHROME_BIN || (process.platform === "darwin" && !process.env.CI
  ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined)) : undefined;
const axeSource = await fs.readFile(require.resolve("axe-core/axe.min.js"), "utf8");
// Routes scanned for WCAG A/AA violations. Only serious/critical fail the run.
const AXE_ROUTES = ["/", "/ui", "/kit", "/forms", "/router"];

const playground = path.resolve("playground");
const root = await fs.mkdtemp(path.join(os.tmpdir(), "vayu-browser-"));
const a11yFailures = [];
const browser = await engine.launch({ headless: true, executablePath });
try {
  for (const bundle of [false, true]) {
    const outDir = await buildApp({ root: playground, outDir: path.join(playground, ".smoke-dist"), bundle, hydrate: true });
    const html = await fs.readFile(path.join(outDir, "index.html"), "utf8");
    if (bundle) {
      assert.match(html, /assets\/main-[\w-]+\.js/);
      assert.ok((await fs.readdir(path.join(outDir, "assets"))).some(file => /^forms-.*\.js$/.test(file)));
    }
    const preview = await previewServer({ root: playground, outDir, port: 0 });
    const origin = "http://127.0.0.1:" + preview.server.address().port;
    const context = await browser.newContext(process.env.DEVICE ? devices[process.env.DEVICE] : {});
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(String(error)));
    try {
      await page.goto(origin + "/");
      await page.evaluate(exercise);
      assert.deepEqual(errors, [], "uncaught page errors");
      console.log(name, "passed", bundle ? "split bundle" : "native ESM");
      if (bundle) {
        for (const route of AXE_ROUTES) {
          await page.goto(origin + route);
          await page.waitForSelector("main", { timeout: 5000 });
          await page.addScriptTag({ content: axeSource });
          const violations = await page.evaluate(async () => (await window.axe.run(document, {
            runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          })).violations.map(v => ({ id: v.id, impact: v.impact, count: v.nodes.length, sample: v.nodes[0]?.target.join(" ") })));
          const blocking = violations.filter(v => v.impact === "critical" || v.impact === "serious");
          for (const v of violations) console.log("  axe", route, v.impact, v.id, "x" + v.count, v.sample);
          for (const v of blocking) a11yFailures.push(route + " " + v.id + " " + v.sample);
        }
        // Data components in a real layout engine: sorting, paging, windowing, drawer.
        await page.goto(origin + "/kit");
        await page.getByRole("tab", { name: "Data" }).click();
        const cells = () => page.locator("table tbody tr td:first-child").allTextContents();
        assert.equal((await cells()).length, 5, "DataTable page size");
        await page.getByRole("button", { name: /^Score/ }).click();
        await page.waitForSelector("th[aria-sort=ascending]");
        const ascending = await page.locator("table tbody tr td:last-child").allTextContents();
        assert.deepEqual(ascending, [...ascending].sort((a, b) => a - b), "sorted ascending");
        assert.equal(await page.locator("th[aria-sort=ascending]").count(), 1);
        const tableNav = page.locator('[data-component="DataTable"][data-slot="container"] nav');
        await tableNav.getByRole("button", { name: "Next page" }).click();
        assert.equal(await tableNav.locator('[aria-current="page"]').textContent(), "2");
        const windowed = await page.locator('[data-component="VirtualList"][data-slot="item"]').count();
        assert.ok(windowed > 3 && windowed < 40, "virtual list renders a window, got " + windowed);
        await page.evaluate(() => { const el = document.querySelector('[data-component="VirtualList"][data-slot="root"]'); el.scrollTop = 32 * 10000; });
        await page.waitForSelector('[data-component="VirtualList"][data-slot="item"]:has-text("Row 10001")');
        // Measured heights: rows must tile exactly (each top = previous top + previous real height).
        const tiles = () => page.evaluate(() => {
          const rows = [...document.querySelectorAll('[aria-label="Posts"] [data-slot="item"]')]
            .map(el => ({ i: +el.dataset.index, top: parseFloat(el.style.top), h: el.getBoundingClientRect().height }))
            .sort((a, b) => a.i - b.i);
          const gaps = rows.slice(1).map((r, k) => Math.abs(r.top - (rows[k].top + rows[k].h)));
          return { count: rows.length, maxGap: Math.max(0, ...gaps), distinct: new Set(rows.map(r => Math.round(r.h))).size };
        });
        await page.waitForFunction(() => document.querySelectorAll('[aria-label="Posts"] [data-slot="item"]').length > 3);
        let t = await tiles();
        assert.ok(t.distinct > 1, "rows really have different heights");
        assert.ok(t.maxGap < 1.5, "initial rows tile, max gap " + t.maxGap);
        for (const target of [1500, 40000, 123456]) {
          await page.evaluate(y => { document.querySelector('[aria-label="Posts"]').scrollTop = y; }, target);
          await page.waitForTimeout(150);
          t = await tiles();
          assert.ok(t.count > 0 && t.count < 40 && t.maxGap < 1.5, `after scrolling to ${target}: ${JSON.stringify(t)}`);
        }
        await page.getByRole("button", { name: "Open drawer" }).click();
        const drawer = page.getByRole("dialog");
        await drawer.waitFor();
        assert.equal(await drawer.getAttribute("data-side"), "right");
        const box = await drawer.boundingBox();
        const viewport = page.viewportSize();
        assert.ok(box && box.x + box.width >= viewport.width - 1 && box.height >= viewport.height - 1, "drawer docks to the right edge");
        await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
        await page.addScriptTag({ content: axeSource });
        const dataViolations = await page.evaluate(async () => (await window.axe.run(document, {
          runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] })).violations.map(v => ({ id: v.id, impact: v.impact, sample: v.nodes[0]?.target.join(" ") })));
        for (const v of dataViolations) { console.log("  axe /kit#data", v.impact, v.id, v.sample); if (v.impact === "critical" || v.impact === "serious") a11yFailures.push("/kit data " + v.id + " " + v.sample); }
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor({ state: "detached" });
        assert.deepEqual(a11yFailures, [], "serious accessibility violations");
        console.log(name, "axe scan passed", AXE_ROUTES.join(" "));
      }
    } finally { await context.close(); preview.close(); }
  }
} finally {
  await browser.close();
  await fs.rm(path.join(playground, ".smoke-dist"), { force: true, recursive: true });
  await fs.rm(root, { force: true, recursive: true, maxRetries: 3 });
}

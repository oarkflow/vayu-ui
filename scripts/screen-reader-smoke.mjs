// Screen-reader checks that run in real browser engines.
//
// A virtual screen reader (@guidepup/virtual-screen-reader: ACCNAME / CORE-AAM /
// HTML-AAM based) walks the real playground DOM in Chromium, Firefox or WebKit and
// we assert on the phrases it would speak. Focus management is asserted on the
// live page. This is NOT a substitute for a real screen reader: see
// scripts/screen-reader-real.mjs (VoiceOver / NVDA) and docs/accessibility.md.
//
//   BROWSER=chromium|firefox|webkit  DEVICE="iPhone 13"  node scripts/screen-reader-smoke.mjs
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { build } from "esbuild";
import { chromium, firefox, webkit, devices } from "playwright-core";
import { buildApp, previewServer } from "../dist/cli.js";

const name = process.env.BROWSER || "chromium";
const engine = { chromium, firefox, webkit }[name];
const executablePath = name === "chromium" ? (process.env.CHROME_BIN || (process.platform === "darwin" && !process.env.CI
  ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined)) : undefined;
const reader = (await build({
  stdin: { contents: 'import { virtual } from "@guidepup/virtual-screen-reader/browser.js"; window.__virtual = virtual;', resolveDir: process.cwd() },
  bundle: true, write: false, format: "iife", platform: "browser",
})).outputFiles[0].text;

const playground = path.resolve("playground");
const outDir = await buildApp({ root: playground, outDir: path.join(playground, ".sr-dist"), bundle: true, hydrate: true });
const preview = await previewServer({ root: playground, outDir, port: 0 });
const browser = await engine.launch({ headless: true, executablePath });
const failures = [];
try {
  const context = await browser.newContext(process.env.DEVICE ? devices[process.env.DEVICE] : {});
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:" + preview.server.address().port + "/kit");
  await page.waitForSelector("main");
  await page.getByRole("tab", { name: "Data" }).click();
  await page.waitForSelector("table");
  await page.addScriptTag({ content: reader });

  /** Start the virtual reader inside `selector`, press "next" `steps` times, return what it said. */
  const listen = (selector, steps) => page.evaluate(async ({ selector, steps }) => {
    const v = window.__virtual;
    await v.start({ container: document.querySelector(selector) });
    for (let i = 0; i < steps; i++) await v.next();
    const log = await v.spokenPhraseLog();
    await v.stop();
    return log;
  }, { selector, steps });
  const check = async (label, fn) => {
    try { await fn(); console.log("  ok  ", label); }
    catch (error) { failures.push(label); console.log("  FAIL", label, "\n      ", String(error.message).split("\n").slice(0, 6).join("\n       ")); }
  };
  const has = (log, phrase) => assert.ok(log.some(line => (phrase instanceof RegExp ? phrase.test(line) : line === phrase)),
    `expected "${phrase}" in:\n${log.join("\n")}`);
  const lacks = (log, phrase) => assert.ok(!log.some(line => line === phrase), `unexpected "${phrase}" in:\n${log.join("\n")}`);

  const tableBox = '[data-component="DataTable"][data-slot="container"]';

  await check("Pagination: named navigation, disabled Previous, current page, glyphs not spoken", async () => {
    const log = await listen(`${tableBox} nav`, 40);
    has(log, "navigation, Pagination");
    has(log, "button, Previous page, disabled");
    has(log, "button, Page 1, current page");
    has(log, /^button, Page 2$/);
    has(log, "button, Next page");
    lacks(log, "‹"); lacks(log, "›");
  });

  await check("Pagination: moving to page 2 announces the new current page", async () => {
    await page.locator(`${tableBox} nav`).getByRole("button", { name: "Next page" }).click();
    const log = await listen(`${tableBox} nav`, 40);
    has(log, "button, Page 2, current page");
    has(log, "button, Previous page");
    lacks(log, "button, Previous page, disabled");
  });

  await check("DataTable: caption, column headers and sort state", async () => {
    const before = await listen(`${tableBox} table`, 30);
    has(before, "table, People");
    has(before, "caption, People");
    has(before, /^columnheader, Name/);
    has(before, /^columnheader, Score, no defined sort order$/);
    await page.getByRole("button", { name: /^Score/ }).click();
    await page.waitForSelector("th[aria-sort=ascending]");
    const after = await listen(`${tableBox} table`, 40);
    has(after, "columnheader, Score, sorted in ascending order");
    await page.getByRole("button", { name: /^Score/ }).click();
    await page.waitForSelector("th[aria-sort=descending]");
    has(await listen(`${tableBox} table`, 40), "columnheader, Score, sorted in descending order");
  });

  await check("DataTable: sort icon is hidden from the accessible name", async () => {
    const name = await page.evaluate(() => document.querySelector('th [data-slot="sort"]').textContent);
    assert.match(name, /[▲▼↕]/, "icon exists visually");
    const log = await listen(`${tableBox} table`, 30);
    assert.ok(!log.some(l => /[▲▼↕]/.test(l)), "icon never spoken");
  });

  await check("VirtualList: list name, item position and set size (fixed heights)", async () => {
    const log = await listen('[aria-label="Long list"]', 3);
    has(log, "list, Long list");
    has(log, "listitem, level 1, position 1, set size 20000");
    has(log, "Row 1");
  });

  await check("VirtualList: after jumping 5,000 rows the reader reports the true position (measured heights)", async () => {
    await page.evaluate(() => document.querySelector('[aria-label="Posts"]').scrollToIndex(2500));
    await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="Posts"] [data-slot="item"]')].some(e => e.dataset.index === "2500"));
    const log = await listen('[aria-label="Posts"]', 60);
    has(log, /^listitem, level 1, position 2501, set size 5000$/);
    assert.ok(log.some(l => l.startsWith("Post 2501:")), "row content matches its position");
  });

  await check("Tabs: tablist, selected tab and its panel", async () => {
    const log = await listen('[role="tablist"]', 6);
    has(log, /^tablist/);
    assert.ok(log.some(l => /^tab, Data, selected/.test(l)), `selected tab announced:\n${log.join("\n")}`);
  });

  await check("Drawer: dialog announced as modal with its title; background unreachable; focus managed", async () => {
    const trigger = page.getByRole("button", { name: "Open drawer" });
    await trigger.click();
    await page.getByRole("dialog").waitFor();
    await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
    const log = await listen('[role="dialog"]', 6);
    has(log, "dialog, Filters, modal");
    has(log, "heading, Filters, level 2");
    has(log, "button, Done");
    const outside = await page.evaluate(async () => {
      const v = window.__virtual;
      await v.start({ container: document.body });
      for (let i = 0; i < 6; i++) await v.next();
      const spoken = await v.spokenPhraseLog(); await v.stop(); return spoken;
    });
    assert.ok(!outside.some(l => /Styled kit|Playground|^button, Reset/.test(l)), `page content leaked behind the modal:\n${outside.join("\n")}`);
    assert.equal(await page.evaluate(() => !!document.querySelector('[role="dialog"]')?.contains(document.activeElement)), true, "focus moved into the dialog");
    for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => !!document.querySelector('[role="dialog"]')?.contains(document.activeElement)), true, "Tab cannot leave the dialog");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Open drawer", "focus returns to the trigger");
  });

  await check("Form errors are tied to their fields (name, description, invalid state)", async () => {
    await page.goto(page.url().replace(/\/kit.*/, "/forms"));
    await page.waitForSelector("main form");
    await page.locator("main form").evaluate(form => form.requestSubmit());
    await page.waitForSelector("text=Name is required");
    await page.addScriptTag({ content: reader });
    const log = await listen("main form", 30);
    assert.ok(log.some(l => /Name is required/.test(l)), `error text reachable:\n${log.join("\n")}`);
    assert.ok(log.some(l => /invalid/i.test(l)), `field marked invalid:\n${log.join("\n")}`);
  });
} finally {
  await browser.close();
  preview.close();
  await fs.rm(path.join(playground, ".sr-dist"), { force: true, recursive: true });
}
if (failures.length) { console.error(`\n${failures.length} screen-reader check(s) failed in ${name}`); process.exitCode = 1; }
else console.log(`\n${name}: screen-reader checks passed`);

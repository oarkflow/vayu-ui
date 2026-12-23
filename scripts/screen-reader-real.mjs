// Drive a REAL screen reader (VoiceOver on macOS, NVDA on Windows, Orca on Linux)
// through the playground with Guidepup and assert on what it actually speaks.
//
// This takes over the machine: it starts the screen reader (audio output!), moves
// focus and sends keystrokes, so run it on a machine or CI runner you are not using.
// One-time setup (changes OS accessibility settings, asks for an admin password):
//
//   macOS:    npx @guidepup/setup
//   Windows:  install NVDA (the guidepup/setup-action does it on GitHub runners)
//
// Then:  pnpm test:sr:real          (SR_REPORT=1 prints transcripts and never fails)
//
// Expectations are deliberately loose keyword matches: each screen reader words
// roles and states differently ("button" vs "push button", "current page" vs "selected").
// The transcript is always printed so a human can review the exact speech.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { screenReader } from "@guidepup/guidepup";
import { chromium } from "playwright-core";
import { buildApp, previewServer } from "../dist/cli.js";

const report = !!process.env.SR_REPORT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const playground = path.resolve("playground");
const outDir = await buildApp({ root: playground, outDir: path.join(playground, ".sr-real-dist"), bundle: true, hydrate: true });
const preview = await previewServer({ root: playground, outDir, port: 0 });
const origin = "http://127.0.0.1:" + preview.server.address().port;

// Real screen readers attach to a visible browser window.
const browser = await chromium.launch({
  headless: false,
  channel: process.env.CHROME_BIN ? undefined : "chrome",
  executablePath: process.env.CHROME_BIN,
});
const failures = [];
const summary = [];
try {
  const page = await (await browser.newContext()).newPage();
  await page.goto(origin + "/kit");
  await page.waitForSelector("main");
  await page.getByRole("tab", { name: "Data" }).click();
  await page.waitForSelector("table");
  await page.bringToFront();

  await screenReader.start({ capture: "initial" });
  await sleep(1500);

  /** Focus an element, let the screen reader speak, return everything spoken since. */
  const hear = async (focus, then) => {
    await screenReader.clearSpokenPhraseLog();
    await focus();
    if (then) await then();
    await sleep(1200);
    return (await screenReader.spokenPhraseLog()).join(" | ");
  };
  const scenario = async (name, spoken, expectations) => {
    const text = await spoken();
    summary.push(`── ${name}\n   ${text}`);
    const missing = expectations.filter(rx => !rx.test(text));
    if (missing.length) failures.push(`${name}: did not hear ${missing.join(", ")}`);
  };
  const tableNav = '[data-component="DataTable"][data-slot="container"] nav';

  await scenario("Pagination: focus Next page", () => hear(() => page.locator(`${tableNav} [data-slot="next"]`).focus()),
    [/next page/i, /button/i]);
  await scenario("Pagination: focus current page", () => hear(() => page.locator(`${tableNav} [aria-current="page"]`).focus()),
    [/page 1/i, /current|selected/i]);
  await scenario("DataTable: focus sortable header, then activate", () => hear(
    () => page.getByRole("button", { name: /^Score/ }).focus(), () => screenReader.press("Enter")),
  [/score/i, /ascending/i]);
  await scenario("Drawer: open with the keyboard", () => hear(
    () => page.getByRole("button", { name: "Open drawer" }).focus(), () => screenReader.press("Enter")),
  [/filters/i, /dialog/i]);
  await scenario("Drawer: Escape returns to the trigger", () => hear(() => screenReader.press("Escape")), [/open drawer/i]);
  await scenario("VirtualList: focus the list", () => hear(() => page.locator('[aria-label="Long list"]').focus()), [/long list/i, /list/i]);
  await scenario("Form: invalid field", async () => {
    await page.goto(origin + "/forms");
    await page.waitForSelector("main form");
    await page.locator("main form").evaluate(f => f.requestSubmit());
    await page.waitForSelector("text=Name is required");
    await page.bringToFront();
    return hear(() => page.getByPlaceholder("Ada").focus());
  }, [/name/i, /invalid|required|error/i]);
} finally {
  await screenReader.stop().catch(() => {});
  await browser.close();
  preview.close();
  await fs.rm(path.join(playground, ".sr-real-dist"), { force: true, recursive: true });
}
console.log(`\nScreen reader transcripts (${process.platform}):\n` + summary.join("\n"));
if (failures.length && !report) {
  console.error("\nFAILED:\n - " + failures.join("\n - "));
  process.exitCode = 1;
} else if (failures.length) console.log("\n(report mode) expectations not met:\n - " + failures.join("\n - "));
else console.log("\nAll expectations met.");

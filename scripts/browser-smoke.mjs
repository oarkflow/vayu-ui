// Exercise the actual playground output with Chrome's headless CLI.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { buildApp, previewServer } from "../dist/cli.js";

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
  const search = await find('input[aria-label="Search icons"]');
  search.value = "FaGithub";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  const github = await find('[data-icon-grid] button[title="Font Awesome 6 · FaGithub"]');
  github.click();
  check(document.querySelector("pre code").textContent.includes("vayu-ui/icons/fa6"), "pack selection");
  const slider = await find('input[type="range"]');
  slider.value = "42";
  slider.dispatchEvent(new Event("input", { bubbles: true }));
  check(github.querySelector("svg").getAttribute("width") === "42", "reactive icon size");
  (await find('header a[href="/"]')).click();
  check((await find("main button")).textContent.includes("Count: 0"), "route remount");
  document.documentElement.dataset.smoke ??= "passed";
}

const chrome = process.env.CHROME_BIN || (process.platform === "darwin"
  ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const root = await fs.mkdtemp(path.join(os.tmpdir(), "vayu-chrome-"));
try {
  for (const bundle of [false, true]) {
    const outDir = await buildApp({ root: path.resolve("playground"), outDir: path.join(root, "dist"), bundle, hydrate: true });
    const page = path.join(outDir, "index.html");
    const html = await fs.readFile(page, "utf8");
    if (bundle) {
      assert.match(html, /assets\/main-[\w-]+\.js/);
      assert.ok((await fs.readdir(path.join(outDir, "assets"))).some(name => /^forms-.*\.js$/.test(name)));
    }
    const harness = `<script type="module">
      const fail = error => document.documentElement.dataset.smoke = String(error);
      window.addEventListener("error", event => fail(event.message));
      window.addEventListener("unhandledrejection", event => fail(event.reason));
      (${exercise})().catch(fail);
    </script>`;
    await fs.writeFile(page, html.replace("</body>", harness + "</body>"));
    const preview = await previewServer({ root, port: 0 });
    try {
      const { stdout } = await promisify(execFile)(chrome, [
        "--headless", "--no-first-run", "--disable-background-networking",
        "--user-data-dir=" + path.join(root, "profile-" + bundle),
        "--virtual-time-budget=12000", "--dump-dom",
        "http://127.0.0.1:" + preview.server.address().port + "/",
      ], { timeout: 30000 });
      assert.ok(stdout.includes('data-smoke="passed"'), stdout.slice(0, 600));
      console.log("Chrome passed", bundle ? "split bundle" : "native ESM");
    } finally { preview.close(); }
  }
} finally {
  await fs.rm(root, { force: true, recursive: true, maxRetries: 3 });
}

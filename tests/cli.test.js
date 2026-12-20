import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { VERSION } from "../dist/index.js";
import { buildApp, createApp, devServer, loadVayuConfig, previewServer, safeJoin } from "../dist/cli.js";

const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
function temp(name) { return fs.mkdtempSync(path.join(os.tmpdir(), `vayu-${name}-`)); }
function request(server, pathname, headers = {}) {
  const address = server.address();
  return new Promise((resolve, reject) => {
    const req = http.get({ host: "127.0.0.1", port: address.port, path: pathname, headers }, res => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on("error", reject);
  });
}

test("CLI version and scaffold dependency follow package.json", async () => {
  assert.equal(VERSION, pkg.version);
  assert.match(fs.readFileSync(new URL("../src/version.ts", import.meta.url), "utf8"), new RegExp(`VERSION = ${JSON.stringify(pkg.version)};`));
  const cli = path.resolve("bin/vayu-ui.js");
  assert.equal(execFileSync(process.execPath, [cli, "--version"], { encoding: "utf8" }).trim(), `vayu-ui ${pkg.version}`);
  const root = temp("scaffold");
  await createApp(root, "demo");
  assert.equal(fs.existsSync(path.join(root, "public/manifest.webmanifest")), false);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).dependencies["vayu-ui"], `^${pkg.version}`);
  fs.writeFileSync(path.join(root, "src/App.tsx"), "keep me\n");
  await assert.rejects(createApp(root, "demo"), /Refusing to overwrite.*--force/);
  assert.equal(fs.readFileSync(path.join(root, "src/App.tsx"), "utf8"), "keep me\n");
  await createApp(root, "demo", { force: true });
  assert.match(fs.readFileSync(path.join(root, "src/App.tsx"), "utf8"), /Hello from Vayu UI/);
});

test("PWA scaffold is opt-in and includes install icons plus an offline shell worker", async () => {
  const root = temp("pwa-scaffold");
  await createApp(root, "offline-demo", { pwa: true });
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const main = fs.readFileSync(path.join(root, "src/main.tsx"), "utf8");
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "public/manifest.webmanifest"), "utf8"));
  const worker = fs.readFileSync(path.join(root, "public/sw.js"), "utf8");
  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(html, /apple-touch-icon.*vayu-icon-180\.png/);
  assert.match(main, /navigator\.serviceWorker\.register/);
  assert.match(main, /import\.meta\.env\.PROD/);
  assert.deepEqual(manifest.icons.map(icon => icon.sizes).sort(), ["192x192", "512x512", "any"].sort());
  assert.equal(manifest.start_url, "./");
  for (const size of [180, 192, 512]) {
    const icon = fs.readFileSync(path.join(root, `public/vayu-icon-${size}.png`));
    assert.equal(icon.subarray(1, 4).toString(), "PNG");
  }
  assert.match(worker, /request\.mode === "navigate"/);
  assert.match(worker, /caches\.match\(ROOT\)/);
  assert.match(worker, /url\.pathname\.startsWith\("\/api\/"\)/);
  assert.match(worker, /key\.startsWith\(PREFIX\)/);
  assert.match(worker, /url\.pathname\.startsWith\("\/__vayu\/"\)/);
  await buildApp({ root, base: "/app/", hydrate: true });
  for (const file of ["manifest.webmanifest", "sw.js", "vayu-icon-180.png", "vayu-icon-192.png", "vayu-icon-512.png"]) {
    assert.equal(fs.existsSync(path.join(root, "dist", file)), true, `${file} is copied to the production output`);
  }
  assert.match(fs.readFileSync(path.join(root, "dist/index.html"), "utf8"), /href="\/app\/manifest\.webmanifest"/);
});

test("project config controls source, public, output, base, and chunking paths", async () => {
  const root = temp("config");
  await createApp(root, "configured");
  fs.rmSync(path.join(root, "vayu.config.json"));
  fs.writeFileSync(path.join(root, ".vayurc"), JSON.stringify({
    paths: { src: "client", entry: "client/boot.tsx", public: "static-files", out: "release" },
    base: "/site/", build: { chunking: "single", hydrate: true },
  }));
  fs.mkdirSync(path.join(root, "client"), { recursive: true });
  fs.mkdirSync(path.join(root, "static-files"), { recursive: true });
  fs.writeFileSync(path.join(root, "client/boot.tsx"), `import { createApp } from "vayu-ui";\nfunction App() { return <main class="p-4">Configured entry</main>; }\ncreateApp(App).mount(document.getElementById("app")!);\n`);
  fs.writeFileSync(path.join(root, "static-files/robots.txt"), "User-agent: *\n");
  assert.equal(loadVayuConfig(root).paths.out, "release");
  await buildApp({ root });
  assert.equal(fs.existsSync(path.join(root, "release/robots.txt")), true);
  assert.equal(fs.existsSync(path.join(root, "dist")), false);
  const html = fs.readFileSync(path.join(root, "release/index.html"), "utf8");
  assert.match(html, /\/site\/assets\/.*\.js/);
  const files = JSON.parse(fs.readFileSync(path.join(root, "release/asset-manifest.json"), "utf8")).files;
  assert.equal(Object.keys(files).filter(file => /^assets\/.*\.js$/.test(file)).length, 1);
});

test("safeJoin rejects malformed paths and symlink escapes, including missing extension candidates", () => {
  const root = temp("safe-root"), outside = temp("safe-outside");
  fs.writeFileSync(path.join(outside, "secret.txt"), "secret");
  fs.symlinkSync(outside, path.join(root, "linked"), "dir");
  assert.equal(safeJoin(root, "/%E0%A4%A"), null);
  assert.equal(safeJoin(root, "/..%2fsecret.txt"), null);
  assert.equal(safeJoin(root, "/linked/secret.txt"), null);
  assert.equal(safeJoin(root, "/linked/not-created.tsx"), null);
});

test("dev server binds loopback, blocks dotfiles and runtime internals, and serves SPA only to navigations", async () => {
  const root = temp("dev");
  await createApp(root, "demo");
  fs.mkdirSync(path.join(root, "public"), { recursive: true });
  fs.writeFileSync(path.join(root, "public/favicon.png"), Buffer.from("favicon-bytes"));
  fs.writeFileSync(path.join(root, "public/favicon.svg"), "<svg />");
  fs.writeFileSync(path.join(root, "public/favicon.ico"), Buffer.from("icon-bytes"));
  fs.writeFileSync(path.join(root, ".env"), "SECRET=hidden\n");
  fs.mkdirSync(path.join(root, ".git"));
  fs.writeFileSync(path.join(root, ".git/config"), "hidden\n");
  const outside = temp("dev-outside");
  fs.writeFileSync(path.join(outside, "escape.tsx"), "export const SECRET = 'hidden';\n");
  fs.symlinkSync(path.join(outside, "escape.tsx"), path.join(root, "src/escape.tsx"));
  const { server, close } = await devServer({ root, port: 0 });
  try {
    assert.equal(server.address().address, "127.0.0.1");
    assert.equal((await request(server, "/.env")).status, 403);
    const favicon = await request(server, "/favicon.png");
    assert.equal(favicon.status, 200);
    assert.match(favicon.headers["content-type"], /image\/png/);
    assert.equal(favicon.body, "favicon-bytes");
    assert.equal((await request(server, "/favicon.svg?v=1")).headers["content-type"], "image/svg+xml");
    const faviconIco = await request(server, "/favicon.ico?v=1");
    assert.match(faviconIco.headers["content-type"], /image\/x-icon/);
    assert.equal(faviconIco.body, "icon-bytes");
    assert.equal((await request(server, "/.git/config")).status, 403);
    assert.equal((await request(server, "/%E0%A4%A")).status, 400);
    assert.equal((await request(server, "/src/escape")).status, 403);
    for (const module of ["core/reactive.js", "core/hooks.js", "core/shim.js", "core/security.js", "core/sanitize.js",
      "dom/runtime.js", "state/store.js", "data/query.js", "forms/index.js", "components/index.js", "head/index.js"]) {
      assert.equal((await request(server, `/__vayu/dist/${module}`)).status, 200, module);
    }
    assert.equal((await request(server, "/__vayu/dist/cli.js")).status, 404);
    assert.equal((await request(server, "/__vayu/dist/compiler.js")).status, 404);
    assert.equal((await request(server, "/__vayu/dist/compiler/index.js")).status, 404);
    assert.equal((await request(server, "/missing.js", { accept: "text/html" })).status, 404);
    assert.equal((await request(server, "/forms")).status, 404);
    const route = await request(server, "/forms", { accept: "text/html" });
    assert.equal(route.status, 200);
    assert.match(route.headers["content-type"], /html/);
  } finally { close(); }
});

test("explicit network hosts warn before exposing dev or preview servers", async () => {
  const root = temp("host");
  await createApp(root, "demo");
  fs.mkdirSync(path.join(root, "dist"));
  fs.writeFileSync(path.join(root, "dist/index.html"), "<h1>ready</h1>");
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = message => warnings.push(String(message));
  const servers = [];
  try {
    const dev = await devServer({ root, port: 0, host: "0.0.0.0" });
    servers.push(dev);
    const preview = await previewServer({ root, port: 0, host: "0.0.0.0" });
    servers.push(preview);
    assert.equal(dev.server.address().address, "0.0.0.0");
    assert.equal(preview.server.address().address, "0.0.0.0");
    assert.equal(warnings.length, 2);
    assert.ok(warnings.every(message => /WARNING:.*exposed on 0\.0\.0\.0/.test(message)));
  } finally {
    console.warn = originalWarn;
    for (const server of servers) server.close();
  }
});

test("preview returns 503 before build and safely serves only browser-navigation fallbacks", async () => {
  const root = temp("preview");
  const { server: empty, close: closeEmpty } = await previewServer({ root, port: 0 });
  try {
    const response = await request(empty, "/");
    assert.equal(response.status, 503);
    assert.match(response.body, /pnpm build/);
  } finally { closeEmpty(); }

  const dist = path.join(root, "dist");
  fs.mkdirSync(path.join(dist, ".git"), { recursive: true });
  fs.writeFileSync(path.join(dist, "index.html"), "<!doctype html><h1>app</h1>");
  fs.writeFileSync(path.join(dist, ".env"), "SECRET=hidden\n");
  const outside = temp("preview-outside");
  fs.writeFileSync(path.join(outside, "secret.txt"), "secret\n");
  fs.symlinkSync(path.join(outside, "secret.txt"), path.join(dist, "escape.txt"));
  const { server: preview, close } = await previewServer({ root, port: 0 });
  try {
    assert.equal(preview.address().address, "127.0.0.1");
    assert.equal((await request(preview, "/.env")).status, 403);
    assert.equal((await request(preview, "/.git/config")).status, 403);
    assert.equal((await request(preview, "/escape.txt")).status, 403);
    assert.equal((await request(preview, "/%E0%A4%A")).status, 400);
    assert.equal((await request(preview, "/old.js", { accept: "text/html" })).status, 404);
    assert.equal((await request(preview, "/forms")).status, 404);
    const route = await request(preview, "/forms", { accept: "text/html" });
    assert.equal(route.status, 200);
    assert.match(route.body, /<h1>app<\/h1>/);
  } finally { close(); }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { setupDom, tick } from "./helpers/dom.js";
import {
  sanitizeHtml, createI18n, onGlobalError, signal, createEffect, createRoot, mount, h, ErrorBoundary,
  createRouter, createRequestHandler, defineServerFn,
} from "../dist/index.js";
import { safeJoin, loadEnv, applyEnv, createApp, buildApp, previewServer, devServer } from "../dist/cli.js";

test("sanitizeHtml keeps safe markup and neutralizes attacks", () => {
  assert.equal(sanitizeHtml('<p>Hi <b>there</b></p>'), "<p>Hi <b>there</b></p>");
  assert.equal(sanitizeHtml('<script>alert(1)</script>'), "alert(1)");
  assert.equal(sanitizeHtml('<img src=x onerror=alert(1)>'), '<img src="x">');
  assert.equal(sanitizeHtml('<img src="x" onerror="alert(1)">'), '<img src="x">');
  assert.equal(sanitizeHtml('<a href="javascript:alert(1)">x</a>'), "<a>x</a>");
  assert.equal(sanitizeHtml('<a href="&#106;avascript:alert(1)">x</a>'), "<a>x</a>");
  assert.equal(sanitizeHtml('<a href="java&Tab;script:alert(1)">x</a>'), "<a>x</a>");
  assert.equal(sanitizeHtml('<a href="&#x6A;avascript&colon;alert(1)">x</a>'), "<a>x</a>");
  assert.equal(sanitizeHtml('<a href="https://a.b/?q=1&amp;r=2" target="_blank">x</a>'),
    '<a href="https://a.b/?q=1&amp;r=2" target="_blank" rel="noopener noreferrer">x</a>');
  assert.equal(sanitizeHtml("<!-- c --><div"), "&lt;!-- c --&gt;&lt;div");
  assert.equal(sanitizeHtml('<svg><script>1</script></svg>'), "1");
  assert.equal(sanitizeHtml('<p title="a"b">x</p>'), '&lt;p title="a"b"&gt;x</p>'.replace(/"/g, "&quot;"));
  assert.ok(!/<(script|svg|iframe)/i.test(sanitizeHtml('<iframe src=x></iframe><svg onload=1>')));
});

test("i18n: interpolation, plurals, fallback, formatting, rtl, reactivity", () => {
  setupDom();
  const i18n = createI18n({
    locale: "en", fallback: "en",
    messages: {
      en: { hi: "Hi {name}", nav: { home: "Home" }, items_one: "{count} item", items_other: "{count} items", only: "EN only" },
      fr: { hi: "Salut {name}" },
      ar: { hi: "مرحبا" },
    },
  });
  assert.equal(i18n.t("hi", { name: "Ada" }), "Hi Ada");
  assert.equal(i18n.t("nav.home"), "Home");
  assert.equal(i18n.t("items", { count: 1 }), "1 item");
  assert.equal(i18n.t("items", { count: 1234 }), "1,234 items");
  assert.equal(i18n.t("missing.key"), "missing.key");
  const seen = [];
  const stop = createRoot(dispose => { createEffect(() => seen.push(i18n.t("hi", { name: "A" }))); return dispose; });
  i18n.setLocale("fr");
  assert.deepEqual(seen, ["Hi A", "Salut A"]);
  assert.equal(i18n.t("only"), "EN only"); // fallback locale
  assert.equal(document.documentElement.getAttribute("lang"), "fr");
  assert.equal(document.documentElement.getAttribute("dir"), "ltr");
  i18n.setLocale("ar");
  assert.equal(document.documentElement.getAttribute("dir"), "rtl");
  i18n.setLocale("en");
  assert.equal(i18n.currency(5, "USD"), "$5.00");
  assert.equal(i18n.list(["a", "b", "c"]), "a, b, and c");
  stop();
});

test("onGlobalError reports handled and unhandled errors, and unsubscribes", async () => {
  setupDom();
  const seen = [];
  const off = onGlobalError(e => seen.push(e.message));
  const Boom = (props) => { throw new Error(props.msg); };
  const dispose = mount(() => h(ErrorBoundary, { fallback: () => h("i", null, "fb") },
    () => h(Boom, { msg: "boom" })), document.body);
  await tick();
  assert.deepEqual(seen, ["boom"]);
  assert.equal(document.body.textContent, "fb");
  dispose();
  off();
  const dispose2 = mount(() => h(ErrorBoundary, { fallback: () => h("i", null, "fb") },
    () => h(Boom, { msg: "later" })), document.body);
  await tick();
  assert.deepEqual(seen, ["boom"]);
  dispose2();
});

test("router announces navigation and moves focus (skips first load)", async () => {
  setupDom();
  document.body.innerHTML = "<main id='m'><h1>Page</h1></main>";
  document.title = "Second page";
  const router = createRouter({ mode: "memory", routes: [{ path: "/", component: () => "a" }, { path: "/b", component: () => "b" }] });
  await router.ready;
  await new Promise(r => setTimeout(r, 5));
  assert.equal(document.querySelector("[data-vayu-announcer]"), null);
  await router.navigate("/b");
  await new Promise(r => setTimeout(r, 5));
  const live = document.querySelector("[data-vayu-announcer]");
  assert.equal(live.textContent, "Second page");
  assert.equal(live.getAttribute("aria-live"), "assertive");
  assert.equal(document.activeElement, document.getElementById("m"));
  router.stop();
});

test("server fns block cross-site requests; handler adds CSP nonce and security headers", async () => {
  defineServerFn("ping", () => "pong");
  const handler = createRequestHandler({
    render: (url, req, { nonce }) => `<p data-n="${nonce}">hi</p>`,
    csp: nonce => `script-src 'nonce-${nonce}'`,
  });
  const call = (headers) => handler(new Request("http://app.test/__vayu/fn/ping", {
    method: "POST", headers: { "content-type": "application/json", ...headers }, body: '{"args":[]}',
  }));
  assert.equal((await call({})).status, 200);
  assert.equal((await call({ origin: "http://app.test" })).status, 200);
  assert.equal((await call({ origin: "http://evil.test" })).status, 403);
  assert.equal((await call({ origin: "null" })).status, 403);
  assert.equal((await call({ "sec-fetch-site": "cross-site" })).status, 403);
  const big = await handler(new Request("http://app.test/__vayu/fn/ping", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ args: ["x".repeat(1_100_000)] }),
  }));
  assert.equal(big.status, 413);
  const page = await handler(new Request("http://app.test/"));
  const html = await page.text();
  const nonce = html.match(/data-n="([^"]+)"/)[1];
  assert.ok(nonce.length >= 16);
  assert.equal(page.headers.get("content-security-policy"), `script-src 'nonce-${nonce}'`);
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");
  const second = await (await handler(new Request("http://app.test/"))).text();
  assert.notEqual(second.match(/data-n="([^"]+)"/)[1], nonce);
});

test("cli: safeJoin blocks traversal, env is VAYU_-scoped and inlined", () => {
  const base = path.join(os.tmpdir(), "vayu-sj");
  assert.equal(safeJoin(base, "/a/b.js"), path.join(base, "a/b.js"));
  assert.equal(safeJoin(base, "/..%2f..%2fetc/passwd"), null);
  assert.equal(safeJoin(base, "/%2e%2e/x"), null);
  assert.equal(safeJoin(base, "/%E0%A4%A"), null);
  assert.equal(safeJoin(base, "/a%00b"), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-env-"));
  fs.writeFileSync(path.join(dir, ".env"), "VAYU_API=http://x # c\nSECRET=hunter2\nVAYU_Q=\"a b\"\n");
  fs.writeFileSync(path.join(dir, ".env.production"), "VAYU_API=https://prod\n");
  const env = loadEnv(dir, "production", "/app/");
  assert.equal(env.VAYU_API, "https://prod");
  assert.equal(env.VAYU_Q, "a b");
  assert.equal(env.SECRET, undefined);
  assert.equal(env.PROD, true);
  assert.equal(
    applyEnv("const a = import.meta.env.VAYU_API, b = import.meta.env.NOPE, c = import.meta.env.BASE_URL;", env),
    'const a = "https://prod", b = undefined, c = "/app/";');
});

test("cli: build with --base, env, compress and manifest; preview serves safely", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-build-"));
  await createApp(dir, "demo");
  fs.writeFileSync(path.join(dir, ".env"), "VAYU_NAME=prodname\n");
  fs.appendFileSync(path.join(dir, "src/App.tsx"), '\nexport const NAME = import.meta.env.VAYU_NAME;\n');
  await buildApp({ root: dir, base: "/sub", compress: true, bundle: false });
  const html = fs.readFileSync(path.join(dir, "dist/index.html"), "utf8");
  assert.match(html, /src="\/sub\/src\/main\.js"/);
  const imports = JSON.parse(html.match(/<script type="importmap">(.+?)<\/script>/)[1]).imports;
  assert.equal(imports["vayu-ui"], "/sub/__vayu/dist/index.js");
  assert.match(fs.readFileSync(path.join(dir, "dist/src/App.js"), "utf8"), /NAME = "prodname"/);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "dist/asset-manifest.json"), "utf8"));
  assert.equal(manifest.base, "/sub/");
  assert.ok(manifest.files["index.html"]);
  assert.ok(fs.existsSync(path.join(dir, "dist/index.html.br")));
  const { server, close } = await previewServer({ root: dir, port: 0, base: "/sub" });
  const port = server.address().port;
  const get = (p, headers = {}) => new Promise((resolve, reject) => {
    http.get({ port, host: "127.0.0.1", path: p, headers }, res => {
      const chunks = []; res.on("data", c => chunks.push(c)); res.on("end", () => resolve({ res, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
  try {
    assert.equal((await get("/sub/..%2f..%2f..%2fetc%2fpasswd")).res.statusCode, 403);
    assert.equal((await get("/elsewhere")).res.statusCode, 404);
    assert.equal((await get(imports["vayu-ui"])).res.statusCode, 200);
    const page = await get("/sub/", { accept: "text/html", "accept-encoding": "br" });
    assert.equal(page.res.headers["content-encoding"], "br");
    assert.equal(page.res.headers["cache-control"], "no-cache");
    assert.equal(page.res.headers["x-content-type-options"], "nosniff");
  } finally { close(); }
});

test("cli: production build bundles by default (tree-shaken, hashed, one CSS, no source tree)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-bundle-"));
  await createApp(dir, "demo");
  fs.mkdirSync(path.join(dir, "public"));
  fs.writeFileSync(path.join(dir, "public/robots.txt"), "User-agent: *\n");
  fs.writeFileSync(path.join(dir, "src/a.css"), "body{background:url(/bg.png)}\n.a{color:red}\n");
  fs.writeFileSync(path.join(dir, "src/b.css"), ".b{color:blue}\n");
  fs.writeFileSync(path.join(dir, "index.html"), fs.readFileSync(path.join(dir, "index.html"), "utf8")
    .replace("</head>", '<link rel="stylesheet" href="/src/a.css"></head>'));
  await buildApp({ root: dir, base: "/app", sourcemap: true });
  const dist = path.join(dir, "dist");
  const all = fs.readdirSync(dist, { recursive: true }).map(String);
  assert.ok(!all.some(f => f.startsWith("src")), "no per-file source tree: " + all.join(","));
  assert.ok(!all.some(f => f.startsWith("__vayu")), "no copied runtime");
  const js = all.filter(f => /^assets\/.*\.js$/.test(f));
  const css = all.filter(f => /^assets\/.*\.css$/.test(f));
  assert.ok(js.length >= 1 && js.every(f => /-[A-Za-z0-9]{8}\.js$/.test(f)), "hashed js: " + js);
  assert.equal(css.length, 1, "exactly one stylesheet");
  assert.ok(all.some(f => f.endsWith(".js.map")), "sourcemap");
  assert.ok(fs.existsSync(path.join(dist, "robots.txt")), "public/ copied");
  const style = fs.readFileSync(path.join(dist, css[0]), "utf8");
  assert.match(style, /\.a\{color:red\}/);
  assert.match(style, /\.b\{color:(blue|#00f)\}/);
  assert.match(style, /url\(\/app\/bg\.png\)|url\("\/app\/bg\.png"\)/);
  const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
  assert.equal((html.match(/rel="stylesheet"/g) || []).length, 1);
  assert.match(html, /<script type="module" src="\/app\/assets\/main-[A-Za-z0-9]+\.js"/);
  assert.doesNotMatch(html, /importmap|utilities\.css|\/src\//);
  // Tree shaking: a counter app must not ship router/forms/server/query code.
  const code = js.map(f => fs.readFileSync(path.join(dist, f), "utf8")).join("");
  assert.doesNotMatch(code, /createRouter|renderToString|useForm|QueryClient/);
});

test("dev server: a file beats a same-named directory; missing assets 404 instead of serving index.html", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-dev-"));
  await createApp(dir, "demo");
  fs.mkdirSync(path.join(dir, "src/examples/ui"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/examples/ui.tsx"), "export const FILE = 1;\n");
  fs.writeFileSync(path.join(dir, "src/examples/ui/inner.tsx"), "export const INNER = 1;\n");
  const { server, close } = await devServer({ root: dir, port: 0 });
  const port = server.address().port;
  const get = (p, headers = {}) => fetch(`http://127.0.0.1:${port}${p}`, { headers });
  try {
    const mod = await get("/src/examples/ui");
    assert.equal(mod.status, 200);
    assert.match(mod.headers.get("content-type"), /javascript/);
    assert.match(await mod.text(), /FILE/);
    assert.match(await (await get("/src/examples/ui/inner")).text(), /INNER/);
    const missing = await get("/src/nope.js");
    assert.equal(missing.status, 404);
    const route = await get("/some/client/route", { accept: "text/html" });
    assert.equal(route.status, 200);
    assert.match(route.headers.get("content-type"), /html/);
  } finally { close(); }
});

test("preview server: missing hashed asset is a 404, client routes still fall back to index.html", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-prev-"));
  await createApp(dir, "demo");
  await buildApp({ root: dir });
  const { server, close } = await previewServer({ root: dir, port: 0 });
  const port = server.address().port;
  try {
    assert.equal((await fetch(`http://127.0.0.1:${port}/assets/old-ABCDEFGH.js`)).status, 404);
    const route = await fetch(`http://127.0.0.1:${port}/users/42`, { headers: { accept: "text/html" } });
    assert.equal(route.status, 200);
    assert.match(route.headers.get("content-type"), /html/);
  } finally { close(); }
});

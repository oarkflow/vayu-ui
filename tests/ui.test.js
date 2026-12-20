import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setupDom, tick } from "./helpers/dom.js";
import { h, mount, signal, Tabs, trapFocus } from "../dist/index.js";
import plugin from "../dist/eslint-plugin.js";
import { rewriteCssUrls, createApp, buildApp, previewServer } from "../dist/cli.js";

const key = (target, k, shiftKey = false) => {
  const e = new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true, cancelable: true });
  target.dispatchEvent(e);
  return e;
};

test("trapFocus cycles Tab/Shift+Tab and restores focus", () => {
  setupDom();
  document.body.innerHTML = '<button id="outside">o</button><div id="box"><button id="a">a</button><button id="b">b</button></div>';
  const outside = document.getElementById("outside"); outside.focus();
  const release = trapFocus(document.getElementById("box"));
  assert.equal(document.activeElement.id, "a");
  document.getElementById("b").focus();
  assert.equal(key(document.getElementById("b"), "Tab").defaultPrevented, true);
  assert.equal(document.activeElement.id, "a");
  assert.equal(key(document.getElementById("a"), "Tab", true).defaultPrevented, true);
  assert.equal(document.activeElement.id, "b");
  release();
  assert.equal(document.activeElement, outside);
});

test("Tabs: roles, selection, roving tabindex and arrow keys", async () => {
  setupDom();
  const dispose = mount(() => h(Tabs, { items: [
    { id: "a", label: "A", panel: "pa" }, { id: "b", label: "B", panel: "pb" }, { id: "c", label: "C", panel: "pc", disabled: true },
  ] }), document.body);
  const tabs = [...document.querySelectorAll("[role=tab]")];
  const panels = [...document.querySelectorAll("[role=tabpanel]")];
  assert.equal(tabs[0].getAttribute("aria-selected"), "true");
  assert.equal(tabs[1].getAttribute("tabindex"), "-1");
  assert.equal(panels[0].hidden, false);
  assert.equal(panels[1].hidden, true);
  assert.equal(tabs[0].getAttribute("aria-controls"), panels[0].id);
  key(tabs[0], "ArrowRight");
  assert.equal(tabs[1].getAttribute("aria-selected"), "true");
  assert.equal(panels[1].hidden, false);
  key(tabs[1], "ArrowRight"); // skips disabled, wraps
  assert.equal(tabs[0].getAttribute("aria-selected"), "true");
  dispose();
});

test("eslint plugin rules", () => {
  const run = (rule, handler, node) => {
    const reports = [];
    plugin.rules[rule].create({ report: d => reports.push(d) })[handler](node);
    return reports;
  };
  const pat = { type: "ObjectPattern" };
  assert.equal(run("no-props-destructuring", "FunctionDeclaration", { id: { name: "Card" }, params: [pat] }).length, 1);
  assert.equal(run("no-props-destructuring", "FunctionDeclaration", { id: { name: "helper" }, params: [pat] }).length, 0);
  assert.equal(run("no-props-destructuring", "FunctionDeclaration", { id: { name: "Card" }, params: [{ type: "Identifier" }] }).length, 0);
  assert.equal(run("no-props-destructuring", "VariableDeclarator", { id: { type: "Identifier", name: "Card" }, init: { type: "ArrowFunctionExpression", params: [pat] } }).length, 1);
  const attr = expr => ({ name: { name: "innerHTML" }, value: { type: "JSXExpressionContainer", expression: expr } });
  assert.equal(run("no-unsafe-inner-html", "JSXAttribute", attr({ type: "Identifier", name: "user" })).length, 1);
  assert.equal(run("no-unsafe-inner-html", "JSXAttribute", attr({ type: "CallExpression", callee: { type: "Identifier", name: "sanitizeHtml" } })).length, 0);
  assert.equal(run("no-unsafe-inner-html", "JSXAttribute", attr({ type: "Literal" })).length, 0);
  assert.equal(run("no-react-imports", "ImportDeclaration", { source: { value: "react" } }).length, 1);
  assert.equal(run("no-react-imports", "ImportDeclaration", { source: { value: "vayu-ui" } }).length, 0);
  assert.equal(plugin.configs.recommended.rules["vayu/no-props-destructuring"], "error");
});

test("css url() rewrite honors base and leaves relative/protocol-relative alone", () => {
  assert.equal(rewriteCssUrls("a{background:url(/img/a.png)} b{background:url('/x.svg')} c{background:url(//cdn/x)} d{background:url(rel.png)}", "/sub/"),
    "a{background:url(/sub/img/a.png)} b{background:url('/sub/x.svg')} c{background:url(//cdn/x)} d{background:url(rel.png)}");
  assert.equal(rewriteCssUrls("a{b:url(/x)}", "/"), "a{b:url(/x)}");
});

test("preview answers conditional requests with 304", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vayu-etag-"));
  await createApp(dir, "demo");
  await buildApp({ root: dir, bundle: false });
  const { server, close } = await previewServer({ root: dir, port: 0 });
  const port = server.address().port;
  const get = headers => new Promise((resolve, reject) => http.get({ port, host: "127.0.0.1", path: "/", headers }, res => {
    res.resume(); res.on("end", () => resolve(res));
  }).on("error", reject));
  try {
    const first = await get({});
    assert.equal(first.statusCode, 200);
    const second = await get({ "if-none-match": first.headers.etag });
    assert.equal(second.statusCode, 304);
  } finally { close(); }
});

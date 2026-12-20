import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDom } from "./helpers/dom.js";
import {
  h, mount, isSafeUrl, renderToString, renderPage, useHead, signal,
  useDeferredValue, useSyncExternalStore, forwardRef, memo, useLayoutEffect,
} from "../dist/index.js";

test("isSafeUrl blocks script schemes including obfuscated forms", () => {
  for (const bad of ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "java\tscript:alert(1)",
    "java\nscript:x", "\u0001javascript:x", "vbscript:x", "data:text/html,<script>1</script>"]) {
    assert.equal(isSafeUrl(bad), false, bad);
  }
  for (const ok of ["/a", "#x", "?q=1", "//cdn.x/y", "https://a.b", "mailto:a@b.c", "tel:123", "relative/path"]) {
    assert.equal(isSafeUrl(ok), true, ok);
  }
  assert.equal(isSafeUrl("data:image/png;base64,AAA", "src"), true);
  assert.equal(isSafeUrl("data:image/png;base64,AAA", "href"), false);
});

test("client drops unsafe URLs, string handlers and srcdoc", () => {
  setupDom();
  const a = h("a", { href: "javascript:alert(1)", onclick: "alert(1)", srcdoc: "x" }, "x");
  assert.equal(a.getAttribute("href"), null);
  assert.equal(a.getAttribute("onclick"), null);
  assert.equal(a.getAttribute("srcdoc"), null);
  const ok = h("a", { href: "https://example.com/?a=1&b=2" }, "x");
  assert.equal(ok.getAttribute("href"), "https://example.com/?a=1&b=2");
});

test("SSR drops unsafe URLs and malformed attribute names from spread props", async () => {
  const props = { href: "javascript:alert(1)", 'x" onmouseover="alert(1)': "1", title: 'a"b' };
  const html = await renderToString(() => ({ __vayuSsr: true, tag: "a", props, children: ["hi"] }));
  assert.equal(html, '<a title="a&quot;b">hi</a>');
});

test("renderPage collects useHead with titleTemplate, dedupe and escaping", async () => {
  const Page = () => { useHead({ title: "Users", meta: [{ name: "description", content: "page" }] }); return "body"; };
  const App = () => {
    useHead({ titleTemplate: "%s | App", meta: [{ name: "description", content: "site" }, { property: "og:title", content: 'A"B' }], htmlAttrs: { lang: "en" } });
    return Page();
  };
  const { html, head, htmlAttrs } = await renderPage(App);
  assert.equal(html, "body");
  assert.match(head, /<title>Users \| App<\/title>/);
  assert.equal((head.match(/name="description"/g) || []).length, 1);
  assert.match(head, /content="page"/);
  assert.match(head, /content="A&quot;B"/);
  assert.equal(htmlAttrs, ' lang="en"');
});

test("useHead updates document head reactively and restores on dispose", async () => {
  setupDom();
  document.title = "Base";
  const name = signal("a");
  const dispose = mount(() => { useHead(() => ({ title: name(), meta: [{ name: "x", content: name() }] })); return h("p", null, "x"); }, document.body);
  assert.equal(document.title, "a");
  name.set("b");
  assert.equal(document.title, "b");
  assert.equal(document.head.querySelector('meta[name="x"]').getAttribute("content"), "b");
  dispose();
  assert.equal(document.title, "Base");
  assert.equal(document.head.querySelector('meta[name="x"]'), null);
});

test("React-compat helpers", () => {
  assert.equal(memo(x => x)(3), 3);
  assert.equal(forwardRef((p, ref) => ref)({ ref: 7 }), 7);
  assert.equal(typeof useLayoutEffect, "function");
  let notify;
  let value = 1;
  const snap = useSyncExternalStore(n => { notify = n; return () => {}; }, () => value);
  value = 2; notify();
  assert.equal(snap(), 2);
  const src = signal(1);
  assert.equal(useDeferredValue(src)(), 1);
});

import { test } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { compile, compileCss } from "../dist/compiler.js";
import { setupDom, tick } from "./helpers/dom.js";

test("compiler emits template cloning and reactive bindings", async () => {
  setupDom();
  const src = `
    import { signal } from ${JSON.stringify(path.resolve("dist/index.js"))};
    export default function App(props) {
      const count = signal(props.initial ?? 0);
      return <button class={count() > 1 ? "big" : ""} onClick={() => count.update(n => n + 1)}>Count: {count}</button>;
    }`;
  const { code } = compile(src, { filename: "App.tsx",
    runtimeImport: path.resolve("dist/index.js"), domImport: path.resolve("dist/dom.js") });
  assert.match(code, /__vayu_template/);
  assert.match(code, /__vayu_bindClass/);
  const file = path.join(os.tmpdir(), `vayu-compiled-${Date.now()}.mjs`);
  fs.writeFileSync(file, code);
  const App = (await import(file)).default;
  const { mount } = await import("../dist/index.js");
  const c = document.createElement("div"); document.body.appendChild(c);
  mount(() => App({ initial: 1 }), c);
  const btn = c.querySelector("button");
  assert.match(btn.textContent, /Count: 1/);
  btn.click(); btn.click();
  assert.match(btn.textContent, /Count: 3/);
  assert.equal(btn.className, "big");
});

test("compiler server target emits h() descriptors", () => {
  const { code } = compile(`export const App = () => <p class="x">hi</p>;`,
    { filename: "App.tsx", target: "server" });
  assert.match(code, /__vayu_h\("p"/);
  assert.doesNotMatch(code, /__vayu_template/);
});

test("compileCss scopes class names", () => {
  const { css, map } = compileCss(".btn { color: red } .btn:hover { color: blue }", "abc");
  assert.equal(map.btn, "btn__abc");
  assert.match(css, /\.btn__abc:hover/);
});

test("JSX entities decode in text and string attributes (but not in {expressions})", async () => {
  const { compile } = await import("../dist/compiler.js");
  const out = compile('export const a = <p title="a &amp; b">x &lt; y &amp; z &copy; &#169; &#x41; &bogus;</p>;').code;
  assert.match(out, /title=\\"a &amp; b\\"/, "attribute decoded then re-escaped once");
  assert.match(out, /x &lt; y &amp; z © © A &amp;bogus;/, "text decoded then escaped once; unknown entity stays literal");
  assert.doesNotMatch(out, /&amp;amp;|&amp;lt;/);
  const comp = compile('export const b = <Foo t="a &amp; b">A &amp; B {"&amp;"}</Foo>;').code;
  assert.match(comp, /"t": "a & b"/);
  assert.match(comp, /"A & B "/);
  assert.match(comp, /\("&amp;"\)/, "string inside {} is a JS string, not JSX text");
});

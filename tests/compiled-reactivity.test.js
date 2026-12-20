// Regressions that only show up with COMPILED JSX (props.children is a getter that
// rebuilds the subtree on every read) and with hydrate-compiled output run client-side.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { compile } from "../dist/compiler.js";
import { setup, $, $$, click, wait } from "./helpers/ui.js";

const dist = pathToFileURL(path.resolve("dist/index.js")).href;
let n = 0;
async function load(src, hydrate) {
  const code = compile(src, { filename: "t.tsx", hydrate }).code.replace(/from "vayu-ui"/g, `from "${dist}"`);
  const file = path.join(os.tmpdir(), `vayu-compiled-${process.pid}-${++n}.mjs`);
  fs.writeFileSync(file, code);
  return { mod: await import(pathToFileURL(file).href), runtime: await import(dist) };
}
const mountApp = (runtime, App) => {
  document.body.innerHTML = "";
  const host = document.createElement("div");
  document.body.appendChild(host);
  return runtime.mount(App, host);
};

const WIDGET = `
import { signal } from "vayu-ui";
export const flag = signal(false);
function Wrap(props) { return <section>{props.children}</section>; }
function Widget() { return [<input id="keep" />, () => (flag() ? <p id="msg">on</p> : null), <span id="tail">t</span>]; }
export function App() { return <div><Wrap><Widget /></Wrap></div>; }`;

for (const hydrate of [false, true]) {
  test(`compiled (hydrate=${hydrate}): a nested reactive child updates in place without recreating siblings`, async () => {
    setup();
    const { mod, runtime } = await load(WIDGET, hydrate);
    mountApp(runtime, mod.App);
    const input = $("#keep");
    mod.flag.set(true);
    await wait(5);
    assert.ok($("#keep") === input, "sibling input survives");
    assert.ok($("#msg") && $("#tail"));
    mod.flag.set(false);
    await wait(5);
    assert.ok($("#msg") === null);
    assert.ok($("#keep") === input);
    assert.equal($$("#keep").length, 1, "no duplicated nodes");
    assert.equal($("section").textContent, "t");
  });
}

const SELECT = `
import { useState, Select, SelectTrigger, SelectValue, SelectContent, SelectOption, SelectGroup, SelectLabel } from "vayu-ui";
function Demo(props) { return <section><h3>{props.title}</h3>{props.children}</section>; }
export function App() {
  const [fruit, setFruit] = useState("banana");
  return (
    <div><Demo title="Select">
      <Select value={fruit} onValueChange={setFruit} name="food" placeholder="Pick">
        <SelectTrigger><SelectValue /><span aria-hidden="true">v</span></SelectTrigger>
        <SelectContent>
          <SelectGroup><SelectLabel>Fruit</SelectLabel>
            <SelectOption value="apple">Apple</SelectOption>
            <SelectOption value="banana">Banana</SelectOption>
            <SelectOption value="cherry">Cherry</SelectOption>
          </SelectGroup>
        </SelectContent>
      </Select>
      <p id="v">value: {() => fruit()}</p>
    </Demo></div>
  );
}`;
for (const hydrate of [false, true]) {
  test(`compiled (hydrate=${hydrate}): Select children are built once and a selection updates in place`, async () => {
    setup();
    const { mod, runtime } = await load(SELECT, hydrate);
    mountApp(runtime, mod.App);
    assert.equal($$("[role=listbox]").length, 1, "children getter must be read once (no duplicate portal)");
    assert.equal($$("[role=option]").length, 3);
    const trigger = $("[role=combobox]"), list = $("[role=listbox]");
    click(trigger);
    click($$("[role=option]").find(o => o.textContent === "Cherry"));
    await wait(10);
    assert.ok($("[role=combobox]") === trigger, "trigger element is preserved");
    assert.ok($("[role=listbox]") === list, "listbox element is preserved");
    assert.equal($$("[role=listbox]").length, 1);
    assert.equal(trigger.textContent, "Cherryv");
    assert.equal($("input[name=food]").value, "cherry");
    assert.equal($("#v").textContent, "value: cherry");
    assert.ok(document.activeElement === trigger, "focus returns to the trigger");
    assert.equal(list.hidden, true);
  });
}

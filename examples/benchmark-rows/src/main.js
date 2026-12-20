import { signal, h, mount, For } from "../../../dist/index.js";

const adjectives = ["pretty", "large", "big", "small", "tall", "short", "long", "handsome"];
const nouns = ["table", "chair", "house", "car", "cat", "dog", "book", "phone"];
let nextId = 1;
const build = (n) => Array.from({ length: n }, () => ({
  id: nextId++,
  label: adjectives[Math.floor(Math.random() * adjectives.length)] + " " +
         nouns[Math.floor(Math.random() * nouns.length)],
}));

function App() {
  const rows = signal([]);
  const selected = signal(null);
  const run = (fn) => () => fn();
  return h("main", null,
    h("div", null,
      h("button", { id: "run", onClick: run(() => rows.set(build(1000))) }, "Create 1,000"),
      h("button", { id: "runlots", onClick: run(() => rows.set(build(10000))) }, "Create 10,000"),
      h("button", { id: "update", onClick: run(() => rows.update((r) => r.map((row, i) => i % 10 === 0 ? { ...row, label: row.label + " !!!" } : row))) }, "Update every 10th"),
      h("button", { id: "swap", onClick: run(() => rows.update((r) => { const c = [...r]; [c[1], c[998]] = [c[998], c[1]]; return c; })) }, "Swap"),
      h("button", { id: "clear", onClick: run(() => rows.set([])) }, "Clear")),
    h("table", null, h("tbody", null,
      h(For, { each: rows, key: "id" }, (row) =>
        h("tr", { class: () => selected() === row.id ? "danger" : "" },
          h("td", null, row.id),
          h("td", null, h("a", { onClick: () => selected.set(row.id) }, row.label)),
          h("td", null, h("button", { onClick: () => rows.update((r) => r.filter((x) => x.id !== row.id)) }, "x")))))));
}
mount(App, document.getElementById("app"));

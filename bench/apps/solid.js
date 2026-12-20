// Solid via @solidjs/h hyperscript (the bench has no Solid JSX babel plugin).
import { createSignal, For, flush } from "solid-js";
import { render } from "@solidjs/web";
import h from "@solidjs/h";
import { buildData } from "./data.js";

export function mountApp(container) {
  render(() => {
    const [rows, setRows] = createSignal([]);
    const [selected, setSelected] = createSignal(null);
    const update = (fn) => () => { fn(); flush(); };
    return h("div",
      h("div",
        h("button", { id: "run", onClick: update(() => setRows(buildData(1000))) }, "Create 1,000"),
        h("button", { id: "runlots", onClick: update(() => setRows(buildData(10000))) }, "Create 10,000"),
        h("button", { id: "update", onClick: update(() => setRows((r) => r.map((row, i) => i % 10 === 0 ? { ...row, label: row.label + " !!!" } : row))) }, "Update"),
        h("button", { id: "swap", onClick: update(() => setRows((r) => { const c = [...r]; const t = c[1]; c[1] = c[998]; c[998] = t; return c; })) }, "Swap"),
        h("button", { id: "clear", onClick: update(() => setRows([])) }, "Clear")),
      h("table", h("tbody",
        h(For, { each: rows }, (row) =>
          h("tr", { class: () => selected() === row.id ? "danger" : "" },
            h("td", row.id),
            h("td", h("a", { onClick: update(() => setSelected(row.id)) }, row.label)),
            h("td", h("button", { onClick: update(() => setRows((r) => r.filter((x) => x.id !== row.id))) }, "x")))))));
  }, container);
}

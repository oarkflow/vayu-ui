// Lithe: direct signal API with its native keyed <For> controller.
import { signal } from "@oarkflow/lithe/signals";
import { For, h, mount } from "@oarkflow/lithe/dom";
import { buildData } from "./data.js";

export function mountApp(container) {
  const rows = signal([]);
  const selected = signal(null);
  const update = (fn) => () => fn();
  const app = h("div", null,
    h("div", null,
      h("button", { id: "run", onClick: update(() => { rows.value = buildData(1000); }) }, "Create 1,000"),
      h("button", { id: "runlots", onClick: update(() => { rows.value = buildData(10000); }) }, "Create 10,000"),
      h("button", { id: "update", onClick: update(() => { rows.value = rows.value.map((row, i) => i % 10 === 0 ? { ...row, label: row.label + " !!!" } : row); }) }, "Update"),
      h("button", { id: "swap", onClick: update(() => { const copy = [...rows.value]; const item = copy[1]; copy[1] = copy[998]; copy[998] = item; rows.value = copy; }) }, "Swap"),
      h("button", { id: "clear", onClick: update(() => { rows.value = []; }) }, "Clear")),
    h("table", null,
      h("tbody", null,
        h(For, { each: rows, key: "id", children: (row) =>
          h("tr", { class: () => selected.value === row.id ? "danger" : "" },
            h("td", null, row.id),
            h("td", null, h("a", { onClick: update(() => { selected.value = row.id; }) }, row.label)),
            h("td", null, h("button", { onClick: update(() => { rows.value = rows.value.filter((item) => item.id !== row.id); }) }, "x")))
        }))));
  mount(container, app);
}

import { createApp, ref, h } from "vue";
import { buildData } from "./data.js";
export function mountApp(container) {
  createApp({
    setup() {
      const rows = ref([]);
      const selected = ref(null);
      return () => h("div", [
        h("div", [
          h("button", { id: "run", onClick: () => rows.value = buildData(1000) }, "Create 1,000"),
          h("button", { id: "runlots", onClick: () => rows.value = buildData(10000) }, "Create 10,000"),
          h("button", { id: "update", onClick: () => rows.value = rows.value.map((row, i) => i % 10 === 0 ? { ...row, label: row.label + " !!!" } : row) }, "Update"),
          h("button", { id: "swap", onClick: () => { const c = [...rows.value]; const t = c[1]; c[1] = c[998]; c[998] = t; rows.value = c; } }, "Swap"),
          h("button", { id: "clear", onClick: () => rows.value = [] }, "Clear"),
        ]),
        h("table", [h("tbody", rows.value.map((row) =>
          h("tr", { key: row.id, class: selected.value === row.id ? "danger" : "" }, [
            h("td", row.id),
            h("td", [h("a", { onClick: () => selected.value = row.id }, row.label)]),
            h("td", [h("button", { onClick: () => rows.value = rows.value.filter((x) => x.id !== row.id) }, "x")]),
          ])))]),
      ]);
    },
  }).mount(container);
}

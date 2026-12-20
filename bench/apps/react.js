import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { buildData } from "./data.js";
const e = React.createElement;
function App() {
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  return e("div", null,
    e("div", null,
      e("button", { id: "run", onClick: () => setRows(buildData(1000)) }, "Create 1,000"),
      e("button", { id: "runlots", onClick: () => setRows(buildData(10000)) }, "Create 10,000"),
      e("button", { id: "update", onClick: () => setRows((r) => r.map((row, i) => i % 10 === 0 ? { ...row, label: row.label + " !!!" } : row)) }, "Update"),
      e("button", { id: "swap", onClick: () => setRows((r) => { const c = [...r]; const t = c[1]; c[1] = c[998]; c[998] = t; return c; }) }, "Swap"),
      e("button", { id: "clear", onClick: () => setRows([]) }, "Clear")),
    e("table", null, e("tbody", null,
      rows.map((row) => e("tr", { key: row.id, className: selected === row.id ? "danger" : "" },
        e("td", null, row.id),
        e("td", null, e("a", { onClick: () => setSelected(row.id) }, row.label)),
        e("td", null, e("button", { onClick: () => setRows((r) => r.filter((x) => x.id !== row.id)) }, "x")))))));
}
export function mountApp(container) { createRoot(container).render(e(App)); }

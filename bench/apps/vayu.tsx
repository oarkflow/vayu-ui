import { signal, For } from "../../dist/index.js";
import { buildData } from "./data.js";

export function mountApp(container) {
  const rows = signal([]);
  const selected = signal(null);
  const app = (
    <div>
      <div>
        <button id="run" onClick={() => rows.set(buildData(1000))}>Create 1,000</button>
        <button id="runlots" onClick={() => rows.set(buildData(10000))}>Create 10,000</button>
        <button id="update" onClick={() => rows.update((r) => r.map((row, i) => i % 10 === 0 ? { ...row, label: row.label + " !!!" } : row))}>Update</button>
        <button id="swap" onClick={() => rows.update((r) => { const c = [...r]; const t = c[1]; c[1] = c[998]; c[998] = t; return c; })}>Swap</button>
        <button id="clear" onClick={() => rows.set([])}>Clear</button>
      </div>
      <table><tbody>
        <For each={rows} key="id" reuseItems>{(row) => (
          <tr class={selected() === row.id ? "danger" : ""}>
            <td>{row.id}</td>
            <td><a onClick={() => selected.set(row.id)}>{row.label}</a></td>
            <td><button onClick={() => rows.update((r) => r.filter((x) => x.id !== row.id))}>x</button></td>
          </tr>
        )}</For>
      </tbody></table>
    </div>
  );
  container.appendChild(app);
}

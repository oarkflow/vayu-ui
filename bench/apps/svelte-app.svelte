<script>
  import { buildData } from "./data.js";
  let rows = $state([]);
  let selected = $state(null);
</script>
<div>
  <div>
    <button id="run" onclick={() => rows = buildData(1000)}>Create 1,000</button>
    <button id="runlots" onclick={() => rows = buildData(10000)}>Create 10,000</button>
    <button id="update" onclick={() => rows = rows.map((row, i) => i % 10 === 0 ? { ...row, label: row.label + " !!!" } : row)}>Update</button>
    <button id="swap" onclick={() => { const c = [...rows]; const t = c[1]; c[1] = c[998]; c[998] = t; rows = c; }}>Swap</button>
    <button id="clear" onclick={() => rows = []}>Clear</button>
  </div>
  <table><tbody>
    {#each rows as row (row.id)}
      <tr class={selected === row.id ? "danger" : ""}>
        <td>{row.id}</td>
        <td><a onclick={() => selected = row.id}>{row.label}</a></td>
        <td><button onclick={() => rows = rows.filter((x) => x.id !== row.id)}>x</button></td>
      </tr>
    {/each}
  </tbody></table>
</div>

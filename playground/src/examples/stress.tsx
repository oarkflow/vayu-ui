import { useState, For, Show, type ReactNode } from "vayu-ui";
import { Button } from "@/components";

function StressLeaf(props: { id: number; pulse: () => number }) {
  const [clicks, setClicks] = useState(0);
  return (
    <button
      class="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
      onClick={() => setClicks(clicks() + 1)}
      title="Each leaf owns its own state"
    >
      Row {props.id}: {clicks} · pulse {props.pulse}
    </button>
  );
}

function StressInner(props: { id: number; pulse: () => number; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div class="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
      <button
        class="mb-2 text-xs font-medium text-blue-700 dark:text-blue-300"
        onClick={() => setOpen(!open())}
      >
        {() => `${open() ? "Hide" : "Show"} nested child for row ${props.id}`}
      </button>
      <Show when={() => open()}>
        <div class="grid gap-2 border-l-2 border-blue-200 pl-3 dark:border-blue-900">
          <p class="text-xs text-slate-500">Deep child observes pulse {props.pulse}</p>
          {props.children}
        </div>
      </Show>
    </div>
  );
}

function StressMiddle(props: { id: number; pulse: () => number; children?: ReactNode }) {
  const [local, setLocal] = useState(0);
  return (
    <div class="rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
      <div class="mb-2 flex items-center justify-between text-xs">
        <span>Middle component {props.id} · local state {local}</span>
        <button class="rounded bg-slate-200 px-2 py-1 dark:bg-slate-700" onClick={() => setLocal(local() + 1)}>
          Update middle
        </button>
      </div>
      <StressInner id={props.id} pulse={props.pulse}>
        {props.children}
      </StressInner>
    </div>
  );
}

function StressRow(props: { id: number; pulse: () => number }) {
  const [rowState, setRowState] = useState(0);
  return (
    <li class="min-w-0 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
      <div class="mb-2 flex items-center justify-between text-xs">
        <span class="font-semibold">Row {props.id} · state {rowState} · global {props.pulse}</span>
        <button class="rounded bg-blue-100 px-2 py-1 text-blue-800 dark:bg-blue-950 dark:text-blue-200" onClick={() => setRowState(rowState() + 1)}>
          Update row
        </button>
      </div>
      <StressMiddle id={props.id} pulse={props.pulse}>
        <StressLeaf id={props.id} pulse={props.pulse} />
      </StressMiddle>
    </li>
  );
}

export function StressExample() {
  const [rows, setRows] = useState<{ id: number }[]>([]);
  const [pulse, setPulse] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  function loadRows(count: number) {
    const started = performance.now();
    setRows(Array.from({ length: count }, (_, id) => ({ id: id + 1 })));
    setElapsed(performance.now() - started);
  }

  return (
    <div class="space-y-4">
      <div class="rounded-xl bg-blue-50 p-4 text-sm dark:bg-blue-950/40">
        <p class="font-semibold">Nested state and keyed list load</p>
        <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">
          Each row contains stateful components three levels deep. Expand a row to mount a stateful child, then update one row or pulse every visible child.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        {[100, 500, 1000, 2500].map((count) => (
          <Button variant="ghost" onClick={() => loadRows(count)}>{count.toLocaleString()} rows</Button>
        ))}
        <Button onClick={() => setPulse(pulse() + 1)}>Pulse all children ({pulse})</Button>
        <Button variant="ghost" onClick={() => loadRows(0)}>Clear</Button>
        <span class="text-xs text-slate-500">{rows().length.toLocaleString()} rows · update took {elapsed().toFixed(1)} ms</span>
      </div>
      <For each={() => rows()} key="id">
        {(row: { id: number }) => <StressRow id={row.id} pulse={pulse} />}
      </For>
    </div>
  );
}

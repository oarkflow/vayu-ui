import { useState, useMemo, useEffect, useRef, useReducer, useContext, Show } from "vayu-ui";
import { Button } from "@/components";
import { Theme } from "@/components/Theme";

export function HooksExample() {
  const [count, setCount] = useState(0, { name: "count" });
  const double = useMemo(() => count() * 2);
  const [total, dispatch] = useReducer((s: number, a: number) => s + a, 0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const theme = useContext(Theme);
  useEffect(() => {
    document.title = `Vayu Playground (${count()})`;
    return () => { document.title = "Vayu UI Playground"; };
  });
  return (
    <div class="space-y-4">
      <p class="text-sm text-slate-600 dark:text-slate-300">
        Theme from context: <span class="font-semibold">{theme}</span>. Components run once;
        only the bound text nodes update.
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <Button onClick={() => setCount(count() + 1)}>Count: {count} / Double: {double}</Button>
        <Button variant="ghost" onClick={() => dispatch(5)}>Reducer total: {total} (+5)</Button>
        <Button variant="ghost" onClick={() => inputRef.current?.focus()}>Focus input</Button>
      </div>
      <input
        ref={inputRef}
        placeholder="useRef target"
        class="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-800"
      />
      <Show when={() => count() >= 5} fallback={<p class="text-sm text-slate-500">Click 5 times to reveal…</p>}>
        <p class="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">
          Show works — count reached {count}.
        </p>
      </Show>
    </div>
  );
}

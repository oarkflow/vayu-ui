import { For, Switch, Match, cx } from "vayu-ui";
import { Button } from "@/components";

const swatches = [
  ["red", "bg-red-500"], ["orange", "bg-orange-500"], ["amber", "bg-amber-500"],
  ["green", "bg-green-500"], ["teal", "bg-teal-500"], ["blue", "bg-blue-500"],
  ["indigo", "bg-indigo-500"], ["purple", "bg-purple-500"], ["pink", "bg-pink-500"],
];

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-white";

export function CssExample() {
  return (
    <div class="space-y-8">
      <p class="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        Utility classes are extracted from reachable app modules and emitted as a small stylesheet. These examples cover the common layout, color, typography, state, and responsive utilities.
      </p>

      <section class="space-y-3">
        <h3 class="text-base font-semibold">Colors and opacity</h3>
        <div class="flex flex-wrap gap-3">
          <For each={swatches}>
            {(item: string[]) => (
              <div class="space-y-1 text-center text-xs text-slate-500">
                <div class={cx("h-12 w-16 rounded-lg shadow-md transition-transform hover:scale-110", item[1])} />
                <span>{item[0]}</span>
              </div>
            )}
          </For>
          <div class="h-12 w-16 rounded-lg bg-blue-600/50" title="50% opacity" />
          <div class="h-12 w-16 rounded-lg bg-[#7c3aed]" title="Arbitrary color" />
        </div>
      </section>

      <section class="space-y-3">
        <h3 class="text-base font-semibold">Typography</h3>
        <div class="grid gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800 sm:grid-cols-2">
          <div>
            <p class="text-2xl font-bold tracking-tight">Heading and weight</p>
            <p class="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">Readable body text with relaxed line height and a muted color.</p>
          </div>
          <div class="space-y-1">
            <p class="font-mono text-sm">font-mono · code sample</p>
            <p class="text-sm uppercase tracking-widest text-blue-700 dark:text-blue-300">uppercase label</p>
            <p class="truncate text-sm">A long line can truncate cleanly inside a constrained container.</p>
          </div>
        </div>
      </section>

      <section class="space-y-3">
        <h3 class="text-base font-semibold">Responsive layout and spacing</h3>
        <p class="text-xs text-slate-500">Resize the window to see the grid change from one to two to four columns.</p>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <For each={[1, 2, 3, 4]}>
            {(n: number) => (
              <div class="rounded-lg bg-gradient-to-br from-blue-500 to-violet-600 p-4 text-white shadow-lg">
                <p class="text-2xl font-bold">{n}</p>
                <p class="text-xs opacity-80">gradient card</p>
              </div>
            )}
          </For>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 p-4 dark:border-slate-700">
          <span class="text-sm">Flex alignment, gap, padding, and dashed border</span>
          <span class="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Ready</span>
        </div>
      </section>

      <section class="space-y-3">
        <h3 class="text-base font-semibold">Borders, radius, and shadows</h3>
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="rounded-none border border-slate-300 p-4 text-sm dark:border-slate-700">Square · border</div>
          <div class="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm shadow-sm dark:border-blue-900 dark:bg-blue-950">Rounded · subtle shadow</div>
          <div class="rounded-2xl bg-white p-4 text-sm shadow-xl dark:bg-slate-800">Large radius · large shadow</div>
        </div>
      </section>

      <section class="space-y-3">
        <h3 class="text-base font-semibold">Hover, focus, disabled, and group states</h3>
        <div class="flex flex-wrap items-center gap-3">
          <Button>Hover primary</Button>
          <Button variant="ghost">Hover quiet</Button>
          <button class="rounded-lg border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 transition-colors hover:bg-blue-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 dark:text-blue-300">Hover outline</button>
          <button disabled class="cursor-not-allowed rounded-lg bg-slate-200 px-4 py-2 text-sm font-medium text-slate-500 opacity-60 dark:bg-slate-800">Disabled</button>
        </div>
        <div class="group rounded-lg border border-dashed border-slate-300 p-4 dark:border-slate-700">
          <p class="text-sm">Hover or focus this panel to reveal the hint.</p>
          <p class="mt-2 text-sm text-blue-700 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 dark:text-blue-300">Group state revealed this message.</p>
          <button class="mt-2 rounded px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500">Focus me with Tab</button>
        </div>
      </section>

      <section class="space-y-3">
        <h3 class="text-base font-semibold">Form controls</h3>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="space-y-1 text-sm">
            <span class="font-medium">Text input</span>
            <input class={inputClass} placeholder="Focus to see the ring" />
          </label>
          <label class="space-y-1 text-sm">
            <span class="font-medium">Select menu</span>
            <select class={inputClass}>
              <option>Choose a size</option><option>Small</option><option>Medium</option><option>Large</option>
            </select>
          </label>
        </div>
        <label class="flex items-center gap-2 text-sm"><input type="checkbox" checked class="h-4 w-4 accent-blue-600" /> Accent color utility</label>
      </section>

      <section class="space-y-3">
        <h3 class="text-base font-semibold">Animation, transforms, and arbitrary values</h3>
        <div class="flex flex-wrap items-center gap-5 rounded-xl bg-slate-50 p-5 dark:bg-slate-800">
          <span class="inline-flex h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" title="spin" />
          <span class="animate-pulse rounded-full bg-green-500 px-3 py-1 text-xs font-semibold text-white">pulse</span>
          <span class="animate-bounce text-sm">bounce</span>
          <span class="rounded-md bg-slate-900 px-2 py-1 font-mono text-xs text-white dark:bg-white dark:text-slate-900">dark variant</span>
          <span class="w-[37px] truncate text-sm" title="w-[37px]">Arbitrary width value</span>
          <span class="rounded bg-violet-100 px-2 py-1 text-xs text-violet-800 dark:bg-violet-950 dark:text-violet-200">Arbitrary color above</span>
        </div>
      </section>

      <section class="space-y-3">
        <h3 class="text-base font-semibold">Conditional rendering</h3>
        <Switch fallback={<p class="text-sm text-slate-500">Switch fallback</p>}>
          <Match when={true}>
            <p class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Switch and Match output can use the same utilities.</p>
          </Match>
        </Switch>
      </section>
    </div>
  );
}

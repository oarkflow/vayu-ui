import { useState, For, defineStore, cx } from "vayu-ui";
import { Button } from "@/components";

const useTodos = defineStore("playground-todos", {
  state: () => ({
    items: [
      { id: 1, text: "Try the utility CSS", done: true },
      { id: 2, text: "Submit the form below", done: false },
    ],
  }),
  getters: { remaining: (s: any) => s.items.filter((i: any) => !i.done).length },
  actions: {
    add(this: TodoStore, text: string) { this.items = [...this.items, { id: Date.now(), text, done: false }]; },
    toggle(this: TodoStore, id: number) {
      this.items = this.items.map((i: any) => (i.id === id ? { ...i, done: !i.done } : i));
    },
  },
});

type TodoStore = {
  items: { id: number; text: string; done: boolean }[];
  remaining: number;
  add(text: string): void;
  toggle(id: number): void;
};

export function StoreExample() {
  const todos = useTodos() as TodoStore;
  const [draft, setDraft] = useState("");
  return (
    <div class="space-y-3">
      <form
        class="flex gap-2"
        onSubmit={(e: Event) => {
          e.preventDefault();
          if (draft().trim()) { todos.add(draft().trim()); setDraft(""); }
        }}
      >
        <input
          value={draft}
          onInput={(e: any) => setDraft(e.target.value)}
          placeholder="New todo…"
          class="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
        />
        <Button>Add</Button>
      </form>
      <ul class="divide-y divide-slate-100 dark:divide-slate-800">
        <For each={() => todos.items} key="id">
          {(item: any) => (
            <li class="flex items-center gap-3 py-2">
              <input type="checkbox" checked={item.done} onChange={() => todos.toggle(item.id)} class="h-4 w-4 accent-blue-600" />
              <span class={cx("text-sm", item.done && "text-slate-400 line-through")}>{item.text}</span>
            </li>
          )}
        </For>
      </ul>
      <p class="text-xs text-slate-500">{() => `${todos.remaining} remaining`}</p>
    </div>
  );
}

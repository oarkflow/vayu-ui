import { createQuery, createMutation, Show, For } from "vayu-ui";
import { Button } from "@/components";

export function DataExample() {
  const users = createQuery(["playground-users"], async () => {
    await new Promise((r) => setTimeout(r, 600));
    return [
      { id: 1, name: "Ada Lovelace", role: "Engineer" },
      { id: 2, name: "Grace Hopper", role: "Admiral" },
      { id: 3, name: "Sujit", role: "Framework author" },
    ];
  });
  const save = createMutation(async (name: string) => {
    await new Promise((r) => setTimeout(r, 500));
    return `Saved ${name} at ${new Date().toLocaleTimeString()}`;
  });
  return (
    <div class="space-y-3">
      <Show
        when={() => users.isLoading()}
        fallback={
          <ul class="grid gap-2 sm:grid-cols-3">
            <For each={() => users.data() || []} key="id">
              {(user: any) => (
                <li class="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  <p class="text-sm font-semibold">{user.name}</p>
                  <p class="text-xs text-slate-500">{user.role}</p>
                </li>
              )}
            </For>
          </ul>
        }
      >
        <p class="animate-pulse text-sm text-slate-500">Loading users…</p>
      </Show>
      <div class="flex items-center gap-3">
        <Button onClick={() => users.refetch()}>Refetch</Button>
        <Button variant="ghost" onClick={() => save.mutate("profile")}>
          {() => (save.isLoading() ? "Saving…" : "Run mutation")}
        </Button>
        <Show when={() => save.status() === "success"}>
          <span class="text-sm text-green-600">{() => save.data()}</span>
        </Show>
      </div>
    </div>
  );
}

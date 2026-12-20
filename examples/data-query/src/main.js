import { h, mount, Show, For, createQuery, createMutation, defaultQueryClient } from "../../../dist/index.js";

let db = [{ id: 1, name: "Ada" }, { id: 2, name: "Grace" }];
const api = {
  list: async () => { await new Promise((r) => setTimeout(r, 10)); return [...db]; },
  add: async (name) => { await new Promise((r) => setTimeout(r, 10)); db.push({ id: Date.now(), name }); return db; },
};

function App() {
  const users = createQuery(["users"], api.list, { staleTime: 5000 });
  const add = createMutation(api.add, { invalidate: [["users"]] });
  return h("main", null,
    h("h1", null, "Users"),
    h(Show, { when: users.isLoading, fallback: () =>
      h("ul", null, h(For, { each: () => users.data() || [], key: "id" },
        (u) => h("li", null, u.name))) },
      () => h("p", null, "Loading...")),
    h("button", { onClick: () => add.mutate("Sujit") }, "Add Sujit"),
    h("button", { onClick: () => users.refetch() }, "Refetch"));
}
mount(App, document.getElementById("app"));

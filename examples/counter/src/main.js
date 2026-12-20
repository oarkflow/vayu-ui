import { signal, computed, h, mount } from "../../../dist/index.js";

function App() {
  const count = signal(0);
  const double = computed(() => count() * 2);
  return h("main", null,
    h("h1", null, "Counter"),
    h("button", { onClick: () => count.update((n) => n + 1) },
      "Count: ", count, " / Double: ", double));
}
mount(App, document.getElementById("app"));

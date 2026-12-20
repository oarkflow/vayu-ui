import { signal, computed, mount } from "../../dist/index.js";
function App() {
  const count = signal(0);
  const double = computed(() => count() * 2);
  return <button onClick={() => count.update((n) => n + 1)}>Count: {count} / {double}</button>;
}
mount(App, document.getElementById("app"));

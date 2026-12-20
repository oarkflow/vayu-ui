import { createSignal, createMemo, flush } from "solid-js";
import { render } from "@solidjs/web";
import h from "@solidjs/h";
function App() {
  const [count, setCount] = createSignal(0);
  const double = createMemo(() => count() * 2);
  return h("button", { onClick: () => { setCount((n) => n + 1); flush(); } },
    "Count: ", count, " / ", double);
}
render(App, document.getElementById("app"));

import { computed, signal } from "@oarkflow/lithe/signals";
import { h, mount } from "@oarkflow/lithe/dom";

const count = signal(0);
const double = computed(() => count.value * 2);
mount(document.getElementById("app"), h("button", {
  onClick: () => { count.value++; },
}, "Count: ", count, " / ", double));

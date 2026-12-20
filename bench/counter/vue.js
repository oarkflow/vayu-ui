import { createApp, ref, computed, h } from "vue";
createApp({
  setup() {
    const count = ref(0);
    const double = computed(() => count.value * 2);
    return () => h("button", { onClick: () => count.value++ }, `Count: ${count.value} / ${double.value}`);
  },
}).mount("#app");

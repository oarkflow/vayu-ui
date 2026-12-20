import { signal, computed } from "vayu-ui";

export default function App() {
  const count = signal(0);
  const double = computed(() => count() * 2);
  return (
    <main>
      <h1>Counter</h1>
      <button onClick={() => count.update((n) => n + 1)}>
        Count: {count} / Double: {double}
      </button>
    </main>
  );
}

import { signal } from "vayu-ui";

export default function App() {
  const count = signal(0, { name: "count" });
  return (
    <main>
      <h1>Count: {count}</h1>
      <button onClick={() => count.update((n) => n + 1)}>+1</button>
    </main>
  );
}

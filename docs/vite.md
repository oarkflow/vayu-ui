# Using Vayu with Vite

The Vayu CLI (`vayu dev` / `vayu build`) needs no other bundler. If you already
have a Vite setup, the compiler ships a plain Vite plugin (no `vite`
dependency).

```js
// vite.config.js
import { defineConfig } from "vite";
import { vitePlugin } from "vayu/compiler";

export default defineConfig({
  // Vayu compiles .tsx/.jsx itself; turn off Vite's own JSX transform.
  // Vite 8+ uses Oxc, earlier versions use esbuild:
  oxc: false,            // esbuild: false on Vite 5–7
  plugins: [vitePlugin()],
  build: {
    // The compiler is build-time only; keep its Node imports out of browser output.
    rollupOptions: { external: [/^node:/, "typescript"] },
  },
});
```

```tsx
// src/main.tsx
import { useState, createApp } from "vayu";

function App() {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n() + 1)}>Count: {n}</button>;
}
createApp(App).mount(document.getElementById("app")!);
```

`vitePlugin(options)` forwards `options` to `compile()`, for example
`vitePlugin({ hydrate: true })` for apps that hydrate server-rendered HTML.
Compile the server bundle with `target: "server"` and the same `hydrate` flag
(see [rendering modes](rendering-modes.md)).

Requirements: `typescript` (peer dependency of the compiler) must be installed.
The utility CSS generator and `@import "vayu/kit.css"` inlining are features of
the Vayu CLI; with Vite import the kit stylesheet from JavaScript
(`import "vayu/kit.css"`) or use Vite's own CSS pipeline.

This setup is exercised against Vite 8 (a production build whose output was run
in a DOM). HMR in `vite dev` uses Vite's default full-reload behavior; Vayu's
component-level HMR is a feature of `vayu dev`.

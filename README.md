# Vayu UI

Written in **TypeScript** (`src/` feature folders, strict `tsc` build to `dist/` with
declarations). Compiler-first, fine-grained reactive frontend framework.
**No virtual DOM. No component re-renders. Zero runtime dependencies.**

Components are composable functions returning JSX, like React — props,
children, context, hooks. The one difference: a component runs **once**, so
state is an accessor. Read it with `count()` in logic, or put `{count}`
straight in JSX and only that text node updates. TSX compiles to cached
`<template>` clones plus direct bindings.

```tsx
import { useState, useMemo, createApp, type ReactNode } from "vayu";

function Card(props: { title: string; children?: ReactNode }) {
  return (
    <section>
      <h2>{props.title}</h2>
      {props.children}
    </section>
  );
}

function App() {
  const [count, setCount] = useState(0);
  const double = useMemo(() => count() * 2);
  return (
    <Card title="Counter">
      <button onClick={() => setCount(count() + 1)}>
        Count: {count} / Double: {double}
      </button>
    </Card>
  );
}

createApp(App).mount(document.getElementById("app")!);
```

Hooks: `useState`, `useEffect` (with cleanup), `useMemo`, `useRef`,
`useReducer`, `useCallback`, `useContext`, `useId`, `useTransition`.
Signals (`signal`/`computed`) remain available underneath for stores and
fine-grained control.

## SVG icons

Use any of the 50,939 icons in 31 families from the pinned `react-icons` catalog.
They render as native Vayu SVGs with no React runtime.

```tsx
import { FiSearch } from "vayu/icons/fi";
import { FaGithub } from "vayu/icons/fa6";

<button aria-label="Search"><FiSearch size={20} /></button>
```

Open the [icon gallery](http://127.0.0.1:5173/icons) during `pnpm dev`.
The [icon guide](docs/icons.md) covers accessible labels, customization,
dynamic loading, component overrides and pack credits.

## Why

<!-- bench:start -->
| | Vayu 2.1.3 | Solid 2.0.5 | Svelte 5.61.1 | Vue 3.5.48 | React 19.3.1 |
| --- | --- | --- | --- | --- | --- |
| Counter app, Brotli | **3,185 B** | 17,556 B | 19,865 B | 24,258 B | 59,382 B |
| Rows app, Brotli | **6,072 B** | 19,841 B | 23,242 B | 24,758 B | 59,954 B |
| Virtual DOM | No | No | No | Yes | Yes |
| Component re-renders | Never | Never | Never | Yes | Yes |
| Runtime dependencies | 0 | 0 | 0 | 0 | 0 |

Measured 2026-12-23 (Apple M2 Pro x10, Node v22.23.5, happy-dom 21.0.4); see [methodology and row-operation timings](bench/results.md).
Regenerate with `pnpm bench && pnpm bench:readme`.
<!-- bench:end -->

## Install / create

```bash
pnpm dlx vayu create my-app
pnpm dlx vayu create my-app --pwa  # manifest, install icons, offline shell
cd my-app
pnpm install
pnpm dev        # dev server with component HMR
pnpm build      # optimized production build: tree-shaken, minified, code-split, content-hashed JS + one CSS file
                # (--no-bundle for plain unbundled ESM + import map)
pnpm exec vayu build --single-file --root . # one tree-shaken JS bundle + one CSS file
pnpm preview    # serve dist/
```

Dev and preview bind to `127.0.0.1` by default. Set `--host 0.0.0.0` to expose
either server to the network; the CLI prints a warning when using a non-loopback
host. `vayu create <directory>` protects existing scaffold files; pass
`--force` only when you want those files replaced.

## Import aliases

The CLI recognizes TypeScript `compilerOptions.paths` in `tsconfig.json` for
both `dev` and `build`. `@/*` and `~/*` default to `src/*`; configure any
additional aliases once and use them in normal imports:

```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "~/*": ["src/*"],
      "$lib/*": ["src/lib/*"],
      "components/*": ["src/components/*"]
    }
  }
}
```

The build rewrites app aliases and extensionless TypeScript imports to valid
relative ESM paths, while preserving package imports for the import map or
bundler.

## Framework imports

The main entry point includes the router, store, data, forms, server,
devtools and testing utilities. Import SVG components by family as shown above.

```ts
import {
  signal, computed, createApp,          // core
  createRouter, Router, Link,           // router
  defineStore,                          // store
  createQuery, createMutation,          // data
  createForm, validators,               // forms
  renderToString, Island,               // server
} from "vayu";
```

Subpath imports (`vayu/router` etc.) still work if you prefer them.
Load the build-time compiler in Node scripts via
`await loadCompiler()` — app code never imports it. If you bundle with
esbuild/Vite/webpack, externalize `node:*` and `typescript` (Node-only
dynamic imports behind `prerender`/`loadCompiler`); the default CLI build already does this.

## What's included

- **Core** (`vayu`): `signal`, `computed`, `createEffect`, `batch`,
  `startTransition`, context, ownership/disposal, `Show`/`Switch`/`For`
  (keyed, minimal-move LIS, fragment-batched insertion)/`Index`/`Portal`/
  `ErrorBoundary`/`Suspense`/`Dynamic`, hyperscript `h()` and JSX runtime.
- **Compiler** (`loadCompiler()` in Node scripts): TSX → template cloning + bindings,
  reactive prop getters, server target, CSS scoping, file-route generation,
  Vite plugin. Build-time only; needs the `typescript` peer dependency.
- **Router**: history/hash/memory, nested layouts, typed
  params, loaders with abort, guards, prefetch, lazy routes, active links,
  scroll restoration, file-based routing generation.
- **Store**: deep fine-grained `createStore`, `defineStore`
  with actions/getters/subscriptions/reset/persistence.
- **Data**: query cache (dedupe, stale time, retry,
  invalidation, GC), mutations with optimistic rollback, resources,
  server-function client stubs.
- **Forms**: React Hook Form-like `useForm` — `register` with validation
  rules, `handleSubmit`, `formState` (errors/isSubmitting/isDirty/touched),
  `Controller`, `useFieldArray`, `FormProvider`, resolver support; plus the
  original `createForm` field signals.
- **Components**: headless, accessible, variant/config driven, `className` on everything; calendar, date/time/range pickers,
  slider, combobox and multi-select included, plus an optional styled kit (`vayu/kit.css`)
  (shadcn/ui style, with conflict-aware class merging). See [docs/components.md](docs/components.md).
- **Utility CSS**: Tailwind-like, zero dependencies. Write
  `class="px-4 py-2 bg-blue-600 hover:bg-blue-700 md:flex dark:bg-slate-900"`
  and the dev/build CLI scans your source and generates only the CSS you
  use, with preflight normalization included. Variants, arbitrary values,
  opacity modifiers, `@apply`, `cx()`, custom theme/utilities via
  `generateCss()`.
- **Shims/normalization**: preflight CSS reset plus `installShims()`
  (structuredClone, Array/String.at, Object.hasOwn, requestIdleCallback,
  ResizeObserver/IntersectionObserver fallbacks — only what's missing).
- **Server**: SSR string + streaming, SSG prerender,
  islands (load/idle/visible/interaction), resumable actions with a ~0.5 kB
  inline loader, server functions, fetch-standard handler for
  Node/Bun/Deno/edge plus a Node http adapter.
- **Tooling**: CLI (`create`/`dev`/`build`/`preview`), component HMR in dev
  (hot-swap in place, props and named-signal state preserved), devtools
  overlay, testing utilities, full TypeScript types.

Rendering modes per route/component: CSR, SSR + streaming, SSG with zero JS,
islands, resumable actions, server-only components. See
[docs/rendering-modes.md](docs/rendering-modes.md).

## Examples

Each has a README and `./test.sh`:

- `examples/counter` — signals, computed, compiler output
- `examples/todo-store-forms` — store + forms + keyed list
- `examples/router-app` — nested layouts, params, 404
- `examples/data-query` — query cache + mutation invalidation
- `examples/ssr-islands` — SSR, islands, resumable actions, server functions
- `examples/ssr-hydration` — node-claiming hydration, zero mismatches
- `examples/benchmark-rows` — js-framework-benchmark style rows app

## Develop this repo

See [Production readiness](docs/production-readiness.md) for release checks,
deployment considerations and remaining test coverage. Bundle sizes are
enforced per example app and per subpath (`pnpm bench:size`). See
[CONTRIBUTING.md](CONTRIBUTING.md) before sending a change.
See [Using Vayu with Vite](docs/vite.md) for the Vite plugin.
See [TypeScript and JSX](docs/typescript.md) for element typing, control prop
types and custom-element declarations.
See [Project configuration](docs/configuration.md) to change source/public/output
paths, deployment base, server defaults and build chunking.

```bash
pnpm install
pnpm dev          # playground app with HMR (http://localhost:5173)
pnpm build        # playground/dist with hydration markers and size report
pnpm preview      # serve playground/dist
pnpm lint         # Biome lint
pnpm test         # framework, component and robustness tests (leaks, hydration, fuzzing)
pnpm test:coverage # same, with coverage thresholds
pnpm check        # lint, tests, TypeScript consumer checks, size budgets, README table freshness
pnpm test:browser # both build modes + axe-core a11y scans (BROWSER=chromium|firefox|webkit, DEVICE="iPhone 13")
pnpm test:sr      # virtual screen reader over the playground in a real browser
pnpm test:sr:real # real VoiceOver/NVDA via Guidepup (takes over the machine; see docs/accessibility.md)
pnpm pack:check   # verify the tarball, CLI exports and consumer types
pnpm bench        # bundle sizes + row operations vs React/Solid/Vue/Svelte (happy-dom)
pnpm bench:browser # the same row operations in a real browser (bench/browser-results.*.md)
pnpm bench:readme # regenerate the comparison table above from bench/results.json
pnpm publish      # publish the library to npm (runs tests, examples and package verification)
pnpm release      # guided publish: login/version checks, pack preview, confirm, publish
```

## Known limits

- Node-claiming hydration requires compiling both bundles with
  `{ hydrate: true }` (CLI: `vayu build --hydrate`). Components authored
  with `h()`/jsx-runtime without compiler markers fall back to takeover;
  mismatches are counted on `dispose.mismatches` and fall back per-node.
- Resumability covers serialized actions and island props, not full
  reactive-graph serialization like Qwik.
- HMR preserves props and named-signal state (`signal(v, {name})`);
  unnamed local state resets on swap, and entry/non-component module edits
  fall back to full reload.
- Ecosystem is young: a headless component library with an optional styled kit (docs/components.md), but no devtools browser extension yet
  (the in-page devtools overlay exists). The default build requires `esbuild` (a devDependency in scaffolded apps).
  Devtools overlay and testing utilities are included.
- The default benchmark runs in happy-dom; real-browser numbers from `pnpm bench:browser`
  are written to `bench/browser-results.<browser>.md` and depend on your hardware.
- Hydration validates each claimed element's static shape against the client template and
  replaces mismatching subtrees with fresh nodes (counted in `dispose.mismatches`); it does
  not compare text content or attributes, which are bound on the client.
- Screen-reader coverage is a virtual screen reader in three browser engines plus a Guidepup harness for real VoiceOver/NVDA that runs on demand ([docs/accessibility.md](docs/accessibility.md)); a human pass with real assistive technology is still part of releasing.

## License

MIT for Vayu UI. See [SVG icon sources and credits](docs/icons.md#sources-and-updates) for individual icon licenses.

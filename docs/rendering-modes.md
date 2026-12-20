# Rendering modes

Pick per route or component:

| Mode | How | JS shipped |
| --- | --- | --- |
| CSR | `mount(App, el)` | App bundle |
| SSR + claiming hydration | compile `{hydrate:true}` both sides, `renderToString` + `hydrate` | App bundle |
| SSR streaming | `renderToStream` / `renderToReadableStream` | App bundle |
| SSG | `prerender({ routes, outDir })` | 0 for static pages |
| Islands | `<Island name strategy component props>` + `hydrateIslands(registry)` | Only island chunks, on load/idle/visible/interaction |
| Resumable actions | `action("inc", [1])` as handler + `resumeLoaderScript(map)` | ~0.5 kB loader; handler chunk on first click |
| Server functions | `defineServerFn` + `serverFn(id)` client stub | Stub only |

Static content should be SSG or SSR with islands: zero JavaScript until the
user interacts. Dashboards and highly interactive apps should be CSR or SSR
with claiming hydration: compile the server bundle with
`{ target: "server", hydrate: true }` and the client bundle with
`{ hydrate: true }` (CLI: `vayu-ui build --hydrate`). Templates then carry
`data-vb` ids and `<!--vb:id-->` slot markers in both outputs, and
`hydrate()` claims the SSR DOM nodes by identity — static structure, dynamic
text, nested components, `Show`, and keyed `For` rows are reused, bindings
attach to the claimed nodes, and markers are stripped afterwards.
Mismatches fall back to fresh nodes per subtree and are counted on
`dispose.mismatches` (set `window.__VAYU_HYDRATE_DEBUG = true` for traces).
The same hydrate-compiled bundle also mounts fresh when there is no SSR HTML.

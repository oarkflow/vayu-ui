# Production readiness

The release checks target the framework, its packaged API and the playground.
Use application-specific tests for the user journeys and deployment environment
your product depends on.

| Area | Coverage in this repository | Remaining work for broader coverage |
| --- | --- | --- |
| DOM and lifecycle | Keyed row replacement, cleanup, cancelled mounts, stale promises, ARIA state, subscription-leak and heap-growth tests, hydration recovery from extra/missing/wrong/truncated server HTML, compiler fuzzing | Multi-hour memory profiles in a real browser; text/attribute-level hydration drift is not detected |
| Routing | Initial guards, loader cancellation, lazy imports, retry views, history paths and nested navigation | Back/forward guard edge cases across browser engines |
| Data and SSR | Query deduplication, cancellation, cache snapshots, concurrent renders, streaming shell and Node disconnect cleanup | Sustained concurrent traffic, slow upstream services and deployment proxy buffering |
| SVG icons | Every export checked and server-rendered, individual browser interactions, SSR root claiming and SVG reference IDs | Visual regression testing across all families and themes |
| Tooling | Strict TypeScript consumers, HMR, example apps, packaged exports and CLI, Chromium/Firefox/WebKit smoke tests of both output modes, axe-core WCAG A/AA scans of playground pages, virtual screen-reader transcripts and focus-management checks in all three engines, iPhone/Pixel emulation, Vite 8 build, Linux/macOS/Windows CI, lint and coverage thresholds | A human pass with real screen readers each release ([checklist](accessibility.md)); the real VoiceOver/NVDA harness has not yet run on CI runners; physical mobile devices |
| Public API | Typed signal tuples, read-only derived values, query results, route params, icon components, native HTML/SVG JSX attributes, and typed Button/Toggle/Progress/Separator/Avatar/TextField/DatePicker props; server function client/server signatures and request limits | Component-specific types for the remaining compound widgets and stricter route option types |

## Release checks

Use the pinned pnpm version and the workspace lockfile. CI runs on Node 22
and 24. The Chrome check uses Node 22 and accepts a `CHROME_BIN` path.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test:examples
pnpm test:browser
pnpm pack:check
pnpm build
```

`pnpm bench:size` also enforces per-subpath Brotli budgets (`bench/subpath-size.mjs`) and a tree-shaking probe,
so a feature that stops being tree-shakeable fails the check. `pnpm bench:browser` measures row operations
in a real browser; CI runs it with a coarse regression gate (`BENCH_MAX_RATIO`).
The size report measures the shipped playground and tree-shaken framework
examples, not the full icon catalog. `vayu` and `vayu-counter` Brotli budgets
default to 7,500 B and 3,800 B; set `VAYU_APP_BROTLI_BUDGET` or
`VAYU_COUNTER_BROTLI_BUDGET` to adjust them. Icon imports remain per-icon and
the catalog does not count toward those app budgets. The package check creates a temporary archive,
imports every public module and typechecks a standalone TypeScript consumer.
It does not publish the package.

## Application integration

- Mount an explicit `pending` view and `errorFallback={(error, retry) => ...}`
  on `Router` for route loaders. A failed client-side lazy import can also be
  retried. Route changes abort superseded loaders, so pass their signal to
  upstream fetch calls.
- Create stores and queries during synchronous component setup. Each SSR
  render has a separate scope. Values created at module level and explicitly
  shared clients remain shared. Across an `await`, retain explicit references
  to request-specific state.
- Use a fresh `QueryClient` per request for explicit prefetching. Serialize only
  data intended for the browser with `serializeState(client.dehydrate())`.
  Restore it using `client.hydrate(snapshot)` before mounting and choose a
  suitable `staleTime`. Use `cancelQueries(["users"])` to abort matching queries.
- Compile server and client templates with hydration enabled and monitor
  `dispose.mismatches`. Verify real deployments flush streamed HTML before
  slow children resolve.
- Test the chosen base path, asset URLs and refresh behavior on the target host.
  Keep older hashed chunks available during a rollout for clients with open tabs.
- Use the Fetch-standard `createRequestHandler` with the Node adapter or export
  it from a Fetch runtime entry point. Follow [deployment guidance](deployment.md)
  for streaming, public hosting, origin allowlists and request limits.
- Vayu has no React Server Components protocol. Its supported server rendering
  model is SSR/SSG with claiming hydration, islands, and resumable actions;
  applications needing RSC semantics need a separate framework integration.

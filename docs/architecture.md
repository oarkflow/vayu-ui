# Architecture

## Principles

1. **Compiler first, tiny runtime.** Static JSX becomes one cached
   `<template>` clone; only dynamic parts get bindings. The runtime that
   ships is signals + DOM bindings, nothing else unless imported.
2. **No virtual DOM, no re-renders.** Components are setup functions that run
   once. Updates are fine-grained: signal → subscribed text/attr/insertion.
3. **Pay only for what you import.** Router, store, data, forms, server are
   separate entry points with `sideEffects: false`.
4. **Every rendering mode.** CSR, SSR streaming, SSG zero-JS, islands,
   resumable actions — chosen per route/component, not per app.
5. **Measured claims.** CI reports bundle sizes without imposing a size limit.
   Benchmarks record dependency versions, hardware and date.

## Source layout

Implementations live under feature folders: `core`, `dom`, `router`, `state`,
`data`, `forms`, `server`, `styles`, `compiler`, `devtools`, `testing`, and
`cli`. Small top-level files such as `src/router.ts` re-export their feature
module to preserve the package's existing subpath exports. The main entry
imports feature modules directly, so bundlers can still tree-shake individual
exports.

## Reactive graph

Push-pull with version counters. A signal write marks direct subscribers
dirty and transitive subscribers "maybe", notifying *all* subscribers before
flushing effects (diamond graphs never observe a stale branch). Computeds
are lazy: they recompute on read only when a source version changed.
Effects flush synchronously by default (input path), batch with `batch()`,
defer with `startTransition()`. Ownership tree gives deterministic disposal
of effects, listeners, and child components.

## Compiler

`vayu-ui/compiler` parses TSX with the TypeScript compiler API and emits:

- intrinsic subtrees → `template(html)` clone + `bindText`/`bindAttr`/
  `bindClass`/`bindStyle`/`on`/`insert` bindings at known child-node paths;
- component children inside templates → placeholder comment + `insert`;
- components → `createComponent` with reactive prop getters, so children
  track parent signals without re-rendering;
- server target → `h()` calls building SSR descriptors;
- types stripped via `transpileModule`.

## Lists

Keyed `For` keeps a key → {node, owner, index-signal} map, removes vanished
rows with disposal, re-creates rows whose item object changed under the same
key, and moves DOM nodes minimally via longest-increasing-subsequence.
Contiguous insertions are batched through a `DocumentFragment` (one
`insertBefore` per row is O(n²) in some DOMs and forces layout work).

For in-place field updates, keep stable item objects with signal fields or
use a store; replacing the object re-creates the row by design.

## Security

Text is always escaped (DOM text nodes client-side, HTML escaping in SSR).
`innerHTML` is explicit opt-in. Serialized state escapes `</script>`.
Resume loader supports CSP nonces. Server functions are POST-only JSON with
error mapping; add your own auth in the handler.

## Hydration claiming

With `{ hydrate: true }` the compiler assigns binding ids in document order
in both targets: elements get `data-vb="id"`, dynamic slots are wrapped in
`<!--vb:id-->...<!--/vb:id-->` marker pairs. The client template carries the
same ids, so `hydrate()` resolves bindings against the SSR tree
(`claimEl`/`insertClaim`) instead of cloning. Slot contents are adopted:
text nodes update in place, nested component roots and `For` rows are
claimed by identity, control-flow descriptors stay reactive. Scoped lookup
skips nested slot contents, so ids only need to be unique per template.

## HMR

Dev compiles wrap exported components in `hot("file:Name", Component)`. The
proxy tracks live instances with their props and an anchor comment; when the
dev server pushes an update over SSE, the client re-imports the edited
module, `hot()` receives the new implementation, and instances re-render in
place. Named signals are snapshotted and restored across the swap. CSS edits
swap the stylesheet; entry or non-component edits fall back to full reload.
Production compiles contain no HMR code.

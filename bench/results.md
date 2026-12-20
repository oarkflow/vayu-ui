# Benchmark results

Measured 2026-12-19 on Apple M2 Pro x10, Node v22.23.5, happy-dom 21.0.4.

Versions: Vayu UI 2.1.1, Lithe 1.1.9, React 19.3.1, Solid 2.0.5 (+ @solidjs/web 2.0.5), Vue 3.5.48, Svelte 5.61.1. Bundled with esbuild 0.28.2, minified, production.

Methodology: identical rows app (buttons + keyed table) per framework. Vayu and Svelte compiled from TSX/.svelte source; Vayu enables keyed For reuseItems so same-key object replacements retain row DOM; Lithe uses its native keyed For controller and signal API; React and Vue via their runtime h()/createElement; Solid via @solidjs/h hyperscript (no Solid JSX babel plugin in this bench, which may disadvantage Solid). Update replaces every 10th row object with a new object (same id).

**Caveat:** DOM operations ran in happy-dom, not a real browser. Treat timings as directional; background machine load and DOM emulation affect them. Bundle sizes are for these exact package versions and build settings. For a browser verdict run `bench/browser.html` in Chrome on dedicated hardware (js-framework-benchmark style).

## Counter app bundle size

| Framework | Raw | Gzip | Brotli |
| --- | --- | --- | --- |
| vayu 2.1.1 | 7766 B | 3055 B | 2743 B |
| lithe 1.1.9 | 22273 B | 7586 B | 6840 B |
| solid 2.0.5 | 48637 B | 19220 B | 17556 B |
| svelte 5.61.1 | 58914 B | 22012 B | 19865 B |
| vue 3.5.48 | 67416 B | 26664 B | 24258 B |
| react 19.3.1 | 222868 B | 68989 B | 59382 B |

## Rows app bundle size (1,000-row table workload)

| Framework | Raw | Gzip | Brotli |
| --- | --- | --- | --- |
| vayu 2.1.1 | 13828 B | 5523 B | 5024 B |
| lithe 1.1.9 | 40495 B | 13002 B | 11694 B |
| solid 2.0.5 | 54733 B | 21690 B | 19841 B |
| svelte 5.61.1 | 68617 B | 25867 B | 23242 B |
| vue 3.5.48 | 68745 B | 27268 B | 24758 B |
| react 19.3.1 | 224189 B | 69639 B | 59954 B |

## Row operations, median ms (happy-dom, lower is better)

| Framework | Create 1k | Update 10th | Swap | Select | Clear | Create 10k |
| --- | --- | --- | --- | --- | --- | --- |
| vayu 2.1.1 | 57.6 | 3 | 2.6 | 2.4 | 9.4 | 778.8 |
| lithe 1.1.9 | 50.9 | 7 | 2.4 | 2.4 | 9.3 | 687.1 |
| solid 2.0.5 | 49.5 | 7.5 | 2.5 | 2.4 | 8.8 | 546.3 |
| svelte 5.61.1 | 41.4 | 5 | 4.1 | 2.4 | 7.9 | 708 |
| vue 3.5.48 | 42.6 | 4 | 3.8 | 2.4 | 7.2 | 497.9 |
| react 19.3.1 | 46.7 | 3.3 | 21.5 | 2.4 | 15.9 | 633.5 |

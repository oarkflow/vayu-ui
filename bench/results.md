# Benchmark results

Measured 2026-12-23 on Apple M2 Pro x10, Node v22.23.5, happy-dom 21.0.4.

Versions: Vayu UI 2.1.3, Lithe 1.1.9, React 19.3.1, Solid 2.0.5 (+ @solidjs/web 2.0.5), Vue 3.5.48, Svelte 5.61.1. Bundled with esbuild 0.28.2, minified, production.

Methodology: identical rows app (buttons + keyed table) per framework. Vayu and Svelte compiled from TSX/.svelte source; Vayu enables keyed For reuseItems so same-key object replacements retain row DOM; Lithe uses its native keyed For controller and signal API; React and Vue via their runtime h()/createElement; Solid via @solidjs/h hyperscript (no Solid JSX babel plugin in this bench, which may disadvantage Solid). Update replaces every 10th row object with a new object (same id).

**Caveat:** DOM operations ran in happy-dom, not a real browser. Treat timings as directional; background machine load and DOM emulation affect them. Bundle sizes are for these exact package versions and build settings. For a browser verdict run `bench/browser.html` in Chrome on dedicated hardware (js-framework-benchmark style).

## Counter app bundle size

| Framework | Raw | Gzip | Brotli |
| --- | --- | --- | --- |
| vayu 2.1.3 | 9119 B | 3537 B | 3185 B |
| lithe 1.1.9 | 22273 B | 7586 B | 6840 B |
| solid 2.0.5 | 48637 B | 19220 B | 17556 B |
| svelte 5.61.1 | 58914 B | 22012 B | 19865 B |
| vue 3.5.48 | 67416 B | 26664 B | 24258 B |
| react 19.3.1 | 222868 B | 68989 B | 59382 B |

## Rows app bundle size (1,000-row table workload)

| Framework | Raw | Gzip | Brotli |
| --- | --- | --- | --- |
| vayu 2.1.3 | 16616 B | 6678 B | 6072 B |
| lithe 1.1.9 | 40495 B | 13002 B | 11694 B |
| solid 2.0.5 | 54733 B | 21690 B | 19841 B |
| svelte 5.61.1 | 68617 B | 25867 B | 23242 B |
| vue 3.5.48 | 68745 B | 27268 B | 24758 B |
| react 19.3.1 | 224189 B | 69639 B | 59954 B |

## Row operations, median ms (happy-dom, lower is better)

| Framework | Create 1k | Update 10th | Swap | Select | Clear | Create 10k |
| --- | --- | --- | --- | --- | --- | --- |
| vayu 2.1.3 | 56.7 | 3 | 2.4 | 2.3 | 9.1 | 727.9 |
| lithe 1.1.9 | 48.4 | 6.7 | 2.4 | 2.3 | 8.7 | 637.5 |
| solid 2.0.5 | 49.3 | 7.3 | 2.5 | 2.7 | 9 | 513 |
| svelte 5.61.1 | 39.7 | 4.6 | 3.8 | 2.3 | 7.1 | 685 |
| vue 3.5.48 | 42.4 | 3.7 | 3.4 | 2.3 | 7.6 | 484.3 |
| react 19.3.1 | 45.6 | 2.7 | 18.4 | 2.4 | 15 | 685.8 |

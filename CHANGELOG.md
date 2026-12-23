# Changelog

## Unreleased

**Reliability.** Hydration now validates each claimed server element against the client
template (tag order, missing or extra nodes, slot markers). Previously an extra sibling,
a missing element or a wrong tag was claimed anyway and left stale or misplaced DOM
(for example list rows rendered outside their `<ul>`); such nodes are now replaced by fresh
ones and counted in `dispose.mismatches`. New tests cover mount/dispose leaks, heap growth,
eight hydration-mismatch shapes and compiler fuzzing (random JSX in every target/mode,
truncated and garbage input).

**Accessibility testing.** A virtual screen reader now walks the playground in Chromium, Firefox and WebKit (`pnpm test:sr`), and a Guidepup harness can drive real VoiceOver/NVDA (`pnpm test:sr:real`, manual workflow; see docs/accessibility.md). Fixes it found: `register()` now sets `aria-invalid`/`aria-required`; Dialog/Drawer return focus to the trigger in Safari (a click does not focus a button there); Pagination glyphs are no longer spoken.

**Components.** `Pagination` (+ `paginationRange`), `DataTable` (sorting, paging, stable,
keyed rows), `VirtualList` (windowing with fixed, per-row or auto-measured row heights, scroll anchoring, `scrollToIndex`) and `Drawer` (edge-docked
Dialog), with styled-kit CSS and a playground "Data" tab.

**Accessibility.** The kit's muted text colour now meets WCAG AA contrast on muted
backgrounds. Playground pages are scanned with axe-core in Chromium, Firefox and WebKit.

**Tooling.** Biome lint (`pnpm lint`), coverage thresholds (`pnpm test:coverage`), per-subpath
Brotli budgets (`pnpm bench:size`), a real-browser benchmark (`pnpm bench:browser`), Playwright
cross-browser smoke tests (`BROWSER=chromium|firefox|webkit pnpm test:browser`; this script was
failing since the CLI began requiring output directories inside the project root), declaration
and source maps, a single `./icons/*` export pattern replacing 31 hand-written entries, and a
generated README comparison table (`pnpm bench:readme`). CI now also targets macOS and Windows and runs the browser suite in all three engines.
Docs: [Vite integration](docs/vite.md), CONTRIBUTING, SECURITY.

**SVG icons.** All 50,939 exports from the 31 packs in react-icons 5.7.0
are available through `vayu/icons/<pack>`. Added a searchable gallery,
native rendering, shared defaults, typed imports and lazy pack loading.
Bundle sizes are reported without an enforced limit.

**Rendering and releases.** Fixed keyed replacement and cleanup, request
scoping, streaming SSR cancellation, query races and route retries. Added
CI, packaged consumer verification and Chrome tests. Derived signals now
have read-only types. Memory routers start automatically unless configured
with `start: false`. The `onMount` hook runs after synchronous insertion.

**Date, time and selection components + styled kit.** New: `Calendar` (single/multiple/range, multi-month, APG keyboard grid,
month/year dropdowns), `DatePicker`, `DateTimePicker`, `DateRangePicker` (presets), `TimeField`, `TimePicker`, `Slider` (single and
range), `Combobox` (single/multi, async-friendly), `MultiSelect`; locale-aware parsing/formatting and date helpers. Styled kit:
`vayu/kit.css` + `<KitProvider>` (light/dark/system, accent, radius tokens), scoped, in cascade layers so `className` always wins;
`@import "vayu/kit.css"` is inlined by dev/build. Preflight moved into the `vayu-base` layer. Every part now carries `data-component`.
Playground: new "Styled kit" page (`/kit`). Fixes found along the way: the CLI crashed at load when `package.json` had a non-JS export;
`format`/`parse`/`filter` function props were called as accessors (`c.raw()` added); popups flew in from the corner because their
entrance animation overrode the positioning `transform`; calendar header buttons were re-created on every month change (focus lost);
layers now also close when keyboard focus leaves them.

**Headless component library** (`vayu/components`, also from the main entry): Button, Toggle,
Checkbox, ToggleSwitch, RadioGroup, TextField (+field parts), Accordion, Collapsible, Tabs, Dialog,
AlertDialog, Popover, Tooltip, Menu, Select, Toaster, Progress, Avatar, Separator. Variants engine
(`variants`, `slotVariants`), `configureUI`/`UIProvider` (defaults, class slots, themes), controlled
and uncontrolled state, roving focus, typeahead, flip/shift positioning. `className`/`class` on every
component and part, merged with a new conflict-aware class merger (`mergeClasses`; `cn()` now resolves
conflicts so later classes win, like shadcn/ui). See docs/components.md; playground route `/ui`.
Fixes found while building it: nested reactive children inside function/array children re-ran the
whole parent (siblings such as inputs were recreated) in both plain and hydrate-compiled output;
JSX entities (`&amp;`, `&nbsp;`, `&#169;`) were never decoded; utility CSS lacked bare `border`,
`border-t/b/l/r/x/y` and `divide-x/y` (and `divide-y-2` used the spacing scale); the dev server
returned `index.html` for a module when a same-named directory existed (`ui.tsx` + `ui/`) and for
missing assets (MIME error) — missing assets now 404 in dev and preview.

**Breaking default: `vayu build` now bundles.** Output is `index.html` +
`assets/` only: tree-shaken, minified, code-split (route chunks), content-hashed
JS, a single merged minified stylesheet (preflight + utilities + all app CSS,
`url()` rewritten for `--base`), modulepreload hints, `public/` copied to the
root. The per-file source tree and copied runtime are gone (`--no-bundle`
restores the old unbundled output). The Node-only compiler no longer leaks
into browser bundles as a 12 kB chunk. Fixed `--base` being applied twice to
bundled asset URLs. Scaffolded apps now include `esbuild`.

Accessible primitives (`vayu/ui`, also from the main entry): `Dialog`
(modal, aria-modal, focus trap + restore, Escape/overlay close, scroll lock,
background aria-hidden), `Tabs` (roving tabindex, arrow/Home/End keys),
`FocusTrap`, `trapFocus`. ESLint plugin (`vayu/eslint-plugin`, flat config
`configs.recommended`): `no-props-destructuring`, `no-unsafe-inner-html`,
`no-react-imports`. Build: CSS `url(/x)` is rewritten for `--base`; preview
serves ETag/304 for non-hashed files.

Security: attribute sanitization on client and SSR. `javascript:`/`vbscript:`/
`data:text/html` URLs (including tab/newline-obfuscated) are dropped from
`href`/`src`/`action`/etc., string `on*` attributes and `srcdoc` are dropped,
and spread attribute names that could break out of a tag are rejected in SSR.
Head management: `useHead()` (title, titleTemplate, meta, link, html attrs;
reactive on the client, removed on unmount) and `renderPage()` returning
`{ html, head, htmlAttrs }` for SSR. React-compat hooks: `useLayoutEffect`,
`useDeferredValue`, `useSyncExternalStore`, `useImperativeHandle`, `memo`,
`forwardRef`. Exported `isSafeUrl` for app code.

Hardening and deploy: `sanitizeHtml()` (tokenizing allowlist sanitizer, no DOM
needed) for untrusted `innerHTML`; `onGlobalError()` reports every reactive/
component error, handled or not (Sentry hook); router route announcer
(aria-live) and focus management after navigation (`a11y: false` to opt out);
server functions reject cross-site/`Origin: null` requests and oversized
bodies; `createRequestHandler` adds security headers and a per-request CSP
nonce (`csp` option). i18n: `createI18n`, `I18nProvider`, `useI18n` with
reactive locale, interpolation, CLDR plurals, Intl formatting, RTL `dir`.
CLI: `.env` loading with `import.meta.env.VAYU_*` inlining (only VAYU_
variables are exposed), `build --base /sub/`, `--sourcemap`, `--compress`
(brotli + gzip), `asset-manifest.json`, preview serves precompressed files
with immutable caching for hashed assets. Fixed path traversal and unhandled
malformed-URL crashes in the dev and preview servers; dev server no longer
serves dotfiles (`.env`).

## 2.1.1 — 2026-12-19

Router URL fix: playground sections are real history routes (/, /router,
/store, /data, /forms, /css) with deep links and back/forward; the router
example is a nested history router under /router (/router/users/42).
createRouter now auto-starts popstate/hash listening (opt out with
start:false), Link accepts an explicit router prop for nested routers,
navigation updates the URL before notifying subscribers, and Router
outlets stop their listener on unmount.

## 2.1.0 — 2026-12-19

Utility CSS framework (Tailwind-like, zero dependencies): `generateCss`,
`extractClasses`, `expandApply` (@apply), `cx`, preflight normalization,
variants (hover/focus/group/peer/responsive/dark/motion/print/arbitrary),
arbitrary values/properties, opacity modifiers, custom themes/utilities.
CLI dev/build auto-scans app source, serves/writes `utilities.css`, and
regenerates it on HMR. React Hook Form-like forms: `useForm`, `register`
rules, `handleSubmit`, `formState`, `Controller`, `useController`,
`useFieldArray`, `FormProvider`/`useFormContext`, resolver, validation
modes. `installShims()` runtime shims. Playground rebuilt as complete
examples (hooks, router, store/todo, data, forms, utility CSS, dark mode),
styled only with utility CSS. Fixes: object refs in compiled JSX, signal
children inside component children arrays, Switch/Match descriptor.
Merged Sujit's pnpm-workspace restructuring: bench and examples are
workspace packages (@vayu/bench-frameworks owns React/Solid/Vue/Svelte
benchmark deps; examples depend on vayu via workspace:*), root
devDependencies trimmed to @types/node/esbuild/happy-dom/typescript,
`pnpm test:examples` runs all example checks through the workspace.

## 2.0.0 — 2026-12-19

TypeScript rewrite: the framework source is now `src/*.ts` (strict mode),
compiled with `tsc` to `dist/` JavaScript + declarations. Package exports,
CLI, dev server, examples, tests, and benchmarks all run from `dist/`.
React-like composable components: props/children/context composition plus
`useState`, `useEffect`, `useMemo`, `useRef`, `useReducer`, `useCallback`,
`useContext`, `useId`, `useTransition`, and `ReactNode`/`FC`/
`PropsWithChildren` types — all from the single `vayu` entry point.
`pnpm dev`/`pnpm build`/`pnpm test`/`pnpm publish` compile TypeScript first.

## 1.1.0 — 2026-12-19
Node-claiming hydration: compile server and client with `{ hydrate: true }`
(CLI `build --hydrate`) and `hydrate()` reuses SSR DOM nodes by identity —
static structure, dynamic text, nested components, Show, and keyed For rows —
with per-node mismatch fallback counted on `dispose.mismatches`.
Component HMR in the dev server: exported components hot-swap in place over
SSE + dynamic import, preserving props and named-signal state; CSS swaps
without reload; entry/non-component edits fall back to reload.
npm publish readiness: publishConfig, keywords, prepublishOnly gate
(tests + bundle budget), `scripts/publish.sh`. pnpm-first scripts:
`pnpm dev` (playground + HMR), `pnpm build`, `pnpm preview`, native
`pnpm publish`, `pnpm release` guided publish. Single main entry point:
everything (router/store/data/forms/server/devtools/testing) imports from
`vayu`; compiled output imports only `vayu`; compiler loads in Node
via `await loadCompiler()`. Subpaths remain available, never required.

## 1.0.0 — 2026-12-19
First release. Compiler-first fine-grained framework: signals core, TSX
compiler with template cloning, keyed lists, router, store, data/query,
forms, SSR streaming, SSG, islands, resumable actions, server functions,
CLI, devtools overlay, testing utilities, full TypeScript types, six
examples with test scripts, and a benchmark harness vs React 19.3.1,
Solid 2.0.5, Vue 3.5.48, Svelte 5.61.1.

## 2.1.3

- Dev and preview servers default to loopback, block dotfiles, enforce realpath-contained serving, and only use SPA fallback for browser navigations. Missing preview builds return a clear 503.
- `vayu create` refuses to overwrite scaffold files unless `--force` is passed. Package version is the source for CLI and scaffold version reporting.

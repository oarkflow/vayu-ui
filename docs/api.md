# API reference (summary)

Import the framework APIs from `vayu-ui`.

```ts
import { signal, createApp, createRouter, defineStore, createQuery,
         createForm, renderToString } from "vayu-ui";
```

Run `pnpm build:lib` to compile the TypeScript source, declarations and SVG icon packs into `dist/`.

## SVG icons

Import a component from its family, for example
`import { FiSearch } from "vayu-ui/icons/fi"`. The [icon guide](icons.md)
covers `IconContext`, `IconBase`, `Icon`, `createIcon`, `loadIcon` and the full catalog.

## Components and hooks (React-like)

Components are functions returning JSX, composed with props and children:

```tsx
function Card(props: { title: string; children?: ReactNode }) {
  return <section><h2>{props.title}</h2>{props.children}</section>;
}
function App() {
  const [count, setCount] = useState(0);
  return <Card title="Hi"><button onClick={() => setCount(count() + 1)}>{count}</button></Card>;
}
createApp(App).mount(document.getElementById("app")!);
```

`useState`, `useEffect` (cleanup supported), `useMemo`, `useRef`,
`useReducer`, `useCallback`, `useContext`, `useId`, `useTransition`.
Components run once, so state is an accessor: `count()` in logic, `{count}`
in JSX. Types: `ReactNode`, `Component`, `FC`, `PropsWithChildren`.

## Core
`signal(initial, {equals, name})` → accessor with `.set/.update/.peek`;
`createSignal` tuple form; `computed(fn)`; `createEffect(fn)`;
`batch`, `startTransition`, `untrack`, `onCleanup`, `onMount`,
`createRoot`, `createContext/useContext`, `createUniqueId`.
DOM: `h`, `Fragment`, `mount`, `hydrate`, `hydrateIslands`, `insert`,
`template`, `bindText/bindAttr/bindClass/bindStyle`, `spread`, `on`,
`delegate`. Control flow: `Show`, `Switch/Match`, `For`, `Index`, `Portal`,
`ErrorBoundary`, `Suspense`, `Dynamic`.

For lists that replace item objects while keeping the same key, pass
`reuseItems` to keep each row mounted and update its reactive property reads:

```tsx
<For each={rows()} key="id" reuseItems>
  {(row) => <tr><td>{row.id}</td><td>{row.label}</td></tr>}
</For>
```

`reuseItems` wraps object rows in a shallow reactive view. Replacing an object
with the same key updates bindings without rebuilding its DOM. Nested objects
remain unchanged; use a store for deep reactive state.

## Router
`createRouter({routes, mode, base, guards, scrollRestoration})`,
`<Router router fallback pending errorFallback>`, `<Link to activeClass exact>`, `useRouter`,
`useLocation`, `useParams`, `useNavigate`, `useLoaderData`,
`useSearchParams`, `lazy(loader, fallback)` with `.preload()`.
Route record: `{path, component, layout, children, loader, guard}`.
Patterns: `/users/:id`, `/files/*rest`, optional `:tab?`.

## Store
`createStore(initial)` → `[store, setStore]` deep proxy;
`setStore("user","name","x")`, `setStore({count:1})`, updater functions.
`defineStore(id, {state, actions, getters, persist})` or setup function;
instance has `$patch/$reset/$subscribe/$dispose`.
`reconcile(store, next)`, `unwrap(value)`.

## Data
`createQuery(key, fetcher, {staleTime, retry, enabled, refetchInterval})`,
`createMutation(fn, {optimistic, queryKey, invalidate, onSuccess})`,
`createResource(source?, fetcher)`, `QueryClient`, `serverFn(id)`.
A query client supports `cancelQueries(prefix?)`, `dehydrate()` and
`hydrate(snapshot)`. Query and resource fetchers receive an abort signal.

## Forms
`createForm({initialValues, validate, validateOn, onSubmit})`,
`form.field(name)` → `{value, error, touched, dirty, props, setValue}`,
validators `required/email/minLength/maxLength/pattern/min/max`,
`validateWith(schema)`.

## Server
`renderToString`, `renderToStream`, `renderToReadableStream`, `Island`,
`action`, `resumeLoaderScript`, `defineServerFn`, `createRequestHandler`,
`createNodeHandler`, `prerender`, `escapeHtml`, `serializeState`.

## Compiler (build-time, Node only)
`const { compile } = await loadCompiler();` then `compile(source, {filename, target, hydrate, hmr})`,
`compileCss(css, scopeId)`, `generateFileRoutes(dir)`, `vitePlugin()`.

## Testing
`render`, `cleanup`, `getByText/queryByText/getByRole`, `fireEvent`, `waitFor`.

## Devtools
`mountDevtools({router})` overlay: route, params, named signals, stores.


## Head management

```tsx
useHead({ titleTemplate: "%s | App", title: "Users", meta: [{ name: "description", content: "…" }] });
useHead(() => ({ title: `User ${id()}` })); // reactive

// SSR
const { html, head, htmlAttrs } = await renderPage(App);
```

## Security notes

Text is always escaped. Attributes are filtered by `isSafeUrl`/`isSafeAttr`:
script-scheme URLs, string `on*` handlers and `srcdoc` are dropped. `innerHTML`
remains an explicit opt-in — sanitize untrusted HTML yourself before passing it.

## Sanitizing HTML

```ts
<div innerHTML={sanitizeHtml(userMarkup)} />   // allowlist: links, images, text formatting, lists, tables
sanitizeHtml(html, { allow: { a: ["href"], b: [] } });
```

## Error reporting

```ts
onGlobalError((err) => Sentry.captureException(err)); // fires for handled and unhandled errors
```

## i18n

```tsx
const i18n = createI18n({ locale: "en", fallback: "en", messages: { en: { hi: "Hi {name}", items_one: "{count} item", items_other: "{count} items" } } });
<I18nProvider i18n={i18n}><App /></I18nProvider>
const { t, setLocale } = useI18n();  t("items", { count: 3 });  // reactive; sets <html lang dir>
```

## Env, base path, deploy

- `.env`, `.env.local`, `.env.[mode]`: only `VAYU_*` keys are exposed as `import.meta.env.VAYU_*`;
  `MODE`, `DEV`, `PROD`, `BASE_URL` are always defined.
- `vayu-ui build --base /app/ --sourcemap --compress` → hashed assets, source maps,
  `.br`/`.gz` siblings, `asset-manifest.json`. Pass the same `base` to `createRouter({ base })`.
  Serve hashed files with `Cache-Control: immutable`, HTML with `no-cache` (`preview` does this).
- `createRequestHandler({ csp: "script-src 'nonce-{nonce}'", allowedOrigins })`
  adds a per-request nonce (passed to `render(url, req, { nonce })`) and security headers.
- Accessibility: route changes announce through an `aria-live` region and focus `[data-vayu-focus]`/`<main>`/`<h1>`.

## Accessible primitives and linting

```tsx
<Dialog open={open} onClose={() => setOpen(false)} label="Settings" class="panel" overlayClass="backdrop">…</Dialog>
<Tabs items={[{ id: "a", label: "A", panel: <A /> }, { id: "b", label: "B", panel: <B /> }]} />
```

```js
// eslint.config.js
import vayu from "vayu-ui/eslint-plugin";
export default [vayu.configs.recommended];
```

Caching: the default build content-hashes JS/CSS under `assets/` (serve immutable). With `--no-bundle`, files keep
their names; serve them with `Cache-Control: no-cache` + ETag (what `preview` does).

Use `vayu-ui build --single-file` to emit one tree-shaken JavaScript bundle and
one stylesheet. The default build keeps code splitting enabled and still emits
one stylesheet.

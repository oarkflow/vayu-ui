# Utility CSS, forms, shims

## Utility CSS (Tailwind-like, zero dependencies)

Just write classes in TSX. `pnpm dev` / `pnpm build` scan your source and
generate `utilities.css` (preflight normalization + only the utilities you
use). No config file, no PostCSS, no dependencies.

```tsx
<button class="rounded-lg bg-blue-600 px-4 py-2 text-white shadow-md transition-colors hover:bg-blue-700 focus:ring-2 focus:ring-blue-500/50 md:px-6 dark:bg-blue-500">
  Save
</button>
```

Covered: spacing, sizing (incl. fractions), flex/grid, layout/position,
typography, the full color palette (slate…rose, 50–950), borders/radius,
shadows, ring, gradients (`bg-gradient-to-r from-blue-500 to-violet-600`),
transforms, transitions, animations (spin/ping/pulse/bounce), filters,
backdrop blur, overflow, object fit, aspect ratio, columns, line-clamp,
divide/space, snap, touch, blend modes, and more.

Variants: `hover: focus: active: disabled: checked: first: last: odd:
even: focus-within: focus-visible: group-hover: peer-checked:
placeholder: before: after: sm: md: lg: xl: 2xl: max-md: dark:
motion-safe: motion-reduce: print: aria-checked: data-[state=open]:
supports-[display:grid]: min-[900px]:` and arbitrary selectors `[&>*]:`.

Arbitrary values/properties: `w-[37px]`, `bg-[#123456]`,
`grid-cols-[1fr_2fr]`, `[mask-type:luminance]`. Negative: `-mt-4`.
Opacity modifier: `bg-blue-500/50`. Important: `!px-4`.

The CLI follows imports reachable from `src/main.*`, so unused source files do
not add utility rules to the output. Classes assembled at runtime cannot be
found by static scanning; add those candidates to `vayu.config.json`:

```json
{
  "css": {
    "safelist": ["bg-blue-600", "bg-rose-600", "text-white"],
    "theme": { "colors": { "brand": "#7147e8" } },
    "preflight": true
  }
}
```

For classes added or changed at runtime, call `observeUtilities()` in a
browser. It watches class changes, regenerates only the classes currently in
the observed subtree, and returns a function that disconnects the observer.
The `safelist` remains useful for classes that are generated after a request
or applied before the observer starts.

Vayu reads TypeScript `compilerOptions.paths` for aliases during dev and build.
`@/*` and `~/*` default to `src/*`; add aliases such as `$lib/*` in
`tsconfig.json` and use the same mapping in imports.

Programmatic API (all from `vayu-ui`):

```ts
import { generateCss, extractClasses, expandApply, cx, preflightCss } from "vayu-ui";

const css = generateCss(extractClasses(sourceCode));
const themed = generateCss(classes, {
  theme: { colors: { brand: "#7c3aed" }, breakpoints: { md: "800px" } },
  utilities: { "btn-primary": ["px-4", "py-2", "bg-blue-600", "text-white", "rounded-lg"] },
});
const expanded = expandApply(".btn { @apply px-4 py-2 bg-blue-600; }");
const cls = cx("px-4", active && "bg-blue-600", { hidden: !open });
```

Dark mode is class-based: put `dark` on an ancestor.

## Forms (React Hook Form-like)

```tsx
import { useForm, useFieldArray, Controller } from "vayu-ui";

function Signup() {
  const { register, handleSubmit, formState, control } = useForm({
    defaultValues: { email: "", members: [{ email: "" }] },
    mode: "onTouched", // onSubmit | onBlur | onChange | onTouched | all
  });
  const members = useFieldArray({ control, name: "members" });
  return (
    <form onSubmit={handleSubmit((values) => save(values))}>
      <input {...register("email", {
        required: "Email is required",
        pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Invalid email" },
      })} />
      <Show when={() => formState.errors().email}>
        <span>{() => formState.errors().email?.message}</span>
      </Show>
      <For each={() => members.fields()} key="id">
        {(_m, i) => <input {...register(`members.${i()}.email`)} />}
      </For>
      <button type="submit">Join</button>
    </form>
  );
}
```

Rules: `required`, `min`, `max`, `minLength`, `maxLength`, `pattern`,
`validate` (function or record, async ok), `valueAsNumber`, `valueAsDate`,
`setValueAs`, `disabled`, `onChange`, `onBlur`. Nested names (`a.b.0.c`)
work everywhere.

`formState` fields are signals — `errors()`, `isSubmitting()`, `isDirty()`,
`isValid()`, `touchedFields()`, `dirtyFields()`, `submitCount()` — because
components run once; reading them in JSX updates only that node.

Also: `watch(name)`, `getValues`, `setValue`, `setError`, `clearErrors`,
`trigger`, `reset`, `unregister`, `setFocus`, `getFieldState`, resolver
support (`resolver: async (values) => ({ values, errors })` for zod-style
schemas), `Controller` / `useController` for controlled components, and
`FormProvider` / `useFormContext`.

## Shims + normalization

- CSS: preflight normalization is included in generated CSS by default
  (`preflightCss` / `normalizeCss` exports; opt out with
  `generateCss(classes, { preflight: false })`).
- Runtime: `installShims()` fills only what's missing —
  `structuredClone`, `queueMicrotask`, `Array/String.prototype.at`,
  `Object.hasOwn`, `requestIdleCallback`, `ResizeObserver`,
  `IntersectionObserver`. Call it once in your entry:

```ts
import { createApp, installShims } from "vayu-ui";
installShims();
createApp(App).mount(document.getElementById("app")!);
```

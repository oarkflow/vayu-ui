# Playground — complete examples

From this directory:

```bash
npm install
npm run dev       # http://localhost:5173, component HMR + utility CSS regeneration
npm run build     # dist/ with hydration markers + utilities.css
npm run preview   # http://localhost:4173
npm run typecheck
```

Sections (all styled with Vayu utility CSS only, dark-mode toggle included):

- **Components & hooks** — composition, props/children, context, useState,
  useMemo, useEffect, useRef, useReducer, Show
- **Router** — memory router, Link active classes, params, 404
- **Store + Todo** — defineStore state/getters/actions, keyed For
- **Data query** — createQuery loading/refetch, createMutation
- **Forms** — React Hook Form-like useForm: register + validation rules,
  handleSubmit, formState errors/dirty/submitCount, Controller,
  useFieldArray, reset
- **Utility CSS** — colors and opacity, typography, responsive layout, borders,
  shadows, hover/focus/disabled states, form controls, dark mode, animations,
  arbitrary values, Switch/Match
- **Nested + stress** — stateful components nested three levels deep, keyed lists
  from 100 to 2,500 rows, per-level updates, and a shared reactive pulse

The app is organized into `src/components`, `src/examples`, and `src/routes`.
Each section is loaded with `lazy()` and a dynamic import, so the production build
emits route chunks. The playground TypeScript config supports both `@/…` and `~/…` aliases.

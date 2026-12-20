# TypeScript and JSX

Scaffolded apps use `jsx: "react-jsx"` and `jsxImportSource: "vayu-ui"`.
Vayu's declarations provide a JSX element model, HTML and SVG attributes,
typed event callbacks, reactive JSX values, and checks for unknown built-in
tags. App-defined web components can extend `JSX.IntrinsicElements`:

```ts
declare global {
  namespace JSX {
    interface IntrinsicElements {
      "my-chart": { series: readonly number[]; "aria-label"?: string };
    }
  }
}
```

Public option types are exported for the core controls and pickers:
`ButtonProps`, `ToggleProps`, `ProgressProps`, `SeparatorProps`, `AvatarProps`,
`TextFieldProps`, `DatePickerProps`, `DateTimePickerProps`, and
`DateRangePickerProps`. Values that can update reactively accept a plain value,
a Vayu signal, or an accessor. Event handler parameters infer the browser event
type.

The remaining compound widgets are being typed incrementally; see the
`Public API` row in [production readiness](production-readiness.md) for the
current coverage and remaining gaps.

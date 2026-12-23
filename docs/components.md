# Headless components

`import { Button, Tabs, Dialog, … } from "vayu"` (or `"vayu/components"`).
Every component is **unstyled**: it ships behavior, ARIA, keyboard handling and
state attributes. You bring the design — shadcn/ui style.

## Styling

```tsx
<Button className="bg-emerald-600 hover:bg-emerald-700 rounded-full px-8">Save</Button>
<Tab value="a" className="aria-selected:bg-purple-600">A</Tab>
<DialogContent className="max-w-2xl p-0" overlayClass="bg-slate-900/80">…</DialogContent>
```

- `className` (or `class`) works on **every component and every part**. Both may be given.
- **Your classes win.** Classes are merged with a conflict-aware merger (the
  `tailwind-merge` idea, zero deps): later utilities replace earlier ones that
  target the same property, so `className="bg-red-500"` replaces the theme's
  `bg-blue-600` instead of fighting it in the cascade. Variants (`hover:`,
  `md:`, `dark:`, `data-[…]:`) are independent layers. Unknown classes never
  conflict. Use it yourself: `cn("px-4 py-2", cond && "px-8", className)`.
- `classes={{ root, trigger, … }}` targets a slot; values may be functions of the state.
- State is exposed as attributes — style with `data-[state=open]:…`, `aria-selected:…`,
  `data-[disabled]:…`, `data-[highlighted]:…`, `data-[invalid]:…`.

Order of precedence (later wins): theme → `configureUI` classes → `classes` prop → `className`.

## Variants and themes

```tsx
import { variants, slotVariants, UIProvider, configureUI } from "vayu";

const button = variants({
  base: "inline-flex rounded-lg",
  variants: { variant: { solid: "bg-blue-600 text-white", outline: "border" }, size: { sm: "px-2", md: "px-4" } },
  compoundVariants: [{ variant: "outline", size: "sm", class: "border-dashed" }],
  defaultVariants: { variant: "solid", size: "md" },
});
const tabs = slotVariants({ slots: { list: "flex", tab: "px-3" }, variants: { variant: { pills: { tab: "rounded-full" } } } });

// register a theme (globally or per subtree)
<UIProvider config={{ variants: { Button: (p) => button(p), Tabs: (p) => tabs(p) } }}>…</UIProvider>
```

`UIConfig`: `defaults` (`{ Button: { size: "sm" } }`), `classes`, `variants` (theme functions
receive the resolved variant props plus state such as `disabled`/`loading`), `dir`,
`reducedMotion`, `portalContainer`. Props always beat config defaults.
Build your own shadcn-style component the same way: primitive + `variants()` + `cn(className)`.

## Controlled and uncontrolled

Every stateful component takes `value`/`open`/`checked`/`pressed` (controlled; plain value or
accessor) **or** `defaultValue`/`defaultOpen`/… , plus an `on…Change` callback.

## Components

| Component | Parts / notes |
| --- | --- |
| `Button` | `variant size color disabled loading as`; loading keeps focus, sets `aria-busy`, blocks clicks |
| `Toggle` | `pressed defaultPressed onPressedChange` (`aria-pressed`) |
| `Checkbox`, `ToggleSwitch` | `checked` (`true｜false｜"indeterminate"`), `name value required`; hidden native input for forms |
| `RadioGroup` + `Radio` | roving tabindex, arrows skip disabled, `name`, `orientation` |
| `TextField` + `FieldLabel FieldInput FieldTextarea FieldDescription FieldErrorMessage` | ids + `aria-describedby`/`aria-invalid` wired automatically |
| `Accordion` + `AccordionItem AccordionTrigger AccordionContent` | `type single｜multiple`, `collapsible`; arrow/Home/End |
| `Collapsible` + `CollapsibleTrigger CollapsibleContent` | `keepMounted` |
| `Tabs` + `TabsList Tab TabsPanel` (or `items`) | `orientation`, `activationMode auto｜manual`, `keepMounted` |
| `Dialog`, `AlertDialog` + `DialogTrigger DialogContent DialogTitle DialogDescription DialogClose` | focus trap + restore, Escape/overlay dismiss, scroll lock, background `aria-hidden`; `modal` |
| `Popover` + `PopoverTrigger PopoverAnchor PopoverContent PopoverClose` | positioned with flip/shift; outside click, Escape, focus return |
| `Tooltip` + `TooltipTrigger TooltipContent` | `openDelay closeDelay`; opens on hover (delayed) and keyboard focus (instant) |
| `Menu` + `MenuTrigger MenuContent MenuItem MenuCheckboxItem MenuRadioGroup MenuRadioItem MenuLabel MenuSeparator` | arrows, Home/End, typeahead; `onSelect` + `preventDefault()` keeps it open |
| `Select` + `SelectTrigger SelectValue SelectContent SelectOption SelectGroup SelectLabel` | listbox, typeahead (also while closed), `name` for forms, `items` for labels |
| `createToaster()` + `Toaster` | polite/assertive live regions, pause on hover/focus, `promise()`, actions |
| `Progress`, `Avatar`, `Separator` | `role=progressbar`, image fallback, decorative separators |
| `Calendar` | `mode single｜multiple｜range`, `numberOfMonths`, `min max isDateDisabled`, `captionLayout dropdown`, `showWeekNumbers`, `renderDay`; full APG keyboard grid |
| `DatePicker` | typed input (locale order) + calendar popup; `format`/`parse`, `clearable`, `name` (ISO) |
| `DateTimePicker` | date + time in one popup; typed `12/24/2026 2:30 pm`; `granularity`, `hourCycle`, `defaultTime` |
| `DateRangePicker` | two inputs + two-month calendar, `presets`, `startName`/`endName` |
| `TimeField`, `TimePicker` | segmented spinbuttons (digits, arrows, AM/PM), `hourCycle`, `granularity`, `minuteStep`, `min`/`max`; TimePicker adds column popup |
| `Slider` | number or `number[]` (range), `step`, `minStepsBetweenThumbs`, `marks`, vertical/inverted/RTL, pointer drag + keyboard |
| `Combobox` | `items`, filtering (or `filter={false}` for server search), groups, `multiple` chips, `allowCustomValue`, `loading`, `clearable` |
| `Pagination` | `page defaultPage pageCount onPageChange siblingCount boundaryCount labels`; constant-width range with ellipses (`paginationRange()`), `aria-current="page"` |
| `DataTable` | `columns rows getRowKey sort defaultSort onSortChange pageSize page caption empty`; click-to-sort headers with `aria-sort`, stable sort, row DOM reused per key, built-in `Pagination` |
| `VirtualList` | `items itemHeight｜(i,item)=>px estimatedItemHeight height overscan label`; windowing with fixed, known or measured row heights, `aria-posinset/setsize`, `el.scrollToIndex(i, align)`, `el.invalidate()` |
| `Drawer` + `DrawerTrigger DrawerContent DrawerTitle DrawerDescription DrawerClose` | a `Dialog` that docks to an edge: `<DrawerContent side="left｜right｜top｜bottom">` (default right) |
| `MultiSelect` | dropdown checklist with search, chips (+N), `selectAll`, `max`, `clearable`, `name` |

Primitives: `variants slotVariants configureUI UIProvider useComponent useControllable
forwardProps mergeProps mergeClasses nextIndex createTypeahead computePosition autoPosition
trapFocus focusableIn FocusTrap`.

## Notes

- `VirtualList` reads `items` reactively: replacing the array rebuilds the visible rows (and drops
  measurements), scrolling reuses them. Give `height` as a number (px) or any CSS length (measured
  with `ResizeObserver`). Row heights come in three forms: `itemHeight={32}` (uniform, O(1) math),
  `itemHeight={(index, item) => px}` (known per row, prefix sums) and no `itemHeight` with
  `estimatedItemHeight={64}` (unknown: rows are measured at their natural height and the scroll
  position stays put when rows above the viewport change size). Call `el.invalidate()` after
  changes the list cannot see, such as mutating `items` in place. Variable heights keep an
  O(rows) offset table, which is fine up to hundreds of thousands of rows.
- `DataTable` sorts a copy of `rows` and never mutates it. Pass `getRowKey` so sorting and
  paging move existing rows instead of re-creating them.

- Hyperscript (`h()`) users: pass compound children as functions (`() => […]`) so they are
  created inside the parent's context. Compiled JSX does this automatically.
- Overlays render into `document.body` (or `portalContainer`) and are SSR-safe (they render nothing on the server).
- The playground's **UI library** page (`/ui`) shows every component with a full utility-CSS theme.

## Dates and times

Dates are plain local `Date` objects; ranges are `{ start, end }`. Times are 24-hour strings (`"14:30"`, `"14:30:05"`)
so they serialize cleanly. Pickers parse typed text in the locale's field order (`12/19/2026` in en-US, `19.12.2026` in de-DE,
ISO always) and reject impossible dates; invalid text reverts on blur (`onInvalidInput` tells you). `min`, `max` and
`isDateDisabled` apply to typing as well as clicking. Set `locale` per component or globally with
`configureUI({ locale: "de-DE" })`. Date helpers (`addMonths`, `monthMatrix`, `parseDateInput`, `toISODate`, …) are exported.

## The styled kit

`vayu/kit.css` styles every component. It is optional and replaceable.

```css
/* app.css */
@import "vayu/kit.css";   /* inlined by vayu dev/build */
```
```tsx
<KitProvider theme="system" accent="#7c3aed" radius="0.75rem">…app…</KitProvider>
```

- **Scoped:** rules apply only inside `[data-vayu-kit]`. `KitProvider` also creates a body-level portal root with the same
  attributes, so dialogs, popovers, menus and toasts are themed too.
- **Tokens:** override `--vk-primary`, `--vk-radius`, `--vk-border`, `--vk-ring`, … (or pass `accent`, `radius`, `tokens`).
  Dark mode: `theme="dark" | "system"`, or a `.dark` class on an ancestor.
- **Your styles always win:** the kit lives in the `vayu-kit` cascade layer, above the preflight's `vayu-base` layer and below
  all unlayered CSS, and every selector is zero-specificity. `className`, utility classes and your own stylesheets override it
  without `!important`. If you use a different, *unlayered* CSS reset, wrap it in `@layer` (or drop the kit's preflight) so the kit can sit above it.
- Every part exposes `data-component` and `data-slot`, which is what the kit (and your own CSS) targets.

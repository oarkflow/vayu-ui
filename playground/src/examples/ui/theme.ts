// A complete utility-CSS theme for the headless components.
// Nothing here is built in: swap this file (or a <UIProvider>) to restyle everything.
// State is styled through data-* / aria-* attributes the components expose.
import { variants, slotVariants, createToaster, type UIConfig } from "vayu-ui";

const ring = "focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60";

export const button = variants({
  base: `inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors ${ring} data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[loading]:cursor-wait data-[loading]:opacity-70`,
  variants: {
    variant: {
      solid: "bg-blue-600 text-white hover:bg-blue-700",
      outline: "border border-slate-300 text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800",
      ghost: "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800",
      danger: "bg-red-600 text-white hover:bg-red-700",
    },
    size: { sm: "px-2.5 py-1 text-xs", md: "px-3.5 py-2 text-sm", lg: "px-5 py-2.5 text-base" },
  },
  defaultVariants: { variant: "solid", size: "md" },
});

const toggle = variants({
  base: `inline-flex items-center justify-center rounded-lg border border-slate-300 px-3 py-1.5 text-sm transition-colors ${ring} aria-pressed:border-blue-600 aria-pressed:bg-blue-600 aria-pressed:text-white dark:border-slate-600`,
});

const checkbox = slotVariants({
  slots: {
    root: `flex h-5 w-5 items-center justify-center rounded border border-slate-400 bg-white text-xs text-white transition-colors ${ring} aria-checked:border-blue-600 aria-checked:bg-blue-600 data-[state=indeterminate]:border-blue-600 data-[state=indeterminate]:bg-blue-600 data-[disabled]:opacity-50 dark:bg-slate-900`,
    indicator: "leading-none",
  },
});
const switchTheme = slotVariants({
  slots: {
    root: `relative inline-flex h-6 w-11 items-center rounded-full bg-slate-300 transition-colors ${ring} aria-checked:bg-blue-600 data-[disabled]:opacity-50 dark:bg-slate-700`,
    thumb: "ml-0.5 block h-5 w-5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5",
  },
});
const radio = slotVariants({
  slots: {
    root: "flex gap-3 data-[orientation=vertical]:flex-col",
    item: `flex h-5 w-5 items-center justify-center rounded-full border border-slate-400 bg-white ${ring} aria-checked:border-blue-600 data-[disabled]:opacity-50 dark:bg-slate-900`,
    indicator: "block h-2.5 w-2.5 rounded-full bg-blue-600",
  },
});
const field = slotVariants({
  slots: {
    root: "space-y-1",
    label: "block text-sm font-medium",
    input: `w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm ${ring} data-[invalid]:border-red-500 data-[disabled]:opacity-50 dark:border-slate-600 dark:bg-slate-800`,
    textarea: `w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm ${ring} data-[invalid]:border-red-500 dark:border-slate-600 dark:bg-slate-800`,
    description: "text-xs text-slate-500",
    error: "text-xs text-red-600",
  },
});
const progress = slotVariants({
  slots: { root: "h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700", indicator: "h-full rounded-full bg-blue-600 transition-all data-[state=indeterminate]:w-1/3 data-[state=indeterminate]:animate-pulse data-[state=complete]:bg-emerald-500" },
});
const avatar = slotVariants({
  slots: { root: "inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-slate-200 text-sm font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200", image: "h-full w-full object-cover", fallback: "" },
});
const accordion = slotVariants({
  slots: {
    root: "divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-700 dark:border-slate-700",
    item: "",
    header: "m-0",
    trigger: `flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium ${ring} hover:bg-slate-50 data-[disabled]:opacity-50 dark:hover:bg-slate-800 aria-expanded:text-blue-600`,
    content: "px-4 pb-4 text-sm text-slate-600 dark:text-slate-300",
  },
});
const tabs = slotVariants({
  slots: {
    root: "data-[orientation=vertical]:flex data-[orientation=vertical]:gap-4",
    list: "flex gap-1 data-[orientation=vertical]:flex-col",
    tab: `px-3 py-2 text-sm font-medium text-slate-600 transition-colors ${ring} hover:text-slate-900 data-[disabled]:opacity-40 dark:text-slate-300 dark:hover:text-white`,
    panel: `py-4 ${ring}`,
  },
  variants: {
    variant: {
      underline: { list: "border-b border-slate-200 data-[orientation=vertical]:border-b-0 data-[orientation=vertical]:border-r dark:border-slate-700", tab: "-mb-px border-b-2 border-transparent aria-selected:border-blue-600 aria-selected:text-blue-600" },
      pills: { list: "rounded-lg bg-slate-100 p-1 dark:bg-slate-800", tab: "rounded-md aria-selected:bg-white aria-selected:text-slate-900 aria-selected:shadow dark:aria-selected:bg-slate-700 dark:aria-selected:text-white" },
    },
  },
  defaultVariants: { variant: "underline" },
});
const layer = "z-50 rounded-lg border border-slate-200 bg-white p-1 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900";
const dialog = slotVariants({
  slots: {
    overlay: "fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm",
    content: `w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900 ${ring}`,
    title: "text-lg font-semibold",
    description: "mt-1 text-sm text-slate-500",
    close: "",
  },
});
const popover = slotVariants({ slots: { trigger: "", content: `${layer} w-72 p-4`, close: "" } });
const tooltip = slotVariants({ slots: { trigger: "", content: "z-50 rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow dark:bg-slate-100 dark:text-slate-900" } });
const item = `flex cursor-default select-none items-center justify-between gap-6 rounded-md px-2.5 py-1.5 outline-none data-[highlighted]:bg-blue-600 data-[highlighted]:text-white data-[disabled]:opacity-40`;
const menu = slotVariants({
  slots: { trigger: "", content: `${layer} min-w-48`, item, group: "", label: "px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400", separator: "my-1 h-px bg-slate-200 dark:bg-slate-700" },
});
const select = slotVariants({
  slots: {
    trigger: `inline-flex w-56 items-center justify-between rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm ${ring} data-[placeholder]:text-slate-400 data-[disabled]:opacity-50 dark:border-slate-600 dark:bg-slate-800`,
    value: "truncate",
    content: `${layer} max-h-64 overflow-auto`,
    option: `${item} data-[state=checked]:font-semibold`,
    group: "", label: "px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400",
  },
});
const toast = slotVariants({
  slots: {
    viewport: "fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2",
    toast: "relative rounded-lg border bg-white p-4 pr-8 text-sm shadow-lg dark:bg-slate-900",
    title: "font-medium", description: "mt-0.5 text-slate-500",
    action: "mt-2 text-xs font-semibold text-blue-600 hover:underline",
    close: "absolute right-2 top-2 text-slate-400 hover:text-slate-700",
  },
  variants: {
    variant: {
      default: { toast: "border-slate-200 dark:border-slate-700" },
      success: { toast: "border-emerald-400" }, error: { toast: "border-red-400" },
      info: { toast: "border-blue-400" }, warning: { toast: "border-amber-400" },
      loading: { toast: "border-slate-300 animate-pulse" },
    },
  },
});

export const uiTheme: UIConfig = {
  variants: {
    Button: p => button(p), Toggle: p => toggle(p),
    Checkbox: p => checkbox(p), ToggleSwitch: p => switchTheme(p), RadioGroup: p => radio(p), TextField: p => field(p),
    Progress: p => progress(p), Avatar: p => avatar(p),
    Accordion: p => accordion(p), Tabs: p => tabs(p),
    Dialog: p => dialog(p), AlertDialog: p => dialog(p), Popover: p => popover(p), Tooltip: p => tooltip(p),
    Menu: p => menu(p), Select: p => select(p), Toaster: p => toast(p),
  },
};

/** One shared toaster for the whole page. */
export const toaster = createToaster({ duration: 4000, max: 4 });

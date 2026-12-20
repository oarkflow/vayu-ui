import { cx, type ReactNode } from "vayu-ui";

export function Button(props: { onClick?: () => void; children?: ReactNode; variant?: string }) {
  return (
    <button onClick={props.onClick} class={cx(
      "rounded-lg px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/50 disabled:opacity-50",
      props.variant === "ghost"
        ? "bg-slate-200 text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        : "bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800",
    )}>
      {props.children}
    </button>
  );
}

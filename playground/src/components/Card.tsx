import type { ReactNode } from "vayu-ui";

export function Card(props: { title: string; children?: ReactNode }) {
  return (
    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 class="mb-3 text-lg font-semibold text-slate-900 dark:text-white">{props.title}</h2>
      {props.children}
    </section>
  );
}

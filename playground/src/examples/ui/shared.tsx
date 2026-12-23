import type { ReactNode } from "vayu";

export function Demo(props: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <section class="space-y-3">
      <div>
        <h3 class="text-sm font-semibold">{props.title}</h3>
        {props.note ? <p class="text-xs text-slate-500">{props.note}</p> : null}
      </div>
      {props.children}
    </section>
  );
}
export function Code(props: { children?: ReactNode }) {
  return <pre tabindex="0" class="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs leading-relaxed text-slate-100"><code>{props.children}</code></pre>;
}
export const row = "flex flex-wrap items-center gap-3";

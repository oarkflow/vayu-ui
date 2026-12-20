import { useState, UIProvider, Button as UIButton, Toggle, Separator, Tabs, TabsList, Tab, TabsPanel, variants, cn } from "vayu-ui";
import { Demo, Code, row } from "./shared";

const VARIANTS = ["solid", "outline", "ghost", "danger"];

// shadcn-style: your own component = headless primitive + variants() + cn(className).
// Nothing is hidden in the library; copy this pattern for any component.
const badge = variants({
  base: "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold",
  variants: { tone: { neutral: "border-slate-300 bg-slate-100 text-slate-700", success: "border-emerald-300 bg-emerald-100 text-emerald-800", warn: "border-amber-300 bg-amber-100 text-amber-800" } },
  defaultVariants: { tone: "neutral" },
});
function Badge(props: { tone?: string; className?: string; children?: any }) {
  return <span class={() => cn(badge({ tone: props.tone as any }), props.className)}>{props.children}</span>;
}
const SIZES = ["sm", "md", "lg"];

export function ButtonsDemo() {
  const [saving, setSaving] = useState(false);
  const [bold, setBold] = useState(false);
  const save = () => { setSaving(true); setTimeout(() => setSaving(false), 1500); };
  return (
    <div class="space-y-8">
      <Demo title="Variants × sizes" note="One headless <Button>; the look comes from a variants() theme registered in configureUI/UIProvider.">
        <div class="space-y-2">
          {VARIANTS.map((variant) => (
            <div class={row}>
              {SIZES.map((size) => <UIButton variant={variant} size={size}>{variant} {size}</UIButton>)}
            </div>
          ))}
        </div>
      </Demo>

      <Demo title="State" note="disabled / loading are exposed as data-disabled / data-loading + aria-busy. Loading keeps focus and blocks clicks.">
        <div class={row}>
          <UIButton disabled>Disabled</UIButton>
          <UIButton loading={saving} onClick={save}>{() => (saving() ? "Saving…" : "Save changes")}</UIButton>
          <UIButton as="a" href="#/ui" variant="outline">Rendered as &lt;a&gt;</UIButton>
          <Toggle pressed={bold} onPressedChange={setBold} aria-label="Bold"><b>B</b></Toggle>
          <span class="text-xs text-slate-500">pressed: {() => String(bold())}</span>
        </div>
      </Demo>

      <Separator class="h-px bg-slate-200 dark:bg-slate-700" />

      <Demo title="Config: defaults" note="<UIProvider config={{ defaults: { Button: { variant: 'outline', size: 'sm' } } }}> — buttons need no props.">
        <UIProvider config={{ defaults: { Button: { variant: "outline", size: "sm" } } }}>
          <div class={row}><UIButton>Inherits outline/sm</UIButton><UIButton variant="solid">Prop wins</UIButton></div>
        </UIProvider>
      </Demo>

      <Demo title="Config: extra classes" note="classes: { Button: { root } } adds to every Button in scope; per-instance `class` and `classes` stack on top.">
        <UIProvider config={{ classes: { Button: { root: "uppercase tracking-wider" } } }}>
          <div class={row}>
            <UIButton>Scoped</UIButton>
            <UIButton class="rounded-full">+ class</UIButton>
            <UIButton classes={{ root: (state: any) => (state.disabled ? "line-through" : "italic") }}>classes fn</UIButton>
          </div>
        </UIProvider>
      </Demo>

      <Demo title="className, like shadcn/ui" note="className (or class) goes on every component and every part. Your classes win over the theme: conflicting utilities are replaced, not stacked.">
        <div class={row}>
          <UIButton>Theme default</UIButton>
          <UIButton className="bg-emerald-600 hover:bg-emerald-700 rounded-full px-8">bg, hover, radius, padding replaced</UIButton>
          <UIButton variant="outline" className="border-2 border-purple-500 text-purple-600">outline → purple</UIButton>
          <UIButton size="sm" className="px-6 uppercase tracking-wide shadow-lg">sm + px-6</UIButton>
        </div>
        <div class={row}>
          <Badge>neutral</Badge>
          <Badge tone="success">success</Badge>
          <Badge tone="warn" className="rounded-full px-3">custom pill</Badge>
        </div>
        <Tabs defaultValue="a" variant="pills">
          <TabsList className="w-fit bg-purple-100 dark:bg-purple-950">
            <Tab value="a" className="px-6 aria-selected:bg-purple-600 aria-selected:text-white">Custom tab</Tab>
            <Tab value="b" className="px-6 aria-selected:bg-purple-600 aria-selected:text-white">Another</Tab>
          </TabsList>
          <TabsPanel value="a" className="py-2 text-sm text-slate-500">className on list, tab and panel parts.</TabsPanel>
          <TabsPanel value="b" className="py-2 text-sm text-slate-500">Same here.</TabsPanel>
        </Tabs>
      </Demo>

      <Demo title="No theme: style it yourself" note="Turn the theme off for a subtree and style purely from outside with data-* / aria-* selectors.">
        <UIProvider config={{ variants: { Button: () => "" } }}>
          <div class={row}>
            <UIButton class="rounded-md bg-emerald-600 px-3 py-1.5 text-sm text-white data-[disabled]:opacity-40 data-[loading]:animate-pulse">Custom</UIButton>
            <UIButton disabled class="rounded-md bg-emerald-600 px-3 py-1.5 text-sm text-white data-[disabled]:opacity-40">Custom disabled</UIButton>
          </div>
        </UIProvider>
      </Demo>

      <Code>{`// shadcn-style wrapper
function Badge(props) { return <span class={() => cn(badge({ tone: props.tone }), props.className)} />; }

const button = variants({
  base: "inline-flex rounded-lg …",
  variants: { variant: { solid: "bg-blue-600 …", outline: "border …" }, size: { sm: "px-2 py-1", md: "px-3 py-2" } },
  compoundVariants: [{ variant: "outline", size: "sm", class: "border-dashed" }],
  defaultVariants: { variant: "solid", size: "md" },
});
<UIProvider config={{ variants: { Button: (p) => button(p) } }}>…</UIProvider>`}</Code>
    </div>
  );
}

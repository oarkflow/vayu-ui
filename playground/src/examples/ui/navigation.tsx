import {
  useState, Tabs, TabsList, Tab, TabsPanel, Accordion, AccordionItem, AccordionTrigger, AccordionContent,
  Collapsible, CollapsibleTrigger, CollapsibleContent, RadioGroup, Radio, ToggleSwitch, Button as UIButton,
} from "vayu-ui";
import { Demo, row } from "./shared";

const FAQ = [
  ["What is Vayu UI?", "A compiler-first, fine-grained reactive framework. Components run once; only bindings update."],
  ["Are these components styled?", "No. They are headless: behavior, ARIA and state attributes only. Styling comes from your theme."],
  ["Can I use them without the theme?", "Yes — pass class/classes, or style data-* and aria-* attributes from CSS."],
];

export function NavigationDemo() {
  const [type, setType] = useState("single");
  const [variant, setVariant] = useState("underline");
  const [manual, setManual] = useState(false);
  const [vertical, setVertical] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <div class="space-y-8">
      <Demo title="Accordion" note="Single (optionally collapsible) or multiple. Arrow keys / Home / End move between triggers; disabled items are skipped.">
        <div class="space-y-3">
          <RadioGroup value={type} onValueChange={setType} orientation="horizontal" aria-label="Mode" class="flex gap-4 text-sm">
            <label class="flex items-center gap-2"><Radio value="single"><span /></Radio>single</label>
            <label class="flex items-center gap-2"><Radio value="multiple"><span /></Radio>multiple</label>
          </RadioGroup>
          {/* keyed on type so switching modes resets the open items */}
          {() => (
            <Accordion type={type()} collapsible defaultValue={type() === "multiple" ? ["a"] : "a"}>
              {FAQ.map(([q, a], i) => (
                <AccordionItem value={"abcdef"[i]}>
                  <AccordionTrigger><span>{q}</span><span aria-hidden="true">▾</span></AccordionTrigger>
                  <AccordionContent>{a}</AccordionContent>
                </AccordionItem>
              ))}
              <AccordionItem value="z" disabled>
                <AccordionTrigger><span>Disabled item</span><span aria-hidden="true">▾</span></AccordionTrigger>
                <AccordionContent>Never shown.</AccordionContent>
              </AccordionItem>
            </Accordion>
          )}
        </div>
      </Demo>

      <Demo title="Collapsible" note="Controlled open state; content unmounts while closed (keepMounted={false}).">
        <Collapsible open={open} onOpenChange={setOpen}>
          <div class={row}>
            <CollapsibleTrigger class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600">
              {() => (open() ? "Hide details" : "Show details")}
            </CollapsibleTrigger>
          </div>
          <CollapsibleContent keepMounted={false} class="mt-2 rounded-lg bg-slate-100 p-3 text-sm dark:bg-slate-800">
            Mounted only while open.
          </CollapsibleContent>
        </Collapsible>
      </Demo>

      <Demo title="Tabs" note="Compound API. Variants via the theme, activation mode and orientation via props.">
        <div class={row + " text-sm"}>
          <RadioGroup value={variant} onValueChange={setVariant} orientation="horizontal" aria-label="Style" class="flex gap-3">
            <label class="flex items-center gap-1.5"><Radio value="underline"><span /></Radio>underline</label>
            <label class="flex items-center gap-1.5"><Radio value="pills"><span /></Radio>pills</label>
          </RadioGroup>
          <label class="flex items-center gap-2"><ToggleSwitch checked={manual} onCheckedChange={(v: any) => setManual(v === true)} /> manual</label>
          <label class="flex items-center gap-2"><ToggleSwitch checked={vertical} onCheckedChange={(v: any) => setVertical(v === true)} /> vertical</label>
        </div>
        {() => (
          <Tabs defaultValue="overview" variant={variant()} activationMode={manual() ? "manual" : "auto"} orientation={vertical() ? "vertical" : "horizontal"}>
            <TabsList aria-label="Project">
              <Tab value="overview">Overview</Tab>
              <Tab value="activity">Activity</Tab>
              <Tab value="billing" disabled>Billing</Tab>
              <Tab value="settings">Settings</Tab>
            </TabsList>
            <div class="min-w-0 flex-1">
              <TabsPanel value="overview">Arrow keys move focus{() => (manual() ? "; press Enter/Space to activate (manual)." : " and activate immediately (auto).")}</TabsPanel>
              <TabsPanel value="activity">Recent activity goes here.</TabsPanel>
              <TabsPanel value="settings">Settings panel. <UIButton size="sm" variant="outline">Focusable content</UIButton></TabsPanel>
            </div>
          </Tabs>
        )}
      </Demo>
    </div>
  );
}

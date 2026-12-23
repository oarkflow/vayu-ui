import { useState, KitProvider, Tabs, TabsList, Tab, TabsPanel, RadioGroup, Radio, Slider, Button } from "vayu";
import { InputsKit } from "./kit/inputs";
import { PickersKit } from "./kit/pickers";
import { SelectionKit } from "./kit/selection";
import { OverlaysKit } from "./kit/overlays";
import { DataKit } from "./kit/data";

const ACCENTS: Array<[string, string]> = [["Blue", "#2563eb"], ["Violet", "#7c3aed"], ["Emerald", "#059669"], ["Rose", "#e11d48"], ["Amber", "#d97706"]];

/**
 * The styled kit: no theme object, no utility classes — just <KitProvider> and `@import "vayu/kit.css"`.
 * The toolbar changes only design tokens (theme, accent, radius); every component follows.
 */
export function KitExample() {
  const [theme, setTheme] = useState("light");
  const [accent, setAccent] = useState("#2563eb");
  const [radius, setRadius] = useState(8);
  return (
    <KitProvider theme={theme} accent={accent} radius={() => `${radius() / 16}rem`}>
      <div class="rounded-xl border p-5" style="background:var(--vk-bg);color:var(--vk-fg);border-color:var(--vk-border)">
        <div class="mb-6 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-lg p-3 text-sm" style="background:var(--vk-muted)">
          <div class="flex items-center gap-3">
            <span class="font-medium">Theme</span>
            <RadioGroup value={theme} onValueChange={setTheme} orientation="horizontal" aria-label="Theme" class="!flex-row !gap-3">
              {["light", "dark", "system"].map((t) => <label class="flex items-center gap-1.5 capitalize"><Radio value={t}><span /></Radio>{t}</label>)}
            </RadioGroup>
          </div>
          <div class="flex items-center gap-2">
            <span class="font-medium">Accent</span>
            {ACCENTS.map(([name, hex]) => (
              <button type="button" aria-label={name} title={name} onClick={() => setAccent(hex)}
                class="h-6 w-6 rounded-full border-2 border-transparent" style={`background:${hex}`}
                aria-pressed={() => String(accent() === hex)} />
            ))}
          </div>
          <div class="flex w-56 items-center gap-3">
            <span class="font-medium">Radius</span>
            <Slider value={radius} onValueChange={setRadius} min={0} max={20} step={1} aria-label="Corner radius" />
            <span class="w-8 text-right tabular-nums">{radius}</span>
          </div>
          <Button size="sm" variant="outline" onClick={() => { setTheme("light"); setAccent("#2563eb"); setRadius(8); }}>Reset</Button>
        </div>
        <Tabs defaultValue="inputs" variant="pills" keepMounted={false}>
          <TabsList aria-label="Kit sections">
            <Tab value="inputs">Inputs</Tab><Tab value="pickers">Date &amp; time</Tab><Tab value="selection">Selection</Tab><Tab value="overlays">Overlays &amp; navigation</Tab><Tab value="data">Data</Tab>
          </TabsList>
          <TabsPanel value="inputs"><InputsKit /></TabsPanel>
          <TabsPanel value="pickers"><PickersKit /></TabsPanel>
          <TabsPanel value="selection"><SelectionKit /></TabsPanel>
          <TabsPanel value="overlays"><OverlaysKit /></TabsPanel>
          <TabsPanel value="data"><DataKit /></TabsPanel>
        </Tabs>
      </div>
    </KitProvider>
  );
}

import { useState, Select, SelectTrigger, SelectValue, SelectContent, SelectOption, SelectGroup, SelectLabel, Combobox, MultiSelect } from "vayu-ui";
import { Demo } from "../ui/shared";

const FRAMEWORKS = [
  { value: "vayu", label: "Vayu UI", group: "Reactive" }, { value: "solid", label: "SolidJS", group: "Reactive" }, { value: "svelte", label: "Svelte", group: "Compiled" },
  { value: "react", label: "React", group: "Virtual DOM" }, { value: "vue", label: "Vue", group: "Virtual DOM" }, { value: "angular", label: "Angular", group: "Virtual DOM", disabled: true },
  { value: "qwik", label: "Qwik", group: "Reactive" }, { value: "lit", label: "Lit", group: "Web components", keywords: "web components" },
];
const CITIES = ["Amsterdam", "Berlin", "Cairo", "Delhi", "Edinburgh", "Florence", "Geneva", "Helsinki", "Istanbul", "Jakarta", "Kyoto", "Lisbon", "Madrid", "Nairobi", "Oslo", "Paris"];
const LANGS = ["TypeScript", "JavaScript", "Rust", "Go", "Python", "Kotlin", "Swift", "Zig", "Elixir", "Haskell"].map((l) => ({ value: l.toLowerCase(), label: l }));

export function SelectionKit() {
  const [fw, setFw] = useState<string | null>("vayu");
  const [fruit, setFruit] = useState<string | undefined>(undefined);
  const [tags, setTags] = useState<string[]>(["typescript"]);
  const [langs, setLangs] = useState<string[]>(["rust", "go"]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<{ value: string; label: string }[]>([]);
  let timer: any;
  // Simulated server search: filter=false, we own the results.
  const search = (text: string) => {
    setQ(text);
    clearTimeout(timer);
    if (!text.trim()) { setResults([]); setLoading(false); return; }
    setLoading(true);
    timer = setTimeout(() => {
      setResults(CITIES.filter((c) => c.toLowerCase().includes(text.toLowerCase())).map((c) => ({ value: c, label: c })));
      setLoading(false);
    }, 450);
  };
  const out = "text-xs opacity-70";
  return (
    <div class="grid gap-8 md:grid-cols-2">
      <Demo title="Select" note="Listbox with groups, typeahead (even when closed) and a disabled option.">
        <div class="space-y-2">
          <Select value={fruit} onValueChange={setFruit} placeholder="Choose a fruit" name="fruit"
            items={[{ value: "apple", label: "Apple" }, { value: "banana", label: "Banana" }, { value: "cherry", label: "Cherry" }]}>
            <SelectTrigger aria-label="Fruit"><SelectValue /><span aria-hidden="true">▾</span></SelectTrigger>
            <SelectContent label="Fruit">
              <SelectGroup><SelectLabel>Fruit</SelectLabel>
                <SelectOption value="apple">Apple</SelectOption><SelectOption value="banana">Banana</SelectOption><SelectOption value="cherry">Cherry</SelectOption>
              </SelectGroup>
              <SelectGroup><SelectLabel>Vegetables</SelectLabel>
                <SelectOption value="carrot">Carrot</SelectOption><SelectOption value="leek" disabled>Leek (sold out)</SelectOption>
              </SelectGroup>
            </SelectContent>
          </Select>
          <p class={out}>value: {() => fruit() ?? "none"}</p>
        </div>
      </Demo>

      <Demo title="Combobox" note="Type to filter (accent- and case-insensitive, keywords supported). Groups, disabled items, clearable.">
        <div class="space-y-2">
          <Combobox items={FRAMEWORKS} value={fw} onValueChange={setFw} placeholder="Search frameworks…" clearable aria-label="Framework" name="framework" />
          <p class={out}>value: {() => fw() ?? "none"} · try “web components”</p>
        </div>
      </Demo>

      <Demo title="Combobox — async / server search" note="filter={false}: you supply the results; loading and empty states are built in.">
        <div class="space-y-2">
          <Combobox items={results} filter={false} loading={loading} onInputValueChange={(t: string, reason: string) => search(t)} placeholder="Search a city (simulated server)…"
            emptyMessage={() => (q() ? `No city matches “${q()}”` : "Start typing to search")} aria-label="City" openOnFocus={false} />
          <p class={out}>Server-style: results arrive after a short delay.</p>
        </div>
      </Demo>

      <Demo title="Combobox — multiple, creatable" note="Chips, Backspace removes the last one, Enter on new text creates it (allowCustomValue), max 5.">
        <div class="space-y-2">
          <Combobox multiple items={LANGS} value={tags} onValueChange={setTags} allowCustomValue max={5} placeholder="Add tags…" aria-label="Tags" name="tags" />
          <p class={out}>{() => tags().join(", ") || "none"}</p>
        </div>
      </Demo>

      <Demo title="MultiSelect (dropdown)" note="Trigger with chips (+N), searchable checklist, Select all / Clear, form values via name.">
        <div class="space-y-2">
          <MultiSelect items={LANGS} value={langs} onValueChange={setLangs} placeholder="Pick languages" selectAll clearable maxChips={2} aria-label="Languages" name="langs" searchPlaceholder="Filter languages…" />
          <p class={out}>{() => langs().join(", ") || "none"}</p>
        </div>
      </Demo>
    </div>
  );
}

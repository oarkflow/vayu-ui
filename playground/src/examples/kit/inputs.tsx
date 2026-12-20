import {
  useState, useMemo, Button, Toggle, Checkbox, ToggleSwitch, RadioGroup, Radio, TextField, FieldLabel, FieldInput, FieldTextarea,
  FieldDescription, FieldErrorMessage, Slider, Progress, Avatar, Separator,
} from "vayu-ui";
import { Demo, row } from "../ui/shared";

export function InputsKit() {
  const [saving, setSaving] = useState(false);
  const [bold, setBold] = useState(false);
  const [terms, setTerms] = useState<boolean | "indeterminate">("indeterminate");
  const [notify, setNotify] = useState(true);
  const [plan, setPlan] = useState("pro");
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const invalid = useMemo(() => touched() && !/^\S+@\S+\.\S+$/.test(email()));
  const [volume, setVolume] = useState(40);
  const [price, setPrice] = useState<number[]>([200, 800]);
  const [temp, setTemp] = useState(21.5);
  const [pct, setPct] = useState(62);
  const save = () => { setSaving(true); setTimeout(() => setSaving(false), 1400); };
  const labelRow = "flex items-center gap-2 text-sm";
  return (
    <div class="grid gap-8 md:grid-cols-2">
      <Demo title="Buttons" note="variant, size, loading and disabled map straight to the kit.">
        <div class="space-y-3">
          <div class={row}>
            <Button>Primary</Button><Button variant="secondary">Secondary</Button><Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button><Button variant="destructive">Delete</Button><Button variant="link">Link</Button>
          </div>
          <div class={row}>
            <Button size="sm">Small</Button><Button>Default</Button><Button size="lg">Large</Button>
            <Button loading={saving} onClick={save}>{() => (saving() ? "Saving" : "Save")}</Button>
            <Button disabled>Disabled</Button>
            <Toggle pressed={bold} onPressedChange={setBold} aria-label="Bold"><b>B</b></Toggle>
          </div>
        </div>
      </Demo>

      <Demo title="Checkbox, switch, radio" note="Tri-state checkbox (indeterminate), switch, and a radio group with roving focus.">
        <div class="space-y-3">
          <label class={labelRow}>
            <Checkbox checked={terms} onCheckedChange={(v: any) => setTerms(v)}>✓</Checkbox>
            Accept terms <span class="text-xs opacity-60">({() => String(terms())})</span>
          </label>
          <label class={labelRow}><ToggleSwitch checked={notify} onCheckedChange={(v: any) => setNotify(v === true)} /> Notifications {() => (notify() ? "on" : "off")}</label>
          <RadioGroup value={plan} onValueChange={setPlan} aria-label="Plan">
            {[["free", "Free"], ["pro", "Pro"], ["team", "Team"]].map(([v, l]) => (
              <label class={labelRow}><Radio value={v}><span /></Radio>{l}</label>
            ))}
          </RadioGroup>
        </div>
      </Demo>

      <Demo title="TextField" note="Label, description and error are wired through aria automatically.">
        <div class="space-y-4">
          <TextField value={email} onValueChange={setEmail} invalid={invalid} required>
            <FieldLabel>Email</FieldLabel>
            <FieldInput type="email" placeholder="ada@example.com" onBlur={() => setTouched(true)} />
            <FieldDescription>We'll never share it.</FieldDescription>
            <FieldErrorMessage>Enter a valid email address.</FieldErrorMessage>
          </TextField>
          <TextField><FieldLabel>Message</FieldLabel><FieldTextarea rows={3} placeholder="Say hello…" /></TextField>
        </div>
      </Demo>

      <Demo title="Slider" note="Single, range (min gap enforced), decimal steps, marks and vertical. Keyboard: arrows, Shift ×10, Page, Home/End.">
        <div class="space-y-6">
          <div>
            <div class="mb-2 flex justify-between text-xs"><span>Volume</span><b>{volume}</b></div>
            <Slider value={volume} onValueChange={setVolume} aria-label="Volume" marks={[{ value: 0, label: "0" }, { value: 50, label: "50" }, { value: 100, label: "100" }]} />
          </div>
          <div class="pt-4">
            <div class="mb-2 flex justify-between text-xs"><span>Price range</span><b>{() => `$${price()[0]} – $${price()[1]}`}</b></div>
            <Slider value={price} onValueChange={setPrice} min={0} max={1000} step={50} minStepsBetweenThumbs={2} aria-label="Price" getAriaLabel={(i: number) => (i === 0 ? "Minimum price" : "Maximum price")} />
          </div>
          <div class="flex items-end gap-8">
            <div class="flex-1">
              <div class="mb-2 flex justify-between text-xs"><span>Temperature</span><b>{() => `${temp().toFixed(1)} °C`}</b></div>
              <Slider value={temp} onValueChange={setTemp} min={15} max={30} step={0.5} aria-label="Temperature" />
            </div>
            <Slider defaultValue={[30, 70]} orientation="vertical" aria-label="Vertical range" />
          </div>
        </div>
      </Demo>

      <Demo title="Progress, avatar, separator">
        <div class="space-y-4">
          <Progress value={pct} aria-label="Upload" />
          <Slider value={pct} onValueChange={setPct} aria-label="Set progress" />
          <Progress aria-label="Loading" />
          <Separator />
          <div class={row}>
            <Avatar src="https://invalid.example/a.png" alt="Ada Lovelace">AL</Avatar>
            <Avatar alt="Grace Hopper">GH</Avatar>
            <Avatar alt="Alan Turing">AT</Avatar>
          </div>
        </div>
      </Demo>
    </div>
  );
}

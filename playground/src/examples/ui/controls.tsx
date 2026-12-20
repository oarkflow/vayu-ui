import {
  useState, useMemo, Show, Checkbox, ToggleSwitch, RadioGroup, Radio, TextField, FieldLabel, FieldInput, FieldTextarea,
  FieldDescription, FieldErrorMessage, Progress, Avatar, Button as UIButton,
} from "vayu-ui";
import { Demo, row } from "./shared";

const TOPPINGS = ["Cheese", "Mushrooms", "Olives"];

export function ControlsDemo() {
  const [picked, setPicked] = useState<string[]>(["Cheese"]);
  const all = useMemo(() => (picked().length === TOPPINGS.length ? true : picked().length === 0 ? false : "indeterminate"));
  const toggle = (t: string, on: boolean) => setPicked(on ? [...picked(), t] : picked().filter((x) => x !== t));

  const [notify, setNotify] = useState(true);
  const [plan, setPlan] = useState("pro");
  const [horizontal, setHorizontal] = useState(false);

  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const invalid = useMemo(() => touched() && name().trim().length < 2);
  const [bio, setBio] = useState("");

  const [pct, setPct] = useState(35);

  return (
    <div class="grid gap-8 md:grid-cols-2">
      <Demo title="Checkbox (tri-state)" note="Parent is indeterminate when some children are checked.">
        <div class="space-y-2 text-sm">
          <label class="flex items-center gap-2 font-medium">
            <Checkbox checked={all} onCheckedChange={(v: any) => setPicked(v === true ? [...TOPPINGS] : [])}>✓</Checkbox>
            All toppings
          </label>
          {TOPPINGS.map((t) => (
            <label class="ml-6 flex items-center gap-2">
              <Checkbox name="topping" value={t} checked={() => picked().includes(t)} onCheckedChange={(v: any) => toggle(t, v === true)}>✓</Checkbox>
              {t}
            </label>
          ))}
          <p class="text-xs text-slate-500">picked: {() => picked().join(", ") || "none"}</p>
        </div>
      </Demo>

      <Demo title="Switch + RadioGroup" note="Roving tabindex, arrow keys (skip disabled), selection follows focus.">
        <div class="space-y-4 text-sm">
          <label class="flex items-center gap-3">
            <ToggleSwitch checked={notify} onCheckedChange={(v: any) => setNotify(v === true)} />
            Email notifications: <b>{() => (notify() ? "on" : "off")}</b>
          </label>
          <ToggleSwitch checked={horizontal} onCheckedChange={(v: any) => setHorizontal(v === true)} />
          <span class="ml-2 text-xs text-slate-500">horizontal layout</span>
          <RadioGroup value={plan} onValueChange={setPlan} name="plan" orientation={() => (horizontal() ? "horizontal" : "vertical")} aria-label="Plan">
            {[["free", "Free"], ["pro", "Pro"], ["team", "Team (soon)"]].map(([v, label]) => (
              <label class="flex items-center gap-2">
                <Radio value={v} disabled={v === "team"}><span /></Radio>
                {label}
              </label>
            ))}
          </RadioGroup>
          <p class="text-xs text-slate-500">plan: {plan}</p>
        </div>
      </Demo>

      <Demo title="TextField" note="Label ↔ input, description and error are wired with ids + aria-describedby/aria-invalid.">
        <div class="space-y-4">
          <TextField value={name} onValueChange={setName} invalid={invalid} required>
            <FieldLabel>Display name</FieldLabel>
            <FieldInput placeholder="Ada" onBlur={() => setTouched(true)} />
            <FieldDescription>At least 2 characters.</FieldDescription>
            <FieldErrorMessage>Please enter at least 2 characters.</FieldErrorMessage>
          </TextField>
          <TextField value={bio} onValueChange={setBio}>
            <FieldLabel>Bio</FieldLabel>
            <FieldTextarea rows={3} maxlength={120} />
            <FieldDescription>{() => `${bio().length}/120`}</FieldDescription>
          </TextField>
        </div>
      </Demo>

      <Demo title="Progress + Avatar" note="progressbar role with aria-valuenow; Avatar falls back until the image loads (or forever on error).">
        <div class="space-y-4">
          <Progress value={pct} getValueLabel={(v: number, m: number) => `${v} of ${m}`} aria-label="Upload" />
          <div class={row}>
            <UIButton size="sm" variant="outline" onClick={() => setPct(Math.max(0, pct() - 15))}>−15</UIButton>
            <UIButton size="sm" variant="outline" onClick={() => setPct(Math.min(100, pct() + 15))}>+15</UIButton>
            <span class="text-xs text-slate-500">{() => `${pct()}%`}</span>
          </div>
          <Progress aria-label="Indeterminate" />
          <div class={row}>
            <Avatar src="https://invalid.example/none.png" alt="Ada Lovelace">AL</Avatar>
            <Avatar alt="No image">VU</Avatar>
          </div>
        </div>
      </Demo>
    </div>
  );
}

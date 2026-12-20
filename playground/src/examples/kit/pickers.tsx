import {
  useState, Calendar, DatePicker, DateTimePicker, DateRangePicker, TimeField, TimePicker, RadioGroup, Radio, ToggleSwitch,
  addDays, startOfDay, formatDate, toISODate,
} from "vayu-ui";
import { Demo, row } from "../ui/shared";

const LOCALES = [["en-US", "English (US)"], ["de-DE", "Deutsch"], ["fr-FR", "Français"], ["ja-JP", "日本語"]];
const fmt = (d: Date | null, locale: string) => (d ? formatDate(d, locale, { dateStyle: "full" }) : "—");

export function PickersKit() {
  const today = startOfDay(new Date());
  const [locale, setLocale] = useState("en-US");
  const [h24, setH24] = useState(false);
  const [date, setDate] = useState<Date | null>(null);
  const [stamp, setStamp] = useState<Date | null>(new Date(today.getFullYear(), today.getMonth(), today.getDate(), 14, 30));
  const [range, setRange] = useState<{ start: Date | null; end: Date | null }>({ start: null, end: null });
  const [time, setTime] = useState<string | null>("09:30");
  const [alarm, setAlarm] = useState<string | null>(null);
  const [single, setSingle] = useState<Date | null>(today);
  const [multi, setMulti] = useState<Date[]>([]);
  const [calRange, setCalRange] = useState<{ start: Date | null; end: Date | null }>({ start: null, end: null });
  const presets = [
    { label: "Last 7 days", value: () => ({ start: addDays(today, -6), end: today }) },
    { label: "Last 30 days", value: () => ({ start: addDays(today, -29), end: today }) },
    { label: "This month", value: () => ({ start: new Date(today.getFullYear(), today.getMonth(), 1), end: new Date(today.getFullYear(), today.getMonth() + 1, 0) }) },
  ];
  const out = "text-xs opacity-70";
  return (
    <div class="space-y-8">
      <div class="flex flex-wrap items-center gap-6 rounded-lg border p-3 text-sm" style="border-color:var(--vk-border)">
        <span class="font-medium">Locale</span>
        <RadioGroup value={locale} onValueChange={setLocale} orientation="horizontal" aria-label="Locale" class="!flex-row !gap-4">
          {LOCALES.map(([v, l]) => <label class="flex items-center gap-2"><Radio value={v}><span /></Radio>{l}</label>)}
        </RadioGroup>
        <label class="flex items-center gap-2"><ToggleSwitch checked={h24} onCheckedChange={(v: any) => setH24(v === true)} /> 24-hour clock</label>
      </div>

      <div class="grid gap-8 md:grid-cols-2">
        <Demo title="DatePicker" note="Type a date (in the locale's order) or open the calendar. Min/max and disabled weekdays apply to typing too.">
          <div class="space-y-2">
            {() => (
              <DatePicker value={date} onValueChange={setDate} locale={locale()} clearable placeholder="Pick a date" aria-label="Date" name="date"
                min={addDays(today, -30)} max={addDays(today, 365)} isDateDisabled={(d: Date) => d.getDay() === 0} captionLayout="dropdown" />
            )}
            <p class={out}>{() => fmt(date(), locale())} · Sundays disabled · ±1 year</p>
          </div>
        </Demo>

        <Demo title="DateTimePicker" note="Pick the day and edit the time in one popup; typing '12/24/2026 2:30 pm' works too.">
          <div class="space-y-2">
            {() => <DateTimePicker value={stamp} onValueChange={setStamp} locale={locale()} hourCycle={h24() ? 24 : 12} clearable aria-label="Date and time" />}
            <p class={out}>{() => (stamp() ? stamp()!.toString().slice(0, 21) : "—")}</p>
          </div>
        </Demo>

        <Demo title="DateRangePicker" note="Two inputs plus a two-month calendar with presets. Closes when the range is complete.">
          <div class="space-y-2">
            {() => <DateRangePicker value={range} onValueChange={setRange} locale={locale()} presets={presets} clearable startName="from" endName="to" />}
            <p class={out}>{() => (range().start && range().end ? `${toISODate(range().start!)} → ${toISODate(range().end!)}` : range().start ? `${toISODate(range().start!)} → …` : "—")}</p>
          </div>
        </Demo>

        <Demo title="TimeField & TimePicker" note="Segmented spinbuttons: type digits, ↑/↓, PageUp/Down, Home/End, ←/→, Backspace. 'a'/'p' sets AM/PM.">
          <div class="space-y-3">
            <div class={row}>
              {() => <TimeField value={time} onValueChange={setTime} locale={locale()} hourCycle={h24() ? 24 : 12} aria-label="Meeting time" />}
              <span class={out}>{() => time() ?? "incomplete"}</span>
            </div>
            <div class={row}>
              {() => <TimePicker value={alarm} onValueChange={setAlarm} locale={locale()} hourCycle={h24() ? 24 : 12} minuteStep={5} granularity="minute" aria-label="Alarm" />}
              <span class={out}>{() => alarm() ?? "no alarm"}</span>
            </div>
            {() => <TimeField defaultValue="13:45:30" granularity="second" locale={locale()} hourCycle={24} aria-label="With seconds" />}
          </div>
        </Demo>
      </div>

      <div class="grid gap-8 md:grid-cols-2">
        <Demo title="Calendar — single" note="Arrow keys, Home/End (week), PageUp/Down (month), Shift+Page (year).">
          {() => <Calendar mode="single" value={single} onValueChange={setSingle} locale={locale()} showWeekNumbers />}
        </Demo>
        <Demo title="Calendar — range, two months">
          <div class="space-y-1">
            {() => <Calendar mode="range" value={calRange} onValueChange={setCalRange} numberOfMonths={2} locale={locale()} weekStartsOn={1} />}
            <p class={out}>Hover to preview before the second click.</p>
          </div>
        </Demo>
        <Demo title="Calendar — multiple (max 3)">
          <div class="space-y-1">
            {() => <Calendar mode="multiple" value={multi} onValueChange={setMulti} maxSelections={3} locale={locale()} />}
            <p class={out}>{() => multi().map((d) => toISODate(d)).join(", ") || "none selected"}</p>
          </div>
        </Demo>
      </div>
    </div>
  );
}

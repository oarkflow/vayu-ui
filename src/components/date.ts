// Pure date/time helpers. Dates are local calendar dates (time of day ignored unless noted).
// No Date arithmetic crosses DST by adding milliseconds: everything goes through the
// Date(y, m, d) constructor.
export interface DateRange { start: Date | null; end: Date | null }
export interface TimeValue { hour: number; minute: number; second: number }

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
export const endOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
/** Add months, clamping the day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(d: Date, n: number): Date {
  const total = d.getFullYear() * 12 + d.getMonth() + n;
  const year = Math.floor(total / 12), month = ((total % 12) + 12) % 12;
  return new Date(year, month, Math.min(d.getDate(), daysInMonth(year, month)));
}
export const addYears = (d: Date, n: number) => addMonths(d, n * 12);
export const isValidDate = (d: unknown): d is Date => d instanceof Date && !Number.isNaN(d.getTime());
export const isSameDay = (a?: Date | null, b?: Date | null) =>
  !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const isSameMonth = (a?: Date | null, b?: Date | null) =>
  !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
/** <0 if a is before b (by calendar day), 0 if same day, >0 after. */
export const compareDay = (a: Date, b: Date) =>
  (a.getFullYear() - b.getFullYear()) || (a.getMonth() - b.getMonth()) || (a.getDate() - b.getDate());
export const isBeforeDay = (a: Date, b: Date) => compareDay(a, b) < 0;
export const isAfterDay = (a: Date, b: Date) => compareDay(a, b) > 0;
export function clampDay(d: Date, min?: Date | null, max?: Date | null): Date {
  if (min && isBeforeDay(d, min)) return startOfDay(min);
  if (max && isAfterDay(d, max)) return startOfDay(max);
  return d;
}
export const isBetweenDays = (d: Date, a: Date, b: Date) => {
  const [lo, hi] = compareDay(a, b) <= 0 ? [a, b] : [b, a];
  return compareDay(d, lo) >= 0 && compareDay(d, hi) <= 0;
};
export const diffDays = (a: Date, b: Date) =>
  Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 86400000);

export function startOfWeek(d: Date, weekStartsOn = 0): Date {
  const diff = (d.getDay() - weekStartsOn + 7) % 7;
  return addDays(d, -diff);
}
export const endOfWeek = (d: Date, weekStartsOn = 0) => addDays(startOfWeek(d, weekStartsOn), 6);

/** Weeks of a month as 7-day rows. `fixedWeeks` always returns 6 rows. */
export function monthMatrix(month: Date, weekStartsOn = 0, fixedWeeks = false): Date[][] {
  const first = startOfMonth(month);
  const start = startOfWeek(first, weekStartsOn);
  const lastDay = endOfMonth(month);
  const weeks = fixedWeeks ? 6 : Math.ceil((diffDays(lastDay, start) + 1) / 7);
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)));
}

/** ISO week number (1-53). */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - yearStart) / 86400000 + 1) / 7);
}

// ---- ISO ------------------------------------------------------------------
const pad = (n: number, len = 2) => String(n).padStart(len, "0");
export const toISODate = (d: Date) => `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Strict YYYY-MM-DD -> local Date (null when malformed or not a real date). */
export function parseISODate(text: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!m) return null;
  return makeDate(+m[1], +m[2] - 1, +m[3]);
}
/** Real calendar date or null (rejects Feb 30 etc.). */
export function makeDate(y: number, m: number, d: number): Date | null {
  const date = new Date(y, m, d);
  if (y < 100) date.setFullYear(y);
  return date.getFullYear() === y && date.getMonth() === m && date.getDate() === d ? date : null;
}

// ---- Intl ---------------------------------------------------------------
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function dtf(locale: string | undefined, opts: Intl.DateTimeFormatOptions) {
  const key = (locale ?? "") + JSON.stringify(opts);
  let f = fmtCache.get(key);
  if (!f) fmtCache.set(key, f = new Intl.DateTimeFormat(locale, opts));
  return f;
}
export const formatDate = (d: Date, locale?: string, opts: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" }) =>
  dtf(locale, opts).format(d);
export const monthNames = (locale?: string, style: "long" | "short" = "long") =>
  Array.from({ length: 12 }, (_, i) => dtf(locale, { month: style }).format(new Date(2021, i, 1)));
/** Weekday labels starting at `weekStartsOn`. */
export function weekdayNames(locale: string | undefined, weekStartsOn = 0, style: "narrow" | "short" | "long" = "short") {
  return Array.from({ length: 7 }, (_, i) => dtf(locale, { weekday: style }).format(new Date(2021, 7, 1 + ((weekStartsOn + i) % 7)))); // 2021-08-01 is a Sunday
}
/** First day of the week for a locale: 0=Sunday … 6=Saturday. */
export function localeWeekStart(locale?: string): number {
  try {
    const loc: any = new (Intl as any).Locale(locale || (typeof navigator !== "undefined" ? navigator.language : "en-US"));
    const info = loc.getWeekInfo ? loc.getWeekInfo() : loc.weekInfo;
    if (info?.firstDay) return info.firstDay % 7; // Intl uses 1=Mon … 7=Sun
  } catch { /* fall through */ }
  const region = (locale || "en-US").split("-")[1]?.toUpperCase();
  return region && !["US", "CA", "JP", "BR", "MX", "IN", "AU", "PH", "ZA", "KR", "TW", "IL", "SA"].includes(region) ? 1 : 0;
}

/**
 * Parse user-typed dates. Accepts ISO (2026-12-19) and numeric day/month/year in the
 * locale's own order (12/19/2026 for en-US, 19.12.2026 for de-DE). Two-digit years map to 20xx.
 */
export function parseDateInput(text: string, locale?: string): Date | null {
  const s = text.trim();
  if (!s) return null;
  const iso = parseISODate(s);
  if (iso) return iso;
  const nums = s.split(/[^\d]+/).filter(Boolean);
  if (nums.length !== 3 || !/^[\d\s./\-,]+$/.test(s)) return null;
  const order = datePartOrder(locale);
  const v: Record<string, number> = {};
  order.forEach((k, i) => { v[k] = Number(nums[i]); });
  let year = v.year;
  if (nums[order.indexOf("year")].length <= 2) year += 2000;
  return makeDate(year, v.month - 1, v.day);
}
export function datePartOrder(locale?: string): Array<"day" | "month" | "year"> {
  const parts = dtf(locale, { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(2021, 10, 25));
  const order = parts.filter(p => p.type === "day" || p.type === "month" || p.type === "year").map(p => p.type) as any;
  return order.length === 3 ? order : ["month", "day", "year"];
}

// ---- time -----------------------------------------------------------------
export function formatTime(t: TimeValue, withSeconds = false): string {
  return `${pad(t.hour)}:${pad(t.minute)}${withSeconds ? ":" + pad(t.second) : ""}`;
}
/** "HH:mm" or "HH:mm:ss" (24h) -> TimeValue, null if invalid. */
export function parseTime(text: string | null | undefined): TimeValue | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec((text ?? "").trim());
  if (!m) return null;
  const hour = +m[1], minute = +m[2], second = m[3] ? +m[3] : 0;
  return hour < 24 && minute < 60 && second < 60 ? { hour, minute, second } : null;
}
/** Parse typed time: "2:30 pm", "14:30", "2pm", "9.05". */
export function parseTimeInput(text: string): TimeValue | null {
  const m = /^\s*(\d{1,2})(?:[:.](\d{2}))?(?:[:.](\d{2}))?\s*([ap])?\.?m?\.?\s*$/i.exec(text);
  if (!m) return null;
  let hour = +m[1];
  const minute = m[2] ? +m[2] : 0, second = m[3] ? +m[3] : 0;
  const period = m[4]?.toLowerCase();
  if (period) { if (hour < 1 || hour > 12) return null; hour = (hour % 12) + (period === "p" ? 12 : 0); }
  return hour < 24 && minute < 60 && second < 60 ? { hour, minute, second } : null;
}
export const timeOf = (d: Date): TimeValue => ({ hour: d.getHours(), minute: d.getMinutes(), second: d.getSeconds() });
export const withTime = (d: Date, t: TimeValue) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), t.hour, t.minute, t.second);
export const timeToSeconds = (t: TimeValue) => t.hour * 3600 + t.minute * 60 + t.second;
export const to12Hour = (hour: number) => ({ hour12: hour % 12 === 0 ? 12 : hour % 12, period: hour >= 12 ? "PM" as const : "AM" as const });
export const from12Hour = (hour12: number, period: "AM" | "PM") => (hour12 % 12) + (period === "PM" ? 12 : 0);
/** Locale default: 12h for en-US style locales. */
export function localeHourCycle(locale?: string): 12 | 24 {
  const hc = dtf(locale, { hour: "numeric" }).resolvedOptions().hourCycle;
  return hc === "h11" || hc === "h12" ? 12 : 24;
}
export function localePeriodLabels(locale?: string): { am: string; pm: string } {
  const get = (h: number) => dtf(locale, { hour: "numeric", hour12: true }).formatToParts(new Date(2021, 0, 1, h)).find(p => p.type === "dayPeriod")?.value;
  return { am: get(9) ?? "AM", pm: get(15) ?? "PM" };
}

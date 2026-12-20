// Internationalization: reactive locale, message lookup with interpolation
// and CLDR plurals (via Intl.PluralRules), Intl-based formatting, RTL dir.
//
//   const i18n = createI18n({ locale: "en", messages: { en: { hi: "Hi {name}", items_one: "{count} item", items_other: "{count} items" } } });
//   i18n.t("hi", { name: "Ada" });  i18n.t("items", { count: 3 });
//   i18n.setLocale("ar");  // t() reads are reactive; document lang/dir update
import { signal, createContext, useContext } from "../core/reactive.js";

export type Messages = { [key: string]: string | Messages };
export interface I18nOptions {
  locale: string;
  fallback?: string;
  messages: Record<string, Messages>;
  /** Called for missing keys (default returns the key). */
  onMissing?: (key: string, locale: string) => string | void;
  /** Update document.documentElement lang/dir on locale change (default true). */
  syncDocument?: boolean;
}

const RTL = new Set(["ar", "he", "fa", "ur", "ps", "sd", "yi", "dv", "ku"]);
export const isRtl = (locale: string) => RTL.has(locale.toLowerCase().split("-")[0]);

function lookup(messages: Messages | undefined, key: string): string | undefined {
  if (!messages) return undefined;
  if (typeof messages[key] === "string") return messages[key] as string; // flat "a.b" keys
  let cur: any = messages;
  for (const part of key.split(".")) { cur = cur && typeof cur === "object" ? cur[part] : undefined; }
  return typeof cur === "string" ? cur : undefined;
}

export function createI18n(options: I18nOptions) {
  const locale = signal(options.locale);
  const fmtCache = new Map<string, any>();
  const fmt = <T,>(kind: string, loc: string, opts: any, make: () => T): T => {
    const k = kind + "|" + loc + "|" + JSON.stringify(opts ?? {});
    let f = fmtCache.get(k);
    if (!f) fmtCache.set(k, f = make());
    return f;
  };
  const applyDoc = (loc: string) => {
    if (options.syncDocument === false || typeof document === "undefined") return;
    document.documentElement.setAttribute("lang", loc);
    document.documentElement.setAttribute("dir", isRtl(loc) ? "rtl" : "ltr");
  };
  applyDoc(options.locale);

  const chain = (loc: string) => {
    const out = [loc];
    const base = loc.split("-")[0];
    if (base !== loc) out.push(base);
    if (options.fallback && !out.includes(options.fallback)) out.push(options.fallback);
    return out;
  };

  const i18n = {
    locale,
    setLocale(next: string) { locale.set(next); applyDoc(next); },
    dir: () => (isRtl(locale()) ? "rtl" : "ltr"),
    /** Translate. Reads the locale signal, so calls inside JSX/effects are reactive. */
    t(key: string, params: Record<string, any> = {}): string {
      const loc = locale();
      let raw: string | undefined;
      for (const l of chain(loc)) {
        const messages = options.messages[l];
        if (typeof params.count === "number") {
          const cat = fmt("plural", l, undefined, () => new Intl.PluralRules(l)).select(params.count);
          raw = lookup(messages, `${key}_${cat}`) ?? (params.count === 0 ? lookup(messages, `${key}_zero`) : undefined)
            ?? lookup(messages, `${key}_other`);
        }
        raw ??= lookup(messages, key);
        if (raw !== undefined) break;
      }
      if (raw === undefined) return (options.onMissing?.(key, loc) as string) ?? key;
      return raw.replace(/\{(\w+)\}/g, (m, name) => {
        if (!(name in params)) return m;
        const v = params[name];
        return typeof v === "number" ? i18n.number(v) : String(v);
      });
    },
    has: (key: string) => chain(locale()).some(l => lookup(options.messages[l], key) !== undefined),
    number: (n: number, opts?: Intl.NumberFormatOptions) =>
      fmt("n", locale(), opts, () => new Intl.NumberFormat(locale(), opts)).format(n),
    currency: (n: number, currency: string) =>
      fmt("c", locale(), currency, () => new Intl.NumberFormat(locale(), { style: "currency", currency })).format(n),
    date: (d: Date | number, opts?: Intl.DateTimeFormatOptions) =>
      fmt("d", locale(), opts, () => new Intl.DateTimeFormat(locale(), opts)).format(d),
    relative: (value: number, unit: Intl.RelativeTimeFormatUnit, opts?: Intl.RelativeTimeFormatOptions) =>
      fmt("r", locale(), opts, () => new Intl.RelativeTimeFormat(locale(), opts)).format(value, unit),
    list: (items: string[], opts?: Intl.ListFormatOptions) =>
      fmt("l", locale(), opts, () => new Intl.ListFormat(locale(), opts)).format(items),
    /** Add or merge messages at runtime (e.g. after lazy-loading a locale file). */
    addMessages(loc: string, messages: Messages) {
      options.messages[loc] = { ...(options.messages[loc] || {}), ...messages };
      locale.set(locale.peek()); // notify readers
    },
  };
  return i18n;
}
export type I18n = ReturnType<typeof createI18n>;

const I18nContext = createContext<I18n | null>(null);
export function I18nProvider(props: { i18n: I18n; children?: any }) {
  return I18nContext.Provider({ value: props.i18n, get children() { return props.children; } } as any);
}
export function useI18n(): I18n {
  const i18n = useContext(I18nContext);
  if (!i18n) throw new Error("useI18n() requires <I18nProvider>");
  return i18n;
}

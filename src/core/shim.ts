// Runtime shims + normalization helpers.
//
// installShims() fills small platform gaps so app code can use modern APIs
// everywhere. It only adds what is missing and never overwrites natives.
// CSS normalization (preflight) lives in css.ts as `preflightCss` /
// `normalizeCss` and is included by generateCss() by default.

export function installShims(): string[] {
  const installed: string[] = [];
  const g: any = globalThis;

  if (typeof g.structuredClone !== "function") {
    g.structuredClone = (value: any) =>
      value === undefined ? undefined : JSON.parse(JSON.stringify(value));
    installed.push("structuredClone");
  }
  if (typeof g.queueMicrotask !== "function") {
    g.queueMicrotask = (fn: () => void) => { Promise.resolve().then(fn); };
    installed.push("queueMicrotask");
  }
  if (!Array.prototype.at) {
    Object.defineProperty(Array.prototype, "at", {
      value: function (index: number) {
        const i = index < 0 ? this.length + index : index;
        return this[i];
      },
      writable: true, configurable: true,
    });
    installed.push("Array.prototype.at");
  }
  if (!String.prototype.at) {
    Object.defineProperty(String.prototype, "at", {
      value: function (index: number) {
        const i = index < 0 ? this.length + index : index;
        return this[i];
      },
      writable: true, configurable: true,
    });
    installed.push("String.prototype.at");
  }
  if (typeof (Object as any).hasOwn !== "function") {
    (Object as any).hasOwn = (obj: object, key: PropertyKey) =>
      Object.prototype.hasOwnProperty.call(obj, key);
    installed.push("Object.hasOwn");
  }
  if (typeof g.requestIdleCallback !== "function" && typeof setTimeout === "function") {
    g.requestIdleCallback = (fn: (deadline: any) => void) =>
      setTimeout(() => fn({ didTimeout: false, timeRemaining: () => 50 }), 1);
    g.cancelIdleCallback = (id: any) => clearTimeout(id);
    installed.push("requestIdleCallback");
  }
  if (typeof g.ResizeObserver !== "function" && typeof window !== "undefined") {
    g.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    installed.push("ResizeObserver");
  }
  if (typeof g.IntersectionObserver !== "function" && typeof window !== "undefined") {
    g.IntersectionObserver = class {
      constructor(private callback: any) {}
      observe(target: any) {
        this.callback([{ target, isIntersecting: true, intersectionRatio: 1 }], this);
      }
      unobserve() {}
      disconnect() {}
      takeRecords() { return []; }
    };
    installed.push("IntersectionObserver");
  }
  return installed;
}

/** Normalize a value for form comparison: trim strings, empty -> undefined. */
export function normalizeValue(value: any): any {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  return value;
}

// Pagination, VirtualList, DataTable — headless.
import {
  h, signal, onCleanup, untrack, useComponent, useControllable, forwardProps, read, isBrowser, useId,
} from "./core.js";
import { For } from "../dom/runtime.js";
import type { JSXValue, VayuComponentBaseProps } from "../core/jsx-types.js";

// ------------------------------------------------------------- Pagination
export type PaginationItem = number | "ellipsis-start" | "ellipsis-end";

/**
 * Page numbers to show, with ellipses, always `2 * siblings + 2 * boundaries + 3`
 * slots wide once there are enough pages, so the control never changes width
 * while paging. `page` is 1-based.
 */
export function paginationRange(page: number, pageCount: number, siblings = 1, boundaries = 1): PaginationItem[] {
  const count = Math.max(0, Math.floor(pageCount));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), Math.max(1, count));
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  const total = 2 * siblings + 2 * boundaries + 3;
  if (count <= total) return range(1, count);
  const startPages = range(1, boundaries);
  const endPages = range(count - boundaries + 1, count);
  const left = Math.max(Math.min(current - siblings, count - boundaries - siblings * 2 - 1), boundaries + 2);
  const right = Math.min(Math.max(current + siblings, boundaries + siblings * 2 + 2), count - boundaries - 1);
  return [
    ...startPages,
    left > boundaries + 2 ? "ellipsis-start" as const : boundaries + 1,
    ...range(left, right),
    right < count - boundaries - 1 ? "ellipsis-end" as const : count - boundaries,
    ...endPages,
  ];
}

export interface PaginationProps extends VayuComponentBaseProps {
  page?: JSXValue<number | undefined>;
  defaultPage?: number;
  pageCount: JSXValue<number>;
  onPageChange?: (page: number) => void;
  siblingCount?: number;
  boundaryCount?: number;
  /** Accessible names. */
  labels?: { nav?: string; previous?: string; next?: string; page?: (page: number) => string };
}

/**
 * Page navigation. Controlled (`page` + `onPageChange`) or uncontrolled (`defaultPage`).
 *   <Pagination pageCount={20} onPageChange={load} />
 * Renders <nav><ul><li><button aria-current="page">…; every part carries data-slot
 * (root, list, item, previous, next, page, ellipsis).
 */
export function Pagination(props: PaginationProps) {
  const c = useComponent("Pagination", props, {}, ["variant", "size"]);
  const count = () => Math.max(0, Math.floor(Number(read(props.pageCount)) || 0));
  const [raw, setRaw] = useControllable<number>({
    value: () => read(props.page), defaultValue: props.defaultPage ?? 1, onChange: v => props.onPageChange?.(v),
  });
  const page = () => Math.min(Math.max(1, Math.floor(raw()) || 1), Math.max(1, count()));
  const go = (n: number) => { const next = Math.min(Math.max(1, n), count()); if (next !== page()) setRaw(next); };
  const labels = { nav: "Pagination", previous: "Previous page", next: "Next page", page: (n: number) => `Page ${n}`, ...props.labels };
  const button = (slot: string, label: string, text: any, target: number, disabled: boolean, extra: Record<string, any> = {}) =>
    h("li", c.attrs("item"), h("button", {
      ...c.attrs(slot, { disabled: () => disabled }), type: "button", "aria-label": label, disabled, ...extra,
      onClick: () => go(target),
    }, text));
  return h("nav", {
    ...forwardProps(props, ["page", "defaultPage", "pageCount", "onPageChange", "siblingCount", "boundaryCount", "labels"]),
    ...c.attrs("root", { page, count }), "aria-label": labels.nav,
  }, h("ul", c.attrs("list"), () => {
    const current = page(), total = count();
    if (total === 0) return null;
    const items = paginationRange(current, total, props.siblingCount ?? 1, props.boundaryCount ?? 1).map(item => {
      if (typeof item !== "number") return h("li", c.attrs("item"), h("span", { ...c.attrs("ellipsis"), "aria-hidden": "true" }, "…"));
      return button("page", labels.page(item), String(item), item, false,
        { ...c.attrs("page", { current: () => item === current }), "aria-current": item === current ? "page" : undefined });
    });
    return [
      button("previous", labels.previous, "‹", current - 1, current <= 1),
      ...items,
      button("next", labels.next, "›", current + 1, current >= total),
    ];
  }));
}

// -------------------------------------------------------------- VirtualList
export interface VirtualListProps<T = unknown> extends Omit<VayuComponentBaseProps, "children"> {
  items: JSXValue<readonly T[]>;
  /** Fixed row height in px. */
  itemHeight: number;
  /** Viewport height: px number or any CSS length (measured). Default 400. */
  height?: number | string;
  /** Extra rows rendered above and below the viewport. Default 4. */
  overscan?: number;
  children: (item: T, index: number) => any;
  /** Accessible name for the list. */
  label?: string;
}
export interface VirtualListElement extends HTMLElement {
  scrollToIndex(index: number, align?: "start" | "center" | "end"): void;
}

/**
 * Windowed list for thousands of fixed-height rows: only the rows in (and just
 * outside) the viewport exist in the DOM, rows are reused while scrolling.
 *   <VirtualList items={rows} itemHeight={32} height={400}>{(row) => <span>{row.name}</span>}</VirtualList>
 * `items` is read reactively; replacing the array rebuilds the visible rows.
 * The element has `scrollToIndex(index, align)`.
 */
export function VirtualList<T = unknown>(props: VirtualListProps<T>) {
  const c = useComponent("VirtualList", props, {});
  const itemHeight = Math.max(1, props.itemHeight);
  const overscan = Math.max(0, props.overscan ?? 4);
  const numericHeight = typeof props.height === "number" ? props.height : undefined;
  const scrollTop = signal(0);
  const viewport = signal(numericHeight ?? 400);
  const items = () => (read(props.items) ?? []) as readonly T[];
  let cache = new Map<number, { index: number; item: T }>();
  let cacheFor: readonly T[] | null = null;
  const windowed = () => {
    const list = items();
    if (list !== cacheFor) { cache = new Map(); cacheFor = list; }
    const first = Math.max(0, Math.floor(scrollTop() / itemHeight) - overscan);
    const last = Math.min(list.length, Math.ceil((scrollTop() + viewport()) / itemHeight) + overscan);
    const out: { index: number; item: T }[] = [];
    for (let i = first; i < last; i++) {
      let row = cache.get(i);
      if (!row) { row = { index: i, item: list[i] }; cache.set(i, row); }
      out.push(row);
    }
    for (const key of cache.keys()) if (key < first || key >= last) cache.delete(key);
    return out;
  };
  let el: VirtualListElement | null = null;
  let observer: ResizeObserver | undefined;
  const measure = () => { if (el && numericHeight === undefined) viewport.set(el.clientHeight || 400); };
  onCleanup(() => observer?.disconnect());
  const style = () => `overflow:auto;position:relative;height:${typeof props.height === "number" ? props.height + "px" : props.height ?? "400px"}`;
  return h("div", {
    ...forwardProps(props, ["items", "itemHeight", "height", "overscan", "label"]),
    ...c.attrs("root"), role: "list", "aria-label": props.label, tabindex: "0", style,
    ref: (node: VirtualListElement) => {
      el = node;
      node.scrollToIndex = (index, align = "start") => {
        const top = index * itemHeight;
        const offset = align === "start" ? top : align === "center" ? top - (node.clientHeight - itemHeight) / 2 : top - node.clientHeight + itemHeight;
        node.scrollTop = Math.max(0, Math.min(offset, Math.max(0, items().length * itemHeight - node.clientHeight)));
        scrollTop.set(node.scrollTop);
      };
      if (isBrowser()) {
        measure();
        if (typeof ResizeObserver !== "undefined") { observer = new ResizeObserver(measure); observer.observe(node); }
      }
      (props as any).ref && ((props as any).ref.current = node);
    },
    onScroll: (e: Event) => { const top = (e.currentTarget as HTMLElement).scrollTop; if (top !== untrack(scrollTop)) scrollTop.set(top); },
  }, h("div", { ...c.attrs("spacer"), role: "presentation", style: () => `position:relative;height:${items().length * itemHeight}px;width:100%` },
    h(For, { each: windowed, key: (row: { index: number }) => row.index }, (row: { index: number; item: T }) =>
      h("div", {
        ...c.attrs("item", { index: () => row.index }), role: "listitem",
        "aria-posinset": row.index + 1, "aria-setsize": () => items().length,
        style: `position:absolute;left:0;right:0;top:${row.index * itemHeight}px;height:${itemHeight}px`,
      }, props.children(row.item, row.index)))));
}

// ----------------------------------------------------------------- DataTable
export interface DataColumn<T = any> {
  key: string;
  header: any;
  /** Value used for sorting and the default cell. Defaults to `row[key]`. */
  accessor?: (row: T) => unknown;
  /** Custom cell content. */
  cell?: (value: any, row: T) => any;
  sortable?: boolean;
  /** Custom comparator, ascending. */
  compare?: (a: T, b: T) => number;
  align?: "start" | "center" | "end";
}
export interface DataTableSort { key: string; direction: "asc" | "desc" }
export interface DataTableProps<T = any> extends VayuComponentBaseProps {
  columns: DataColumn<T>[];
  rows: JSXValue<readonly T[]>;
  /** Stable key per row (keeps row DOM across sorts and pages). Defaults to the row object. */
  getRowKey?: (row: T, index: number) => string | number | object;
  sort?: JSXValue<DataTableSort | null | undefined>;
  defaultSort?: DataTableSort | null;
  onSortChange?: (sort: DataTableSort | null) => void;
  /** Show this many rows per page and render a <Pagination> below the table. */
  pageSize?: number;
  page?: JSXValue<number | undefined>;
  defaultPage?: number;
  onPageChange?: (page: number) => void;
  caption?: any;
  empty?: any;
}

const collator = typeof Intl !== "undefined" ? new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }) : null;
/** Default ordering: nullish last, numbers and dates numerically, everything else by natural text order. */
export function compareValues(a: unknown, b: unknown): number {
  const aNull = a == null || a === "", bNull = b == null || b === "";
  if (aNull || bNull) return aNull === bNull ? 0 : aNull ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  const x = String(a), y = String(b);
  return collator ? collator.compare(x, y) : x < y ? -1 : x > y ? 1 : 0;
}

/**
 * Accessible data table with click-to-sort headers (none → ascending →
 * descending → none) and optional built-in pagination. Sorting is stable and
 * done on a copy; `rows` is never mutated.
 *   <DataTable rows={users} getRowKey={u => u.id} pageSize={20}
 *     columns={[{ key: "name", header: "Name", sortable: true }, { key: "age", header: "Age", sortable: true, align: "end" }]} />
 */
export function DataTable<T = any>(props: DataTableProps<T>) {
  const c = useComponent("DataTable", props, {});
  const uid = useId("table");
  const [sort, setSort] = useControllable<DataTableSort | null>({
    value: () => read(props.sort), defaultValue: props.defaultSort ?? null, onChange: v => props.onSortChange?.(v),
  });
  const [page, setPage] = useControllable<number>({
    value: () => read(props.page), defaultValue: props.defaultPage ?? 1, onChange: v => props.onPageChange?.(v),
  });
  const rows = () => (read(props.rows) ?? []) as readonly T[];
  const column = (key: string) => props.columns.find(col => col.key === key);
  const cellValue = (col: DataColumn<T>, row: T) => (col.accessor ? col.accessor(row) : (row as any)?.[col.key]);
  const sorted = () => {
    const list = rows(), s = sort(), col = s && column(s.key);
    if (!s || !col) return list;
    const cmp = col.compare ?? ((a: T, b: T) => compareValues(cellValue(col, a), cellValue(col, b)));
    const sign = s.direction === "desc" ? -1 : 1;
    // Decorate with the original index so equal rows keep their order (stable in every engine).
    return list.map((row, i) => [row, i] as const).sort((a, b) => sign * cmp(a[0], b[0]) || a[1] - b[1]).map(([row]) => row);
  };
  const pageCount = () => (props.pageSize ? Math.max(1, Math.ceil(rows().length / props.pageSize)) : 1);
  const currentPage = () => Math.min(Math.max(1, page()), pageCount());
  const visible = () => {
    const list = sorted();
    if (!props.pageSize) return list;
    const start = (currentPage() - 1) * props.pageSize;
    return list.slice(start, start + props.pageSize);
  };
  const toggle = (col: DataColumn<T>) => {
    const s = untrack(sort);
    setSort(!s || s.key !== col.key ? { key: col.key, direction: "asc" } : s.direction === "asc" ? { key: col.key, direction: "desc" } : null);
    if (props.pageSize) setPage(1);
  };
  const ariaSort = (col: DataColumn<T>) => {
    if (!col.sortable) return undefined;
    const s = sort();
    return s?.key === col.key ? (s.direction === "asc" ? "ascending" : "descending") : "none";
  };
  const alignAttr = (col: DataColumn<T>) => (col.align && col.align !== "start" ? { "data-align": col.align } : {});
  const table = h("table", {
    ...forwardProps(props, ["columns", "rows", "getRowKey", "sort", "defaultSort", "onSortChange", "pageSize", "page", "defaultPage", "onPageChange", "caption", "empty"]),
    ...c.attrs("root"),
  },
    props.caption ? h("caption", c.attrs("caption"), props.caption) : null,
    h("thead", c.attrs("head"), h("tr", c.attrs("header-row"), props.columns.map(col =>
      h("th", { ...c.attrs("header", { sortable: () => !!col.sortable }), ...alignAttr(col), scope: "col", "aria-sort": () => ariaSort(col) },
        col.sortable
          ? h("button", { ...c.attrs("sort"), type: "button", onClick: () => toggle(col) }, col.header,
            h("span", { ...c.attrs("sort-icon"), "aria-hidden": "true" }, () => (sort()?.key === col.key ? (sort()!.direction === "asc" ? "▲" : "▼") : "↕")))
          : col.header)))),
    h("tbody", c.attrs("body"),
      h(For, { each: visible, key: (row: T, i?: number) => (props.getRowKey ? props.getRowKey(row, i ?? 0) : row) }, (row: T) =>
        h("tr", c.attrs("row"), props.columns.map(col => {
          const value = cellValue(col, row);
          return h("td", { ...c.attrs("cell"), ...alignAttr(col) }, col.cell ? col.cell(value, row) : value == null ? "" : String(value));
        }))),
      () => (rows().length === 0 && props.empty != null
        ? h("tr", c.attrs("empty-row"), h("td", { ...c.attrs("empty"), colspan: props.columns.length }, props.empty)) : null)));
  if (!props.pageSize) return table;
  return h("div", { ...c.attrs("container"), id: uid }, table,
    h(Pagination, { page: currentPage, pageCount, onPageChange: (n: number) => setPage(n) }));
}

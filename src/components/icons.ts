// Tiny inline SVG icons (stroke = currentColor) used by default markup. Replaceable via
// the `icons` prop where components accept it.
import { h } from "./core.js";

const svg = (size: number, ...paths: string[]) => () =>
  h("svg", {
    width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2",
    "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false", "data-slot": "icon",
  }, paths.map(d => h("path", { d })));

export const icons = {
  chevronLeft: svg(16, "m15 18-6-6 6-6"),
  chevronRight: svg(16, "m9 18 6-6-6-6"),
  chevronDown: svg(16, "m6 9 6 6 6-6"),
  chevronsUpDown: svg(16, "m7 15 5 5 5-5", "m7 9 5-5 5 5"),
  check: svg(14, "M20 6 9 17l-5-5"),
  x: svg(14, "M18 6 6 18", "m6 6 12 12"),
  calendar: svg(16, "M8 2v4", "M16 2v4", "M3 10h18", "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"),
  clock: svg(16, "M12 6v6l4 2", "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z"),
  search: svg(16, "m21 21-4.3-4.3", "M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z"),
};
export type IconName = keyof typeof icons;

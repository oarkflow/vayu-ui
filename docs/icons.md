# SVG icons

Vayu ships **50,939 components in 31 families** generated from
[react-icons 5.7.0](https://www.npmjs.com/package/react-icons/v/5.7.0).
Keep the upstream component name and change the import prefix from
`react-icons/` to `vayu-ui/icons/`. The SVG components run in Vayu without
React, an icon font, or requests to an external icon service.
Use the dedicated `vayu-ui/reactive`, `vayu-ui/dom`, and icon family entry
points in examples and applications so imports stay focused.

```tsx
import { signal } from "vayu-ui/reactive";
import { FiSearch, FiX } from "vayu-ui/icons/fi";
import { FaGithub } from "vayu-ui/icons/fa6";
import { MdHome } from "vayu-ui/icons/md";

function Toolbar() {
  const size = signal(20);
  return (
    <nav aria-label="Shortcuts">
      <a href="/"><MdHome size={size} /> Home</a>
      <button aria-label="Search"><FiSearch size={size} /></button>
      <button aria-label="Clear"><FiX strokeWidth={1.5} /></button>
      <a href="https://github.com"><FaGithub title="GitHub" /></a>
    </nav>
  );
}
```

Run `pnpm dev` and open [Icons](http://127.0.0.1:5173/icons) to search the
playground's common icon examples, preview size and color, and copy a working
TSX example. Import any other icon by its named export from its family pack.
Both Font Awesome families export `FaGithub`. The pack path selects the version.

## Rendering and accessibility

- Icons default to `1em` and inherit the surrounding text color. The original
  view box, line weights and multicolor details come from the source artwork.
  Pass `size`, `width`, `height`, `color`, `strokeWidth`, `fill` or `stroke`
  as values or accessors. Width and height override size independently. Icons
  align optically with text by default; set `style={{ verticalAlign: "middle" }}`
  or another value when a layout needs different alignment.
- An unlabelled icon defaults to `aria-hidden="true"` and `focusable="false"`.
  Give an icon-only button its own accessible label. Give a standalone image
  a `title`, `aria-label` or `aria-labelledby`. A title produces an SVG
  `<title>` and an accessible name. Use `decorative` to hide a redundant image.
- Use `class`, `className`, `style`, `ref`, `onClick`, ARIA and data attributes
  as on other Vayu elements. SVG events use normal component cleanup.
- Server rendering emits SVG markup. Hydration reuses the outer SVG and
  builds its geometry in the SVG namespace. IDs for definitions and their
  references are scoped per instance within a render.

## Shared defaults and custom icons

```tsx
import { IconContext, createIcon } from "vayu-ui/icons";
import { FiMail } from "vayu-ui/icons/fi";

const Dot = createIcon({
  tag: "svg", attr: { viewBox: "0 0 8 8" },
  child: [{ tag: "circle", attr: { cx: 4, cy: 4, r: 3 }, child: [] }],
});

function Inbox() {
  return (
    <IconContext.Provider value={{ size: 18, className: "toolbar-icon" }}>
      <FiMail /> Inbox <Dot color="green" title="Online" />
    </IconContext.Provider>
  );
}
```

`GenIcon` is an alias of `createIcon`. Supply trusted SVG trees.
`IconBase` wraps custom SVG children. `Icon` accepts a component through its
`icon` prop. The headless widgets also accept replacement icons where
documented, for example `<DatePicker icons={{ calendar: FiCalendar }} />`.

## Runtime lookup

Use named imports for fixed icons. Bundlers can remove unused exports.
For a picker that needs the whole collection, use the catalog entry point.

```ts
import { IconsManifest, iconCount, iconNames, loadIcon, loadIconPack } from "vayu-ui/icons/catalog";

const search = await loadIcon("fi", "FiSearch");
const feather = await loadIconPack("fi");
const names = iconNames.fi.filter(name => name.includes("Arrow"));
```

Pack loading uses dynamic imports. Unknown names and packs reject with
`RangeError`. Importing the catalog makes every pack available as a separate
chunk, so deployment size includes all of them. The gallery loads the families
needed for the current results page. Native ESM builds copy the referenced
families, or every family when using the catalog.

## Sources and updates

The build reads SVG trees from the pinned development dependency and checks
every name against its TypeScript declarations. Generated modules live in
`dist/icons/` and ship in the package. Run `pnpm build:lib` to regenerate,
`pnpm test` to exercise the catalog, and `pnpm pack:check` to test the archive.
A version update should include reviewing the pack list, credits, exported
names, paint corrections and catalog count.

The [upstream credits](https://github.com/react-icons/react-icons#icons)
list the icon families and their respective licenses. The package includes
`dist/icons/LICENSE.react-icons`, and the CLI copies this notice into builds
that use the icon packs. Each manifest record includes the project and license
links. Consult the relevant family for attribution and redistribution terms.

The generator restores missing paint on fully transparent source glyphs,
using SVG gradients where available and monochrome or contrasting fills
elsewhere. Colors can differ from the original brand artwork. The upstream
`VscBlank` placeholder intentionally renders an empty SVG.

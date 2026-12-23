import { For } from "vayu/dom";
import { computed, signal } from "vayu/reactive";
import { IconContext } from "vayu/icons";
import {
  FiActivity, FiArrowLeft, FiArrowRight, FiBell, FiCalendar, FiCamera, FiCheck, FiChevronDown,
  FiClock, FiCopy, FiDownload, FiEdit, FiEye, FiFilter, FiHeart, FiHelpCircle, FiHome, FiImage,
  FiLink, FiLock, FiMail, FiMapPin, FiMenu, FiMinus, FiPause, FiPlay, FiPlus, FiRefreshCw,
  FiSearch, FiSettings, FiShare, FiShoppingCart, FiStar, FiTrash, FiUpload, FiUser, FiX,
} from "vayu/icons/fi";
import { FaGithub } from "vayu/icons/fa6";
import { MdHome } from "vayu/icons/md";

const icons = [
  ["FiActivity", FiActivity], ["FiArrowLeft", FiArrowLeft], ["FiArrowRight", FiArrowRight],
  ["FiBell", FiBell], ["FiCalendar", FiCalendar], ["FiCamera", FiCamera], ["FiCheck", FiCheck],
  ["FiChevronDown", FiChevronDown], ["FiClock", FiClock], ["FiCopy", FiCopy], ["FiDownload", FiDownload],
  ["FiEdit", FiEdit], ["FiEye", FiEye], ["FiFilter", FiFilter], ["FiHeart", FiHeart],
  ["FiHelpCircle", FiHelpCircle], ["FiHome", FiHome], ["FiImage", FiImage], ["FiLink", FiLink],
  ["FiLock", FiLock], ["FiMail", FiMail], ["FiMapPin", FiMapPin], ["FiMenu", FiMenu],
  ["FiMinus", FiMinus], ["FiPause", FiPause], ["FiPlay", FiPlay], ["FiPlus", FiPlus],
  ["FiRefreshCw", FiRefreshCw], ["FiSearch", FiSearch], ["FiSettings", FiSettings],
  ["FiShare", FiShare], ["FiShoppingCart", FiShoppingCart], ["FiStar", FiStar],
  ["FiTrash", FiTrash], ["FiUpload", FiUpload], ["FiUser", FiUser], ["FiX", FiX],
] as const;

export default function IconsRoute() {
  const term = signal("");
  const size = signal(28);
  const color = signal("#2563eb");
  const selected = signal(icons.find(([name]) => name === "FiSearch")!);
  const message = signal("");
  const matches = computed(() => {
    const query = term().toLowerCase().replace(/[\s_-]+/g, "");
    return icons.filter(([name]) => name.toLowerCase().includes(query));
  });
  const snippet = computed(() => `import { ${selected()[0]} } from "vayu/icons/fi";\n\n<${selected()[0]} size={${size()}} color="${color()}" />`);
  async function copy() {
    try { await navigator.clipboard.writeText(snippet()); message.set("Copied"); }
    catch { message.set("Select the code to copy it manually."); }
  }
  const control = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
  return (
    <div class="space-y-5">
      <section class="space-y-3" aria-labelledby="icon-examples-title">
        <div>
          <h2 id="icon-examples-title" class="text-base font-semibold">Icon examples</h2>
          <p class="text-sm text-slate-500">Import icons by name. Bundlers remove unused exports.</p>
        </div>
        <div class="grid gap-3 md:grid-cols-3">
          <article class="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <h3 class="font-medium">Inline with text</h3>
            <p class="flex items-center gap-2 text-sm"><MdHome size={18} /> Home</p>
            <pre tabindex="0" class="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-blue-200"><code>{'import { MdHome } from "vayu/icons/md";\n\n<MdHome size={18} /> Home'}</code></pre>
          </article>
          <article class="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <h3 class="font-medium">Label icon-only controls</h3>
            <button type="button" aria-label="Open GitHub" class="rounded-lg border border-slate-300 p-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
              <FaGithub size={22} />
            </button>
            <pre tabindex="0" class="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-blue-200"><code>{'<button aria-label="Open GitHub">\n  <FaGithub size={22} />\n</button>'}</code></pre>
          </article>
          <article class="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <h3 class="font-medium">Share consistent defaults</h3>
            <IconContext.Provider value={{ size: 20, className: "text-blue-600" }}>
              <div class="flex items-center gap-4"><FiSearch title="Search" /><MdHome aria-label="Home" /></div>
            </IconContext.Provider>
            <pre tabindex="0" class="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-blue-200"><code>{'<IconContext.Provider value={{ size: 20 }}>\n  <FiSearch /> <MdHome />\n</IconContext.Provider>'}</code></pre>
          </article>
        </div>
      </section>
      <div class="flex flex-wrap items-center gap-3">
        <label class="flex flex-1 items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700">
          <FiSearch size={18} />
          <input type="search" aria-label="Search common icons" class="w-full bg-transparent text-sm" placeholder={`Search ${icons.length} common icons`}
            onInput={(e: any) => { term.set(e.target.value); }} />
        </label>
        <label class="flex items-center gap-2 text-sm">
          Size <input type="range" min="14" max="56" value={size} onInput={(e: any) => { size.set(+e.target.value); message.set(""); }} />
          <span class="font-mono">{size}px</span>
        </label>
        <input type="color" aria-label="Icon color" value={color} onInput={(e: any) => { color.set(e.target.value); message.set(""); }} />
      </div>
      <div class="rounded-xl bg-slate-900 p-4 text-sm text-white">
        <div class="flex items-center justify-between gap-3">
          <span>Feather · MIT</span>
          <button type="button" class="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-white hover:bg-blue-700" onClick={copy}>
            <FiCopy /> Copy code
          </button>
        </div>
        <pre class="mt-2 overflow-x-auto text-blue-200"><code>{snippet}</code></pre>
        <span role="status">{message}</span>
      </div>
      <div class="flex items-center justify-between gap-2 text-sm">
        <span aria-live="polite">{() => `${matches().length} results`}</span>
        <span class="text-slate-500">The package still includes all 50,939 icons across 31 families.</span>
      </div>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6" data-icon-grid>
        <For each={matches} key={(item: typeof icons[number]) => item[0]} fallback={<p>No matching icons.</p>}>
          {(item: typeof icons[number]) => {
            const [name, Component] = item;
            return <button type="button" title={name} aria-pressed={selected()[0] === name}
              class={`flex flex-col items-center justify-center gap-3 rounded-xl border px-2 py-4 hover:border-blue-500 ${selected()[0] === name ? "border-blue-500 bg-blue-50 dark:bg-slate-800" : "border-slate-200 dark:border-slate-700"}`}
              onClick={() => { selected.set(item); message.set(""); }}>
              <Component size={size} color={color} />
              <span class="w-full truncate font-mono text-xs">{name}</span>
            </button>;
          }}
        </For>
      </div>
    </div>
  );
}

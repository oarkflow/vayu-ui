import {
  useState, Dialog, AlertDialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription, DialogClose,
  Popover, PopoverTrigger, PopoverContent, PopoverClose, Tooltip, TooltipTrigger, TooltipContent,
  Menu, MenuTrigger, MenuContent, MenuItem, MenuCheckboxItem, MenuRadioGroup, MenuRadioItem, MenuLabel, MenuSeparator,
  Select, SelectTrigger, SelectValue, SelectContent, SelectOption, SelectGroup, SelectLabel,
  TextField, FieldLabel, FieldInput, Button as UIButton,
} from "vayu-ui";
import { Demo, row } from "./shared";
import { toaster } from "./theme";

const FRUITS = [
  { value: "apple", label: "Apple" }, { value: "banana", label: "Banana" }, { value: "cherry", label: "Cherry" },
  { value: "carrot", label: "Carrot" }, { value: "leek", label: "Leek" },
];

export function OverlaysDemo() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [showGrid, setShowGrid] = useState(true);
  const [sort, setSort] = useState("name");
  const [fruit, setFruit] = useState<string | undefined>("banana");
  const [last, setLast] = useState("—");

  return (
    <div class="grid gap-8 md:grid-cols-2">
      <Demo title="Dialog" note="Portalled, focus trapped + restored, Escape / overlay dismiss, scroll lock, background aria-hidden. Controlled here.">
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger class="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700">Invite teammate</DialogTrigger>
          <DialogContent>
            <DialogTitle>Invite teammate</DialogTitle>
            <DialogDescription>They will receive an email with a link to join.</DialogDescription>
            <div class="mt-4">
              <TextField value={email} onValueChange={setEmail}>
                <FieldLabel>Email</FieldLabel>
                <FieldInput type="email" placeholder="grace@example.com" />
              </TextField>
            </div>
            <div class="mt-6 flex justify-end gap-2">
              <DialogClose class="rounded-lg border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-600">Cancel</DialogClose>
              <UIButton onClick={() => { toaster.success(`Invited ${email() || "someone"}`); setEmail(""); setDialogOpen(false); }}>Send invite</UIButton>
            </div>
          </DialogContent>
        </Dialog>
      </Demo>

      <Demo title="AlertDialog" note="role=alertdialog; outside click does not dismiss. [data-autofocus] picks the initial focus.">
        <AlertDialog>
          <DialogTrigger class="rounded-lg bg-red-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-red-700">Delete project…</DialogTrigger>
          <DialogContent>
            <DialogTitle>Delete this project?</DialogTitle>
            <DialogDescription>This action cannot be undone.</DialogDescription>
            <div class="mt-6 flex justify-end gap-2">
              <DialogClose data-autofocus class="rounded-lg border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-600">Keep</DialogClose>
              <DialogClose class="rounded-lg bg-red-600 px-3.5 py-2 text-sm font-medium text-white" onClick={() => toaster.error("Project deleted")}>Delete</DialogClose>
            </div>
          </DialogContent>
        </AlertDialog>
      </Demo>

      <Demo title="Popover + Tooltip" note="Positioned with flip/shift and kept in view on scroll/resize. Tooltips open on hover (delayed) and instantly on keyboard focus.">
        <div class={row}>
          <Popover placement="bottom-start">
            <PopoverTrigger class="rounded-lg border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-600">Open popover</PopoverTrigger>
            <PopoverContent label="Quick settings">
              <p class="mb-3 text-sm font-medium">Quick settings</p>
              <p class="mb-3 text-xs text-slate-500">Click outside, press Escape, or use the button.</p>
              <PopoverClose class="rounded-md bg-slate-900 px-2.5 py-1 text-xs text-white dark:bg-white dark:text-slate-900">Done</PopoverClose>
            </PopoverContent>
          </Popover>
          <Tooltip openDelay={300}>
            <TooltipTrigger><button class="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600" aria-label="Help">?</button></TooltipTrigger>
            <TooltipContent>Hover or focus me</TooltipContent>
          </Tooltip>
        </div>
      </Demo>

      <Demo title="Menu" note="Arrow keys, Home/End, typeahead, Enter/Space. Checkbox/radio items keep it open; onSelect + preventDefault() too.">
        <div class={row}>
          <Menu>
            <MenuTrigger class="rounded-lg border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-600">View options ▾</MenuTrigger>
            <MenuContent label="View options">
              <MenuLabel>Layout</MenuLabel>
              <MenuCheckboxItem checked={showGrid} onCheckedChange={setShowGrid}>Show grid <span aria-hidden="true">{() => (showGrid() ? "✓" : "")}</span></MenuCheckboxItem>
              <MenuSeparator />
              <MenuLabel>Sort by</MenuLabel>
              <MenuRadioGroup value={sort} onValueChange={setSort}>
                <MenuRadioItem value="name">Name <span aria-hidden="true">{() => (sort() === "name" ? "●" : "")}</span></MenuRadioItem>
                <MenuRadioItem value="date">Date <span aria-hidden="true">{() => (sort() === "date" ? "●" : "")}</span></MenuRadioItem>
              </MenuRadioGroup>
              <MenuSeparator />
              <MenuItem onSelect={() => setLast("Export")}>Export…</MenuItem>
              <MenuItem disabled>Archive (disabled)</MenuItem>
            </MenuContent>
          </Menu>
          <span class="text-xs text-slate-500">grid: {() => String(showGrid())} · sort: {sort} · last action: {last}</span>
        </div>
      </Demo>

      <Demo title="Select" note="Listbox with typeahead (also while closed), groups, disabled options, hidden form input via name.">
        <div class="space-y-2">
          <Select value={fruit} onValueChange={setFruit} items={FRUITS} placeholder="Pick a food…" name="food">
            <SelectTrigger aria-label="Food"><SelectValue /><span aria-hidden="true">▾</span></SelectTrigger>
            <SelectContent label="Food">
              <SelectGroup>
                <SelectLabel>Fruit</SelectLabel>
                <SelectOption value="apple">Apple</SelectOption>
                <SelectOption value="banana">Banana</SelectOption>
                <SelectOption value="cherry">Cherry</SelectOption>
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>Vegetables</SelectLabel>
                <SelectOption value="carrot">Carrot</SelectOption>
                <SelectOption value="leek" disabled>Leek (out of stock)</SelectOption>
              </SelectGroup>
            </SelectContent>
          </Select>
          <p class="text-xs text-slate-500">value: {() => fruit() ?? "none"}</p>
        </div>
      </Demo>

      <Demo title="Toasts" note="createToaster(): polite/assertive live regions, pause on hover/focus, actions, promise helper, Escape dismisses.">
        <div class={row}>
          <UIButton size="sm" variant="outline" onClick={() => toaster.success("Saved", { description: "Your changes are live." })}>Success</UIButton>
          <UIButton size="sm" variant="outline" onClick={() => toaster.error("Upload failed")}>Error</UIButton>
          <UIButton size="sm" variant="outline" onClick={() => toaster.toast({ title: "Message archived", action: { label: "Undo", onClick: () => toaster.info("Restored") } })}>With action</UIButton>
          <UIButton size="sm" variant="outline" onClick={() => toaster.promise(new Promise((r) => setTimeout(r, 1500)), { loading: "Publishing…", success: "Published", error: "Failed" })}>Promise</UIButton>
        </div>
      </Demo>
    </div>
  );
}

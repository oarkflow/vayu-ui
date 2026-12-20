import {
  useState, Button, Dialog, AlertDialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription, DialogClose,
  Popover, PopoverTrigger, PopoverContent, PopoverClose, Tooltip, TooltipTrigger, TooltipContent,
  Menu, MenuTrigger, MenuContent, MenuItem, MenuCheckboxItem, MenuRadioGroup, MenuRadioItem, MenuLabel, MenuSeparator,
  Accordion, AccordionItem, AccordionTrigger, AccordionContent, Collapsible, CollapsibleTrigger, CollapsibleContent,
  Tabs, TabsList, Tab, TabsPanel, TextField, FieldLabel, FieldInput, createToaster, Toaster,
} from "vayu-ui";
import { Demo, row } from "../ui/shared";

export const toaster = createToaster({ duration: 4500, max: 4 });

export function OverlaysKit() {
  const [open, setOpen] = useState(false);
  const [grid, setGrid] = useState(true);
  const [sort, setSort] = useState("name");
  const [details, setDetails] = useState(false);
  const [name, setName] = useState("");
  return (
    <div class="grid gap-8 md:grid-cols-2">
      <Demo title="Dialog & AlertDialog" note="Focus trap + restore, Escape, scroll lock, aria-modal. AlertDialog ignores outside clicks.">
        <div class={row}>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger>Invite teammate</DialogTrigger>
            <DialogContent>
              <DialogTitle>Invite teammate</DialogTitle>
              <DialogDescription>They will get an email with a link to join your workspace.</DialogDescription>
              <div class="mt-4"><TextField value={name} onValueChange={setName}><FieldLabel>Name</FieldLabel><FieldInput placeholder="Grace Hopper" /></TextField></div>
              <div class="mt-6 flex justify-end gap-2">
                <DialogClose>Cancel</DialogClose>
                <Button onClick={() => { toaster.success(`Invited ${name() || "someone"}`); setName(""); setOpen(false); }}>Send invite</Button>
              </div>
            </DialogContent>
          </Dialog>
          <AlertDialog>
            <DialogTrigger>Delete project…</DialogTrigger>
            <DialogContent>
              <DialogTitle>Delete this project?</DialogTitle>
              <DialogDescription>This action cannot be undone.</DialogDescription>
              <div class="mt-6 flex justify-end gap-2">
                <DialogClose data-autofocus>Keep</DialogClose>
                <DialogClose onClick={() => toaster.error("Project deleted")}>Delete</DialogClose>
              </div>
            </DialogContent>
          </AlertDialog>
        </div>
      </Demo>

      <Demo title="Popover, tooltip, menu">
        <div class={row}>
          <Popover>
            <PopoverTrigger>Quick settings</PopoverTrigger>
            <PopoverContent label="Quick settings">
              <p class="mb-3 font-medium">Quick settings</p>
              <p class="mb-3 text-xs opacity-70">Click outside, press Escape, or use the button.</p>
              <PopoverClose>Done</PopoverClose>
            </PopoverContent>
          </Popover>
          <Tooltip openDelay={250}>
            <TooltipTrigger><Button variant="outline" aria-label="Help">?</Button></TooltipTrigger>
            <TooltipContent>Tooltips open on hover or focus</TooltipContent>
          </Tooltip>
          <Menu>
            <MenuTrigger>View ▾</MenuTrigger>
            <MenuContent label="View options">
              <MenuLabel>Layout</MenuLabel>
              <MenuCheckboxItem checked={grid} onCheckedChange={setGrid}>Show grid <span aria-hidden="true">{() => (grid() ? "✓" : "")}</span></MenuCheckboxItem>
              <MenuSeparator />
              <MenuLabel>Sort by</MenuLabel>
              <MenuRadioGroup value={sort} onValueChange={setSort}>
                <MenuRadioItem value="name">Name <span aria-hidden="true">{() => (sort() === "name" ? "●" : "")}</span></MenuRadioItem>
                <MenuRadioItem value="date">Date <span aria-hidden="true">{() => (sort() === "date" ? "●" : "")}</span></MenuRadioItem>
              </MenuRadioGroup>
              <MenuSeparator />
              <MenuItem onSelect={() => toaster.info("Exported")}>Export…</MenuItem>
              <MenuItem disabled>Archive</MenuItem>
            </MenuContent>
          </Menu>
        </div>
      </Demo>

      <Demo title="Accordion & collapsible">
        <div class="space-y-3">
          <Accordion type="single" collapsible defaultValue="a">
            <AccordionItem value="a"><AccordionTrigger>What is headless?</AccordionTrigger><AccordionContent>Behavior and accessibility without opinions about looks.</AccordionContent></AccordionItem>
            <AccordionItem value="b"><AccordionTrigger>Can I restyle the kit?</AccordionTrigger><AccordionContent>Yes: tokens, className, or skip the kit entirely.</AccordionContent></AccordionItem>
            <AccordionItem value="c" disabled><AccordionTrigger>Disabled</AccordionTrigger><AccordionContent>Hidden</AccordionContent></AccordionItem>
          </Accordion>
          <Collapsible open={details} onOpenChange={setDetails}>
            <CollapsibleTrigger>{() => (details() ? "Hide details" : "Show details")}</CollapsibleTrigger>
            <CollapsibleContent keepMounted={false}>Only mounted while open.</CollapsibleContent>
          </Collapsible>
        </div>
      </Demo>

      <Demo title="Tabs & toasts">
        <div class="space-y-4">
          <Tabs defaultValue="one">
            <TabsList aria-label="Example"><Tab value="one">Overview</Tab><Tab value="two">Activity</Tab><Tab value="three" disabled>Billing</Tab></TabsList>
            <TabsPanel value="one">Arrow keys move between tabs.</TabsPanel>
            <TabsPanel value="two">Recent activity.</TabsPanel>
          </Tabs>
          <Tabs defaultValue="one" variant="pills">
            <TabsList aria-label="Pills"><Tab value="one">Pills</Tab><Tab value="two">Variant</Tab></TabsList>
            <TabsPanel value="one">Set variant="pills".</TabsPanel>
            <TabsPanel value="two">Same behavior, different look.</TabsPanel>
          </Tabs>
          <div class={row}>
            <Button size="sm" variant="outline" onClick={() => toaster.success("Saved", { description: "Your changes are live." })}>Success</Button>
            <Button size="sm" variant="outline" onClick={() => toaster.error("Upload failed")}>Error</Button>
            <Button size="sm" variant="outline" onClick={() => toaster.warning("Almost full")}>Warning</Button>
            <Button size="sm" variant="outline" onClick={() => toaster.toast({ title: "Archived", action: { label: "Undo", onClick: () => toaster.info("Restored") } })}>Action</Button>
            <Button size="sm" variant="outline" onClick={() => toaster.promise(new Promise((r) => setTimeout(r, 1500)), { loading: "Publishing…", success: "Published", error: "Failed" })}>Promise</Button>
          </div>
        </div>
      </Demo>
      <Toaster toaster={toaster} />
    </div>
  );
}

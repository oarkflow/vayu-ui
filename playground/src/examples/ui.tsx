import { UIProvider, Tabs, TabsList, Tab, TabsPanel, Toaster } from "vayu-ui";
import { uiTheme, toaster } from "./ui/theme";
import { ButtonsDemo } from "./ui/buttons";
import { ControlsDemo } from "./ui/controls";
import { NavigationDemo } from "./ui/navigation";
import { OverlaysDemo } from "./ui/overlays";

/**
 * Headless component library showcase. Every component is unstyled; the whole
 * look comes from the theme in ./ui/theme.ts, applied through <UIProvider>.
 */
export function UIExample() {
  return (
    <UIProvider config={uiTheme}>
      <p class="mb-4 text-sm text-slate-600 dark:text-slate-300">
        Accessible, headless components with variants, per-component defaults and class slots. Try the keyboard: Tab, arrows, Home/End, typeahead, Escape.
      </p>
      <Tabs defaultValue="buttons" variant="pills" keepMounted={false}>
        <TabsList aria-label="Component groups">
          <Tab value="buttons">Variants &amp; config</Tab>
          <Tab value="controls">Form controls</Tab>
          <Tab value="navigation">Disclosure &amp; tabs</Tab>
          <Tab value="overlays">Overlays</Tab>
        </TabsList>
        <TabsPanel value="buttons"><ButtonsDemo /></TabsPanel>
        <TabsPanel value="controls"><ControlsDemo /></TabsPanel>
        <TabsPanel value="navigation"><NavigationDemo /></TabsPanel>
        <TabsPanel value="overlays"><OverlaysDemo /></TabsPanel>
      </Tabs>
      <Toaster toaster={toaster} />
    </UIProvider>
  );
}

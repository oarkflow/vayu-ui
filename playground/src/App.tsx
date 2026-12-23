import { useState, For, createRouter, Router, Link, lazy } from "vayu";
import { Button, Card, Theme } from "@/components";

const SECTIONS = [
  { path: "/", label: "Components & hooks", load: () => import("@/routes/home") },
  { path: "/router", label: "Router", load: () => import("@/routes/router") },
  { path: "/store", label: "Store + Todo", load: () => import("@/routes/store") },
  { path: "/data", label: "Data query", load: () => import("@/routes/data") },
  { path: "/forms", label: "Forms", load: () => import("@/routes/forms") },
  { path: "/css", label: "Utility CSS", load: () => import("@/routes/css") },
  { path: "/icons", label: "Icons", load: () => import("@/routes/icons") },
  { path: "/ui", label: "UI library", load: () => import("@/routes/ui") },
  { path: "/kit", label: "Styled kit", load: () => import("@/routes/kit") },
  { path: "/stress", label: "Nested + stress", load: () => import("@/routes/stress") },
];
const loading = () => <p class="animate-pulse text-sm text-slate-500">Loading section…</p>;
const ROUTES = SECTIONS.map((section) => {
  const Page = lazy(section.load, loading);
  return {
    path: section.path === "/router" ? "/router/*rest" : section.path,
    component: (props: any) => <Card title={section.label}><Page {...props} /></Card>,
  };
});

export default function App() {
  const [dark, setDark] = useState(false);
  const router = createRouter({
    mode: "history",
    routes: ROUTES,
  });
  return (
    <Theme.Provider value="light">
      <div class={() => (dark() ? "dark" : "")}>
        <div class="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
          <header class="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
            <div class="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
              <div>
                <h1 class="text-xl font-bold tracking-tight">Vayu UI Playground</h1>
                <p class="text-xs text-slate-500">TypeScript · composable components · utility CSS · zero dependencies</p>
              </div>
              <Button variant="ghost" onClick={() => setDark(!dark())}>{() => (dark() ? "☀ Light" : "☾ Dark")}</Button>
            </div>
            <nav class="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-3">
              <For each={SECTIONS} key="path">
                {(section: typeof SECTIONS[number]) => (
                  <Link
                    router={router}
                    to={section.path}
                    exact={section.path === "/"}
                    class="whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 dark:text-slate-300"
                    inactiveClass="hover:bg-slate-100 dark:hover:bg-slate-800"
                    activeClass="bg-blue-600 text-white dark:bg-blue-600 dark:text-white"
                  >{section.label}</Link>
                )}
              </For>
            </nav>
          </header>
          <main class="mx-auto max-w-5xl space-y-6 px-4 py-6">
            <Router
              router={router}
              fallback={<Card title="Not found"><p class="text-sm">No section at this URL.</p></Card>}
              errorFallback={(_error: unknown, retry: () => void) => (
                <Card title="Section unavailable">
                  <p role="alert" class="mb-3 text-sm">The section could not be loaded.</p>
                  <Button onClick={retry}>Try again</Button>
                </Card>
              )}
            />
            <footer class="pb-8 text-center text-xs text-slate-600 dark:text-slate-400">Edit playground/src/App.tsx and save — HMR swaps components in place and regenerates utility CSS.</footer>
          </main>
        </div>
      </div>
    </Theme.Provider>
  );
}

import { createRouter, Router, Link, useParams } from "vayu-ui";

function RouterHome() {
  return <p class="text-sm">Home route at /router. Pick a user — watch the URL change:</p>;
}
function RouterUser() {
  const params = useParams();
  return <p class="text-sm">User route, id = <span class="font-mono font-semibold">{() => params().id}</span></p>;
}
export function RouterExample() {
  const router = createRouter({
    mode: "history",
    base: "/router",
    routes: [
      { path: "/", component: RouterHome },
      { path: "/users/:id", component: RouterUser },
      { path: "*", component: () => <p class="text-sm text-red-600">404 — no route matched.</p> },
    ],
  });
  const linkClass = "rounded-md px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800";
  const activeClass = "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200";
  return (
    <div class="space-y-3">
      <nav class="flex gap-2 text-sm">
        <Link router={router} to="/" exact class={linkClass} activeClass={activeClass}>Home</Link>
        <Link router={router} to="/users/42" class={linkClass} activeClass={activeClass}>User 42</Link>
        <Link router={router} to="/nowhere" class={linkClass} activeClass={activeClass}>404</Link>
      </nav>
      <div class="rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
        <Router router={router} />
      </div>
    </div>
  );
}

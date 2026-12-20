import { h, mount, createRouter, Router, Link } from "../../../dist/index.js";

const Layout = (props) => h("div", null,
  h("nav", null,
    h(Link, { to: "/" }, "Home"), " ",
    h(Link, { to: "/users/42" }, "User 42"), " ",
    h(Link, { to: "/about" }, "About")),
  props.children);
const Home = () => h("h1", null, "Home");
const User = (props) => h("h1", null, "User ", () => props.params().id);
const About = () => h("h1", null, "About");

export const router = createRouter({
  mode: typeof window !== "undefined" && window.location?.protocol === "http:" ? "history" : "memory",
  routes: [{
    path: "/", layout: Layout,
    children: [
      { path: "", component: Home },
      { path: "users/:id", component: User },
      { path: "about", component: About },
    ],
  }],
});
mount(() => h(Router, { router, fallback: h("h1", null, "404") }), document.getElementById("app"));
router.start();

import { mount } from "svelte";
import App from "./svelte-app.svelte.js";
export function mountApp(container) { mount(App, { target: container }); }

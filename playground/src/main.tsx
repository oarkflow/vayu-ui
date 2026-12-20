import { createApp, installShims } from "vayu-ui";
import App from "~/App";

installShims();
createApp(App).mount(document.getElementById("app")!);

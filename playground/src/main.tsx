import { createApp, installShims } from "vayu";
import App from "~/App";

installShims();
createApp(App).mount(document.getElementById("app")!);

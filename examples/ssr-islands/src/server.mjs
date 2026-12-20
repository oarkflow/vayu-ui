import { h, renderToString, Island, action, createRequestHandler, createNodeHandler, defineServerFn } from "../../../dist/index.js";
import http from "node:http";

defineServerFn("add", async (a, b) => a + b);

function Page() {
  return h("html", null,
    h("body", null,
      h("h1", null, "SSR + islands"),
      h("p", null, "This paragraph is static HTML. Zero JavaScript."),
      h(Island, {
        name: "counter", strategy: "visible", props: { initial: 3 },
        component: (p) => h("button", null, "Count: ", p.initial),
      }),
      h("button", { onClick: action("inc", [1]) }, "Resumable +1")));
}

const handler = createRequestHandler({
  render: async () => "<!doctype html>" + await renderToString(Page),
  actions: { inc: "/chunks/counter.js#increment" },
});
const port = Number(process.env.PORT || 3210);
http.createServer(createNodeHandler(handler)).listen(port, () =>
  console.log(`ssr-islands on http://localhost:${port}/`));

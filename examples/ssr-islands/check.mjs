import { spawn } from "node:child_process";
console.assert = (c, m) => { if (!c) throw new Error(m || "assertion failed"); };
const port = 3219;
const proc = spawn("node", ["src/server.mjs"], { env: { ...process.env, PORT: String(port) }, stdio: "pipe" });
try {
  await new Promise((r) => setTimeout(r, 500));
  const html = await (await fetch(`http://localhost:${port}/`)).text();
  console.assert(html.includes("data-vayu-island=\"counter\""), html);
  console.assert(html.includes("data-vayu-onclick=\"inc\""), html);
  console.assert(html.includes("Count: 3"), html);
  const res = await fetch(`http://localhost:${port}/__vayu/fn/add`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ args: [2, 3] }),
  });
  const payload = await res.json();
  console.assert(payload.result === 5, JSON.stringify(payload));
  console.log("ssr-islands OK");
} finally { proc.kill(); }

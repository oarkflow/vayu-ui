import { buildAll } from "./build.mjs";
const sizes = await buildAll();
console.log("Bundle sizes (minified, production):");
for (const [name, s] of Object.entries(sizes)) {
  console.log(`${name.padEnd(16)} raw ${String(s.raw).padStart(7)} B  gzip ${String(s.gzip).padStart(7)} B  brotli ${String(s.brotli).padStart(7)} B`);
}

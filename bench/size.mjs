import { buildAll } from "./build.mjs";
const sizes = await buildAll();
console.log("Bundle sizes (minified, production):");
for (const [name, s] of Object.entries(sizes)) {
  console.log(`${name.padEnd(16)} raw ${String(s.raw).padStart(7)} B  gzip ${String(s.gzip).padStart(7)} B  brotli ${String(s.brotli).padStart(7)} B`);
}

// Guard the representative, tree-shaken framework examples. The generated
// icon catalog is not an entry here; a consumer importing one icon is measured
// by its resulting app bundle, not by the complete optional catalog on disk.
const budgets = [
  ["vayu", Number(process.env.VAYU_APP_BROTLI_BUDGET ?? 7500)],
  ["vayu-counter", Number(process.env.VAYU_COUNTER_BROTLI_BUDGET ?? 3800)],
];
let failed = false;
for (const [name, budget] of budgets) {
  if (!Number.isSafeInteger(budget) || budget < 0) throw new Error(`${name} Brotli budget must be a non-negative integer`);
  if (sizes[name].brotli > budget) {
    console.error(`BUDGET FAILED: ${name} is ${sizes[name].brotli} B Brotli; budget is ${budget} B`);
    failed = true;
  }
}
if (failed) process.exitCode = 1;

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version)) throw new Error(`Invalid package version: ${version}`);
fs.writeFileSync(path.join(root, "src/version.ts"), `// Generated from package.json by scripts/sync-version.mjs.\nexport const VERSION = ${JSON.stringify(version)};\n`);

import "./restore-rigs.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
const pattern = JSON.parse(readFileSync("engine/src/roles.json", "utf8"));
writeFileSync(
  "ui/desktop/roles.ts",
  "// Generated from engine/src/roles.json by scripts/build.mjs.\nexport const roles:Record<string,[string,string,string]>=" +
    JSON.stringify(pattern) +
    ";\n",
);
execFileSync(process.execPath, ["node_modules/typescript/bin/tsc"], {
  stdio: "inherit",
});
await import("./assets.mjs");

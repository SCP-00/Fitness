import { cpSync } from "node:fs";
cpSync("ui", "dist", { recursive: true, filter: (p) => !p.endsWith(".ts") });
cpSync("native/icons/mark.svg", "dist/mark.svg");

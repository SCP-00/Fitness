/**
 * R2 · UI2 evidence checker (Entrenar + ZEN).
 *
 * This round ran the interaction walkthrough with OpenCode's browser relay:
 * `playwright` is not installed in this worktree, so a local Playwright script
 * could not run. `qa/r2-preview.html` + `qa/r2-preview.mjs` are the owned QA
 * harness: they load zen.css and expose the `zen` route without touching
 * Sol's index.html or app.mjs. This script verifies the evidence left by that
 * walkthrough (16 PNGs + qa/r2-resultados.json) and fails on a missing or
 * empty artefact. Run with: node qa/r2-sesion.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const results = JSON.parse(await fs.readFile(path.join(here, "r2-resultados.json"), "utf8"));

assert.equal(results.viewports.length, 4, "faltan viewports");
for (const viewport of results.viewports) {
  assert.equal(viewport.captures.length, 4, `${viewport.viewport}: faltan capturas`);
  for (const capture of viewport.captures) {
    assert.match(path.basename(capture), /^r2-/, `prefijo r2- obligatorio: ${capture}`);
    const stat = await fs.stat(capture);
    assert.ok(stat.size > 20_000, `captura vacía: ${capture}`);
  }
  for (const [step, metrics] of Object.entries(viewport.metrics)) {
    assert.ok(
      metrics.scroll <= metrics.inner + 1,
      `${viewport.viewport}/${step}: desbordamiento ${metrics.scroll} > ${metrics.inner}`,
    );
    assert.ok(
      metrics.widest <= metrics.inner + 1,
      `${viewport.viewport}/${step}: un bloque rebasa el viewport`,
    );
  }
}

for (const check of results.checks) assert.ok(check.ok, check.label);
console.log(`R2 QA OK · ${results.checks.length} comprobaciones · 4 viewports · 16 capturas`);

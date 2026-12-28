// Ejecuta todas las pruebas disponibles con Node o Bun:
//   node scripts/test.mjs   |   bun scripts/test.mjs
// Las pruebas de navegador necesitan `dist/` (scripts/build.mjs), un navegador
// del sistema y el planificador Rust en `target/debug/planner`.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const bun = Boolean(process.versions.bun);
const results = [];

function run(name, args, cwd = process.cwd()) {
  const r = spawnSync(process.execPath, args, { cwd, stdio: "inherit" });
  results.push({ name, ok: r.status === 0, skipped: false });
  if (r.status !== 0) console.error(`FALLO ${name}`);
}

function skip(name, reason) {
  results.push({ name, ok: true, skipped: true });
  console.log(`OMITIDA ${name}: ${reason}`);
}

// 1) Pruebas unitarias del respaldo ZIP.
if (bun) run("backup-zip", ["test", "scripts/backup-zip.test.mjs"]);
else run("backup-zip", ["--experimental-strip-types", "--test", "scripts/backup-zip.test.mjs"]);

// 2) Motor Rust (si cargo está instalado).
const hasCargo = spawnSync("cargo", ["--version"], { stdio: "ignore" }).status === 0;
if (hasCargo) {
  const r = spawnSync("cargo", ["test", "--offline", "-p", "training-engine"], {
    cwd: "engine",
    stdio: "inherit",
  });
  results.push({ name: "engine (Rust)", ok: r.status === 0, skipped: false });
  if (r.status !== 0) console.error("FALLO engine (Rust)");
} else {
  skip("engine (Rust)", "cargo no está instalado");
}
if (hasCargo) {
  const r = spawnSync("cargo", ["test", "--offline", "-p", "optigain", "--lib"], {
    stdio: "inherit",
  });
  results.push({ name: "desktop reminders (Rust)", ok: r.status === 0, skipped: false });
  if (r.status !== 0) console.error("FALLO desktop reminders (Rust)");
} else {
  skip("desktop reminders (Rust)", "cargo no está instalado");
}

// 3) Empaquetado: archivos de dist sin recursos no aprobados ni datos privados.
if (existsSync("dist")) run("check-package", ["scripts/check-package.mjs"]);
else skip("check-package", "falta dist (ejecuta antes scripts/build.mjs)");

// 4) Pruebas de navegador contra la vista previa.
const hasPlanner =
  existsSync("target/debug/planner") || existsSync("target/debug/planner.exe");
for (const test of [
  "scripts/signals-test.mjs",
  "scripts/upgrade-test.mjs",
  "scripts/health-test.mjs",
  "scripts/reminder-test.mjs",
  "scripts/goals-test.mjs",
  "scripts/studio-test.mjs",
]) {
  if (!existsSync("dist")) skip(test, "falta dist");
  else if (!hasPlanner)
    skip(test, "falta el planificador Rust (cargo build -p training-engine --bin planner)");
  else run(test, [test]);
}

const failed = results.filter((r) => !r.ok);
const skipped = results.filter((r) => r.skipped);
console.log(
  `\nResumen: ${results.length - failed.length - skipped.length} correctas, ${failed.length} fallidas, ${skipped.length} omitidas.`,
);
process.exit(failed.length ? 1 : 0);

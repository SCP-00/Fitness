// Unilateral tracking QA. Owns port 5292 and writes only qa/u-* evidence.
// Run from Training 2.0: node qa/u-seguimiento.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, "..");
const baseUrl = "http://127.0.0.1:5292/";
const server = spawn("python", ["-m", "http.server", "5292", "--bind", "127.0.0.1"], {
  cwd: appRoot,
  stdio: "ignore",
});
const entry =
  "C:/Users/andyh/Documents/Projects/FreeBody/Old/fitness-ecosystem/node_modules/.pnpm/playwright-core@1.62.1/node_modules/playwright-core/index.mjs";
const browserPath = "C:/Users/andyh/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe";

const cases = [
  {
    id: "load",
    comparable: true,
    delta: "2 kg",
    historialText: ["12 kg", "8 repeticiones", "Cerca del fallo", "10 kg", "Sin registrar"],
    progresoText: ["12 kg · 8 rep", "10 kg · 8 rep", "Diferencia observada: 2 kg a 8 repeticiones"],
  },
  {
    id: "duration",
    comparable: true,
    delta: "10 s",
    historialText: ["35 s", "25 s", "Fácil", "Sin carga externa"],
    progresoText: ["35 s · resistencia", "25 s · resistencia", "Diferencia observada: 10 s bajo las mismas condiciones"],
  },
  {
    id: "missing",
    comparable: false,
    reason: "Lado derecho omitido",
    historialText: ["12 kg", "8 repeticiones", "Omitido", "Sin registro"],
    progresoText: ["Omitido · sin registro", "Motivo: Lado derecho omitido"],
  },
  {
    id: "context",
    comparable: false,
    reason: "Contexto no comparable",
    historialText: ["12 kg", "8 repeticiones", "Completado", "10 kg"],
    progresoText: ["12 kg · 8 rep", "10 kg · 8 rep", "Motivo: Contexto no comparable"],
  },
];
const viewports = [
  { width: 390, height: 844, tag: "390x844" },
  { width: 1280, height: 720, tag: "1280x720" },
];
const zeroReading = /\b0\s*(kg|s|rep|repeticiones)\b/i;

const results = {
  baseUrl,
  server: "python -m http.server 5292 --bind 127.0.0.1",
  browser: browserPath,
  round: 2,
  viewports: [],
  consoleErrors: [],
};

let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      ready = (await fetch(baseUrl)).ok;
      if (ready) break;
    } catch {
      /* server still starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  if (!ready) throw new Error("El servidor 5292 no respondió");

  const { chromium } = await import(pathToFileURL(entry).href);
  browser = await chromium.launch({ executablePath: browserPath, headless: true });

  for (const vp of viewports) {
    const record = { viewport: vp.tag, checks: [], failures: [], cases: [], screenshots: [] };
    results.viewports.push(record);
    const check = (name, ok, detail) => {
      record.checks.push({ name, ok: Boolean(ok), detail });
      if (!ok) record.failures.push(`${name}: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
    };

    for (const testCase of cases) {
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      page.on("pageerror", (error) => results.consoleErrors.push(String(error)));
      page.on("console", (message) => {
        const location = message.location()?.url ?? "";
        if (
          message.type() === "error" &&
          !message.text().includes("favicon.ico") &&
          !location.includes("favicon.ico")
        ) {
          results.consoleErrors.push(message.text());
        }
      });
      const caseRecord = { case: testCase.id, historial: null, progreso: null, screenshots: [] };
      record.cases.push(caseRecord);

      const waitHeading = (heading) =>
        page.waitForFunction(
          (expected) => document.querySelector("h1")?.textContent === expected,
          heading,
          { timeout: 10000 },
        );
      const geometry = () =>
        page.evaluate(() => {
          const root = document.documentElement;
          const box = (selector) => {
            const node = document.querySelector(selector);
            if (!node) return null;
            const rect = node.getBoundingClientRect();
            return {
              w: Math.round(rect.width), h: Math.round(rect.height),
              top: Math.round(rect.top), left: Math.round(rect.left),
            };
          };
          return {
            scrollWidth: root.scrollWidth,
            clientWidth: root.clientWidth,
            overflow: root.scrollWidth - root.clientWidth,
            scrollHeight: root.scrollHeight,
            innerHeight: window.innerHeight,
            pair: box(".u-pair-card"),
            comparison: box(".u-compare-card"),
            radar: box(".st-radar"),
          };
        });
      const shot = async (name) => {
        await page.evaluate(() => window.scrollTo(0, 0));
        const target = path.join(here, `u-${name}-${vp.tag}.png`);
        await page.screenshot({ path: target });
        caseRecord.screenshots.push(target);
        record.screenshots.push(target);
        return target;
      };

      await page.goto(`${baseUrl}#historial`, { waitUntil: "networkidle" });
      await waitHeading("Historial");
      await page.locator("[data-unilateral-case]").selectOption(testCase.id);
      await page.waitForFunction(
        (id) => document.querySelector("[data-unilateral-case]")?.value === id,
        testCase.id,
      );
      const dayCards = await page.evaluate(() => {
        const cards = [...document.querySelectorAll(".st-session-card")];
        return { cards: cards.length, days: cards.map((node) => node.getAttribute("data-session-day")) };
      });
      await page.locator('[data-session-day="2026-11-16"] [data-session-open]').click();
      await page.waitForSelector("[data-unilateral-pair]");

      const historial = await page.evaluate(() => {
        const pair = document.querySelector("[data-unilateral-pair]");
        return {
          round: pair?.getAttribute("data-unilateral-pair") ?? "",
          sides: [...document.querySelectorAll("[data-unilateral-side]")].map((node) => ({
            side: node.getAttribute("data-unilateral-side"),
            source: node.getAttribute("data-unilateral-source"),
            status: node.querySelector("[data-unilateral-status]")?.textContent ?? "",
            text: node.innerText,
          })),
          sourceButtons: document.querySelectorAll("[data-unilateral-source-button]").length,
          text: document.body.innerText,
        };
      });
      Object.assign(historial, dayCards);
      caseRecord.historial = { ...historial, geometry: await geometry() };
      check(
        `${testCase.id} historial mantiene una tarjeta por día`,
        historial.cards === 2 && new Set(historial.days).size === 2,
        { cards: historial.cards, days: historial.days },
      );
      check(`${testCase.id} par de la misma ronda`, historial.round === "2", historial.round);
      check(
        `${testCase.id} dos filas ordenadas izquierdo/derecho`,
        historial.sides.map((row) => row.side).join(",") === "left,right",
        historial.sides.map((row) => row.side),
      );
      check(
        `${testCase.id} carga, cantidad, esfuerzo y estado en Historial`,
        testCase.historialText.every((needle) => historial.text.includes(needle)),
        testCase.historialText.filter((needle) => !historial.text.includes(needle)),
      );
      check(
        `${testCase.id} acceso a cada serie de origen`,
        historial.sourceButtons === 2 &&
          historial.sides.every((row) => Boolean(row.source)),
        { buttons: historial.sourceButtons, sides: historial.sides.map((row) => row.source) },
      );
      check(
        `${testCase.id} sin valores NaN en Historial`,
        !historial.text.includes("NaN"),
        historial.text.match(/NaN/g) ?? [],
      );
      if (testCase.id === "missing") {
        const right = historial.sides.find((row) => row.side === "right");
        check(
          "missing lado omitido sin cero",
          Boolean(right?.status.includes("Omitido")) && !zeroReading.test(right?.text ?? ""),
          right,
        );
      }
      check(
        `${testCase.id} historial sin desborde horizontal`,
        caseRecord.historial.geometry.overflow <= 0,
        caseRecord.historial.geometry,
      );
      await shot(`historial-${testCase.id}`);

      await page.evaluate(() => {
        location.hash = "#progreso";
        window.scrollTo(0, 0);
      });
      await waitHeading("Progreso");
      await page.locator("[data-unilateral-case]").selectOption(testCase.id);
      await page.waitForFunction(
        (id) =>
          document.querySelector("[data-unilateral-comparison]")?.getAttribute("data-unilateral-comparison") === id,
        testCase.id,
      );

      const progreso = await page.evaluate(() => {
        const card = document.querySelector("[data-unilateral-comparison]");
        const radar = document.querySelector(".st-radar");
        return {
          caseId: card?.getAttribute("data-unilateral-comparison") ?? "",
          result: document.querySelector("[data-unilateral-result]")?.getAttribute("data-unilateral-result") ?? "",
          resultText: document.querySelector("[data-unilateral-result]")?.textContent ?? "",
          delta: document.querySelector("[data-unilateral-delta]")?.getAttribute("data-unilateral-delta") ?? "",
          reason: document.querySelector("[data-unilateral-reason]")?.getAttribute("data-unilateral-reason") ?? "",
          readings: [...document.querySelectorAll("[data-unilateral-reading]")].map((node) => ({
            side: node.getAttribute("data-unilateral-reading"),
            value: node.querySelector(".u-reading-value")?.textContent ?? "",
            text: node.innerText,
          })),
          sourceLinks: document.querySelectorAll("[data-unilateral-source-link]").length,
          radarAxes: radar?.querySelectorAll("[data-radar-axis]").length ?? 0,
          radarText: radar?.innerText ?? "",
          text: document.body.innerText,
        };
      });
      caseRecord.progreso = { ...progreso, geometry: await geometry() };
      check(`${testCase.id} caso activo en Progreso`, progreso.caseId === testCase.id, progreso.caseId);
      check(
        `${testCase.id} dos lecturas ordenadas`,
        progreso.readings.map((row) => row.side).join(",") === "left,right",
        progreso.readings.map((row) => row.side),
      );
      check(
        `${testCase.id} unidades, criterio, fecha y origen en las lecturas`,
        progreso.readings.every(
          (row) =>
            row.text.includes("criterio:") &&
            row.text.includes("fecha:") &&
            row.text.includes("origen u-") &&
            row.text.includes("técnica:"),
        ),
        progreso.readings.map((row) => row.text.slice(0, 180)),
      );
      check(
        `${testCase.id} enlace a cada registro de origen`,
        progreso.sourceLinks === 2,
        progreso.sourceLinks,
      );
      check(
        `${testCase.id} sin valores NaN en Progreso`,
        !progreso.text.includes("NaN"),
        progreso.text.match(/NaN/g) ?? [],
      );
      check(
        `${testCase.id} texto esperado en Progreso`,
        testCase.progresoText.every((needle) => progreso.text.includes(needle)),
        testCase.progresoText.filter((needle) => !progreso.text.includes(needle)),
      );
      if (testCase.comparable) {
        check(
          `${testCase.id} diferencia observada con magnitud`,
          progreso.result === "observed" &&
            progreso.resultText.includes("Diferencia observada") &&
            progreso.delta === testCase.delta,
          { result: progreso.result, delta: progreso.delta, text: progreso.resultText },
        );
        check(`${testCase.id} sin motivo de no comparación`, progreso.reason === "", progreso.reason);
      } else {
        check(
          `${testCase.id} no comparable con motivo explícito`,
          progreso.result === "blocked" &&
            progreso.reason.includes(testCase.reason) &&
            progreso.text.includes("Motivo:"),
          { result: progreso.result, reason: progreso.reason },
        );
        check(`${testCase.id} sin magnitud de diferencia`, progreso.delta === "", progreso.delta);
        check(
          `${testCase.id} lectura ausente nunca es cero`,
          !zeroReading.test(progreso.readings.map((row) => row.text).join(" ")),
          progreso.readings.map((row) => row.value),
        );
      }
      check(
        `${testCase.id} radar y global index intactos`,
        progreso.radarAxes === 3 &&
          !/Izquierdo|Derecho|diferencia observada/i.test(progreso.radarText) &&
          !progreso.text.includes("Índice global"),
        { axes: progreso.radarAxes, radarText: progreso.radarText.slice(0, 220) },
      );
      check(
        `${testCase.id} progreso sin desborde horizontal`,
        caseRecord.progreso.geometry.overflow <= 0,
        caseRecord.progreso.geometry,
      );
      await shot(`progreso-${testCase.id}`);

      if (testCase.id === "load") {
        await page.locator('[data-unilateral-source-link="left"]').click();
        await waitHeading("Historial");
        await page.waitForFunction(
          () => document.activeElement?.getAttribute("data-unilateral-source") === "u-load-left",
          null,
          { timeout: 10000 },
        );
        const focused = await page.evaluate(() => ({
          active: document.activeElement?.getAttribute("data-unilateral-source") ?? "",
          detail: document.querySelector(".st-detail-date")?.textContent ?? "",
          sides: [...document.querySelectorAll("[data-unilateral-side]")].map((node) =>
            node.getAttribute("data-unilateral-side"),
          ),
        }));
        check(
          `${testCase.id} enlace de origen abre y enfoca la fila`,
          focused.active === "u-load-left" &&
            focused.detail.includes("2026-11-16") &&
            focused.sides.join(",") === "left,right",
          focused,
        );
        await shot(`origen-${testCase.id}`);
      }

      await page.close();
    }
  }

  results.consoleErrorsOk = results.consoleErrors.length === 0;
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}

const out = path.join(here, "u-resultados.json");
fs.writeFileSync(out, JSON.stringify(results, null, 2));
for (const vp of results.viewports) {
  const passed = vp.checks.filter((item) => item.ok).length;
  console.log(`${vp.viewport}: ${passed}/${vp.checks.length} comprobaciones OK`);
  for (const failure of vp.failures) console.log(`  FALLO ${failure}`);
  for (const image of vp.screenshots) console.log(`  PNG ${image}`);
}
console.log(`Consola sin errores: ${results.consoleErrorsOk}`);
if (!results.consoleErrorsOk) console.log(results.consoleErrors.join("\n"));
console.log(`Resultados: ${out}`);
if (results.viewports.some((vp) => vp.failures.length) || !results.consoleErrorsOk) {
  process.exitCode = 1;
}

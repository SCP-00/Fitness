import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const phase = process.argv[2] === "antes" ? "antes" : "despues";
const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, "..");
const evidenceDir = process.env.O3_EVIDENCE_DIR ? path.resolve(process.env.O3_EVIDENCE_DIR) : here;
fs.mkdirSync(evidenceDir, { recursive: true });
const baseUrl = process.env.O3_URL ?? "http://127.0.0.1:5303/";
const entry =
  "C:/Users/andyh/Documents/Projects/FreeBody/Old/fitness-ecosystem/node_modules/.pnpm/playwright-core@1.62.1/node_modules/playwright-core/index.mjs";
const browserPath = "C:/Users/andyh/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe";
const viewports = [
  { width: 1440, height: 900, tag: "1440x900" },
  { width: 390, height: 844, tag: "390x844" },
  { width: 320, height: 844, tag: "320x844" },
];
const headings = { historial: "Historial", progreso: "Progreso", medidas: "Antropometría" };
const results = {
  phase,
  baseUrl,
  browser: browserPath,
  command: `node qa/acabado-seguimiento.mjs ${phase}`,
  viewports: [],
  consoleErrors: [],
  visualReview: "pendiente: el modelo no puede leer imágenes; se entregan rutas de captura",
};

const server = process.env.O3_URL
  ? null
  : spawn(process.execPath, ["preview.mjs", "5303"], { cwd: appRoot, stdio: "ignore" });
let browser;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      if ((await fetch(baseUrl)).ok) return;
    } catch {
      await sleep(150);
    }
  }
  throw new Error(`El servidor no respondió en ${baseUrl}`);
}

async function waitHeading(page, heading) {
  await page.waitForFunction(
    (expected) => document.querySelector("h1")?.textContent === expected,
    heading,
    { timeout: 10000 },
  );
}

async function goto(page, hash, heading) {
  await page.evaluate((next) => {
    location.hash = `#${next}`;
    window.scrollTo(0, 0);
  }, hash);
  if (heading) await waitHeading(page, heading);
  await sleep(120);
}

async function metrics(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    return {
      h1: document.querySelector("h1")?.textContent ?? "",
      hash: location.hash,
      overflow: root.scrollWidth - root.clientWidth,
      scrollWidth: root.scrollWidth,
      clientWidth: root.clientWidth,
      text: document.body.innerText,
    };
  });
}

async function setSelect(page, key, fallbackIndex, value) {
  const ok = await page.evaluate(
    ({ key, fallbackIndex, value }) => {
      const node =
        document.querySelector(`[data-${key}]`) ??
        document.querySelectorAll("#screen select")[fallbackIndex];
      if (!node || node.tagName !== "SELECT") return false;
      node.value = value;
      node.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    },
    { key, fallbackIndex, value },
  );
  if (!ok) throw new Error(`No se pudo seleccionar ${key}=${value}`);
  await sleep(120);
}

async function clickText(page, needle) {
  return page.evaluate((text) => {
    const node = [...document.querySelectorAll("button, summary")].find((item) =>
      item.textContent.includes(text),
    );
    if (!node) return false;
    node.click();
    return true;
  }, needle);
}

async function shot(page, name) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(80);
  const target = path.join(evidenceDir, `acabado-${phase}-${name}.png`);
  await page.screenshot({ path: target });
  return target;
}

async function box(page, selector) {
  return page.evaluate((css) => {
    const node = document.querySelector(css);
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return {
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      display: getComputedStyle(node).display,
    };
  }, selector);
}

async function runChecks(page, record, vp) {
  const check = (name, ok, detail) => {
    record.checks.push({ name, ok: Boolean(ok), detail });
    if (!ok) record.failures.push(`${name}: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
  };

  await goto(page, "historial", "Historial");
  await setSelect(page, "history-exercise", 0, "all");
  await setSelect(page, "history-period", 1, "all");
  let m = await metrics(page);
  check(`${vp.tag} historial sin desborde`, m.overflow <= 0, m.overflow);
  check(`${vp.tag} tarjetas por día`, (await page.locator(".st-session-card").count()) === 2, await page.locator(".st-session-card").count());

  const layout = await page.evaluate(() => {
    const node = document.querySelector(".st-historial-layout");
    if (!node) return null;
    const columns = getComputedStyle(node).gridTemplateColumns;
    return { columns, detailOpen: node.getAttribute("data-detail-open") };
  });
  if (vp.width >= 1024) {
    const list = await box(page, ".st-historial-list");
    const detail = await box(page, ".st-historial-detail");
    check(`${vp.tag} historial resumen y detalle en dos columnas`, Boolean(layout) && list && detail && detail.left >= list.right - 2, { layout, list, detail });
  }

  await page.locator('[data-session-day="2026-11-16"] [data-session-open]').click();
  await waitHeading(page, "Historial");
  await page.waitForSelector("[data-session-detail]");
  m = await metrics(page);
  check(`${vp.tag} detalle conserva filtros`, m.text.includes("Todos los ejercicios") && m.text.includes("Todo el periodo"), m.text.slice(0, 260));
  check(`${vp.tag} detalle sin desborde`, m.overflow <= 0, m.overflow);
  if (vp.width <= 900) {
    const list = await box(page, ".st-historial-list");
    const detail = await box(page, ".st-historial-detail");
    check(`${vp.tag} detalle en una pantalla`, list?.display === "none" && detail && detail.width >= vp.width - 40, { list, detail });
  }
  record.screenshots.push(await shot(page, `historial-detalle-${vp.tag}`));
  await clickText(page, "Volver al historial");
  await sleep(120);
  check(`${vp.tag} retorno con foco`, await page.evaluate(() => document.activeElement?.getAttribute("data-session-open") === "2026-11-16"), "foco perdido");

  await goto(page, "progreso", "Progreso");
  await setSelect(page, "progress-exercise", 0, "all");
  await setSelect(page, "progress-period", 1, "all");
  await setSelect(page, "progress-metric", 2, "both");
  m = await metrics(page);
  const plot = await page.evaluate(() => {
    const node = document.querySelector(".st-plot");
    const range = document.querySelector("[data-range-summary]");
    if (!node) return null;
    return {
      markers: node.querySelectorAll("[data-point-index]").length,
      axisLoad: node.querySelector("[data-axis-load]")?.textContent ?? "",
      axisReps: node.querySelector("[data-axis-reps]")?.textContent ?? "",
      xLabels: [...node.querySelectorAll("[data-x-label]")].map((item) => item.textContent).join("|"),
      rows: node.querySelectorAll(".st-chart-table tbody tr").length,
      range: range?.textContent ?? "",
    };
  });
  check(`${vp.tag} rango visible`, Boolean(plot?.range) && plot.range.includes("09 nov") && plot.range.includes("16 nov"), plot?.range ?? "");
  check(`${vp.tag} ejes y fechas`, Boolean(plot) && plot.markers >= 2 && plot.axisLoad.includes("kg") && plot.axisReps.includes("rep") && plot.xLabels.includes("09 nov"), plot);
  check(`${vp.tag} tabla equivalente`, Boolean(plot) && plot.rows >= 2, plot?.rows ?? 0);
  check(`${vp.tag} progreso sin desborde`, m.overflow <= 0, m.overflow);
  record.screenshots.push(await shot(page, `progreso-${vp.tag}`));

  const radar = await page.evaluate(() => {
    const node = document.querySelector(".st-radar");
    if (!node) return null;
    return { text: node.innerText, axes: node.querySelectorAll("[data-radar-axis]").length, rings: node.querySelectorAll("[data-radar-ring]").length, missing: node.querySelectorAll("[data-radar-missing]").length };
  });
  check(`${vp.tag} radar con escala y procedencia por eje`, Boolean(radar) && radar.axes === 3 && radar.rings >= 4 && radar.text.includes("Escala 0–100 %") && radar.text.includes("Procedencia"), radar);
  check(`${vp.tag} dato ausente explicado`, Boolean(radar) && radar.text.includes("Sin dato: no se dibuja un cero"), radar?.text ?? "");

  await page.locator('[data-point-row="0"]').click();
  await waitHeading(page, "Historial");
  const backLabel = await page.locator("[data-back-history]").textContent();
  check(`${vp.tag} origen abre historial`, Boolean(backLabel?.includes("Volver a Progreso")), backLabel ?? "");
  await page.locator("[data-back-history]").click();
  await waitHeading(page, "Progreso");
  const restored = await page.evaluate(() => ({
    exercise: document.querySelector("[data-progress-exercise]")?.value ?? "",
    period: document.querySelector("[data-progress-period]")?.value ?? "",
    metric: document.querySelector("[data-progress-metric]")?.value ?? "",
  }));
  check(`${vp.tag} retorno al origen sin perder contexto`, restored.exercise === "all" && restored.period === "all" && restored.metric === "both", restored);

  await goto(page, "medidas", "Antropometría");
  const tabs = await page.evaluate(() => [...document.querySelectorAll('[role="tab"]')].map((node) => node.textContent));
  check(`${vp.tag} cuatro familias y composición`, tabs.join("|") === "Perímetros|Pliegues|Anchuras|Longitudes y básicas|Composición", tabs.join("|"));
  const quick = await page.evaluate(() => [...document.querySelectorAll("[data-quick-measure]")].map((node) => node.getAttribute("data-quick-measure")));
  check(`${vp.tag} cuatro medidas prioritarias`, quick.join("|") === "weight|waist|hips|arm", quick.join("|"));

  const search = page.locator('[data-measure-search]');
  if (await search.count()) {
    await search.fill("cintura");
    await sleep(80);
    const visible = await page.locator('[data-zone-measure="waist"]').isVisible();
    check(`${vp.tag} buscador filtra zonas`, visible, "Cintura no visible tras buscar");
    await search.fill("");
  }

  await page.locator('[data-quick-measure="waist"]').click();
  await page.waitForSelector("[data-measure-open='waist']");
  m = await metrics(page);
  check(`${vp.tag} antropometría sin desborde`, m.overflow <= 0, m.overflow);
  const guideAssets = await page.evaluate(() => {
    const img = document.querySelector(".r2-guide-image");
    const overlay = document.querySelector(".r2-guide-overlay");
    if (!img) return null;
    return {
      src: img.getAttribute("src") ?? "",
      overlay: overlay?.getAttribute("src") ?? "",
      complete: img.complete,
      width: img.naturalWidth,
      overlayComplete: overlay?.complete ?? false,
      overlayWidth: overlay?.naturalWidth ?? 0,
    };
  });
  check(`${vp.tag} guía desde assets/measurements`, Boolean(guideAssets) && guideAssets.src.includes("/assets/measurements/") && guideAssets.complete && guideAssets.width > 0, guideAssets);
  check(`${vp.tag} marcas de cintura cargadas`, Boolean(guideAssets) && guideAssets.overlay.includes("/assets/measurements/") && guideAssets.overlayComplete && guideAssets.overlayWidth > 0, guideAssets);
  check(`${vp.tag} fecha base y unidad visibles`, m.text.includes("Fecha base") && m.text.includes("Unidad elegida"), m.text.slice(0, 320));
  record.screenshots.push(await shot(page, `medidas-cintura-${vp.tag}`));

  if (vp.width <= 900) {
    const toggle = page.locator("[data-guide-toggle]");
    check(`${vp.tag} guía desplegable junto al campo`, (await toggle.count()) === 1, await toggle.count());
    await toggle.click();
    await sleep(200);
    const guideOpen = await page.evaluate(() => document.querySelector("[data-guide-slot]")?.getAttribute("data-guide-open") ?? "sin-slot");
    check(`${vp.tag} guía se puede ocultar`, guideOpen === "false", guideOpen);
    await toggle.click();
  }

  const rowsBefore = await page.locator("[data-measure-id]").count();
  await page.locator('input[name="value"]').fill("83,8");
  await page.locator('input[name="day"]').fill("2026-11-20");
  await page.locator('.st-measure-form button[type="submit"]').click();
  await page.waitForFunction(() => document.body.innerText.includes("Guardado:"));
  const rowsAfter = await page.locator("[data-measure-id]").count();
  m = await metrics(page);
  check(`${vp.tag} coma decimal corrige sin duplicar`, rowsAfter === rowsBefore && m.text.includes("83,8") && m.text.includes("20 nov"), { rowsBefore, rowsAfter, text: m.text.slice(0, 320) });

  await clickText(page, "Añadir nueva lectura");
  await sleep(100);
  await page.locator('input[name="value"]').fill("84,2");
  await page.locator('input[name="day"]').fill("2026-11-21");
  await page.locator('.st-measure-form button[type="submit"]').click();
  await page.waitForFunction((expected) => document.querySelectorAll("[data-measure-id]").length === expected, rowsAfter + 1);
  check(`${vp.tag} segunda medida respaldada`, (await page.locator("[data-measure-id]").count()) === rowsAfter + 1 && (await page.locator(".st-measure-form .st-highlight").textContent()).includes("Segunda lectura respaldada"));
  record.screenshots.push(await shot(page, `medidas-tendencia-${vp.tag}`));

  await page.locator('[data-quick-measure="hips"]').click();
  await sleep(100);
  m = await metrics(page);
  check(`${vp.tag} cadera queda pendiente`, m.text.includes("Guía pendiente") && (await page.locator(".r2-guide-image").count()) === 0, m.text.slice(0, 320));

  await page.locator('[data-zone-measure="shoulders"]').click();
  await sleep(100);
  m = await metrics(page);
  check(`${vp.tag} hombro perímetro separado de biacromial`, m.text.includes("Perímetro de hombros") && m.text.includes("anchura biacromial"), m.text.slice(0, 360));

  await page.locator('[data-tab="breadths"]').click();
  await page.locator('[data-zone-measure="biacromial"]').click();
  await sleep(100);
  m = await metrics(page);
  check(`${vp.tag} biacromial declarada como anchura`, m.text.includes("Anchura biacromial"), m.text.slice(0, 240));

  const targets = await page.evaluate(() => {
    if (window.innerWidth > 900) return [];
    return [...document.querySelectorAll(".st-historial-layout .st-btn, .st-historial-layout select, .r2-measure-open .st-btn, .r2-measure-open select, .r2-measure-open input")]
      .map((node) => Math.round(node.getBoundingClientRect().height))
      .filter((height) => height > 0);
  });
  check(`${vp.tag} controles táctiles >=44 px`, targets.every((height) => height >= 44), targets.filter((height) => height < 44));

  const fonts = await page.evaluate(() => ({
    note: parseFloat(getComputedStyle(document.querySelector(".st-note") ?? document.body).fontSize),
    primary: parseFloat(getComputedStyle(document.querySelector(".st-btn-primary") ?? document.body).fontSize),
  }));
  check(`${vp.tag} escala 16/14 px`, fonts.note >= 14 && fonts.primary >= 16, fonts);
}

try {
  await waitForServer();
  const { chromium } = await import(pathToFileURL(entry).href);
  browser = await chromium.launch({ executablePath: browserPath, headless: true });

  for (const vp of viewports) {
    const record = { viewport: vp.tag, checks: [], failures: [], screenshots: [] };
    results.viewports.push(record);
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    page.on("pageerror", (error) => results.consoleErrors.push(String(error)));
    page.on("console", (message) => {
      const location = message.location()?.url ?? "";
      if (message.type() === "error" && !message.text().includes("favicon.ico") && !location.includes("favicon.ico")) {
        results.consoleErrors.push(message.text());
      }
    });

    await page.goto(`${baseUrl}?o3=${phase}#historial`, { waitUntil: "load" });
    await waitHeading(page, "Historial");
    for (const [hash, heading] of Object.entries(headings)) {
      await goto(page, hash, heading);
      const m = await metrics(page);
      record.checks.push({ name: `${phase} ${vp.tag} ${hash} carga`, ok: m.h1 === heading, detail: m.h1 });
      record.checks.push({ name: `${phase} ${vp.tag} ${hash} sin desborde`, ok: m.overflow <= 0, detail: m.overflow });
      if (m.overflow > 0) record.failures.push(`${phase} ${vp.tag} ${hash} overflow=${m.overflow}`);
      record.screenshots.push(await shot(page, `${hash}-${vp.tag}`));
    }

    if (phase === "despues") await runChecks(page, record, vp);
    await page.close();
  }

  results.consoleErrorsOk = results.consoleErrors.length === 0;
} finally {
  if (browser) await browser.close();
  server?.kill("SIGTERM");
}

const out = path.join(evidenceDir, `acabado-seguimiento-${phase}.json`);
fs.writeFileSync(out, JSON.stringify(results, null, 2));
for (const vp of results.viewports) {
  const passed = vp.checks.filter((item) => item.ok).length;
  console.log(`${phase} ${vp.viewport}: ${passed}/${vp.checks.length} comprobaciones OK`);
  for (const failure of vp.failures) console.log(`  FALLO ${failure}`);
  for (const image of vp.screenshots) console.log(`  PNG ${image}`);
}
console.log(`Consola sin errores: ${results.consoleErrorsOk}`);
console.log(`Revisión visual: ${results.visualReview}`);
console.log(`Resultados: ${out}`);
if (results.viewports.some((vp) => vp.failures.length) || !results.consoleErrorsOk) process.exitCode = 1;

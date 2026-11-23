import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, "..");
const evidenceDir = path.join(here, "acabado-organizacion");
const mode = process.argv.includes("--before") ? "before" : "after";
const base = "http://127.0.0.1:5301/";
const playwrightEntry =
  process.env.PLAYWRIGHT_CORE_ENTRY ??
  "C:/Users/andyh/Documents/Projects/FreeBody/Old/fitness-ecosystem/node_modules/.pnpm/playwright-core@1.62.1/node_modules/playwright-core/index.mjs";
const chromiumExe =
  process.env.CHROMIUM_PATH ??
  "C:/Users/andyh/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe";
const routes = [
  { hash: "inicio", selector: ".org-home" },
  { hash: "rutinas", selector: ".org-rutinas" },
  { hash: "equipo", selector: ".org-equipo" },
  { hash: "ajustes", selector: ".aj-view" },
];
const viewports = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 320, height: 844 },
];
const results = {
  mode,
  base,
  generatedAt: new Date().toISOString(),
  viewports: {},
  checks: [],
  errors: [],
  screenshots: [],
};
const server = spawn(process.execPath, ["preview.mjs", "5301"], {
  cwd: appRoot,
  stdio: "ignore",
});
let browser;

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(base);
      if (response.ok) return;
    } catch {
      await Promise.resolve();
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  throw new Error("preview.mjs 5301 no respondió");
}

async function open(viewport, hash, selector) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__gearEvents = [];
    window.addEventListener("training2:equipmentchange", (event) => {
      window.__gearEvents.push(event.detail);
    });
  });
  page.on("console", (message) => {
    if (message.type() === "error") results.errors.push(`${hash}: ${message.text()}`);
  });
  page.on("pageerror", (error) => results.errors.push(`${hash}: ${error.message}`));
  await page.goto(`${base}#${hash}`, { waitUntil: "networkidle" });
  await page.waitForFunction((expected) => Boolean(document.querySelector(expected)), selector);
  return { context, page };
}

async function goto(page, hash, selector) {
  await page.evaluate((next) => {
    location.hash = next;
  }, hash);
  await page.waitForFunction((expected) => Boolean(document.querySelector(expected)), selector);
}

async function shot(page, name) {
  const target = path.join(evidenceDir, `${mode}-${name}.png`);
  await page.screenshot({ path: target });
  results.screenshots.push(path.relative(appRoot, target).replaceAll("\\", "/"));
}

async function measure(page) {
  return page.evaluate(() => {
    const nodes = [...document.querySelectorAll("#screen *")].filter(
      (node) => node.textContent?.trim() && getComputedStyle(node).display !== "none",
    );
    const cta = document.querySelector('[data-testid="cta-inicio"]')?.getBoundingClientRect();
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      blocks: document.querySelectorAll(".org-hero, .org-minis > .org-mini").length,
      ctaBottom: cta ? Math.round(cta.bottom) : null,
      gearImages: document.querySelectorAll('[data-action="toggle-gear"] img').length,
      catalogImages: document.querySelectorAll(".org-gym-catalog img").length,
      metric: document.querySelector('[data-role="evo-body"]')?.dataset.metric ?? null,
      sectionHeights: [...document.querySelectorAll(".org-home > *, .org-home__grid > *, .org-minis > *, .org-gear--chip")].map((node) => ({
        cls: node.className,
        height: Math.round(node.getBoundingClientRect().height),
      })),
      smallestFont: Math.min(
        ...nodes.map((node) => Number.parseFloat(getComputedStyle(node).fontSize)),
      ),
    };
  });
}

function check(label, condition, detail) {
  results.checks.push({ label, ok: Boolean(condition), detail });
  assert.ok(condition, `${label}: ${JSON.stringify(detail)}`);
}

async function historyText(page) {
  await goto(page, "historial", "#screen h1");
  await page.waitForFunction(
    () => document.querySelector("#screen h1")?.textContent?.trim() === "Historial",
  );
  return page.locator("#screen").innerText();
}

async function fridayText(page) {
  return page
    .locator('.org-routine--effective[data-day="2026-11-27"]')
    .innerText();
}

try {
  await mkdir(evidenceDir, { recursive: true });
  await waitForServer();
  const { chromium } = await import(pathToFileURL(playwrightEntry).href);
  browser = await chromium.launch({ executablePath: chromiumExe, headless: true });

  for (const viewport of viewports) {
    const size = `${viewport.width}x${viewport.height}`;
    results.viewports[size] = {};
    for (const route of routes) {
      const { context, page } = await open(viewport, route.hash, route.selector);
      const metrics = await measure(page);
      metrics.noHorizontalOverflow = metrics.scrollWidth <= metrics.innerWidth + 1;
      results.viewports[size][route.hash] = metrics;
      await shot(page, `${route.hash}-${size}`);
      check(
        `sin desborde horizontal · ${route.hash} · ${size}`,
        metrics.noHorizontalOverflow,
        metrics,
      );
      if (mode === "after") {
        check(
          `texto mínimo 14 px · ${route.hash} · ${size}`,
          metrics.smallestFont >= 14,
          metrics,
        );
        if (route.hash === "inicio") {
          check(`cinco bloques · ${size}`, metrics.blocks === 5, metrics);
          check(`CTA dentro de la pantalla · ${size}`, metrics.ctaBottom <= viewport.height, metrics);
          if (size === "390x844") {
            check("Inicio sin scroll · 390x844", metrics.scrollHeight <= viewport.height, metrics);
          }
        }
      }
      await context.close();
    }
  }

  if (mode === "after") {
    const size = "1280x720";
    const viewport = { width: 1280, height: 720 };
    results.viewports[size] = {};
    const { context, page } = await open(viewport, "inicio", ".org-home");
    const metrics = await measure(page);
    metrics.noHorizontalOverflow = metrics.scrollWidth <= metrics.innerWidth + 1;
    results.viewports[size].inicio = metrics;
    await shot(page, "inicio-1280x720");
    check("sin desborde horizontal · inicio · 1280x720", metrics.noHorizontalOverflow, metrics);
    check("Inicio sin scroll · 1280x720", metrics.scrollHeight <= viewport.height, metrics);
    check("CTA principal dentro de la primera pantalla", metrics.ctaBottom <= viewport.height, metrics);
    await context.close();

    const session = await open({ width: 1440, height: 900 }, "ajustes", ".aj-view");
    const active = session.page;

    await active.locator("#aj-name").fill("Ana");
    const focusKept = await active.evaluate(() => document.activeElement?.id ?? null);
    check("foco conservado al editar el nombre", focusKept === "aj-name", focusKept);
    const groups = await active.evaluate(() => ({
      profile: Boolean(document.querySelector('[data-testid="ajustes-perfil"]')),
      preferences: Boolean(document.querySelector('[data-testid="ajustes-preferencias"]')),
      coach: Boolean(document.querySelector('[data-testid="ajustes-coach"]')),
      units: Boolean(document.querySelector("#aj-units-metric")),
    }));
    check("Ajustes agrupa Perfil, Preferencias y Coach", groups.profile && groups.preferences && groups.coach, groups);
    check("Ajustes mantiene el control de unidades", groups.units, groups);

    await goto(active, "inicio", ".org-home");
    const greeting = await active.locator('[data-role="greeting"]').innerText();
    check("el nombre editado llega al saludo", /Ana/.test(greeting), greeting);

    const gear = active.locator('[data-action="toggle-gear"][data-gear="pull-up-bar"]');
    const gearImage = await gear.locator("img").getAttribute("src");
    const imageStatus = await gear.locator("img").evaluate((node) => ({
      complete: node.complete,
      width: node.naturalWidth,
    }));
    check("Inicio muestra imagen por pieza", Boolean(gearImage) && imageStatus.width > 0, {
      gearImage,
      imageStatus,
    });
    await gear.click();
    const gearOff = await active.evaluate(() => ({
      pressed: document.querySelector('[data-gear="pull-up-bar"]')?.getAttribute("aria-pressed"),
      event: window.__gearEvents.at(-1),
    }));
    check(
      "desmarcar equipo en Inicio aplica solo al día",
      gearOff.pressed === "false" &&
        gearOff.event?.scope === "today" &&
        gearOff.event?.source === "inicio" &&
        gearOff.event?.baseGear?.includes("pull-up-bar"),
      gearOff,
    );
    await goto(active, "rutinas", ".org-rutinas");
    const todayAfterToggle = await active
      .locator('.org-routine--effective[data-day="2026-11-23"]')
      .innerText();
    check("el cambio de hoy se refleja en Rutinas", /Sin sustituto/.test(todayAfterToggle), todayAfterToggle);

    await goto(active, "inicio", ".org-home");
    const heightBeforeEvo = await active.evaluate(() => document.documentElement.scrollHeight);
    const metricBefore = await active.locator('[data-role="evo-body"]').getAttribute("data-metric");
    await active.locator('[data-action="evo-next"]').click();
    const heightAfterEvo = await active.evaluate(() => document.documentElement.scrollHeight);
    const metricAfter = await active.locator('[data-role="evo-body"]').getAttribute("data-metric");
    check(
      "la evolución cambia sin aumentar la altura",
      metricBefore !== metricAfter && heightAfterEvo === heightBeforeEvo,
      { metricBefore, metricAfter, heightBeforeEvo, heightAfterEvo },
    );

    await goto(active, "rutinas", ".org-rutinas");
    await active.locator('[data-action="apply-program"][data-program="bodyweight"]').click();
    const activeActions = await active.evaluate(() => ({
      cards: document.querySelectorAll(".org-routine--effective").length,
      applyButtons: document.querySelectorAll('[data-action="apply-program"]').length,
      equipmentLink: Boolean(document.querySelector('[data-action="equipment"]')),
      chip: document.querySelector('[data-role="origin-chip"]')?.textContent ?? "",
    }));
    check(
      "la rutina activa conserva sus acciones",
      activeActions.cards === 3 && activeActions.applyButtons === 3 && activeActions.equipmentLink,
      activeActions,
    );
    await goto(active, "inicio", ".org-home");
    const heroAfterRoutine = await active.locator('[data-role="hero-list"]').innerText();
    check(
      "aplicar Peso corporal cambia Inicio",
      /Flexiones/.test(heroAfterRoutine) && !/Press de suelo/.test(heroAfterRoutine),
      heroAfterRoutine,
    );
    await active.context().close();

    const catalog = await open({ width: 1440, height: 900 }, "equipo", ".org-equipo");
    const catalogPage = catalog.page;
    const catalogState = { categories: {}, images: [] };
    for (const category of ["pesas", "maquinas", "accesorios"]) {
      await catalogPage.locator(`[data-action="gear-category"][data-category="${category}"]`).click();
      await catalogPage.waitForFunction(
        (value) =>
          document
            .querySelector(`[data-action="gear-category"][data-category="${value}"]`)
            ?.getAttribute("aria-pressed") === "true",
        category,
      );
      await catalogPage.waitForFunction(() =>
        [...document.querySelectorAll(".org-gym-catalog img")].every(
          (node) => node.complete && node.naturalWidth > 0,
        ),
      );
      catalogState.categories[category] = await catalogPage.evaluate(() => ({
        items: document.querySelectorAll(".org-gym-catalog [data-action='edit-gear'][data-gym='true']").length,
        images: [...document.querySelectorAll(".org-gym-catalog img")].map((node) => ({
          src: node.getAttribute("src"),
          complete: node.complete,
          width: node.naturalWidth,
          alt: node.getAttribute("alt"),
        })),
      }));
      for (const image of catalogState.categories[category].images) {
        check(
          `imagen local cargada · ${category} · ${image.src}`,
          image.complete && image.width > 0 && Boolean(image.alt) && image.src?.startsWith("./assets/equipment/"),
          image,
        );
      }
    }
    check(
      "catálogo por categorías con ocho entradas de gimnasio",
      catalogState.categories.pesas.items + catalogState.categories.maquinas.items + catalogState.categories.accesorios.items === 8,
      catalogState.categories,
    );
    results.catalog = catalogState;

    await catalogPage.locator('[data-action="gear-category"][data-category="maquinas"]').click();
    const initialHistory = await historyText(catalogPage);
    await goto(catalogPage, "equipo", ".org-equipo");
    await catalogPage.locator('[data-action="gear-category"][data-category="maquinas"]').click();
    await catalogPage.locator('[data-action="edit-gear"][data-gear="cables"]').click();
    await catalogPage.locator('[data-action="scope-today"]').click();
    const soloHoyEvent = await catalogPage.evaluate(() => window.__gearEvents?.at(-1) ?? null);
    await goto(catalogPage, "rutinas", ".org-rutinas");
    const fridaySoloHoy = await fridayText(catalogPage);
    check("Solo hoy no cambia el viernes", !/Polea/.test(fridaySoloHoy), fridaySoloHoy);
    check("Solo hoy no toca la base", soloHoyEvent?.scope === "today" && soloHoyEvent?.baseGear?.includes("dumbbells"), soloHoyEvent);
    check("Solo hoy no cambia el historial", (await historyText(catalogPage)) === initialHistory, "historial tras Solo hoy");

    await goto(catalogPage, "equipo", ".org-equipo");
    await catalogPage.locator('[data-action="gear-category"][data-category="maquinas"]').click();
    await catalogPage.locator('[data-action="edit-gear"][data-gear="lat-pulldown"]').click();
    await catalogPage.locator('[data-action="scope-from"]').click();
    const desdeHoyEvent = await catalogPage.evaluate(() => window.__gearEvents?.at(-1) ?? null);
    await goto(catalogPage, "rutinas", ".org-rutinas");
    const fridayDesdeHoy = await fridayText(catalogPage);
    check("Desde hoy cambia el viernes", /Jalón al pecho/.test(fridayDesdeHoy), fridayDesdeHoy);
    check("Desde hoy actualiza la base", desdeHoyEvent?.scope === "from-today" && desdeHoyEvent?.baseGear?.includes("lat-pulldown"), desdeHoyEvent);
    check("Desde hoy no cambia el historial", (await historyText(catalogPage)) === initialHistory, "historial tras Desde hoy");

    await goto(catalogPage, "equipo", ".org-equipo");
    await catalogPage.locator('[data-action="gear-category"][data-category="maquinas"]').click();
    const baseBeforeCancel = await catalogPage.evaluate(
      () => document.querySelector('[data-role="scope-status"]')?.textContent ?? "",
    );
    await catalogPage.locator('[data-action="edit-gear"][data-gear="leg-extension"]').click();
    await catalogPage.locator('[data-action="cancel"]').click();
    const cancelState = await catalogPage.evaluate(() => ({
      status: document.querySelector('[data-role="scope-status"]')?.textContent ?? "",
      event: window.__gearEvents?.at(-1) ?? null,
      draftHidden: document.querySelector('[data-role="scope-bar"]')?.hidden,
    }));
    check(
      "Cancelar restaura el inventario previo",
      cancelState.status === baseBeforeCancel && cancelState.event?.scope === "cancel" && cancelState.draftHidden,
      { baseBeforeCancel, ...cancelState },
    );
    await catalogPage.context().close();
  }
} catch (error) {
  results.errors.push(`FAIL: ${error.stack ?? error.message}`);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  const resultPath = path.join(here, `acabado-organizacion-${mode}.json`);
  await writeFile(resultPath, `${JSON.stringify(results, null, 2)}\n`);
  console.log(JSON.stringify(results, null, 2));
}

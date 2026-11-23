import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, "..");
const qaDir = here;
const base = "http://127.0.0.1:5281/";
const cssPath = path.join(appRoot, "src", "views", "ajustes.css");
const playwrightEntry =
  process.env.PLAYWRIGHT_CORE_ENTRY ??
  "C:/Users/andyh/Documents/Projects/FreeBody/Old/fitness-ecosystem/node_modules/.pnpm/playwright-core@1.62.1/node_modules/playwright-core/index.mjs";
const chromiumExe =
  process.env.CHROMIUM_PATH ??
  "C:/Users/andyh/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe";
const viewports = [
  { width: 1868, height: 939 },
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
  { width: 320, height: 844 },
];
const routes = [
  { hash: "inicio", selector: ".org-home" },
  { hash: "rutinas", selector: ".org-rutinas" },
  { hash: "equipo", selector: ".org-equipo" },
  { hash: "ajustes", selector: ".aj-view" },
];

const results = { base, viewports: {}, functional: {}, errors: [], screenshots: [] };
const server = spawn("python", ["-m", "http.server", "5281", "--bind", "127.0.0.1"], {
  cwd: appRoot,
  stdio: "ignore",
});
let browser;

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(base);
      if (response.ok) return;
    } catch {
      /* server is still starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error("servidor 5281 no respondió");
}

async function open(viewport, hash) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__permissionCalls = 0;
    if (typeof Notification !== "undefined" && Notification.requestPermission) {
      try {
        const original = Notification.requestPermission.bind(Notification);
        Notification.requestPermission = (...args) => {
          window.__permissionCalls += 1;
          return original(...args);
        };
      } catch {
        /* some engines expose a read-only method; the counter stays at zero */
      }
    }
  });
  page.on("console", (msg) => {
    if (msg.type() === "error" && !msg.text().includes("404 (File not found)")) {
      results.errors.push(`${hash}: ${msg.text()}`);
    }
  });
  page.on("pageerror", (error) => results.errors.push(`${hash}: ${error.message}`));
  await page.goto(`${base}#${hash}`, { waitUntil: "networkidle" });
  // index.html belongs to Sol: the new stylesheet is injected only for local QA.
  await page.addStyleTag({ path: cssPath });
  await page.waitForFunction(() => Boolean(document.querySelector("#screen .org-view, #screen .aj-view")));
  return { context, page };
}

async function shot(page, name) {
  const target = path.join(qaDir, name);
  await page.screenshot({ path: target });
  results.screenshots.push(path.resolve(target));
}

async function goto(page, hash, selector) {
  await page.evaluate((next) => {
    location.hash = next;
  }, hash);
  await page.waitForFunction((expected) => Boolean(document.querySelector(expected)), selector);
}

function measure() {
  const nodes = [...document.querySelectorAll("#screen *")].filter(
    (node) => node.textContent?.trim() && getComputedStyle(node).display !== "none",
  );
  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    scrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
    homeBlocks: document.querySelectorAll(".org-hero, .org-minis > .org-mini").length,
    minis: document.querySelectorAll(".org-minis > .org-mini").length,
    gearButtons: document.querySelectorAll('[data-action="toggle-gear"]').length,
    recordLinks: document.querySelectorAll('[data-action="record-session"]').length,
    evoMetric: document.querySelector('[data-role="evo-body"]')?.dataset.metric ?? null,
    routineCards: document.querySelectorAll(".org-routine").length,
    sessionCards: document.querySelectorAll("[data-role='session-card']").length,
    smallestFontPx: Math.min(...nodes.map((node) => Number.parseFloat(getComputedStyle(node).fontSize))),
    permissionCalls: window.__permissionCalls ?? 0,
  };
}

try {
  await mkdir(qaDir, { recursive: true });
  await waitForServer();
  const { chromium } = await import(pathToFileURL(playwrightEntry).href);
  browser = await chromium.launch({ executablePath: chromiumExe, headless: true });

  for (const viewport of viewports) {
    const size = `${viewport.width}x${viewport.height}`;
    results.viewports[size] = {};
    for (const route of routes) {
      const { context, page } = await open(viewport, route.hash);
      const metrics = await page.evaluate(measure);
      metrics.noHorizontalOverflow = metrics.scrollWidth <= metrics.innerWidth + 1;
      metrics.noVerticalScroll = metrics.scrollHeight <= metrics.innerHeight + 1;
      results.viewports[size][route.hash] = metrics;
      await shot(page, `r2-${route.hash}-${size}.png`);
      assert.ok(metrics.noHorizontalOverflow, `desborde horizontal en ${route.hash} a ${size}`);
      assert.ok(metrics.smallestFontPx >= 11, `texto por debajo de 11 px en ${route.hash} a ${size}`);
      if (route.hash === "inicio") {
        assert.equal(metrics.homeBlocks, 5, `cinco bloques de Inicio a ${size}`);
        assert.equal(metrics.minis, 4, `cuatro minis a ${size}`);
        assert.equal(metrics.gearButtons, 3, `equipos declarados a ${size}`);
        assert.equal(metrics.recordLinks, 1, `enlace a sesión a ${size}`);
        if (size === "1280x720" || size === "390x844") {
          assert.ok(metrics.noVerticalScroll, `Inicio con scroll a ${size}`);
        }
      }
      if (route.hash === "ajustes") {
        assert.equal(metrics.permissionCalls, 0, `Ajustes pidió permiso al abrirse a ${size}`);
      }
      await context.close();
    }
  }

  const { context, page } = await open({ width: 1280, height: 720 }, "inicio");
  await page.evaluate(() => {
    window.__gearEvents = [];
    window.addEventListener("training2:equipmentchange", (event) => window.__gearEvents.push(event.detail));
  });

  await page.locator('[data-action="toggle-gear"][data-gear="pull-up-bar"]').click();
  results.functional.barOff = await page.evaluate(() => ({
    pressed: document.querySelector('[data-gear="pull-up-bar"]')?.getAttribute("aria-pressed"),
    hero: document.querySelector('[data-role="hero-list"]')?.textContent ?? "",
    count: document.querySelector('[data-role="gear-count"]')?.textContent ?? "",
    event: window.__gearEvents.at(-1),
  }));
  assert.equal(results.functional.barOff.pressed, "false");
  assert.match(results.functional.barOff.hero, /Sin sustituto/);
  assert.deepEqual(results.functional.barOff.event.baseGear, ["dumbbells", "dip-bars", "pull-up-bar"]);
  assert.equal(results.functional.barOff.event.scope, "today");
  assert.equal(results.functional.barOff.event.source, "inicio");
  await shot(page, "r2-inicio-barra-hoy-1280x720.png");

  await goto(page, "rutinas", ".org-rutinas");
  results.functional.weekAfterToday = await page.evaluate(() => ({
    today: document.querySelector('.org-routine--effective[data-day="2026-11-23"]')?.textContent ?? "",
    friday: document.querySelector('.org-routine--effective[data-day="2026-11-27"]')?.textContent ?? "",
    template: document.querySelector(".org-routine--template")?.textContent ?? "",
  }));
  assert.match(results.functional.weekAfterToday.today, /Sin sustituto/);
  assert.doesNotMatch(results.functional.weekAfterToday.friday, /Sin sustituto/);
  assert.doesNotMatch(results.functional.weekAfterToday.template, /Alternativa|Sin sustituto/);

  await goto(page, "inicio", ".org-home");
  await page.locator('[data-action="toggle-gear"][data-gear="pull-up-bar"]').click();
  results.functional.barRestored = await page.evaluate(
    () => document.querySelector('[data-gear="pull-up-bar"]')?.getAttribute("aria-pressed"),
  );
  assert.equal(results.functional.barRestored, "true");

  const evoBefore = await page.locator('[data-role="evo-body"]').getAttribute("data-metric");
  await page.locator('[data-action="evo-next"]').click();
  const evoAfter = await page.locator('[data-role="evo-body"]').getAttribute("data-metric");
  await page.locator('[data-action="evo-select"]').selectOption("2");
  const evoSelected = await page.locator('[data-role="evo-body"]').getAttribute("data-metric");
  results.functional.evolution = { before: evoBefore, after: evoAfter, selected: evoSelected };
  assert.notEqual(evoBefore, evoAfter);
  assert.equal(evoSelected, "measure");

  await goto(page, "ajustes", ".aj-view");
  results.functional.ajustesInitial = await page.evaluate(() => ({
    email: document.querySelector("#aj-email")?.value,
    notifications: document.querySelector("#aj-notifications")?.checked,
    coachOpen: document.querySelector(".aj-coach")?.open,
    permissionCalls: window.__permissionCalls ?? 0,
  }));
  assert.equal(results.functional.ajustesInitial.email, "");
  assert.equal(results.functional.ajustesInitial.notifications, false);
  assert.equal(results.functional.ajustesInitial.coachOpen, false);
  assert.equal(results.functional.ajustesInitial.permissionCalls, 0);

  await page.locator("#aj-name").fill("Ana");
  results.functional.nameFocusKept = await page.evaluate(() => document.activeElement?.id ?? null);
  assert.equal(results.functional.nameFocusKept, "aj-name");
  await page.locator("#aj-weight").fill("70,5");
  await page.locator("#aj-weight").dispatchEvent("change");
  results.functional.weightMessage = await page.locator(".aj-message").textContent();
  assert.match(results.functional.weightMessage ?? "", /70,5 kg/);

  await goto(page, "inicio", ".org-home");
  results.functional.greeting = await page.locator('[data-role="greeting"]').textContent();
  assert.match(results.functional.greeting ?? "", /Ana/);
  await page.locator('[data-action="evo-select"]').selectOption("1");
  results.functional.weightInEvolution = await page.evaluate(() => ({
    metric: document.querySelector('[data-role="evo-body"]')?.dataset.metric,
    value: document.querySelector(".org-evo__value")?.textContent ?? "",
  }));
  assert.equal(results.functional.weightInEvolution.metric, "weight");
  assert.match(results.functional.weightInEvolution.value ?? "", /70,5/);

  await goto(page, "equipo", ".org-equipo");
  results.functional.equipoLayout = await page.evaluate(measure);
  assert.equal(results.functional.equipoLayout.routineCards, 0);
  assert.equal(results.functional.equipoLayout.sessionCards, 0);
  results.functional.scopeInitiallyHidden = await page
    .locator('[data-role="scope-bar"]')
    .evaluate((node) => node.hidden);
  assert.equal(results.functional.scopeInitiallyHidden, true);

  await page.locator('[data-action="edit-gear"][data-gear="jump-rope"]').click();
  results.functional.scopeAfterEdit = await page
    .locator('[data-role="scope-bar"]')
    .evaluate((node) => node.hidden);
  assert.equal(results.functional.scopeAfterEdit, false);
  results.functional.gearTip = await page.locator('[data-role="gear-tip"]').textContent();
  assert.match(results.functional.gearTip ?? "", /^Material de hoy:/);
  assert.ok((results.functional.gearTip ?? "").length < 240);
  if (/sin sustituto/.test(results.functional.gearTip ?? "")) {
    assert.match(results.functional.gearTip ?? "", /detalle en Entrenar/);
  }
  await shot(page, "r2-equipo-draft-1280x720.png");

  await page.locator('[data-action="scope-today"]').click();
  results.functional.soloHoy = await page.evaluate(() => window.__gearEvents.at(-1));
  assert.deepEqual(results.functional.soloHoy.baseGear, ["dumbbells", "dip-bars", "pull-up-bar"]);
  assert.ok(results.functional.soloHoy.gear.includes("jump-rope"));

  await page.locator('[data-action="edit-gear"][data-gear="dumbbells"]').click();
  await page.locator('[data-action="scope-from"]').click();
  results.functional.desdeHoy = await page.evaluate(() => window.__gearEvents.at(-1));
  assert.ok(!results.functional.desdeHoy.baseGear.includes("dumbbells"));

  await page.locator('[data-action="edit-gear"][data-gear="dumbbells"]').click();
  await page.locator('[data-action="cancel"]').click();
  results.functional.cancelar = await page.evaluate(() => window.__gearEvents.at(-1));
  assert.deepEqual(results.functional.cancelar.baseGear, results.functional.desdeHoy.baseGear);
  assert.deepEqual(results.functional.cancelar.gear, results.functional.desdeHoy.gear);
  assert.equal(results.functional.cancelar.scope, "cancel");

  await goto(page, "rutinas", ".org-rutinas");
  await page.locator("#org-origin-select").selectOption("Propia");
  results.functional.origin = await page.locator('[data-role="origin-chip"]').textContent();
  assert.equal(results.functional.origin, "Propia");

  results.functional.events = await page.evaluate(() => window.__gearEvents.map((event) => ({
    revision: event.revision,
    scope: event.scope,
    source: event.source,
  })));
  assert.ok(results.functional.events.length >= 3);
  await context.close();
} catch (error) {
  results.errors.push(`FAIL: ${error.stack ?? error.message}`);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  await writeFile(path.join(qaDir, "r2-ui1-resultados.json"), `${JSON.stringify(results, null, 2)}\n`);
  console.log(JSON.stringify(results, null, 2));
}

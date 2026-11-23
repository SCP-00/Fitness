import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const here = path.dirname(fileURLToPath(import.meta.url));
const base = process.env.QA_BASE_URL ?? "http://127.0.0.1:5272/#entrenar";
const results = [];

function pass(label) {
  results.push({ label, ok: true });
  console.log(`PASS ${label}`);
}

async function waitForText(page, selector, text) {
  await page.waitForFunction(
    ({ selector, text }) => {
      const node = document.querySelector(selector);
      return Boolean(node && node.textContent.includes(text));
    },
    { selector, text },
  );
}

async function setInput(page, selector, value, touch) {
  const input = page.locator(selector);
  if (touch) await input.tap();
  else await input.click();
  await page.keyboard.press("Control+A");
  if (value === "") await page.keyboard.press("Backspace");
  else await page.keyboard.type(String(value));
}

async function activate(page, locator, touch) {
  if (touch) await locator.tap();
  else {
    await locator.focus();
    await page.keyboard.press("Enter");
  }
}

async function checkFocusVisible(page, expectedFocus) {
  const focus = await page.evaluate(() => {
    const node = document.activeElement;
    return {
      key: node?.dataset?.focus ?? null,
      hasClass: node?.classList.contains("focus-target") ?? false,
      outline: node ? getComputedStyle(node).outlineStyle : "none",
      width: node ? getComputedStyle(node).outlineWidth : "0px",
    };
  });
  assert.equal(focus.key, expectedFocus, `foco esperado en ${expectedFocus}`);
  assert.equal(focus.hasClass, true, "el foco debe llevar la clase visible");
  assert.notEqual(focus.outline, "none", "el foco debe tener contorno visible");
  assert.notEqual(focus.width, "0px", "el contorno debe tener grosor");
}

async function runViewport(browser, config) {
  const { name, width, height, touch } = config;
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(base);
  await page.locator('[data-testid="training-shell"]').waitFor();

  // 1. Estructura de la tabla y orden móvil.
  assert.equal(await page.locator('[data-testid^="set-row-"]').count(), 3);
  assert.match(await page.locator(".sets-table caption").innerText(), /Anterior · Carga · Reps · ✓/i);
  for (const header of ["#", "Anterior", "Carga", "Reps", "✓"]) {
    assert.equal(await page.locator(`thead th:text-is("${header}")`).count(), 1);
  }
  assert.equal(await page.getByRole("button", { name: "Completar serie 1" }).count(), 1);
  const domOrder = await page.evaluate(() => {
    const table = document.querySelector('[data-testid="sets-table"]');
    const demo = document.querySelector('[data-testid="technique-demo"]');
    return table.compareDocumentPosition(demo) & Node.DOCUMENT_POSITION_FOLLOWING;
  });
  assert.ok(domOrder, "el registro debe preceder a la demostración técnica en el DOM");
  if (touch) {
    const tableBox = await page.locator('[data-testid="sets-table"]').boundingBox();
    const demoBox = await page.locator('[data-testid="technique-demo"]').boundingBox();
    assert.ok(tableBox.y + tableBox.height <= demoBox.y + 1, "en móvil el registro va antes de la técnica");
  }
  const layout = await page.evaluate(() => {
    const widths = [...document.querySelectorAll(".preview-field input")].map((node) =>
      Math.round(node.getBoundingClientRect().width),
    );
    const heights = [...document.querySelectorAll(".complete-button, .sample-button, .reason summary, .numeric-input")].map(
      (node) => Math.round(node.getBoundingClientRect().height),
    );
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
      minPreviewInput: Math.min(...widths),
      minTargetHeight: Math.min(...heights),
    };
  });
  assert.ok(layout.scrollWidth <= layout.innerWidth + 1, "sin desbordamiento horizontal");
  assert.ok(layout.minPreviewInput >= 80, "las entradas de la vista previa deben ser legibles y táctiles");
  if (touch) assert.ok(layout.minTargetHeight >= 44, "los controles táctiles miden al menos 44 px");
  pass(`${name}: tabla Anterior · Carga · Reps · ✓ y registro antes que técnica`);

  // 2. Guardar dos veces no duplica; el foco sigue visible en la siguiente fila.
  await activate(page, page.getByRole("button", { name: "Completar serie 1" }), touch);
  await waitForText(page, '[data-testid="progress-summary"]', "1 de 3 registradas");
  assert.equal(await page.locator('[data-testid="set-row-1"]').getAttribute("data-recorded"), "true");
  assert.match(await page.locator('[data-testid="set-row-1"] .row-status').innerText(), /Registrada · esfuerzo desconocido/);
  await checkFocusVisible(page, "weight-2");
  await activate(page, page.getByRole("button", { name: "Completar serie 1" }), touch);
  await page.waitForTimeout(120);
  assert.equal(await page.locator('[data-testid^="set-row-"]').count(), 3);
  assert.match(await page.locator('[data-testid="progress-summary"]').innerText(), /^1 de 3 registradas$/);
  pass(`${name}: guardar dos veces conserva una sola serie registrada`);

  // 3. Carga nula y esfuerzo ausente.
  await setInput(page, 'input[data-role="weight"][data-set="2"]', "", touch);
  await setInput(page, 'input[data-role="reps"][data-set="2"]', "8", touch);
  await activate(page, page.getByRole("button", { name: "Completar serie 2" }), touch);
  await waitForText(page, '[data-testid="progress-summary"]', "2 de 3 registradas");
  assert.equal(await page.locator('[data-testid="set-row-2"] [data-role="weight-note"]').innerText(), "Peso corporal");
  assert.match(await page.locator('[data-testid="set-row-2"] .row-status').innerText(), /esfuerzo desconocido/);
  pass(`${name}: carga nula se lee «Peso corporal» y esfuerzo desconocido`);

  // 4. Vista previa editable: conservar peso, 75 → 105 s, bajar peso.
  await activate(page, page.locator('[data-example="keep-weight"]'), touch);
  await activate(page, page.locator('[data-example="rest-75"]'), touch);
  assert.deepEqual(
    await page.locator(`.compare-row[data-testid="compare-weightKg"]`).getAttribute("data-changed"),
    "false",
  );
  await setInput(page, 'input[data-role="preview-restSec"]', "105", touch);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.role), "preview-restSec");
  assert.deepEqual(
    await Promise.all(
      ["weightKg", "reps", "restSec"].map((key) =>
        page.locator(`[data-testid="compare-${key}"]`).getAttribute("data-changed"),
      ),
    ),
    ["false", "false", "true"],
  );
  assert.equal(await page.locator('[data-testid="compare-restSec"] .compare-arrow').isVisible(), true);
  assert.equal(await page.locator('[data-testid="compare-weightKg"] .compare-arrow').isVisible(), false);
  assert.equal(await page.locator('[data-testid="compare-reps"] .compare-arrow').isVisible(), false);
  assert.match(await page.locator('[data-testid="reason-text"]').textContent(), /105 s de descanso frente a 75 s/);
  await activate(page, page.locator('[data-testid="why-details"] summary'), touch);
  assert.equal(await page.locator('[data-testid="why-details"]').evaluate((node) => node.open), true);
  pass(`${name}: editar vista previa mantiene el foco; sola flecha en descanso 75 → 105 s`);

  await page.screenshot({ path: path.resolve(here, `entrenar-${name}.png`), fullPage: true });

  await activate(page, page.locator('[data-example="lower-weight"]'), touch);
  assert.equal(await page.locator('input[data-role="preview-weightKg"]').inputValue(), "16");
  assert.equal(await page.locator('[data-testid="compare-weightKg"]').getAttribute("data-changed"), "true");
  assert.match(await page.locator('[data-testid="reason-text"]').textContent(), /16 kg frente a 20 kg/);
  await activate(page, page.locator('[data-example="keep-weight"]'), touch);
  await activate(page, page.locator('[data-example="rest-75"]'), touch);
  pass(`${name}: estados de ejemplo conservan y bajan la carga con su unidad`);

  // 5. Cambio de series: propuesta, rechazo y aceptación.
  await activate(page, page.locator('[data-testid="add-series"]'), touch);
  await page.locator('[data-testid="set-change-pending"]').waitFor();
  assert.equal(await page.locator('[data-testid^="set-row-"]').count(), 3, "la cantidad no cambia antes de aceptar");
  const proposal = await page.locator('[data-testid="set-change-pending"]').innerText();
  assert.match(proposal, /de 3 a 4 series/);
  assert.match(proposal, /Series restantes: 1 de 3 → 2 de 4/);
  assert.match(proposal, /\+1 min 45 s/);
  assert.equal(await page.getByRole("button", { name: "Aceptar cambio a 4 series" }).count(), 1);
  assert.equal(await page.getByRole("button", { name: "Mantener el plan en 3 series" }).count(), 1);
  await page.screenshot({ path: path.resolve(here, `entrenar-${name}-confirmacion.png`), fullPage: true });
  await activate(page, page.locator('[data-testid="keep-plan"]'), touch);
  await page.waitForTimeout(120);
  assert.equal(await page.locator('[data-testid^="set-row-"]').count(), 3);
  assert.equal(await page.locator('[data-testid="set-change-pending"]').count(), 0);
  await checkFocusVisible(page, "add-series");
  pass(`${name}: rechazar mantiene el plan y deja el foco visible`);

  await activate(page, page.locator('[data-testid="remove-series"]'), touch);
  await page.locator('[data-testid="set-change-pending"]').waitFor();
  assert.match(await page.locator('[data-testid="set-change-pending"]').innerText(), /−1 min 45 s/);
  assert.equal(await page.locator('[data-testid^="set-row-"]').count(), 3);
  await activate(page, page.locator('[data-testid="accept-change"]'), touch);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid^="set-row-"]').length === 2);
  assert.match(await page.locator('[data-testid="progress-summary"]').innerText(), /2 de 2 registradas/);
  assert.equal(await page.locator('[data-testid="set-change-pending"]').count(), 0);
  await checkFocusVisible(page, "add-series");
  pass(`${name}: aceptar cambia el plan a 2 series y conserva lo registrado`);

  // 6. Salir al historial compartido y volver con el foco visible.
  await activate(page, page.getByRole("button", { name: "Ver historial compartido" }), touch);
  await page.waitForFunction(() => location.hash === "#historial");
  await activate(page, page.locator('#navigation > a[href="#entrenar"]'), touch);
  await page.locator('[data-testid="training-shell"]').waitFor();
  await page.waitForFunction(() => document.activeElement?.dataset?.focus === "add-series");
  await checkFocusVisible(page, "add-series");
  pass(`${name}: vuelta al entrenamiento con foco visible`);

  assert.deepEqual(pageErrors, [], "errores de página inesperados");
  await context.close();
}

const browser = await chromium.launch({ headless: true });
try {
  await runViewport(browser, { name: "mobile", width: 390, height: 844, touch: true });
  await runViewport(browser, { name: "desktop", width: 1440, height: 900, touch: false });
  console.log(`\nRESULT ${results.length}/${results.length} comprobaciones DOM OK`);
} finally {
  await browser.close();
}

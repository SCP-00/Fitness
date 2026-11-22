// Reproducible visual check for the T03.1 prototype.
// Usage from fitness-ecosystem/docs/prototypes/traininglab-t03-1:
//   node verificar.mjs
// Requires the repository's Playwright install (the Chromium cache used by the web E2E suite).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../../../../..');
const captures = path.join(here, 'capturas');
fs.mkdirSync(captures, { recursive: true });

const require = createRequire(import.meta.url);
const candidates = [
  'playwright',
  path.join(repoRoot, 'fitness-ecosystem', 'node_modules', '.pnpm', 'node_modules', 'playwright'),
  path.join(repoRoot, 'fitness-ecosystem', 'node_modules', 'playwright'),
];
let chromium;
for (const candidate of candidates) {
  try {
    chromium = require(candidate).chromium;
    break;
  } catch {
    // try next location
  }
}
assert.ok(chromium, 'Playwright no está disponible; ejecuta pnpm install en fitness-ecosystem.');

const url = pathToFileURL(path.join(here, 'index.html')).href;
const viewports = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1280x720', width: 1280, height: 720 },
  { name: '390x844', width: 390, height: 844 },
  { name: '1868x939', width: 1868, height: 939 },
];
const report = { url, browser: chromium.name(), results: [] };

const overflow = (page) =>
  page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    viewport: window.innerWidth,
  }));

function checkNoOverflow(value, label) {
  assert.ok(
    value.document <= value.viewport + 1 && value.body <= value.viewport + 1,
    `${label}: desplazamiento horizontal ${JSON.stringify(value)}`,
  );
}

async function assertHeading(page, id, text) {
  const heading = page.locator(`#${id}`);
  await heading.waitFor({ state: 'visible' });
  assert.match(await heading.textContent(), new RegExp(text));
}

async function shot(page, result, name) {
  await page.screenshot({ path: path.join(captures, name) });
  result.screenshots.push(name);
}

async function activeFocus(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    const style = getComputedStyle(el);
    return {
      id: el.id,
      label: el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 60),
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
    };
  });
}

async function assertCtaVisible(page, selector, viewport, label) {
  const box = await page.locator(selector).boundingBox();
  assert.ok(
    box && box.x >= -0.5 && box.y >= -0.5 && box.x + box.width <= viewport.width + 0.5 && box.y + box.height <= viewport.height + 0.5,
    `${viewport.name} ${label}: CTA recortado ${JSON.stringify(box)}`,
  );
  return box;
}

function assertVisibleFocus(focus, label) {
  assert.ok(focus.outlineStyle !== 'none' && parseFloat(focus.outlineWidth) >= 2, `${label}: foco no visible ${JSON.stringify(focus)}`);
}

async function touchOrClick(page, selector, viewportName) {
  if (viewportName === '390x844') await page.locator(selector).tap();
  else await page.locator(selector).click();
}

async function route(page, result, key, headingId, headingText) {
  const link = page.locator(`a[data-route="${key}"]:visible`).first();
  if (await link.count()) await link.click();
  else await page.evaluate((routeKey) => { location.hash = `#/${routeKey}`; }, key);
  await assertHeading(page, headingId, headingText);
  const value = await overflow(page);
  result.checks[`${key}Overflow`] = value;
  checkNoOverflow(value, `${result.viewport} ${key}`);
}

const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of viewports) {
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
      hasTouch: viewport.name === '390x844',
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    const result = { viewport: viewport.name, checks: {}, screenshots: [] };
    await page.goto(url, { waitUntil: 'load' });
    await assertHeading(page, 'titulo-inicio', 'Hola, Wendy');
    result.checks.initialOverflow = await overflow(page);
    checkNoOverflow(result.checks.initialOverflow, `${viewport.name} Inicio`);

    // Criterio 1: sin flechas, control de navegación con aria-expanded.
    result.checks.arrowControls = await page.locator('#back, #forward, .nav-arrow').count();
    assert.equal(result.checks.arrowControls, 0, `${viewport.name}: quedan flechas de navegación`);
    const navToggle = page.locator('#navToggle');
    assert.equal(await navToggle.getAttribute('aria-expanded'), 'true');
    assert.match(await navToggle.locator('.nav-toggle-full').textContent(), /Ocultar navegación/);
    await navToggle.click();
    assert.equal(await navToggle.getAttribute('aria-expanded'), 'false');
    assert.match(await navToggle.locator('.nav-toggle-full').textContent(), /Mostrar navegación/);
    result.checks.navHidden = !(await page.locator('#rail').isVisible());
    assert.equal(result.checks.navHidden, true, `${viewport.name}: la navegación no se oculta`);
    if (viewport.name === '1440x900' || viewport.name === '390x844') {
      await shot(page, result, `inicio-nav-oculta-${viewport.name}.png`);
    }
    await navToggle.click();
    assert.equal(await navToggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('#rail').isVisible() || (await page.locator('.mobile-nav').isVisible()), true);

    // Escala tipográfica y CTA visible.
    result.checks.typeScale = await page.evaluate(() => {
      const size = (selector) => getComputedStyle(document.querySelector(selector)).fontSize;
      return {
        content: size('.exercise-main strong'),
        metadata: size('.exercise-main small'),
        panelTitle: size('.workout-card h2'),
        control: size('#primaryCta'),
      };
    });
    assert.deepEqual(result.checks.typeScale, { content: '16px', metadata: '14px', panelTitle: '20px', control: '16px' });

    const cta = page.locator('#primaryCta');
    await cta.waitFor({ state: 'visible' });
    const box = await cta.boundingBox();
    result.checks.primaryAction = box;
    assert.ok(
      box && box.x >= -0.5 && box.y >= -0.5 && box.y + box.height <= viewport.height + 0.5,
      `${viewport.name}: la acción principal no cabe en la primera pantalla ${JSON.stringify(box)}`,
    );

    let focus = null;
    for (let step = 0; step < 25; step += 1) {
      await page.keyboard.press('Tab');
      focus = await page.evaluate(() => {
        const el = document.activeElement;
        const style = getComputedStyle(el);
        return {
          id: el.id,
          label: el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 40),
          outlineStyle: style.outlineStyle,
          outlineWidth: style.outlineWidth,
        };
      });
      if (focus.id === 'primaryCta') break;
    }
    result.checks.keyboardFocus = focus;
    assert.equal(focus?.id, 'primaryCta', `${viewport.name}: Tab no alcanza la acción principal`);
    assert.ok(
      focus.outlineStyle !== 'none' && parseFloat(focus.outlineWidth) >= 2,
      `${viewport.name}: foco no visible en la acción principal ${JSON.stringify(focus)}`,
    );
    await page.evaluate(() => document.activeElement.blur());
    await shot(page, result, `inicio-iniciar-${viewport.name}.png`);

    // Criterio 3: ZEN en ambos estados, conservando ejercicio y series.
    await page.locator('#zenCta').click();
    await assertHeading(page, 'titulo-zen', 'ZEN');
    assert.equal(await page.locator('#zenState').textContent(), 'Sesión nueva');
    assert.equal(await page.locator('#zenExercise').textContent(), 'Press de banca con barra');
    assert.equal(await page.locator('#zenSets li').count(), 1);
    await page.locator('#zenLogSet').click();
    assert.equal(await page.locator('#zenSets li').count(), 1); // el estado vacío se sustituye por una serie
    result.checks.zenNuevo = { exercise: 'Press de banca con barra', sets: 1 };
    if (viewport.name === '1440x900') await shot(page, result, 'zen-nuevo-1440x900.png');
    await page.locator('#zenBack').click();
    await assertHeading(page, 'titulo-inicio', 'Hola, Wendy');
    await page.locator('#stateToggle').click();
    assert.match(await page.locator('#ctaLabel').textContent(), /Continuar entrenamiento/);
    assert.equal(await page.locator('#progressWrap').isVisible(), true);
    result.checks.continuarOverflow = await overflow(page);
    checkNoOverflow(result.checks.continuarOverflow, `${viewport.name} Inicio/Continuar`);
    await shot(page, result, `inicio-continuar-${viewport.name}.png`);
    await page.locator('#zenCta').click();
    await assertHeading(page, 'titulo-zen', 'ZEN');
    assert.equal(await page.locator('#zenState').textContent(), 'Sesión reanudada');
    assert.equal(await page.locator('#zenExercise').textContent(), 'Press de hombros con mancuernas');
    assert.equal(await page.locator('#zenSets li').count(), 2);
    await page.locator('#zenLogSet').click();
    assert.equal(await page.locator('#zenSets li').count(), 3);
    await page.locator('#zenBack').click();
    await page.locator('#zenCta').click();
    assert.equal(await page.locator('#zenSets li').count(), 3, `${viewport.name}: ZEN no conserva las series`);
    result.checks.zenReanudado = { exercise: 'Press de hombros con mancuernas', sets: 3 };
    if (viewport.name === '1440x900' || viewport.name === '390x844') {
      await shot(page, result, `zen-reanudado-${viewport.name}.png`);
    }
    await page.locator('#zenBack').click();
    await page.locator('#stateToggle').click();
    await cta.click();
    assert.match(await page.locator('#ctaLabel').textContent(), /Continuar entrenamiento/);
    result.checks.ctaStartsSession = true;
    await page.locator('#stateToggle').click();

    // Criterios 4 y 5: imágenes locales con texto alternativo y disponibilidad diaria.
    result.checks.gearImages = await page.evaluate(() =>
      Array.from(document.images)
        .filter((image) => image.classList.contains('gear-img'))
        .map((image) => ({ src: image.getAttribute('src'), alt: image.alt, loaded: image.complete && image.naturalWidth > 0 })),
    );
    assert.ok(result.checks.gearImages.length >= 10, `${viewport.name}: faltan imágenes de equipo`);
    assert.ok(result.checks.gearImages.every((image) => image.loaded && image.alt.length > 0), `${viewport.name}: imagen sin alternativa textual`);
    await page.locator('#gear-barbell').click();
    assert.equal(await page.locator('#gear-barbell').getAttribute('aria-pressed'), 'false');
    assert.match(await page.locator('#gearCount').textContent(), /3 de 4 disponibles hoy/);
    assert.equal(await page.locator('#workoutExercises .exercise-row').first().locator('.gear-warning').isVisible(), true);
    result.checks.dailyGearWarning = await page.locator('#workoutExercises .exercise-row').first().locator('.gear-warning').textContent();
    assert.match(result.checks.dailyGearWarning, /barra/);
    if (viewport.name === '1440x900' || viewport.name === '390x844') {
      await shot(page, result, `inicio-equipo-no-disponible-${viewport.name}.png`);
    }
    await page.locator('#resetTodayGear').click();
    assert.match(await page.locator('#gearCount').textContent(), /4 de 4 disponibles hoy/);

    // Criterio 2: Rutinas con día y detalle coherentes y carga × repeticiones con descanso.
    await route(page, result, 'rutinas', 'titulo-rutinas', 'Mis Rutinas');
    assert.match(await page.locator('#detalle-titulo').textContent(), /Fuerza · Tren superior/);
    assert.match(await page.locator('#detalle-meta').textContent(), /Jueves 19 de noviembre/);
    await page.locator('.week-day[data-day="17"]').click();
    assert.match(await page.locator('#detalle-titulo').textContent(), /Pierna y glúteo en casa/);
    assert.match(await page.locator('#detalle-meta').textContent(), /Lunes 17 de noviembre/);
    assert.equal(await page.locator('.week-day[data-day="17"]').getAttribute('aria-pressed'), 'true');
    await page.locator('.selection-item[data-routine="superior"]').click();
    assert.match(await page.locator('#detalle-titulo').textContent(), /Fuerza · Tren superior/);
    assert.match(await page.locator('#detalle-meta').textContent(), /Jueves 19 de noviembre/);
    const prescriptions = await page.locator('#detalle-ejercicios .exercise-main small').allTextContents();
    assert.ok(prescriptions.length >= 5 && prescriptions.every((text) => /×/.test(text) && /descanso/.test(text)));
    result.checks.routineDetail = { prescriptions: prescriptions.length, sample: prescriptions[0] };
    if (viewport.name === '1440x900' || viewport.name === '390x844') {
      await shot(page, result, `rutinas-${viewport.name}.png`);
    }

    // Criterio 6: edición de ejemplo con guardar/cancelar.
    await route(page, result, 'equipamiento', 'titulo-equipamiento', 'Mi Equipamiento');
    const firstItem = page.locator('.inventory-item').first();
    await firstItem.locator('.edit-gear').click();
    assert.equal(await firstItem.locator('.gear-form').isVisible(), true);
    assert.equal(await firstItem.locator('.edit-gear').getAttribute('aria-expanded'), 'true');
    await firstItem.locator('input[name="range"]').fill('4–20');
    await firstItem.locator('.gear-form button[type="submit"]').click();
    assert.match(await firstItem.locator('[data-description]').textContent(), /4 a 20 kg/);
    await firstItem.locator('.edit-gear').click();
    await firstItem.locator('input[name="range"]').fill('2–24');
    await firstItem.locator('[data-cancel]').click();
    assert.equal(await firstItem.locator('.gear-form').isVisible(), false);
    assert.match(await firstItem.locator('[data-description]').textContent(), /4 a 20 kg/);
    result.checks.gearEdit = 'guardar y cancelar sin persistencia';
    if (viewport.name === '1440x900') await shot(page, result, 'equipamiento-1440x900.png');

    // Criterio 7: punto 2D seleccionable que abre su guía.
    await route(page, result, 'medidas', 'titulo-medidas', 'Medidas corporales');
    const guide = await page.locator('#panel-perimetros .protocol p').textContent();
    result.checks.waistGuide = guide;
    assert.match(guide, /ombligo/i);
    assert.match(guide, /punto más estrecho del torso/i);
    assert.doesNotMatch(guide, /última costilla/i);
    const dateExample = page.locator('#measureDate');
    result.checks.staticDate = (await dateExample.textContent()).trim();
    assert.equal(result.checks.staticDate, '22/11/2026');
    result.checks.editableDateControls = await page.locator(
      '#panel-perimetros input[name="date"], #panel-perimetros input[type="date"], #panel-perimetros select[name="date"], #panel-perimetros [contenteditable="true"], #panel-perimetros [pattern]',
    ).count();
    assert.equal(result.checks.editableDateControls, 0, 'Medidas no debe tener control de fecha editable');
    assert.doesNotMatch(await page.locator('body').innerText(), /11\/22\/2026/);
    await page.locator('.body-point[data-point="brazo"]').click();
    assert.equal(await page.locator('#punto-nombre').textContent(), 'Brazo relajado');
    assert.match(await page.locator('#punto-guia').textContent(), /acromion/i);
    assert.match(await page.locator('#protocolSummary').textContent(), /Cómo se mide brazo relajado/);
    assert.equal(await page.locator('.body-point[data-point="brazo"]').getAttribute('aria-pressed'), 'true');
    result.checks.anatomyGuide = 'brazo relajado';
    if (viewport.name === '1440x900' || viewport.name === '390x844') {
      await shot(page, result, `medidas-${viewport.name}.png`);
    }

    // Criterio 8: gráfica con fechas, escala, unidad, periodo, delta y referencia.
    const chart = result.checks.chart = {
      period: await page.locator('#medidasPeriod').textContent(),
      ticks: await page.locator('.medidas-chart .chart-tick').allTextContents(),
      table: await page.locator('.data-table tbody tr').allTextContents(),
      delta: await page.locator('#deltaReadout').textContent(),
    };
    assert.match(chart.period, /centímetros \(cm\)/);
    assert.ok(chart.ticks.includes('85,5') && chart.ticks.includes('84,5'));
    assert.ok(chart.ticks.includes('12 oct') && chart.ticks.includes('8 nov'));
    assert.match(chart.table.join(' '), /85,5 cm/);
    assert.match(chart.table.join(' '), /84,5 cm/);
    assert.match(chart.table.join(' '), /−1,0 cm/);
    assert.match(chart.delta, /bajó 1,0 cm/);
    assert.match(chart.delta, /forma neutra/);
    await page.locator('#goalSelect').selectOption('82');
    assert.match(await page.locator('#deltaReadout').textContent(), /objetivo de 82,0 cm/);
    assert.match(await page.locator('#deltaReadout').textContent(), /se acerca 1,0 cm/);
    await page.locator('#methodChanged').check();
    assert.match(await page.locator('#deltaReadout').textContent(), /no son comparables/);
    result.checks.referenceAndMethod = true;
    await page.locator('#methodChanged').uncheck();
    await page.locator('#goalSelect').selectOption('');

    // U1: Progreso v2 navegable, con estado, origen y recorridos de teclado/tacto.
    await route(page, result, 'progreso', 'titulo-evolucion', 'Progreso');
    const evolutionText = await page.locator('#view-evolucion').innerText();
    assert.match(evolutionText, /Datos sintéticos/);
    assert.match(evolutionText, /Aún faltan registros comparables/);
    assert.doesNotMatch(evolutionText, /\b\d+(?:[.,]\d+)?\s*(?:pts|puntos|índice global)\b/i);
    assert.equal(await page.locator('#periodWindow, #progressWindow').first().textContent().then((text) => /24 oct → 22 nov 2026/.test(text)), true);
    assert.match(await page.locator('#progressConclusion').textContent(), /60 a 62,5 kg/);
    const perfRows = await page.locator('#perfRows tr').allTextContents();
    assert.equal(perfRows.length, 2);
    assert.match(perfRows[0], /27 oct 2026\s*60 kg × 8/);
    assert.match(perfRows[1], /17 nov 2026\s*62,5 kg × 8/);
    assert.ok(perfRows.every((row) => /Ver sesión/.test(row)));
    assert.match(await page.locator('#perfLabel').textContent(), /serie de 8 repeticiones \(kg\)/);
    assert.match(await page.locator('#perfOther').textContent(), /estable|Peso muerto/);
    result.checks.progresoPeriodoInicial = await page.locator('#progressWindow').textContent();
    if (viewport.name === '1440x900' || viewport.name === '390x844') {
      await shot(page, result, `progreso-${viewport.name}.png`);
    }

    // Orden móvil: conclusión y rendimiento antes que la figura.
    if (viewport.name === '390x844') {
      const order = await page.evaluate(() => {
        const top = document.querySelector('.progress-top');
        const conclusion = document.querySelector('#progressConclusion');
        const rendimiento = document.querySelector('#rendimiento-titulo');
        const exposicion = document.querySelector('#exposicion-titulo');
        return {
          conclusionBeforeFigure: conclusion.getBoundingClientRect().top < exposicion.getBoundingClientRect().top,
          sameColumn: getComputedStyle(top).gridTemplateColumns.split(' ').length === 1,
          performanceBeforeFigure: rendimiento.getBoundingClientRect().top < exposicion.getBoundingClientRect().top,
        };
      });
      assert.deepEqual(order, { conclusionBeforeFigure: true, sameColumn: true, performanceBeforeFigure: true });
      result.checks.progresoOrdenMovil = order;
      await assertCtaVisible(page, '#progressPeriod', viewport, 'selector de periodo');
    }

    // Teclado: Tab alcanza los puntos y la lista equivalente de ambas zonas.
    focus = await activeFocus(page);
    assert.equal(focus.id, 'titulo-evolucion', `${viewport.name}: foco al entrar en Progreso ${JSON.stringify(focus)}`);
    let reached = {};
    for (let step = 0; step < 80; step += 1) {
      await page.keyboard.press('Tab');
      focus = await activeFocus(page);
      assertVisibleFocus(focus, `${viewport.name} Progreso Tab`);
      if (focus.label?.startsWith('Zona pecho: con registros')) reached.coveredDot = focus.label;
      if (focus.label === 'Pecho 6 series') reached.coveredList = focus.label;
      if (focus.label?.startsWith('Zona gemelos: sin registros')) reached.emptyDot = focus.label;
      if (focus.label === 'Gemelos Sin registros') reached.emptyList = focus.label;
      if (focus.id === 'progressPeriod') reached.periodControl = true;
      if (Object.keys(reached).length >= 5) break;
    }
    assert.deepEqual(
      Object.keys(reached).sort(),
      ['coveredDot', 'coveredList', 'emptyDot', 'emptyList', 'periodControl'].sort(),
      `${viewport.name}: recorrido de teclado incompleto ${JSON.stringify(reached)}`,
    );

    // El punto del gráfico responde a Enter y abre su sesión de origen.
    await page.locator('.perf-point').first().focus();
    await page.keyboard.press('Enter');
    await assertHeading(page, 'titulo-sesion', 'Sesión del 27 oct 2026');
    await page.locator('#sessionResumen').click();
    await assertHeading(page, 'titulo-evolucion', 'Progreso');

    // Cambiar periodo con el teclado cambia puntos y etiquetas sin perder el resumen.
    await page.locator('#progressPeriod').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator('#progressPeriod').inputValue(), '7d');
    reached.periodChange = await page.locator('#progressWindow').textContent();
    assert.match(reached.periodChange, /16 → 22 nov 2026/);
    assert.match(await page.locator('#progressConclusion').textContent(), /sin comparación/i);
    assert.equal(await page.locator('#perfRows tr').count(), 1);
    assert.match(await page.locator('#perfRows tr').first().textContent(), /17 nov 2026\s*62,5 kg/);
    result.checks.progresoTeclado = reached;

    // Zona sin registros: el detalle no ofrece enlace a una sesión inexistente.
    await touchOrClick(page, '.zone-option[data-zone="gemelos"]', viewport.name);
    assert.equal(await page.locator('#zoneName').textContent(), 'Gemelos');
    assert.match(await page.locator('#zoneDetail').textContent(), /Sin registros/);
    assert.equal(await page.locator('#zoneLink').isVisible(), false);
    await touchOrClick(page, '.zone-dot[data-zone="pecho"]', viewport.name);
    assert.match(await page.locator('#zoneDetail').textContent(), /series de trabajo/);
    result.checks.progresoZonas = 'gemelos sin registros y pecho con series, por teclado y por tacto';

    // Periodo sin datos: cero puntos, estado explícito y sin figura.
    await page.locator('#progressPeriod').selectOption('vacio');
    assert.match(await page.locator('#progressConclusion').textContent(), /Sin registros entre el 1 y el 7 de nov/);
    assert.equal(await page.locator('#perfChart').isVisible(), false);
    assert.equal(await page.locator('#perfEmpty').isVisible(), true);
    assert.equal(await page.locator('#perfRows tr').count(), 0);
    assert.equal(await page.locator('#perfBadge').textContent(), '0 sesiones');
    assert.equal(await page.locator('#bodyMapStage').isVisible(), false);
    assert.equal(await page.locator('#expoEmpty').isVisible(), true);
    assert.match(await page.locator('#activityStrip').innerText(), /Sin registro/);
    assert.doesNotMatch(await page.locator('#activityStrip').innerText(), /Entrenado/);
    result.checks.progresoSinDatos = true;
    if (viewport.name === '1440x900') await shot(page, result, 'progreso-sin-datos-1440x900.png');

    // Volver al resumen desde detalle conserva el periodo y la selección.
    await page.locator('#progressPeriod').selectOption('30d');
    await page.locator('#perfDetailLink').click();
    await assertHeading(page, 'titulo-ejercicio', 'Press de banca');
    assert.equal((await activeFocus(page)).id, 'titulo-ejercicio', `${viewport.name}: foco ausente en detalle`);
    assert.match(await page.locator('#ejercicioResumen').textContent(), /60 → 62,5 kg × 8/);
    assert.equal(await page.locator('#ejercicioSesiones .session-link').count(), 2);
    await page.locator('#ejercicioSesiones a[data-session="s-1027"]').click();
    await assertHeading(page, 'titulo-sesion', 'Sesión del 27 oct 2026');
    assert.match(await page.locator('#sesionSeries tbody').innerText(), /60 kg\s+8/);
    assert.equal(await page.locator('#sesionSeries tbody tr').count(), 3);
    assert.equal((await activeFocus(page)).id, 'titulo-sesion', `${viewport.name}: foco ausente en sesión`);
    if (viewport.name === '1440x900') await shot(page, result, 'progreso-sesion-1440x900.png');
    await page.locator('#sessionBack').click();
    await assertHeading(page, 'titulo-ejercicio', 'Press de banca');
    await page.locator('#ejercicioSesiones a[data-session="s-1117"]').click();
    await assertHeading(page, 'titulo-sesion', 'Sesión del 17 nov 2026');
    assert.match(await page.locator('#sesionSeries tbody').innerText(), /62,5 kg\s+8/);
    assert.equal(await page.locator('#sesionSeries tbody tr').count(), 3);
    await page.locator('#sessionBack').click();
    await assertHeading(page, 'titulo-ejercicio', 'Press de banca');
    assert.equal(await page.locator('#progressPeriod').inputValue(), '30d');
    assert.match(await page.locator('#progressWindow').textContent(), /24 oct → 22 nov 2026/);
    await page.locator('#ejercicioVolver').click();
    await assertHeading(page, 'titulo-evolucion', 'Progreso');
    assert.equal(await page.locator('#progressPeriod').inputValue(), '30d');
    assert.match(await page.locator('#perfLabel').textContent(), /24 oct → 22 nov 2026/);
    result.checks.progresoRecorrido = 'Inicio → Progreso → banca → dos sesiones → volver (periodo conservado)';

    // Cada cifra enlaza con su origen, incluidas las cifras de gráfico y actividad.
    const sessionLinks = await page.locator('#view-evolucion a[data-progress="session"]').count();
    assert.ok(sessionLinks >= 4, `${viewport.name}: faltan enlaces a sesiones de origen (${sessionLinks})`);
    result.checks.progresoEnlacesOrigen = sessionLinks;

    // Cintura abre su guía en Medidas, con referencia, unidad y método.
    await page.locator('#waistLink').click();
    await assertHeading(page, 'titulo-medidas', 'Medidas corporales');
    assert.equal(await page.locator('#punto-nombre').textContent(), 'Cintura');
    assert.match(await page.locator('#punto-guia').textContent(), /ombligo/i);
    assert.match(await page.locator('#punto-guia').textContent(), /punto más estrecho del torso/i);
    assert.equal(await page.locator('.protocol').evaluate((element) => element.open), true);
    result.checks.progresoCintura = 'enlace a Medidas con unidad, método y guía de cintura';

    result.checks.finalOverflow = await overflow(page);
    checkNoOverflow(result.checks.finalOverflow, `${viewport.name} cierre`);
    result.checks.consoleErrors = errors;
    assert.deepEqual(errors, [], `${viewport.name}: errores de consola ${errors.join(' | ')}`);
    report.results.push(result);
    console.log(`${viewport.name}: navegación, ZEN, equipo, Rutinas, Medidas, Progreso v2, foco y overflow OK`);
    await page.close();
  }
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(captures, 'verificacion.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`Capturas y resultados en ${captures}`);

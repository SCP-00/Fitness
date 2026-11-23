// UI3 · R2 DOM checks and screenshots. Edge/Chromium is driven through CDP;
// the `browser` skill was unavailable in this session, so no extension is used.
// Run from Training 2.0 with the app served on 127.0.0.1:5283:
//   node qa/r2-seguimiento.mjs antes
//   node qa/r2-seguimiento.mjs despues
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const phase = process.argv[2] === "antes" ? "antes" : "despues";
const here = path.dirname(fileURLToPath(import.meta.url));
const baseUrl = process.env.R2_URL ?? "http://127.0.0.1:5283/";
const cdpPort = Number(process.env.R2_CDP_PORT ?? 5285);
const viewports = [
  [1868, 939],
  [1280, 720],
  [390, 844],
  [320, 844],
];
const views = [
  ["historial", "Historial"],
  ["progreso", "Progreso"],
  ["medidas", "Antropometría"],
];
const browserCandidates = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
];
const browser = browserCandidates.find((candidate) => fs.existsSync(candidate));
if (!browser) throw new Error("No se encontró Edge/Chromium con CDP");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(read, predicate, label, timeout = 10000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await read();
    if (predicate(last)) return last;
    await sleep(60);
  }
  throw new Error(`Tiempo de espera agotado (${label}): ${JSON.stringify(last)}`);
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "t2-r2-seguimiento-"));
const child = spawn(
  browser,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profile}`,
    "--window-size=1868,939",
    "about:blank",
  ],
  { stdio: "ignore", detached: true },
);

let socket;
try {
  const version = await waitFor(
    async () => {
      try {
        return await fetch(`http://127.0.0.1:${cdpPort}/json/version`).then((r) => r.json());
      } catch {
        return null;
      }
    },
    (value) => Boolean(value?.webSocketDebuggerUrl),
    "CDP",
  );
  const targets = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) => r.json());
  const target = targets.find((item) => item.type === "page");
  if (!target) throw new Error("Sin objetivo de página en CDP");
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });

  let sequence = 0;
  const pending = new Map();
  const consoleErrors = [];
  const ignoredConsoleErrors = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
      return;
    }
    if (message.method === "Runtime.exceptionThrown") {
      consoleErrors.push(message.params.exceptionDetails.exception?.description ?? "uncaught exception");
    }
    if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      const entry = message.params.entry;
      const detail = `${entry.text} (${entry.url ?? "sin URL"})`;
      if ((entry.url ?? "").includes("favicon.ico")) ignoredConsoleErrors.push(detail);
      else consoleErrors.push(detail);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (body) => {
    const result = await send("Runtime.evaluate", {
      expression: `(function(){ ${body} })()`,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    }
    return result.result.value;
  };
  const key = async (keyName) => {
    const code = keyName === "Enter" ? "Enter" : keyName;
    const virtualKey = keyName === "Enter" ? 13 : 0;
    const text = keyName === "Enter" ? "\r" : undefined;
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: keyName,
      code,
      text,
      unmodifiedText: text,
      windowsVirtualKeyCode: virtualKey,
      nativeVirtualKeyCode: virtualKey,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp", key: keyName, code, windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey,
    });
  };
  const metrics = () =>
    evaluate(`
      const root = document.documentElement;
      return {
        h1: document.querySelector("h1")?.textContent ?? "",
        hash: location.hash,
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        innerWidth: window.innerWidth,
        overflow: root.scrollWidth - root.clientWidth,
        text: document.body.innerText
      };
    `);
  const goto = async (hash, heading) => {
    await evaluate(`location.hash = ${JSON.stringify("#" + hash)}; window.scrollTo(0,0); return location.hash;`);
    if (heading) {
      await waitFor(
        async () => (await metrics()).h1,
        (h1) => h1 === heading,
        `pantalla ${hash}`,
      );
    } else {
      await sleep(200);
    }
    await sleep(100);
  };
  const waitText = (needle) =>
    waitFor(
      async () => (await metrics()).text,
      (text) => text.includes(needle),
      `texto ${needle}`,
    );
  const clickText = (needle) =>
    evaluate(`
      const node = [...document.querySelectorAll("button, summary")].find((item) => item.textContent.includes(${JSON.stringify(needle)}));
      if (!node) return false;
      node.click();
      return true;
    `);
  const setSelect = (index, value) =>
    evaluate(`
      const node = document.querySelectorAll("#screen select")[${index}];
      if (!node) return false;
      node.value = ${JSON.stringify(value)};
      node.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    `);
  const shot = async (name) => {
    await evaluate("window.scrollTo(0,0); return window.scrollY;");
    await sleep(60);
    const result = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const targetPath = path.join(here, `r2-${phase}-${name}.png`);
    fs.writeFileSync(targetPath, Buffer.from(result.data, "base64"));
    return targetPath;
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await Page_navigate("init");
  async function Page_navigate(marker) {
    await send("Page.navigate", { url: `${baseUrl}?r2=${marker}#historial` });
    await waitFor(
      async () => (await metrics()).h1,
      (h1) => h1 === "Historial",
      "carga inicial",
    );
  }

  const results = { phase, baseUrl, browser, viewports: [], consoleErrors, ignoredConsoleErrors };
  const check = (viewport, name, ok, detail) => {
    viewport.checks.push({ name, ok: Boolean(ok), detail });
    if (!ok) viewport.failures.push(`${name}: ${detail}`);
  };
  const count = (selector) => evaluate(`return document.querySelectorAll(${JSON.stringify(selector)}).length`);

  for (const [width, height] of viewports) {
    const tag = `${width}x${height}`;
    const viewport = { viewport: tag, checks: [], failures: [], screenshots: [] };
    results.viewports.push(viewport);
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await sleep(150);
    await Page_navigate(tag);

    // Pantallas base para la comparación antes/después con el mismo estado del demo.
    for (const [hash, heading] of views) {
      await goto(hash, heading);
      const m = await metrics();
      check(viewport, `${phase} ${hash} carga`, m.h1 === heading, m.h1);
      check(viewport, `${phase} ${hash} sin desborde horizontal`, m.overflow <= 0, `overflow=${m.overflow}px`);
      viewport.screenshots.push(await shot(`${phase === "antes" ? "" : "base-"}${hash}-${tag}`));
    }

    if (phase === "antes") continue;

    // 22 · Historial agrupado por día local.
    await goto("historial", "Historial");
    await setSelect(0, "all");
    await setSelect(1, "all");
    await sleep(100);
    let m = await metrics();
    const cardsBefore = await count(".st-session-card");
    check(viewport, "22 una tarjeta por día local", cardsBefore === 2, `tarjetas=${cardsBefore}`);
    check(viewport, "22 botones Abrir sesión", (await count('[data-session-open]')) === cardsBefore, `botones=${await count('[data-session-open]')}`);
    check(viewport, "22 serie visible sin abrir", m.text.includes("20 kg") && m.text.includes("10 repeticiones"), m.text.slice(0, 180));
    check(viewport, "22 sin desborde historial", m.overflow <= 0, `overflow=${m.overflow}px`);
    viewport.screenshots.push(await shot(`historial-${tag}`));

    // Caso sintético: dos ejercicios el mismo día, en una sola tarjeta.
    await clickText("Cargar caso: dos ejercicios un mismo día");
    await waitText("18 nov");
    m = await metrics();
    const pairCard = await evaluate(`
      const card = document.querySelector('[data-session-day="2026-11-18"]');
      return card ? { text: card.innerText, sets: card.querySelectorAll("[data-set-row]").length, exercises: card.querySelectorAll("[data-exercise-name]").length, cards: document.querySelectorAll(".st-session-card").length } : null;
    `);
    check(viewport, "22 dos ejercicios comparten tarjeta", pairCard?.exercises === 2 && pairCard?.sets === 2, JSON.stringify(pairCard));
    check(viewport, "22 sin perder series", pairCard?.text.includes("Dominadas") && pairCard?.text.includes("Flexiones"), pairCard?.text ?? "sin tarjeta");
    await evaluate(`
      const node = document.querySelector('[data-session-day="2026-11-18"] [data-session-open]');
      node.focus(); node.click(); return true;
    `);
    await waitText("Sesión del 18 nov");
    m = await metrics();
    check(viewport, "22 detalle con carga, reps y esfuerzo", m.text.includes("12 repeticiones") && m.text.includes("Cerca del fallo") && m.text.includes("Sin registrar"), m.text.slice(0, 300));
    check(viewport, "22 detalle conserva filtros", m.text.includes("Todos los ejercicios") && m.text.includes("Todo el periodo"), m.text.slice(0, 300));
    check(viewport, "22 detalle sin desborde", m.overflow <= 0, `overflow=${m.overflow}px`);
    viewport.screenshots.push(await shot(`historial-detalle-${tag}`));
    await clickText("Volver al historial");
    await waitText("Abrir sesión");
    const focus = await evaluate(`
      const active = document.activeElement;
      return {
        day: active?.getAttribute("data-session-open") ?? active?.closest("[data-session-day]")?.getAttribute("data-session-day") ?? "",
        tag: active?.tagName ?? "",
        exercise: document.querySelectorAll("#screen select")[0]?.value,
        period: document.querySelectorAll("#screen select")[1]?.value
      };
    `);
    check(viewport, "22 foco y filtros al volver", focus.day === "2026-11-18" && focus.exercise === "all" && focus.period === "all", JSON.stringify(focus));

    // 23 · Gráfico cartesiano, ejes rotulados, leyenda y equivalente accesible.
    await goto("progreso", "Progreso");
    await setSelect(0, "all");
    await setSelect(1, "all");
    await setSelect(2, "both");
    await sleep(100);
    m = await metrics();
    const plot = await evaluate(`
      const node = document.querySelector(".st-plot");
      if (!node) return null;
      return {
        markers: node.querySelectorAll("[data-point-index]").length,
        axisLoad: node.querySelector("[data-axis-load]")?.textContent ?? "",
        axisReps: node.querySelector("[data-axis-reps]")?.textContent ?? "",
        xLabels: [...node.querySelectorAll("[data-x-label]")].map((x) => x.textContent).join("|"),
        legend: document.querySelector(".st-legend")?.innerText ?? "",
        tableRows: document.querySelectorAll(".st-chart-table tbody tr").length,
        svgHidden: node.querySelector("svg")?.getAttribute("aria-hidden")
      };
    `);
    check(viewport, "23 gráfico con marcadores y fechas", plot?.markers >= 2 && plot.xLabels.includes("09 nov") && plot.xLabels.includes("16 nov"), JSON.stringify(plot));
    check(viewport, "23 dos ejes con unidad y leyenda", plot?.axisLoad.includes("kg") && plot?.axisReps.includes("rep") && plot.legend.includes("Carga") && plot.legend.includes("Repeticiones"), JSON.stringify(plot));
    check(viewport, "23 equivalente tabular", plot?.tableRows >= 2 && plot.svgHidden === "true", JSON.stringify(plot));
    check(viewport, "23 sin desborde progreso", m.overflow <= 0, `overflow=${m.overflow}px`);
    viewport.screenshots.push(await shot(`progreso-${tag}`));
    await setSelect(2, "load");
    await sleep(80);
    check(viewport, "23 métrica carga aísla la unidad", (await evaluate(`return document.querySelector("[data-axis-load]")?.textContent ?? ""`)).includes("kg") && (await count("[data-axis-reps]")) === 0, "ejes incorrectos");
    await setSelect(2, "reps");
    await sleep(80);
    check(viewport, "23 métrica repeticiones aísla la unidad", (await evaluate(`return document.querySelector("[data-axis-reps]")?.textContent ?? ""`)).includes("rep") && (await count("[data-axis-load]")) === 0, "ejes incorrectos");
    await setSelect(2, "both");
    await sleep(80);
    await evaluate(`
      const node = document.querySelector('[data-point-row="0"]');
      node.focus(); return document.activeElement === node;
    `);
    await key("Enter");
    await waitText("Sesión del 09 nov");
    check(viewport, "23 punto abre la sesión", (await metrics()).hash === "#historial", "hash no cambió");
    await goto("progreso", "Progreso");
    await setSelect(2, "both");
    await sleep(80);

    const radar = await evaluate(`
      const node = document.querySelector(".st-radar");
      if (!node) return null;
      return { text: node.innerText, axes: node.querySelectorAll("[data-radar-axis]").length, rings: node.querySelectorAll("[data-radar-ring]").length, missing: node.querySelectorAll("[data-radar-missing]").length };
    `);
    check(viewport, "23 radar con ejes rotulados y escala común", radar?.axes === 3 && radar?.rings >= 3 && radar.text.includes("Banca") && radar.text.includes("Flexiones") && radar.text.includes("Brazo") && radar.text.includes("0 %") && radar.text.includes("100 %"), JSON.stringify(radar));
    check(viewport, "23 referencia de metas visible", radar.text.includes("25 kg") && radar.text.includes("12 repeticiones") && radar.text.includes("36 cm"), radar?.text ?? "sin radar");
    check(viewport, "23 sin índice global de producto", !(await metrics()).text.includes("Índice global"), "aparece un índice global");
    viewport.screenshots.push(await shot(`progreso-radar-${tag}`));
    await clickText("Cargar caso de metas");
    await waitText("3 de 3 metas con dato");
    check(viewport, "23 radar con tres metas con dato", (await count("[data-radar-missing]")) === 0, `sin dato=${await count("[data-radar-missing]")}`);
    await setSelect(1, "early");
    await waitText("Sin datos en este periodo");
    m = await metrics();
    check(viewport, "23 estado sin datos", (await count(".st-plot")) === 0 && (await count(".st-radar")) === 0 && m.overflow <= 0, `plot=${await count(".st-plot")}, radar=${await count(".st-radar")}, overflow=${m.overflow}`);
    viewport.screenshots.push(await shot(`progreso-vacio-${tag}`));

    // 24 · Antropometría: guía aprobada, registro y evolución juntos.
    await goto("medidas", "Antropometría");
    const tabs = await evaluate(`return [...document.querySelectorAll('[role="tab"]')].map((n) => n.textContent)`);
    check(viewport, "24 cuatro familias", tabs.join("|") === "Perímetros|Pliegues|Anchuras|Composición", tabs.join("|"));
    await clickText("Cintura");
    await waitText("Cintura: dónde y cómo medir");
    await sleep(180);
    const guide = await evaluate(`
      const figure = document.querySelector(".r2-guide-figure");
      const img = figure?.querySelector("img.r2-guide-image");
      const overlayImg = figure?.querySelector("img.r2-guide-overlay");
      if (!img) return null;
      const rect = img.getBoundingClientRect();
      return {
        src: img.getAttribute("src"),
        overlay: overlayImg?.getAttribute("src") ?? "",
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        overlayComplete: overlayImg?.complete ?? false,
        overlayWidth: overlayImg?.naturalWidth ?? 0,
        rectTop: rect.top,
        rectBottom: rect.bottom,
        innerHeight: window.innerHeight,
        openCount: document.querySelectorAll("[data-measure-open]").length,
        fields: [...document.querySelectorAll(".st-measure-form input, .st-measure-form select")].map((n) => n.name || n.type)
      };
    `);
    check(viewport, "24 guía propia visible al seleccionar", Boolean(guide) && guide.complete && guide.naturalWidth > 0 && guide.rectTop >= 0 && guide.rectBottom <= guide.innerHeight, JSON.stringify(guide));
    check(viewport, "24 recursos r2 propios", guide.src.includes("r2-") && guide.overlay.includes("r2-") && guide.overlayComplete && guide.overlayWidth > 0, JSON.stringify(guide));
    check(viewport, "24 una medida abierta a la vez", guide.openCount === 1, `abiertas=${guide.openCount}`);
    check(viewport, "24 valor, unidad, método y fecha editables", ["value", "unit", "method", "day"].every((name) => guide.fields.includes(name)), JSON.stringify(guide.fields));
    check(viewport, "24 sin desborde antropometría", (await metrics()).overflow <= 0, `overflow=${(await metrics()).overflow}px`);
    viewport.screenshots.push(await shot(`medidas-cintura-${tag}`));

    const beforeRows = await evaluate(`
      return { count: document.querySelectorAll("[data-measure-id]").length, id: document.querySelector("[data-measure-id]")?.getAttribute("data-measure-id") ?? "", ids: [...document.querySelectorAll("[data-measure-id]")].map((n) => n.getAttribute("data-measure-id")) };
    `);
    await evaluate(`
      const input = document.querySelector('input[name="value"]');
      input.focus();
      input.value = "83,8";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      const day = document.querySelector('input[name="day"]');
      day.value = "2026-11-20";
      day.dispatchEvent(new Event("input", { bubbles: true }));
      return input.value;
    `);
    await key("Enter");
    await waitText("Guardado:");
    const afterRows = await evaluate(`
      return { count: document.querySelectorAll("[data-measure-id]").length, ids: [...document.querySelectorAll("[data-measure-id]")].map((n) => n.getAttribute("data-measure-id")), text: document.body.innerText };
    `);
    check(viewport, "24 Enter guarda sin duplicar", afterRows.count === beforeRows.count && JSON.stringify(afterRows.ids) === JSON.stringify(beforeRows.ids), JSON.stringify({ beforeRows, afterRows: afterRows.ids }));
    check(viewport, "24 fecha y valor editables", afterRows.text.includes("83,8") && afterRows.text.includes("20 nov"), afterRows.text.slice(0, 260));

    await clickText("Brazo relajado");
    await waitText("Punto medio entre el acromion");
    m = await metrics();
    check(viewport, "24 una sola medida abierta al cambiar", (await count("[data-measure-open]")) === 1 && m.text.includes("1. Acromion"), `abiertas=${await count("[data-measure-open]")}`);
    check(viewport, "24 brazo usa ilustración propia", (await evaluate(`return document.querySelector(".r2-guide-image")?.getAttribute("src") ?? ""`)).includes("r2-brazo-relajado"), "imagen incorrecta");
    viewport.screenshots.push(await shot(`medidas-brazo-${tag}`));
    await clickText("Pliegues");
    await waitText("Pendiente de validación");
    check(viewport, "24 familia pendiente sin ilustración", (await count(".r2-guide-image")) === 0 && (await metrics()).text.includes("plicómetro"), "imagen pendiente mostrada");
    viewport.screenshots.push(await shot(`medidas-pendiente-${tag}`));
    await clickText("Perímetros");
    await sleep(120);

    for (const hash of [
      "inicio",
      "entrenar",
      "rutinas",
      "equipo",
      "historial",
      "progreso",
      "medidas",
      "ajustes",
    ]) {
      await goto(hash, null);
      m = await metrics();
      check(viewport, `navegación ${hash} sin desborde`, m.hash === `#${hash}` && m.overflow <= 0 && m.clientWidth <= width, `hash=${m.hash}, overflow=${m.overflow}px, clientWidth=${m.clientWidth}`);
    }
  }

  results.consoleErrorsOk = consoleErrors.length === 0;
  const out = path.join(here, `r2-seguimiento-${phase}.json`);
  fs.writeFileSync(out, JSON.stringify(results, null, 2));
  for (const viewport of results.viewports) {
    const passed = viewport.checks.filter((c) => c.ok).length;
    console.log(`${phase} ${viewport.viewport}: ${passed}/${viewport.checks.length} comprobaciones OK`);
    for (const failure of viewport.failures) console.log(`  FALLO ${failure}`);
    for (const image of viewport.screenshots) console.log(`  PNG ${image}`);
  }
  console.log(`Resultados: ${out}`);
  if (results.viewports.some((v) => v.failures.length) || consoleErrors.length) process.exitCode = 1;
} finally {
  try {
    socket?.close();
  } catch {
    /* closed */
  }
  try {
    execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } catch {
    try {
      child.kill();
    } catch {
      /* closed */
    }
  }
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch {
    /* profile in use */
  }
}

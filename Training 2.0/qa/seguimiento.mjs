// DOM verification + screenshots for the UI3 lane. Uses the installed Edge/Chromium
// through CDP directly; no browser extension or extra dependency is required.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const baseUrl = process.env.SEGUIMIENTO_URL ?? "http://127.0.0.1:5273/";
const cdpPort = Number(process.env.SEGUIMIENTO_CDP_PORT ?? 5274);
const edgeCandidates = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
];
const browser = edgeCandidates.find((candidate) => fs.existsSync(candidate));
if (!browser) throw new Error("No se encontró Edge/Chrome con CDP");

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

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "t2-seguimiento-"));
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
    "--window-size=1440,900",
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
      // favicon.ico belongs to index.html, which is outside this lane's ownership.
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
  const select = (index, value) =>
    evaluate(`
      const nodes = document.querySelectorAll("#screen select");
      if (!nodes[${index}]) return false;
      nodes[${index}].value = ${JSON.stringify(value)};
      nodes[${index}].dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    `);
  const clickText = (needle) =>
    evaluate(`
      const node = [...document.querySelectorAll("button, summary")].find((item) => item.textContent.includes(${JSON.stringify(needle)}));
      if (!node) return false;
      node.click();
      return true;
    `);
  const clickPrefix = (needle) =>
    evaluate(`
      const node = [...document.querySelectorAll("button")].find((item) => item.textContent.trim().startsWith(${JSON.stringify(needle)}));
      if (!node) return false;
      node.click();
      return true;
    `);
  const goto = async (hash, heading) => {
    await evaluate(`location.hash = ${JSON.stringify("#" + hash)}; return location.hash;`);
    await waitFor(
      async () => (await metrics()).h1,
      (h1) => h1 === heading,
      `pantalla ${hash}`,
    );
    await sleep(80);
  };
  const waitText = (needle) =>
    waitFor(
      async () => (await metrics()).text,
      (text) => text.includes(needle),
      `texto ${needle}`,
    );
  const shot = async (name) => {
    const result = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const targetPath = path.join(here, name);
    fs.writeFileSync(targetPath, Buffer.from(result.data, "base64"));
    return targetPath;
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Page.navigate", { url: baseUrl + "#historial" });
  await waitFor(
    async () => (await metrics()).h1,
    (h1) => h1 === "Historial",
    "carga inicial",
  );

  const results = { baseUrl, browser, viewports: [], consoleErrors, ignoredConsoleErrors };
  const check = (viewport, name, ok, detail) => {
    viewport.checks.push({ name, ok: Boolean(ok), detail });
    if (!ok) viewport.failures.push(`${name}: ${detail}`);
  };

  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    const tag = `${width}x${height}`;
    const viewport = { viewport: tag, checks: [], failures: [], screenshots: [] };
    results.viewports.push(viewport);
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(120);

    // Cada viewport parte de unidades métricas para que las comprobaciones sean independientes.
    await goto("ajustes", "Ajustes");
    const activeUnitAtStart = await evaluate(`
      return document.querySelector(".st-segment-active")?.textContent ?? "";
    `);
    if (activeUnitAtStart !== "kg · cm") {
      await clickText("kg · cm");
      await sleep(80);
    }
    await goto("historial", "Historial");
    if ((await metrics()).text.includes("Serie de origen")) {
      await clickText("Volver al historial");
      await waitText("Abrir serie");
    }
    await select(0, "all");
    await select(1, "all");
    await sleep(80);
    let m = await metrics();
    check(viewport, "historial sin desborde horizontal", m.overflow <= 0, `overflow=${m.overflow}px`);
    check(viewport, "historial lista compartida", (m.text.match(/Abrir serie/g) ?? []).length >= 2, "menos de dos series");
    viewport.screenshots.push(await shot(`historial-${tag}.png`));

    await select(0, "dumbbell-floor-press");
    await select(1, "all");
    await sleep(100);
    await clickText("Abrir serie");
    await waitText("Serie de origen");
    m = await metrics();
    check(viewport, "detalle identifica la serie de origen", m.text.includes("demo-session-1"), "sin id de origen");
    check(viewport, "detalle conserva ejercicio y periodo", m.text.includes("Todo el periodo") && m.text.includes("Press de suelo"), "filtros perdidos");
    check(viewport, "detalle sin desborde", m.overflow <= 0, `overflow=${m.overflow}px`);
    viewport.screenshots.push(await shot(`historial-detalle-${tag}.png`));
    await clickText("Volver al historial");
    await waitText("Abrir serie");
    const filters = await evaluate(`
      const nodes = document.querySelectorAll("#screen select");
      return [nodes[0].value, nodes[1].value];
    `);
    check(viewport, "volver conserva filtros", filters[0] === "dumbbell-floor-press" && filters[1] === "all", JSON.stringify(filters));

    await goto("progreso", "Progreso");
    m = await metrics();
    check(viewport, "progreso 17,5 → 20 kg con 10 repeticiones", m.text.includes("17,5") && m.text.includes("20 kg") && (m.text.match(/10/g) ?? []).length >= 2, m.text.slice(0, 220));
    check(viewport, "progreso con fechas y origen", m.text.includes("09 nov") && m.text.includes("16 nov") && m.text.includes("Ver origen"), "faltan fechas o enlaces");
    check(viewport, "progreso sin desborde", m.overflow <= 0, `overflow=${m.overflow}px`);
    viewport.screenshots.push(await shot(`progreso-${tag}.png`));
    await clickPrefix("Ver origen");
    await waitText("Serie de origen");
    check(viewport, "enlace de origen abre historial", (await metrics()).hash === "#historial", "hash no cambió");
    await goto("progreso", "Progreso");
    check(viewport, "comparación conservada al volver", (await metrics()).text.includes("17,5"), "comparación perdida");

    await select(1, "early");
    await waitText("Sin registros en este periodo");
    m = await metrics();
    check(viewport, "estado vacío sin curva de ceros", (await evaluate(`return document.querySelectorAll(".st-bar").length`)) === 0 && m.text.includes("curva de ceros"), "aparece una barra");
    viewport.screenshots.push(await shot(`progreso-vacio-${tag}.png`));
    await select(1, "all");
    await waitText("17,5");

    await goto("medidas", "Antropometría");
    const selectedTab = await evaluate(`
      return document.querySelector('[role="tab"][aria-selected="true"]')?.dataset.tab ?? "";
    `);
    if (selectedTab !== "perimeters") {
      await clickText("Perímetros");
      await sleep(80);
    }
    m = await metrics();
    check(viewport, "cuatro pestañas", ["Perímetros", "Pliegues", "Anchuras", "Composición"].every((label) => m.text.includes(label)), "falta una pestaña");
    await clickText("Cadera");
    await waitText("Guía de Cadera pendiente de validación");
    await clickText("Cintura");
    await waitText("Guía revisada");
    m = await metrics();
    check(viewport, "guía de cintura revisada", m.text.includes("ombligo") && m.text.includes("F3/Navy"), "guía incompleta");
    const draft = await evaluate(`return document.querySelector("#st-measure-value")?.value`);
    check(viewport, "valor editable precargado", draft === "84,5", `valor=${draft}`);
    await evaluate(`
      const input = document.querySelector("#st-measure-value");
      input.value = "84,5";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return input.value;
    `);
    await clickText("Guardar valor");
    await waitText("Guardado:");
    m = await metrics();
    check(viewport, "comparación 86 → 84,5 con unidad y método", m.text.includes("86") && m.text.includes("84,5") && m.text.includes("F3/Navy") && m.text.includes("Misma unidad y método"), m.text.slice(0, 260));
    check(viewport, "antropometría sin desborde", m.overflow <= 0, `overflow=${m.overflow}px`);
    viewport.screenshots.push(await shot(`medidas-cintura-${tag}.png`));
    await clickText("Pliegues");
    await waitText("Pendiente de validación");
    check(viewport, "pliegues marcado pendiente", (await metrics()).text.includes("plicómetro"), "sin aviso pendiente");
    viewport.screenshots.push(await shot(`medidas-pendiente-${tag}.png`));

    await goto("ajustes", "Ajustes");
    m = await metrics();
    check(viewport, "unidades de demo", m.text.includes("Unidades de la demo") && m.text.includes("kg · cm"), "sin selector de unidades");
    await clickText("lb · in");
    await waitText("44,1");
    const activeUnit = await evaluate(`
      return document.querySelector(".st-segment-active")?.textContent ?? "";
    `);
    check(viewport, "cambio de unidades sin mutar datos", (await metrics()).text.includes("84,5 cm = 33,3 in") && activeUnit === "lb · in", `unidad activa=${activeUnit}`);
    await clickText("Coach (opcional)");
    await sleep(80);
    m = await metrics();
    check(viewport, "coach opcional y sin modelo", m.text.includes("No hay modelo conectado") && (await evaluate(`return document.querySelector(".st-coach").open`)), "coach no presentado como opcional");
    viewport.screenshots.push(await shot(`ajustes-${tag}.png`));

    for (const [hash, heading] of [
      ["inicio", "Inicio"],
      ["entrenar", "Entrenar"],
      ["rutinas", "Rutinas"],
      ["equipo", "Equipamiento"],
      ["historial", "Historial"],
      ["progreso", "Progreso"],
      ["medidas", "Antropometría"],
      ["ajustes", "Ajustes"],
    ]) {
      await goto(hash, heading);
      m = await metrics();
      check(viewport, `navegación ${hash} sin desborde`, m.overflow <= 0 && m.clientWidth <= width, `overflow=${m.overflow}px, clientWidth=${m.clientWidth}`);
    }
  }

  results.consoleErrorsOk = consoleErrors.length === 0;
  const out = path.join(here, "seguimiento-resultados.json");
  fs.writeFileSync(out, JSON.stringify(results, null, 2));
  for (const viewport of results.viewports) {
    console.log(`${viewport.viewport}: ${viewport.checks.filter((c) => c.ok).length}/${viewport.checks.length} comprobaciones OK; desbordes y capturas verificados`);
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

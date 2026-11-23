import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const phase = process.argv[2] === "before" ? "before" : "after";
const baseUrl = process.env.O2_URL ?? "http://127.0.0.1:5302/";
const cdpPort = Number(process.env.O2_CDP_PORT ?? 53000 + (process.pid % 1000));
const outDir = path.resolve(repo, ".tmp-verify/acabado-o2", phase);
const browsers = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
];
const browser = browsers.find((candidate) => fs.existsSync(candidate));
if (!browser) throw new Error("No se encontró Edge/Chromium con CDP");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(read, predicate, label, timeout = 12000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await read();
    if (predicate(last)) return last;
    await sleep(75);
  }
  throw new Error(`Tiempo de espera agotado (${label}): ${JSON.stringify(last)}`);
}
function assert(checks, failures, name, ok, detail = null) {
  checks.push({ name, ok: Boolean(ok), detail });
  if (!ok) failures.push({ name, detail });
}

fs.mkdirSync(outDir, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "t2-acabado-o2-"));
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
  { stdio: "ignore" },
);

let socket;
const checks = [];
const failures = [];
const consoleErrors = [];
const screenshots = [];
let result;
try {
  const version = await waitFor(
    async () => {
      try {
        return await fetch(`http://127.0.0.1:${cdpPort}/json/version`).then((response) => response.json());
      } catch {
        return null;
      }
    },
    (value) => Boolean(value?.webSocketDebuggerUrl),
    "CDP",
  );
  const targets = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((response) => response.json());
  const target = targets.find((item) => item.type === "page");
  if (!target) throw new Error("Sin objetivo de página en CDP");
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });

  let sequence = 0;
  const pending = new Map();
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
      if (!(entry.url ?? "").includes("favicon.ico")) consoleErrors.push(detail);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (body) => {
    const response = await send("Runtime.evaluate", {
      expression: `(function(){ ${body} })()`,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    }
    return response.result.value;
  };
  const key = async (keyName) => {
    const params = {
      key: keyName,
      code: keyName,
      windowsVirtualKeyCode: keyName === "Tab" ? 9 : 13,
      nativeVirtualKeyCode: keyName === "Tab" ? 9 : 13,
    };
    await send("Input.dispatchKeyEvent", { type: "keyDown", ...params });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...params });
  };
  const setViewport = async (width, height, mobile = false) => {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    });
    await send("Emulation.setTouchEmulationEnabled", mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
  };
  const goto = async (hash, marker) => {
    const stamp = marker ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await send("Page.navigate", { url: `${baseUrl}?o2=${stamp}#${hash}` });
    await waitFor(
      async () => evaluate(`return Boolean(document.querySelector('.training-shell')) && location.hash === ${JSON.stringify("#" + hash)};`),
      Boolean,
      `pantalla ${hash}`,
    );
    await sleep(250);
  };
  const clickTestid = async (testid) => {
    const clicked = await evaluate(`
      const node = document.querySelector('[data-testid="${testid}"]');
      if (!node) return false;
      node.click();
      return true;
    `);
    if (!clicked) throw new Error(`Control no encontrado: ${testid}`);
    await sleep(180);
  };
  const clickSelector = async (selector) => {
    const clicked = await evaluate(`
      const node = document.querySelector(${JSON.stringify(selector)});
      if (!node) return false;
      node.click();
      return true;
    `);
    if (!clicked) throw new Error(`Control no encontrado: ${selector}`);
    await sleep(180);
  };
  const setInput = async (selector, value) => {
    const updated = await evaluate(`
      const node = document.querySelector(${JSON.stringify(selector)});
      if (!node) return false;
      node.value = ${JSON.stringify(String(value))};
      node.dispatchEvent(new Event("input", { bubbles: true }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    `);
    if (!updated) throw new Error(`Input no encontrado: ${selector}`);
    await sleep(120);
  };
  const selectExercise = async (id) => {
    const selected = await evaluate(`
      const node = document.querySelector('[data-testid="exercise-select"]');
      const option = [...(node?.options ?? [])].find((item) => item.value === ${JSON.stringify(id)});
      if (!node || !option) return false;
      node.value = ${JSON.stringify(id)};
      node.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    `);
    if (!selected) throw new Error(`Ejercicio no encontrado en el selector: ${id}`);
    await sleep(250);
  };
  const metrics = () =>
    evaluate(`
      const root = document.documentElement;
      return {
        hash: location.hash,
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        overflow: root.scrollWidth - root.clientWidth,
        rows: document.querySelectorAll('[data-testid^="set-row-"]').length,
        progress: document.querySelector('[data-testid="progress-summary"]')?.textContent ?? "",
        mode: document.querySelector(".training-shell")?.dataset.mode ?? "",
        view: document.querySelector(".training-shell")?.dataset.view ?? "table",
        body: document.body.innerText,
      };
    `);
  const shot = async (name) => {
    await evaluate("window.scrollTo(0,0); return window.scrollY;");
    await sleep(120);
    const captured = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const file = path.join(outDir, name);
    fs.writeFileSync(file, Buffer.from(captured.data, "base64"));
    screenshots.push({ name, path: file, bytes: fs.statSync(file).size });
    return file;
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");

  const captures = [
    ["entrenar-1440x900.png", 1440, 900, false, "entrenar"],
    ["entrenar-390x844.png", 390, 844, true, "entrenar"],
    ["entrenar-320x720.png", 320, 720, true, "entrenar"],
    ["entrenar-1868x939.png", 1868, 939, false, "entrenar"],
    ["zen-1440x900.png", 1440, 900, false, "zen"],
    ["zen-390x844.png", 390, 844, true, "zen"],
  ];
  for (const [name, width, height, mobile, hash] of captures) {
    await setViewport(width, height, mobile);
    await goto(hash, `capture-${name}-${phase}`);
    await shot(name);
  }

  await setViewport(1440, 900, false);
  await goto("entrenar", "checks");
  const desktop = await metrics();
  assert(checks, failures, "Tres filas visibles en Entrenar", desktop.rows === 3, desktop.rows);
  assert(checks, failures, "Sin desborde horizontal a 1440", desktop.overflow <= 1, desktop.overflow);

  const legibility = await evaluate(`
    const parse = (value) => {
      const parts = String(value).match(/[\\d.]+/g)?.map(Number) ?? [0, 0, 0, 1];
      return { r: parts[0] ?? 0, g: parts[1] ?? 0, b: parts[2] ?? 0, a: parts[3] ?? 1 };
    };
    const composite = (top, bottom) => ({
      r: top.r * top.a + bottom.r * (1 - top.a),
      g: top.g * top.a + bottom.g * (1 - top.a),
      b: top.b * top.a + bottom.b * (1 - top.a),
      a: 1,
    });
    const background = (element) => {
      const layers = [];
      let node = element;
      while (node) {
        const color = parse(getComputedStyle(node).backgroundColor);
        if (color.a > 0) layers.unshift(color);
        if (color.a === 1) break;
        node = node.parentElement;
      }
      let color = layers.shift() ?? { r: 0, g: 0, b: 0, a: 1 };
      for (const layer of layers) color = composite(layer, color);
      return color;
    };
    const luminance = (color) => {
      const channels = [color.r, color.g, color.b].map((value) => {
        const scaled = value / 255;
        return scaled <= 0.03928 ? scaled / 12.92 : Math.pow((scaled + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    const contrast = (element) => {
      const bg = background(element);
      const fg = composite(parse(getComputedStyle(element).color), bg);
      const a = luminance(fg);
      const b = luminance(bg);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const size = (selector) => {
      const element = document.querySelector(selector);
      return element ? Number.parseFloat(getComputedStyle(element).fontSize) : null;
    };
    const chipsAbove = [...document.querySelectorAll(".set-cell, .side-field")]
      .filter((cell) => cell.querySelector(".suggestion-chip") && cell.querySelector(".numeric-input"))
      .every((cell) => {
        const chip = cell.querySelector(".suggestion-chip");
        const input = cell.querySelector(".numeric-input");
        return Boolean(chip.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
    let suggestionNode = document.querySelector(".suggestion-chip");
    let temporarySuggestion = false;
    if (!suggestionNode && document.querySelector(".set-cell")) {
      suggestionNode = document.createElement("span");
      suggestionNode.className = "suggestion-chip";
      suggestionNode.textContent = "demo";
      document.querySelector(".set-cell").append(suggestionNode);
      temporarySuggestion = true;
    }
    const units = [...document.querySelectorAll('.training-shell:not(.zen-shell) .unit-badge')];
    const output = {
      numeric: size(".numeric-input"),
      effort: size(".effort-option"),
      complete: size(".complete-button"),
      note: size(".field-note"),
      header: size(".sets-table thead th"),
      suggestionsAbove: chipsAbove,
      unitsVisible: units.length > 0 && units.every((node) => getComputedStyle(node).display !== "none" && node.textContent.trim()),
      contrast: [".unit-badge", ".field-note", ".effort-option", ".complete-button", ".participation-summary", ".effort-legend"]
        .map((selector) => {
          const element = document.querySelector(selector);
          return element ? { selector, ratio: Number(contrast(element).toFixed(2)) } : { selector, ratio: null };
        })
        .concat(suggestionNode ? [{ selector: ".suggestion-chip", ratio: Number(contrast(suggestionNode).toFixed(2)) }] : []),
    };
    if (temporarySuggestion) suggestionNode.remove();
    return output;
  `);
  assert(checks, failures, "Datos numéricos a 16 px", legibility.numeric >= 16, legibility.numeric);
  assert(checks, failures, "Control de esfuerzo a 16 px", legibility.effort >= 16, legibility.effort);
  assert(checks, failures, "Acción principal a 16 px", legibility.complete >= 16, legibility.complete);
  assert(checks, failures, "Texto secundario a 14 px", legibility.note >= 14 && legibility.header >= 14, [legibility.note, legibility.header]);
  assert(checks, failures, "Sugerencias encima del valor editable", legibility.suggestionsAbove, legibility.suggestionsAbove);
  assert(checks, failures, "Unidades visibles en la tabla", legibility.unitsVisible, legibility.unitsVisible);
  assert(
    checks,
    failures,
    "Contraste AA en textos clave",
    legibility.contrast.every((item) => item.ratio !== null && item.ratio >= 4.5),
    legibility.contrast,
  );

  await evaluate("document.body.focus(); return document.activeElement.tagName;");
  await key("Tab");
  await sleep(100);
  const focus = await evaluate(`
    const element = document.activeElement;
    const style = getComputedStyle(element);
    return { tag: element?.tagName ?? "", outline: style.outlineStyle, width: style.outlineWidth, shadow: style.boxShadow };
  `);
  assert(
    checks,
    failures,
    "Foco visible con teclado",
    Boolean(focus.tag && (focus.outline !== "none" || focus.shadow !== "none")),
    focus,
  );

  await key("Tab");
  let attempt = 0;
  while (attempt < 25 && !(await evaluate("return Boolean(document.activeElement?.closest('.training-shell'));"))) {
    await key("Tab");
    attempt += 1;
  }
  assert(checks, failures, "Tab alcanza los controles de la sesión", attempt < 25, attempt);

  const technique = await evaluate(`
    const media = document.querySelector('[data-testid="exercise-media"]');
    const image = media?.querySelector("img");
    const caption = media?.querySelector("figcaption")?.textContent ?? "";
    return {
      media: Boolean(media),
      exercise: media?.dataset.exercise ?? "",
      source: media?.dataset.source ?? "",
      loaded: Boolean(image?.complete && image.naturalWidth > 0),
      width: Number(image?.getAttribute("width") ?? 0),
      height: Number(image?.getAttribute("height") ?? 0),
      alt: image?.alt ?? "",
      gif: Boolean(document.querySelector('[data-testid="technique-demo"] img[src$=".gif"]')),
      caption,
      participation: document.querySelector('[data-testid="participation-summary"]')?.textContent ?? "",
      effort: document.querySelector('[data-testid="effort-legend"]')?.textContent ?? "",
      technique: document.querySelector(".technique-note")?.textContent ?? "",
    };
  `);
  assert(checks, failures, "Ficha con referencia local exacta", technique.media && technique.exercise === "dumbbell-floor-press", technique);
  assert(checks, failures, "Fotograma cargado y con dimensiones reservadas", technique.loaded && technique.width === 850 && technique.height === 567, technique);
  assert(checks, failures, "Texto alternativo y atribución presentes", Boolean(technique.alt) && technique.caption.includes("Unlicense"), technique);
  assert(checks, failures, "Sin GIF en la ficha", !technique.gif, technique.gif);
  assert(checks, failures, "Participación explícita", /Principal/.test(technique.participation) && /Secundaria/.test(technique.participation) && /Estabilización/.test(technique.participation), technique.participation);
  assert(checks, failures, "Esfuerzo por serie diferenciado", technique.effort.includes("No es intensidad por músculo"), technique.effort);
  assert(checks, failures, "Técnica escrita visible", technique.technique.length > 20, technique.technique);

  await setInput('input[data-role="weight"][data-set="1"]', "22.5");
  await setInput('input[data-role="reps"][data-set="1"]', "8");
  await clickSelector('[data-role="effort"][data-set="1"] [data-effort-value="near"]');
  const effortSelected = await evaluate(`
    return document.querySelector('[data-role="effort"][data-set="1"] [data-effort-value="near"]')?.getAttribute("aria-checked") === "true";
  `);
  assert(checks, failures, "Esfuerzo declarado por serie", effortSelected, effortSelected);
  await clickTestid("complete-1");
  let state = await metrics();
  assert(checks, failures, "Serie 1 registrada", state.progress.includes("1 de 3 registradas"), state.progress);
  await clickTestid("complete-1");
  state = await metrics();
  assert(checks, failures, "Corrección no duplica la serie", state.progress.includes("1 de 3 registradas"), state.progress);
  await clickTestid("skip-3");
  state = await metrics();
  assert(checks, failures, "Serie omitida reversible", state.progress.includes("1 omitidas"), state.progress);
  await clickTestid("recover-3");
  state = await metrics();
  assert(checks, failures, "Serie recuperada", !state.progress.includes("omitidas"), state.progress);
  await setInput('input[data-role="weight"][data-set="2"]', "");
  await clickTestid("complete-2");
  state = await metrics();
  assert(checks, failures, "Peso corporal registrado sin inventar carga", state.progress.includes("2 de 3 registradas"), state.progress);

  await selectExercise("pull-ups");
  const gap = await evaluate(`
    const node = document.querySelector('[data-testid="exercise-media-missing"]');
    return {
      missing: Boolean(node),
      exercise: node?.dataset.exercise ?? "",
      text: node?.textContent ?? "",
      rows: document.querySelectorAll('[data-testid^="set-row-"]').length,
      technique: document.querySelector(".technique-note")?.textContent ?? "",
    };
  `);
  assert(checks, failures, "Carencia declarada con ID y motivo", gap.missing && gap.exercise === "pull-ups" && gap.text.includes("0015"), gap);
  assert(checks, failures, "Formulario visible aunque falte imagen", gap.rows === 3 && gap.technique.length > 20, gap);

  await selectExercise("single-arm-dumbbell-row");
  const unilateral = await evaluate(`
    const left = document.querySelector('[data-testid="side-panel-1-left"]');
    const right = document.querySelector('[data-testid="side-panel-1-right"]');
    const row = document.querySelector('[data-testid="set-row-1"]');
    return {
      mode: document.querySelector(".training-shell")?.dataset.mode ?? "",
      leftLast: left?.dataset.lastAmount ?? "",
      rightLast: right?.dataset.lastAmount ?? "",
      active: row?.dataset.activeSide ?? "",
      panels: Boolean(left && right),
      recordCount: Number(row?.dataset.recordCount ?? 0),
      comparable: row?.dataset.comparable ?? "",
    };
  `);
  assert(checks, failures, "Modo unilateral declarado", unilateral.mode === "unilateral", unilateral);
  assert(checks, failures, "Últimos valores por lado independientes", unilateral.leftLast === "10" && unilateral.rightLast === "8", unilateral);
  assert(checks, failures, "Lado activo visible", Boolean(unilateral.active), unilateral);
  await clickTestid("complete-side-1-left");
  let sideState = await evaluate(`
    const row = document.querySelector('[data-testid="set-row-1"]');
    return { active: row?.dataset.activeSide ?? "", count: Number(row?.dataset.recordCount ?? 0) };
  `);
  assert(checks, failures, "Registro del lado izquierdo", sideState.count === 1, sideState);
  if (sideState.active !== "right") await clickTestid("unilateral-switch-side");
  await clickTestid("complete-side-1-right");
  sideState = await evaluate(`
    const row = document.querySelector('[data-testid="set-row-1"]');
    return { count: Number(row?.dataset.recordCount ?? 0), comparable: row?.dataset.comparable ?? "" };
  `);
  assert(checks, failures, "Par comparable tras ambos lados", sideState.count === 2 && sideState.comparable === "true", sideState);

  await selectExercise("isometric-side-plank");
  const sideMedia = await evaluate(`
    const media = document.querySelector('[data-testid="exercise-media"]');
    const image = media?.querySelector("img");
    return {
      exercise: media?.dataset.exercise ?? "",
      loaded: Boolean(image?.complete && image.naturalWidth > 0),
      alt: image?.alt ?? "",
      seconds: document.querySelector('[data-testid="side-panel-1-left"] [data-role="amount-note"]')?.textContent ?? "",
      leftLast: document.querySelector('[data-testid="side-panel-1-left"]')?.dataset.lastAmount ?? "",
      rightLast: document.querySelector('[data-testid="side-panel-1-right"]')?.dataset.lastAmount ?? "",
    };
  `);
  assert(checks, failures, "Plancha lateral usa referencia exacta", sideMedia.exercise === "isometric-side-plank" && sideMedia.loaded && Boolean(sideMedia.alt), sideMedia);
  assert(checks, failures, "Últimos segundos por lado independientes", sideMedia.leftLast === "30" && sideMedia.rightLast === "20", sideMedia);

  await setViewport(390, 844, true);
  await goto("entrenar", "mobile-checks");
  const mobile = await evaluate(`
    const controls = [...document.querySelectorAll('[data-testid^="set-row-"] .effort-option, [data-testid^="set-row-"] .complete-button, [data-testid^="set-row-"] .row-action')];
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      controls: controls.length,
      small: controls.filter((node) => node.getBoundingClientRect().height < 43.5).map((node) => node.textContent.trim()),
    };
  `);
  assert(checks, failures, "Sin desborde horizontal a 390", mobile.overflow <= 1, mobile.overflow);
  assert(checks, failures, "Controles táctiles de al menos 44 px", mobile.controls > 0 && mobile.small.length === 0, mobile);

  await setViewport(320, 720, true);
  await goto("entrenar", "touch-checks");
  const narrow = await metrics();
  assert(checks, failures, "Sin desborde horizontal a 320", narrow.overflow <= 1, narrow.overflow);

  await setViewport(1868, 939, false);
  await goto("entrenar", "wide-checks");
  const wide = await evaluate(`
    const rows = [...document.querySelectorAll('[data-testid^="set-row-"]')];
    const rest = document.querySelector('[data-testid="rest-panel"]') ?? document.querySelector(".rest-card");
    return {
      rows: rows.length,
      rowHeights: rows.map((node) => Math.round(node.getBoundingClientRect().height)),
      restTop: rest ? Math.round(rest.getBoundingClientRect().top) : null,
      innerHeight: window.innerHeight,
    };
  `);
  assert(checks, failures, "Tres filas y descanso visible a 1868x939", wide.rows === 3 && wide.restTop !== null && wide.restTop < wide.innerHeight, wide);

  await setViewport(1440, 900, false);
  await goto("zen", "zen-desktop-checks");
  const zenDesktop = await evaluate(`
    const active = document.querySelector(".zen-active-row")?.getBoundingClientRect();
    const recommendations = document.querySelector(".zen-recommendations")?.getBoundingClientRect();
    return {
      view: document.querySelector(".training-shell")?.dataset.view ?? "",
      right: Boolean(active && recommendations && recommendations.left >= active.right - 2),
      active: active ? { left: Math.round(active.left), right: Math.round(active.right) } : null,
      recommendations: recommendations ? { left: Math.round(recommendations.left), right: Math.round(recommendations.right) } : null,
    };
  `);
  assert(checks, failures, "ZEN activo en escritorio", zenDesktop.view === "zen", zenDesktop);
  assert(checks, failures, "Recomendaciones ZEN a la derecha en PC", zenDesktop.right, zenDesktop);
  await clickTestid("zen-exit");
  assert(checks, failures, "Salida de ZEN", (await metrics()).view === "table", await metrics());

  await setViewport(390, 844, true);
  await goto("zen", "zen-mobile-checks");
  const zenMobile = await evaluate(`
    const active = document.querySelector(".zen-active-row")?.getBoundingClientRect();
    const recommendations = document.querySelector(".zen-recommendations")?.getBoundingClientRect();
    return {
      below: Boolean(active && recommendations && recommendations.top >= active.bottom - 2),
      active: active ? { top: Math.round(active.top), bottom: Math.round(active.bottom) } : null,
      recommendations: recommendations ? { top: Math.round(recommendations.top), bottom: Math.round(recommendations.bottom) } : null,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  `);
  assert(checks, failures, "Recomendaciones ZEN debajo de la serie activa en móvil", zenMobile.below, zenMobile);
  assert(checks, failures, "Sin desborde horizontal en ZEN móvil", zenMobile.overflow <= 1, zenMobile.overflow);

  assert(checks, failures, "Sin errores de consola", consoleErrors.length === 0, consoleErrors);

  result = {
    phase,
    baseUrl,
    browser,
    generatedAt: new Date().toISOString(),
    checks,
    failures,
    consoleErrors,
    screenshots,
  };
  fs.writeFileSync(path.join(outDir, "resultados.json"), `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify({
    phase,
    checks: checks.length,
    passed: checks.length - failures.length,
    failures,
    screenshots,
    resultados: path.join(outDir, "resultados.json"),
  }, null, 2));
  if (failures.length) process.exitCode = 1;
} finally {
  try {
    socket?.close();
  } catch {}
  try {
    child.kill();
  } catch {}
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch {}
  if (!result && failures.length) {
    console.log(JSON.stringify({ phase, failures, consoleErrors }, null, 2));
    process.exitCode = 1;
  }
}

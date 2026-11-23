/**
 * Focal QA for the unilateral session lane.
 *
 * Serves no server: start `node preview.mjs 5291` from `Training 2.0/` first.
 * Produces six matched screenshots per viewport plus DOM measurements and
 * post-capture interaction checks (correction, skip, redraw:false, bilateral).
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, "u-shots");
const base = "http://127.0.0.1:5291/#entrenar";
const entry = "C:/Users/andyh/Documents/Projects/FreeBody/Old/fitness-ecosystem/node_modules/.pnpm/playwright-core@1.62.1/node_modules/playwright-core/index.mjs";
const browserPath = "C:/Users/andyh/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe";

await mkdir(shots, { recursive: true });
const probe = await fetch("http://127.0.0.1:5291/");
if (!probe.ok) throw new Error(`Preview no responde en 5291: HTTP ${probe.status}`);

const { chromium } = await import(pathToFileURL(entry).href);
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const report = {
  base,
  generatedAt: new Date().toISOString(),
  browser: "Playwright chromium (headless)",
  viewports: {},
  checks: {},
};

const measureExpression = `(() => {
  const q = (s) => document.querySelector(s);
  const rect = (n) => {
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
  };
  const panels = [...document.querySelectorAll('[data-role="side-panel"]')].map((p) => ({
    set: p.dataset.set,
    side: p.dataset.side,
    status: p.dataset.status,
    active: p.dataset.active,
    lastAmount: p.dataset.lastAmount,
    weight: p.querySelector('[data-role="weight"]')?.value ?? null,
    amount: p.querySelector('[data-role="amount"]')?.value ?? null,
    amountKind: p.querySelector('[data-role="amount"]')?.dataset.amountKind ?? null,
    effort: p.querySelector('[role="radio"][aria-checked="true"]')?.dataset.effortValue ?? null,
    label: p.querySelector('.side-label')?.textContent?.trim() ?? null,
    lastText: p.querySelector('[data-role="side-last"]')?.textContent?.trim() ?? null,
    rect: rect(p),
  }));
  const clocks = [...document.querySelectorAll('[data-timer]')].map((c) => ({
    channel: c.dataset.timer,
    label: c.parentElement?.querySelector('.clock-label')?.textContent?.trim() ?? null,
    value: c.textContent.trim(),
    running: c.dataset.running,
    rect: rect(c),
  }));
  const row = q('[data-testid="set-row-1"]') ?? q('[data-testid="zen-active"] [data-set]');
  const focus = document.activeElement;
  return {
    hash: location.hash,
    scrollY: Math.round(window.scrollY),
    mode: q('[data-testid="sets-table"]')?.dataset.mode ?? q('[data-testid="zen-shell"]')?.dataset.mode ?? null,
    view: q('[data-testid="zen-shell"]') ? "zen" : "tabla",
    exercise: q('[data-testid="exercise-select"]')?.selectedOptions[0]?.textContent?.trim() ?? null,
    context: q('.session-context')?.textContent?.trim() ?? null,
    progress: q('[data-testid="progress-summary"]')?.textContent?.trim() ?? null,
    activeSideText: q('[data-role="active-side"]')?.textContent?.trim() ?? q('.zen-set-counter')?.textContent?.trim() ?? null,
    announcement: q('[data-testid="announcement"]')?.textContent?.trim() ?? null,
    panels,
    clocks,
    row: row ? { testid: row.dataset.testid ?? null, dataset: { ...row.dataset }, rect: rect(row) } : null,
    pairBadge: q('[data-role="round-comparable"]')?.textContent?.trim() ?? null,
    otherSide: q('[data-role="zen-other-side"]')?.textContent?.trim() ?? null,
    focus: focus ? { tag: focus.tagName, focusKey: focus.dataset.focus ?? null, testid: focus.dataset.testid ?? null, value: focus.value ?? null } : null,
    overflow: {
      bodyScrollWidth: document.body.scrollWidth,
      bodyClientWidth: document.body.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      docClientWidth: document.documentElement.clientWidth,
    },
  };
})()`;

async function shot(page, vp, index, stage) {
  const name = `u-${vp}-${index}-${stage}.png`;
  const target = path.join(shots, name);
  await page.screenshot({ path: target, fullPage: false });
  return target;
}

async function runViewport(width, height) {
  const vp = `${width}x${height}`;
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (message.location()?.url?.includes("favicon.ico")) return;
    if (message.text().includes("Failed to load resource") && message.location()?.url === "") return;
    errors.push(`${message.text()} @ ${message.location()?.url || "unknown"}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && !response.url().includes("favicon.ico")) {
      errors.push(`HTTP ${response.status()} ${response.url()}`);
    }
  });
  const data = { viewport: vp, shots: [], stages: {} };
  const snap = async (index, stage, scrollTarget = null) => {
    if (scrollTarget === "top") {
      await page.evaluate(() => window.scrollTo(0, 0));
    } else if (scrollTarget) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          await page.locator(scrollTarget).scrollIntoViewIfNeeded();
          break;
        } catch (error) {
          if (attempt === 4) throw error;
          await page.waitForTimeout(150);
        }
      }
    }
    const measured = await page.evaluate(measureExpression);
    data.stages[stage] = measured;
    data.shots.push(await shot(page, vp, index, stage));
    return measured;
  };

  await page.goto(base, { waitUntil: "load" });
  await page.selectOption('[data-testid="exercise-select"]', "isometric-side-plank");
  await page.waitForSelector('[data-testid="unilateral-panel"]');
  await snap("01", "inicial", "top");

  await page.click('[data-testid="complete-side-1-left"]');
  await page.waitForFunction(() => {
    const p = document.querySelector('[data-role="side-panel"][data-set="1"][data-side="left"]');
    return p?.dataset.status === "recorded";
  });
  await snap("02", "izquierdo", '[data-testid="set-row-1"]');

  await page.waitForTimeout(1200);
  await snap("03", "pausa", '[data-testid="rest-panel"]');

  await page.click('[data-testid="complete-side-1-right"]');
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-timer="round"]');
    return c?.dataset.running === "true";
  });
  await snap("04", "derecho", '[data-testid="set-row-1"]');

  await page.waitForTimeout(1200);
  await snap("05", "descanso", '[data-testid="rest-panel"]');

  await page.click('[data-testid="zen-open"]');
  await page.waitForSelector('[data-testid="zen-shell"]');
  await snap("06", "zen", '[data-testid="rest-panel"]');

  const zenClock = await page.evaluate(() => ({
    round: document.querySelector('[data-timer="round"]')?.dataset.running,
    side: document.querySelector('[data-timer="side"]')?.dataset.running,
    work: document.querySelector('[data-timer="work"]')?.dataset.running,
    panels: document.querySelectorAll('[data-role="side-panel"]').length,
    activeSide: document.querySelector('[data-testid="zen-active"] [data-role="side-panel"]')?.dataset.side,
  }));

  await page.click('[data-testid="zen-exit"]');
  await page.waitForSelector('[data-testid="sets-table"]');
  const returnedFocus = await page.evaluate(() => ({
    focusKey: document.activeElement?.dataset.focus ?? null,
    value: document.activeElement?.value ?? null,
    side: document.activeElement?.dataset.side ?? null,
  }));

  await page.fill('[data-role="side-panel"][data-set="2"][data-side="left"] [data-role="amount"]', "33");
  await page.click('[data-testid="complete-side-2-left"]');
  await page.waitForFunction(() => document.querySelector('[data-role="side-panel"][data-set="2"][data-side="left"]')?.dataset.status === "recorded");
  await page.fill('[data-role="side-panel"][data-set="2"][data-side="left"] [data-role="amount"]', "34");
  await page.click('[data-testid="complete-side-2-left"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="announcement"]')?.textContent?.includes("corregido"));
  const correction = await page.evaluate(() => ({
    announcement: document.querySelector('[data-testid="announcement"]')?.textContent?.trim(),
    count: document.querySelector('[data-testid="set-row-2"] .unilateral-count')?.textContent?.trim(),
    leftAmount: document.querySelector('[data-role="side-panel"][data-set="2"][data-side="left"] [data-role="amount"]')?.value,
    rightStatus: document.querySelector('[data-role="side-panel"][data-set="2"][data-side="right"]')?.dataset.status,
    rightAmount: document.querySelector('[data-role="side-panel"][data-set="2"][data-side="right"] [data-role="amount"]')?.value,
  }));

  await page.click('[data-testid="skip-side-2-right"]');
  await page.waitForFunction(() => document.querySelector('[data-role="side-panel"][data-set="2"][data-side="right"]')?.dataset.status === "skipped");
  const skipped = await page.evaluate(() => ({
    leftStatus: document.querySelector('[data-role="side-panel"][data-set="2"][data-side="left"]')?.dataset.status,
    rightStatus: document.querySelector('[data-role="side-panel"][data-set="2"][data-side="right"]')?.dataset.status,
    pair: document.querySelector('[data-testid="set-row-2"] [data-role="round-comparable"]')?.textContent?.trim(),
    announcement: document.querySelector('[data-testid="announcement"]')?.textContent?.trim(),
  }));
  await page.click('[data-testid="recover-side-2-right"]');
  await page.waitForFunction(() => document.querySelector('[data-role="side-panel"][data-set="2"][data-side="right"]')?.dataset.status === "pending");
  const recovered = await page.evaluate(() => ({
    leftStatus: document.querySelector('[data-role="side-panel"][data-set="2"][data-side="left"]')?.dataset.status,
    rightStatus: document.querySelector('[data-role="side-panel"][data-set="2"][data-side="right"]')?.dataset.status,
  }));

  const noRedraw = await page.evaluate(() => {
    const input = document.querySelector('[data-testid="unilateral-side-pause-input"]');
    window.__uMarker = input;
    return { sameBefore: true };
  });
  await page.fill('[data-testid="unilateral-side-pause-input"]', "12");
  const noRedrawAfter = await page.evaluate(() => ({
    sameNode: document.querySelector('[data-testid="unilateral-side-pause-input"]') === window.__uMarker,
    note: document.querySelector('[data-testid="unilateral-side-pause-input"]')?.parentElement?.querySelector('[role="note"], .field-note')?.textContent?.trim() ?? null,
    announcement: document.querySelector('[data-testid="announcement"]')?.textContent?.trim(),
  }));

  await page.selectOption('[data-testid="exercise-select"]', "dumbbell-floor-press");
  await page.waitForFunction(() => document.querySelector('[data-testid="sets-table"]')?.dataset.mode === "single");
  const bilateral = await page.evaluate(() => ({
    mode: document.querySelector('[data-testid="sets-table"]')?.dataset.mode,
    sidePanels: document.querySelectorAll('[data-role="side-panel"]').length,
    rows: document.querySelectorAll('[data-testid="sets-table"] tbody tr').length,
    clocks: [...document.querySelectorAll('[data-timer]')].map((c) => c.dataset.timer),
    headers: [...document.querySelectorAll('[data-testid="sets-table"] thead th')].map((h) => h.textContent.trim()),
    context: document.querySelector(".session-context")?.textContent?.trim(),
  }));
  data.shots.push(await shot(page, vp, "07", "bilateral"));

  data.checks = {
    zenClock,
    returnedFocus,
    correction,
    skipped,
    recovered,
    noRedraw: { ...noRedraw, ...noRedrawAfter },
    bilateral,
    consoleErrors: errors,
  };
  await context.close();
  return data;
}

for (const [width, height] of [[390, 844], [1280, 720]]) {
  report.viewports[`${width}x${height}`] = await runViewport(width, height);
}

await writeFile(path.join(here, "u-medidas.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
await browser.close();
console.log(`QA OK · ${Object.values(report.viewports).flatMap((v) => v.shots).length} capturas · qa/u-medidas.json`);

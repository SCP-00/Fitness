import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect, type Page } from "@playwright/test";

/**
 * U2 · Shell e Inicio de producto.
 *
 * The approved Inicio is not a detached mockup: its dominant action opens the
 * real quick view, the secondary door opens the real ZEN logger, the gear card
 * points at the real inventory, and the three supporting cards read the real
 * log (empty states when there is nothing to show). This spec pins the round
 * trip, the one-session contract and the keyboard-folded rail.
 */

/** PNGs requested by the owner: real screenshots of both Inicio states. */
const SHOT_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../docs/qa-inicio-acciones",
);
mkdirSync(SHOT_DIR, { recursive: true });

async function finishOnboarding(page: Page): Promise<void> {
  await page.goto("/#/hoy");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Hipertrofia" }).click();
  await page.getByRole("button", { name: "Siguiente" }).click();
  await page.getByRole("button", { name: "60 minutos por sesión" }).click();
  await page.getByRole("button", { name: "Siguiente" }).click();
  await page.getByRole("button", { name: "Empezar a entrenar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

/** The first exercise may start on its warm-up ramp, not on the set form. */
async function openZenFromHome(page: Page): Promise<void> {
  await expect(page.getByTestId("home-zen")).toBeVisible();
  await page.getByTestId("home-zen").click();
  await expect(page).toHaveURL(/#\/sesion/);
  await expect(page.getByRole("button", { name: "Salir de ZEN" })).toBeVisible();
  await reachLogSet(page);
}

/** Pass the warm-up ramp once ZEN is already open. */
async function reachLogSet(page: Page): Promise<void> {
  const warmup = page.getByRole("button", { name: "Calentamiento hecho" });
  const logSet = page.locator('[data-testid="log-set"]');
  for (let step = 0; step < 8 && (await logSet.count()) === 0; step += 1) {
    if ((await warmup.count()) === 0) {
      await page.waitForTimeout(150);
      continue;
    }
    // At 390 px the fixed top bar can cover an in-flow button after scrolling.
    await warmup.evaluate((button: HTMLButtonElement) => button.click());
    await page.waitForTimeout(120);
  }
  await expect(logSet).toBeVisible();
}

/** The ZEN progress badge is the app's own count of working sets. */
async function loggedSets(page: Page): Promise<number> {
  const label = await page.locator(".zen-progress").getAttribute("aria-label");
  const match = label?.match(/^(\d+)\s*\/\s*(\d+)/);
  expect(label, `aria-label of the ZEN progress badge: ${label}`).toBeTruthy();
  return Number(match![1]);
}

interface LogSnapshot {
  sessions: Array<{
    id: string;
    setIds: string[];
    startedAt: string;
    completedAt: string | null;
  }>;
  sets: Array<{ id: string; exerciseId: string; timestamp: string; warmup: boolean }>;
}

/**
 * Read the app's own IndexedDB, not a UI proxy: a session and its `setIds` are
 * the contract two entry points must share. A second logger would show up as a
 * second session id or as a duplicated set id here, even if the badge looked
 * right.
 */
async function readLog(page: Page): Promise<LogSnapshot> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolveDb, rejectDb) => {
      const request = indexedDB.open("traininglab");
      request.onsuccess = () => resolveDb(request.result);
      request.onerror = () => rejectDb(request.error);
    });
    const readAll = (name: string): Promise<any[]> =>
      new Promise((resolveRows, rejectRows) => {
        const request = db.transaction(name, "readonly").objectStore(name).getAll();
        request.onsuccess = () => resolveRows(request.result as any[]);
        request.onerror = () => rejectRows(request.error);
      });
    const sessions = await readAll("sessions");
    const sets = await readAll("sets");
    db.close();
    return {
      sessions: sessions.map((row) => ({
        id: row.id,
        setIds: row.setIds ?? [],
        startedAt: row.startedAt,
        completedAt: row.completedAt ?? null,
      })),
      sets: sets.map((row) => ({
        id: row.id,
        exerciseId: row.exerciseId,
        timestamp: row.timestamp,
        warmup: row.warmup === true,
      })),
    };
  });
}

/** Warm-up ramp sets are real rows but never belong to a session's setIds. */
function workingSetIds(log: LogSnapshot): string[] {
  return log.sets.filter((set) => !set.warmup).map((set) => set.id);
}

/**
 * The owner's gate is six exercises, but a fresh 60-minute plan builds five.
 * Add exactly one through the app's own picker (the same verb a person uses),
 * so the visibility measurement is made against the requested fixture and not
 * against demo data in production.
 */
async function ensureSixExercises(page: Page): Promise<void> {
  let count = await page.locator(".exrow").count();
  while (count < 6) {
    // The topbar shortcut only exists below 900 px; the in-card opener is the
    // same sheet on a desktop viewport.
    const width = page.viewportSize()?.width ?? 390;
    const opener = width <= 900 ? "adjust-today-top" : "adjust-today";
    await page.getByTestId(opener).click();
    await page.getByTestId("adjust-add").click();
    await expect(page.getByTestId("exercise-picker")).toBeVisible();
    await page.locator(".exercise-picker-row:not(.is-in-use)").first().click();
    await expect(page.getByTestId("exercise-picker")).toBeHidden();
    count = await page.locator(".exrow").count();
  }
  expect(count, "the fixture must be exactly six exercises").toBe(6);
}

/** The actions must be inside the viewport, not merely attached to the DOM. */
async function expectActionsInViewport(
  page: Page,
  viewport: { width: number; height: number },
): Promise<void> {
  // A same-document hash navigation keeps the scroll position left by the
  // picker; a fresh load starts at the top. Measure that honest initial frame.
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const id of ["home-start", "home-zen"]) {
    const action = page.getByTestId(id);
    await expect(action).toBeVisible();
    const box = await action.boundingBox();
    expect(box, `${id} boundingBox at ${viewport.width}×${viewport.height}`).not.toBeNull();
    expect(
      box!.y,
      `${id} top at ${viewport.width}×${viewport.height}`,
    ).toBeGreaterThanOrEqual(0);
    expect(
      box!.y + box!.height,
      `${id} bottom at ${viewport.width}×${viewport.height}`,
    ).toBeLessThanOrEqual(viewport.height);
    expect(
      box!.x + box!.width,
      `${id} right edge at ${viewport.width}×${viewport.height}`,
    ).toBeLessThanOrEqual(viewport.width);
  }
}

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
];

/** The two Inicio doors whose session identity this spec compares. */
const DOORS = [
  ["home-start", /#\/entrenamiento/],
  ["home-zen", /#\/sesion/],
] as const;

/**
 * A reload restores the planner's five rows: hand-added rows are deliberately
 * in-memory (`addedRows` in the store), never demo data written to production.
 * Re-establish the requested six-exercise fixture through the app's own picker
 * *before* measuring, after every navigation and reload.
 */
async function measureSixExercises(
  page: Page,
  viewport: { width: number; height: number },
  state: "nuevo" | "en-curso",
  expectedSetIds: string[],
): Promise<void> {
  await page.setViewportSize(viewport);
  await page.goto("/#/hoy");
  await ensureSixExercises(page);
  await expect(page.locator(".exrow")).toHaveCount(6);
  await expectActionsInViewport(page, viewport);
  expect(workingSetIds(await readLog(page))).toEqual(expectedSetIds);
  await page.screenshot({
    path: resolve(
      SHOT_DIR,
      `inicio-${state}-${viewport.width}x${viewport.height}.png`,
    ),
  });
}

test("Inicio → ZEN → registrar serie → volver → reanudar sin duplicar", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 10, 16, 12));
  await finishOnboarding(page);

  // The approved furniture, with empty states instead of invented figures.
  await expect(page.getByTestId("home-session")).toBeVisible();
  await expect(page.getByTestId("home-gear")).toBeVisible();
  await expect(page.getByTestId("home-records")).toContainText(
    "Aún no hay récords. Registra tu primera serie.",
  );
  await expect(page.getByTestId("home-evolution")).toContainText(
    "Hacen falta dos días recientes con el mismo ejercicio y repeticiones para comparar.",
  );
  await expect(page.getByTestId("home-activity")).toContainText(
    "Todavía no hay sesiones registradas este mes.",
  );
  await expect(page.getByTestId("home-start")).toHaveText(
    "Iniciar entrenamiento",
  );
  await expect(page.getByTestId("home-zen")).toHaveText("Abrir en ZEN");
  // Daily exclusion is still an open contract: link, never fake persistence.
  await expect(
    page.getByTestId("home-gear").locator('a[href="#/ajustes"]'),
  ).toBeVisible();

  await openZenFromHome(page);
  const before = await loggedSets(page);
  await page.locator('[data-testid="log-set"]').click();
  await expect.poll(() => loggedSets(page)).toBe(before + 1);

  await page.getByRole("button", { name: "Salir de ZEN" }).click();
  await expect(page).toHaveURL(/#\/hoy/);
  await expect(page.getByTestId("home-start")).toHaveText(
    "Continuar entrenamiento",
  );
  await expect(page.getByTestId("home-records")).not.toContainText(
    "Aún no hay récords",
  );
  await expect(page.getByTestId("home-activity")).not.toContainText(
    "Todavía no hay sesiones",
  );

  // One session only: resuming must project the same set, never log another.
  await page.getByTestId("home-start").click();
  await expect(page).toHaveURL(/#\/entrenamiento/);
  await page.goto("/#/sesion");
  await expect(page.getByRole("button", { name: "Salir de ZEN" })).toBeVisible();
  await expect.poll(() => loggedSets(page)).toBe(before + 1);
  await page.reload();
  await expect.poll(() => loggedSets(page)).toBe(before + 1);
});

test("rail: plegado y desplegado con teclado conserva la ruta y el estado", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await finishOnboarding(page);
  await page.goto("/#/progreso");
  await expect(page.locator(".content")).toBeVisible();

  const rail = page.locator(".rail");
  const collapse = page.getByRole("button", { name: "Plegar navegación" });
  await expect(collapse).toBeVisible();
  await collapse.focus();
  await expect(collapse).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rail).toHaveAttribute("data-collapsed", "true");
  await expect(page).toHaveURL(/#\/progreso/);
  expect(
    await page.evaluate(() => localStorage.getItem("traininglab-rail-collapsed")),
  ).toBe("true");

  const expand = page.getByRole("button", { name: "Expandir navegación" });
  await expand.focus();
  await expect(expand).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rail).toHaveAttribute("data-collapsed", "false");
  await expect(page).toHaveURL(/#\/progreso/);
  expect(
    await page.evaluate(() => localStorage.getItem("traininglab-rail-collapsed")),
  ).toBe("false");

  await page.reload();
  await expect(rail).toHaveAttribute("data-collapsed", "false");
  await expect(page).toHaveURL(/#\/progreso/);
});

test("Inicio no desborda horizontalmente en escritorio ni en móvil", async ({
  page,
}) => {
  await finishOnboarding(page);
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/#/hoy");
    await expect(page.getByTestId("home-session")).toBeVisible();
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(
      widths.scroll,
      `documento a ${viewport.width} px: ${widths.scroll} > ${widths.client}`,
    ).toBeLessThanOrEqual(widths.client);
  }
});

test("las dos entradas son la misma sesión: id y setIds idénticos, sin duplicados", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 10, 16, 12));
  await finishOnboarding(page);

  const empty = await readLog(page);
  expect(empty.sessions).toHaveLength(0);
  expect(empty.sets).toHaveLength(0);

  // Opening the quick view is read-only: it must not create a session.
  await page.getByTestId("home-start").click();
  await expect(page).toHaveURL(/#\/entrenamiento/);
  await expect(page.locator(".ent-row").first()).toBeVisible();
  expect(await readLog(page)).toEqual(empty);

  // ZEN logs one set. An in-progress session *is* that set: TrainingLab writes
  // a TLSession (and its setIds) only when the day is closed. Do not invent one.
  await page.goto("/#/hoy");
  await page.getByTestId("home-zen").click();
  await expect(page).toHaveURL(/#\/sesion/);
  await reachLogSet(page);
  await page.locator('[data-testid="log-set"]').click();
  // The badge is optimistic; the IndexedDB write lands a tick later. Passing
  // the ramp logs warm-up rows too, so identity is the *working* set id.
  await expect.poll(async () => workingSetIds(await readLog(page)).length).toBe(1);
  const inProgress = await readLog(page);
  expect(inProgress.sessions).toHaveLength(0);
  expect(new Set(inProgress.sets.map((set) => set.id)).size).toBe(
    inProgress.sets.length,
  );
  const setId = workingSetIds(inProgress)[0]!;

  // Leave to Inicio, re-enter through each door and reload: one set, always.
  for (const [testId, hash] of DOORS) {
    await page.goto("/#/hoy");
    await expect(page.getByTestId(testId)).toBeVisible();
    await page.getByTestId(testId).click();
    await expect(page).toHaveURL(hash);
    expect(await readLog(page)).toEqual(inProgress);
    await page.reload();
    expect(await readLog(page)).toEqual(inProgress);
  }

  // Closing from Inicio derives the one session from that one set.
  await page.goto("/#/hoy");
  await page.getByRole("button", { name: "Terminar sesión" }).click();
  await expect.poll(async () => (await readLog(page)).sessions.length).toBe(1);
  const closed = await readLog(page);
  expect(workingSetIds(closed)).toHaveLength(1);
  expect(closed.sessions).toHaveLength(1);
  const session = closed.sessions[0]!;
  expect(session.setIds).toHaveLength(1);
  expect(new Set(session.setIds).size).toBe(1);
  expect(session.setIds).toEqual([setId]);

  // The same id and setIds survive both doors and a reload: no second session.
  for (const [testId, hash] of DOORS) {
    await page.goto("/#/hoy");
    await page.getByTestId(testId).click();
    await expect(page).toHaveURL(hash);
    expect(await readLog(page)).toEqual(closed);
    await page.reload();
    expect(await readLog(page)).toEqual(closed);
    expect((await readLog(page)).sessions[0]!.id).toBe(session.id);
    expect((await readLog(page)).sessions[0]!.setIds).toEqual(session.setIds);
  }
});

test("acciones visibles sin scroll con seis ejercicios: sesión nueva y en curso", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 10, 16, 12));
  await finishOnboarding(page);

  // (a) Sesión nueva: cero series, cero TLSession, seis ejercicios.
  const fresh = await readLog(page);
  expect(fresh.sets).toHaveLength(0);
  expect(fresh.sessions).toHaveLength(0);
  for (const viewport of VIEWPORTS) {
    await measureSixExercises(page, viewport, "nuevo", []);
  }
  for (const [testId, hash] of DOORS) {
    await page.goto("/#/hoy");
    await page.getByTestId(testId).click();
    await expect(page).toHaveURL(hash);
    expect(await readLog(page)).toEqual(fresh);
    await page.reload();
    expect(await readLog(page)).toEqual(fresh);
  }

  // One real set, saved through the app's own logger.
  await page.goto("/#/hoy");
  await openZenFromHome(page);
  await page.locator('[data-testid="log-set"]').click();
  await expect(page.getByTestId("zen-logged-set")).toHaveCount(1);
  await expect.poll(async () => workingSetIds(await readLog(page)).length).toBe(1);
  const inProgress = await readLog(page);
  expect(inProgress.sessions).toHaveLength(0);
  const setIds = workingSetIds(inProgress);
  expect(setIds).toHaveLength(1);
  expect(new Set(inProgress.sets.map((set) => set.id)).size).toBe(
    inProgress.sets.length,
  );

  // (b) Sesión en curso: la misma serie al salir, reentrar y recargar.
  for (const viewport of VIEWPORTS) {
    await measureSixExercises(page, viewport, "en-curso", setIds);
  }
  for (const [testId, hash] of DOORS) {
    await page.goto("/#/hoy");
    await page.getByTestId(testId).click();
    await expect(page).toHaveURL(hash);
    expect(await readLog(page)).toEqual(inProgress);
    await page.reload();
    expect(await readLog(page)).toEqual(inProgress);
  }

  // Closing turns that one set into one session with exactly one setId.
  await page.goto("/#/hoy");
  await page.getByRole("button", { name: "Terminar sesión" }).click();
  await expect.poll(async () => (await readLog(page)).sessions.length).toBe(1);
  const closed = await readLog(page);
  expect(closed.sessions).toHaveLength(1);
  expect(closed.sessions[0]!.setIds).toEqual(setIds);
  expect(new Set(closed.sessions[0]!.setIds).size).toBe(1);
});

import { expect, test, type Page } from "@playwright/test";

/**
 * U3 fixture: two compatible bench sessions, one different exercise id and an
 * empty seven-day window. Dates are local ISO strings on purpose: `localDayKey`
 * reads the browser's local calendar, and a trailing `Z` would make the fixture
 * depend on the runner's timezone.
 */

const LB_PER_KG = 2.2046226218488;

function displayLb(kg: number): string {
  const rounded = Math.round(kg * LB_PER_KG * 10) / 10;
  return `${rounded.toLocaleString("en-US", {
    maximumFractionDigits: 1,
  })} lb`;
}

async function completeOnboarding(page: Page): Promise<void> {
  for (const name of [
    "Hipertrofia",
    "Siguiente",
    "60 minutos por sesión",
    "Siguiente",
    "Empezar a entrenar",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
  }
}

async function seedFixture(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("traininglab");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const sets = [
      {
        id: "u3-set-banca-old-a",
        exerciseId: "barbell-bench-press",
        dayId: "u3-day-old",
        timestamp: "2026-11-02T12:00:00",
        weight: 60,
        reps: 8,
      },
      {
        id: "u3-set-banca-old-b",
        exerciseId: "barbell-bench-press",
        dayId: "u3-day-old",
        timestamp: "2026-11-02T12:10:00",
        weight: 60,
        reps: 8,
      },
      {
        id: "u3-set-banca-new-warmup",
        exerciseId: "barbell-bench-press",
        dayId: "u3-day-new",
        timestamp: "2026-11-12T12:00:00",
        weight: 40,
        reps: 8,
        warmup: true,
      },
      {
        id: "u3-set-banca-new-a",
        exerciseId: "barbell-bench-press",
        dayId: "u3-day-new",
        timestamp: "2026-11-12T12:10:00",
        weight: 62.5,
        reps: 8,
      },
      {
        id: "u3-set-banca-new-b",
        exerciseId: "barbell-bench-press",
        dayId: "u3-day-new",
        timestamp: "2026-11-12T12:20:00",
        weight: 62.5,
        reps: 8,
      },
      {
        id: "u3-set-variant",
        exerciseId: "dumbbell-bench-press",
        dayId: "u3-day-variant",
        timestamp: "2026-11-07T12:00:00",
        weight: 22.5,
        reps: 10,
      },
    ];

    const sessions = [
      {
        id: "u3-session-banca-old",
        dayId: "u3-day-old",
        startedAt: "2026-11-02T12:00:00",
        completedAt: "2026-11-02T12:20:00",
        setIds: ["u3-set-banca-old-a", "u3-set-banca-old-b"],
        title: "Banca · sesión inicial",
      },
      {
        id: "u3-session-banca-new",
        dayId: "u3-day-new",
        startedAt: "2026-11-12T12:00:00",
        completedAt: "2026-11-12T12:25:00",
        setIds: [
          "u3-set-banca-new-warmup",
          "u3-set-banca-new-a",
          "u3-set-banca-new-b",
        ],
        title: "Banca · sesión comparable",
      },
      {
        id: "u3-session-variant",
        dayId: "u3-day-variant",
        startedAt: "2026-11-07T12:00:00",
        completedAt: "2026-11-07T12:08:00",
        setIds: ["u3-set-variant"],
        title: "Variante incompatible",
      },
    ];

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["sets", "sessions"], "readwrite");
      for (const set of sets) tx.objectStore("sets").add(set);
      for (const session of sessions) tx.objectStore("sessions").add(session);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
}

async function runU3Journey(page: Page): Promise<void> {
  await page.clock.setFixedTime(new Date(2026, 10, 22, 12));
  await page.goto("/#/hoy");
  await completeOnboarding(page);
  await seedFixture(page);
  await page.reload();
  await page.goto("/#/progreso");

  const perf = page.getByRole("region", { name: "Rendimiento" });
  await expect(perf).toBeVisible();
  const exercise = perf.getByRole("combobox", { name: "Ejercicio mostrado" });
  await expect(exercise).toHaveValue("barbell-bench-press");
  expect((await exercise.boundingBox())?.height).toBeLessThanOrEqual(60);
  await exercise.selectOption("dumbbell-bench-press");
  await expect(exercise).toHaveValue("dumbbell-bench-press");
  await exercise.selectOption("barbell-bench-press");
  await expect(page.locator('a[href="#/sesion"]')).toHaveCount(0);

  // Only the two sessions of the same exerciseId and the same rep count are
  // plotted. The warm-up of the newer session never becomes the best set.
  const rows = perf.getByTestId("u3-performance-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("2026-11-02");
  await expect(rows.first()).toContainText("60 kg");
  await expect(rows.first()).toContainText("8 repeticiones");
  await expect(rows.first()).toContainText("u3-set-banca-old-a");
  await expect(rows.first()).toContainText("u3-session-banca-old");
  await expect(rows.last()).toContainText("2026-11-12");
  await expect(rows.last()).toContainText("62.5 kg");
  await expect(rows.last()).toContainText("60 kg × 8");
  await expect(rows.last()).toContainText("u3-set-banca-new-a");
  await expect(rows.last()).toContainText("u3-session-banca-new");
  await expect(perf.getByTestId("u3-performance-conclusion")).toContainText(
    "60 kg → 62.5 kg × 8 repeticiones",
  );

  // A different exerciseId is a different variant, never a point on the line.
  const incompatible = perf.getByTestId("u3-performance-incompatible");
  await expect(incompatible).toBeVisible();
  await expect(incompatible).toContainText("No comparable");
  await expect(incompatible).toContainText("dumbbell-bench-press");
  await expect(incompatible).toContainText("u3-set-variant");

  // Every plotted point opens the session that produced it, with all of its
  // real sets (including the warm-up that was excluded from the comparison).
  await rows.last().getByRole("button", { name: "Ver origen" }).click();
  const detail = perf.getByTestId("u3-session-detail");
  await expect(detail).toContainText("u3-session-banca-new");
  await expect(detail.getByTestId("u3-detail-set")).toHaveCount(3);
  await expect(detail).toContainText("Calentamiento");
  await expect(detail).toContainText("u3-set-banca-new-warmup");
  await perf.getByRole("button", { name: "Volver al resumen" }).click();
  await expect(perf.getByTestId("u3-performance-row")).toHaveCount(2);

  // Activity separates trained days from days without a record.
  const activity = page.getByRole("region", { name: "Actividad" });
  const activityList = activity.getByTestId("u3-activity-list");
  await expect(activityList).toContainText("2026-11-12: Entrenado");
  await expect(activityList).toContainText("2026-11-15: Sin registro");

  // The same page keeps the measurements and the archive reachable.
  await expect(page.getByRole("region", { name: "Peso corporal" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Medir cintura" })).toBeVisible();

  // An empty period says so; it does not draw a zero line.
  await page.getByRole("button", { name: "7 d", exact: true }).click();
  await expect(perf.getByTestId("u3-performance-empty")).toBeVisible();
  await expect(perf.getByTestId("u3-performance-row")).toHaveCount(0);
  await expect(activity.getByTestId("u3-activity-empty")).toBeVisible();
  await page.getByRole("button", { name: "30 d", exact: true }).click();
  await expect(perf.getByTestId("u3-performance-row")).toHaveCount(2);

  // Storage stays kg; switching the display unit converts every label,
  // including the KPI strip that used to print a hard-coded "kg".
  await page.goto("/#/ajustes");
  await page.getByText("Objetivo y preferencias", { exact: true }).waitFor();
  // The section is a <details open={false}>: a React re-render folds it again,
  // so use the button's real DOM click instead of fighting the disclosure.
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find(
      (node) => node.textContent?.trim() === "lb (USA)",
    );
    if (!button) throw new Error("No aparece el botón lb (USA)");
    button.click();
  });
  await page.goto("/#/progreso");
  const lbRows = page
    .getByRole("region", { name: "Rendimiento" })
    .getByTestId("u3-performance-row");
  await expect(lbRows.first()).toContainText(displayLb(60));
  await expect(lbRows.last()).toContainText(displayLb(62.5));
  await expect(lbRows.last()).toContainText(displayLb(60));
  await expect(page.getByTestId("u3-kpis")).toContainText(displayLb(2185));
}

test("U3 · Progreso con origen verificable, variante incompatible y periodo vacío", async ({
  page,
}) => {
  await runU3Journey(page);
});

test("U3 · el mismo recorrido cabe en escritorio sin recorte", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await runU3Journey(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
});

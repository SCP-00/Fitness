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

/** Two sessions with the same load and reps: the honest verdict is "Sin cambio". */
async function seedEqualLoadFixture(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("traininglab");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const sets = [
      {
        id: "u3-equal-old",
        exerciseId: "barbell-bench-press",
        dayId: "u3-equal-day-old",
        timestamp: "2026-11-02T12:00:00",
        weight: 60,
        reps: 8,
      },
      {
        id: "u3-equal-new",
        exerciseId: "barbell-bench-press",
        dayId: "u3-equal-day-new",
        timestamp: "2026-11-12T12:00:00",
        weight: 60,
        reps: 8,
      },
    ];
    const sessions = [
      {
        id: "u3-equal-session-old",
        dayId: "u3-equal-day-old",
        startedAt: "2026-11-02T12:00:00",
        completedAt: "2026-11-02T12:10:00",
        setIds: ["u3-equal-old"],
        title: "Banca · primera lectura",
      },
      {
        id: "u3-equal-session-new",
        dayId: "u3-equal-day-new",
        startedAt: "2026-11-12T12:00:00",
        completedAt: "2026-11-12T12:10:00",
        setIds: ["u3-equal-new"],
        title: "Banca · misma carga",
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

  // Phone: the answer must be on the first screen, not 1 300 px below it.
  const phone = await page.evaluate(() => window.innerWidth <= 899);
  if (phone) {
    await page.evaluate(() => window.scrollTo(0, 0));
    const first = perf.getByTestId("u3-performance-row").first();
    await expect(first).toBeVisible();
    const box = await first.boundingBox();
    expect(box, "primera comparación visible sin desplazarse").not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      390,
    );
  }

  const exercise = perf.getByRole("combobox", { name: "Ejercicio mostrado" });
  await expect(exercise).toHaveValue("barbell-bench-press");
  expect((await exercise.boundingBox())?.height).toBeLessThanOrEqual(60);
  await exercise.selectOption("dumbbell-bench-press");
  await expect(exercise).toHaveValue("dumbbell-bench-press");
  // A lone reading is a first observation: no delta, no stability claim.
  const singleReading = perf.getByTestId("u3-performance-conclusion");
  await expect(singleReading).toContainText("Primera lectura");
  await expect(singleReading).not.toContainText("estable");
  await expect(singleReading).not.toContainText("Sin cambio");
  await exercise.selectOption("barbell-bench-press");
  await expect(page.locator('a[href="#/sesion"]')).toHaveCount(0);

  // Only the two sessions of the same exerciseId and the same rep count are
  // plotted. The warm-up of the newer session never becomes the best set.
  const rows = perf.getByTestId("u3-performance-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("2026-11-02");
  await expect(rows.first()).toContainText("60 kg");
  await expect(rows.first()).toContainText("8 repeticiones");
  await expect(rows.first().getByTestId("u3-performance-source")).toHaveAttribute(
    "data-set-id",
    "u3-set-banca-old-a",
  );
  await expect(rows.first().getByTestId("u3-performance-source")).toHaveAttribute(
    "data-session-id",
    "u3-session-banca-old",
  );
  await expect(rows.last()).toContainText("2026-11-12");
  await expect(rows.last()).toContainText("62.5 kg");
  await expect(rows.last()).toContainText("60 kg × 8");
  await expect(rows.last().getByTestId("u3-performance-source")).toHaveAttribute(
    "data-set-id",
    "u3-set-banca-new-a",
  );
  await expect(rows.last().getByTestId("u3-performance-source")).toHaveAttribute(
    "data-session-id",
    "u3-session-banca-new",
  );
  await expect(perf.getByTestId("u3-performance-conclusion")).toContainText(
    "60 kg → 62.5 kg × 8 repeticiones",
  );

  // The summary reads as a human story; the technical ids are evidence and
  // belong only to the origin detail opened below.
  await expect(perf.getByText("exerciseId")).toHaveCount(0);
  for (const row of await rows.all()) {
    expect(await row.innerText()).not.toMatch(/u3-(?:set|session)-/);
  }

  // A different exerciseId is a different variant, never a point on the line.
  const incompatible = perf.getByTestId("u3-performance-incompatible");
  await expect(incompatible).toBeVisible();
  await expect(incompatible).toContainText("No comparable");
  const variant = incompatible.locator("li").first();
  await expect(variant).toHaveAttribute("data-exercise-id", "dumbbell-bench-press");
  await expect(variant).toHaveAttribute("data-set-id", "u3-set-variant");
  expect(await incompatible.innerText()).not.toMatch(
    /u3-(?:set|session)-|dumbbell-bench-press/,
  );

  // Every plotted point opens the session that produced it, with all of its
  // real sets (including the warm-up that was excluded from the comparison).
  const originRow = rows.last();
  const originSetId = await originRow
    .getByTestId("u3-performance-source")
    .getAttribute("data-set-id");
  expect(originSetId).toBe("u3-set-banca-new-a");
  const origin = originRow.getByRole("button", { name: "Ver origen" });
  await origin.focus();
  await page.keyboard.press("Enter");
  const detail = perf.getByTestId("u3-session-detail");
  await expect(detail).toBeFocused();
  await expect(detail).toContainText("u3-session-banca-new");
  await expect(detail.getByTestId("u3-detail-set")).toHaveCount(3);
  await expect(detail).toContainText("Calentamiento");
  await expect(detail).toContainText("u3-set-banca-new-warmup");
  await page.keyboard.press("Tab");
  await expect(perf.getByRole("button", { name: "Volver al resumen" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(origin).toBeFocused();
  const focusedSetId = await page.evaluate(
    () =>
      document.activeElement
        ?.closest("tr")
        ?.querySelector('[data-testid="u3-performance-source"]')
        ?.getAttribute("data-set-id") ?? null,
  );
  expect(focusedSetId).toBe(originSetId);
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
  if (phone) {
    await page.evaluate(() => window.scrollTo(0, 0));
    const emptyBox = await perf.getByTestId("u3-performance-empty").boundingBox();
    expect(emptyBox, "mensaje de periodo vacío visible sin desplazarse").not.toBeNull();
    expect(emptyBox!.y).toBeGreaterThanOrEqual(0);
    expect(emptyBox!.y + emptyBox!.height).toBeLessThanOrEqual(844);
  }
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

  // The phone-only ordering must not leak into the desktop document order.
  await page.evaluate(() => window.scrollTo(0, 0));
  const [perfBox, waistBox] = await Promise.all([
    page.getByRole("region", { name: "Rendimiento" }).boundingBox(),
    page.getByRole("region", { name: "Peso corporal" }).boundingBox(),
  ]);
  expect(waistBox).not.toBeNull();
  expect(perfBox).not.toBeNull();
  expect(waistBox!.y).toBeLessThan(perfBox!.y);
});

test("U3 · móvil · el estado vacío sin datos también está en la primera pantalla", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 10, 22, 12));
  await page.goto("/#/hoy");
  await completeOnboarding(page);
  await page.goto("/#/progreso");
  await page.evaluate(() => window.scrollTo(0, 0));

  const empty = page.getByText("Todavía no hay nada registrado", {
    exact: true,
  });
  await expect(empty).toBeVisible();
  const box = await empty.boundingBox();
  expect(box, "estado vacío visible sin desplazarse").not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("U3 · móvil · demo de ocho semanas: Ver origen → volver conserva ejercicio y periodo", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date(2026, 10, 16, 12));
  await page.goto("/#/hoy");
  await completeOnboarding(page);
  await page.goto("/#/ajustes");

  const demo = page.locator("details").filter({
    has: page.getByRole("heading", { name: "Datos de ejemplo", exact: true }),
  });
  if (!(await demo.evaluate((n) => (n as HTMLDetailsElement).open))) {
    await demo.locator("summary").evaluate((n: HTMLElement) => n.click());
  }
  await demo.getByTestId("load-demo").getByRole("button").click();

  await page.goto("/#/progreso");
  const period = page.getByRole("button", { name: "90 d", exact: true });
  await period.click();
  await expect(period).toHaveAttribute("aria-pressed", "true");

  const perf = page.getByRole("region", { name: "Rendimiento" });
  await expect(perf).toBeVisible();
  const exercise = perf.getByRole("combobox", { name: "Ejercicio mostrado" });
  const options = await exercise
    .locator("option")
    .evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLOptionElement).value),
    );
  expect(options.length).toBeGreaterThan(1);
  const initial = await exercise.inputValue();
  const chosen = options.find((id) => id !== initial)!;
  await exercise.selectOption(chosen);
  await expect(exercise).toHaveValue(chosen);
  const weight = page.getByRole("region", { name: "Peso corporal" });
  await expect(weight).toBeAttached();
  const performancePrecedesWeight = () =>
    weight.evaluate((node) => {
      const performance = document.querySelector('[aria-labelledby="u3-performance-title"]');
      return performance !== null &&
        (performance.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    });
  await expect.poll(performancePrecedesWeight).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(performancePrecedesWeight).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(performancePrecedesWeight).toBe(true);
  await expect(exercise).toHaveValue(chosen);

  // The answer sits above the table: load, reps and dates in one reading.
  const conclusion = perf.getByTestId("u3-performance-conclusion");
  await expect(conclusion).toBeVisible();
  const summaryText = (await conclusion.innerText()).trim();
  expect(summaryText, "el resumen nombra carga y repeticiones").toMatch(
    /(?:kg|lb).*repeticiones/,
  );
  expect(summaryText, "el resumen nombra las fechas comparadas").toMatch(
    /\d{4}-\d{2}-\d{2}/,
  );
  expect(summaryText).toMatch(/(?:Primera lectura|Sin cambio|[+−]\d)/);

  const originRow = perf
    .getByTestId("u3-performance-row")
    .filter({ has: page.getByRole("button", { name: "Ver origen" }) })
    .first();

  const measureAt = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(conclusion).toBeVisible();
    await expect(originRow).toBeVisible();
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(metrics.innerWidth).toBe(width);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    const summaryBox = await conclusion.boundingBox();
    const rowBox = await originRow.boundingBox();
    expect(summaryBox, "resumen medible").not.toBeNull();
    expect(rowBox, "primera comparación medible").not.toBeNull();
    if (width <= 899) {
      expect(summaryBox!.y).toBeGreaterThanOrEqual(0);
      expect(summaryBox!.y + summaryBox!.height).toBeLessThanOrEqual(height);
      expect(rowBox!.y).toBeGreaterThanOrEqual(0);
      expect(rowBox!.y + rowBox!.height).toBeLessThanOrEqual(height);
    }
    return {
      ...metrics,
      summaryY: summaryBox!.y,
      summaryBottom: summaryBox!.y + summaryBox!.height,
      rowY: rowBox!.y,
      rowBottom: rowBox!.y + rowBox!.height,
    };
  };

  const roundTrip = async () => {
    const sourceId = await originRow
      .getByTestId("u3-performance-source")
      .getAttribute("data-set-id");
    expect(sourceId).not.toBeNull();
    await originRow.getByRole("button", { name: "Ver origen" }).click();
    await expect(perf.getByTestId("u3-session-detail")).toBeVisible();
    const back = perf.getByRole("button", { name: "Volver al resumen" });
    await expect(back).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() => back.evaluate((button) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return document.elementFromPoint(x + width / 2, y + height / 2) === button;
      }))
      .toBe(true);
    await back.click();
    await expect(exercise).toHaveValue(chosen);
    await expect(period).toHaveAttribute("aria-pressed", "true");
    await expect(originRow.getByRole("button", { name: "Ver origen" })).toBeFocused();
    const focused = await page.evaluate(() => ({
      testId: document.activeElement?.closest("tr")?.getAttribute("data-testid") ?? null,
      sourceId:
        document.activeElement
          ?.closest("tr")
          ?.querySelector('[data-testid="u3-performance-source"]')
          ?.getAttribute("data-set-id") ?? null,
    }));
    expect(focused.testId).toBe("u3-performance-row");
    expect(focused.sourceId).toBe(sourceId);
  };

  const narrow = await measureAt(320, 844);
  expect(narrow.scrollWidth).toBe(320);
  await roundTrip();

  const phone = await measureAt(390, 844);
  expect(phone.scrollWidth).toBe(390);
  await roundTrip();

  const activity = page.getByRole("region", { name: "Actividad" });
  await expect(activity.getByTestId("u3-activity-list").locator("li")).toHaveCount(90);

  // The same 90-day demo journey must stay intact and unclipped on desktop.
  const desktop = await measureAt(1440, 900);
  expect(desktop.scrollWidth).toBeLessThanOrEqual(1440);
  await roundTrip();
});

test("U3 · dos lecturas iguales dicen Sin cambio, sin inferir estabilidad", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 10, 16, 12));
  await page.goto("/#/hoy");
  await completeOnboarding(page);
  await seedEqualLoadFixture(page);
  await page.reload();
  await page.goto("/#/progreso");

  const perf = page.getByRole("region", { name: "Rendimiento" });
  await expect(perf.getByTestId("u3-performance-row")).toHaveCount(2);
  const conclusion = perf.getByTestId("u3-performance-conclusion");
  await expect(conclusion).toContainText("Sin cambio");
  await expect(conclusion).not.toContainText("estable");
  await expect(conclusion).not.toContainText("+0");
  await expect(conclusion).toContainText("2026-11-02 → 2026-11-12");
});

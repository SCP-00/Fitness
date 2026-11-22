import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * U4.1 — Rutinas y Equipo in a real browser.
 *
 * Two contracts are pinned here:
 *
 *   1. The routine screen ties a day, a routine and its exercise cards together,
 *      but never claims that a routine is *stored* on a day: the app has no
 *      `routineId` on a week override, so the selection is explicitly a preview.
 *      «Usar hoy» is the only write, and it goes through the store's own verb.
 *   2. Gear edits are staged. A draft is visible in the planner's own before/
 *      after count, but nothing reaches IndexedDB until «Guardar»; deleting asks
 *      first. The daily «not available today» switch is intentionally absent —
 *      it belongs to the Sol/D2 contract, not to this inventory.
 *
 * Everything is asserted through text, test ids or ARIA state the app already
 * publishes; no internal store is read.
 */

const MONDAY_NOON = new Date(2026, 10, 16, 12, 0, 0);

async function passOnboarding(page: Page): Promise<void> {
  await page.goto("/#/hoy");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.getByRole("button", { name: "Hipertrofia" }).click();
  await page.getByRole("button", { name: "Siguiente" }).click();
  await page.getByRole("button", { name: "60 minutos por sesión" }).click();
  await page.getByRole("button", { name: "Siguiente" }).click();
  await page.getByRole("button", { name: "Empezar a entrenar" }).click();
  await expect(dialog).toBeHidden();
}

/** The outer Ajustes section; the inventory panel is nested inside it. */
function gearSection(page: Page): Locator {
  return page
    .locator("details")
    .filter({
      has: page.getByRole("heading", { name: "Mi equipamiento", exact: true }),
    })
    .first();
}

async function openGear(page: Page): Promise<Locator> {
  const section = gearSection(page);
  await expect(section).toBeVisible();
  if (!(await section.evaluate((node) => (node as HTMLDetailsElement).open))) {
    await section.locator("summary").first().click();
  }
  await expect(section.getByTestId("gear-add")).toBeVisible();
  return section;
}

function ownedRows(page: Page): Locator {
  return page.locator('[data-testid^="gear-item-"]');
}

function availableCount(text: string | null): number {
  const match = text?.match(/(\d+)\s+de\s+(\d+)\s+ejercicios disponibles/);
  expect(match, `Available-exercise badge: ${text}`).toBeTruthy();
  return Number(match![1]);
}

test("Rutinas: día, rutina y ejercicios coherentes sin asignación persistida", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(MONDAY_NOON);
  await passOnboarding(page);
  await page.goto("/#/rutinas");

  const picker = page.getByTestId("routine-week-picker");
  await expect(picker).toBeVisible();
  const days = picker.locator('[data-testid^="routine-day-"]');
  await expect(days).toHaveCount(7);
  await expect(picker).toContainText(
    "La selección es una vista previa: no guarda una rutina por día.",
  );

  // The empty shelf's own verb copies today's real prescription into a routine.
  await page
    .getByRole("button", { name: "Guardar el entrenamiento de hoy" })
    .click();
  await page.getByTestId("routine-name").fill("Rutina Alfa");
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page.getByTestId("routine-name")).toHaveCount(0);

  // A second routine makes the day ↔ routine selection observable. Saving
  // already opened the routine sheet, so Duplicate is one click away.
  await page.getByRole("button", { name: "Duplicar" }).click();
  await page.getByRole("button", { name: "Cerrar" }).click();
  const routines = picker.locator('[data-testid^="routine-select-"]');
  await expect(routines).toHaveCount(2);

  await days.nth(0).click();
  const detail = picker.getByTestId("routine-selection-detail");
  const firstRoutineHeader = (
    await detail.locator("p").first().textContent()
  )?.trim();
  const exerciseRows = detail.locator('[data-testid^="routine-exercise-"]');
  await expect(exerciseRows.first()).toBeVisible();
  expect(await exerciseRows.count()).toBeGreaterThan(0);
  const firstExercise = (await exerciseRows.first().textContent()) ?? "";
  expect(firstExercise).toMatch(
    /\d+\s*×\s*\d+–\d+\s*·\s*\d+\s*s de descanso/,
  );
  expect(firstExercise).toMatch(
    /Disponible con tu equipo|No disponible con tu equipo/,
  );

  await routines.nth(1).click();
  const secondRoutineHeader = (
    await detail.locator("p").first().textContent()
  )?.trim();
  expect(secondRoutineHeader).not.toBe(firstRoutineHeader);
  await expect(
    detail.locator('[data-testid^="routine-exercise-"]').first(),
  ).toBeVisible();

  const beforeDayChange = (await detail.locator("p").first().textContent())?.trim();
  await days.nth(1).click();
  const afterDayChange = (await detail.locator("p").first().textContent())?.trim();
  expect(afterDayChange).not.toBe(beforeDayChange);

  const today = picker.locator(".tl-day.is-today");
  const todayTestId = await today.getAttribute("data-testid");
  expect(todayTestId).toBeTruthy();
  await today.evaluate((button: HTMLElement) => button.click());
  const useToday = picker.getByTestId("routine-use-today");
  await expect(useToday).toBeVisible();
  await useToday.evaluate((button: HTMLElement) => button.click());
  await expect(page.getByText(/entrenamiento de hoy/).first()).toBeVisible();

  // Nothing above persisted a routine-per-day: a reload returns to today.
  await page.reload();
  await expect(picker).toBeVisible();
  const pressedDay = await page
    .locator('[data-testid^="routine-day-"][aria-pressed="true"]')
    .getAttribute("data-testid");
  expect(pressedDay).toBe(todayTestId);
});

test("Equipo: el borrador no escribe y guardar/borrar sí cambia el catálogo", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(MONDAY_NOON);
  await passOnboarding(page);
  await page.goto("/#/ajustes");

  const section = await openGear(page);
  const impact = section.getByTestId("gear-impact");
  const before = availableCount(await impact.textContent());
  await expect(section.locator('input[type="checkbox"]')).toHaveCount(0);
  await expect(
    section.locator('p[role="status"]').filter({
      hasText: "todavía no está disponible",
    }),
  ).toBeVisible();
  await expect(ownedRows(page)).toHaveCount(0);

  // A draft is visible but is not an inventory row: Cancelar writes nothing.
  await section.getByTestId("gear-add").click();
  const draft = section.getByTestId("gear-draft-new");
  await draft
    .getByRole("textbox", { name: "Mi equipamiento" })
    .fill("Equipo temporal");
  await expect(impact).toContainText("vista previa sin guardar");
  await expect(ownedRows(page)).toHaveCount(0);
  await section.getByTestId("gear-cancel").click();
  await expect(draft).toHaveCount(0);

  // Adding a pull-up bar must unlock planner exercises, not just change a label.
  await section.locator("select").first().selectOption("pullup-bar");
  await section.getByTestId("gear-add").click();
  await section
    .getByTestId("gear-draft-new")
    .getByRole("textbox", { name: "Mi equipamiento" })
    .fill("Barra U4");
  const previewCount = availableCount(await impact.textContent());
  expect(previewCount).toBeGreaterThan(before);
  await section.getByTestId("gear-save").click();
  await expect(ownedRows(page)).toHaveCount(1);
  await expect(ownedRows(page).first()).toContainText("Barra U4");
  await expect
    .poll(async () => availableCount(await impact.textContent()))
    .toBe(previewCount);

  await page.reload();
  const reloaded = await openGear(page);
  await expect(ownedRows(page)).toHaveCount(1);
  await expect(ownedRows(page).first()).toContainText("Barra U4");

  // Editing is staged too: Cancelar leaves the stored label untouched.
  await reloaded.getByTestId("gear-edit-open").click();
  await reloaded
    .getByRole("textbox", { name: "Mi equipamiento" })
    .fill("Barra U4 editada");
  await expect(reloaded.getByTestId("gear-impact")).toContainText(
    "vista previa sin guardar",
  );
  await reloaded.getByTestId("gear-cancel").click();
  await expect(ownedRows(page).first()).toContainText("Barra U4");

  await reloaded.getByTestId("gear-edit-open").click();
  await reloaded
    .getByRole("textbox", { name: "Mi equipamiento" })
    .fill("Barra U4 editada");
  await reloaded.getByTestId("gear-save").click();
  await expect(ownedRows(page).first()).toContainText("Barra U4 editada");

  // Removing asks first; only the confirmation writes.
  await reloaded.getByTestId("gear-remove").click();
  await expect(ownedRows(page)).toHaveCount(1);
  await reloaded.getByTestId("gear-remove-no").click();
  await expect(reloaded.getByTestId("gear-remove-yes")).toHaveCount(0);
  await reloaded.getByTestId("gear-remove").click();
  await reloaded.getByTestId("gear-remove-yes").click();
  await expect(ownedRows(page)).toHaveCount(0);
  await page.reload();
  const empty = await openGear(page);
  await expect(ownedRows(page)).toHaveCount(0);
  await expect(empty.getByTestId("gear-impact")).not.toContainText(
    "vista previa sin guardar",
  );
});

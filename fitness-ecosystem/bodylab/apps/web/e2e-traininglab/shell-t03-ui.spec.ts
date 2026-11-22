import { test, expect, type Page } from "@playwright/test";

/**
 * U2 · Shell e Inicio de producto.
 *
 * The approved Inicio is not a detached mockup: its dominant action opens the
 * real ZEN logger, the gear card points at the real inventory, and the three
 * supporting cards read the real log (empty states when there is nothing to
 * show). This spec pins the round trip and the keyboard-folded rail.
 */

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
  await expect(page).toHaveURL(/#\/sesion/);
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

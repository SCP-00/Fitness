import { expect, test, type Page } from "@playwright/test";

/**
 * U4.2 — one session, one close, one exact record.
 *
 * At 390 px the owner logs a set from the quick view and ZEN (the same store,
 * never a second queue), checks the set beside the field, pauses the rest and
 * opens technique/swap from the entry card. Closing carries the new session id
 * to the summary, and *Ver historial* opens that record — not merely the newest
 * one — with the same set derivation and the selection kept on the way back.
 */

async function finishOnboarding(page: Page): Promise<void> {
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

async function passWarmup(page: Page): Promise<void> {
  const warmup = page.getByRole("button", { name: "Calentamiento hecho" });
  if ((await warmup.count()) > 0) {
    // The fixed top bar can cover this in-flow button after a scroll at 390 px;
    // the node's own click is what the other session specs already rely on.
    await warmup.evaluate((button: HTMLButtonElement) => button.click());
  }
  await expect(page.getByTestId("log-set")).toBeVisible();
}

test("ZEN y Historial comparten una sola sesión y su serie exacta", async ({
  page,
}, testInfo) => {
  // A Monday at noon keeps the sample plan on a training day and the clock
  // fixed while the rest is paused (the same anchor as session.spec.ts).
  await page.clock.setFixedTime(new Date(2026, 10, 16, 12));
  await finishOnboarding(page);

  await page.goto("/#/sesion");
  await expect(page.getByRole("button", { name: "Salir de ZEN" })).toBeVisible();
  await passWarmup(page);

  const weight = page.getByTestId("set-weight");
  const reps = page.getByTestId("set-reps");
  await weight.fill("62.5");
  await reps.fill("9");
  await page.getByTestId("log-set").click();

  // The last set is adjacent to the edited numbers, showing load AND reps.
  const lastSet = page.getByTestId("zen-last-set");
  await expect(lastSet).toBeVisible();
  await expect(lastSet.getByTestId("zen-last-set-weight")).toContainText("62.5");
  await expect(lastSet.getByTestId("zen-last-set-reps")).toHaveText("9");
  await expect(page.getByTestId("zen-logged-set")).toHaveCount(1);
  await page.screenshot({
    path: testInfo.outputPath("u42-zen-ultima-serie.png"),
    fullPage: true,
  });

  // Rest is reachable from the entry card and can actually be suspended.
  const inlineRest = page.getByTestId("zen-rest-inline");
  await expect(inlineRest).toBeVisible();
  await inlineRest.getByRole("button", { name: "Pausar" }).click();
  await expect(
    inlineRest.getByRole("button", { name: "Reanudar" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(inlineRest.getByText("En pausa")).toBeVisible();

  // Technique and substitution are one tap away from the numbers in hand.
  await page.getByTestId("zen-tech-entry").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Cerrar|Close/ })
    .click();

  await page.getByTestId("zen-swap-entry").click();
  const swap = page.getByRole("dialog", { name: "Cambiar por" });
  await expect(swap).toBeVisible();
  await swap.getByRole("button", { name: /Cerrar|Close/ }).click();

  // Quick view and ZEN are two views of one session: leaving and resuming must
  // not log the same set twice.
  await page.goto("/#/hoy");
  await expect(page.locator(".exrow").first()).toBeVisible();
  await page.goto("/#/sesion");
  await expect(page.getByRole("button", { name: "Salir de ZEN" })).toBeVisible();
  await expect(page.getByTestId("zen-logged-set")).toHaveCount(1);

  await page.getByRole("button", { name: "Terminar sesión" }).click();
  await expect(page).toHaveURL(/#\/resumen\/[^/]+$/);
  const sessionId = decodeURIComponent(
    page.url().split("#/resumen/")[1] ?? "",
  );
  expect(sessionId).toBeTruthy();
  await expect(page.getByTestId("summary-screen")).toBeVisible();

  // The exact id, not "whatever was closed most recently", drives both the
  // summary and the record the link opens.
  await page.getByTestId("summary-history-link").click();
  await expect(page.url()).toContain(`#/historial/${sessionId}`);
  const detail = page.getByTestId("history-detail");
  await expect(detail).toBeVisible();
  await expect(detail).toHaveAttribute("data-session-id", sessionId);
  await expect(detail.getByTestId("history-detail-set").first()).toContainText(
    "62.5",
  );
  await expect(detail.getByTestId("history-detail-set").first()).toContainText(
    "9",
  );
  await page.screenshot({
    path: testInfo.outputPath("u42-historial-sesion-exacta.png"),
    fullPage: true,
  });

  // The selection survives a trip through another destination and back.
  await page.goto("/#/hoy");
  await expect(page.locator(".exrow").first()).toBeVisible();
  await page.goto("/#/historial");
  await expect(page.getByTestId("history-detail")).toHaveAttribute(
    "data-session-id",
    sessionId,
  );
});

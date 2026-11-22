import { expect, test } from "@playwright/test";

for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test(`muestra máximos archivados sin sesiones locales (${width} × ${height})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/#/hoy");
    for (const name of [
      "Hipertrofia",
      "Siguiente",
      "60 minutos por sesión",
      "Siguiente",
      "Empezar a entrenar",
    ]) {
      await page.getByRole("button", { name, exact: true }).click();
    }
    await page.goto("/#/ajustes");
    const achievedAt = "2026-11-20T12:00:00.000Z";
    await page.getByTestId("bodylab-migration-file").setInputFiles({
      name: "bodylab-transition.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          format: "bodylab-traininglab-migration",
          version: 1,
          exportedAt: achievedAt,
          data: {
            profiles: [],
            measurements: [],
            snapshots: [],
            exerciseSets: [],
            metadata: [],
            localPreferences: [],
            maxEfforts: [
              {
                exerciseId: "push-ups",
                bestWeight: 12.5,
                bestReps: 16,
                bestEst1RM: 15.8,
                achievedAt,
                setCount: 5,
              },
              {
                exerciseId: "bodylab-original-id",
                bestReps: 8,
                achievedAt,
                setCount: 3,
              },
            ],
          },
        }),
      ),
    });
    await page.getByRole("button", { name: "Guardar copia privada" }).click();
    await expect(page.getByText("Copia privada guardada.")).toBeVisible();
    await page.goto("/#/historial");
    const card = page.getByRole("region", { name: "Máximos de BodyLab" });
    await expect(card.getByText("12,5", { exact: true })).toBeVisible();
    await expect(card.getByText("15,8", { exact: true })).toBeVisible();
    await expect(card.locator("time")).toHaveAttribute("datetime", achievedAt);
    await page.context().setOffline(true);
    await card
      .getByLabel("Ejercicio de BodyLab")
      .selectOption("bodylab-original-id");
    await expect(card.getByText("Sin dato", { exact: true })).toHaveCount(2);
    await expect(card.getByText("8", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}

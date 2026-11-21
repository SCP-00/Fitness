import { expect, test } from "@playwright/test";

function snapshot(
  id: string,
  timestamp: string,
  profileId: string,
  measures: [string, number, string][],
  notes = "",
) {
  return {
    id,
    timestamp,
    profileId,
    notes,
    measurements: measures.map(([type, value, unit]) => ({
      type,
      value,
      unit,
      method: "manual",
      timestamp,
    })),
  };
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test(`compares private BodyLab snapshots at ${width} × ${height}`, async ({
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
    const snapshots = [
      snapshot("older", "2026-09-01T12:00:00", "Perfil A", [
        ["weight", 82.4, "kg"],
        ["waist", 86, "cm"],
        ["chest", 102, "cm"],
      ]),
      snapshot(
        "newer",
        "2026-11-15T12:00:00",
        "Perfil A",
        [
          ["weight", 79.8, "kg"],
          ["waist", 84, "cm"],
        ],
        "tras descanso",
      ),
      snapshot("single", "2026-10-01T12:00:00", "Perfil B", [
        ["weight", 90, "kg"],
      ]),
    ];
    await page.getByTestId("bodylab-migration-file").setInputFiles({
      name: "snapshots.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({ format: "bodylab", data: { snapshots } }),
      ),
    });
    await page.getByRole("button", { name: "Guardar copia privada" }).click();
    await expect(page.getByText("Copia privada guardada.")).toBeVisible();
    await page.goto("/#/progreso");

    const card = page.getByRole("region", { name: "Instantáneas de BodyLab" });
    await expect(
      card.getByText("Archivo original", { exact: false }),
    ).toBeVisible();
    await expect(
      card.getByText("Segunda instantánea · tras descanso"),
    ).toBeVisible();
    const weight = card.getByRole("row", { name: /^Peso corporal/ });
    await expect(weight).toContainText("-2,6 kg");
    await expect(card.getByRole("row", { name: /^Cintura/ })).toContainText(
      "-2 cm",
    );
    const chest = card.getByRole("row", { name: /^Pecho/ });
    await expect(chest).toContainText("102 cm");
    await expect(chest).toContainText("Sin segunda medición");
    await page.context().setOffline(true);
    await card
      .getByRole("combobox", { name: "Primera instantánea", exact: true })
      .selectOption("newer");
    await expect(weight).toContainText("+2,6 kg");
    await card
      .getByLabel("Perfil de las instantáneas")
      .selectOption("Perfil B");
    await expect(
      card.getByText("Este perfil necesita dos instantáneas para comparar."),
    ).toBeVisible();
    await expect(card.getByRole("table")).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}

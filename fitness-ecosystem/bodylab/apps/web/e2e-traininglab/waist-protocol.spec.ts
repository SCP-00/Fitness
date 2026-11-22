import { expect, test } from "@playwright/test";

/**
 * The waist card offers the protocol BodyLab writes, not a second summary.
 *
 * What this pins: the guide is there and closed, it opens with the keyboard
 * (native `<details>`), it names the landmark and the source, it survives a
 * reload closed, it does not get in the way of saving, and it is bilingual.
 * The English half mutates the stored settings row because the UI has no
 * language switch of its own (it is set at onboarding).
 */
for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test(`la guía de medición abre cerrada, explica punto y fuente y no estorba el registro (${width} × ${height})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date(2026, 10, 20, 12));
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
    await page.goto("/#/progreso");

    const card = page.getByRole("region", { name: "Medir cintura" });
    const summary = card.locator("summary").filter({ hasText: "Cómo se mide" });
    await expect(summary).toBeVisible();
    await expect(
      card.getByText(/Hombres: a la altura del ombligo/),
    ).toBeHidden();

    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(
      card.getByText(/Hombres: a la altura del ombligo/),
    ).toBeVisible();
    await expect(
      card.getByText("Hodgdon & Beckett 1984 (US Navy method), F3"),
    ).toBeVisible();
    await expect(card.getByText(/Meter la barriga/)).toBeVisible();
    await expect(card.getByText(/Por la mañana, en ayunas/)).toBeVisible();

    await card.getByLabel("Fecha").fill("2026-11-08");
    await card.getByLabel("Perímetro (cm)").fill("84");
    await card.getByRole("button", { name: "Guardar medida" }).click();
    await expect(card.getByRole("status")).toHaveText("Medida guardada.");

    await page.reload();
    const reloaded = page.getByRole("region", { name: "Medir cintura" });
    await expect(
      reloaded.locator("summary").filter({ hasText: "Cómo se mide" }),
    ).toBeVisible();
    await expect(
      reloaded.getByText(/Hombres: a la altura del ombligo/),
    ).toBeHidden();
    await expect(reloaded.getByRole("listitem")).toHaveCount(1);

    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("traininglab");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const row = await new Promise<{
        id: string;
        value: { language: string };
      }>((resolve, reject) => {
        const request = db
          .transaction("meta")
          .objectStore("meta")
          .get("settings");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      row.value.language = "en";
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("meta", "readwrite");
        tx.objectStore("meta").put(row);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      });
      db.close();
    });
    await page.reload();

    const english = page.getByRole("region", { name: "Measure waist" });
    await english
      .locator("summary")
      .filter({ hasText: "How to measure" })
      .click();
    await expect(english.getByText(/Men: at the navel/)).toBeVisible();
    await expect(english.getByText(/Morning, fasted/)).toBeVisible();
    await expect(
      english.getByText("Hodgdon & Beckett 1984 (US Navy method), F3"),
    ).toBeVisible();
  });
}

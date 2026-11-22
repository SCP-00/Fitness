import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const WEIGHT_KEY = "private-weight-measurements";

async function completeOnboarding(page: Page) {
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

/** Reads the app's own stored rows, so identity can be compared, not inferred. */
async function storedWeights(page: Page) {
  return page.evaluate(async (key) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("traininglab");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<Array<{ id: string; day: string; kg: number }>>(
      (resolve, reject) => {
        const request = db
          .transaction("meta")
          .objectStore("meta")
          .get(key);
        request.onsuccess = () =>
          resolve(
            Array.isArray(request.result?.value) ? request.result.value : [],
          );
        request.onerror = () => reject(request.error);
      },
    );
    db.close();
    return rows;
  }, WEIGHT_KEY);
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test(`registra, corrige e importa peso sin perder precisión ni fecha de origen (${width} × ${height})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date(2026, 10, 20, 12));
    await page.goto("/#/hoy");
    await completeOnboarding(page);
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("traininglab");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("meta", "readwrite");
        tx.objectStore("meta").put({
          id: "bodylab-private-archive",
          value: {
            format: "bodylab-traininglab-migration",
            version: 1,
            exportedAt: "2026-11-20T12:00:00.000Z",
            data: {
              profiles: [],
              measurements: [
                {
                  id: "archived-lbs",
                  type: "weight",
                  value: 176.4,
                  unit: "lbs",
                  timestamp: "2026-11-20T07:12:00.000Z",
                  method: "manual",
                },
              ],
              snapshots: [],
              exerciseSets: [],
              maxEfforts: [],
              metadata: [],
              localPreferences: [],
            },
          },
        });
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      });
      db.close();
    });

    await page.goto("/#/progreso");
    const card = page.getByRole("region", { name: "Peso corporal" });
    await card.getByLabel("Registro de BodyLab").selectOption("archived-lbs");
    await expect(card.getByText(/2026-11-20T07:12:00.000Z/)).toBeVisible();
    await expect(card.getByText(/no el día elegido/)).toBeVisible();
    await card.getByLabel("Fecha").fill("2026-11-19");
    await card.getByRole("button", { name: "Incorporar peso" }).click();
    await expect(card.getByRole("status")).toHaveText(
      "Peso de BodyLab incorporado.",
    );
    await expect(card.getByRole("listitem")).toContainText("80,01 kg");

    await card.getByLabel("Peso (kg)").fill("78,4");
    await card.getByLabel("Fecha").fill("2026-11-15");
    await card.getByRole("button", { name: "Guardar peso" }).click();
    await expect(card.getByRole("listitem")).toHaveCount(2);
    await expect(
      card.getByText("Cambio en el periodo · +1,61 kg"),
    ).toBeVisible();
    await page.reload();
    await expect(card.getByRole("listitem")).toHaveCount(2);

    await page.goto("/#/ajustes");
    await page.getByText("Mis datos", { exact: true }).click();
    const pendingDownload = page.waitForEvent("download");
    await page.getByTestId("export-backup").getByRole("button").click();
    const backup = JSON.parse(
      await readFile(await (await pendingDownload).path(), "utf8"),
    );
    expect(backup.version).toBe(2);
    expect(backup.weightMeasurements).toHaveLength(2);
    expect(
      backup.weightMeasurements.find(
        (row: { id: string }) => row.id === "archived-lbs",
      ),
    ).toMatchObject({
      day: "2026-11-19",
      kg: 176.4 / 2.2046226218488,
      sourceId: "archived-lbs",
    });

    const input = page.getByTestId("restore-backup").locator("input");
    await input.setInputFiles({
      name: "weights.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          ...backup,
          weightMeasurements: [
            ...backup.weightMeasurements,
            { id: "bad-weight", day: "2026-02-30", kg: 300 },
          ],
        }),
      ),
    });
    await expect(
      page.getByText("Registros inválidos omitidos: 1."),
    ).toBeVisible();
    await page.goto("/#/progreso");
    await expect(card.getByRole("listitem")).toHaveCount(2);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });

  test(`corrige fecha y valor de un peso sin duplicar ni cambiar el id (${width} × ${height})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date(2026, 10, 20, 12));
    await page.goto("/#/hoy");
    await completeOnboarding(page);

    await page.goto("/#/progreso");
    const card = page.getByRole("region", { name: "Peso corporal" });
    await card.getByLabel("Peso (kg)").fill("78,4");
    await card.getByRole("button", { name: "Guardar peso" }).click();
    await expect(card.getByRole("status")).toHaveText("Peso guardado.");
    await expect(card.getByRole("listitem")).toHaveCount(1);
    await expect(card.getByRole("listitem")).toContainText("2026-11-20");
    await expect(card.getByRole("listitem")).toContainText("78,4 kg");

    const created = await storedWeights(page);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ day: "2026-11-20", kg: 78.4 });

    await card.getByRole("button", { name: "Corregir" }).click();
    await card.getByLabel("Fecha").fill("2026-11-14");
    await card.getByLabel("Peso (kg)").fill("78,1");
    await card.getByRole("button", { name: "Guardar corrección" }).click();
    await expect(card.getByRole("status")).toHaveText("Peso guardado.");
    await expect(card.getByRole("listitem")).toHaveCount(1);
    await expect(card.getByRole("listitem")).toContainText("2026-11-14");
    await expect(card.getByRole("listitem")).toContainText("78,1 kg");

    await page.reload();
    await expect(card.getByRole("listitem")).toHaveCount(1);
    await expect(card.getByRole("listitem")).toContainText("2026-11-14");
    await expect(card.getByRole("listitem")).toContainText("78,1 kg");
    const corrected = await storedWeights(page);
    expect(corrected).toHaveLength(1);
    expect(corrected[0].id).toBe(created[0].id);
    expect(corrected[0]).toMatchObject({ day: "2026-11-14", kg: 78.1 });

    await page.goto("/#/ajustes");
    await page.getByText("Mis datos", { exact: true }).click();
    const pendingDownload = page.waitForEvent("download");
    await page.getByTestId("export-backup").getByRole("button").click();
    const backup = JSON.parse(
      await readFile(await (await pendingDownload).path(), "utf8"),
    );
    expect(backup.version).toBe(2);
    expect(backup.weightMeasurements).toHaveLength(1);
    expect(backup.weightMeasurements[0]).toMatchObject({
      id: created[0].id,
      day: "2026-11-14",
      kg: 78.1,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}

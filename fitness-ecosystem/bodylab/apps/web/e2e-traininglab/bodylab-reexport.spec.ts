import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";

test.use({ timezoneId: "UTC" });

for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test(`TrainingLab export opens in BodyLab (${width} × ${height})`, async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date("2026-11-21T12:00:00Z"));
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
    const timestamp = "2026-11-18T08:10:00.000Z";
    const profile = {
      id: "p-roundtrip",
      name: "Roundtrip",
      height: 1.78,
      weight: 78,
      birthDate: "1990-04-02",
      units: "metric",
      biologicalSex: "male",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const waist = {
      id: "waist-original",
      profileId: profile.id,
      type: "waist",
      value: 82.5,
      unit: "cm",
      timestamp,
      method: "manual",
      confidence: "high",
    };
    const snapshot = {
      id: "snapshot-original",
      profileId: profile.id,
      timestamp,
      notes: "Original",
      measurements: [waist],
    };
    await page.goto("/#/ajustes");
    await page.getByTestId("bodylab-migration-file").setInputFiles({
      name: "transition.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          format: "bodylab-traininglab-migration",
          version: 1,
          exportedAt: timestamp,
          data: {
            profiles: [profile],
            measurements: [waist],
            snapshots: [snapshot],
            exerciseSets: [],
            maxEfforts: [
              {
                exerciseId: "push-ups",
                bestReps: 12,
                achievedAt: timestamp,
                setCount: 5,
              },
            ],
            metadata: [],
            localPreferences: [],
          },
        }),
      ),
    });
    await page.getByRole("button", { name: "Guardar copia privada" }).click();
    await expect(page.getByText("Copia privada guardada.")).toBeVisible();
    await page.goto("/#/progreso");
    const weight = page.getByRole("region", { name: "Peso corporal" });
    await weight.getByLabel("Peso (kg)").fill("78,4");
    await weight.getByLabel("Fecha").fill("2026-11-15");
    await weight.getByRole("button", { name: "Guardar peso" }).click();
    await expect(weight.getByRole("listitem")).toContainText("78,4");

    await page.goto("/#/ajustes");
    await page.getByText("Mis datos", { exact: true }).click();
    const reexport = page.getByTestId("export-bodylab");
    await reexport
      .getByRole("button", { name: "Exportar para BodyLab (.bodylab)" })
      .click();
    await expect(
      reexport.getByText("Series y máximos quedan fuera del archivo .bodylab."),
    ).toBeVisible();
    await expect(reexport.getByText(/conserva los registros con otros identificadores/)).toBeVisible();
    await expect(reexport.locator("input")).toHaveCount(1);
    await expect(reexport.getByLabel("Peso · 2026-11-15")).toHaveValue(
      /^2026-11-21T12:00/,
    );
    await reexport.getByLabel("Peso · 2026-11-15").fill("2026-11-15T17:35");
    const pending = page.waitForEvent("download");
    await reexport.getByRole("button", { name: "Descargar .bodylab" }).click();
    const file = await pending;
    const bytes = await readFile(await file.path());
    const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
    expect(Object.keys(zip.files).sort()).toEqual([
      "manifest.json",
      "measurements.json",
      "profile.json",
      "snapshots.json",
    ]);

    const fresh = await browser.newContext();
    try {
      const bodylab = await fresh.newPage();
      await bodylab.addInitScript(() =>
        localStorage.setItem("bodylab-onboarding-done", "true"),
      );
      await bodylab.goto("http://127.0.0.1:5208/#/data");
      await bodylab.locator('input[type="file"]').setInputFiles({
        name: file.suggestedFilename(),
        mimeType: "application/zip",
        buffer: bytes,
      });
      await expect(
        bodylab.getByText(/Backup imported|Backup importado/),
      ).toBeVisible();
      await bodylab.reload();
      await expect(
        bodylab.getByRole("heading", { name: /^(Data|Datos)$/ }),
      ).toBeVisible();
      const rows = await bodylab.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open("bodylab");
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const names = [
          "profile",
          "measurements",
          "snapshots",
          "exerciseSets",
          "maxEfforts",
        ];
        const tx = db.transaction(names, "readonly");
        const result = await Promise.all(
          names.map(
            (name) =>
              new Promise((resolve, reject) => {
                const request = tx.objectStore(name).getAll();
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
              }),
          ),
        );
        db.close();
        return result;
      });
      expect(rows[0]).toEqual([
        expect.objectContaining({
          id: profile.id,
          name: profile.name,
          height: 1.78,
        }),
      ]);
      expect(rows[1]).toEqual(
        expect.arrayContaining([
          waist,
          expect.objectContaining({
            type: "weight",
            value: 78.4,
            unit: "kg",
            timestamp: "2026-11-15T17:35:00.000Z",
          }),
        ]),
      );
      expect(rows[1]).toHaveLength(2);
      expect(rows[2]).toEqual([snapshot]);
      expect(rows[3]).toEqual([]);
      expect(rows[4]).toEqual([]);
    } finally {
      await fresh.close();
    }
  });
}

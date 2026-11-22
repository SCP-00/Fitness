import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * U4.3 · Medidas, over the real product cards on #/progreso.
 *
 * What this pins: registration comes before the guide and the guide before the
 * trend; both cards keep their existing save/correct/reload contract; the chart
 * carries date, unit, both compared values, reference and method; the waist
 * protocol stays F3/Navy; and the kg/lb preference changes the input and the
 * units without changing the stored truth (kg for weight, cm for waist).
 */
const WEIGHT_KEY = "private-weight-measurements";
const WAIST_KEY = "private-waist-measurements";

async function onboard(page: Page) {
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
}

async function stored(page: Page, key: string) {
  return page.evaluate(async (storageKey) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("traininglab");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
      const request = db
        .transaction("meta")
        .objectStore("meta")
        .get(storageKey);
      request.onsuccess = () =>
        resolve(Array.isArray(request.result?.value) ? request.result.value : []);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows;
  }, key);
}

async function setUnit(page: Page, unit: "kg" | "lb") {
  await page.evaluate(async (nextUnit) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("traininglab");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const row = await new Promise<{ id: string; value: Record<string, unknown> }>(
      (resolve, reject) => {
        const request = db.transaction("meta").objectStore("meta").get("settings");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    row.value.unit = nextUnit;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("meta", "readwrite");
      tx.objectStore("meta").put(row);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, unit);
}

async function seedWeightArchive(page: Page) {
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
}

/** compareDocumentPosition's FOLLOWING bit, checked inside the card only. */
async function hierarchy(card: Locator) {
  return card.evaluate((root) => {
    const find = (id: string) => root.querySelector(`[data-testid="${id}"]`);
    const form = find("measurement-form");
    const guide = find("measurement-guide");
    const trend =
      find("measurement-trend") ?? find("waist-trend");
    const follows = (a: Element | null, b: Element | null) =>
      !!a && !!b && (a.compareDocumentPosition(b) & 4) !== 0;
    return [follows(form, guide), follows(guide, trend)];
  });
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test(`registro, guía y evolución comparables en peso y cintura (${width} × ${height})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date(2026, 10, 20, 12));
    await onboard(page);
    await page.goto("/#/progreso");

    const waist = page.getByRole("region", { name: "Medir cintura" });
    await waist.getByLabel("Fecha").fill("2026-11-08");
    await waist.getByLabel("Perímetro (cm)").fill("84");
    await waist.getByRole("button", { name: "Guardar medida" }).click();
    await expect(waist.getByRole("status")).toHaveText("Medida guardada.");
    await waist.getByLabel("Fecha").fill("2026-11-15");
    await waist.getByLabel("Perímetro (cm)").fill("82,5");
    await waist.getByRole("button", { name: "Guardar medida" }).click();
    await expect(
      waist.getByText("Cambio en el periodo · -1,5 cm"),
    ).toBeVisible();
    expect(await hierarchy(waist)).toEqual([true, true]);

    const waistGuide = waist.locator("summary").filter({ hasText: "Cómo se mide" });
    await expect(waistGuide).toBeVisible();
    await expect(
      waist.getByText(/Hombres: a la altura del ombligo/),
    ).toBeHidden();
    await waistGuide.click();
    await expect(
      waist.getByText(/Hombres: a la altura del ombligo/),
    ).toBeVisible();
    await expect(
      waist.getByText("Hodgdon & Beckett 1984 (US Navy method), F3"),
    ).toBeVisible();

    const waistTrend = waist.getByTestId("waist-trend");
    await expect(
      waistTrend.getByRole("heading", { name: "Evolución comparable" }),
    ).toBeVisible();
    await expect(
      waistTrend.getByRole("columnheader", { name: "Valor (cm)" }),
    ).toBeVisible();
    await expect(waistTrend).toContainText("2026-11-08");
    await expect(waistTrend).toContainText("2026-11-15");
    await expect(waistTrend).toContainText("Ambos valores");
    await expect(waistTrend).toContainText("84 → 82,5");
    await expect(waistTrend).toContainText("Ombligo");
    await expect(waistTrend).toContainText("F3/Navy");

    const weight = page.getByRole("region", { name: "Peso corporal" });
    await weight.getByLabel("Fecha").fill("2026-11-10");
    await weight.getByLabel("Peso (kg)").fill("78,4");
    await weight.getByRole("button", { name: "Guardar peso" }).click();
    await expect(weight.getByRole("status")).toHaveText("Peso guardado.");
    await weight.getByLabel("Fecha").fill("2026-11-18");
    await weight.getByLabel("Peso (kg)").fill("77,8");
    await weight.getByRole("button", { name: "Guardar peso" }).click();
    await expect(
      weight.getByText("Cambio en el periodo · -0,6 kg"),
    ).toBeVisible();
    expect(await hierarchy(weight)).toEqual([true, true]);

    const weightGuide = weight.locator("summary").filter({ hasText: "Cómo se mide" });
    await expect(weightGuide).toBeVisible();
    await weightGuide.click();
    await expect(
      weight.getByText(/cambiar de báscula cambia el peso 0,3–1 kg/),
    ).toBeVisible();
    await expect(weight.getByText(/Whyte & Gallagher 2022/)).toBeVisible();

    const weightTrend = weight.getByTestId("measurement-trend");
    const graph = await weightTrend.getByRole("img").boundingBox();
    expect(graph?.width).toBeLessThanOrEqual(512);
    expect(graph?.height).toBeLessThanOrEqual(320);
    await expect(
      weightTrend.getByRole("columnheader", { name: "Valor (kg)" }),
    ).toBeVisible();
    await expect(weightTrend).toContainText("2026-11-10");
    await expect(weightTrend).toContainText("2026-11-18");
    await expect(weightTrend).toContainText("78,4 → 77,8");
    await expect(weightTrend).toContainText("Manual");

    const weightHistory = weight.getByRole("list", {
      name: "Historial de peso",
    });
    await weightHistory
      .getByRole("listitem")
      .filter({ hasText: "2026-11-10" })
      .getByRole("button", { name: "Corregir" })
      .click();
    await weight.getByLabel("Fecha").fill("2026-11-09");
    await weight.getByLabel("Peso (kg)").fill("78,1");
    await weight.getByRole("button", { name: "Guardar corrección" }).click();
    await expect(weightHistory.getByRole("listitem")).toHaveCount(2);
    await expect(weightTrend).toContainText("2026-11-09");
    await expect(weightTrend).toContainText("78,1");

    await page.reload();
    await expect(
      weight.getByRole("list", { name: "Historial de peso" }).getByRole("listitem"),
    ).toHaveCount(2);
    await expect(weightTrend).toContainText("78,1 → 77,8");
    await expect(
      waist
        .getByRole("list", { name: "Historial de cintura" })
        .getByRole("listitem"),
    ).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
  });

  test(`la preferencia lb cambia la entrada y la unidad sin alterar kg/cm (${width} × ${height})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date(2026, 10, 20, 12));
    await onboard(page);
    await seedWeightArchive(page);
    await setUnit(page, "lb");
    await page.reload();
    await page.goto("/#/progreso");

    const weight = page.getByRole("region", { name: "Peso corporal" });
    await expect(weight.getByLabel("Peso (lb)")).toBeVisible();
    await weight.getByLabel("Registro de BodyLab").selectOption("archived-lbs");
    await weight.getByLabel("Fecha").fill("2026-11-19");
    await weight.getByRole("button", { name: "Incorporar peso" }).click();
    await expect(weight.getByRole("status")).toHaveText(
      "Peso de BodyLab incorporado.",
    );
    await expect(
      weight
        .getByRole("list", { name: "Historial de peso" })
        .getByRole("listitem")
        .filter({ hasText: "archived-lbs" }),
    ).toBeVisible();

    const weightTrend = weight.getByTestId("measurement-trend");
    await expect(
      weightTrend.getByRole("columnheader", { name: "Valor (lb)" }),
    ).toBeVisible();
    await expect(weightTrend).toContainText("archived-lbs");

    await weight.getByLabel("Peso (lb)").fill("172,0");
    await weight.getByLabel("Fecha").fill("2026-11-20");
    await weight.getByRole("button", { name: "Guardar peso" }).click();
    const weights = await stored(page, WEIGHT_KEY);
    expect(weights).toHaveLength(2);
    const own = weights.find((row) => row.id !== "archived-lbs");
    const imported = weights.find((row) => row.id === "archived-lbs");
    expect(own?.kg).toBeCloseTo(172 / 2.2046226218488, 9);
    expect(imported?.sourceId).toBe("archived-lbs");

    const waist = page.getByRole("region", { name: "Medir cintura" });
    await expect(waist.getByLabel("Perímetro (in)")).toBeVisible();
    await waist.getByLabel("Fecha").fill("2026-11-18");
    await waist.getByLabel("Perímetro (in)").fill("33,07");
    await waist.getByRole("button", { name: "Guardar medida" }).click();
    const waists = await stored(page, WAIST_KEY);
    expect(waists).toHaveLength(1);
    expect(waists[0].cm).toBeCloseTo(33.07 * 2.54, 9);
    const waistTrend = waist.getByTestId("waist-trend");
    await expect(
      waistTrend.getByRole("columnheader", { name: "Valor (in)" }),
    ).toBeVisible();
    await expect(waistTrend).toContainText("Se guarda en cm");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
  });
}

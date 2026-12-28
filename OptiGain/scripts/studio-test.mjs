import { run } from "./browser.mjs";
import assert from "node:assert/strict";

await run(async (browser, url) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    // La interfaz sustituye retratos ausentes; no son recursos del visor.
    if (m.type() === "error" && !m.location().url.includes("/portraits/"))
      errors.push(m.text());
  });
  page.setDefaultTimeout(30000);
  await page.goto(url);
  await page.waitForSelector(".hero");

  // Abre el estudio con el mismo evento de clic que usa la interfaz.
  await page.evaluate(() => {
    const button = document.createElement("button");
    button.dataset.studio = "squat";
    document.body.append(button);
    button.click();
  });
  await page.waitForFunction(
    () => document.querySelector("#viewport")?.dataset.ready === "m-squat",
  );

  const ids = await page.$$eval("#clip option", (options) =>
    options.map((option) => option.value),
  );
  assert.ok(ids.includes("rack"), "Falta la escena de equipo");

  const select = (id, avatar) =>
    page.evaluate(
      ({ id, avatar }) => {
        const box = document.querySelector("#studio");
        box.querySelector("#clip").value = id;
        box.querySelector("#avatar").value = avatar;
        box.querySelector("#clip").dispatchEvent(
          new Event("change", { bubbles: true }),
        );
      },
      { id, avatar },
    );

  for (const id of ids) {
    for (const avatar of id === "rack" ? ["m"] : ["m", "f"]) {
      const expected = id === "rack" ? "rack" : avatar + "-" + id;
      await select(id, avatar);
      await page.waitForFunction(
        (want) => document.querySelector("#viewport")?.dataset.ready === want,
        expected,
      );
      assert.equal(
        await page.$eval("#viewport small", (el) => el.hidden),
        true,
        `${expected} dejó el aviso visible`,
      );
      if (id === "rack")
        assert.equal(await page.$eval("#avatar", (el) => el.disabled), true);
    }
  }

  // Controles del visor con un ejercicio de ejemplo.
  await select("curl", "m");
  await page.waitForFunction(
    () => document.querySelector("#viewport")?.dataset.ready === "m-curl",
  );
  await page.click("#analysis summary");
  await page.click("#trace");
  await page.click("#zones");
  await page.click("#inspect");
  await page.waitForFunction(() =>
    document.querySelector("#readout")?.textContent.includes("Regiones aproximadas"),
  );
  assert.equal(await page.$eval("#detail", (el) => el.value), "ForearmL");
  await page.click("#play");
  await page.waitForFunction(() =>
    document.querySelector("#play")?.textContent.includes("Pausar"),
  );

  assert.deepEqual(errors, [], "Errores de página durante las escenas");
  await page.evaluate(() => document.querySelector("#dismiss").click());
  await page.waitForSelector("#studio", { state: "detached" });
  console.log(
    `PASS studio: ${ids.length} escenas abrieron con las dos figuras, sin errores de página`,
  );
});

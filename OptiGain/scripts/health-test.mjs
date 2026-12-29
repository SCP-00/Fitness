import { run } from "./browser.mjs";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(entries) {
  const locals = [],
    central = [];
  let offset = 0;
  for (const { name, content } of entries) {
    const tag = Buffer.from(name, "utf8"),
      raw = Buffer.from(content, "utf8"),
      packed = deflateRawSync(raw),
      crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(tag.length, 26);
    const entry = Buffer.concat([local, tag, packed]);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt16LE(8, 10);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(packed.length, 20);
    dir.writeUInt32LE(raw.length, 24);
    dir.writeUInt16LE(tag.length, 28);
    dir.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([dir, tag]));
    locals.push(entry);
    offset += entry.length;
  }
  const data = Buffer.concat(locals),
    dir = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(data.length, 16);
  return Buffer.concat([data, dir, end]);
}

const record = (type, source, value, unit, start, end = start) =>
  `<Record type="${type}" sourceName="${source}" value="${value}" unit="${unit}" startDate="${start}" endDate="${end}"/>`;
const step = (source, value, hour) =>
  record(
    "HKQuantityTypeIdentifierStepCount",
    source,
    value,
    "count",
    `2026-12-15 ${hour}:00:00 -0500`,
    `2026-12-15 ${hour}:10:00 -0500`,
  );
const sleep = (start, end) =>
  record(
    "HKCategoryTypeIdentifierSleepAnalysis",
    "Apple Watch",
    "HKCategoryValueSleepAnalysisAsleepCore",
    "",
    start,
    end,
  );
const heart = (type, value, unit, start) =>
  record(type, "Apple Watch", value, unit, start);
const weight = (value, unit, start) =>
  record("HKQuantityTypeIdentifierBodyMass", "Báscula", value, unit, start);
const workout = (source, type, start, end, duration, unit) =>
  `<Workout workoutActivityType="${type}" sourceName="${source}" startDate="${start}" endDate="${end}"${
    duration === undefined ? "" : ` duration="${duration}" durationUnit="${unit}"`
  }></Workout>`;

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<HealthData locale="es_CO">
${step("Apple Watch", "500", "10")}
${step("Apple Watch", "500", "10")}
${step("Apple Watch", "700", "11")}
${step("iPhone", "300", "12")}
${sleep("2026-12-15 23:00:00 -0500", "2026-12-16 01:00:00 -0500")}
${sleep("2026-12-16 00:30:00 -0500", "2026-12-16 07:00:00 -0500")}
${heart("HKQuantityTypeIdentifierRestingHeartRate", "60", "count/min", "2026-12-15 08:00:00 -0500")}
${heart("HKQuantityTypeIdentifierRestingHeartRate", "60", "count/min", "2026-12-15 08:00:00 -0500")}
${heart("HKQuantityTypeIdentifierRestingHeartRate", "58", "count/min", "2026-12-15 20:00:00 -0500")}
${heart("HKQuantityTypeIdentifierRestingHeartRate", "56", "bpm", "2026-12-16 07:00:00 -0500")}
${heart("HKQuantityTypeIdentifierHeartRateVariabilitySDNN", "40", "ms", "2026-12-15 07:00:00 -0500")}
${heart("HKQuantityTypeIdentifierHeartRateVariabilitySDNN", "44", "ms", "2026-12-15 07:05:00 -0500")}
${weight("81.2", "kg", "2026-12-15 07:00:00 -0500")}
${weight("80.8", "kg", "2026-12-15 20:00:00 -0500")}
${weight("80.6", "kg", "2026-12-16 07:00:00 -0500")}
${workout("Apple Watch", "HKWorkoutActivityTypeRunning", "2026-12-15 18:00:00 -0500", "2026-12-15 18:32:00 -0500", "32", "min")}
${workout("Apple Watch", "HKWorkoutActivityTypeRunning", "2026-12-15 18:00:00 -0500", "2026-12-15 18:32:00 -0500", "32", "min")}
${workout("Apple Watch", "HKWorkoutActivityTypeFunctionalStrengthTraining", "2026-12-16 08:00:00 -0500", "2026-12-16 08:45:00 -0500", "0.75", "hr")}
</HealthData>`;

const dir = mkdtempSync(join(tmpdir(), "optigain-health-"));
const exportZip = join(dir, "export.zip");
writeFileSync(
  exportZip,
  zip([{ name: "apple_health_export/export_cda.xml", content: "<ClinicalDoc/>" }, { name: "apple_health_export/export.xml", content: xml }]),
);
const rawXml = join(dir, "exportar.xml");
writeFileSync(rawXml, xml);

try {
  await run(async (browser, url) => {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 860 },
      timezoneId: "America/Bogota",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(15000);
    await page.clock.setFixedTime(new Date("2026-12-16T15:00:00Z"));
    // Exercise the real form without the native planner in a JS-only checkout.
    const isolated = process.argv.includes("--form-only");
    if (isolated) await page.route(url + "/", route => route.fulfill({
      contentType: "text/html", body: "<!doctype html><body></body>",
    }));
    await page.goto(url);
    const openHealth = async () => {
      if (isolated) {
        await page.evaluate(async () => {
          const {healthForm, bindHealth, importHealth} = await import("/desktop/health.js");
          document.body.innerHTML = '<dialog open><form id="health">' + healthForm() +
            '<button class="primary">Guardar</button></form></dialog>';
          const form = document.querySelector("#health");
          bindHealth(form);
          form.onsubmit = event => {
            event.preventDefault();
            importHealth(form);
          };
        });
      } else {
        // A successful first import leaves us on Progress, without a home hero.
        if (!await page.locator('[data-action="health"]').first().isVisible()) {
          await page.locator('[data-action="graph"]').first().click();
        }
        await page.locator('[data-action="health"]').first().click();
      }
      await page.waitForSelector("#health input[type=file]");
    };
    await openHealth();
    const input = page.locator("#health input[type=file]");
    assert.equal(await input.getAttribute("accept"), ".xml,.zip,application/zip,text/xml");
    // Real DOM controls for food duplicates. No write before confirmation.
    const meal = '<Record type="HKQuantityTypeIdentifierDietaryEnergyConsumed" sourceName="BitePal" unit="kcal" value="250" startDate="2026-12-15 17:00:00 -0500" endDate="2026-12-15 17:00:00 -0500"/>';
    await input.setInputFiles({name:"food.xml",mimeType:"text/xml",buffer:Buffer.from("<HealthData>"+meal+meal+"</HealthData>")});
    const duplicate=page.locator('#health [data-repeat="kcal"] input');
    await duplicate.waitFor();
    assert.equal(await duplicate.isChecked(),false);
    assert.match(await page.innerText("#health .estimate"),/omitidas · 250 kcal/);
    await duplicate.check();
    assert.match(await page.innerText("#health .health-preview"),/500 kcal/);
    await page.selectOption("#health-zone","local");
    await page.waitForFunction(()=>!document.querySelector("#health-zone").disabled);
    assert.equal(await duplicate.isChecked(),false);
    await page.selectOption("#health-zone","co");
    await page.waitForFunction(()=>!document.querySelector("#health-zone").disabled);
    await input.setInputFiles(exportZip);
    await page.waitForSelector('#health select[name="steps"]');
    assert.equal(await page.locator('#health select[name="steps"] option').count(), 3);
    assert.equal(await page.locator('#health select[name="sleep"] option').count(), 2);
    assert.equal(await page.locator('#health select[name="restingHeartRate"] option').count(), 2);
    assert.equal(await page.locator('#health select[name="hrv"] option').count(), 2);
    assert.equal(await page.locator('#health select[name="weight"] option').count(), 2);
    assert.equal(await page.locator('#health select[name="workouts"] option').count(), 2);
    // With two devices for steps, no source is pre-selected to avoid double counts.
    assert.equal(await page.inputValue('#health select[name="steps"]'), "");
    assert.equal(await page.inputValue('#health select[name="sleep"]'), "0");
    assert.equal(await page.inputValue('#health select[name="restingHeartRate"]'), "0");
    assert.equal(await page.inputValue('#health select[name="hrv"]'), "0");
    assert.equal(await page.inputValue('#health select[name="weight"]'), "0");
    assert.equal(await page.inputValue('#health select[name="workouts"]'), "0");

    // Clear preview before saving: weight, heart, workouts and daily totals.
    const preview = page.locator("#health .health-preview");
    assert.match(await preview.innerText(), /Vista previa antes de guardar/);
    const weightPreview = await preview.locator('[data-preview="weight"]').innerText();
    assert.match(weightPreview, /2 días · mediana diaria/);
    assert.match(weightPreview, /2026-12-15[\s\S]*81 kg/);
    assert.match(weightPreview, /2026-12-16[\s\S]*80,6 kg/);
    assert.match(weightPreview, /se conserva el tuyo/);
    const heartPreview = await preview.locator('[data-preview="heart"]').innerText();
    assert.match(heartPreview, /Frecuencia cardiaca en reposo · 2 días · 56–59 lpm · promedio 57,5 lpm/);
    assert.match(heartPreview, /Variable|Variabilidad del ritmo cardiaco \(HRV\) · 1 día · 42 ms/);
    const workoutPreview = await preview.locator('[data-preview="workouts"]').innerText();
    assert.match(workoutPreview, /2 entrenamientos · 77 min/);
    assert.match(workoutPreview, /Carrera · 32 min/);
    assert.match(workoutPreview, /Entrenamiento funcional · 45 min/);
    assert.match(workoutPreview, /no crean series detalladas/);
    const dailyPreview = await preview.locator('[data-preview="daily"]').innerText();
    assert.match(dailyPreview, /Sueño[\s\S]*1 día · 8 h/);
    assert.match(await page.locator("#health .estimate").innerText(), /8 datos nuevos en 2 días\. 0 existentes o fuera de rango omitidos\. Desde 2026-12-15 hasta 2026-12-16\./);

    await page.selectOption('#health select[name="steps"]', "0");
    await page.waitForFunction(
      () => !document.querySelector("#health button.primary")?.disabled,
    );
    assert.match(await page.locator("#health .estimate").innerText(), /9 datos nuevos en 2 días\. 0 existentes/);
    await page.locator("#health button.primary").click();
    await page.waitForFunction(() => !!JSON.parse(localStorage.getItem("freebody-v1"))?.daily);
    let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("freebody-v1")));
    assert.equal(saved.daily["2026-12-15"].steps, 1200);
    assert.equal(saved.daily["2026-12-15"].restingHeartRate, 59);
    assert.equal(saved.daily["2026-12-16"].restingHeartRate, 56);
    assert.equal(saved.daily["2026-12-15"].hrv, 42);
    assert.equal(saved.daily["2026-12-16"].sleep, 8);
    const weights = saved.entries.filter((e) => e.kind === "weight");
    assert.equal(weights.length, 2);
    assert.deepEqual(weights.map((e) => e.value).sort((a, b) => a - b), [80.6, 81]);
    assert.equal(weights.find((e) => e.value === 81).at, "2026-12-16T01:00:00.000Z");
    assert.equal(weights.find((e) => e.value === 80.6).at, "2026-12-16T12:00:00.000Z");
    assert.ok(weights.every((e) => e.note === "Apple Salud · peso"));
    const workouts = saved.entries.filter((e) => e.kind === "run" || e.kind === "sport");
    assert.equal(workouts.length, 2);
    const run = workouts.find((e) => e.kind === "run");
    assert.equal(run.value, 32);
    assert.equal(run.at, "2026-12-15T23:00:00.000Z");
    assert.equal(run.note, "Apple Salud · Carrera");
    const strength = workouts.find((e) => e.kind === "sport");
    assert.equal(strength.value, 45);
    assert.equal(strength.at, "2026-12-16T13:00:00.000Z");
    assert.equal(strength.note, "Apple Salud · Entrenamiento funcional");

    await page.evaluate(() => document.querySelector("dialog")?.close());
    await openHealth();
    await page.locator("#health input[type=file]").setInputFiles(rawXml);
    await page.waitForSelector('#health select[name="steps"]');
    await page.selectOption('#health select[name="steps"]', "0");
    await page.waitForFunction(() =>
      document.querySelector("#health .estimate")?.textContent?.includes("0 datos nuevos"),
    );
    assert.equal(await page.locator("#health button.primary").isDisabled(), true);
    assert.match(await page.locator("#health .estimate").innerText(), /0 datos nuevos en 0 días\. 9 existentes o fuera de rango omitidos\./);
    assert.match(await page.locator("#health .health-preview").innerText(), /No hay datos nuevos\. 9 valores existentes o fuera de rango se omitirán\./);
    saved = await page.evaluate(() => JSON.parse(localStorage.getItem("freebody-v1")));
    assert.equal(saved.daily["2026-12-15"].steps, 1200);
    assert.equal(saved.daily["2026-12-16"].sleep, 8);
    assert.equal(saved.entries.length, 4);
    assert.deepEqual(errors, []);
    console.log("PASS Apple Health ZIP and XML: weight, resting heart rate, HRV, workouts, clear preview and duplicate protection");
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

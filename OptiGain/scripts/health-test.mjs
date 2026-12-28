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

const record = (type, source, value, unit, start, end) =>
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
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<HealthData locale="es_CO">
${step("Apple Watch", "500", "10")}
${step("Apple Watch", "500", "10")}
${step("Apple Watch", "700", "11")}
${step("iPhone", "300", "12")}
${sleep("2026-12-15 23:00:00 -0500", "2026-12-16 01:00:00 -0500")}
${sleep("2026-12-16 00:30:00 -0500", "2026-12-16 07:00:00 -0500")}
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
      viewport: { width: 1280, height: 780 },
      timezoneId: "America/Bogota",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(15000);
    await page.clock.setFixedTime(new Date("2026-12-16T15:00:00Z"));
    await page.goto(url);
    await page.waitForSelector(".hero");
    const openHealth = async () => {
      await page.locator('[data-action="graph"]').first().click();
      await page.locator('[data-action="health"]').first().click();
      await page.waitForSelector("#health input[type=file]");
    };
    await openHealth();
    const input = page.locator("#health input[type=file]");
    assert.equal(await input.getAttribute("accept"), ".xml,.zip,application/zip,text/xml");
    await input.setInputFiles(exportZip);
    await page.waitForSelector('#health select[name="steps"]');
    assert.equal(await page.locator('#health select[name="steps"] option').count(), 3);
    assert.equal(await page.locator('#health select[name="sleep"] option').count(), 2);
    // With two devices for steps, no source is pre-selected to avoid double counts.
    assert.equal(await page.inputValue('#health select[name="steps"]'), "");
    assert.equal(await page.inputValue('#health select[name="sleep"]'), "0");
    assert.match(await page.locator("#health .estimate").innerText(), /1 valores nuevos en 1 días/);
    await page.selectOption('#health select[name="steps"]', "0");
    await page.waitForFunction(
      () => !document.querySelector("#health button.primary")?.disabled,
    );
    assert.match(await page.locator("#health .estimate").innerText(), /2 valores nuevos en 2 días/);
    await page.locator("#health button.primary").click();
    await page.waitForFunction(() => !!JSON.parse(localStorage.getItem("freebody-v1"))?.daily);
    let daily = await page.evaluate(
      () => JSON.parse(localStorage.getItem("freebody-v1")).daily,
    );
    assert.equal(daily["2026-12-15"].steps, 1200);
    assert.equal(daily["2026-12-16"].sleep, 8);

    await page.evaluate(() => document.querySelector("dialog")?.close());
    await openHealth();
    await page.locator("#health input[type=file]").setInputFiles(rawXml);
    await page.waitForSelector('#health select[name="steps"]');
    await page.selectOption('#health select[name="steps"]', "0");
    await page.waitForFunction(() =>
      document.querySelector("#health .estimate")?.textContent?.includes("0 valores nuevos"),
    );
    assert.equal(await page.locator("#health button.primary").isDisabled(), true);
    assert.match(await page.locator("#health .estimate").innerText(), /2 existentes/);
    daily = await page.evaluate(
      () => JSON.parse(localStorage.getItem("freebody-v1")).daily,
    );
    assert.equal(daily["2026-12-15"].steps, 1200);
    assert.equal(daily["2026-12-16"].sleep, 8);
    assert.deepEqual(errors, []);
    console.log("PASS Apple Health ZIP and XML, duplicate records, overlapping sleep, source choice");
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

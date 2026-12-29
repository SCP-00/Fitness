// Node 22.15+ · node --experimental-strip-types --test scripts/health-sources.test.mjs
// Synthetic records only. No persisted files, no browser, no health permissions.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The browser loads emitted ES modules. Resolve those imports to their TS
// originals for this source-level test runner, without a build or extra deps.
const ui = new URL("../ui/", import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(ui) && /^\.{1,2}\/.*\.js$/.test(specifier))
      specifier = specifier.slice(0, -3) + ".ts";
    return next(specifier, context);
  },
});
globalThis.window = new EventTarget();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true, value: { getItem: () => null, setItem: () => {} },
});
const { readHealth:parseHealth, bindHealth, importHealth } = await import("../ui/desktop/health.ts");
const model = await import("../ui/model.ts");
hook.deregister();

const stamp = (d, t, offset = "-0500") => `2024-03-${d} ${t}:00 ${offset}`;
const at = (t) => stamp("10", t);
const source = "Reloj de prueba";
function record(type, unit, value, start, end, src = source, extra = "") {
  return `<Record type="HK${unit ? "Quantity" : "Category"}TypeIdentifier${type}" sourceName="${src}" unit="${unit}" startDate="${start}" endDate="${end}" value="${value}" ${extra}/>`;
}
const steps = (value, start, end, src) => record("StepCount", "count", value, start, end, src);
const sleep = (stage, start, end, src) =>
  record("SleepAnalysis", "", "HKCategoryValueSleepAnalysis" + stage, start, end, src);
const meal = (value, time, extra = "", src = "BitePal") =>
  record("DietaryEnergyConsumed", "kcal", value, time, time, src, extra);
const file = (records) => new File([`<HealthData locale="es_CO">${records.join("\n")}</HealthData>`], "test.xml");
// Normalize the production preview buckets for the source-level assertions.
async function readHealth(...args){
 const {daily,overlaps}=await parseHealth(...args);
 const out=new Map();
 for(const [key,sources] of daily){
   const items=new Map();
   for(const [name,buckets] of sources){
     const days=new Map(),repeats=new Map();
     let repeated=0;
     for(const [day,b] of buckets){
       days.set(day,b.sum);
       if(b.duplicates){repeats.set(day,b.extra);repeated+=b.duplicates}
     }
     items.set(name,{days,repeats,repeated,overlaps:overlaps.get(name)});
   }
   out.set(key,items);
 }
 return out;
}
const parse = (records, local = false) => readHealth(file(records), local, () => true, () => {});
const values = (data, field, name = source) => Object.fromEntries(data.get(field).get(name).days);

test("step streams stay separate and repeated or overlapping windows only contribute once", async () => {
  const samples = [
    steps(100, at("08:00"), at("08:10")),
    steps(100, at("08:00"), at("08:10")),
    steps(80, at("08:05"), at("08:15")),
    steps(10, at("08:01"), at("08:02")),
    steps(600, at("08:00"), at("08:15"), "iPhone"),
    steps(12, at("08:30"), at("08:30")),
    steps(12, at("08:30"), at("08:30")),
  ];
  for (const rows of [samples, samples.toReversed()]) {
    const data = await parse(rows);
    assert.deepEqual(values(data, "steps"), { "2024-03-10": 152 });
    assert.equal(data.get("steps").get(source).overlaps, 4);
    assert.deepEqual(values(data, "steps", "iPhone"), { "2024-03-10": 600 });
  }
});

test("steps split at midnight, conserving an odd integer total across two dates", async () => {
  const data = await parse([
    steps(101, stamp("10", "04:55", "+0000"), stamp("10", "05:05", "+0000")),
  ]);
  assert.deepEqual(values(data, "steps"), { "2024-03-09": 51, "2024-03-10": 50 });
});

test("sleep counts stages once, subtracts wake intervals and ignores time in bed", async () => {
  const data = await parse([
    sleep("Asleep", stamp("09", "22:00"), at("06:00")),
    sleep("AsleepCore", stamp("09", "22:00"), at("02:00")),
    sleep("AsleepREM", at("02:00"), at("04:00")),
    sleep("AsleepDeep", at("04:00"), at("06:00")),
    sleep("Awake", at("03:00"), at("03:30")),
    sleep("Awake", at("03:10"), at("03:20")),
    sleep("InBed", stamp("09", "21:00"), at("07:30")),
    sleep("InBed", stamp("09", "21:00"), at("07:30"), "iPhone"),
  ]);
  assert.deepEqual(values(data, "sleep"), { "2024-03-10": 7.5 });
  assert.equal(data.get("sleep").has("iPhone"), false);
});

test("calendar boundaries follow the selected timezone, including DST", async () => {
  const prev = process.env.TZ;
  try {
    process.env.TZ = "America/New_York";
    const rows = [
      sleep("AsleepUnspecified", stamp("09", "23:00"), stamp("10", "12:30", "-0400")),
      meal(123, stamp("11", "04:18", "+0000")),
    ];
    const local = await parse(rows, true);
    assert.deepEqual(values(local, "sleep"), { "2024-03-10": 12, "2024-03-11": 0.5 });
    assert.deepEqual(values(local, "kcal", "BitePal"), { "2024-03-11": 123 });
    const co = await parse(rows);
    assert.deepEqual(values(co, "sleep"), { "2024-03-10": 12.5 });
    assert.deepEqual(values(co, "kcal", "BitePal"), { "2024-03-10": 123 });
  } finally {
    if (prev === undefined) delete process.env.TZ;
    else process.env.TZ = prev;
  }
});

test("an afternoon nap never locks the next day's sleep before it can be imported", async () => {
  const clock = Date.now;
  try {
    Date.now = () => Date.parse("2024-03-10T16:00:00-05:00");
    const rows = [sleep("Asleep", at("00:00"), at("06:00")),
      sleep("Asleep", at("14:00"), at("14:30"))];
    assert.deepEqual(values(await parse(rows), "sleep"), { "2024-03-10": 6 });
    Date.now = () => Date.parse("2024-03-11T08:00:00-05:00");
    rows.push(sleep("Asleep", at("23:00"), stamp("11", "06:30")));
    assert.deepEqual(values(await parse(rows), "sleep"), { "2024-03-10": 6, "2024-03-11": 8 });
  } finally {
    Date.now = clock;
  }
});

test("matching food records are reversible candidates, distinct servings remain separate", async () => {
  const data = await parse([
    meal(250, at("10:45")),
    meal(250, at("10:45")),
    meal(250, at("10:45"), 'creationDate="2024-03-10 10:46:00 -0500"'),
    meal(250, at("10:45"), "", "Other"),
    record("DietaryProtein", "g", 25.5, at("10:45"), at("10:45"), "BitePal"),
    record("DietaryProtein", "g", 25.5, at("10:45"), at("10:45"), "BitePal"),
  ]);
  assert.deepEqual(values(data, "kcal", "BitePal"), { "2024-03-10": 500 });
  assert.deepEqual(values(data, "kcal", "Other"), { "2024-03-10": 250 });
  assert.deepEqual(values(data, "protein", "BitePal"), { "2024-03-10": 25.5 });
  assert.equal(data.get("kcal").get("BitePal").repeats.get("2024-03-10"), 250);
  assert.equal(data.get("protein").get("BitePal").repeated, 1);
});

test("UTF-8 chunk breaks, invalid date, future sample, wrong unit and partial XML", async () => {
  const bad = "2024-02-31 08:00:00 -0500";
  const future = "9999-12-30 12:00:00 +0000";
  const xml = await file([
    meal(100, bad), meal(200, future),
    record("DietaryEnergyConsumed", "g", 300, at("06:00"), at("06:00")),
    steps(55, at("09:00"), at("10:00"), "Muñeca"),
  ]).text();
  const bytes = new TextEncoder().encode(xml);
  const split = { stream: () => new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
      controller.close();
    },
  }) };
  const data = await readHealth(split, false, () => true, () => {});
  assert.equal(data.size, 1);
  assert.deepEqual(values(data, "steps", "Muñeca"), { "2024-03-10": 55 });
  await assert.rejects(readHealth(new Blob([xml.slice(0, -1)]), false, () => true, () => {}), /XML/);
  await assert.rejects(readHealth(split, false, () => false, () => {}), /Cancelado/);
});

test("manual data wins, source selection is explicit, preview is non-destructive and reimport is idempotent", async () => {
  model.save({ daily: { "2024-03-10": { sleep: 8 } } });
  const field = { files: [file([
    sleep("Asleep", at("00:00"), at("06:00")),
    steps(55, at("09:00"), at("10:00")),
    steps(85, at("09:00"), at("10:00"), "iPhone"),
    meal(100, at("09:00")), meal(100, at("09:00")),
  ])] };
  const toggle = { checked: false, dataset: {} };
  const picks = { steps: {value: ""}, sleep: {value: "0"}, kcal: {value: "0"} };
  const panel = {
    insertAdjacentHTML() {},
    querySelector(selector) {
      if (selector === '[data-repeat="kcal"]') return { querySelector: () => toggle };
      return picks[selector.match(/select\[name="(\w+)"\]/)?.[1]] ?? null;
    },
  };
  const submit = {}, message = {};
  const controls = {
    'input[type="file"]': field, "#health-zone": { value: "co" },
    "#health-summary": { querySelector: () => ({ replaceChildren() {} }) },
    ".health-preview": {}, ".sources": panel, ".estimate": message, "button.primary": submit,
  };
  const form = { isConnected: true, closest: () => true, querySelector: (k) => controls[k] };
  bindHealth(form);
  await field.onchange();
  assert.match(message.textContent, /varias fuentes/);
  assert.match(message.textContent, /100 kcal/);
  assert.equal(model.db.daily["2024-03-10"].steps, undefined);
  assert.equal(model.db.daily["2024-03-10"].kcal, undefined);
  toggle.checked = true;
  picks.steps.value = "0";
  panel.onchange();
  importHealth(form);
  assert.deepEqual(model.db.daily, { "2024-03-10": { sleep: 8, steps: 55, kcal: 200 } });
  await field.onchange();
  assert.equal(submit.disabled, true);
  assert.throws(() => importHealth(form), /Revisa/);
});

import { run } from "./browser.mjs";
import assert from "node:assert/strict";

await run(async (browser, url) => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 860 },
    timezoneId: "America/Bogota",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.clock.setFixedTime(new Date("2026-12-16T15:00:00Z"));
  await page.goto(url);
  await page.waitForSelector(".hero");

  // Pure local calculations: goals, weight trend and weekly adherence.
  const calc = await page.evaluate(async () => {
    const mod = await import("/desktop/goals.js");
    const base = {
      location: "home",
      gear: { home: {}, gym: {}, park: {} },
      technique: 1,
      condition: 2,
      goal: "muscle",
      minutes: 25,
      focus: "all",
      history: [],
      entries: [],
      live: null,
      agenda: {},
      daily: {},
      activeDaysGoal: 4,
    };
    const entries = [
      { id: "w1", at: "2026-12-16T13:00:00Z", kind: "weight", value: 81.4, note: "" },
      { id: "w2", at: "2026-12-16T14:00:00Z", kind: "weight", value: 81.6, note: "" },
      { id: "w0", at: "2026-11-25T13:00:00Z", kind: "weight", value: 83, note: "" },
      { id: "w3", at: "2026-12-02T13:00:00Z", kind: "weight", value: 82.5, note: "" },
      { id: "w4", at: "2026-12-09T13:00:00Z", kind: "weight", value: 82, note: "" },
      { id: "h1", at: "2026-12-01T13:00:00Z", kind: "height", value: 178, note: "" },
      { id: "a1", at: "2026-12-15T13:00:00Z", kind: "walk", value: 30, note: "" },
    ];
    const history = [
      { id: "s1", at: "2026-12-10T13:00:00Z", location: "home", seconds: 600, sets: [{ id: "pushup", grams: 0, reps: 8, rir: 2, target: 1, warm: false }] },
      { id: "s2", at: "2026-12-12T13:00:00Z", location: "home", seconds: 600, sets: [{ id: "squat", grams: 0, reps: 8, rir: 2, target: 1, warm: false }] },
      { id: "s3", at: "2026-12-14T13:00:00Z", location: "home", seconds: 600, sets: [{ id: "squat", grams: 0, reps: 5, rir: 2, target: 1, warm: true }] },
    ];
    const state = {
      ...base,
      entries,
      history,
      archive: {
        id: "symmetry",
        ledger: [],
        profile: {
          birthDate: "1992-05-10",
          weightRange: [80, 85],
          reference: {},
          maxPullups: 0,
          reported: "2026-11-01",
          gear: {},
          preferred: {},
          goal: "muscle",
          condition: 2,
          technique: 2,
          focus: "all",
          location: "home",
        },
      },
      daily: {
        "2026-12-10": { kcal: 2800, protein: 150 },
        "2026-12-12": { protein: 150 },
        "2026-12-14": { kcal: 3000, protein: 90 },
        "2026-12-15": { kcal: 2500 },
      },
    };
    const now = new Date("2026-12-16T15:00:00Z");
    const muscle = mod.estimateTargets(state, now);
    const habitNoProfile = mod.estimateTargets({ ...state, goal: "habit", archive: undefined }, now);
    const endurance = mod.estimateTargets({ ...state, goal: "endurance" }, now);
    const trend = mod.weightTrend(state, now);
    const flatTrend = mod.weightTrend(
      { ...state, entries: entries.filter((e) => e.kind === "height") },
      now,
    );
    const noWeight = mod.weightTrend(
      { ...state, archive: undefined, entries: entries.filter((e) => e.kind === "height") },
      now,
    );
    const shortTrend = mod.weightTrend(
      {
        ...state,
        entries: [
          { id: "x1", at: "2026-12-15T13:00:00Z", kind: "weight", value: 81, note: "" },
          { id: "x2", at: "2026-12-16T13:00:00Z", kind: "weight", value: 81.2, note: "" },
        ],
      },
      now,
    );
    const adherence = mod.weeklyAdherence(state, muscle, now);
    const noGoal = mod.weeklyAdherence({ ...state, activeDaysGoal: undefined, agenda: { "2026-12-16": { kind: "strength", location: "home", minutes: 25, focus: "all" } } }, muscle, now);
    return { muscle, habitNoProfile, endurance, trend, flatTrend, noWeight, shortTrend, adherence, noGoal };
  });

  // Hipertrofia: 81,5 kg (mediana de los dos pesajes de hoy), hombre 34 años, 178 cm,
  // 3 días activos en 7 (2 de fuerza + 1 caminata) -> factor 1,375.
  assert.equal(calc.muscle.weightKg, 81.5);
  assert.match(calc.muscle.weightNote, /último pesaje \(2026-12-16\).*81,5 kg/);
  assert.deepEqual(
    { value: calc.muscle.protein.value, min: calc.muscle.protein.min, max: calc.muscle.protein.max },
    { value: 147, min: 130, max: 179 },
  );
  assert.match(calc.muscle.protein.detail, /1,8 g\/kg × 81,5 kg · meta Hipertrofia/);
  assert.equal(calc.muscle.energy.value, 2670);
  assert.equal(calc.muscle.energy.min, 2400);
  assert.equal(calc.muscle.energy.max, 2930);
  assert.match(calc.muscle.energy.detail, /Mifflin-St Jeor \(hombre\).*1,375.*3 días activos en 7.*10 % extra por tu meta Hipertrofia/);

  // Sin perfil ni estatura: estimación por peso, clara y con la meta aplicada.
  assert.equal(calc.habitNoProfile.protein.value, 98);
  assert.equal(calc.habitNoProfile.energy.value, 2450);
  assert.match(calc.habitNoProfile.energy.detail, /30 kcal\/kg × 81,5 kg.*mantenimiento por tu meta Crear hábito.*Falta estatura o fecha de nacimiento/);
  assert.equal(calc.endurance.protein.value, 114);
  assert.equal(calc.endurance.energy.value, 2540);
  assert.match(calc.endurance.energy.detail, /5 % extra por tu meta Resistencia muscular/);

  // Tendencia: 83 -> 82,5 -> 82 -> 81,5 en 7 días exactos = -0,5 kg/semana.
  assert.equal(calc.trend.points, 4);
  assert.equal(calc.trend.spanDays, 21);
  assert.equal(calc.trend.weeklyKg, -0.5);
  assert.equal(calc.trend.firstKg, 83);
  assert.equal(calc.trend.lastKg, 81.5);
  assert.equal(calc.trend.latestKg, 81.5);
  assert.equal(calc.flatTrend.latestKg, 82.5);
  assert.match(calc.flatTrend.latestNote, /rango declarado en tu perfil de Symmetry/);
  assert.equal(calc.flatTrend.weeklyKg, null);
  assert.equal(calc.noWeight.latestKg, null);
  assert.equal(calc.noWeight.weeklyKg, null);
  assert.equal(calc.shortTrend.weeklyKg, null);
  assert.equal(calc.shortTrend.points, 2);

  // Adherencia: 2 sesiones con series de trabajo + 1 caminata = 3 días activos de 4.
  // El calentamiento de s3 no añade día. Registro en 4 de 7 días; solo el día 10 cae en ambos rangos.
  assert.deepEqual(calc.adherence.training, {
    activeDays: 3,
    target: 4,
    source: "goal",
    percent: 75,
    plannedDays: 0,
  });
  assert.equal(calc.adherence.logging.days, 4);
  assert.equal(calc.adherence.logging.percent, 57);
  assert.equal(calc.adherence.within.days, 1);
  assert.equal(calc.adherence.within.loggedDays, 4);
  assert.equal(calc.adherence.within.percent, 25);
  assert.equal(calc.noGoal.training.source, "plan");
  assert.equal(calc.noGoal.training.target, 1);
  assert.equal(calc.noGoal.training.percent, 300);

  // UI: Nutrición shows targets, trend, adherence and the explanation.
  await page.evaluate(async (state) => {
    const m = await import("/model.js");
    m.save(state);
  }, await page.evaluate(() => {
    const entries = [
      { id: "w1", at: "2026-12-16T13:00:00Z", kind: "weight", value: 81.4, note: "" },
      { id: "w2", at: "2026-12-16T14:00:00Z", kind: "weight", value: 81.6, note: "" },
      { id: "w0", at: "2026-11-25T13:00:00Z", kind: "weight", value: 83, note: "" },
      { id: "w3", at: "2026-12-02T13:00:00Z", kind: "weight", value: 82.5, note: "" },
      { id: "w4", at: "2026-12-09T13:00:00Z", kind: "weight", value: 82, note: "" },
      { id: "h1", at: "2026-12-01T13:00:00Z", kind: "height", value: 178, note: "" },
      { id: "a1", at: "2026-12-15T13:00:00Z", kind: "walk", value: 30, note: "" },
    ];
    const history = [
      { id: "s1", at: "2026-12-10T13:00:00Z", location: "home", seconds: 600, sets: [{ id: "pushup", grams: 0, reps: 8, rir: 2, target: 1, warm: false }] },
      { id: "s2", at: "2026-12-12T13:00:00Z", location: "home", seconds: 600, sets: [{ id: "squat", grams: 0, reps: 8, rir: 2, target: 1, warm: false }] },
    ];
    return {
      location: "home",
      gear: { home: {}, gym: {}, park: {} },
      technique: 1,
      condition: 2,
      goal: "muscle",
      minutes: 25,
      focus: "all",
      history,
      entries,
      live: null,
      agenda: {},
      daily: {
        "2026-12-10": { kcal: 2800, protein: 150 },
        "2026-12-12": { protein: 150 },
        "2026-12-14": { kcal: 3000, protein: 90 },
        "2026-12-15": { kcal: 2500 },
        "2026-12-16": { kcal: 1900, protein: 105 },
      },
      activeDaysGoal: 4,
      archive: {
        id: "symmetry",
        ledger: [],
        profile: {
          birthDate: "1992-05-10",
          weightRange: [80, 85],
          reference: {},
          maxPullups: 0,
          reported: "2026-11-01",
          gear: {},
          preferred: {},
          goal: "muscle",
          condition: 2,
          technique: 2,
          focus: "all",
          location: "home",
        },
      },
    };
  }));
  await page.locator('[data-action="food"]').first().click();
  await page.waitForSelector("#daily-goals");
  const panel = await page.locator("#daily-goals").innerText();
  assert.match(panel, /OBJETIVOS DIARIOS · CÁLCULO LOCAL/);
  assert.match(panel, /Proteína diaria/);
  const proteinCard = await page.locator('[data-goal="protein"]').innerText();
  assert.match(proteinCard, /147 g/);
  assert.match(proteinCard, /1,8 g\/kg × 81,5 kg · meta Hipertrofia/);
  assert.match(proteinCard, /Hoy registrado: 105 g/);
  const energyCard = await page.locator('[data-goal="energy"]').innerText();
  assert.match(energyCard, /2\.670 kcal/);
  assert.match(energyCard, /Rango orientativo 2\.400–2\.930 kcal/);
  assert.match(energyCard, /Mifflin-St Jeor \(hombre\)/);
  assert.match(energyCard, /Hoy registrado: 1\.900 kcal/);
  const trendText = await page.locator("#weight-trend").innerText();
  assert.match(trendText, /81,5 kg/);
  assert.match(trendText, /−0,5 kg\/semana/);
  assert.match(trendText, /De 83 a 81,5 kg en 21 días/);
  assert.match(trendText, /no mide grasa, músculo ni agua/);
  const adherenceText = await page.locator("#weekly-adherence").innerText();
  assert.match(adherenceText, /3 de 4 días activos/);
  assert.match(adherenceText, /75 %/);
  assert.match(adherenceText, /5 de 7 días/);
  assert.match(adherenceText, /71 %/);
  assert.match(adherenceText, /1 de 5 días registrados/);
  assert.match(adherenceText, /20 %/);
  assert.match(adherenceText, /proteína 130–179 g y energía 2\.400–2\.930 kcal/);
  assert.match(panel, /Cálculo local con tus registros; no se envía nada/);

  // Change goal: targets update from the same local data.
  await page.evaluate(async () => {
    const m = await import("/model.js");
    m.save({ goal: "habit" });
  });
  await page.locator('[data-action="home"]').first().click();
  await page.waitForSelector(".hero");
  await page.locator('[data-action="food"]').first().click();
  await page.waitForSelector("#daily-goals");
  const changed = await page.locator("#daily-goals").innerText();
  assert.match(changed, /98 g/);
  assert.match(changed, /meta Crear hábito/);
  assert.match(changed, /mantenimiento por tu meta Crear hábito/);
  assert.match(changed, /2\.420 kcal/);
  assert.deepEqual(errors, []);
  console.log("PASS objetivos diarios, tendencia de peso y adherencia semanal con cálculo local");
});

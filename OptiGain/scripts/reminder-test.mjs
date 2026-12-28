import { run } from "./browser.mjs";
import assert from "node:assert/strict";

await run(async (browser, url) => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 780 },
    timezoneId: "America/Bogota",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.clock.setFixedTime(new Date("2026-12-28T12:00:00Z"));
  await page.goto(url);
  await page.waitForSelector(".hero");

  // Pure schedule: strength days only, pending today, next 14 days only.
  const days = await page.evaluate(async () => {
    const mod = await import("/desktop/automatic.js");
    const state = {
      location: "home",
      gear: { home: {}, gym: {}, park: {} },
      goal: "habit",
      technique: 1,
      condition: 1,
      minutes: 25,
      focus: "all",
      history: [],
      entries: [],
      live: null,
      agenda: {
        "2026-12-28": { kind: "strength", location: "home", minutes: 25, focus: "all" },
        "2026-12-29": { kind: "rest" },
        "2026-12-30": {
          kind: "strength",
          location: "gym",
          minutes: 60,
          focus: "pull",
          movedFrom: "2026-12-29",
        },
        "2027-01-05": { kind: "strength", location: "park", minutes: 30, focus: "all" },
        "2027-01-15": { kind: "strength", location: "home", minutes: 25, focus: "all" },
      },
    };
    const result = mod.reminderDays(state, new Date("2026-12-28T12:00:00Z"));
    const completed = mod.reminderDays(
      {
        ...state,
        history: [
          {
            id: "session",
            at: "2026-12-28T11:00:00Z",
            location: "home",
            seconds: 60,
            sets: [{ id: "squat", grams: 0, reps: 5, rir: 2, target: 1, warm: false }],
          },
        ],
      },
      new Date("2026-12-28T12:00:00Z"),
    );
    const live = mod.reminderDays(
      { ...state, live: { session: { at: "2026-12-28T11:30:00Z", sets: [] } } },
      new Date("2026-12-28T12:00:00Z"),
    );
    return { result, completed, live };
  });
  assert.deepEqual(Object.keys(days.result), ["2026-12-28", "2026-12-30", "2027-01-05"]);
  assert.equal(days.result["2026-12-28"].title, "OptiGain · Entrenamiento de hoy");
  assert.equal(
    days.result["2026-12-28"].body,
    "Casa · 25 min. Toca para abrir tu sesión.",
  );
  assert.equal(days.result["2026-12-30"].title, "OptiGain · Sesión reprogramada");
  assert.equal(
    days.result["2026-12-30"].body,
    "Gimnasio · 60 min. Toca para abrir tu sesión.",
  );
  assert.ok(!("2026-12-29" in days.result));
  assert.ok(!("2027-01-15" in days.result));
  assert.ok(!("2026-12-28" in days.completed));
  assert.ok("2026-12-30" in days.completed);
  assert.ok(!("2026-12-28" in days.live));
  assert.ok("2026-12-30" in days.live);

  // UI: save time and startup preference.
  await page.evaluate(async () => {
    const m = await import("/model.js");
    m.save({
      agenda: {
        "2026-12-28": { kind: "strength", location: "home", minutes: 25, focus: "all" },
        "2026-12-29": { kind: "rest" },
      },
    });
  });
  await page.reload();
  await page.waitForSelector(".hero");
  await page.locator('[data-action="calendar"]').first().click();
  await page.waitForSelector('[data-action="alarm"]');
  await page.locator('[data-action="alarm"]').click();
  await page.waitForSelector("#alarm");
  const modal = await page.locator("#alarm").innerText();
  assert.match(modal, /aunque cierres la ventana/);
  assert.match(modal, /Iniciar OptiGain con Windows en la bandeja/);
  assert.equal(await page.locator('#alarm [name="startup"]').isChecked(), true);
  await page.fill('#alarm [name="time"]', "07:30");
  await page.locator("#alarm button.primary").click();
  await page.waitForSelector("#alarm", { state: "hidden" });
  let state = await page.evaluate(() => JSON.parse(localStorage.getItem("freebody-v1")));
  assert.equal(state.reminderTime, "07:30");
  assert.equal(state.reminderStartup, true);

  await page.locator('[data-action="alarm"]').click();
  await page.waitForSelector("#alarm");
  assert.equal(await page.locator('#alarm [name="startup"]').isChecked(), true);
  await page.uncheck('#alarm [name="startup"]');
  await page.fill('#alarm [name="time"]', "08:15");
  await page.locator("#alarm button.primary").click();
  await page.waitForSelector("#alarm", { state: "hidden" });
  state = await page.evaluate(() => JSON.parse(localStorage.getItem("freebody-v1")));
  assert.equal(state.reminderTime, "08:15");
  assert.equal(state.reminderStartup, false);

  // Desktop bridge: automatic time sends the schedule only on training days.
  const calls = await page.evaluate(async () => {
    const calls = [];
    window.__calls = calls;
    window.__TAURI__ = {
      core: {
        invoke: async (name, args) => {
          calls.push([name, args]);
        },
      },
    };
    const m = await import("/model.js");
    const auto = await import("/desktop/automatic.js");
    m.save({ reminderTime: "07:30", reminderStartup: true });
    await auto.syncReminder(true);
    const before = calls.length;
    await auto.syncReminder();
    assertSameLength(calls.length, before);
    auto.notify(() => {
      throw new Error("No debe usar la notificación del navegador en escritorio");
    });
    await new Promise((r) => setTimeout(r, 30));
    const notified = JSON.parse(localStorage.getItem("freebody-v1")).lastReminder;
    m.save({ reminderTime: undefined, reminderStartup: false });
    await auto.syncReminder(true);
    return { calls, notified };
    function assertSameLength(a, b) {
      if (a !== b) throw new Error("Sincronización repetida");
    }
  });
  const sync = calls.calls.find(([name]) => name === "reminder_sync");
  assert.ok(sync, "Debe invocar reminder_sync");
  assert.equal(sync[1].request.time, "07:30");
  assert.equal(sync[1].request.startup, true);
  assert.deepEqual(Object.keys(sync[1].request.days), ["2026-12-28"]);
  assert.equal(
    sync[1].request.days["2026-12-28"].body,
    "Casa · 25 min. Toca para abrir tu sesión.",
  );
  const cleared = calls.calls.at(-1);
  assert.deepEqual(cleared[1].request, { time: "", startup: false, days: {} });
  assert.equal(calls.notified, undefined);
  assert.deepEqual(errors, []);
  console.log(
    "PASS recordatorio: días de entrenamiento, modal y arranque, puente nativo y limpieza",
  );
});

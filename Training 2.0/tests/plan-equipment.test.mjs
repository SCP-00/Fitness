/**
 * Training 2.0 — week projection for equipment changes.
 *
 * Uses the shared demo state (three days, Casa and Fuera de casa) and pins:
 *   · the base profile when nothing changes;
 *   · `solo-hoy` on one day only, then expired when the civil day advances;
 *   · `desde-hoy` recalculating every pending day, superseded by a later change;
 *   · finished sessions and recorded sets preserved;
 *   · a missing compatible substitute reported, never invented.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { createDemoState } from "../src/state/demo.mjs";
import {
  DEMO_SUBSTITUTES,
  applyGearChange,
  cancelGearChange,
  effectiveProfileId,
  equipmentChangeResolved,
  equipmentForDay,
  planWeek,
} from "../src/domain/plan-equipment.mjs";

function baseInput(overrides = {}) {
  const state = createDemoState();
  return {
    today: state.today,
    week: state.week,
    exercises: state.exercises,
    profiles: state.profiles,
    baseProfileId: "home",
    changes: [],
    substitutes: DEMO_SUBSTITUTES,
    ...overrides,
  };
}

const dayOf = (projection, day) =>
  projection.days.find((candidate) => candidate.day === day);

const entryOf = (projectedDay, id) =>
  projectedDay.exercises.find(
    (entry) => entry.id === id || entry.changedFrom === id,
  );

test("keeps the base profile across the three demo days", () => {
  const projection = planWeek(baseInput());
  assert.equal(projection.days.length, 3);
  assert.equal(projection.temporary, null);
  for (const day of projection.days) {
    assert.equal(day.profileId, "home");
    assert.equal(day.status, "planned");
    assert.equal(day.preserved, false);
    assert.equal(day.changed, false);
    assert.deepEqual(day.unavailable, []);
    for (const entry of day.exercises) assert.equal(entry.status, "planned");
  }
});

test("solo-hoy changes only the chosen day and keeps its substitutes", () => {
  const input = baseInput({
    changes: [{ profileId: "away", scope: "today", appliedOn: "2026-11-23" }],
  });
  const projection = planWeek(input);

  const monday = dayOf(projection, "2026-11-23");
  assert.equal(monday.profileId, "away");
  assert.equal(monday.changed, true);

  const press = entryOf(monday, "dumbbell-floor-press");
  assert.equal(press.id, "push-ups");
  assert.equal(press.status, "substitute");
  assert.equal(press.changedFrom, "dumbbell-floor-press");

  const dips = entryOf(monday, "dips");
  assert.equal(dips.id, "push-ups");
  assert.equal(dips.status, "substitute");

  const pullUps = entryOf(monday, "pull-ups");
  assert.equal(pullUps.status, "needs-review");
  assert.deepEqual(pullUps.missingGear, ["pull-up-bar"]);
  assert.equal(pullUps.available, false);

  assert.equal(monday.unavailable.length, 1);
  assert.equal(monday.unavailable[0].id, "pull-ups");
  assert.match(monday.unavailable[0].reason, /sustituto compatible/);

  for (const later of ["2026-11-25", "2026-11-27"]) {
    const day = dayOf(projection, later);
    assert.equal(day.profileId, "home");
    assert.equal(day.changed, false);
    assert.deepEqual(day.unavailable, []);
    for (const entry of day.exercises) assert.equal(entry.status, "planned");
  }
});

test("solo-hoy expires when the local civil day advances", () => {
  const projection = planWeek(
    baseInput({
      today: "2026-11-24",
      changes: [{ profileId: "away", scope: "today", appliedOn: "2026-11-23" }],
    }),
  );

  assert.deepEqual(projection.temporary, {
    profileId: "away",
    appliedOn: "2026-11-23",
    active: false,
  });
  const monday = dayOf(projection, "2026-11-23");
  assert.equal(monday.profileId, "home");
  assert.equal(monday.changed, false);
  for (const entry of monday.exercises) assert.equal(entry.status, "planned");
});

test("desde-hoy recalculates every pending day from its date", () => {
  const projection = planWeek(
    baseInput({
      changes: [
        { profileId: "away", scope: "from-today", appliedOn: "2026-11-23" },
      ],
    }),
  );

  assert.deepEqual(projection.sustained, {
    profileId: "away",
    appliedOn: "2026-11-23",
  });

  for (const day of projection.days) {
    assert.equal(day.profileId, "away");
    assert.equal(day.status, "planned");
  }

  const wednesday = dayOf(projection, "2026-11-25");
  const splitSquat = entryOf(wednesday, "dumbbell-split-squat");
  assert.equal(splitSquat.id, "reverse-lunge");
  assert.equal(splitSquat.status, "substitute");
  const gluteBridge = entryOf(wednesday, "glute-bridge");
  assert.equal(gluteBridge.id, "glute-bridge");
  assert.equal(gluteBridge.status, "planned");

  const friday = dayOf(projection, "2026-11-27");
  assert.equal(friday.unavailable.length, 1);
  assert.equal(entryOf(friday, "pull-ups").status, "needs-review");
});

test("a later sustained change takes over from its own day", () => {
  const projection = planWeek(
    baseInput({
      changes: [
        { profileId: "away", scope: "from-today", appliedOn: "2026-11-23" },
        { profileId: "home", scope: "from-today", appliedOn: "2026-11-26" },
      ],
    }),
  );

  assert.equal(dayOf(projection, "2026-11-23").profileId, "away");
  assert.equal(dayOf(projection, "2026-11-25").profileId, "away");
  const friday = dayOf(projection, "2026-11-27");
  assert.equal(friday.profileId, "home");
  assert.equal(friday.changed, false);
  for (const entry of friday.exercises) assert.equal(entry.status, "planned");
});

test("preserves a finished session exactly as it was logged", () => {
  const input = baseInput({
    changes: [
      { profileId: "away", scope: "from-today", appliedOn: "2026-11-23" },
    ],
  });
  input.week = input.week.map((day, index) =>
    index === 0
      ? {
          ...day,
          status: "finished",
          recordedSets: { "dumbbell-floor-press": 3, "pull-ups": 2 },
        }
      : day,
  );

  const projection = planWeek(input);
  const monday = dayOf(projection, "2026-11-23");

  assert.equal(monday.status, "finished");
  assert.equal(monday.preserved, true);
  assert.deepEqual(
    monday.exercises.map((entry) => entry.id),
    ["dumbbell-floor-press", "pull-ups", "dips"],
  );
  for (const entry of monday.exercises) {
    assert.equal(entry.status, "preserved");
    assert.equal(entry.changedFrom, null);
  }
  assert.equal(entryOf(monday, "pull-ups").recordedSets, 2);
  assert.deepEqual(monday.unavailable, []);

  // Later pending days still receive the new profile.
  assert.equal(dayOf(projection, "2026-11-25").profileId, "away");
  assert.equal(
    entryOf(dayOf(projection, "2026-11-25"), "dumbbell-split-squat").status,
    "substitute",
  );
});

test("recorded sets keep their exercise while pending work adapts", () => {
  const input = baseInput({
    changes: [
      { profileId: "away", scope: "from-today", appliedOn: "2026-11-23" },
    ],
  });
  input.week = input.week.map((day, index) =>
    index === 1
      ? {
          ...day,
          status: "in-progress",
          recordedSets: { "dumbbell-split-squat": 2 },
        }
      : day,
  );

  const projection = planWeek(input);
  const wednesday = dayOf(projection, "2026-11-25");
  assert.equal(wednesday.status, "in-progress");

  const splitSquat = entryOf(wednesday, "dumbbell-split-squat");
  assert.equal(splitSquat.id, "dumbbell-split-squat");
  assert.equal(splitSquat.status, "recorded");
  assert.equal(splitSquat.recordedSets, 2);
  assert.equal(splitSquat.available, false);

  const gluteBridge = entryOf(wednesday, "glute-bridge");
  assert.equal(gluteBridge.status, "planned");
  assert.deepEqual(wednesday.unavailable, []);
});

test("marks an exercise with no compatible substitute for review", () => {
  const projection = planWeek(
    baseInput({
      changes: [
        { profileId: "away", scope: "from-today", appliedOn: "2026-11-23" },
      ],
      // The only alternate also needs the missing bar, so it is not chosen.
      substitutes: { ...DEMO_SUBSTITUTES, "pull-ups": ["band-pull-up"] },
      exercises: {
        ...createDemoState().exercises,
        "band-pull-up": { name: "Dominada asistida", gear: ["pull-up-bar"] },
      },
    }),
  );

  const pullUps = entryOf(dayOf(projection, "2026-11-23"), "pull-ups");
  assert.equal(pullUps.id, "pull-ups");
  assert.equal(pullUps.status, "needs-review");
  assert.deepEqual(pullUps.missingGear, ["pull-up-bar"]);
  assert.equal(dayOf(projection, "2026-11-23").unavailable.length, 1);
});

test("reports an exercise missing from the catalog instead of inventing it", () => {
  const input = baseInput();
  input.week = input.week.map((day, index) =>
    index === 0
      ? { ...day, exerciseIds: [...day.exerciseIds, "mystery-lift"] }
      : day,
  );

  const projection = planWeek(input);
  const monday = dayOf(projection, "2026-11-23");
  const mystery = entryOf(monday, "mystery-lift");
  assert.equal(mystery.status, "needs-review");
  assert.match(monday.unavailable[0].reason, /no contiene este ejercicio/);
});

test("solo-hoy wins over a sustained change on its own day", () => {
  const projection = planWeek(
    baseInput({
      changes: [
        { profileId: "away", scope: "from-today", appliedOn: "2026-11-23" },
        { profileId: "home", scope: "today", appliedOn: "2026-11-23" },
      ],
    }),
  );
  assert.equal(dayOf(projection, "2026-11-23").profileId, "home");
  assert.equal(dayOf(projection, "2026-11-25").profileId, "away");
});

test("effectiveProfileId is pure and day-scoped", () => {
  const changes = [
    { profileId: "away", scope: "from-today", appliedOn: "2026-11-23" },
    { profileId: "home", scope: "today", appliedOn: "2026-11-25" },
  ];
  assert.equal(
    effectiveProfileId({
      day: "2026-11-25",
      today: "2026-11-25",
      baseProfileId: "home",
      changes,
    }),
    "home",
  );
  assert.equal(
    effectiveProfileId({
      day: "2026-11-27",
      today: "2026-11-25",
      baseProfileId: "home",
      changes,
    }),
    "away",
  );
  assert.equal(
    effectiveProfileId({
      day: "2026-11-25",
      today: "2026-11-26",
      baseProfileId: "home",
      changes,
    }),
    "away",
  );
});

// ── Equipment by piece: gear IDs, civil-day scope and a revision ──────────

const excludeBarToday = {
  gearId: "pull-up-bar",
  action: "exclude",
  scope: "today",
  appliedOn: "2026-11-23",
};

const equipmentInput = (overrides = {}) => ({
  day: "2026-11-23",
  today: "2026-11-23",
  baseProfileId: "home",
  profiles: createDemoState().profiles,
  changes: [],
  ...overrides,
});

test("unchecking one bar for today leaves the rest and the later days alone", () => {
  const projection = planWeek(baseInput({ changes: [excludeBarToday] }));
  const monday = dayOf(projection, "2026-11-23");

  assert.deepEqual(monday.equipment.gear, ["dip-bars", "dumbbells"]);
  assert.notEqual(monday.equipment.revision, projection.equipment.baseRevision);
  assert.deepEqual(projection.equipment.excluded, ["pull-up-bar"]);
  assert.equal(entryOf(monday, "pull-ups").status, "needs-review");
  assert.equal(entryOf(monday, "dumbbell-floor-press").status, "planned");
  assert.equal(projection.equipment.temporary[0].active, true);

  // The exclusion is today-only: Friday keeps the bar and the base revision.
  const friday = dayOf(projection, "2026-11-27");
  assert.equal(friday.equipment.revision, projection.equipment.baseRevision);
  assert.equal(entryOf(friday, "pull-ups").status, "planned");
});

test("checking the bar again the same day restores the base inventory", () => {
  const changes = applyGearChange(applyGearChange([], excludeBarToday), {
    ...excludeBarToday,
    action: "include",
  });
  const projection = planWeek(baseInput({ changes }));
  const monday = dayOf(projection, "2026-11-23");

  assert.equal(monday.equipment.revision, projection.equipment.baseRevision);
  assert.deepEqual(projection.equipment.excluded, []);
  assert.equal(entryOf(monday, "pull-ups").status, "planned");
});

test("the day-only exclusion expires when the civil day advances", () => {
  const projection = planWeek(
    baseInput({ today: "2026-11-24", changes: [excludeBarToday] }),
  );
  const monday = dayOf(projection, "2026-11-23");

  assert.deepEqual(monday.equipment.gear, [
    "dip-bars",
    "dumbbells",
    "pull-up-bar",
  ]);
  assert.equal(entryOf(monday, "pull-ups").status, "planned");
  assert.equal(projection.equipment.temporary[0].active, false);
  assert.equal(projection.equipment.excluded.length, 0);
});

test("a sustained per-piece change rules every pending day", () => {
  const projection = planWeek(
    baseInput({
      changes: [{ ...excludeBarToday, scope: "from-today" }],
    }),
  );

  for (const day of projection.days) {
    assert.equal(day.equipment.gear.includes("pull-up-bar"), false);
  }
  assert.deepEqual(projection.equipment.sustained, [
    {
      gearId: "pull-up-bar",
      action: "exclude",
      appliedOn: "2026-11-23",
    },
  ]);
  assert.equal(
    entryOf(dayOf(projection, "2026-11-27"), "pull-ups").status,
    "needs-review",
  );
});

test("cancelling a gear draft removes it instead of appending the opposite", () => {
  const changes = applyGearChange([], excludeBarToday);
  const cancelled = cancelGearChange(changes, {
    gearId: "pull-up-bar",
    scope: "today",
    appliedOn: "2026-11-23",
  });
  assert.deepEqual(cancelled, []);

  const projection = planWeek(baseInput({ changes: cancelled }));
  assert.equal(
    dayOf(projection, "2026-11-23").equipment.revision,
    projection.equipment.baseRevision,
  );
  assert.equal(
    entryOf(dayOf(projection, "2026-11-23"), "pull-ups").status,
    "planned",
  );
});

test("recorded sets survive the bar being unchecked for today", () => {
  const input = baseInput({ changes: [excludeBarToday] });
  input.week = input.week.map((day, index) =>
    index === 0
      ? {
          ...day,
          status: "in-progress",
          recordedSets: { "pull-ups": 2 },
        }
      : day,
  );

  const projection = planWeek(input);
  const monday = dayOf(projection, "2026-11-23");
  const pullUps = entryOf(monday, "pull-ups");

  assert.equal(pullUps.id, "pull-ups");
  assert.equal(pullUps.status, "recorded");
  assert.equal(pullUps.recordedSets, 2);
  assert.equal(pullUps.available, false);
  assert.equal(entryOf(monday, "dumbbell-floor-press").status, "planned");
  assert.deepEqual(monday.unavailable, []);
});

test("a finished session stays preserved although the gear changed", () => {
  const input = baseInput({ changes: [excludeBarToday] });
  input.week = input.week.map((day, index) =>
    index === 0
      ? {
          ...day,
          status: "finished",
          recordedSets: { "pull-ups": 2, "dumbbell-floor-press": 3 },
        }
      : day,
  );

  const projection = planWeek(input);
  const monday = dayOf(projection, "2026-11-23");
  assert.equal(monday.preserved, true);
  for (const entry of monday.exercises) {
    assert.equal(entry.status, "preserved");
  }
  assert.deepEqual(
    monday.exercises.map((entry) => entry.id),
    ["dumbbell-floor-press", "pull-ups", "dips"],
  );
  assert.equal(entryOf(monday, "pull-ups").recordedSets, 2);
});

test("a per-piece include can extend a profile for the whole day", () => {
  const projection = planWeek(
    baseInput({
      changes: [
        {
          profileId: "away",
          scope: "from-today",
          appliedOn: "2026-11-23",
        },
        {
          gearId: "pull-up-bar",
          action: "include",
          scope: "from-today",
          appliedOn: "2026-11-23",
        },
      ],
    }),
  );
  const monday = dayOf(projection, "2026-11-23");
  assert.equal(monday.profileId, "away");
  assert.deepEqual(monday.equipment.gear, ["jump-rope", "pull-up-bar"]);
  assert.equal(entryOf(monday, "pull-ups").status, "planned");
  assert.equal(entryOf(monday, "dumbbell-floor-press").status, "substitute");
});

test("the equipment revision is stable for the same gear and changes with it", () => {
  const base = equipmentForDay(equipmentInput());
  const same = equipmentForDay(equipmentInput());
  assert.match(base.revision, /^eq1-[0-9a-f]{8}$/);
  assert.equal(base.revision, same.revision);
  assert.equal(base.excluded.length, 0);

  const withoutBar = equipmentForDay(
    equipmentInput({ changes: [excludeBarToday] }),
  );
  assert.notEqual(withoutBar.revision, base.revision);
  assert.deepEqual(withoutBar.excluded, ["pull-up-bar"]);

  const withRope = equipmentForDay(
    equipmentInput({
      changes: [
        {
          gearId: "jump-rope",
          action: "include",
          scope: "today",
          appliedOn: "2026-11-23",
        },
      ],
    }),
  );
  assert.notEqual(withRope.revision, base.revision);
  assert.deepEqual(withRope.added, ["jump-rope"]);
});

test("a session only settles the notice when it finished with that revision", () => {
  const equipment = equipmentForDay(equipmentInput());
  assert.equal(
    equipmentChangeResolved({ equipment, session: null }).resolved,
    false,
  );
  assert.equal(
    equipmentChangeResolved({
      equipment,
      session: { status: "in-progress", equipmentRevision: equipment.revision },
    }).resolved,
    false,
  );
  assert.equal(
    equipmentChangeResolved({
      equipment,
      session: { status: "finished", equipmentRevision: equipment.revision },
    }).resolved,
    true,
  );
  assert.equal(
    equipmentChangeResolved({
      equipment,
      session: { status: "finished", equipmentRevision: "eq1-deadbeef" },
    }).resolved,
    false,
  );
});

test("ignores an incomplete gear change instead of corrupting the history", () => {
  assert.deepEqual(
    applyGearChange([], {
      gearId: "pull-up-bar",
      action: "remove",
      scope: "today",
      appliedOn: "2026-11-23",
    }),
    [],
  );
  assert.deepEqual(
    applyGearChange([], {
      gearId: "pull-up-bar",
      action: "exclude",
      scope: "today",
      appliedOn: "23/11/2026",
    }),
    [],
  );
});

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
  effectiveProfileId,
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

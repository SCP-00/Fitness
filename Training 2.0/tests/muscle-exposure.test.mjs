/**
 * Training 2.0 — muscle exposure and declared effort.
 *
 * Pins what the map may count: registered sets per role and side, the effort
 * the athlete declared, and its own coverage. It also pins what it may never
 * say: no relative strength, no fatigue, no activation percentage, no
 * prescription — and an omitted side or an unmapped exercise is named instead
 * of guessed.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DECLARED_EFFORTS,
  EXPOSURE_ROLES,
  muscleExposure,
  rolesFromInvolvement,
  setsFromUnilateralSession,
} from "../src/domain/muscle-exposure.mjs";
import {
  DEMO_UNILATERAL_EXERCISES,
  createSession,
  omitSide,
  recordSide,
} from "../src/domain/unilateral.mjs";

const PERIOD = { from: "2026-11-16", to: "2026-11-23" };

const CATALOG = {
  "dumbbell-floor-press": {
    roles: {
      primary: ["chest_upper", "triceps_long"],
      secondary: ["anterior_deltoid"],
      stabilization: ["serratus_anterior"],
    },
  },
  "dumbbell-curl": {
    roles: {
      primary: ["biceps_long"],
      secondary: ["brachioradialis"],
      stabilization: ["forearm_flexors"],
    },
  },
};

test("an empty period reports zeroes and no exposure", () => {
  const result = muscleExposure({ sets: [], catalog: CATALOG, period: PERIOD });
  assert.deepEqual(result.period, PERIOD);
  assert.equal(result.totals.recordedSets, 0);
  assert.equal(result.coverage.effort.ratio, 0);
  assert.equal(result.coverage.mapping.ratio, 0);
  assert.deepEqual(result.byExercise, []);
  assert.deepEqual(result.byMuscle, []);
  assert.deepEqual(result.effort, {
    easy: 0,
    near: 0,
    failure: 0,
    unrecorded: 0,
  });
  assert.match(result.note, /no tiene series registradas/);
  assert.equal(result.prescribesChange, false);
});

test("the period is explicit and validated", () => {
  assert.throws(
    () => muscleExposure({ sets: [], catalog: CATALOG }),
    TypeError,
  );
  assert.throws(
    () => muscleExposure({ sets: [], catalog: CATALOG, period: { from: "16/11/2026", to: "2026-11-23" } }),
    TypeError,
  );
  assert.throws(
    () =>
      muscleExposure({
        sets: [],
        catalog: CATALOG,
        period: { from: "2026-11-23", to: "2026-11-16" },
      }),
    RangeError,
  );
});

test("counts participation by role and the effort declared", () => {
  const result = muscleExposure({
    sets: [
      {
        id: "a",
        day: "2026-11-20",
        exerciseId: "dumbbell-floor-press",
        effort: "near",
      },
      {
        id: "b",
        day: "2026-11-20",
        exerciseId: "dumbbell-floor-press",
        effort: "failure",
      },
      {
        id: "c",
        day: "2026-11-21",
        exerciseId: "dumbbell-floor-press",
      },
    ],
    catalog: CATALOG,
    period: PERIOD,
  });

  assert.equal(result.totals.recordedSets, 3);
  assert.deepEqual(result.effort, {
    easy: 0,
    near: 1,
    failure: 1,
    unrecorded: 1,
  });
  assert.equal(result.totals.setsWithEffort, 2);
  assert.equal(result.totals.setsWithoutEffort, 1);
  assert.equal(result.coverage.effort.ratio, 2 / 3);
  assert.equal(result.coverage.mapping.ratio, 1);
  assert.match(result.limitations.join(" "), /no tienen esfuerzo declarado/);

  const [exercise] = result.byExercise;
  assert.equal(exercise.exerciseId, "dumbbell-floor-press");
  assert.equal(exercise.registeredSets, 3);
  assert.equal(exercise.mapped, true);
  assert.deepEqual(exercise.muscles, [
    { muscle: "chest_upper", role: "primary", sets: 3 },
    { muscle: "triceps_long", role: "primary", sets: 3 },
    { muscle: "anterior_deltoid", role: "secondary", sets: 3 },
    { muscle: "serratus_anterior", role: "stabilization", sets: 3 },
  ]);
  assert.deepEqual(
    result.byMuscle.slice(0, 2).map((entry) => entry.muscle),
    ["chest_upper", "triceps_long"],
  );
});

test("a per-side round keeps two identities, one per side", () => {
  let session = createSession({
    exercise: DEMO_UNILATERAL_EXERCISES["dumbbell-curl"],
    roundCount: 1,
  });
  session = recordSide(session, {
    round: 1,
    side: "left",
    weightKg: 12,
    reps: 8,
    effort: "near",
  });
  session = recordSide(session, {
    round: 1,
    side: "right",
    weightKg: 10,
    reps: 8,
    effort: "failure",
  });

  const sets = setsFromUnilateralSession({ day: "2026-11-22", session });
  assert.equal(sets.length, 2);
  assert.deepEqual(
    sets.map((set) => [set.side, set.round, set.effort, set.status]),
    [
      ["left", 1, "near", "recorded"],
      ["right", 1, "failure", "recorded"],
    ],
  );

  const result = muscleExposure({ sets, catalog: CATALOG, period: PERIOD });
  const [exercise] = result.byExercise;
  assert.equal(exercise.registeredSets, 2);
  assert.deepEqual(exercise.rounds, [1]);
  assert.equal(exercise.bySide.left.registeredSets, 1);
  assert.equal(exercise.bySide.right.registeredSets, 1);
  assert.equal(exercise.bySide.both.registeredSets, 0);
  assert.deepEqual(exercise.bySide.left.effort, {
    easy: 0,
    near: 1,
    failure: 0,
    unrecorded: 0,
  });
  assert.deepEqual(exercise.bySide.right.effort, {
    easy: 0,
    near: 0,
    failure: 1,
    unrecorded: 0,
  });
});

test("an omitted side is outside the count and says so", () => {
  let session = createSession({
    exercise: DEMO_UNILATERAL_EXERCISES["dumbbell-curl"],
    roundCount: 1,
  });
  session = recordSide(session, { round: 1, side: "left", reps: 10 });
  session = omitSide(session, { round: 1, side: "right", reason: "Molestia" });

  const result = muscleExposure({
    sets: setsFromUnilateralSession({ day: "2026-11-22", session }),
    catalog: CATALOG,
    period: PERIOD,
  });

  assert.equal(result.totals.recordedSets, 1);
  assert.equal(result.totals.omittedSets, 1);
  assert.equal(result.byExercise[0].omittedSets, 1);
  assert.equal(result.byExercise[0].bySide.right.registeredSets, 0);
  assert.match(result.limitations.join(" "), /omitido/);
  // The single recorded side still counts on its muscles.
  assert.equal(result.byMuscle[0].sets, 1);
});

test("a correction replaces the set instead of duplicating it", () => {
  const result = muscleExposure({
    sets: [
      {
        id: "set-1",
        day: "2026-11-20",
        exerciseId: "dumbbell-curl",
        effort: "easy",
      },
      {
        id: "set-1",
        day: "2026-11-20",
        exerciseId: "dumbbell-curl",
        effort: "failure",
      },
    ],
    catalog: CATALOG,
    period: PERIOD,
  });

  assert.equal(result.totals.sets, 1);
  assert.equal(result.totals.recordedSets, 1);
  assert.deepEqual(result.effort, {
    easy: 0,
    near: 0,
    failure: 1,
    unrecorded: 0,
  });
  assert.equal(result.byMuscle[0].sets, 1);
});

test("an exercise without a role stays unmapped instead of inferred", () => {
  const result = muscleExposure({
    sets: [
      { day: "2026-11-20", exerciseId: "mystery-lift", effort: "near" },
      { day: "2026-11-20", exerciseId: "dumbbell-curl" },
    ],
    catalog: CATALOG,
    period: PERIOD,
  });

  const mystery = result.byExercise.find(
    (entry) => entry.exerciseId === "mystery-lift",
  );
  assert.equal(mystery.mapped, false);
  assert.deepEqual(mystery.muscles, []);
  assert.equal(result.totals.setsWithoutMapping, 1);
  assert.equal(result.coverage.mapping.missing, 1);
  assert.match(result.limitations.join(" "), /mystery-lift/);
  // The mapped exercise is untouched by the gap.
  assert.ok(result.byMuscle.every((entry) => entry.muscle !== "mystery-lift"));
});

test("sets outside the period and pending sides are counted apart", () => {
  const result = muscleExposure({
    sets: [
      { day: "2026-11-10", exerciseId: "dumbbell-curl", effort: "easy" },
      { day: "2026-11-20", exerciseId: "dumbbell-curl", status: "pending" },
      { day: "2026-11-20", exerciseId: "dumbbell-curl", effort: "near" },
    ],
    catalog: CATALOG,
    period: PERIOD,
  });

  assert.equal(result.totals.outsidePeriodSets, 1);
  assert.equal(result.totals.pendingSets, 1);
  assert.equal(result.totals.recordedSets, 1);
  assert.equal(result.effort.easy, 0);
  assert.match(result.limitations.join(" "), /fuera del periodo/);
  assert.match(result.limitations.join(" "), /pendiente/);
});

test("it never returns intensity, fatigue or a prescription", () => {
  const result = muscleExposure({
    sets: [{ day: "2026-11-20", exerciseId: "dumbbell-curl", effort: "failure" }],
    catalog: CATALOG,
    period: PERIOD,
  });
  for (const forbidden of [
    "relativeStrength",
    "fatigue",
    "activationPercent",
    "intensity",
    "recommendation",
  ]) {
    assert.equal(Object.hasOwn(result, forbidden), false, forbidden);
  }
  assert.equal(result.prescribesChange, false);
  assert.match(result.note, /exposición registrada/);
  assert.deepEqual(DECLARED_EFFORTS, ["easy", "near", "failure"]);
  assert.deepEqual(EXPOSURE_ROLES, ["primary", "secondary", "stabilization"]);
});

test("rolesFromInvolvement translates the shared catalogue chords", () => {
  assert.deepEqual(
    rolesFromInvolvement([
      { muscle: "chest_upper", intensity: 3 },
      { muscle: "anterior_deltoid", intensity: 2 },
      { muscle: "serratus_anterior", intensity: 1 },
      { muscle: "chest_upper", intensity: 3 },
    ]),
    {
      primary: ["chest_upper"],
      secondary: ["anterior_deltoid"],
      stabilization: ["serratus_anterior"],
    },
  );

  // A catalog entry that declares `muscles` instead of `roles` works too.
  const result = muscleExposure({
    sets: [{ day: "2026-11-20", exerciseId: "dips", effort: "near" }],
    catalog: {
      dips: {
        muscles: [
          { muscle: "chest_lower", intensity: 3 },
          { muscle: "triceps_lateral", intensity: 2 },
        ],
      },
    },
    period: PERIOD,
  });
  assert.deepEqual(
    result.byMuscle.map((entry) => [entry.muscle, entry.role]),
    [
      ["chest_lower", "primary"],
      ["triceps_lateral", "secondary"],
    ],
  );
});

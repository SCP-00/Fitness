/**
 * Training 2.0 — the real log becomes exposure.
 *
 * The fixture is the shape Entrenar, ZEN and Historial actually write:
 *   · a saved row in `state.history` that the session corrected under the same
 *     ID, so it counts once and the correction wins;
 *   · a bilateral row with no ID, which still gets a stable one;
 *   · a bilateral row the athlete omitted;
 *   · a timed side plank with a different effort on each side;
 *   · a second round with the right side omitted;
 *   · a unilateral reference row marked `history: true`, which is a suggestion
 *     input and not work done in this session;
 *   · a row outside the period the caller asks for.
 *
 * Then the adapter and `muscleExposure` run together, because neither is useful
 * alone.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  RECORDED_EFFORTS,
  exerciseRolesFromState,
  exposureSetsFromState,
  normalizeRecordedEffort,
  performedDay,
} from "../src/domain/exposure-records.mjs";
import { muscleExposure } from "../src/domain/muscle-exposure.mjs";
import { createDemoState } from "../src/state/demo.mjs";

const PLANK = "isometric-side-plank";
const PLANK_VARIANT = "demo-side-plank";
const plankRoundKey = (round) => `${PLANK}|${PLANK_VARIANT}|${round}`;
const plankSideKey = (round, side) => `${PLANK}|${PLANK_VARIANT}|${round}|${side}`;

function fixtureState() {
  return {
    today: "2026-11-23",
    exercises: {
      "dumbbell-floor-press": {
        name: "Press de suelo con mancuernas",
        gear: ["dumbbells"],
        roles: {
          primary: ["chest_upper", "triceps_long"],
          secondary: ["anterior_deltoid"],
          stabilization: ["serratus_anterior"],
        },
      },
      [PLANK]: {
        name: "Plancha isométrica por lado",
        gear: [],
        recordingMode: "unilateral",
        amountKind: "seconds",
        roles: {
          primary: ["rectus_abdominis"],
          secondary: ["obliques"],
          stabilization: [],
        },
      },
    },
    history: [
      {
        id: "saved-1",
        day: "2026-11-16",
        exerciseId: "dumbbell-floor-press",
        weightKg: 20,
        reps: 10,
      },
      {
        id: "saved-2",
        day: "2026-11-09",
        exerciseId: "dumbbell-floor-press",
        weightKg: 17.5,
        reps: 10,
        effort: "easy",
      },
    ],
    session: {
      exerciseId: "dumbbell-floor-press",
      recorded: [
        // A correction of the saved row: same ID, so the last state wins.
        { id: "saved-1", set: 3, weightKg: 22.5, reps: 8, effort: "failure" },
        // No ID: the fallback has to be stable.
        {
          set: 4,
          weightKg: 20,
          reps: 12,
          effort: "near",
          day: "2026-11-23",
          recordedAt: "2026-11-25T09:00:00.000Z",
        },
      ],
      skipped: [5],
      unilateral: {
        rounds: {
          [plankRoundKey(0)]: {
            key: plankRoundKey(0),
            exerciseId: PLANK,
            variant: PLANK_VARIANT,
            round: 0,
            sides: {
              left: { status: "recorded", recordKey: plankSideKey(0, "left") },
              right: { status: "pending" },
            },
          },
          [plankRoundKey(1)]: {
            key: plankRoundKey(1),
            exerciseId: PLANK,
            variant: PLANK_VARIANT,
            round: 1,
            sides: {
              left: { status: "recorded", recordKey: plankSideKey(1, "left") },
              right: { status: "recorded", recordKey: plankSideKey(1, "right") },
            },
          },
          [plankRoundKey(2)]: {
            key: plankRoundKey(2),
            exerciseId: PLANK,
            variant: PLANK_VARIANT,
            round: 2,
            sides: {
              left: { status: "recorded", recordKey: plankSideKey(2, "left") },
              right: { status: "skipped" },
            },
          },
        },
        records: [
          // Reference row for the suggestion: round 0, `history: true`.
          {
            key: plankSideKey(0, "left"),
            exerciseId: PLANK,
            variant: PLANK_VARIANT,
            round: 0,
            side: "left",
            status: "recorded",
            amount: 30,
            amountKind: "seconds",
            weightKg: 0,
            effort: "near_failure",
            history: true,
            source: "demo-history",
            day: "2026-11-16",
          },
          {
            key: plankSideKey(1, "left"),
            exerciseId: PLANK,
            variant: PLANK_VARIANT,
            round: 1,
            side: "left",
            status: "recorded",
            amount: 35,
            amountKind: "seconds",
            weightKg: 0,
            effort: "easy",
            source: "manual",
            recordedAt: "2026-11-23T10:00:00.000Z",
          },
          {
            key: plankSideKey(1, "right"),
            exerciseId: PLANK,
            variant: PLANK_VARIANT,
            round: 1,
            side: "right",
            status: "recorded",
            amount: 25,
            amountKind: "seconds",
            weightKg: 0,
            effort: "near",
            source: "manual",
            recordedAt: "2026-11-23T10:02:00.000Z",
          },
          {
            key: plankSideKey(2, "left"),
            exerciseId: PLANK,
            variant: PLANK_VARIANT,
            round: 2,
            side: "left",
            status: "recorded",
            amount: 30,
            amountKind: "seconds",
            weightKg: 0,
            effort: null,
            source: "manual",
            recordedAt: "2026-11-23T10:05:00.000Z",
          },
        ],
      },
    },
  };
}

test("effort is the explicit mark or unknown, never a guess", () => {
  assert.deepEqual(RECORDED_EFFORTS, ["easy", "near", "failure"]);
  assert.equal(normalizeRecordedEffort("near"), "near");
  // The tracking fixtures already spell it this way.
  assert.equal(normalizeRecordedEffort("near_failure"), "near");
  assert.equal(normalizeRecordedEffort("Fácil"), null);
  assert.equal(normalizeRecordedEffort(""), null);
  assert.equal(normalizeRecordedEffort(null), null);
  assert.equal(normalizeRecordedEffort(3), null);
});

test("a civil day is read, an instant is not re-zoned", () => {
  assert.equal(performedDay("2026-11-16"), "2026-11-16");
  assert.equal(performedDay("2026-11-16T23:30:00.000Z"), "2026-11-16");
  assert.equal(performedDay("16/11/2026"), null);
  assert.equal(performedDay(undefined), null);
});

test("the adapter reads the real log without writing to it", () => {
  const state = fixtureState();
  const snapshot = structuredClone(state);
  const input = exposureSetsFromState(state);
  assert.deepEqual(state, snapshot);
  assert.ok(Array.isArray(input.sets));
  assert.ok(input.period.from <= input.period.to);
});

test("a correction keeps the saved ID and counts once, with the last state", () => {
  const { sets } = exposureSetsFromState(fixtureState());
  const saved = sets.filter((set) => set.id === "saved-1");
  assert.equal(saved.length, 1);
  assert.equal(saved[0].source, "state.session.recorded");
  assert.equal(saved[0].effort, "failure");
  assert.equal(saved[0].exerciseId, "dumbbell-floor-press");

  // The demo's own history rows are real history and stay in.
  const early = sets.find((set) => set.id === "saved-2");
  assert.equal(early.day, "2026-11-09");
  assert.equal(early.effort, "easy");
});

test("a row with no ID gets a stable one, and the correction date is not its day", () => {
  const first = exposureSetsFromState(fixtureState());
  const second = exposureSetsFromState(fixtureState());
  const row = first.sets.find((set) => set.source === "state.session.recorded" && set.id !== "saved-1");
  assert.equal(row.id, "session|dumbbell-floor-press|4");
  assert.equal(row.day, "2026-11-23");
  assert.notEqual(row.day, "2026-11-25");
  assert.deepEqual(
    first.sets.map((set) => set.id),
    second.sets.map((set) => set.id),
  );
});

test("an omitted bilateral set is reported, not dropped", () => {
  const { sets } = exposureSetsFromState(fixtureState());
  const omitted = sets.find((set) => set.status === "omitted" && set.side === "both");
  assert.equal(omitted.id, "session|dumbbell-floor-press|5");
  assert.equal(omitted.source, "state.session.skipped");
});

test("a per-side round keeps two identities with its own effort", () => {
  const { sets } = exposureSetsFromState(fixtureState());
  const roundOne = sets.filter(
    (set) => set.exerciseId === PLANK && set.round === 1,
  );
  assert.deepEqual(
    roundOne.map((set) => [set.side, set.effort, set.status]),
    [
      ["left", "easy", "recorded"],
      ["right", "near", "recorded"],
    ],
  );
  for (const set of roundOne) {
    assert.equal(set.day, "2026-11-23");
    assert.match(set.id, /^isometric-side-plank\|demo-side-plank\|1\|(left|right)$/);
  }

  const roundTwo = sets.filter((set) => set.exerciseId === PLANK && set.round === 2);
  assert.deepEqual(
    roundTwo.map((set) => [set.side, set.status, set.effort]),
    [
      ["left", "recorded", null],
      ["right", "omitted", null],
    ],
  );
});

test("a reference row marked history is not work done in this session", () => {
  const { sets } = exposureSetsFromState(fixtureState());
  const historyKeys = new Set([plankSideKey(0, "left")]);
  assert.equal(
    sets.some((set) => historyKeys.has(set.id)),
    false,
  );
  assert.equal(
    sets.some((set) => set.exerciseId === PLANK && set.round === 0),
    false,
  );
});

test("a side marked recorded without a resolvable record is a gap, not a set", () => {
  const state = fixtureState();
  state.session.unilateral.rounds[plankRoundKey(3)] = {
    key: plankRoundKey(3),
    exerciseId: PLANK,
    variant: PLANK_VARIANT,
    round: 3,
    sides: { left: { status: "recorded", recordKey: "missing" }, right: { status: "pending" } },
  };
  const input = exposureSetsFromState(state);
  assert.equal(
    input.sets.some((set) => set.exerciseId === PLANK && set.round === 3),
    false,
  );
  assert.equal(input.gaps.length, 1);
  assert.match(input.gaps[0], /sin un registro que resolver/);
});

test("the default period is the days the log has, and a chosen one filters", () => {
  const implicit = exposureSetsFromState(fixtureState());
  assert.deepEqual(implicit.period, { from: "2026-11-09", to: "2026-11-23" });

  const explicit = exposureSetsFromState(fixtureState(), {
    period: { from: "2026-11-16", to: "2026-11-23" },
  });
  assert.deepEqual(explicit.period, { from: "2026-11-16", to: "2026-11-23" });
  assert.equal(explicit.sets.length, implicit.sets.length);
});

test("the adapter and muscleExposure agree on the same fixture", () => {
  const input = exposureSetsFromState(fixtureState());
  const exposure = muscleExposure(input);

  assert.equal(exposure.totals.recordedSets, 6);
  assert.equal(exposure.totals.omittedSets, 2);
  assert.equal(exposure.coverage.mapping.ratio, 1);
  assert.equal(exposure.coverage.effort.recorded, 5);
  assert.equal(exposure.coverage.effort.missing, 1);
  assert.deepEqual(exposure.effort, {
    easy: 2,
    near: 2,
    failure: 1,
    unrecorded: 1,
  });
  assert.equal(exposure.prescribesChange, false);

  const plank = exposure.byExercise.find((entry) => entry.exerciseId === PLANK);
  assert.equal(plank.registeredSets, 3);
  assert.equal(plank.omittedSets, 1);
  assert.equal(plank.bySide.left.registeredSets, 2);
  assert.equal(plank.bySide.right.registeredSets, 1);
  assert.deepEqual(plank.rounds, [1, 2]);
  assert.deepEqual(plank.muscles, [
    { muscle: "rectus_abdominis", role: "primary", sets: 3 },
    { muscle: "obliques", role: "secondary", sets: 3 },
  ]);

  const press = exposure.byExercise.find(
    (entry) => entry.exerciseId === "dumbbell-floor-press",
  );
  assert.equal(press.registeredSets, 3);
  assert.equal(press.omittedSets, 1);
  assert.equal(press.bySide.both.registeredSets, 3);
});

test("a record outside the chosen period is reported, not counted", () => {
  const exposure = muscleExposure(
    exposureSetsFromState(fixtureState(), {
      period: { from: "2026-11-16", to: "2026-11-23" },
    }),
  );
  assert.equal(exposure.totals.outsidePeriodSets, 1);
  assert.equal(exposure.totals.recordedSets, 5);
  assert.equal(exposure.effort.easy, 1);
  assert.match(exposure.limitations.join(" "), /fuera del periodo/);
});

test("a state with no declared roles stays unmapped instead of invented", () => {
  const state = fixtureState();
  for (const exercise of Object.values(state.exercises)) delete exercise.roles;
  const input = exposureSetsFromState(state);
  assert.deepEqual(input.catalog, {});
  assert.deepEqual(exerciseRolesFromState(state), {});

  const exposure = muscleExposure({
    ...input,
    catalog: { "dumbbell-floor-press": { muscles: [{ muscle: "chest_upper", intensity: 3 }] } },
  });
  assert.ok(exposure.totals.setsWithoutMapping > 0);
  assert.match(exposure.limitations.join(" "), /isometric-side-plank/);
});

test("the demo's saved history reaches the exposure with its declared effort", () => {
  const input = exposureSetsFromState(createDemoState());
  const exposure = muscleExposure(input);

  assert.deepEqual(
    input.sets.map((set) => [set.id, set.day, set.effort]),
    [
      ["demo-session-1", "2026-11-09", "near"],
      ["demo-session-2", "2026-11-16", "failure"],
    ],
  );
  assert.deepEqual(input.period, { from: "2026-11-09", to: "2026-11-16" });
  assert.equal(exposure.totals.recordedSets, 2);
  assert.equal(exposure.totals.setsWithEffort, 2);
  assert.equal(exposure.totals.setsWithoutEffort, 0);
  assert.deepEqual(exposure.effort, { easy: 0, near: 1, failure: 1, unrecorded: 0 });
  assert.equal(exposure.totals.setsWithoutMapping, 0);
  assert.ok(
    exposure.byMuscle.some((row) => row.muscle === "chest_upper" && row.role === "primary" && row.sets === 2),
  );
});

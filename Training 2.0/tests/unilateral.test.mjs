/**
 * Training 2.0 — one round, two independent records.
 *
 * Pins the unilateral model:
 *   · the catalog declares the registration mode; a bilateral press with two
 *     dumbbells still logs one row;
 *   · 12 kg × 8 left and 10 kg × 8 right stay independent, including a
 *     correction that does not duplicate and an omission that leaves the other
 *     side intact;
 *   · the next suggestion reads only the side being trained;
 *   · the plank logs seconds, not reps;
 *   · work, side change and round rest are separate timers over an injected
 *     clock, and one never runs with the other.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEMO_UNILATERAL_EXERCISES,
  DEMO_UNILATERAL_TIMING,
  SIDES,
  assessAsymmetry,
  compareSides,
  createSession,
  createTimers,
  lastRecordFor,
  nextSuggestion,
  omitSide,
  recordOf,
  recordSide,
  registrationOf,
  roundPair,
  roundRows,
  setActiveSide,
  sideRecords,
  startTransition,
  startWork,
  timersState,
  transitionAfter,
} from "../src/domain/unilateral.mjs";

const curl = DEMO_UNILATERAL_EXERCISES["dumbbell-curl"];
const plank = DEMO_UNILATERAL_EXERCISES["side-plank"];
const press = DEMO_UNILATERAL_EXERCISES["dumbbell-floor-press"];

function curlSession(overrides = {}) {
  return createSession({ exercise: curl, ...overrides });
}

/** @param {number} value */
const kg = (value) => ({ weightKg: value });

/**
 * One session with both sides of a round recorded.
 * @param {import("../src/domain/unilateral.mjs").Exercise} exercise
 * @param {number} round
 * @param {object} left
 * @param {object} right
 */
function pair(exercise, round, left, right) {
  let session = createSession({ exercise, roundCount: Math.max(1, round) });
  session = recordSide(session, { round, side: "left", ...left });
  session = recordSide(session, { round, side: "right", ...right });
  return { session, entry: session.rounds[round - 1] };
}

test("the catalog declares the registration mode instead of the name", () => {
  assert.deepEqual(registrationOf(curl), {
    mode: "per-side",
    measure: "reps",
    implements: 1,
    sides: ["left", "right"],
    rowsPerRound: 2,
  });

  // Two dumbbells, still one row.
  assert.equal(press.mode, "bilateral");
  assert.equal(press.implements, 2);
  assert.deepEqual(registrationOf(press), {
    mode: "bilateral",
    measure: "reps",
    implements: 2,
    sides: ["both"],
    rowsPerRound: 1,
  });

  assert.throws(() => registrationOf({ id: "x", name: "X", measure: "reps" }), {
    name: "TypeError",
    message: /mode: "bilateral" o "per-side"/,
  });
});

test("a bilateral exercise is never split into sides", () => {
  assert.throws(() => createSession({ exercise: press }), {
    name: "TypeError",
    message: /una sola fila/,
  });
});

test("a new per-side session starts with both sides pending on every round", () => {
  const session = curlSession();
  assert.equal(session.measure, "reps");
  assert.equal(session.rounds.length, 3);
  for (const entry of session.rounds) {
    for (const side of SIDES) assert.equal(entry.sides[side].status, "pending");
  }
  assert.deepEqual(roundRows(session).map((row) => [row.round, row.side]), [
    [1, "left"],
    [1, "right"],
    [2, "left"],
    [2, "right"],
    [3, "left"],
    [3, "right"],
  ]);
});

test("12 kg × 8 left and 10 kg × 8 right are independent records", () => {
  let session = curlSession();
  session = recordSide(session, {
    round: 1,
    side: "left",
    ...kg(12),
    reps: 8,
    effort: "near",
  });
  session = recordSide(session, {
    round: 1,
    side: "right",
    ...kg(10),
    reps: 8,
    effort: "failure",
  });

  const left = recordOf(session, 1, "left");
  const right = recordOf(session, 1, "right");
  assert.equal(left.weightKg, 12);
  assert.equal(right.weightKg, 10);
  assert.equal(left.reps, 8);
  assert.equal(right.reps, 8);
  assert.equal(left.effort, "near");
  assert.equal(right.effort, "failure");
  assert.deepEqual(roundPair(session, 1).missing, []);
  assert.equal(roundPair(session, 1).complete, true);
});

test("correcting one side replaces it without duplicating and leaves the other", () => {
  let session = curlSession();
  session = recordSide(session, { round: 1, side: "left", ...kg(12), reps: 8 });
  session = recordSide(session, { round: 1, side: "right", ...kg(10), reps: 8 });
  session = recordSide(session, { round: 1, side: "left", ...kg(11), reps: 9 });

  assert.equal(sideRecords(session, "left").length, 1);
  assert.deepEqual(
    sideRecords(session, "left").map((record) => [record.weightKg, record.reps]),
    [[11, 9]],
  );
  assert.deepEqual(
    [recordOf(session, 1, "right").weightKg, recordOf(session, 1, "right").reps],
    [10, 8],
  );
});

test("omitting a side keeps the other side exactly as logged", () => {
  let session = curlSession();
  session = recordSide(session, { round: 2, side: "left", ...kg(12), reps: 8 });
  session = recordSide(session, { round: 2, side: "right", ...kg(9), reps: 8 });
  session = omitSide(session, {
    round: 2,
    side: "right",
    reason: "Molestia en el hombro derecho.",
  });

  const pair = roundPair(session, 2);
  assert.equal(pair.complete, false);
  assert.deepEqual(pair.missing, ["right"]);
  assert.equal(pair.right.status, "omitted");
  assert.equal(pair.right.weightKg, null);
  assert.equal(pair.right.reps, null);
  assert.equal(pair.right.note, "Molestia en el hombro derecho.");
  assert.deepEqual(
    [pair.left.status, pair.left.weightKg, pair.left.reps],
    ["recorded", 12, 8],
  );
});

test("the next suggestion reads only the history of the side being trained", () => {
  let session = curlSession();
  session = recordSide(session, { round: 1, side: "left", ...kg(12), reps: 8 });
  session = recordSide(session, { round: 1, side: "right", ...kg(10), reps: 8 });
  session = recordSide(session, { round: 2, side: "left", ...kg(13), reps: 7 });
  session = recordSide(session, { round: 2, side: "right", ...kg(11), reps: 7 });

  const left = nextSuggestion({ session, side: "left" });
  const right = nextSuggestion({ session, side: "right" });
  assert.equal(left.basisRound, 2);
  assert.equal(left.weightKg, 13);
  assert.equal(right.basisRound, 2);
  assert.equal(right.weightKg, 11);
  assert.equal(left.prescribesChange, false);
  assert.equal(right.prescribesChange, false);
  assert.match(left.reason, /lado izquierdo/);
  assert.match(right.reason, /lado derecho/);
});

test("a side with no records says so instead of borrowing the other side", () => {
  let session = curlSession();
  session = recordSide(session, { round: 1, side: "left", ...kg(12), reps: 8 });
  session = recordSide(session, { round: 2, side: "right", ...kg(10), reps: 8 });

  const suggestion = nextSuggestion({ session, side: "right" });
  assert.equal(suggestion.hasHistory, true);
  assert.equal(suggestion.weightKg, 10);

  const empty = nextSuggestion({ session: curlSession(), side: "right" });
  assert.deepEqual(
    [empty.hasHistory, empty.weightKg, empty.reps, empty.basisRound],
    [false, null, null, null],
  );
  assert.equal(empty.prescribesChange, false);
  assert.match(empty.reason, /no tiene registros/);
});

test("an omitted side is not history for the next suggestion", () => {
  let session = curlSession();
  session = recordSide(session, { round: 1, side: "right", ...kg(10), reps: 8 });
  session = recordSide(session, { round: 2, side: "right", ...kg(11), reps: 8 });
  session = omitSide(session, { round: 2, side: "right" });

  const suggestion = nextSuggestion({ session, side: "right" });
  assert.equal(suggestion.basisRound, 1);
  assert.equal(suggestion.weightKg, 10);
  assert.equal(sideRecords(session, "right").length, 1);
});

test("the plank records seconds on each side", () => {
  let session = createSession({ exercise: plank, roundCount: 2 });
  session = recordSide(session, {
    round: 1,
    side: "left",
    seconds: 35,
    effort: "near",
  });
  session = recordSide(session, { round: 1, side: "right", seconds: 25 });

  const left = recordOf(session, 1, "left");
  const right = recordOf(session, 1, "right");
  assert.equal(left.seconds, 35);
  assert.equal(left.reps, null);
  assert.equal(left.weightKg, null);
  assert.equal(right.seconds, 25);
  assert.equal(lastRecordFor(session, "left").seconds, 35);
});

test("a timed exercise rejects reps and a rep exercise rejects seconds", () => {
  const timed = createSession({ exercise: plank });
  assert.throws(
    () => recordSide(timed, { round: 1, side: "left", reps: 8 }),
    { name: "RangeError", message: /segundos/ },
  );
  assert.throws(
    () => recordSide(timed, { round: 1, side: "left", seconds: 0 }),
    { name: "RangeError", message: /segundos positivos/ },
  );

  const reps = curlSession();
  assert.throws(
    () => recordSide(reps, { round: 1, side: "left", reps: 8, seconds: 35 }),
    { name: "RangeError", message: /no en segundos/ },
  );
  assert.throws(() => recordSide(reps, { round: 1, side: "left", reps: 2.5 }), {
    name: "RangeError",
    message: /repeticiones enteras/,
  });
});

test("a side's effort is optional and never inferred", () => {
  let session = curlSession();
  session = recordSide(session, { round: 1, side: "left", ...kg(12), reps: 8 });
  assert.equal(recordOf(session, 1, "left").effort, null);
  assert.throws(
    () =>
      recordSide(session, {
        round: 1,
        side: "left",
        ...kg(12),
        reps: 8,
        effort: "hard",
      }),
    { name: "RangeError", message: /"easy", "near", "failure"/ },
  );
});

test("starting on the right preserves the order and the records", () => {
  let session = curlSession({ startSide: "right" });
  assert.equal(session.activeSide, "right");
  session = setActiveSide(session, "left");
  assert.equal(session.activeSide, "left");
  session = recordSide(session, { round: 1, side: "right", ...kg(10), reps: 8 });
  session = recordSide(session, { round: 1, side: "left", ...kg(12), reps: 8 });

  assert.deepEqual(roundPair(session, 1).missing, []);
  assert.deepEqual(
    roundRows(session)
      .slice(0, 2)
      .map((row) => row.side),
    ["left", "right"],
  );
  assert.equal(nextSuggestion({ session, side: "left" }).weightKg, 12);
  assert.equal(nextSuggestion({ session, side: "right" }).weightKg, 10);
  assert.throws(() => setActiveSide(session, "both"), { name: "RangeError" });
  assert.throws(() => recordSide(session, { round: 9, side: "left", reps: 8 }), {
    name: "RangeError",
    message: /La ronda 9 no existe/,
  });
});

test("after the left side the transition is a short side change", () => {
  const transition = transitionAfter({ side: "left" });
  assert.deepEqual(transition, {
    kind: "side-change",
    from: "left",
    to: "right",
    seconds: DEMO_UNILATERAL_TIMING.sideChangeSec,
    label: "Pausa entre lados",
  });
  assert.equal(transitionAfter({ side: "left" }).seconds, 10);
});

test("after the right side the transition is the round rest", () => {
  const transition = transitionAfter({ side: "right" });
  assert.equal(transition.kind, "round-rest");
  assert.equal(transition.to, null);
  assert.equal(transition.seconds, DEMO_UNILATERAL_TIMING.roundRestSec);
  assert.equal(transition.seconds, 60);
  assert.match(transition.label, /Descanso entre rondas/);
});

test("the work timer counts down over the injected clock", () => {
  let clock = 1_000_000;
  const now = () => clock;
  const timers = startWork({ seconds: 35, now });

  assert.equal(timers.rest, null);
  assert.equal(timersState({ timers, now }).work.remainingSec, 35);

  clock += 5_000;
  const halfway = timersState({ timers, now });
  assert.equal(halfway.work.remainingSec, 30);
  assert.equal(halfway.work.elapsedSec, 5);
  assert.equal(halfway.work.running, true);
  assert.deepEqual(halfway.running, ["work"]);

  clock += 30_000;
  const finished = timersState({ timers, now });
  assert.equal(finished.work.remainingSec, 0);
  assert.equal(finished.work.done, true);
  assert.equal(finished.work.running, false);
  assert.deepEqual(finished.running, []);
});

test("starting a rest stops the work timer: two clocks never run at once", () => {
  let clock = 0;
  const now = () => clock;
  const work = startWork({ seconds: 35, now });
  clock = 3_000;
  assert.deepEqual(timersState({ timers: work, now }).running, ["work"]);

  const timers = startTransition({
    timers: work,
    transition: transitionAfter({ side: "left" }),
    now,
  });
  const state = timersState({ timers, now });
  assert.equal(state.work, null);
  assert.equal(state.rest.kind, "side-change");
  assert.equal(state.rest.remainingSec, 10);
  assert.deepEqual(state.running, ["side-change"]);
  assert.equal(state.concurrent, false);

  clock = 13_000;
  const finished = timersState({ timers, now });
  assert.equal(finished.rest.done, true);
  assert.equal(finished.work, null);
});

test("the round rest follows the second side with its own clock", () => {
  let clock = 500_000;
  const now = () => clock;
  let timers = createTimers();
  timers = startWork({ timers, seconds: 25, now });
  clock += 25_000;
  timers = startTransition({
    timers,
    transition: transitionAfter({ side: "right" }),
    now,
  });

  assert.equal(timers.work, null);
  assert.equal(timers.rest.kind, "round-rest");
  assert.equal(timersState({ timers, now }).rest.remainingSec, 60);
  clock += 60_000;
  assert.equal(timersState({ timers, now }).rest.done, true);
});

test("a phase needs a positive duration and an injected clock", () => {
  const now = () => 0;
  assert.throws(
    () => startWork({ seconds: 0, now }),
    { name: "RangeError", message: /duración positiva/ },
  );
  assert.throws(
    () => startWork({ seconds: 35, now: undefined }),
    { name: "TypeError", message: /now/ },
  );
});

// ── Entrega 2: comparison with evidence ─────────────────────────────────────

test("same reps and different load compares load in kilograms", () => {
  const { entry } = pair(
    curl,
    1,
    { ...kg(12), reps: 8 },
    { ...kg(10), reps: 8 },
  );
  const comparison = compareSides({ exercise: curl, round: entry });

  assert.equal(comparison.comparable, true);
  assert.equal(comparison.criterion, "load");
  assert.equal(comparison.label, "carga");
  assert.deepEqual(comparison.difference, {
    value: 2,
    unit: "kg",
    largerSide: "left",
    criterion: "load",
    label: "carga",
  });
  assert.match(comparison.basis, /mismas repeticiones \(8\)/);
  assert.deepEqual(
    comparison.evidence.map((reading) => [
      reading.side,
      reading.weightKg,
      reading.reps,
    ]),
    [
      ["left", 12, 8],
      ["right", 10, 8],
    ],
  );
  assert.equal(comparison.prescribesChange, false);
  assert.match(comparison.summary, /2 kg de diferencia/);
  assert.match(comparison.summary, /no una prescripción/);
});

test("same load and different reps compares reps in original units", () => {
  const { entry } = pair(
    curl,
    1,
    { ...kg(12), reps: 8 },
    { ...kg(12), reps: 10 },
  );
  const comparison = compareSides({ exercise: curl, round: entry });

  assert.equal(comparison.criterion, "reps");
  assert.equal(comparison.label, "repeticiones");
  assert.equal(comparison.difference.value, 2);
  assert.equal(comparison.difference.unit, "reps");
  assert.equal(comparison.difference.largerSide, "right");
  assert.match(comparison.basis, /misma carga \(12 kg\)/);
});

test("bodyweight reps compare without inventing a load", () => {
  const { entry } = pair(curl, 1, { reps: 8 }, { reps: 10 });
  const comparison = compareSides({ exercise: curl, round: entry });

  assert.equal(comparison.comparable, true);
  assert.equal(comparison.criterion, "reps");
  assert.equal(comparison.difference.value, 2);
  assert.equal(comparison.basis, "sin carga externa");
  assert.deepEqual(
    comparison.readings.map((reading) => reading.weightKg),
    [null, null],
  );
});

test("a load on one side only is not comparable in kilograms", () => {
  const { entry } = pair(curl, 1, { ...kg(12), reps: 8 }, { reps: 8 });
  const comparison = compareSides({ exercise: curl, round: entry });

  assert.equal(comparison.comparable, false);
  assert.equal(comparison.difference, null);
  assert.match(comparison.reason, /carga externa y el otro no/);
  assert.equal(comparison.readings[0].weightKg, 12);
  assert.equal(comparison.readings[1].weightKg, null);
});

test("changing load and reps at once shows both readings and why", () => {
  const { entry } = pair(
    curl,
    1,
    { ...kg(12), reps: 8 },
    { ...kg(10), reps: 10 },
  );
  const comparison = compareSides({ exercise: curl, round: entry });

  assert.equal(comparison.comparable, false);
  assert.equal(comparison.criterion, null);
  assert.equal(comparison.difference, null);
  assert.match(comparison.reason, /la carga y las repeticiones/);
  assert.match(comparison.reason, /no se puede aislar/);
  assert.deepEqual(
    comparison.readings.map((reading) => [reading.weightKg, reading.reps]),
    [
      [12, 8],
      [10, 10],
    ],
  );
});

test("a different technique or equipment makes the pair non-comparable", () => {
  const technique = pair(
    curl,
    1,
    { ...kg(12), reps: 8, technique: "pronada" },
    { ...kg(12), reps: 8, technique: "supina" },
  );
  const byTechnique = compareSides({ exercise: curl, round: technique.entry });
  assert.equal(byTechnique.comparable, false);
  assert.match(byTechnique.reason, /Cambia la técnica/);
  assert.match(byTechnique.reason, /pronada frente a supina/);

  const equipment = pair(
    curl,
    1,
    { ...kg(12), reps: 8, equipment: "mancuerna" },
    { ...kg(12), reps: 8, equipment: "banda" },
  );
  const byEquipment = compareSides({ exercise: curl, round: equipment.entry });
  assert.equal(byEquipment.comparable, false);
  assert.match(byEquipment.reason, /Cambia el equipo/);
});

test("a timed hold compares seconds and labels the result resistance", () => {
  const { entry } = pair(plank, 1, { seconds: 35 }, { seconds: 25 });
  const comparison = compareSides({ exercise: plank, round: entry });

  assert.equal(comparison.comparable, true);
  assert.equal(comparison.criterion, "duration");
  assert.equal(comparison.label, "resistencia");
  assert.equal(comparison.difference.value, 10);
  assert.equal(comparison.difference.unit, "s");
  assert.equal(comparison.difference.largerSide, "left");
  assert.equal(comparison.basis, "bajo las mismas condiciones");
  assert.match(comparison.summary, /10 s de diferencia/);
  assert.match(comparison.summary, /resistencia|condiciones/);
});

test("equal sides are comparable with no difference", () => {
  const { entry } = pair(
    curl,
    1,
    { ...kg(12), reps: 8 },
    { ...kg(12), reps: 8 },
  );
  const comparison = compareSides({ exercise: curl, round: entry });

  assert.equal(comparison.comparable, true);
  assert.equal(comparison.difference.value, 0);
  assert.equal(comparison.difference.largerSide, null);
  assert.match(comparison.summary, /sin diferencia/);
});

test("a missing side keeps the present reading and says what is missing", () => {
  let session = curlSession();
  session = recordSide(session, { round: 1, side: "left", ...kg(12), reps: 8 });
  const comparison = compareSides({ exercise: curl, round: session.rounds[0] });

  assert.equal(comparison.comparable, false);
  assert.match(comparison.reason, /derecho sin registrar/);
  assert.equal(comparison.readings[0].weightKg, 12);
  assert.equal(comparison.readings[1].status, "pending");
  assert.deepEqual(comparison.evidence, []);
});

test("an omitted side is never a comparable pair", () => {
  let session = curlSession();
  session = recordSide(session, { round: 1, side: "left", ...kg(12), reps: 8 });
  session = recordSide(session, { round: 1, side: "right", ...kg(10), reps: 8 });
  session = omitSide(session, { round: 1, side: "right" });

  const comparison = compareSides({ exercise: curl, round: session.rounds[0] });
  assert.equal(comparison.comparable, false);
  assert.match(comparison.reason, /derecho omitido/);
  assert.equal(comparison.difference, null);
});

test("a bilateral exercise has no sides to compare", () => {
  assert.throws(
    () => compareSides({ exercise: press, round: { round: 1, sides: {} } }),
    { name: "TypeError", message: /una sola fila/ },
  );
});

function asymmetrySession(count, weights) {
  let session = createSession({ exercise: curl, roundCount: count });
  for (let round = 1; round <= count; round += 1) {
    const [leftWeight, rightWeight] = weights[round - 1];
    session = recordSide(session, {
      round,
      side: "left",
      ...kg(leftWeight),
      reps: 8,
    });
    session = recordSide(session, {
      round,
      side: "right",
      ...kg(rightWeight),
      reps: 8,
    });
  }
  return session;
}

test("three comparable rounds in the same direction are only possible", () => {
  const session = asymmetrySession(3, [
    [12, 10],
    [13, 11],
    [12, 10],
  ]);
  const assessment = assessAsymmetry({ exercise: curl, rounds: session.rounds });

  assert.equal(assessment.status, "possible-persistent");
  assert.equal(assessment.side, "left");
  assert.equal(assessment.comparableRounds, 3);
  assert.equal(assessment.observations, 3);
  assert.deepEqual(assessment.counts, { left: 3, right: 0 });
  assert.equal(assessment.prescribesChange, false);
  assert.match(assessment.note, /no ajusta cargas ni series/);
});

test("two observations are not enough for a persistent asymmetry", () => {
  const session = asymmetrySession(2, [
    [12, 10],
    [12, 10],
  ]);
  const assessment = assessAsymmetry({ exercise: curl, rounds: session.rounds });

  assert.equal(assessment.status, "insufficient");
  assert.equal(assessment.observations, 2);
  assert.equal(assessment.minimumObservations, 3);
  assert.match(assessment.note, /al menos 3/);
  assert.equal(assessment.prescribesChange, false);
});

test("observations that change direction are mixed, not persistent", () => {
  const session = asymmetrySession(3, [
    [12, 10],
    [13, 11],
    [10, 12],
  ]);
  const assessment = assessAsymmetry({ exercise: curl, rounds: session.rounds });

  assert.equal(assessment.status, "mixed");
  assert.equal(assessment.observations, 3);
  assert.equal(assessment.prescribesChange, false);
  assert.match(assessment.note, /no coinciden/);
});

test("incomplete rounds count as evidence but never as observations", () => {
  let session = asymmetrySession(3, [
    [12, 10],
    [13, 11],
    [12, 10],
  ]);
  session = omitSide(session, { round: 2, side: "right" });
  const assessment = assessAsymmetry({ exercise: curl, rounds: session.rounds });

  assert.equal(assessment.comparableRounds, 2);
  assert.equal(assessment.observations, 2);
  assert.equal(assessment.status, "insufficient");
  assert.equal(assessment.comparisons[1].comparable, false);
  assert.match(assessment.comparisons[1].reason, /omitido/);
});

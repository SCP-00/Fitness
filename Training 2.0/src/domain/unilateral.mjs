/**
 * Training 2.0 — one round, two independent records.
 *
 * A unilateral round groups two records with the same exercise, variant and
 * round number. Each side (left / right) owns its own identity, external load,
 * quantity (reps or seconds, as the catalog declares), optional effort and
 * state. Completing, correcting or omitting one side never writes to the
 * other:
 *
 *   · `recordSide` replaces that side's record for the round, so a correction
 *     does not duplicate it and leaves the other side untouched;
 *   · `omitSide` clears the quantities and marks the side `omitted`, which
 *     keeps the round out of any pair comparison;
 *   · the catalog declares `mode: "bilateral" | "per-side"` explicitly. The
 *     engine never infers it from the name: a bilateral press with two
 *     dumbbells is still one row, while a per-side curl is two.
 *
 * The next suggestion reads the history of the side being trained, never the
 * other one. It reports the last record as evidence and prescribes nothing.
 *
 * Time is modelled with an injected clock (`now: () => epochMs`), so the domain
 * never reads the system clock. Work, the short side change and the round rest
 * are separate controls: starting one stops the other instead of running two
 * timers at once. The demo durations (10 s between sides, 60 s between
 * rounds) describe the flow, not a physiological prescription.
 *
 * Pure: no DOM, no clock, no I/O. Tested at `tests/unilateral.test.mjs`.
 *
 * @module domain/unilateral
 */

/** @typedef {"left" | "right"} Side */
/** @typedef {"easy" | "near" | "failure"} EffortMark */
/**
 * @typedef {{ id: string, name: string,
 *   mode: "bilateral" | "per-side", measure: "reps" | "seconds",
 *   implements?: number }} Exercise
 */
/**
 * @typedef {{ side: Side, round: number,
 *   status: "pending" | "recorded" | "omitted",
 *   weightKg: number | null, reps: number | null, seconds: number | null,
 *   effort: EffortMark | null, technique: string | null,
 *   equipment: string | null, note: string | null }} SideRecord
 */
/**
 * @typedef {{ round: number, sides: Record<Side, SideRecord> }} Round
 */
/**
 * @typedef {{ exerciseId: string, exerciseName: string, measure: "reps" | "seconds",
 *   variant: string, technique: string | null, equipment: string | null,
 *   startSide: Side, activeSide: Side, rounds: Round[] }} UnilateralSession
 */

/** @type {readonly Side[]} */
export const SIDES = Object.freeze(["left", "right"]);

/** @type {readonly EffortMark[]} */
export const EFFORTS = Object.freeze(["easy", "near", "failure"]);

/** Human labels for the surfaces. */
export const SIDE_LABELS = Object.freeze({
  left: "izquierdo",
  right: "derecho",
  both: "bilateral",
});

/**
 * Demo-only durations. They illustrate the flow; nothing here is a
 * prescription.
 */
export const DEMO_UNILATERAL_TIMING = Object.freeze({
  sideChangeSec: 10,
  roundRestSec: 60,
});

/**
 * A small demo catalog that declares the registration mode. Note the two
 * bilateral exercises: the press carries two dumbbells and still logs one row.
 * @type {Readonly<Record<string, Exercise>>}
 */
export const DEMO_UNILATERAL_EXERCISES = Object.freeze({
  "dumbbell-curl": Object.freeze({
    id: "dumbbell-curl",
    name: "Curl con mancuerna a un brazo",
    mode: "per-side",
    measure: "reps",
    implements: 1,
  }),
  "side-plank": Object.freeze({
    id: "side-plank",
    name: "Plancha lateral",
    mode: "per-side",
    measure: "seconds",
    implements: 0,
  }),
  "dumbbell-floor-press": Object.freeze({
    id: "dumbbell-floor-press",
    name: "Press de suelo con mancuernas",
    mode: "bilateral",
    measure: "reps",
    implements: 2,
  }),
  "glute-bridge": Object.freeze({
    id: "glute-bridge",
    name: "Puente de glúteos",
    mode: "bilateral",
    measure: "reps",
    implements: 0,
  }),
});

/**
 * How an exercise is logged. The catalog has to say it; there is no fallback
 * from the name.
 * @param {Exercise} exercise
 * @returns {{ mode: "bilateral" | "per-side", measure: "reps" | "seconds",
 *   implements: number, sides: string[], rowsPerRound: number }}
 */
export function registrationOf(exercise) {
  if (!exercise || (exercise.mode !== "bilateral" && exercise.mode !== "per-side")) {
    throw new TypeError(
      'El catálogo debe declarar mode: "bilateral" o "per-side"; el motor no lo deduce del nombre.',
    );
  }
  if (exercise.measure !== "reps" && exercise.measure !== "seconds") {
    throw new TypeError('El catálogo debe declarar measure: "reps" o "seconds".');
  }
  const perSide = exercise.mode === "per-side";
  return {
    mode: exercise.mode,
    measure: exercise.measure,
    implements: exercise.implements ?? 1,
    sides: perSide ? [...SIDES] : ["both"],
    rowsPerRound: perSide ? 2 : 1,
  };
}

/** @param {Side} side */
function assertSide(side) {
  if (!SIDES.includes(side)) {
    throw new RangeError(`El lado debe ser "left" o "right"; recibido: ${String(side)}.`);
  }
}

/**
 * @param {Side} side
 * @param {number} round
 * @param {{ technique?: string | null, equipment?: string | null }} context
 * @returns {SideRecord}
 */
function pendingRecord(side, round, context) {
  return {
    side,
    round,
    status: "pending",
    weightKg: null,
    reps: null,
    seconds: null,
    effort: null,
    technique: context.technique ?? null,
    equipment: context.equipment ?? null,
    note: null,
  };
}

/**
 * Build a per-side session. Bilateral exercises are rejected here: they keep a
 * single row and never enter this module.
 * @param {{ exercise: Exercise, roundCount?: number, variant?: string,
 *   technique?: string | null, equipment?: string | null, startSide?: Side }} input
 * @returns {UnilateralSession}
 */
export function createSession({
  exercise,
  roundCount = 3,
  variant = "base",
  technique = null,
  equipment = null,
  startSide = "left",
}) {
  const registration = registrationOf(exercise);
  if (registration.mode !== "per-side") {
    throw new TypeError(
      `${exercise.name} se registra como una sola fila (${registration.mode}); no se divide por lados.`,
    );
  }
  if (!Number.isInteger(roundCount) || roundCount < 1) {
    throw new RangeError("roundCount debe ser un entero positivo.");
  }
  assertSide(startSide);

  /** @type {Round[]} */
  const rounds = [];
  for (let round = 1; round <= roundCount; round += 1) {
    rounds.push({
      round,
      sides: {
        left: pendingRecord("left", round, { technique, equipment }),
        right: pendingRecord("right", round, { technique, equipment }),
      },
    });
  }

  return {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    measure: registration.measure,
    variant,
    technique,
    equipment,
    startSide,
    activeSide: startSide,
    rounds,
  };
}

/**
 * @param {UnilateralSession} session
 * @param {number} round
 * @returns {Round}
 */
function roundOf(session, round) {
  const entry = session.rounds.find((candidate) => candidate.round === round);
  if (!entry) {
    throw new RangeError(
      `La ronda ${String(round)} no existe; la sesión tiene ${session.rounds.length}.`,
    );
  }
  return entry;
}

/**
 * The active side is a UI concern; the domain only keeps it consistent.
 * @param {UnilateralSession} session
 * @param {Side} side
 * @returns {UnilateralSession}
 */
export function setActiveSide(session, side) {
  assertSide(side);
  return { ...session, activeSide: side };
}

/**
 * One side's record, whatever its state.
 * @param {UnilateralSession} session
 * @param {number} round
 * @param {Side} side
 * @returns {SideRecord}
 */
export function recordOf(session, round, side) {
  assertSide(side);
  return roundOf(session, round).sides[side];
}

/**
 * @param {UnilateralSession} session
 * @param {number} round
 * @param {Side} side
 * @param {SideRecord} record
 * @returns {UnilateralSession}
 */
function replaceSide(session, round, side, record) {
  return {
    ...session,
    rounds: session.rounds.map((entry) =>
      entry.round === round
        ? { ...entry, sides: { ...entry.sides, [side]: record } }
        : entry,
    ),
  };
}

/**
 * @param {unknown} value
 * @returns {EffortMark | null}
 */
function normalizeEffort(value) {
  if (value === null || value === undefined) return null;
  if (!EFFORTS.includes(/** @type {EffortMark} */ (value))) {
    throw new RangeError(
      'El esfuerzo debe ser "easy", "near", "failure" o null; nunca se deduce.',
    );
  }
  return /** @type {EffortMark} */ (value);
}

/**
 * Record or correct one side of one round. A correction replaces that side's
 * record; the other side and the other rounds are untouched.
 * @param {UnilateralSession} session
 * @param {{ round: number, side: Side, weightKg?: number | null,
 *   reps?: number | null, seconds?: number | null,
 *   effort?: EffortMark | null, technique?: string | null,
 *   equipment?: string | null, note?: string | null }} input
 * @returns {UnilateralSession}
 */
export function recordSide(
  session,
  {
    round,
    side,
    weightKg = null,
    reps = null,
    seconds = null,
    effort = null,
    technique,
    equipment,
    note = null,
  },
) {
  assertSide(side);
  roundOf(session, round);

  if (weightKg !== null && (!Number.isFinite(weightKg) || weightKg < 0)) {
    throw new RangeError("La carga externa debe ser un número mayor o igual a 0, o null.");
  }

  /** @type {{ reps: number | null, seconds: number | null }} */
  let quantity;
  if (session.measure === "reps") {
    if (!Number.isInteger(reps) || reps <= 0) {
      throw new RangeError("Este ejercicio se registra en repeticiones enteras positivas.");
    }
    if (seconds !== null && seconds !== undefined) {
      throw new RangeError("Este ejercicio se registra en repeticiones, no en segundos.");
    }
    quantity = { reps, seconds: null };
  } else {
    if (!Number.isFinite(seconds) || seconds <= 0) {
      throw new RangeError("Este ejercicio se registra en segundos positivos.");
    }
    if (reps !== null && reps !== undefined) {
      throw new RangeError("Este ejercicio se registra en segundos, no en repeticiones.");
    }
    quantity = { reps: null, seconds };
  }

  const previous = session.rounds
    .find((entry) => entry.round === round)
    ?.sides[side];

  return replaceSide(session, round, side, {
    side,
    round,
    status: "recorded",
    weightKg,
    ...quantity,
    effort: normalizeEffort(effort),
    technique: technique === undefined ? (previous?.technique ?? null) : technique,
    equipment: equipment === undefined ? (previous?.equipment ?? null) : equipment,
    note,
  });
}

/**
 * Omit one side. The omitted side loses its quantities and never counts as a
 * comparable pair; the other side stays exactly as it was.
 * @param {UnilateralSession} session
 * @param {{ round: number, side: Side, reason?: string | null }} input
 * @returns {UnilateralSession}
 */
export function omitSide(session, { round, side, reason = null }) {
  assertSide(side);
  roundOf(session, round);
  const previous = session.rounds
    .find((entry) => entry.round === round)
    ?.sides[side];

  return replaceSide(session, round, side, {
    side,
    round,
    status: "omitted",
    weightKg: null,
    reps: null,
    seconds: null,
    effort: null,
    technique: previous?.technique ?? null,
    equipment: previous?.equipment ?? null,
    note: reason,
  });
}

/**
 * Recorded sides only, in round order.
 * @param {UnilateralSession} session
 * @param {Side} side
 * @returns {SideRecord[]}
 */
export function sideRecords(session, side) {
  assertSide(side);
  return session.rounds
    .map((entry) => entry.sides[side])
    .filter((record) => record.status === "recorded");
}

/**
 * @param {UnilateralSession} session
 * @param {Side} side
 * @returns {SideRecord | null}
 */
export function lastRecordFor(session, side) {
  const records = sideRecords(session, side);
  return records.length > 0 ? records[records.length - 1] : null;
}

/**
 * The next suggestion for one side, read only from that side's history. It
 * carries the last record as evidence and prescribes no change.
 * @param {{ session: UnilateralSession, side: Side }} input
 */
export function nextSuggestion({ session, side }) {
  assertSide(side);
  const last = lastRecordFor(session, side);
  const label = SIDE_LABELS[side];

  if (!last) {
    return {
      side,
      source: "empty",
      hasHistory: false,
      basisRound: null,
      weightKg: null,
      reps: null,
      seconds: null,
      effort: null,
      prescribesChange: false,
      reason: `El lado ${label} no tiene registros todavía.`,
    };
  }

  return {
    side,
    source: "side-history",
    hasHistory: true,
    basisRound: last.round,
    weightKg: last.weightKg,
    reps: last.reps,
    seconds: last.seconds,
    effort: last.effort,
    prescribesChange: false,
    reason: `Se lee el último registro del lado ${label} (ronda ${last.round}).`,
  };
}

/**
 * One round as the pair the athlete logged, with explicit missing sides.
 * @param {UnilateralSession} session
 * @param {number} round
 */
export function roundPair(session, round) {
  const entry = roundOf(session, round);
  const missing = SIDES.filter(
    (side) => entry.sides[side].status !== "recorded",
  );
  return {
    round,
    left: entry.sides.left,
    right: entry.sides.right,
    complete: missing.length === 0,
    missing,
  };
}

/**
 * The session as rows for Historial: rounds in order, left before right.
 * @param {UnilateralSession} session
 * @returns {SideRecord[]}
 */
export function roundRows(session) {
  return session.rounds.flatMap((entry) => [entry.sides.left, entry.sides.right]);
}

// ── Transitions and the injected clock ──────────────────────────────────────

/**
 * What follows a finished side.
 * @param {{ side: Side, timing?: { sideChangeSec: number, roundRestSec: number } }} input
 * @returns {{ kind: "side-change" | "round-rest", from: Side,
 *   to: Side | null, seconds: number, label: string }}
 */
export function transitionAfter({ side, timing = DEMO_UNILATERAL_TIMING }) {
  assertSide(side);
  if (side === "left") {
    return {
      kind: "side-change",
      from: "left",
      to: "right",
      seconds: timing.sideChangeSec,
      label: "Pausa entre lados",
    };
  }
  return {
    kind: "round-rest",
    from: "right",
    to: null,
    seconds: timing.roundRestSec,
    label: "Descanso entre rondas",
  };
}

/**
 * @typedef {{ kind: "work" | "side-change" | "round-rest", seconds: number,
 *   startedAt: number, endsAt: number }} Phase
 * @typedef {{ work: Phase | null, rest: Phase | null }} Timers
 */

/** @returns {Timers} */
export function createTimers() {
  return { work: null, rest: null };
}

/**
 * @param {{ kind: Phase["kind"], seconds: number, now: () => number }} input
 * @returns {Phase}
 */
export function startPhase({ kind, seconds, now }) {
  if (!["work", "side-change", "round-rest"].includes(kind)) {
    throw new RangeError(`Fase desconocida: ${String(kind)}.`);
  }
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new RangeError("La fase necesita una duración positiva en segundos.");
  }
  if (typeof now !== "function") {
    throw new TypeError("El reloj se inyecta como now: () => epochMs.");
  }
  const startedAt = now();
  if (!Number.isFinite(startedAt)) {
    throw new TypeError("now() debe devolver milisegundos numéricos.");
  }
  return { kind, seconds, startedAt, endsAt: startedAt + seconds * 1000 };
}

/**
 * @param {Phase | null} phase
 * @param {() => number} now
 */
export function phaseState(phase, now) {
  if (!phase) return null;
  const instant = now();
  const remainingMs = Math.max(0, phase.endsAt - instant);
  return {
    kind: phase.kind,
    seconds: phase.seconds,
    remainingSec: Math.ceil(remainingMs / 1000),
    elapsedSec: Math.min(
      phase.seconds,
      Math.max(0, Math.floor((instant - phase.startedAt) / 1000)),
    ),
    running: remainingMs > 0,
    done: remainingMs === 0,
  };
}

/**
 * Start a work phase. It stops any rest phase: two timers never run at once.
 * @param {{ timers?: Timers, seconds: number, now: () => number }} input
 * @returns {Timers}
 */
export function startWork({ timers = createTimers(), seconds, now }) {
  return { work: startPhase({ kind: "work", seconds, now }), rest: null };
}

/**
 * Start the transition after a side. Its kind comes from `transitionAfter`.
 * @param {{ timers?: Timers, transition: ReturnType<typeof transitionAfter>,
 *   seconds?: number, now: () => number }} input
 * @returns {Timers}
 */
export function startTransition({
  timers = createTimers(),
  transition,
  seconds = transition.seconds,
  now,
}) {
  return {
    work: null,
    rest: startPhase({ kind: transition.kind, seconds, now }),
  };
}

/**
 * Both timer slots, each with its own remaining time.
 * @param {{ timers: Timers, now: () => number }} input
 */
export function timersState({ timers, now }) {
  const work = phaseState(timers.work, now);
  const rest = phaseState(timers.rest, now);
  const running = [work, rest].filter((phase) => phase?.running);
  return {
    work,
    rest,
    running: running.map((phase) => phase.kind),
    concurrent: running.length > 1,
  };
}

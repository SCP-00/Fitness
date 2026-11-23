/**
 * Training 2.0 — the real log as the input of `muscleExposure`.
 *
 * `muscleExposure` counts sets; this module is the one place that knows where
 * the prototype actually keeps them. It reads, never writes, and it does not
 * import a view: the semantics below are the ones Entrenar and Historial
 * implement, restated here in the domain so a test can pin them.
 *
 * Where the sets come from:
 *
 *   · `state.history` — the saved sessions. One row is one logged set, with its
 *     own `id` and `day`;
 *   · `state.session.recorded` — the bilateral rows of the session in progress;
 *   · `state.session.skipped` — bilateral rows the athlete omitted. They enter as
 *     `omitted`, so they are reported instead of vanishing;
 *   · `state.session.unilateral.rounds` + `unilateral.records` — every side of
 *     every round, resolved through `side.recordKey`. The round key carries the
 *     exercise, the variant and the round number, so each side keeps its own
 *     identity and a 12 kg × 8 left plus a 10 kg × 8 right are two sets.
 *
 * Rules, all of them tested:
 *
 *   · a set keeps its real ID when it has one, and its real day. A current row
 *     with no day is dated `state.today` — never the correction timestamp:
 *     `recordedAt` says when the row was written, not when the work happened;
 *   · if a set has no ID, the fallback is stable: `session|<exercise>|<set>` for
 *     a bilateral row, and the round and side keys for a unilateral one. It does
 *     not depend on the array position, so a correction keeps the same ID;
 *   · the last state of a set wins by ID: a corrected row replaces the earlier
 *     one, and a row already materialised in Historial is counted once;
 *   · unilateral records marked `history: true` are reference rows for the
 *     suggestion (the demo's `lastBySide`), not work done in this session, so
 *     they stay out. The demo rows in `state.history` *do* represent history and
 *     stay in;
 *   · effort is the explicit mark or `null`. `near_failure` is accepted because
 *     the tracking fixtures already use it; any other string is unknown, never
 *     guessed.
 *
 * Pure. Tested at `tests/exposure-records.test.mjs`.
 *
 * @module domain/exposure-records
 */

/** The three marks the log stores. */
export const RECORDED_EFFORTS = Object.freeze(["easy", "near", "failure"]);

/**
 * The views wrote `near_failure` in their fixtures; it means the same as
 * `near`. Nothing else is aliased.
 */
const EFFORT_ALIASES = Object.freeze({ near_failure: "near" });

/**
 * The declared effort of a stored row, or `null` when it is unknown.
 * @param {unknown} value
 * @returns {"easy" | "near" | "failure" | null}
 */
export function normalizeRecordedEffort(value) {
  if (typeof value !== "string") return null;
  const key = EFFORT_ALIASES[value] ?? value;
  return /** @type {"easy" | "near" | "failure" | null} */ (
    RECORDED_EFFORTS.includes(key) ? key : null
  );
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;

/**
 * The civil day a row was performed. The log stores days, not instants; an
 * instant is cut to its declared date instead of being re-zoned here, because
 * the local timezone belongs to the view.
 * @param {unknown} value
 * @returns {string | null}
 */
export function performedDay(value) {
  const match = ISO_DAY.exec(String(value ?? ""));
  return match ? match[0] : null;
}

/** @param {unknown} value */
const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * The role table the state declares, ready for `muscleExposure`.
 *
 * The demo state ships no muscle data: its exercises only have a name and gear,
 * so the result is usually empty and the exposure reports the gap as unmapped
 * instead of inventing a role. When an exercise does declare `roles` (or the
 * shared catalogue's `muscles` with an intensity), it is passed through.
 * @param {{ exercises?: Record<string, unknown> }} state
 * @returns {Record<string, { roles: Record<string, string[]> } |
 *   { muscles: { muscle: string, intensity: 1 | 2 | 3 }[] }>}
 */
export function exerciseRolesFromState(state) {
  /** @type {Record<string, any>} */
  const catalog = {};
  for (const [id, exercise] of Object.entries(state?.exercises ?? {})) {
    if (!isObject(exercise)) continue;
    if (isObject(exercise.roles)) {
      catalog[id] = {
        roles: {
          primary: [...(exercise.roles.primary ?? [])],
          secondary: [...(exercise.roles.secondary ?? [])],
          stabilization: [...(exercise.roles.stabilization ?? [])],
        },
      };
      continue;
    }
    if (Array.isArray(exercise.muscles) && exercise.muscles.length > 0) {
      catalog[id] = { muscles: exercise.muscles.map((item) => ({ ...item })) };
    }
  }
  return catalog;
}

/**
 * @typedef {{ id: string, day: string, exerciseId: string,
 *   side: "left" | "right" | "both", round: number | null,
 *   effort: "easy" | "near" | "failure" | null,
 *   status: "recorded" | "omitted",
 *   source: string }} ExposureRecord
 */

/**
 * The bilateral half: history, skipped rows and the session's recorded sets.
 * @param {Record<string, any>} state
 * @param {string} today
 * @param {{ sets: ExposureRecord[], gaps: string[] }} out
 */
function collectBilateral(state, today, out) {
  const session = isObject(state.session) ? state.session : {};
  const fallbackExercise = session.exerciseId ?? "unknown";

  const push = (/** @type {ExposureRecord} */ record) => out.sets.push(record);

  // Omissions first: a set that later got recorded must win over its omission.
  const skipped = Array.isArray(session.skipped) ? session.skipped : [];
  skipped.forEach((set, index) => {
    if (set === null || set === undefined) return;
    const exerciseId = String(fallbackExercise);
    push({
      id: `session|${exerciseId}|${set}`,
      day: today,
      exerciseId,
      side: "both",
      round: null,
      effort: null,
      status: "omitted",
      source: "state.session.skipped",
    });
    void index;
  });

  for (const [index, row] of (Array.isArray(state.history) ? state.history : []).entries()) {
    if (!isObject(row)) continue;
    const exerciseId = String(row.exerciseId ?? fallbackExercise);
    push({
      id: String(row.id ?? `history-${index + 1}`),
      day: performedDay(row.day) ?? today,
      exerciseId,
      side: "both",
      round: Number.isInteger(row.round) ? row.round : null,
      effort: normalizeRecordedEffort(row.effort ?? row.rpe ?? null),
      status: "recorded",
      source: "state.history",
    });
  }

  for (const [index, row] of (Array.isArray(session.recorded) ? session.recorded : []).entries()) {
    if (!isObject(row)) continue;
    const exerciseId = String(row.exerciseId ?? fallbackExercise);
    const set = Number.isInteger(row.set) ? row.set : null;
    push({
      id: String(
        row.id ??
          (set !== null ? `session|${exerciseId}|${set}` : `session-record-${index + 1}`),
      ),
      day: performedDay(row.day) ?? today,
      exerciseId,
      side: "both",
      round: set,
      effort: normalizeRecordedEffort(row.effort ?? row.rpe ?? null),
      status: "recorded",
      source: "state.session.recorded",
    });
  }
}

/**
 * The unilateral half: one set per side of every round, when that side is
 * recorded or omitted.
 * @param {Record<string, any>} state
 * @param {string} today
 * @param {{ sets: ExposureRecord[], gaps: string[] }} out
 */
function collectUnilateral(state, today, out) {
  const unilateral = isObject(state.session) ? state.session.unilateral : null;
  if (!isObject(unilateral)) return;

  /** @type {Map<string, any>} */
  const records = new Map();
  for (const record of Array.isArray(unilateral.records) ? unilateral.records : []) {
    if (isObject(record) && typeof record.key === "string") {
      records.set(record.key, record);
    }
  }

  const rounds = Object.values(unilateral.rounds ?? {}).filter(isObject);
  for (const round of rounds) {
    const exerciseId = String(round.exerciseId ?? "unknown");
    for (const [side, state_] of Object.entries(round.sides ?? {})) {
      if (side !== "left" && side !== "right") continue;
      const status = isObject(state_) ? state_.status : null;
      if (status !== "recorded" && status !== "skipped") continue;

      const record =
        typeof state_.recordKey === "string" ? records.get(state_.recordKey) : null;
      if (status === "recorded" && !record) {
        out.gaps.push(
          `Lado ${side} de «${String(round.key ?? exerciseId)}» marcado como registrado sin un registro que resolver.`,
        );
        continue;
      }
      // A reference row for the suggestion is not work done in this session.
      if (record?.history === true) continue;

      out.sets.push({
        id: String(record?.key ?? `${String(round.key ?? exerciseId)}|${side}`),
        day: performedDay(record?.day) ?? today,
        exerciseId,
        side,
        round: Number.isInteger(round.round)
          ? round.round
          : Number.isInteger(record?.round)
            ? record.round
            : null,
        effort: normalizeRecordedEffort(record?.effort ?? null),
        status: status === "recorded" ? "recorded" : "omitted",
        source: "state.session.unilateral",
      });
    }
  }
}

/**
 * The period the exposure covers when the caller does not choose one: the days
 * the log actually has. Never a guessed window.
 * @param {readonly ExposureRecord[]} sets
 * @param {string} today
 */
function periodOfSets(sets, today) {
  const days = sets.map((set) => set.day).sort();
  if (days.length === 0) return { from: today, to: today };
  return { from: days[0], to: days[days.length - 1] };
}

/**
 * The input of `muscleExposure`, built from the prototype's own state.
 *
 * @param {{ today?: string, history?: unknown[], session?: unknown,
 *   exercises?: unknown }} state
 * @param {{ period?: { from: string, to: string } }} [options]
 * @returns {{ sets: ExposureRecord[], catalog: Record<string, unknown>,
 *   period: { from: string, to: string }, gaps: string[] }}
 */
export function exposureSetsFromState(state, { period } = {}) {
  if (!isObject(state)) {
    throw new TypeError("El estado de la demo es necesario para leer el registro.");
  }
  const today = performedDay(state.today) ?? "1970-01-01";
  const out = { sets: [], gaps: [] };

  collectBilateral(state, today, out);
  collectUnilateral(state, today, out);

  // Last state of a set wins by ID. A Map replaces the value and keeps the
  // first insertion position, so the order stays the order of the log.
  /** @type {Map<string, ExposureRecord>} */
  const byId = new Map();
  for (const set of out.sets) byId.set(set.id, set);

  const sets = [...byId.values()];
  return {
    sets,
    catalog: exerciseRolesFromState(state),
    period: period ? { from: period.from, to: period.to } : periodOfSets(sets, today),
    gaps: out.gaps,
  };
}

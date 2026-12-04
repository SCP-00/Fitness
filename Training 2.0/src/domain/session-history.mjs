/**
 * Training 2.0 — closing a session turns its logged sets into history.
 *
 * Until now the session's bilateral sets lived only in `session.recorded`, so
 * Historial, Progreso and `muscleExposure` read them from the live session and
 * they would disappear with it. This module is the one place that decides what a
 * closed session leaves behind.
 *
 * Rules:
 *
 *   · every recorded set becomes one row of `state.history`, with the same
 *     fields the log already used: exercise, load, reps, rest and the declared
 *     effort. An unknown or misspelt effort stays `null`, never guessed;
 *   · the ID is kept when the row has one. Otherwise it is stable and
 *     non-positional: `session|<exercise>|<set>`, the same fallback
 *     `exposure-records` uses, so closing twice cannot duplicate a set;
 *   · the day is the row's own day, or `state.today` for a row written today.
 *     Never the closing instant;
 *   · an omitted bilateral set is not work: it does not become a history row;
 *   · a row whose ID is already in history is not appended again. Closing is
 *     idempotent;
 *   · unilateral rounds are not copied. They live in `session.unilateral` and
 *     Historial reads them from there, so moving them would duplicate them.
 *
 * Pure except for `applySessionClose`, which fills a draft the view already
 * owns. Tested at `tests/session-history.test.mjs`.
 *
 * @module domain/session-history
 */

import {
  normalizeRecordedEffort,
  performedDay,
} from "./exposure-records.mjs";

/** @param {unknown} value */
const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * The rows a closed session adds to history.
 * @param {{ today?: string, history?: unknown[], session?: unknown }} state
 * @returns {Array<{ id: string, day: string, exerciseId: string,
 *   weightKg: number | null, reps: number | null, restSec: number | null,
 *   effort: "easy" | "near" | "failure" | null, set?: number,
 *   corrected?: true }>}
 */
export function sessionHistoryRows(state) {
  if (!isObject(state)) {
    throw new TypeError("El estado de la demo es necesario para cerrar la sesión.");
  }
  const session = isObject(state.session) ? state.session : {};
  if (session.status === "finished") return [];

  const today = performedDay(state.today) ?? "1970-01-01";
  const known = new Set(
    (Array.isArray(state.history) ? state.history : [])
      .filter(isObject)
      .map((row) => String(row.id)),
  );
  const recorded = Array.isArray(session.recorded) ? session.recorded : [];
  const fallbackExercise = String(session.exerciseId ?? "unknown");

  /** @type {ReturnType<typeof sessionHistoryRows>} */
  const rows = [];
  recorded.forEach((entry, index) => {
    if (!isObject(entry)) return;
    const exerciseId = String(entry.exerciseId ?? fallbackExercise);
    const set = Number.isInteger(entry.set) ? entry.set : null;
    const id = String(
      entry.id ??
        (set !== null
          ? `session|${exerciseId}|${set}`
          : `session|${exerciseId}|row-${index + 1}`),
    );
    if (known.has(id)) return;
    known.add(id);

    const row = {
      id,
      day: performedDay(entry.day) ?? today,
      exerciseId,
      weightKg: Number.isFinite(entry.weightKg) ? entry.weightKg : null,
      reps: Number.isFinite(entry.reps) ? entry.reps : null,
      restSec: Number.isFinite(entry.restSec) ? entry.restSec : null,
      effort: normalizeRecordedEffort(entry.effort ?? entry.rpe ?? null),
    };
    if (set !== null) row.set = set;
    if (entry.corrected === true) row.corrected = true;
    rows.push(row);
  });
  return rows;
}

/**
 * Apply the close to a draft the caller owns: append the rows once, empty the
 * session's bilateral log and mark it finished. An empty close still closes.
 *
 * @param {{ today?: string, history?: unknown[], session?: any }} state
 * @param {{ finishedAt?: string }} [options]
 * @returns {ReturnType<typeof sessionHistoryRows>} the rows actually added
 */
export function applySessionClose(state, { finishedAt } = {}) {
  const rows = sessionHistoryRows(state);
  if (!Array.isArray(state.history)) state.history = [];
  state.history.push(...rows);

  const session = state.session;
  if (!isObject(session)) return rows;
  session.recorded = [];
  session.skipped = [];
  session.status = "finished";
  if (finishedAt) session.finishedAt = finishedAt;
  return rows;
}

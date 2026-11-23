/**
 * Training 2.0 — the effective week for the equipment actually available.
 *
 * The week has a template (what was planned) and an equipment history (what
 * the athlete changed, and when). This module projects the *pending* work on
 * top of both, without rewriting either:
 *
 *   · `solo-hoy` applies to its own day only, and only while that day is the
 *     local civil day. The next day it is expired, not replayed.
 *   · `desde-hoy` rules from its applied day onwards, until a later change
 *     takes over from that later day.
 *   · A finished session is preserved exactly as it was logged.
 *   · An exercise with recorded sets keeps its identity even if the new
 *     profile no longer has the gear; only the pending remainder adapts.
 *   · An exercise with no compatible substitute stays in the projection,
 *     marked `needs-review` with the missing gear — never silently dropped.
 *
 * Pure: dates are plain `YYYY-MM-DD` civil strings, no clock, no I/O.
 * Tested at `tests/plan-equipment.test.mjs`.
 *
 * @module domain/plan-equipment
 */

/**
 * @typedef {{ id: string, name: string, gear: readonly string[] }} Exercise
 * @typedef {{ name: string, gear: readonly string[] }} Profile
 * @typedef {{ day: string, title: string, exerciseIds: readonly string[],
 *   status?: "planned" | "in-progress" | "finished",
 *   recordedSets?: Readonly<Record<string, number>> }} WeekDay
 * @typedef {{ profileId: string, scope: "today" | "from-today",
 *   appliedOn: string }} EquipmentChange
 * @typedef {{ id: string, name: string, gear: readonly string[],
 *   status: "planned" | "substitute" | "recorded" | "preserved" | "needs-review",
 *   changedFrom: string | null, recordedSets: number, available: boolean,
 *   missingGear: readonly string[] }} ProjectedExercise
 * @typedef {{ id: string, name: string, missingGear: readonly string[],
 *   reason: string }} UnavailableExercise
 * @typedef {{ day: string, title: string, profileId: string,
 *   status: "planned" | "in-progress" | "finished", preserved: boolean,
 *   changed: boolean, exercises: ProjectedExercise[],
 *   unavailable: UnavailableExercise[] }} ProjectedDay
 * @typedef {{ today: string, baseProfileId: string, days: ProjectedDay[],
 *   temporary: { profileId: string, appliedOn: string, active: boolean } | null,
 *   sustained: { profileId: string, appliedOn: string } | null }} WeekProjection
 */

/**
 * Substitute catalog for the demo weeks. It is data, not a rule: callers can
 * pass their own map, and an alternate whose own gear is unavailable is never
 * chosen.
 * @type {Readonly<Record<string, readonly string[]>>}
 */
export const DEMO_SUBSTITUTES = Object.freeze({
  "dumbbell-floor-press": Object.freeze(["push-ups"]),
  "dumbbell-split-squat": Object.freeze(["reverse-lunge"]),
  dips: Object.freeze(["push-ups"]),
  // Pull-ups stay without a compatible substitute in the demo: the projection
  // must show the gap instead of inventing a variation.
  "pull-ups": Object.freeze([]),
});

const gearAvailable = (gear, available) =>
  gear.every((item) => available.includes(item));

const missingGearOf = (gear, available) =>
  gear.filter((item) => !available.includes(item));

/**
 * Changes in application order; the caller's array order breaks date ties.
 * @param {readonly EquipmentChange[]} changes
 * @returns {EquipmentChange[]}
 */
function orderedChanges(changes) {
  return changes
    .map((change, index) => ({ change, index }))
    .sort((a, b) => {
      const byDay = a.change.appliedOn.localeCompare(b.change.appliedOn);
      return byDay !== 0 ? byDay : a.index - b.index;
    })
    .map((entry) => entry.change);
}

/**
 * The profile that rules a given civil day.
 * @param {{ day: string, today: string, baseProfileId: string,
 *   changes?: readonly EquipmentChange[] }} input
 * @returns {string}
 */
export function effectiveProfileId({
  day,
  today,
  baseProfileId,
  changes = [],
}) {
  let profileId = baseProfileId;
  let temporary = null;
  for (const change of orderedChanges(changes)) {
    if (change.appliedOn > day) continue;
    if (change.scope === "today") {
      // A temporary change only ever covers its own day, and only while that
      // day is still today. Once the civil day advances it expires.
      if (change.appliedOn === day && change.appliedOn === today) {
        temporary = change;
      }
      continue;
    }
    if (change.scope === "from-today") profileId = change.profileId;
  }
  return temporary ? temporary.profileId : profileId;
}

/**
 * @param {readonly EquipmentChange[]} changes
 * @param {string} today
 */
function temporaryStatus(changes, today) {
  const temporary = orderedChanges(changes).filter(
    (change) => change.scope === "today",
  );
  const last = temporary[temporary.length - 1];
  if (!last) return null;
  return {
    profileId: last.profileId,
    appliedOn: last.appliedOn,
    active: last.appliedOn === today,
  };
}

/**
 * @param {readonly EquipmentChange[]} changes
 * @param {string} today
 */
function sustainedStatus(changes, today) {
  const sustained = orderedChanges(changes).filter(
    (change) => change.scope === "from-today" && change.appliedOn <= today,
  );
  const last = sustained[sustained.length - 1];
  return last ? { profileId: last.profileId, appliedOn: last.appliedOn } : null;
}

/**
 * Project one day.
 * @param {WeekDay} day
 * @param {{
 *   today: string,
 *   baseProfileId: string,
 *   changes: readonly EquipmentChange[],
 *   exercises: Record<string, Exercise>,
 *   profiles: Record<string, Profile>,
 *   substitutes: Record<string, readonly string[]>,
 * }} context
 * @returns {ProjectedDay}
 */
function projectDay(day, context) {
  const profileId = effectiveProfileId({
    day: day.day,
    today: context.today,
    baseProfileId: context.baseProfileId,
    changes: context.changes,
  });
  const gear = context.profiles[profileId]?.gear ?? [];
  const recorded = day.recordedSets ?? {};
  const hasRecorded = Object.values(recorded).some((count) => count > 0);
  const status = day.status ?? (hasRecorded ? "in-progress" : "planned");
  const finished = status === "finished";

  /** @type {ProjectedExercise[]} */
  const exercises = [];
  /** @type {UnavailableExercise[]} */
  const unavailable = [];

  for (const id of day.exerciseIds) {
    const exercise = context.exercises[id];
    const recordedSets = recorded[id] ?? 0;

    if (!exercise) {
      const entry = {
        id,
        name: id,
        gear: [],
        status: /** @type {const} */ ("needs-review"),
        changedFrom: null,
        recordedSets,
        available: false,
        missingGear: [],
      };
      exercises.push(entry);
      unavailable.push({
        id,
        name: id,
        missingGear: [],
        reason: "El catálogo de la demo no contiene este ejercicio.",
      });
      continue;
    }

    // A finished session is history: it is not re-projected at all.
    if (finished) {
      exercises.push({
        id,
        name: exercise.name,
        gear: exercise.gear,
        status: "preserved",
        changedFrom: null,
        recordedSets,
        available: gearAvailable(exercise.gear, gear),
        missingGear: [],
      });
      continue;
    }

    // Recorded sets keep their exercise even if the gear changed; only the
    // pending remainder is projected.
    if (recordedSets > 0) {
      exercises.push({
        id,
        name: exercise.name,
        gear: exercise.gear,
        status: "recorded",
        changedFrom: null,
        recordedSets,
        available: gearAvailable(exercise.gear, gear),
        missingGear: [],
      });
      continue;
    }

    if (gearAvailable(exercise.gear, gear)) {
      exercises.push({
        id,
        name: exercise.name,
        gear: exercise.gear,
        status: "planned",
        changedFrom: null,
        recordedSets: 0,
        available: true,
        missingGear: [],
      });
      continue;
    }

    const substitute = (context.substitutes[id] ?? [])
      .map((alternateId) => ({
        alternateId,
        exercise: context.exercises[alternateId],
      }))
      .find(
        (candidate) =>
          candidate.exercise && gearAvailable(candidate.exercise.gear, gear),
      );

    if (substitute) {
      exercises.push({
        id: substitute.alternateId,
        name: substitute.exercise.name,
        gear: substitute.exercise.gear,
        status: "substitute",
        changedFrom: id,
        recordedSets: 0,
        available: true,
        missingGear: [],
      });
      continue;
    }

    const missingGear = missingGearOf(exercise.gear, gear);
    exercises.push({
      id,
      name: exercise.name,
      gear: exercise.gear,
      status: "needs-review",
      changedFrom: null,
      recordedSets: 0,
      available: false,
      missingGear,
    });
    unavailable.push({
      id,
      name: exercise.name,
      missingGear,
      reason:
        missingGear.length > 0
          ? `Falta ${missingGear.join(", ")} y no hay un sustituto compatible para ${exercise.name}.`
          : `No hay un sustituto compatible para ${exercise.name}.`,
    });
  }

  return {
    day: day.day,
    title: day.title,
    profileId,
    status,
    preserved: finished,
    changed:
      profileId !== context.baseProfileId ||
      exercises.some(
        (entry) =>
          entry.status === "substitute" || entry.status === "needs-review",
      ),
    exercises,
    unavailable,
  };
}

/**
 * Project the whole week for the base profile and the equipment changes.
 * @param {{
 *   today: string,
 *   week: readonly WeekDay[],
 *   exercises: Record<string, Exercise>,
 *   profiles: Record<string, Profile>,
 *   baseProfileId: string,
 *   changes?: readonly EquipmentChange[],
 *   substitutes?: Record<string, readonly string[]>,
 * }} input
 * @returns {WeekProjection}
 */
export function planWeek({
  today,
  week,
  exercises,
  profiles,
  baseProfileId,
  changes = [],
  substitutes = {},
}) {
  const context = {
    today,
    baseProfileId,
    changes,
    exercises,
    profiles,
    substitutes,
  };
  return {
    today,
    baseProfileId,
    days: week.map((day) => projectDay(day, context)),
    temporary: temporaryStatus(changes, today),
    sustained: sustainedStatus(changes, today),
  };
}

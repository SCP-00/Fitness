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
 *     for the same item takes over.
 *   · A change may swap a whole profile (Casa / Fuera de casa) or a single
 *     gear item by ID (uncheck the pull-up bar, check the jump rope). Both
 *     scopes share the same civil-day rules and the same history.
 *   · A finished session is preserved exactly as it was logged.
 *   · An exercise with recorded sets keeps its identity even if the new
 *     equipment no longer covers it; only the pending remainder adapts.
 *   · An exercise with no compatible substitute stays in the projection,
 *     marked `needs-review` with the missing gear — never silently dropped.
 *   · Every day carries an `equipment.revision` derived from the profile and
 *     the effective gear IDs, so Entrenar can tell whether a session was
 *     completed with the configuration that is in force.
 *
 * Pure: dates are plain `YYYY-MM-DD` civil strings, no clock, no I/O.
 * Tested at `tests/plan-equipment.test.mjs`.
 *
 * @module domain/plan-equipment
 */

/**
 * @typedef {{ id: string, name: string, gear: readonly string[] }} Exercise
 * @typedef {{ id: string, name: string, gear: readonly string[] }} Profile
 * @typedef {{ id: string, name: string }} GearItem
 * @typedef {{ day: string, title: string, exerciseIds: readonly string[],
 *   status?: "planned" | "in-progress" | "finished",
 *   recordedSets?: Readonly<Record<string, number>> }} WeekDay
 * @typedef {{ id?: string, profileId?: string, gearId?: string,
 *   action?: "include" | "exclude", scope: "today" | "from-today",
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
 *   unavailable: UnavailableExercise[],
 *   equipment: { profileId: string, gear: string[], revision: string } }} ProjectedDay
 * @typedef {{ today: string, baseProfileId: string, days: ProjectedDay[],
 *   temporary: { profileId: string, appliedOn: string, active: boolean } | null,
 *   sustained: { profileId: string, appliedOn: string } | null,
 *   equipment: { day: string, profileId: string, gear: string[],
 *     baseGear: string[], excluded: string[], added: string[],
 *     revision: string, baseRevision: string,
 *     temporary: { gearId: string, action: "include" | "exclude",
 *       appliedOn: string, active: boolean }[],
 *     sustained: { gearId: string, action: "include" | "exclude",
 *       appliedOn: string }[] } }} WeekProjection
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

/**
 * The demo's gear IDs with their human names. Inventory is stored and read by
 * ID; the name is only a label.
 * @type {Readonly<Record<string, GearItem>>}
 */
export const DEMO_GEAR = Object.freeze({
  dumbbells: Object.freeze({ id: "dumbbells", name: "Mancuernas" }),
  "pull-up-bar": Object.freeze({
    id: "pull-up-bar",
    name: "Barra de dominadas",
  }),
  "dip-bars": Object.freeze({ id: "dip-bars", name: "Paralelas" }),
  "jump-rope": Object.freeze({ id: "jump-rope", name: "Cuerda" }),
});

const gearAvailable = (gear, available) =>
  gear.every((item) => available.includes(item));

const missingGearOf = (gear, available) =>
  gear.filter((item) => !available.includes(item));

/** @param {Partial<EquipmentChange>} change */
const isGearChange = (change) =>
  typeof change?.gearId === "string" &&
  change.gearId.length > 0 &&
  (change.action === "include" || change.action === "exclude");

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
 * The profile that rules a given civil day (profile swaps only).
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
    if (!change.profileId) continue;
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
 * The profile without any `solo-hoy` swap. Used to name an expired temporary
 * change without letting the calendar rewrite its stored profile.
 * @param {{ day: string, baseProfileId: string,
 *   changes: readonly EquipmentChange[] }} input
 */
function sustainedProfileId({ day, baseProfileId, changes }) {
  let profileId = baseProfileId;
  for (const change of orderedChanges(changes)) {
    if (!change.profileId || change.scope !== "from-today") continue;
    if (change.appliedOn <= day) profileId = change.profileId;
  }
  return profileId;
}

/**
 * The gear IDs available on a given day, after the profile and every gear
 * change that reaches it.
 * @param {{ day: string, today: string, baseProfileId: string,
 *   changes?: readonly EquipmentChange[], profiles: Record<string, Profile> }} input
 * @returns {{ profileId: string, gear: string[] }}
 */
export function gearForDay({
  day,
  today,
  baseProfileId,
  changes = [],
  profiles,
}) {
  const profileId = effectiveProfileId({ day, today, baseProfileId, changes });
  const gear = new Set(profiles[profileId]?.gear ?? []);
  /** @type {Map<string, "include" | "exclude">} */
  const temporary = new Map();

  for (const change of orderedChanges(changes)) {
    if (!isGearChange(change)) continue;
    if (change.appliedOn > day) continue;
    if (change.scope === "today") {
      if (change.appliedOn === day && change.appliedOn === today) {
        temporary.set(/** @type {string} */ (change.gearId), change.action);
      }
      continue;
    }
    if (change.action === "exclude")
      gear.delete(/** @type {string} */ (change.gearId));
    else gear.add(/** @type {string} */ (change.gearId));
  }

  for (const [gearId, action] of temporary) {
    if (action === "exclude") gear.delete(gearId);
    else gear.add(gearId);
  }

  return { profileId, gear: [...gear].sort() };
}

/**
 * A stable, human-readable revision of one equipment configuration. Derived
 * only from the profile and the sorted gear IDs, so two identical inventories
 * always produce the same value and any change produces another one.
 * @param {{ profileId: string, gear: readonly string[] }} input
 * @returns {string} `eq1-xxxxxxxx`
 */
export function equipmentRevision({ profileId, gear }) {
  const text = `${profileId}|${[...gear].sort().join(",")}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `eq1-${hash.toString(16).padStart(8, "0")}`;
}

/**
 * Everything Entrenar needs about one day's equipment.
 * @param {{ day: string, today: string, baseProfileId: string,
 *   changes?: readonly EquipmentChange[], profiles: Record<string, Profile> }} input
 */
export function equipmentForDay(input) {
  const { profileId, gear } = gearForDay(input);
  const baseGear = [...(input.profiles[profileId]?.gear ?? [])].sort();
  return {
    day: input.day,
    profileId,
    gear,
    baseGear,
    excluded: baseGear.filter((item) => !gear.includes(item)),
    added: gear.filter((item) => !baseGear.includes(item)),
    revision: equipmentRevision({ profileId, gear }),
  };
}

/**
 * The last profile swap with `solo-hoy` scope, kept even after it expires so
 * the UI can say what happened.
 * @param {readonly EquipmentChange[]} changes
 * @param {string} today
 * @param {string} baseProfileId
 */
function temporaryStatus(changes, today, baseProfileId) {
  const temporary = orderedChanges(changes).filter(
    (change) => change.scope === "today",
  );
  const last = temporary[temporary.length - 1];
  if (!last) return null;
  return {
    profileId:
      last.profileId ??
      sustainedProfileId({
        day: last.appliedOn,
        baseProfileId,
        changes,
      }),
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
    (change) =>
      change.profileId &&
      change.scope === "from-today" &&
      change.appliedOn <= today,
  );
  const last = sustained[sustained.length - 1];
  return last ? { profileId: last.profileId, appliedOn: last.appliedOn } : null;
}

/**
 * The gear changes declared for today, whether or not their day is still
 * today. Entrenar uses `active` to know if the notice is still current.
 * @param {readonly EquipmentChange[]} changes
 * @param {string} today
 */
function temporaryGearStatus(changes, today) {
  return orderedChanges(changes)
    .filter((change) => isGearChange(change) && change.scope === "today")
    .map((change) => ({
      gearId: /** @type {string} */ (change.gearId),
      action: /** @type {"include" | "exclude"} */ (change.action),
      appliedOn: change.appliedOn,
      active: change.appliedOn === today,
    }));
}

/**
 * The last sustained action per gear item, from today's point of view.
 * @param {readonly EquipmentChange[]} changes
 * @param {string} today
 */
function sustainedGearStatus(changes, today) {
  /** @type {Map<string, { gearId: string, action: "include" | "exclude", appliedOn: string }>} */
  const latest = new Map();
  for (const change of orderedChanges(changes)) {
    if (!isGearChange(change)) continue;
    if (change.scope !== "from-today" || change.appliedOn > today) continue;
    latest.set(/** @type {string} */ (change.gearId), {
      gearId: /** @type {string} */ (change.gearId),
      action: /** @type {"include" | "exclude"} */ (change.action),
      appliedOn: change.appliedOn,
    });
  }
  return [...latest.values()];
}

/**
 * @param {WeekDay} day
 * @param {{
 *   today: string,
 *   baseProfileId: string,
 *   changes: readonly EquipmentChange[],
 *   exercises: Record<string, Exercise>,
 *   profiles: Record<string, Profile>,
 *   substitutes: Record<string, readonly string[]>,
 *   baseRevision: string,
 * }} context
 * @returns {ProjectedDay}
 */
function projectDay(day, context) {
  const equipment = equipmentForDay({
    day: day.day,
    today: context.today,
    baseProfileId: context.baseProfileId,
    changes: context.changes,
    profiles: context.profiles,
  });
  const gear = equipment.gear;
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
    profileId: equipment.profileId,
    status,
    preserved: finished,
    changed:
      equipment.revision !== context.baseRevision ||
      exercises.some(
        (entry) =>
          entry.status === "substitute" || entry.status === "needs-review",
      ),
    exercises,
    unavailable,
    equipment: {
      profileId: equipment.profileId,
      gear: equipment.gear,
      revision: equipment.revision,
    },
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
  const baseGear = [...(profiles[baseProfileId]?.gear ?? [])].sort();
  const baseRevision = equipmentRevision({
    profileId: baseProfileId,
    gear: baseGear,
  });
  const context = {
    today,
    baseProfileId,
    changes,
    exercises,
    profiles,
    substitutes,
    baseRevision,
  };
  const todayEquipment = equipmentForDay({
    day: today,
    today,
    baseProfileId,
    changes,
    profiles,
  });
  return {
    today,
    baseProfileId,
    days: week.map((day) => projectDay(day, context)),
    temporary: temporaryStatus(changes, today, baseProfileId),
    sustained: sustainedStatus(changes, today),
    equipment: {
      ...todayEquipment,
      baseRevision,
      temporary: temporaryGearStatus(changes, today),
      sustained: sustainedGearStatus(changes, today),
    },
  };
}

// ── Writing the equipment history (pure helpers for the UI/store) ───────────

/**
 * Append a gear change. The last action for the same item and day wins during
 * projection, so unchecking and checking again works without rewriting the
 * log. Invalid input returns the untouched array.
 * @param {readonly EquipmentChange[]} changes
 * @param {EquipmentChange} change
 * @returns {EquipmentChange[]}
 */
export function applyGearChange(changes = [], change) {
  if (
    !isGearChange(change) ||
    (change.scope !== "today" && change.scope !== "from-today") ||
    !/^\d{4}-\d{2}-\d{2}$/.test(change.appliedOn ?? "")
  ) {
    return [...changes];
  }
  return [
    ...changes,
    {
      ...(change.id ? { id: change.id } : {}),
      gearId: change.gearId,
      action: change.action,
      scope: change.scope,
      appliedOn: change.appliedOn,
    },
  ];
}

/**
 * Cancel an equipment change: remove the matching gear entries instead of
 * appending an opposite one. With no filter it removes every gear change and
 * leaves profile swaps alone.
 * @param {readonly EquipmentChange[]} changes
 * @param {{ gearId?: string, appliedOn?: string, scope?: "today" | "from-today" }} [filter]
 * @returns {EquipmentChange[]}
 */
export function cancelGearChange(changes = [], filter = {}) {
  return changes.filter(
    (change) =>
      !(
        isGearChange(change) &&
        (!filter.gearId || change.gearId === filter.gearId) &&
        (!filter.appliedOn || change.appliedOn === filter.appliedOn) &&
        (!filter.scope || change.scope === filter.scope)
      ),
  );
}

/**
 * Whether the athlete already completed a session with the equipment that is
 * in force. While this is false, Entrenar keeps the substitution notice
 * visible: the session was logged under another inventory.
 * @param {{ equipment: { revision: string } | null | undefined,
 *   session: { status?: string, equipmentRevision?: string | null } | null | undefined }} input
 */
export function equipmentChangeResolved({ equipment, session }) {
  const revision = equipment?.revision ?? null;
  if (!revision) {
    return {
      resolved: false,
      revision,
      reason: "No hay una revisión de equipo que comparar.",
    };
  }
  if (!session) {
    return {
      resolved: false,
      revision,
      reason: "Todavía no hay una sesión con este equipo.",
    };
  }
  if (session.status === "finished" && session.equipmentRevision === revision) {
    return {
      resolved: true,
      revision,
      reason: "La sesión se completó con este equipo.",
    };
  }
  return {
    resolved: false,
    revision,
    reason:
      "La sesión no se completó con este equipo: las sustituciones siguen visibles.",
  };
}

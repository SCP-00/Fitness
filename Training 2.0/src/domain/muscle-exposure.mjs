/**
 * Training 2.0 — muscle exposure and declared effort, as recorded sets.
 *
 * The 2D map has to answer two different questions and keep them apart:
 * **where the work went** (participation the catalogue declares) and **how hard
 * it felt** (the effort the athlete marked on that set). This module counts
 * both over an explicit period and nothing else:
 *
 *   · it counts **registered sets** per exercise, per side and per muscle role;
 *   · it counts the **declared effort** of those sets (`easy · near · failure`)
 *     and keeps `unrecorded` visible instead of guessing;
 *   · it publishes its own **coverage**: how many sets lack an effort mark and
 *     how many exercises the catalogue has no role for;
 *   · an **omitted** side is outside every count, and a **per-side round keeps
 *     its own identity**: a 12×8 left plus a 10×8 right is two sets, not one;
 *   · a correction replaces the set with the same ID, so nothing is counted
 *     twice.
 *
 * It never returns relative strength, a fatigue score, an activation percentage
 * or a prescription — the numbers describe *logged exposure*, and the owner's
 * separate 2D model decides how a map is drawn. A muscle whose role the
 * catalogue does not declare stays without data; it is never inferred from the
 * exercise name.
 *
 * Pure: no DOM, no clock, no I/O. Tested at `tests/muscle-exposure.test.mjs`.
 *
 * @module domain/muscle-exposure
 */

import { roundRows } from "./unilateral.mjs";

/** How a muscle takes part in an exercise, as the catalogue declares it. */
export const EXPOSURE_ROLES = Object.freeze([
  "primary",
  "secondary",
  "stabilization",
]);

export const ROLE_LABELS = Object.freeze({
  primary: "principal",
  secondary: "secundaria",
  stabilization: "estabilización",
});

/** The effort marks the log stores. `null` is not a mark: it is missing data. */
export const DECLARED_EFFORTS = Object.freeze(["easy", "near", "failure"]);

export const EFFORT_LABELS = Object.freeze({
  easy: "fácil",
  near: "cerca del fallo",
  failure: "al fallo",
  unrecorded: "sin registrar",
});

/** A set is recorded, omitted, or still pending in the athlete's session. */
export const SET_STATUSES = Object.freeze(["recorded", "omitted", "pending"]);

/** @type {readonly string[]} */
export const SIDES = Object.freeze(["left", "right", "both"]);

const emptyEffort = () => ({
  easy: 0,
  near: 0,
  failure: 0,
  unrecorded: 0,
});

/** @param {ReturnType<typeof emptyEffort>} target @param {string | null} effort */
function addEffort(target, effort) {
  if (effort === "easy" || effort === "near" || effort === "failure") {
    target[effort] += 1;
    return;
  }
  target.unrecorded += 1;
}

/**
 * Translate the shared catalogue's per-muscle intensity into roles.
 *
 * `provenance`: `bodylab/core/exercises/src/catalog.ts` declares
 * `intensity: 3 | 2 | 1` as primary / secondary / synergist. The third bucket
 * here is `stabilization`, the role the owner's legend names; intensity 1 is the
 * weakest declared involvement, and nothing is added that the catalogue does not
 * already list.
 * @param {readonly { muscle: string, intensity: 1 | 2 | 3 }[]} involvement
 * @returns {{ primary: string[], secondary: string[], stabilization: string[] }}
 */
export function rolesFromInvolvement(involvement = []) {
  /** @type {{ primary: string[], secondary: string[], stabilization: string[] }} */
  const roles = { primary: [], secondary: [], stabilization: [] };
  for (const item of involvement) {
    const bucket =
      item.intensity === 3
        ? roles.primary
        : item.intensity === 2
          ? roles.secondary
          : roles.stabilization;
    if (!bucket.includes(item.muscle)) bucket.push(item.muscle);
  }
  return roles;
}

/** @param {unknown} period */
function assertPeriod(period) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (
    !period ||
    typeof period !== "object" ||
    !iso.test(String(/** @type {{ from?: string }} */ (period).from ?? "")) ||
    !iso.test(String(/** @type {{ to?: string }} */ (period).to ?? ""))
  ) {
    throw new TypeError(
      "La exposición necesita un periodo explícito: { from, to } en YYYY-MM-DD.",
    );
  }
  const { from, to } = /** @type {{ from: string, to: string }} */ (period);
  if (from > to) {
    throw new RangeError("El periodo termina antes de empezar.");
  }
}

/**
 * One recorded set. `id` is what makes a correction replace instead of add.
 * @typedef {{ id?: string, day: string, exerciseId: string,
 *   side?: "left" | "right" | "both", round?: number | null,
 *   effort?: "easy" | "near" | "failure" | null,
 *   status?: "recorded" | "omitted" | "pending" }} ExposureSet
 */

/**
 * Validate and de-duplicate the input. The last set with a given ID wins, so a
 * corrected set is counted once.
 * @param {readonly ExposureSet[]} sets
 */
function normalizeSets(sets) {
  /** @type {Map<string, Required<Omit<ExposureSet, "id">> & { id: string }>} */
  const byId = new Map();
  sets.forEach((set, index) => {
    const side = set.side ?? "both";
    const status = set.status ?? "recorded";
    const effort = set.effort ?? null;
    if (!SIDES.includes(side)) {
      throw new RangeError(`Lado desconocido en la serie: ${String(side)}.`);
    }
    if (!SET_STATUSES.includes(status)) {
      throw new RangeError(`Estado de serie desconocido: ${String(status)}.`);
    }
    if (effort !== null && !DECLARED_EFFORTS.includes(effort)) {
      throw new RangeError(
        `El esfuerzo debe ser "easy", "near", "failure" o null; recibido: ${String(effort)}.`,
      );
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(set.day))) {
      throw new TypeError("Cada serie necesita un día YYYY-MM-DD.");
    }
    if (!set.exerciseId) {
      throw new TypeError("Cada serie necesita un exerciseId.");
    }
    const id = set.id ?? `${set.exerciseId}|${set.day}|${side}|${index}`;
    byId.set(id, {
      id,
      day: set.day,
      exerciseId: set.exerciseId,
      side,
      round: set.round ?? null,
      effort,
      status,
    });
  });
  return [...byId.values()];
}

/**
 * A recorded unilateral session as sets: one per side and round, with the
 * round's own identity. Omitted sides come through as omitted, pending as
 * pending, and each side keeps the effort its own record declared.
 * @param {{ day: string, session: import("./unilateral.mjs").UnilateralSession }} input
 * @returns {ExposureSet[]}
 */
export function setsFromUnilateralSession({ day, session }) {
  return roundRows(session).map((record) => ({
    id: `${session.exerciseId}|${day}|r${record.round}|${record.side}`,
    day,
    exerciseId: session.exerciseId,
    side: /** @type {"left" | "right"} */ (record.side),
    round: record.round,
    effort: record.effort,
    status:
      record.status === "recorded"
        ? "recorded"
        : record.status === "omitted"
          ? "omitted"
          : "pending",
  }));
}

/**
 * @param {unknown} catalogEntry
 * @returns {{ primary: string[], secondary: string[], stabilization: string[] }}
 */
function rolesOf(catalogEntry) {
  if (!catalogEntry || typeof catalogEntry !== "object") {
    return { primary: [], secondary: [], stabilization: [] };
  }
  const entry = /** @type {{ roles?: Record<string, string[]>,
   *   muscles?: { muscle: string, intensity: 1 | 2 | 3 }[] }} */ (catalogEntry);
  if (entry.roles) {
    return {
      primary: [...(entry.roles.primary ?? [])],
      secondary: [...(entry.roles.secondary ?? [])],
      stabilization: [...(entry.roles.stabilization ?? [])],
    };
  }
  if (entry.muscles) return rolesFromInvolvement(entry.muscles);
  return { primary: [], secondary: [], stabilization: [] };
}

/**
 * Count registered sets, participation by role and declared effort over a
 * period.
 *
 * @param {{ sets?: readonly ExposureSet[],
 *   catalog?: Record<string, unknown>,
 *   period: { from: string, to: string } }} input
 * @returns {{
 *   period: { from: string, to: string },
 *   totals: { sets: number, recordedSets: number, omittedSets: number,
 *     pendingSets: number, outsidePeriodSets: number, setsWithEffort: number,
 *     setsWithoutEffort: number, setsWithMapping: number,
 *     setsWithoutMapping: number },
 *   coverage: { effort: { recorded: number, missing: number, ratio: number },
 *     mapping: { recorded: number, missing: number, ratio: number } },
 *   effort: { easy: number, near: number, failure: number, unrecorded: number },
 *   byExercise: { exerciseId: string, registeredSets: number,
 *     omittedSets: number, mapped: boolean, rounds: number[],
 *     effort: Record<string, number>,
 *     bySide: Record<string, { registeredSets: number,
 *       effort: Record<string, number> }>,
 *     muscles: { muscle: string, role: string, sets: number }[] }[],
 *   byMuscle: { muscle: string, role: string, sets: number }[],
 *   limitations: string[],
 *   note: string,
 *   prescribesChange: false,
 * }}
 */
export function muscleExposure({ sets = [], catalog = {}, period }) {
  assertPeriod(period);

  const normalized = normalizeSets(sets);
  const inside = normalized.filter(
    (set) => set.day >= period.from && set.day <= period.to,
  );
  const outsidePeriodSets = normalized.length - inside.length;

  const recorded = inside.filter((set) => set.status === "recorded");
  const omitted = inside.filter((set) => set.status === "omitted");
  const pending = inside.filter((set) => set.status === "pending");

  const effort = emptyEffort();
  for (const set of recorded) addEffort(effort, set.effort);

  const setsWithEffort = recorded.length - effort.unrecorded;

  /** @type {Map<string, { registeredSets: number, omittedSets: number,
   *   rounds: Set<number>, effort: ReturnType<typeof emptyEffort>,
   *   bySide: Record<string, { registeredSets: number,
   *     effort: ReturnType<typeof emptyEffort> }>,
   *   muscles: Map<string, number> }>} */
  const exercises = new Map();

  const bucketFor = (exerciseId) => {
    let bucket = exercises.get(exerciseId);
    if (!bucket) {
      bucket = {
        registeredSets: 0,
        omittedSets: 0,
        rounds: new Set(),
        effort: emptyEffort(),
        bySide: {
          left: { registeredSets: 0, effort: emptyEffort() },
          right: { registeredSets: 0, effort: emptyEffort() },
          both: { registeredSets: 0, effort: emptyEffort() },
        },
        muscles: new Map(),
      };
      exercises.set(exerciseId, bucket);
    }
    return bucket;
  };

  let setsWithMapping = 0;

  for (const set of inside) {
    const bucket = bucketFor(set.exerciseId);
    if (set.status === "omitted") {
      bucket.omittedSets += 1;
    }
    if (set.status !== "recorded") continue;

    bucket.registeredSets += 1;
    if (set.round !== null) bucket.rounds.add(set.round);

    addEffort(bucket.effort, set.effort);
    const side = bucket.bySide[set.side];
    side.registeredSets += 1;
    addEffort(side.effort, set.effort);

    const roles = rolesOf(catalog[set.exerciseId]);
    const declared = EXPOSURE_ROLES.some((role) => roles[role].length > 0);
    if (declared) setsWithMapping += 1;
    for (const role of EXPOSURE_ROLES) {
      for (const muscle of roles[role]) {
        const key = `${role}|${muscle}`;
        bucket.muscles.set(key, (bucket.muscles.get(key) ?? 0) + 1);
      }
    }
  }

  const roleOrder = (role) => EXPOSURE_ROLES.indexOf(role);

  const byExercise = [...exercises.entries()]
    .map(([exerciseId, bucket]) => ({
      exerciseId,
      registeredSets: bucket.registeredSets,
      omittedSets: bucket.omittedSets,
      mapped: bucket.muscles.size > 0,
      rounds: [...bucket.rounds].sort((a, b) => a - b),
      effort: bucket.effort,
      bySide: bucket.bySide,
      muscles: [...bucket.muscles.entries()]
        .map(([key, count]) => {
          const [role, muscle] = key.split("|");
          return { muscle, role, sets: count };
        })
        .sort(
          (a, b) => roleOrder(a.role) - roleOrder(b.role) || a.muscle.localeCompare(b.muscle),
        ),
    }))
    .sort((a, b) => a.exerciseId.localeCompare(b.exerciseId));

  /** @type {Map<string, number>} */
  const muscleTotals = new Map();
  for (const entry of byExercise) {
    for (const item of entry.muscles) {
      const key = `${item.role}|${item.muscle}`;
      muscleTotals.set(key, (muscleTotals.get(key) ?? 0) + item.sets);
    }
  }
  const byMuscle = [...muscleTotals.entries()]
    .map(([key, count]) => {
      const [role, muscle] = key.split("|");
      return { muscle, role, sets: count };
    })
    .sort(
      (a, b) => roleOrder(a.role) - roleOrder(b.role) || a.muscle.localeCompare(b.muscle),
    );

  const setsWithoutMapping = recorded.length - setsWithMapping;
  const unmappedExercises = byExercise
    .filter((entry) => !entry.mapped && entry.registeredSets > 0)
    .map((entry) => entry.exerciseId);

  /** @type {string[]} */
  const limitations = [
    "Cuenta series registradas: no mide fuerza relativa, fatiga ni porcentaje de activación.",
    "Un set cuenta en cada músculo que el catálogo declara, así que la suma por músculo no es un total de series.",
  ];
  if (effort.unrecorded > 0) {
    limitations.push(
      `${effort.unrecorded} de ${recorded.length} series no tienen esfuerzo declarado.`,
    );
  }
  if (setsWithoutMapping > 0) {
    limitations.push(
      `Sin rol en el catálogo: ${unmappedExercises.join(", ")} (${setsWithoutMapping} series sin dato muscular).`,
    );
  }
  if (omitted.length > 0) {
    limitations.push(
      `${omitted.length} lado(s) omitido(s) quedan fuera del cálculo.`,
    );
  }
  if (pending.length > 0) {
    limitations.push(
      `${pending.length} lado(s) pendiente(s) tampoco cuentan: solo lo registrado.`,
    );
  }
  if (outsidePeriodSets > 0) {
    limitations.push(
      `${outsidePeriodSets} serie(s) fuera del periodo no se contaron.`,
    );
  }

  return {
    period: { from: period.from, to: period.to },
    totals: {
      sets: inside.length,
      recordedSets: recorded.length,
      omittedSets: omitted.length,
      pendingSets: pending.length,
      outsidePeriodSets,
      setsWithEffort,
      setsWithoutEffort: effort.unrecorded,
      setsWithMapping,
      setsWithoutMapping,
    },
    coverage: {
      effort: {
        recorded: setsWithEffort,
        missing: effort.unrecorded,
        ratio: recorded.length === 0 ? 0 : setsWithEffort / recorded.length,
      },
      mapping: {
        recorded: setsWithMapping,
        missing: setsWithoutMapping,
        ratio: recorded.length === 0 ? 0 : setsWithMapping / recorded.length,
      },
    },
    effort,
    byExercise,
    byMuscle,
    limitations,
    note:
      recorded.length === 0
        ? "El periodo no tiene series registradas: no hay exposición que mostrar."
        : `${recorded.length} series registradas en ${byExercise.filter((entry) => entry.registeredSets > 0).length} ejercicio(s). Es exposición registrada, no una medida de intensidad.`,
    prescribesChange: false,
  };
}

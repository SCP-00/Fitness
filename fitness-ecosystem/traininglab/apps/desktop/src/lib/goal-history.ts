/**
 * Goal history — from which local day each weekly goal applies.
 *
 * `settings.daysPerWeek` is one number with no date: reading it against last
 * month's log rewrites the past with today's promise. This module is the pure
 * half of the fix agreed in `docs/T03_CONTRATO_INDICE_V1.md` §2:
 *
 *   * a version says its **local day**, inclusively, and is never edited;
 *   * a day before the first version has **no known goal** — the first version is
 *     not stretched backwards;
 *   * restoring a copy **unions** the history by id and never truncates the
 *     local one; a copy without history does not rewind the goal;
 *   * two contradictory versions are **reported**, never resolved by picking one
 *     in silence.
 *
 * Deliberately pure and storage-free: no clock (the caller passes the day), no
 * IndexedDB, no `settings` shape. The connection to `settings`, the backup and
 * the screens is a separate round; here the data is synthetic.
 *
 * @module lib/goal-history
 */

import { localDayStart } from "./day";

/** The days-per-week range the app accepts (contract §2.2, rule 5). */
export const GOAL_DAYS_MIN = 2;
export const GOAL_DAYS_MAX = 6;

/**
 * One version of the weekly goal.
 *
 * `from` is a local calendar day (`YYYY-MM-DD`), inclusive: a change made on
 * 11 November governs the block that starts on 11 November. It is a date, not an
 * instant, so no time zone has to be interpreted when reading it.
 *
 * `setsPerWeek` stays `null` while the product has no explicit weekly set goal:
 * the planner's prescription is not a promise, so it is not turned into one.
 */
export interface GoalVersion {
  /** Stable id, so copies can be unioned without duplicating a version. */
  id: string;
  /** First local day the version applies to, inclusive (`YYYY-MM-DD`). */
  from: string;
  /** Target training days per week, 2–6. */
  daysPerWeek: number;
  /** Weekly set target; `null` = unknown, never a derived estimate. */
  setsPerWeek: number | null;
  /** Optional audit only: when the change was saved, not when it applies. */
  recordedAt?: string;
}

/**
 * A contradiction the caller has to surface.
 *
 * `same-id` — one id claims two different versions: a copy cannot be trusted to
 * be the same version, so the local one is kept and the copy is reported.
 *
 * `same-day` — two different versions start on the same effective day. Neither
 * is later than the other, so no goal is resolved for that day.
 */
export type GoalConflict =
  | { kind: "same-id"; id: string; variants: GoalVersion[] }
  | { kind: "same-day"; from: string; variants: GoalVersion[] };

/** What a day resolves to. `conflict` and `unknown` carry no goal on purpose. */
export type GoalResolution =
  | { status: "known"; goal: GoalVersion }
  | { status: "unknown" }
  | { status: "conflict"; conflict: GoalConflict };

/** The union a restore should persist, plus what it could not reconcile. */
export interface GoalHistoryMerge {
  /** Every version, sorted by `from`; local versions are never dropped. */
  history: GoalVersion[];
  /** Non-empty = do not treat the newest version as the current goal silently. */
  conflicts: GoalConflict[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

/** A real `YYYY-MM-DD` day, not a string that merely looks like a date. */
const isDayKey = (value: unknown): value is string =>
  typeof value === "string" && localDayStart(value) !== null;

const isSetTarget = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1;

/**
 * One raw entry (a backup's `settings.goalHistory[i]`, or a typed version).
 * Invalid entries are rejected whole — a version with no usable start day has
 * no place in the timeline, and a `99` cannot be allowed into C.
 *
 * An unusable `setsPerWeek` becomes `null` instead of dropping the version:
 * the days target is still meaningful, and "unknown" is the honest set goal.
 */
export function parseGoalVersion(value: unknown): GoalVersion | null {
  if (!isRecord(value)) return null;
  const id = text(value.id);
  const from = isDayKey(value.from) ? value.from : null;
  const days = value.daysPerWeek;
  if (!id || !from) return null;
  if (
    typeof days !== "number" ||
    !Number.isInteger(days) ||
    days < GOAL_DAYS_MIN ||
    days > GOAL_DAYS_MAX
  ) {
    return null;
  }
  const setsPerWeek = isSetTarget(value.setsPerWeek) ? value.setsPerWeek : null;
  const recordedAt = text(value.recordedAt);
  return {
    id,
    from,
    daysPerWeek: days,
    setsPerWeek,
    ...(recordedAt ? { recordedAt } : {}),
  };
}

const sameGoal = (a: GoalVersion, b: GoalVersion): boolean =>
  a.daysPerWeek === b.daysPerWeek && a.setsPerWeek === b.setsPerWeek;

/** Same id, same start day, same targets — `recordedAt` is audit, not content. */
const sameVersion = (a: GoalVersion, b: GoalVersion): boolean =>
  a.id === b.id && a.from === b.from && sameGoal(a, b);

const signature = (v: GoalVersion): string =>
  `${v.id}@${v.from}#${v.daysPerWeek}/${v.setsPerWeek ?? "null"}`;

const byTime = (a: GoalVersion, b: GoalVersion): number =>
  a.from.localeCompare(b.from) ||
  a.id.localeCompare(b.id) ||
  a.daysPerWeek - b.daysPerWeek ||
  (a.setsPerWeek ?? -1) - (b.setsPerWeek ?? -1);

/** Sorted copy; never mutates the input. */
export function sortGoalHistory(
  history: readonly GoalVersion[],
): GoalVersion[] {
  return [...history].sort(byTime);
}

/** The first version of each distinct content, in the given order. */
function distinctContents(versions: readonly GoalVersion[]): GoalVersion[] {
  const out: GoalVersion[] = [];
  for (const version of versions) {
    if (out.some((seen) => sameGoal(seen, version))) continue;
    out.push(version);
  }
  return out;
}

/**
 * Valid versions from anywhere (a typed array, a parsed backup, a hand-edited
 * file), sorted by start day. Not an array — including the settings object of a
 * copy that predates the field — is read as "no history", never as one version.
 *
 * Exact duplicates (a hand-edited file repeating an entry) collapse; the same id
 * with different content is **kept** so `findGoalConflicts` can report it.
 */
export function normalizeGoalHistory(value: unknown): GoalVersion[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: GoalVersion[] = [];
  for (const raw of value) {
    const version = parseGoalVersion(raw);
    if (!version) continue;
    const key = signature(version);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(version);
  }
  return sortGoalHistory(out);
}

/**
 * Every contradiction in a history, without choosing a side.
 *
 * Identical duplicates on the same day are not a conflict: whichever is kept,
 * the goal is the same. Two different contents are — whether they share an id
 * or only the start day.
 */
export function findGoalConflicts(
  history: readonly GoalVersion[],
): GoalConflict[] {
  const sorted = sortGoalHistory(history);
  const conflicts: GoalConflict[] = [];

  const byId = new Map<string, GoalVersion[]>();
  for (const version of sorted) {
    const rows = byId.get(version.id) ?? [];
    rows.push(version);
    byId.set(version.id, rows);
  }
  for (const [id, versions] of byId) {
    if (distinctContents(versions).length > 1) {
      conflicts.push({ kind: "same-id", id, variants: versions });
    }
  }

  const byDay = new Map<string, GoalVersion[]>();
  for (const version of sorted) {
    const rows = byDay.get(version.from) ?? [];
    rows.push(version);
    byDay.set(version.from, rows);
  }
  for (const [from, versions] of byDay) {
    if (new Set(versions.map((v) => v.id)).size < 2) continue;
    if (distinctContents(versions).length > 1) {
      conflicts.push({ kind: "same-day", from, variants: versions });
    }
  }

  return conflicts.sort((a, b) => conflictKey(a).localeCompare(conflictKey(b)));
}

const conflictKey = (conflict: GoalConflict): string =>
  conflict.kind === "same-id"
    ? `id:${conflict.id}:${conflict.variants.map(signature).join("|")}`
    : `day:${conflict.from}:${conflict.variants.map(signature).join("|")}`;

/**
 * The goal that governs `day` — the newest version whose `from` is on or before
 * it, and only that one.
 *
 *   * no version yet → `unknown`: the first version is not applied backwards;
 *   * two contents on that day → `conflict` and no goal;
 *   * an id that claims a different version elsewhere → `conflict` as well: a
 *     rewritten identity cannot be trusted for the day it is asked about;
 *   * an unusable day (not `YYYY-MM-DD`) → `unknown`, so the caller fails closed.
 */
export function effectiveGoal(raw: unknown, day: string): GoalResolution {
  if (!isDayKey(day)) return { status: "unknown" };
  const history = normalizeGoalHistory(raw);
  const eligible = history.filter((version) => version.from <= day);
  if (eligible.length === 0) return { status: "unknown" };

  const latest = eligible[eligible.length - 1]!.from;
  const candidates = eligible.filter((version) => version.from === latest);
  if (distinctContents(candidates).length > 1) {
    const onlyId = new Set(candidates.map((v) => v.id)).size === 1;
    return {
      status: "conflict",
      conflict: onlyId
        ? { kind: "same-id", id: candidates[0]!.id, variants: candidates }
        : { kind: "same-day", from: latest, variants: candidates },
    };
  }

  const winner = candidates[0]!;
  const contested = history.filter(
    (version) => version.id === winner.id && !sameVersion(version, winner),
  );
  if (contested.length > 0) {
    return {
      status: "conflict",
      conflict: {
        kind: "same-id",
        id: winner.id,
        variants: [winner, ...contested],
      },
    };
  }

  return { status: "known", goal: winner };
}

/**
 * Restore: union the copy's history into the local one.
 *
 * The local array is the base and is never truncated. A copy version with an id
 * the device already has is either the same version (nothing to do) or a
 * contradiction: the local one is kept and the copy is reported, so a restore
 * cannot change the effective goal in silence. A copy version with a new id is
 * added even when it starts on a day the device already uses — dropping it would
 * be the silent choice — and `effectiveGoal` then reports that day as a
 * conflict instead of picking one.
 *
 * Restoring is not changing the goal: no version is stamped with the restore
 * date, and the copy's `daysPerWeek` mirror is never promoted to a version.
 */
export function mergeGoalHistory(
  local: unknown,
  incoming: unknown,
): GoalHistoryMerge {
  const history = normalizeGoalHistory(local);
  const copy = normalizeGoalHistory(incoming);
  const reported: GoalConflict[] = [];

  for (const version of copy) {
    const existing = history.find((row) => row.id === version.id);
    if (!existing) {
      history.push(version);
      continue;
    }
    if (sameVersion(existing, version)) continue;
    reported.push({
      kind: "same-id",
      id: version.id,
      variants: [existing, version],
    });
  }

  const merged = sortGoalHistory(history);
  for (const conflict of findGoalConflicts(merged)) {
    // A same-id collision already reported above is the same fact; do not list
    // it twice. Same-day collisions are found only after the union.
    if (conflict.kind === "same-id") continue;
    reported.push(conflict);
  }

  const seen = new Set<string>();
  const conflicts = reported
    .filter((conflict) => {
      const key = conflictKey(conflict);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => conflictKey(a).localeCompare(conflictKey(b)));

  return { history: merged, conflicts };
}

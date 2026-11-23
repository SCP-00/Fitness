/**
 * The goal-history contract, proven before it touches storage.
 *
 * The prototype asked for by Sol (2026-11-22) has to answer three questions with
 * synthetic data only:
 *
 *   1. which goal governs a local day, with the 11 November change entering on
 *      that same day and a day before the first version left unknown;
 *   2. whether restoring unions the histories — an old copy without history
 *      keeps the local versions, restoring twice changes nothing, and an unknown
 *      set target stays `null`;
 *   3. whether the two collisions are reported apart instead of one goal being
 *      picked in silence: one id with two contents, and two versions starting on
 *      the same day.
 *
 * @module tests/training/goal_history
 */

import { describe, expect, it } from "vitest";
import {
  effectiveGoal,
  findGoalConflicts,
  mergeGoalHistory,
  normalizeGoalHistory,
  parseGoalVersion,
  sortGoalHistory,
  type GoalVersion,
} from "../../traininglab/apps/desktop/src/lib/goal-history";

/** A version with the fields the case does not care about filled in. */
const goal = (
  over: Pick<GoalVersion, "id" | "from"> & Partial<GoalVersion>,
): GoalVersion => ({ daysPerWeek: 4, setsPerWeek: 16, ...over });

/** The goal a day resolves to, or `null` when it has none to show. */
const goalOf = (history: readonly GoalVersion[], day: string) => {
  const result = effectiveGoal(history, day);
  return result.status === "known" ? result.goal : null;
};

const STATUS = {
  old: goal({
    id: "g-4d",
    from: "2026-11-01",
    daysPerWeek: 4,
    setsPerWeek: 16,
  }),
  change: goal({
    id: "g-3d",
    from: "2026-11-11",
    daysPerWeek: 3,
    setsPerWeek: 9,
  }),
};

describe("effectiveGoal · a version governs from its own local day", () => {
  it("has no known goal the day before the first version", () => {
    expect(effectiveGoal([STATUS.change], "2026-11-10")).toEqual({
      status: "unknown",
    });
    expect(goalOf([STATUS.change], "2026-11-10")).toBeNull();
  });

  it("enters on 11 November itself, not the day after", () => {
    expect(goalOf([STATUS.old, STATUS.change], "2026-11-11")).toEqual(
      STATUS.change,
    );
    expect(goalOf([STATUS.old, STATUS.change], "2026-11-11")!.daysPerWeek).toBe(
      3,
    );
    expect(goalOf([STATUS.old, STATUS.change], "2026-11-11")!.setsPerWeek).toBe(
      9,
    );
  });

  it("keeps the previous version through 10 November", () => {
    expect(goalOf([STATUS.old, STATUS.change], "2026-11-10")).toEqual(
      STATUS.old,
    );
    // Before the first version there is no goal to stretch backwards.
    expect(effectiveGoal([STATUS.old, STATUS.change], "2026-10-31")).toEqual({
      status: "unknown",
    });
  });

  it("leaves a day with no prior version unknown, not filled backwards", () => {
    // With no earlier version, 2026-11-05 has no goal at all.
    expect(effectiveGoal([STATUS.change], "2026-11-05")).toEqual({
      status: "unknown",
    });
    // Between two versions the earlier one is still in force.
    expect(goalOf([STATUS.old, STATUS.change], "2026-11-05")).toEqual(
      STATUS.old,
    );
  });

  it("reads a date-only day, with no clock or time zone involved", () => {
    // The same day at any hour is the same day: `from` is a date, not an instant.
    expect(goalOf([STATUS.change], "2026-11-11")).toEqual(STATUS.change);
    expect(goalOf([STATUS.change], "2026-11-11 23:59")).toBeNull();
  });

  it("keeps an unknown weekly set target as null", () => {
    const version = goal({
      id: "g-4d-unknown-sets",
      from: "2026-11-01",
      setsPerWeek: null,
    });
    const resolved = goalOf([version], "2026-11-02");
    expect(resolved).not.toBeNull();
    expect(resolved!.setsPerWeek).toBeNull();
  });

  it("fails closed on a day that is not a real date", () => {
    expect(effectiveGoal([STATUS.old], "2026-13-40")).toEqual({
      status: "unknown",
    });
    expect(effectiveGoal([STATUS.old], "not-a-day")).toEqual({
      status: "unknown",
    });
    expect(effectiveGoal([STATUS.old], "")).toEqual({ status: "unknown" });
  });

  it("ignores an unusable version without losing the usable ones", () => {
    const corrupt = [
      { ...STATUS.old, daysPerWeek: 99 },
      { ...STATUS.old, id: "bad-day", from: "2026-02-30" },
      STATUS.change,
    ];
    expect(effectiveGoal(corrupt, "2026-11-10")).toEqual({
      status: "unknown",
    });
    expect(goalOf(corrupt, "2026-11-11")).toEqual(STATUS.change);
  });
});

describe("mergeGoalHistory · a restore unions, it never rewinds", () => {
  const local = [STATUS.old, STATUS.change];

  it("keeps the local versions when the copy has no history", () => {
    // An old backup's settings object — not an array — is "no history", never a
    // version dated at the restore.
    const merged = mergeGoalHistory(local, {
      daysPerWeek: 4,
      goal: "hypertrophy",
    });
    expect(merged.history).toEqual(sortGoalHistory(local));
    expect(merged.conflicts).toEqual([]);
    expect(goalOf(merged.history, "2026-11-10")).toEqual(STATUS.old);
    expect(goalOf(merged.history, "2026-11-11")).toEqual(STATUS.change);
  });

  it("adds the versions the device does not have", () => {
    const merged = mergeGoalHistory([STATUS.old], [STATUS.change]);
    expect(merged.history).toEqual([STATUS.old, STATUS.change]);
    expect(merged.conflicts).toEqual([]);
    expect(goalOf(merged.history, "2026-11-11")).toEqual(STATUS.change);
  });

  it("does not stamp a version with the restore date", () => {
    const copy = { settings: { daysPerWeek: 3 }, goalHistory: undefined };
    const merged = mergeGoalHistory(local, copy);
    expect(merged.history.map((v) => v.from)).toEqual([
      "2026-11-01",
      "2026-11-11",
    ]);
    // Nothing new governs 2026-11-20 just because a copy arrived that day.
    expect(goalOf(merged.history, "2026-11-20")).toEqual(STATUS.change);
  });

  it("gives the same result when restored twice", () => {
    const once = mergeGoalHistory([STATUS.old], [STATUS.change]);
    const twice = mergeGoalHistory(once.history, [STATUS.change]);
    expect(twice.history).toEqual(once.history);
    expect(twice.conflicts).toEqual(once.conflicts);
  });

  it("keeps an unknown set target as null instead of inventing one", () => {
    const copy = goal({
      id: "g-unknown-sets",
      from: "2026-11-11",
      daysPerWeek: 3,
      setsPerWeek: null,
    });
    const merged = mergeGoalHistory([STATUS.old], [copy]);
    expect(merged.conflicts).toEqual([]);
    const resolved = goalOf(merged.history, "2026-11-12");
    expect(resolved).not.toBeNull();
    expect(resolved!.setsPerWeek).toBeNull();
  });

  it("reads a missing set target as unknown, not as the planner's prescription", () => {
    const copy = {
      id: "g-no-sets-field",
      from: "2026-11-11",
      daysPerWeek: 3,
    };
    const merged = mergeGoalHistory([], [copy]);
    expect(merged.history).toHaveLength(1);
    expect(merged.history[0]!.setsPerWeek).toBeNull();
  });
});

describe("collision · the same id with different content", () => {
  it("is reported and keeps the local version as the effective goal", () => {
    const copy = goal({
      id: STATUS.old.id,
      from: STATUS.old.from,
      daysPerWeek: 3,
      setsPerWeek: 9,
    });
    const merged = mergeGoalHistory([STATUS.old], [copy]);

    expect(merged.conflicts).toHaveLength(1);
    expect(merged.conflicts[0]).toMatchObject({
      kind: "same-id",
      id: "g-4d",
    });
    expect(merged.conflicts[0]!.variants.map((v) => v.daysPerWeek)).toEqual([
      4, 3,
    ]);

    // The restore did not change what the app would read: local wins, reported.
    expect(merged.history).toEqual([STATUS.old]);
    expect(goalOf(merged.history, "2026-11-02")).toEqual(STATUS.old);
  });

  it("is still one conflict after restoring the same copy twice", () => {
    const copy = goal({
      id: STATUS.old.id,
      from: STATUS.old.from,
      daysPerWeek: 3,
      setsPerWeek: 9,
    });
    const once = mergeGoalHistory([STATUS.old], [copy]);
    const twice = mergeGoalHistory(once.history, [copy]);
    expect(twice.history).toEqual(once.history);
    expect(twice.conflicts).toEqual(once.conflicts);
    expect(twice.conflicts).toHaveLength(1);
  });

  it("is not resolved silently when the raw history already holds both", () => {
    const rewritten = goal({
      id: STATUS.old.id,
      from: STATUS.old.from,
      daysPerWeek: 3,
      setsPerWeek: 9,
    });
    const raw = [STATUS.old, rewritten];

    expect(findGoalConflicts(raw)).toEqual([
      { kind: "same-id", id: "g-4d", variants: [rewritten, STATUS.old] },
    ]);
    expect(effectiveGoal(raw, "2026-11-02")).toMatchObject({
      status: "conflict",
      conflict: { kind: "same-id", id: "g-4d" },
    });
    expect(goalOf(raw, "2026-11-02")).toBeNull();
  });

  it("refuses to trust an id that claims two versions on different days", () => {
    const moved = goal({
      id: STATUS.old.id,
      from: "2026-11-11",
      daysPerWeek: 3,
      setsPerWeek: 9,
    });
    const history = [STATUS.old, moved];
    expect(effectiveGoal(history, "2026-11-20")).toMatchObject({
      status: "conflict",
      conflict: { kind: "same-id", id: "g-4d" },
    });
  });
  it("detects a moved start day even when both targets match", () => {
    const moved = { ...STATUS.old, from: "2026-11-11" };
    const raw = [STATUS.old, moved];
    expect(findGoalConflicts(raw)).toMatchObject([{ kind: "same-id" }]);
    expect(effectiveGoal(raw, "2026-11-02")).toMatchObject({
      status: "conflict",
    });
    expect(effectiveGoal(raw, "2026-11-12")).toMatchObject({
      status: "conflict",
    });
    expect(mergeGoalHistory(raw, undefined).conflicts).toMatchObject([
      { kind: "same-id" },
    ]);
  });

  it("reports a contested new id without selecting either incoming version", () => {
    const moved = { ...STATUS.old, from: "2026-11-11" };
    const copy = [STATUS.old, moved, STATUS.change];
    const merged = mergeGoalHistory([], copy);
    expect(merged.history).toEqual([STATUS.change]);
    expect(merged.conflicts).toMatchObject([
      { kind: "same-id", id: STATUS.old.id, variants: [STATUS.old, moved] },
    ]);
    expect(mergeGoalHistory(merged.history, copy)).toEqual(merged);
  });

  it("does not hide a contested identity behind an equivalent same-day goal", () => {
    const sameDay = { ...STATUS.old, id: "a-clean" };
    const moved = { ...STATUS.old, from: "2026-11-11" };
    expect(
      effectiveGoal([sameDay, STATUS.old, moved], "2026-11-02"),
    ).toMatchObject({
      status: "conflict",
      conflict: { kind: "same-id", id: STATUS.old.id },
    });
  });
});

/** A second claim on 11 November: same day, different id and content. */
const RIVAL = goal({
  id: "g-3d-copy",
  from: "2026-11-11",
  daysPerWeek: 3,
  setsPerWeek: 12,
});

describe("collision · two versions with the same effective day", () => {
  it("is reported and leaves that day without a goal", () => {
    const merged = mergeGoalHistory([STATUS.change], [RIVAL]);

    expect(merged.conflicts).toHaveLength(1);
    expect(merged.conflicts[0]).toMatchObject({
      kind: "same-day",
      from: "2026-11-11",
    });
    // Neither claim is dropped: both are kept for the user to resolve.
    expect(merged.history).toHaveLength(2);

    const resolved = effectiveGoal(merged.history, "2026-11-11");
    expect(resolved).toEqual({
      status: "conflict",
      conflict: merged.conflicts[0],
    });
    expect(goalOf(merged.history, "2026-11-11")).toBeNull();
    // The day before still has whatever it had; the conflict is not spread.
    expect(goalOf(merged.history, "2026-11-10")).toBeNull();
  });

  it("keeps both claims without overwriting the day's earlier version", () => {
    const merged = mergeGoalHistory([STATUS.old, STATUS.change], [RIVAL]);
    expect(merged.conflicts).toHaveLength(1);
    expect(merged.conflicts[0]!.kind).toBe("same-day");
    // 10 November is unaffected: only the effective day is ambiguous.
    expect(goalOf(merged.history, "2026-11-10")).toEqual(STATUS.old);
    expect(effectiveGoal(merged.history, "2026-11-11").status).toBe("conflict");
  });

  it("does not duplicate the versions when the same copy is restored twice", () => {
    const once = mergeGoalHistory([STATUS.old, STATUS.change], [RIVAL]);
    const twice = mergeGoalHistory(once.history, [RIVAL]);
    expect(twice.history).toEqual(once.history);
    expect(twice.history).toHaveLength(3);
    expect(twice.conflicts).toEqual(once.conflicts);
    expect(twice.conflicts).toHaveLength(1);
  });

  it("treats identical copies on the same day as one goal, not a conflict", () => {
    const sameContent = goal({
      id: "g-3d-other-id",
      from: "2026-11-11",
      daysPerWeek: 3,
      setsPerWeek: 9,
    });
    const merged = mergeGoalHistory([STATUS.change], [sameContent]);
    expect(merged.conflicts).toEqual([]);
    expect(goalOf(merged.history, "2026-11-11")!.daysPerWeek).toBe(3);
  });
});

describe("parse and normalise · what a hand-edited copy may say", () => {
  it("accepts a complete version and drops a bad start day or day count", () => {
    expect(parseGoalVersion(STATUS.old)).toEqual(STATUS.old);
    expect(parseGoalVersion({ ...STATUS.old, from: "11/11/2026" })).toBeNull();
    expect(parseGoalVersion({ ...STATUS.old, daysPerWeek: 7 })).toBeNull();
    expect(parseGoalVersion({ ...STATUS.old, daysPerWeek: 1 })).toBeNull();
    expect(parseGoalVersion({ ...STATUS.old, daysPerWeek: 3.5 })).toBeNull();
    expect(parseGoalVersion(null)).toBeNull();
  });

  it("turns an unusable set target into null, keeping the days target", () => {
    expect(
      parseGoalVersion({ ...STATUS.old, setsPerWeek: 0 })!.setsPerWeek,
    ).toBeNull();
    expect(
      parseGoalVersion({ ...STATUS.old, setsPerWeek: "16" })!.setsPerWeek,
    ).toBeNull();
    expect(
      parseGoalVersion({ ...STATUS.old, setsPerWeek: undefined })!.setsPerWeek,
    ).toBeNull();
  });

  it("reads anything that is not an array as no history at all", () => {
    expect(normalizeGoalHistory(undefined)).toEqual([]);
    expect(normalizeGoalHistory(null)).toEqual([]);
    expect(normalizeGoalHistory({ daysPerWeek: 3 })).toEqual([]);
  });

  it("sorts by start day and collapses exact duplicates only", () => {
    const history = [STATUS.change, STATUS.old, STATUS.old];
    expect(normalizeGoalHistory(history)).toEqual([STATUS.old, STATUS.change]);
    expect(findGoalConflicts(normalizeGoalHistory(history))).toEqual([]);
  });
});

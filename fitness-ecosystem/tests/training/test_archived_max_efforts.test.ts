import { describe, expect, it } from "vitest";
import {
  readArchivedMaxEfforts,
  type ArchivedMaxEffort,
} from "../../traininglab/apps/desktop/src/lib/archived-max-efforts";

/**
 * Fixtures shaped like the rows BodyLab writes under `maxEfforts` (see
 * `ADD_EXERCISE_SET` in `bodylab/apps/web/src/lib/store.tsx`): one row per
 * exercise id, optional bests and a timestamp plus the set count.
 */
const BENCH: Record<string, unknown> = {
  exerciseId: "barbell-bench-press",
  bestWeight: 80,
  bestReps: 8,
  bestEst1RM: 101.3,
  achievedAt: "2026-11-14T18:20:00.000Z",
  setCount: 9,
};

const PULL_UP: Record<string, unknown> = {
  exerciseId: "pull-up",
  achievedAt: "2026-11-02T09:15:00.000Z",
  setCount: 3,
};

describe("readArchivedMaxEfforts", () => {
  it("recovers a complete row and a mandatory-only row around an invalid row", () => {
    const invalid = {
      ...BENCH,
      exerciseId: "broken-row",
      achievedAt: "not-a-timestamp",
    };

    const rows = readArchivedMaxEfforts([BENCH, invalid, PULL_UP]);

    expect(rows).toStrictEqual([BENCH, PULL_UP]);
    expect("bestWeight" in rows[1]).toBe(false);
    expect("bestReps" in rows[1]).toBe(false);
    expect("bestEst1RM" in rows[1]).toBe(false);
  });

  it("copies ids and numbers verbatim and ignores derived link fields", () => {
    const rawId = "  Barbell-Bench Press  ";
    const raw = {
      exerciseId: rawId,
      bestWeight: 100.123456789,
      bestReps: 5,
      // Deliberately not Epley(100.123456789, 5): the archive value is kept.
      bestEst1RM: 7.5,
      achievedAt: "2026-11-15T10:00:00+02:00",
      setCount: 2.5,
      personalRecords: [{ exerciseId: rawId, bestWeight: 1 }],
    };

    expect(readArchivedMaxEfforts([raw])).toStrictEqual([
      {
        exerciseId: rawId,
        bestWeight: 100.123456789,
        bestReps: 5,
        bestEst1RM: 7.5,
        achievedAt: "2026-11-15T10:00:00+02:00",
        setCount: 2.5,
      },
    ]);
  });

  it("keeps a zero that was actually stored without filling absent fields", () => {
    const withZero: Record<string, unknown> = { ...PULL_UP, bestWeight: 0 };

    expect(readArchivedMaxEfforts([withZero])).toStrictEqual([withZero]);
    expect(readArchivedMaxEfforts([PULL_UP])[0]).toStrictEqual(PULL_UP);
  });

  it("drops each invalid row independently without losing the valid one", () => {
    const valid: Record<string, unknown> = {
      exerciseId: "keep-me",
      achievedAt: "2026-11-01T00:00:00.000Z",
      setCount: 1,
    };
    const cases: Array<[string, Record<string, unknown>]> = [
      ["empty exerciseId", { ...valid, exerciseId: "" }],
      ["blank exerciseId", { ...valid, exerciseId: "   " }],
      ["non-string exerciseId", { ...valid, exerciseId: 42 }],
      ["invalid achievedAt", { ...valid, achievedAt: "yesterday" }],
      ["missing achievedAt", { ...valid, achievedAt: undefined }],
      ["non-finite setCount", { ...valid, setCount: Number.POSITIVE_INFINITY }],
      ["NaN setCount", { ...valid, setCount: Number.NaN }],
      ["non-numeric setCount", { ...valid, setCount: "3" }],
      ["NaN optional", { ...valid, bestWeight: Number.NaN }],
      ["infinite optional", { ...valid, bestReps: Number.POSITIVE_INFINITY }],
      ["string optional", { ...valid, bestEst1RM: "100" }],
      ["null optional", { ...valid, bestWeight: null }],
    ];

    for (const [label, invalid] of cases) {
      expect(readArchivedMaxEfforts([invalid, valid]), label).toStrictEqual([
        valid,
      ]);
    }
  });

  it("keeps the first valid row for a duplicate exerciseId", () => {
    const first = { ...BENCH, bestWeight: 70 };
    const later = {
      ...BENCH,
      bestWeight: 999,
      achievedAt: "2026-11-20T08:00:00.000Z",
    };

    expect(readArchivedMaxEfforts([first, later])).toStrictEqual([first]);
  });

  it("lets a later valid row reuse an id from a discarded row", () => {
    const invalid = { ...BENCH, achievedAt: "bad-date" };
    const valid = { ...BENCH, bestWeight: 88 };

    expect(readArchivedMaxEfforts([invalid, valid])).toStrictEqual([valid]);
  });

  it("is idempotent and does not mutate the input rows", () => {
    const records: readonly Record<string, unknown>[] = Object.freeze([
      Object.freeze({ ...BENCH }),
      Object.freeze({ ...PULL_UP }),
    ]);
    const before = JSON.stringify(records);

    const first: ArchivedMaxEffort[] = readArchivedMaxEfforts(records);
    const second: ArchivedMaxEffort[] = readArchivedMaxEfforts(records);

    expect(second).toStrictEqual(first);
    expect(JSON.stringify(records)).toBe(before);
  });
});

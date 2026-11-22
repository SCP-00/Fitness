import { describe, expect, it } from "vitest";
import {
  archivedWeightCandidates,
  importWeightMeasurements,
  isWeightMeasurement,
  upsertWeightMeasurement,
  type WeightMeasurement,
} from "../../traininglab/apps/desktop/src/lib/weight";
import { parseNumberInput } from "../../traininglab/apps/desktop/src/lib/parse-num";
import {
  formatWeight,
  LB_PER_KG,
  toKg,
} from "../../traininglab/apps/desktop/src/lib/units";

const fixedNow = new Date(2026, 10, 21, 12, 0, 0);

describe("isWeightMeasurement", () => {
  it("accepts the published 30-250 kg range at both ends", () => {
    const row = { id: "w1", day: "2026-11-20", kg: 78.4 };
    expect(isWeightMeasurement({ ...row, kg: 30 })).toBe(true);
    expect(isWeightMeasurement({ ...row, kg: 250 })).toBe(true);
    expect(isWeightMeasurement(row)).toBe(true);
    expect(isWeightMeasurement({ ...row, sourceId: "a1" })).toBe(true);
  });

  it("rejects out-of-range, non-numeric, impossible and untraceable rows", () => {
    const row = { id: "w1", day: "2026-11-20", kg: 78.4 };
    for (const kg of [
      29.9,
      250.1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      "78,4",
    ])
      expect(isWeightMeasurement({ ...row, kg })).toBe(false);
    expect(isWeightMeasurement({ ...row, id: "" })).toBe(false);
    expect(isWeightMeasurement({ ...row, day: "2026-02-30" })).toBe(false);
    expect(isWeightMeasurement({ ...row, day: "2026-13-40" })).toBe(false);
    expect(isWeightMeasurement({ ...row, day: "2026-11-2" })).toBe(false);
    expect(isWeightMeasurement({ ...row, sourceId: "" })).toBe(false);
    expect(isWeightMeasurement(null)).toBe(false);
  });

  it("leaves the decimal comma to the input boundary", () => {
    // The model takes canonical numbers; the UI/import edge parses "78,4".
    expect(parseNumberInput("78,4")).toBe(78.4);
    expect(
      isWeightMeasurement({ id: "w1", day: "2026-11-20", kg: "78,4" }),
    ).toBe(false);
  });
});

describe("archivedWeightCandidates", () => {
  it("recovers every valid row even when an invalid one is interleaved", () => {
    const candidates = archivedWeightCandidates(
      [
        {
          id: "kg-1",
          type: "weight",
          unit: "kg",
          value: 80,
          timestamp: "2026-11-18T12:00:00.000Z",
          method: "manual",
        },
        {
          id: "bad-value",
          type: "weight",
          unit: "kg",
          value: 0.5,
          timestamp: "2026-11-19T12:00:00.000Z",
          method: "manual",
        },
        {
          id: "lb-1",
          type: "weight",
          unit: "lb",
          value: 176.4,
          timestamp: "2026-11-20T12:00:00.000Z",
          method: "scale",
        },
        {
          id: "lbs-1",
          type: "weight",
          unit: "lbs",
          value: 176.4,
          timestamp: "2026-11-20T12:00:00.000Z",
          method: "manual",
        },
        {
          id: "other-type",
          type: "waist",
          unit: "kg",
          value: 80,
          timestamp: "2026-11-20T12:00:00.000Z",
          method: "manual",
        },
      ],
      fixedNow,
    );
    expect(candidates.map((row) => row.id)).toEqual(["kg-1", "lb-1", "lbs-1"]);
    expect(candidates.map((row) => row.day)).toEqual([
      "2026-11-18",
      "2026-11-20",
      "2026-11-20",
    ]);
  });

  it("converts 176.4 lb once without rounding and keeps the original", () => {
    const candidate = archivedWeightCandidates(
      [
        {
          id: "a1",
          profileId: "p1",
          type: "weight",
          value: 176.4,
          unit: "lb",
          timestamp: "2026-11-20T12:00:00.000Z",
          method: "manual",
          confidence: "high",
        },
      ],
      fixedNow,
    )[0];
    expect(candidate.kg).toBe(176.4 / LB_PER_KG);
    expect(candidate.kg).toBe(toKg(176.4, "lb"));
    expect(candidate.kg).toBeCloseTo(80.013694068, 6);
    expect(candidate.id).toBe("a1");
    expect(candidate.sourceId).toBe("a1");
    expect(candidate.day).toBe("2026-11-20");
    expect(candidate.originalValue).toBe(176.4);
    expect(candidate.originalUnit).toBe("lb");
    expect(candidate.archivedTimestamp).toBe("2026-11-20T12:00:00.000Z");

    // Real formatWeight rounds to one decimal with en-US separators: the card's
    // "80,01 kg" is not what this function prints.
    expect(formatWeight(candidate.kg, "kg")).toBe("80 kg");
    expect(formatWeight(candidate.kg, "lb")).toBe("176.4 lb");
  });

  it("does not filter by method: a weight has no anatomical landmark", () => {
    const rows = archivedWeightCandidates(
      [
        {
          id: "photo-1",
          type: "weight",
          unit: "kg",
          value: 82,
          timestamp: "2026-11-20",
          method: "photo",
        },
      ],
      fixedNow,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe("photo-1");
  });

  it("preserves the timestamp from BodyLab's declared lbs unit", () => {
    const [candidate] = archivedWeightCandidates(
      [
        {
          id: "lbs-row",
          type: "weight",
          unit: "lbs",
          value: 176.4,
          timestamp: "2026-11-20T07:12:00.000Z",
          method: "manual",
        },
      ],
      fixedNow,
    );
    expect(candidate.kg).toBe(176.4 / LB_PER_KG);
    expect(candidate.originalUnit).toBe("lbs");
    expect(candidate.archivedTimestamp).toBe("2026-11-20T07:12:00.000Z");
  });

  it("drops future rows against the injected now", () => {
    const now = new Date(2026, 10, 20, 8, 0, 0);
    const candidates = archivedWeightCandidates(
      [
        {
          id: "today",
          type: "weight",
          unit: "kg",
          value: 80,
          timestamp: "2026-11-20",
          method: "manual",
        },
        {
          id: "tomorrow",
          type: "weight",
          unit: "kg",
          value: 80,
          timestamp: "2026-11-21",
          method: "manual",
        },
      ],
      now,
    );
    expect(candidates.map((row) => row.id)).toEqual(["today"]);
  });
});

describe("pure idempotency helpers", () => {
  const original: WeightMeasurement = {
    id: "w1",
    day: "2026-11-20",
    kg: 78.4,
    sourceId: "a1",
  };
  const other: WeightMeasurement = { id: "w2", day: "2026-11-19", kg: 79 };

  it("upsert replaces by id in place and preserves provenance without mutating", () => {
    const rows = [original, other];
    const corrected: WeightMeasurement = {
      id: "w1",
      day: "2026-11-20",
      kg: 78.1,
      sourceId: "a1",
    };
    const updated = upsertWeightMeasurement(rows, corrected);
    expect(updated.map((row) => row.id)).toEqual(["w1", "w2"]);
    expect(updated[0]).toEqual(corrected);
    expect(updated[1]).toBe(other);
    expect(rows[0].kg).toBe(78.4);
    expect(rows).toHaveLength(2);

    // An edit that does not restate sourceId keeps the original one.
    const inherited = upsertWeightMeasurement(rows, {
      id: "w1",
      day: "2026-11-20",
      kg: 78.1,
    });
    expect(inherited[0]).toEqual({ ...corrected, sourceId: "a1" });

    const appended = upsertWeightMeasurement(rows, {
      id: "w3",
      day: "2026-11-21",
      kg: 77,
      sourceId: "b3",
    });
    expect(appended.map((row) => row.id)).toEqual(["w1", "w2", "w3"]);
    expect(rows).toHaveLength(2);
  });

  it("import keeps the corrected local row and drops invalid incoming rows", () => {
    const local: WeightMeasurement[] = [
      { id: "a1", day: "2026-11-20", kg: 78.1, sourceId: "a1" },
      other,
    ];
    const incoming: WeightMeasurement[] = [
      { id: "a1", day: "2026-11-20", kg: 80, sourceId: "a1" },
      { id: "new", day: "2026-11-21", kg: 77.5, sourceId: "b2" },
      { id: "bad-day", day: "2026-02-30", kg: 80 },
      { id: "out-of-range", day: "2026-11-21", kg: 300 },
      { id: "new", day: "2026-11-22", kg: 76 },
    ];
    const merged = importWeightMeasurements(local, incoming);
    expect(merged).toEqual([
      local[0],
      local[1],
      { id: "new", day: "2026-11-21", kg: 77.5, sourceId: "b2" },
    ]);
    expect(local).toHaveLength(2);
    expect(incoming).toHaveLength(5);
    expect(importWeightMeasurements(local, [])).toEqual(local);
  });
});

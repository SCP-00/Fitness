import { describe, expect, it } from "vitest";
import {
  compareArchivedSnapshots,
  readArchivedSnapshots,
  type ArchivedSnapshot,
} from "../../traininglab/apps/desktop/src/lib/archived-snapshots";

/**
 * Fixture from the T05.1 matrix (PARIDAD_BODYLAB_TRAININGLAB.md §4):
 * A = 2026-09-01, 82.4 kg, 86 cm waist, 102 cm chest.
 * B = 2026-11-15, 79.8 kg, 84 cm waist, no chest measurement.
 * Values live where BodyLab's `createSnapshot` puts them: in `measurements`
 * (a copy of the measurement history at that moment).
 */
const A = {
  id: "6f1f0a52-0f4b-4a6e-9a3e-2b6f8f1c4d01",
  profileId: "0b6a1a9e-6d5f-4f2b-8f0e-7c3a9d2e1b11",
  timestamp: "2026-09-01T07:30:00.000Z",
  notes: "",
  measurements: [
    {
      id: "m-weight-a",
      profileId: "0b6a1a9e-6d5f-4f2b-8f0e-7c3a9d2e1b11",
      type: "weight",
      value: 82.4,
      unit: "kg",
      timestamp: "2026-09-01T07:30:00.000Z",
      method: "manual",
      confidence: "high",
    },
    {
      id: "m-waist-a",
      profileId: "0b6a1a9e-6d5f-4f2b-8f0e-7c3a9d2e1b11",
      type: "waist",
      value: 86,
      unit: "cm",
      timestamp: "2026-09-01T07:30:00.000Z",
      method: "manual",
      confidence: "high",
    },
    {
      id: "m-chest-a",
      profileId: "0b6a1a9e-6d5f-4f2b-8f0e-7c3a9d2e1b11",
      type: "chest",
      value: 102,
      unit: "cm",
      timestamp: "2026-09-01T07:30:00.000Z",
      method: "manual",
      confidence: "high",
    },
  ],
  bodyParameters: { height: 1.78, weight: 82.4 },
  referenceProfileId: "golden",
  assessmentResults: [],
  algorithmVersion: "1.0.0",
};

const B = {
  id: "b6d3c9a1-2f77-4a3c-9d1e-5a8b7c6d2e02",
  profileId: "0b6a1a9e-6d5f-4f2b-8f0e-7c3a9d2e1b11",
  timestamp: "2026-11-15T08:10:00.000Z",
  notes: "tras descanso",
  measurements: [
    {
      id: "m-weight-b",
      profileId: "0b6a1a9e-6d5f-4f2b-8f0e-7c3a9d2e1b11",
      type: "weight",
      value: 79.8,
      unit: "kg",
      timestamp: "2026-11-15T08:10:00.000Z",
      method: "manual",
      confidence: "high",
    },
    {
      id: "m-waist-b",
      profileId: "0b6a1a9e-6d5f-4f2b-8f0e-7c3a9d2e1b11",
      type: "waist",
      value: 84,
      unit: "cm",
      timestamp: "2026-11-15T08:10:00.000Z",
      method: "manual",
      confidence: "high",
    },
  ],
  bodyParameters: { height: 1.78, weight: 79.8 },
  referenceProfileId: "golden",
  assessmentResults: [],
  algorithmVersion: "1.0.0",
};

function snapshot(overrides: Partial<ArchivedSnapshot>): ArchivedSnapshot {
  return {
    id: "id",
    profileId: "profile",
    timestamp: "2026-09-01T00:00:00.000Z",
    notes: "",
    measurements: [],
    ...overrides,
  };
}

it("orders imported snapshot dates by instant across UTC offsets", () => {
  const older = { ...A, timestamp: "2026-11-15T10:00:00+02:00" };
  const newer = { ...B, timestamp: "2026-11-15T09:00:00Z" };
  expect(readArchivedSnapshots([older, newer]).map((row) => row.id))
    .toEqual([B.id, A.id]);
});

describe("readArchivedSnapshots", () => {
  it("keeps valid archive rows newest first and preserves their dates and notes", () => {
    const [newest, oldest] = readArchivedSnapshots([A, B]);
    expect(newest.id).toBe(B.id);
    expect(newest.timestamp).toBe(B.timestamp);
    expect(newest.notes).toBe("tras descanso");
    expect(oldest.id).toBe(A.id);
    expect(oldest.measurements).toHaveLength(3);
    expect(newest.measurements.map((row) => [row.type, row.value, row.unit])).toEqual([
      ["weight", 79.8, "kg"],
      ["waist", 84, "cm"],
    ]);
  });

  it("sorts equal dates by id so the order is stable", () => {
    const later = { ...A, id: "z" };
    const earlier = { ...A, id: "a" };
    expect(readArchivedSnapshots([later, earlier]).map((row) => row.id)).toEqual([
      "a",
      "z",
    ]);
  });

  it("discards rows without a usable id, profile, timestamp or with a non-finite measure", () => {
    expect(
      readArchivedSnapshots([
        { ...A, id: "" },
        { ...A, profileId: 42 },
        { ...A, timestamp: "not-a-date" },
        { ...A, measurements: "none" },
        { ...A, measurements: [{ ...A.measurements[0], value: Infinity }] },
      ]),
    ).toEqual([]);
  });

  it("drops malformed individual measurements without losing the snapshot", () => {
    const [row] = readArchivedSnapshots([
      {
        ...A,
        measurements: [
          { ...A.measurements[0], unit: "" },
          { ...A.measurements[1], value: "86" },
          { ...A.measurements[2], method: undefined },
        ],
      },
    ]);
    expect(row.measurements).toEqual([
      {
        type: "chest",
        value: 102,
        unit: "cm",
        method: "",
        timestamp: A.timestamp,
        notes: "",
      },
    ]);
  });
});

describe("compareArchivedSnapshots", () => {
  it("returns weight −2.6 kg, waist −2 cm and a chest without a second value", () => {
    const [from, to] = readArchivedSnapshots([A, B]).reverse();
    const comparison = compareArchivedSnapshots(from, to);

    expect(comparison.from).toEqual({
      id: A.id,
      timestamp: A.timestamp,
      notes: "",
    });
    expect(comparison.to).toEqual({
      id: B.id,
      timestamp: B.timestamp,
      notes: "tras descanso",
    });
    expect(comparison.rows.map((row) => row.type)).toEqual([
      "weight",
      "waist",
      "chest",
    ]);

    const [weight, waist, chest] = comparison.rows;
    expect(weight.delta).toBeCloseTo(-2.6, 10);
    expect(weight.unit).toBe("kg");
    expect(weight.reason).toBe("compared");
    expect(weight.from).toMatchObject({ value: 82.4, measuredAt: A.timestamp });
    expect(weight.to).toMatchObject({ value: 79.8, measuredAt: B.timestamp });

    expect(waist.delta).toBe(-2);
    expect(waist.unit).toBe("cm");
    expect(waist.from?.value).toBe(86);
    expect(waist.to?.value).toBe(84);

    expect(chest.from).toMatchObject({ value: 102, unit: "cm" });
    expect(chest.to).toBeNull();
    expect(chest.delta).toBeNull();
    expect(chest.unit).toBeNull();
    expect(chest.reason).toBe("missing-second-value");
  });

  it("does not subtract values measured in different units", () => {
    const to = snapshot({
      id: "b",
      timestamp: "2026-11-15T00:00:00.000Z",
      measurements: [
        {
          type: "waist",
          value: 33.07,
          unit: "in",
          method: "manual",
          timestamp: "2026-11-15T00:00:00.000Z",
          notes: "",
        },
      ],
    });
    const comparison = compareArchivedSnapshots(
      snapshot({
        measurements: [
          {
            type: "waist",
            value: 84,
            unit: "cm",
            method: "manual",
            timestamp: "2026-09-01T00:00:00.000Z",
            notes: "",
          },
        ],
      }),
      to,
    );
    expect(comparison.rows[0]).toMatchObject({
      delta: null,
      unit: null,
      reason: "unit-mismatch",
      from: { value: 84, unit: "cm" },
      to: { value: 33.07, unit: "in" },
    });
  });

  it("does not subtract values taken with different or missing methods", () => {
    const rows = readArchivedSnapshots([A, B]);
    const to = {
      ...rows[0],
      measurements: rows[0].measurements.map((row) =>
        row.type === "weight" ? { ...row, method: "scan" } : row,
      ),
    };
    const byWeight = compareArchivedSnapshots(rows[1], to).rows[0];
    expect(byWeight).toMatchObject({
      type: "weight",
      delta: null,
      reason: "method-mismatch",
      from: { value: 82.4 },
      to: { value: 79.8 },
    });

    const missingMethod = {
      ...rows[0],
      measurements: rows[0].measurements.map((row) =>
        row.type === "waist" ? { ...row, method: "" } : row,
      ),
    };
    expect(
      compareArchivedSnapshots(rows[1], missingMethod).rows[1],
    ).toMatchObject({ type: "waist", delta: null, reason: "method-mismatch" });
  });

  it("keeps types that only exist in the second snapshot without inventing a delta", () => {
    const comparison = compareArchivedSnapshots(
      snapshot({ id: "a" }),
      snapshot({
        id: "b",
        measurements: [
          {
            type: "hips",
            value: 96,
            unit: "cm",
            method: "manual",
            timestamp: "2026-11-15T00:00:00.000Z",
            notes: "",
          },
        ],
      }),
    );
    expect(comparison.rows).toEqual([
      {
        type: "hips",
        from: null,
        to: {
          snapshotId: "b",
          snapshotTimestamp: "2026-09-01T00:00:00.000Z",
          measuredAt: "2026-11-15T00:00:00.000Z",
          value: 96,
          unit: "cm",
          method: "manual",
        },
        delta: null,
        unit: null,
        reason: "missing-first-value",
      },
    ]);
  });

  it("uses the latest measurement of a type inside each snapshot", () => {
    const comparison = compareArchivedSnapshots(
      snapshot({
        measurements: [
          {
            type: "weight",
            value: 83,
            unit: "kg",
            method: "manual",
            timestamp: "2026-08-01T00:00:00.000Z",
            notes: "",
          },
          {
            type: "weight",
            value: 82,
            unit: "kg",
            method: "manual",
            timestamp: "2026-09-01T00:00:00.000Z",
            notes: "",
          },
        ],
      }),
      snapshot({
        id: "b",
        measurements: [
          {
            type: "weight",
            value: 80,
            unit: "kg",
            method: "manual",
            timestamp: "2026-11-15T00:00:00.000Z",
            notes: "",
          },
        ],
      }),
    );
    expect(comparison.rows[0].from?.value).toBe(82);
    expect(comparison.rows[0].delta).toBe(-2);
  });

  it("does not modify its inputs and returns the same result when repeated", () => {
    const [newest, oldest] = readArchivedSnapshots([A, B]);
    const before = JSON.stringify([oldest, newest]);
    const first = compareArchivedSnapshots(oldest, newest);
    const second = compareArchivedSnapshots(oldest, newest);
    expect(second).toEqual(first);
    expect(JSON.stringify([oldest, newest])).toBe(before);
  });
});

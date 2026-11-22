import { describe, expect, it } from "vitest";
import { parsePrivateBackup } from "../../traininglab/apps/desktop/src/lib/private-autobackup";

const base = {
  format: "traininglab-private-backup",
  exportedAt: "2026-11-21T12:00:00.000Z",
  waistMeasurements: [],
  bodyLabArchive: null,
};

describe("private backup versions and managed body weight", () => {
  it("continues to read v1 private backups without body weight", () => {
    expect(parsePrivateBackup(JSON.stringify({ ...base, version: 1 }))).toEqual(
      {
        ...base,
        version: 1,
      },
    );
  });

  it("reads v2 and drops one invalid weight without rejecting the backup", () => {
    const valid = { id: "w1", day: "2026-11-20", kg: 78.4 };
    const parsed = parsePrivateBackup(
      JSON.stringify({
        ...base,
        version: 2,
        weightMeasurements: [valid, { id: "bad", day: "2026-02-30", kg: 290 }],
      }),
    );
    expect(parsed?.version).toBe(2);
    expect(parsed?.weightMeasurements).toEqual([valid]);
    expect(parsed?.droppedWeightMeasurements).toBe(1);
  });

  it("rejects a v2 backup whose weight collection is missing", () => {
    expect(
      parsePrivateBackup(JSON.stringify({ ...base, version: 2 })),
    ).toBeNull();
  });

  it("rejects a v1 backup that claims to carry the v2 weight field", () => {
    expect(
      parsePrivateBackup(
        JSON.stringify({
          ...base,
          version: 1,
          weightMeasurements: [{ id: "w1", day: "2026-11-20", kg: 78.4 }],
        }),
      ),
    ).toBeNull();
  });
});

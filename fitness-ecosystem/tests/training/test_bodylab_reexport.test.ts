/**
 * T05.6 — round-trip test for the BodyLab re-export.
 *
 * Builds the file with the real builder, then reads it with the readers the
 * apps actually use: `readZipEntries` / `readBodyLabZip` (TrainingLab) and
 * `parseBodyLabArchive` (canonical archive). No mock ZIP, no mock archive.
 */

import { describe, expect, it } from "vitest";
import {
  BodyLabReexportError,
  CANONICAL_UNIT_BY_TYPE,
  buildBodyLabReexport,
  type ReexportInput,
} from "../../traininglab/apps/desktop/src/lib/bodylab-reexport";
import { localDayKey } from "../../traininglab/apps/desktop/src/lib/day";
import { LB_PER_KG } from "../../traininglab/apps/desktop/src/lib/units";
import {
  readBodyLabZip,
  readZipEntries,
} from "../../bodylab/packages/contracts/bodylab-zip";
import { parseBodyLabArchive } from "../../bodylab/packages/contracts/bodylab-migration";
import type { BodyLabArchive } from "../../bodylab/packages/contracts/bodylab-migration";
import { MEASUREMENT_TYPES } from "../../bodylab/apps/web/src/lib/constants";

const NOW = new Date("2026-11-22T15:04:05.000Z");
const ACHIEVED_AT = "2026-11-17T18:40:00.000Z";

const PROFILE = {
  id: "profile-1",
  name: "Dueño",
  height: 1.78,
  weight: 78,
  birthDate: "1990-04-02",
  biologicalSex: "male",
  units: "metric",
  createdAt: "2026-01-04T10:00:00.000Z",
  updatedAt: "2026-11-18T09:00:00.000Z",
};

function fixture(): BodyLabArchive {
  return {
    format: "bodylab-traininglab-migration",
    version: 1,
    exportedAt: "2026-11-20T12:00:00.000Z",
    data: {
      profiles: [PROFILE],
      measurements: [
        {
          id: "m-waist",
          profileId: "profile-1",
          type: "waist",
          value: 82.5,
          unit: "cm",
          timestamp: "2026-11-18T08:10:00.000Z",
          method: "manual",
          confidence: "high",
        },
        {
          id: "m-weight",
          profileId: "profile-1",
          type: "weight",
          value: 176.4,
          unit: "lbs",
          timestamp: "2026-11-18T07:12:00.000Z",
          method: "manual",
          confidence: "high",
        },
      ],
      snapshots: [
        {
          id: "s-kept",
          profileId: "profile-1",
          timestamp: "2026-11-18T08:10:00.000Z",
          measurements: [],
          bodyParameters: { height: 1.78, weight: 78 },
          referenceProfileId: "mccallum",
          assessmentResults: [],
          algorithmVersion: "1",
        },
        {
          id: "s-other",
          profileId: "profile-2",
          timestamp: "2026-11-18T08:10:00.000Z",
          measurements: [],
          bodyParameters: { height: 1.7, weight: 70 },
          referenceProfileId: "mccallum",
          assessmentResults: [],
          algorithmVersion: "1",
        },
      ],
      exerciseSets: [{ id: "set-1" }],
      maxEfforts: [
        {
          exerciseId: "push-ups",
          bestWeight: 12.5,
          bestReps: 16,
          bestEst1RM: 15.8,
          achievedAt: ACHIEVED_AT,
          setCount: 5,
        },
      ],
      metadata: [{ id: "app", schemaVersion: 1 }],
      localPreferences: [{ id: "bodylab-theme", value: "dark" }],
    },
  };
}

function input(overrides: Partial<ReexportInput> = {}): ReexportInput {
  return {
    archive: fixture(),
    waist: [{ id: "m-waist", day: "2026-11-18", cm: 81.2, landmark: "navel" }],
    weight: [
      { id: "w-manual-2026-11-19", day: "2026-11-19", kg: 80.1 },
    ],
    now: NOW,
    timestamps: { "w-manual-2026-11-19": "2026-11-19T07:30:00.000Z" },
    ...overrides,
  };
}

async function read(bytes: Uint8Array) {
  const entries = await readZipEntries(bytes);
  expect(entries).not.toBeNull();
  const legacy = await readBodyLabZip(bytes);
  expect(legacy).not.toBeNull();
  if (!entries || !legacy) throw new Error("unreadable archive");
  return { entries, legacy };
}

function json<T>(entries: Map<string, string>, name: string): T {
  const text = entries.get(name);
  if (text === undefined) throw new Error(`missing ${name}`);
  return JSON.parse(text) as T;
}

function failing(run: () => unknown): BodyLabReexportError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(BodyLabReexportError);
    return error as BodyLabReexportError;
  }
  throw new Error("expected the export to be refused");
}

describe("BodyLab re-export", () => {
  it("writes the four entries BodyLab opens, with canonical values", async () => {
    const result = buildBodyLabReexport(input());
    const { entries, legacy } = await read(result.bytes);

    expect([...entries.keys()]).toEqual([
      "manifest.json",
      "profile.json",
      "measurements.json",
      "snapshots.json",
    ]);

    const manifest = json<Record<string, unknown>>(entries, "manifest.json");
    expect(manifest.format).toBe("bodylab");
    expect(manifest.contains).toEqual([
      "profile",
      "measurements",
      "snapshots",
    ]);

    expect(json(entries, "profile.json")).toEqual(PROFILE);

    const rows = json<Record<string, unknown>[]>(entries, "measurements.json");
    expect(rows.map((row) => row.id)).toEqual([
      "m-waist",
      "m-weight",
      "w-manual-2026-11-19",
    ]);

    // The managed waist replaced the archived one in place: same id and
    // instant, corrected value, original provenance.
    expect(rows[0]).toMatchObject({
      id: "m-waist",
      profileId: "profile-1",
      type: "waist",
      value: 81.2,
      unit: "cm",
      timestamp: "2026-11-18T08:10:00.000Z",
      method: "manual",
      confidence: "high",
    });

    // The archived pounds weight was not corrected: it converts exactly.
    expect(rows[1]).toMatchObject({
      id: "m-weight",
      unit: "kg",
      timestamp: "2026-11-18T07:12:00.000Z",
    });
    expect(rows[1]?.value).toBe(176.4 / LB_PER_KG);
    expect(rows[1]?.value).not.toBe(80.01);

    // The day-only row used the timestamp the owner left, not the export hour.
    expect(rows[2]).toMatchObject({
      id: "w-manual-2026-11-19",
      type: "weight",
      value: 80.1,
      unit: "kg",
      timestamp: "2026-11-19T07:30:00.000Z",
      method: "manual",
      confidence: "high",
    });

    // Every emitted unit is canonical.
    for (const row of rows) {
      expect(row.unit).toBe(CANONICAL_UNIT_BY_TYPE[String(row.type)]);
      expect(row.profileId).toBe("profile-1");
    }
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);

    // Only the snapshot of the exported profile travels.
    const snapshots = json<Record<string, unknown>[]>(entries, "snapshots.json");
    expect(snapshots.map((row) => row.id)).toEqual(["s-kept"]);

    // Sets and max efforts stay out and the reader says so.
    expect(legacy.archive.data.exerciseSets).toEqual([]);
    expect(legacy.archive.data.maxEfforts).toEqual([]);
    expect(legacy.omitted).toContain("exerciseSets");
    expect(legacy.omitted).toContain("maxEfforts");
    expect(parseBodyLabArchive(legacy.archive)).not.toBeNull();

    // BodyLab's own import gate: manifest format + id-keyed arrays.
    expect(manifest.format).toBe("bodylab");
    expect(typeof json(entries, "profile.json")).toBe("object");
    for (const row of rows) expect(typeof row.id).toBe("string");

    expect(result.receipt).toMatchObject({
      format: "bodylab",
      profileId: "profile-1",
      replaced: ["m-waist"],
      aliased: [],
      included: { measurements: 3, snapshots: 1 },
      conversions: 1,
      dayOnlyRows: 1,
      skipped: [{ collection: "snapshots", id: "s-other", reason: "other_profile" }],
    });
    expect(result.filename).toBe(
      `bodylab-reexport-${localDayKey(NOW)}.bodylab`,
    );
  });

  it("is deterministic for the same input and instant", () => {
    const first = buildBodyLabReexport(input());
    const second = buildBodyLabReexport(input());
    expect(Array.from(first.bytes)).toEqual(Array.from(second.bytes));
  });

  it("defaults an untouched day-only row to the export instant", async () => {
    const result = buildBodyLabReexport(
      input({ timestamps: {}, weight: [{ id: "w-manual", day: "2026-11-19", kg: 80.1 }] }),
    );
    const { entries } = await read(result.bytes);
    const rows = json<Record<string, unknown>[]>(entries, "measurements.json");
    expect(rows[2]?.timestamp).toBe(NOW.toISOString());
  });

  it("refuses a missing, multiple or malformed profile", () => {
    const noProfile = fixture();
    noProfile.data.profiles = [];
    expect(failing(() => buildBodyLabReexport(input({ archive: noProfile }))).code).toBe(
      "no_profile",
    );

    const twoProfiles = fixture();
    twoProfiles.data.profiles = [PROFILE, { ...PROFILE, id: "profile-2" }];
    expect(
      failing(() => buildBodyLabReexport(input({ archive: twoProfiles }))).code,
    ).toBe("multiple_profiles");

    const centimetres = fixture();
    centimetres.data.profiles = [{ ...PROFILE, height: 178 }];
    const heightError = failing(() =>
      buildBodyLabReexport(input({ archive: centimetres })),
    );
    expect(heightError.code).toBe("invalid_profile");
    expect(heightError.field).toBe("height");

    const noWeight = fixture();
    noWeight.data.profiles = [{ ...PROFILE, weight: undefined }];
    expect(
      failing(() => buildBodyLabReexport(input({ archive: noWeight }))).field,
    ).toBe("weight");
  });

  it("drops unsupported rows without losing the rest", async () => {
    const archive = fixture();
    archive.data.measurements = [
      ...archive.data.measurements,
      { id: "bad-type", profileId: "profile-1", type: "aura", value: 1, unit: "cm", timestamp: ACHIEVED_AT },
      { id: "bad-unit", profileId: "profile-1", type: "waist", value: 80, unit: "furlong", timestamp: ACHIEVED_AT },
      { id: "bad-value", profileId: "profile-1", type: "waist", value: NaN, unit: "cm", timestamp: ACHIEVED_AT },
      { id: "m-waist", profileId: "profile-1", type: "waist", value: 70, unit: "cm", timestamp: ACHIEVED_AT },
    ];
    const result = buildBodyLabReexport(input({ archive, waist: [], weight: [] }));
    const { entries } = await read(result.bytes);
    const rows = json<Record<string, unknown>[]>(entries, "measurements.json");

    expect(rows.map((row) => row.id)).toEqual(["m-waist", "m-weight"]);
    expect(result.receipt.skipped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "bad-type", reason: "unknown_type" }),
        expect.objectContaining({ id: "bad-unit", reason: "unsupported_unit" }),
        expect.objectContaining({ id: "bad-value", reason: "invalid_value" }),
        expect.objectContaining({ id: "m-waist", reason: "duplicate_id" }),
      ]),
    );
  });

  it("never lets an own row rewrite a measurement of another type", async () => {
    const archive = fixture();
    archive.data.measurements = [
      {
        id: "shared-id",
        profileId: "profile-1",
        type: "weight",
        value: 80,
        unit: "kg",
        timestamp: ACHIEVED_AT,
        method: "manual",
        confidence: "high",
      },
    ];
    archive.data.snapshots = [{ id: "s-noprofile", timestamp: ACHIEVED_AT }];
    const result = buildBodyLabReexport(
      input({
        archive,
        waist: [
          { id: "shared-id", day: "2026-11-19", cm: 81.2, landmark: "navel" },
        ],
        weight: [],
        timestamps: {},
      }),
    );
    const { entries } = await read(result.bytes);
    const rows = json<Record<string, unknown>[]>(entries, "measurements.json");

    // The weight keeps its value and unit; the waist row is refused rather
    // than written into a weight-shaped row.
    expect(rows).toEqual([
      expect.objectContaining({
        id: "shared-id",
        type: "weight",
        value: 80,
        unit: "kg",
      }),
    ]);
    expect(result.receipt.replaced).toEqual([]);
    expect(result.receipt.skipped).toEqual(
      expect.arrayContaining([
        {
          collection: "measurements",
          id: "shared-id",
          reason: "duplicate_id",
        },
        { collection: "snapshots", id: "s-noprofile", reason: "missing_profile" },
      ]),
    );
  });

  it("counts only conversions and defaults that reach the file", async () => {
    const archive = fixture();
    archive.data.measurements = [
      {
        id: "m-lbs",
        profileId: "profile-1",
        type: "weight",
        value: 176.4,
        unit: "lbs",
        timestamp: ACHIEVED_AT,
        method: "manual",
        confidence: "high",
      },
      {
        id: "m-nounit",
        profileId: "profile-1",
        type: "weight",
        value: 80,
        timestamp: ACHIEVED_AT,
        method: "photo",
        confidence: "low",
      },
    ];
    archive.data.snapshots = [];
    const result = buildBodyLabReexport(
      input({
        archive,
        waist: [],
        weight: [
          { id: "m-lbs", day: "2026-11-18", kg: 80.4 },
          { id: "w-own", day: "2026-11-18", kg: 81, sourceId: "m-nounit" },
        ],
        timestamps: {},
      }),
    );
    const { entries } = await read(result.bytes);
    const rows = json<Record<string, unknown>[]>(entries, "measurements.json");

    expect(rows.map((row) => [row.id, row.type, row.value, row.unit])).toEqual([
      ["m-lbs", "weight", 80.4, "kg"],
      ["m-nounit", "weight", 81, "kg"],
    ]);
    // The corrected row keeps the archived provenance, not the row's defaults.
    expect(rows[1]).toMatchObject({ method: "photo", confidence: "low" });
    expect(result.receipt).toMatchObject({
      replaced: ["m-lbs", "m-nounit"],
      aliased: [{ id: "w-own", sourceId: "m-nounit" }],
      conversions: 0,
      defaulted: { unit: 0, provenance: 0 },
      dayOnlyRows: 0,
    });
  });

  it("refuses an unparseable timestamp edit", () => {
    const error = failing(() =>
      buildBodyLabReexport(
        input({ timestamps: { "w-manual-2026-11-19": "ayer" } }),
      ),
    );
    expect(error.code).toBe("invalid_timestamp");
    expect(error.field).toBe("w-manual-2026-11-19");
  });

  it("keeps the canonical unit map in step with BodyLab's catalog", () => {
    const catalog = new Map(MEASUREMENT_TYPES.map((type) => [type.id, type.unit]));
    expect(Object.keys(CANONICAL_UNIT_BY_TYPE).sort()).toEqual(
      [...catalog.keys()].sort(),
    );
    for (const [id, unit] of catalog) {
      expect(CANONICAL_UNIT_BY_TYPE[id]).toBe(unit);
    }
  });
});

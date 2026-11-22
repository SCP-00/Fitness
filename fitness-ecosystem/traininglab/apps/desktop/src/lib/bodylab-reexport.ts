/**
 * Re-export the private BodyLab archive as a `.bodylab` file BodyLab can open.
 *
 * Contract: docs/T05-6_REEXPORTACION_BODYLAB.md. The file carries exactly the
 * three collections BodyLab's importer understands — profile, measurements and
 * snapshots — and nothing else: sets, max efforts, metadata and preferences do
 * not have a destination there and are not pretended to travel.
 *
 * The builder is pure: it reads the archive and the managed rows it is given,
 * never IndexedDB and never the clock (`now` is injected), and returns the ZIP
 * bytes plus a receipt of what was included, replaced, converted or dropped.
 *
 * @module lib/bodylab-reexport
 */

import { localDayKey } from "./day";
import { LB_PER_KG } from "./units";
import { isWaistMeasurement, type WaistMeasurement } from "./waist";
import { isWeightMeasurement, type WeightMeasurement } from "./weight";
import type { BodyLabArchive } from "./bodylab-migration";

export type CanonicalUnit = "cm" | "kg" | "%" | "m" | "bpm" | "mm";

/**
 * Canonical unit per BodyLab measurement type. Mirror of `MEASUREMENT_TYPES`
 * (`bodylab/apps/web/src/lib/constants.ts`); the root test fails if the two
 * maps ever disagree. Unknown types are dropped rather than guessed.
 */
export const CANONICAL_UNIT_BY_TYPE: Readonly<Record<string, CanonicalUnit>> = {
  // Circumferences (cm)
  wrist: "cm",
  neck: "cm",
  shoulders: "cm",
  chest: "cm",
  waist: "cm",
  hips: "cm",
  biceps: "cm",
  forearm: "cm",
  thigh: "cm",
  calf: "cm",
  biceps_left: "cm",
  biceps_right: "cm",
  forearm_left: "cm",
  forearm_right: "cm",
  thigh_left: "cm",
  thigh_right: "cm",
  calf_left: "cm",
  calf_right: "cm",
  shoulders_left: "cm",
  shoulders_right: "cm",
  hip_upper: "cm",
  triceps: "cm",
  biceps_flexed: "cm",
  forearm_flexed: "cm",
  mid_axillary: "cm",
  ankle: "cm",
  // Segment lengths (cm)
  stature_sitting: "cm",
  arm_span: "cm",
  subischial_leg_length: "cm",
  upper_arm_length: "cm",
  forearm_length: "cm",
  hand_length: "cm",
  thigh_length: "cm",
  lower_leg_length: "cm",
  foot_length: "cm",
  // Bone breadths (cm)
  biacromial: "cm",
  bi_iliac: "cm",
  wrist_breadth: "cm",
  elbow_breadth: "cm",
  knee_breadth: "cm",
  malleolar_breadth: "cm",
  hand_width: "cm",
  // Body and composition
  weight: "kg",
  body_fat_percentage: "%",
  lean_mass: "kg",
  bone_mass: "kg",
  water_percentage: "%",
  // Conditioning
  cooper_12m_distance: "m",
  resting_heart_rate: "bpm",
  body_fat_measured: "%",
  abdominal_skinfold: "mm",
  chest_skinfold: "mm",
  thigh_skinfold: "mm",
  triceps_skinfold: "mm",
  suprailiac_skinfold: "mm",
};

export type ReexportSkipReason =
  | "unknown_type"
  | "unsupported_unit"
  | "invalid_value"
  | "invalid_timestamp"
  | "missing_profile"
  | "duplicate_id"
  | "other_profile";

export interface ReexportReceipt {
  format: "bodylab";
  exportedAt: string;
  profileId: string;
  included: { measurements: number; snapshots: number };
  replaced: string[];
  aliased: { id: string; sourceId: string }[];
  skipped: {
    collection: "measurements" | "snapshots";
    id: string;
    reason: ReexportSkipReason;
  }[];
  conversions: number;
  dayOnlyRows: number;
  editableDates: { id: string; day: string; type: "waist" | "weight" }[];
  /** Rows whose missing `unit`/`method`/`confidence` took a canonical default. */
  defaulted: { unit: number; provenance: number };
}

export interface ReexportResult {
  bytes: Uint8Array;
  filename: string;
  receipt: ReexportReceipt;
}

export type ReexportErrorCode =
  | "invalid_archive"
  | "no_profile"
  | "multiple_profiles"
  | "invalid_profile"
  | "invalid_timestamp";

/** A refused export; `field` names the profile field or the row id at fault. */
export class BodyLabReexportError extends Error {
  readonly code: ReexportErrorCode;
  readonly field?: string;

  constructor(code: ReexportErrorCode, field?: string) {
    super(field ? `${code}: ${field}` : code);
    this.name = "BodyLabReexportError";
    this.code = code;
    this.field = field;
  }
}

export interface ReexportInput {
  archive: BodyLabArchive | null;
  waist: readonly WaistMeasurement[];
  weight: readonly WeightMeasurement[];
  /** Injected so the output is deterministic in tests. */
  now: Date;
  /**
   * Timestamp per managed row, keyed by row id. Day-only rows default to the
   * export instant; the UI edits these before generating the file.
   */
  timestamps?: Readonly<Record<string, string>>;
}

interface ReexportProfile {
  id: string;
  height: number;
  weight: number;
  [key: string]: unknown;
}

interface ReexportMeasurement {
  id: string;
  profileId: string;
  type: string;
  value: number;
  unit: CanonicalUnit;
  timestamp: string;
  method: "manual" | "photo" | "scan";
  confidence: "high" | "medium" | "low";
  notes?: string;
}

interface ManagedRow {
  id: string;
  day: string;
  type: "waist" | "weight";
  value: number;
  unit: "cm" | "kg";
  sourceId?: string;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return (
    !Number.isNaN(date.getTime()) &&
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d
  );
}

function readProfile(archive: BodyLabArchive): ReexportProfile {
  const rows = archive.data.profiles;
  if (rows.length === 0) throw new BodyLabReexportError("no_profile");
  if (rows.length > 1) throw new BodyLabReexportError("multiple_profiles");

  const raw = rows[0];
  if (!isRecord(raw)) throw new BodyLabReexportError("invalid_profile", "profile");
  const fail = (field: string): never => {
    throw new BodyLabReexportError("invalid_profile", field);
  };

  if (typeof raw.id !== "string" || !raw.id.trim()) fail("id");
  if (typeof raw.name !== "string") fail("name");
  const height = raw.height;
  if (typeof height !== "number" || !Number.isFinite(height) || height < 1 || height > 2.5)
    fail("height");
  const weight = raw.weight;
  if (typeof weight !== "number" || !Number.isFinite(weight) || weight < 20 || weight > 300)
    fail("weight");
  if (
    raw.birthDate !== null &&
    raw.birthDate !== undefined &&
    !validDay(raw.birthDate)
  )
    fail("birthDate");
  if (raw.biologicalSex !== "male" && raw.biologicalSex !== "female")
    fail("biologicalSex");
  if (raw.units !== "metric" && raw.units !== "imperial") fail("units");
  if (!validTimestamp(raw.createdAt)) fail("createdAt");
  if (!validTimestamp(raw.updatedAt)) fail("updatedAt");

  return { ...raw } as ReexportProfile;
}

/** Returns the canonical form, or the reason the row cannot be exported. */
function normaliseArchived(
  raw: unknown,
  profileId: string,
):
  | {
      ok: true;
      measurement: ReexportMeasurement;
      converted: boolean;
      defaultedUnit: boolean;
      defaultedProvenance: boolean;
    }
  | { ok: false; id: string; reason: ReexportSkipReason } {
  if (!isRecord(raw) || typeof raw.id !== "string" || !raw.id) {
    return { ok: false, id: "", reason: "invalid_value" };
  }
  const id = raw.id;
  if (typeof raw.profileId !== "string")
    return { ok: false, id, reason: "missing_profile" };
  if (raw.profileId !== profileId)
    return { ok: false, id, reason: "other_profile" };
  if (typeof raw.type !== "string" || !Object.hasOwn(CANONICAL_UNIT_BY_TYPE, raw.type))
    return { ok: false, id, reason: "unknown_type" };
  if (typeof raw.value !== "number" || !Number.isFinite(raw.value))
    return { ok: false, id, reason: "invalid_value" };
  if (!validTimestamp(raw.timestamp))
    return { ok: false, id, reason: "invalid_timestamp" };

  const canonical = CANONICAL_UNIT_BY_TYPE[raw.type];
  const unit = raw.unit;
  let value = raw.value;
  let converted = false;
  let defaultedUnit = false;

  if (unit === undefined) {
    defaultedUnit = true;
  } else if (unit !== canonical) {
    if (canonical === "cm" && unit === "in") {
      value = raw.value * 2.54;
      converted = true;
    } else if (canonical === "kg" && (unit === "lb" || unit === "lbs")) {
      value = raw.value / LB_PER_KG;
      converted = true;
    } else {
      return { ok: false, id, reason: "unsupported_unit" };
    }
  }

  let method: ReexportMeasurement["method"] = "manual";
  let confidence: ReexportMeasurement["confidence"] = "high";
  let defaultedProvenance = false;
  if (raw.method === "manual" || raw.method === "photo" || raw.method === "scan") {
    method = raw.method;
  } else {
    defaultedProvenance = true;
  }
  if (
    raw.confidence === "high" ||
    raw.confidence === "medium" ||
    raw.confidence === "low"
  ) {
    confidence = raw.confidence;
  } else {
    defaultedProvenance = true;
  }

  const measurement: ReexportMeasurement = {
    id,
    profileId,
    type: raw.type,
    value,
    unit: canonical,
    timestamp: raw.timestamp,
    method,
    confidence,
    ...(typeof raw.notes === "string" && raw.notes ? { notes: raw.notes } : {}),
  };

  return { ok: true, measurement, converted, defaultedUnit, defaultedProvenance };
}

function managedRows(input: ReexportInput): ManagedRow[] {
  const rows: ManagedRow[] = [];
  for (const row of input.waist) {
    if (!isWaistMeasurement(row)) continue;
    rows.push({ id: row.id, day: row.day, type: "waist", value: row.cm, unit: "cm" });
  }
  for (const row of input.weight) {
    if (!isWeightMeasurement(row)) continue;
    rows.push({
      id: row.id,
      day: row.day,
      type: "weight",
      value: row.kg,
      unit: "kg",
      ...(row.sourceId ? { sourceId: row.sourceId } : {}),
    });
  }
  return rows.sort(
    (a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id),
  );
}

function resolveTimestamp(
  row: ManagedRow,
  timestamps: Readonly<Record<string, string>> | undefined,
  fallback: string,
): string {
  if (!timestamps || !Object.hasOwn(timestamps, row.id)) return fallback;
  const override = timestamps[row.id];
  if (!validTimestamp(override))
    throw new BodyLabReexportError("invalid_timestamp", row.id);
  return override;
}

export function buildBodyLabReexport(input: ReexportInput): ReexportResult {
  const { archive, now } = input;
  if (!archive) throw new BodyLabReexportError("invalid_archive");
  if (!(now instanceof Date) || Number.isNaN(now.getTime()))
    throw new BodyLabReexportError("invalid_archive", "now");

  const profile = readProfile(archive);
  const exportedAt = now.toISOString();

  const receipt: ReexportReceipt = {
    format: "bodylab",
    exportedAt,
    profileId: profile.id,
    included: { measurements: 0, snapshots: 0 },
    replaced: [],
    aliased: [],
    skipped: [],
    conversions: 0,
    dayOnlyRows: 0,
    editableDates: [],
    defaulted: { unit: 0, provenance: 0 },
  };

  // 1. Archived measurements, in archive order, normalised to canonical units.
  const measurements: ReexportMeasurement[] = [];
  const indexById = new Map<string, number>();
  /** Ids whose archived value needed a conversion or a defaulted unit. */
  const convertedIds = new Set<string>();
  const defaultedUnitIds = new Set<string>();
  for (const raw of archive.data.measurements) {
    const result = normaliseArchived(raw, profile.id);
    if (!result.ok) {
      receipt.skipped.push({
        collection: "measurements",
        id: result.id,
        reason: result.reason,
      });
      continue;
    }
    if (indexById.has(result.measurement.id)) {
      receipt.skipped.push({
        collection: "measurements",
        id: result.measurement.id,
        reason: "duplicate_id",
      });
      continue;
    }
    indexById.set(result.measurement.id, measurements.length);
    measurements.push(result.measurement);
    if (result.converted) {
      receipt.conversions += 1;
      convertedIds.add(result.measurement.id);
    }
    if (result.defaultedUnit) {
      receipt.defaulted.unit += 1;
      defaultedUnitIds.add(result.measurement.id);
    }
    if (result.defaultedProvenance) receipt.defaulted.provenance += 1;
  }

  // 2. Managed rows: replace their archived counterpart by identity, or add.
  const replaced = new Set<string>();
  const additions: ManagedRow[] = [];
  for (const row of managedRows(input)) {
    const targetId =
      indexById.has(row.id)
        ? row.id
        : row.sourceId && indexById.has(row.sourceId)
          ? row.sourceId
          : null;
    if (targetId === null) {
      additions.push(row);
      continue;
    }
    if (replaced.has(targetId)) {
      receipt.skipped.push({
        collection: "measurements",
        id: row.id,
        reason: "duplicate_id",
      });
      continue;
    }
    const index = indexById.get(targetId);
    if (index === undefined) continue;
    const archived = measurements[index];
    if (!archived) continue;
    // A row only ever corrects a measurement of its own kind. Without this
    // guard, an own waist row whose id collides with an archived weight would
    // rewrite that weight with centimetres while keeping `type: "weight"`.
    if (archived.type !== row.type) {
      receipt.skipped.push({
        collection: "measurements",
        id: row.id,
        reason: "duplicate_id",
      });
      continue;
    }
    measurements[index] = {
      ...archived,
      value: row.value,
      unit: row.unit,
    };
    // The file now carries the row's canonical value: a conversion or a
    // defaulted unit that only the replaced archived row needed is not in it.
    if (convertedIds.delete(targetId)) receipt.conversions -= 1;
    if (defaultedUnitIds.delete(targetId)) receipt.defaulted.unit -= 1;
    replaced.add(targetId);
    receipt.replaced.push(targetId);
    // `sourceId` is the archived id everywhere else (`WeightMeasurement`), so
    // the alias entry names the own row and the archived row it was folded into.
    if (row.id !== targetId)
      receipt.aliased.push({ id: row.id, sourceId: targetId });
  }

  for (const row of additions) {
    if (indexById.has(row.id)) {
      receipt.skipped.push({
        collection: "measurements",
        id: row.id,
        reason: "duplicate_id",
      });
      continue;
    }
    const timestamp = resolveTimestamp(row, input.timestamps, exportedAt);
    indexById.set(row.id, measurements.length);
    measurements.push({
      id: row.id,
      profileId: profile.id,
      type: row.type,
      value: row.value,
      unit: row.unit,
      timestamp,
      method: "manual",
      confidence: "high",
    });
    receipt.dayOnlyRows += 1;
    receipt.editableDates.push({ id: row.id, day: row.day, type: row.type });
  }

  // 3. Snapshots are frozen records: copied verbatim for the exported profile.
  const snapshots: Record<string, unknown>[] = [];
  for (const raw of archive.data.snapshots) {
    if (!isRecord(raw) || typeof raw.id !== "string" || !raw.id) {
      receipt.skipped.push({
        collection: "snapshots",
        id: "",
        reason: "invalid_value",
      });
      continue;
    }
    if (typeof raw.profileId !== "string" || !raw.profileId) {
      receipt.skipped.push({
        collection: "snapshots",
        id: raw.id,
        reason: "missing_profile",
      });
      continue;
    }
    if (raw.profileId !== profile.id) {
      receipt.skipped.push({
        collection: "snapshots",
        id: raw.id,
        reason: "other_profile",
      });
      continue;
    }
    if (!validTimestamp(raw.timestamp)) {
      receipt.skipped.push({
        collection: "snapshots",
        id: raw.id,
        reason: "invalid_timestamp",
      });
      continue;
    }
    snapshots.push({ ...raw });
  }

  receipt.included.measurements = measurements.length;
  receipt.included.snapshots = snapshots.length;

  const manifest = {
    format: "bodylab",
    formatVersion: 1,
    appVersion: "traininglab-desktop",
    schemaVersion: 1,
    createdAt: exportedAt,
    contains: ["profile", "measurements", "snapshots"],
  };

  const bytes = zipStored(
    [
      { name: "manifest.json", value: manifest },
      { name: "profile.json", value: profile },
      { name: "measurements.json", value: measurements },
      { name: "snapshots.json", value: snapshots },
    ],
    now,
  );

  return {
    bytes,
    filename: `bodylab-reexport-${localDayKey(now)}.bodylab`,
    receipt,
  };
}

// ── Minimal stored ZIP writer (no dependency) ──────────────────────────────

interface ZipEntry {
  name: string;
  value: unknown;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of data) {
    const entry = CRC_TABLE[(c ^ byte) & 0xff];
    c = (entry === undefined ? 0 : entry) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosStamp(at: Date): { time: number; date: number } {
  const year = at.getUTCFullYear();
  const clamped = Math.min(2107, Math.max(1980, year));
  const time =
    (at.getUTCHours() << 11) |
    (at.getUTCMinutes() << 5) |
    (Math.floor(at.getUTCSeconds() / 2) & 0x1f);
  const date =
    ((clamped - 1980) << 9) |
    ((at.getUTCMonth() + 1) << 5) |
    at.getUTCDate();
  return { time, date };
}

function zipStored(entries: ZipEntry[], at: Date): Uint8Array {
  const encoder = new TextEncoder();
  const files = entries.map((entry) => {
    const name = encoder.encode(entry.name);
    const data = encoder.encode(`${JSON.stringify(entry.value, null, 2)}\n`);
    return { name, data, crc: crc32(data) };
  });

  const localSize = files.reduce(
    (sum, file) => sum + 30 + file.name.length + file.data.length,
    0,
  );
  const centralSize = files.reduce(
    (sum, file) => sum + 46 + file.name.length,
    0,
  );
  const bytes = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(bytes.buffer);
  const { time, date } = dosStamp(at);
  let cursor = 0;
  const offsets: number[] = [];

  for (const file of files) {
    offsets.push(cursor);
    view.setUint32(cursor, 0x04034b50, true);
    view.setUint16(cursor + 4, 20, true);
    view.setUint16(cursor + 6, 0, true);
    view.setUint16(cursor + 8, 0, true); // stored
    view.setUint16(cursor + 10, time, true);
    view.setUint16(cursor + 12, date, true);
    view.setUint32(cursor + 14, file.crc, true);
    view.setUint32(cursor + 18, file.data.length, true);
    view.setUint32(cursor + 22, file.data.length, true);
    view.setUint16(cursor + 26, file.name.length, true);
    view.setUint16(cursor + 28, 0, true);
    bytes.set(file.name, cursor + 30);
    bytes.set(file.data, cursor + 30 + file.name.length);
    cursor += 30 + file.name.length + file.data.length;
  }

  const centralStart = cursor;
  files.forEach((file, index) => {
    view.setUint32(cursor, 0x02014b50, true);
    view.setUint16(cursor + 4, 20, true);
    view.setUint16(cursor + 6, 20, true);
    view.setUint16(cursor + 8, 0, true);
    view.setUint16(cursor + 10, 0, true); // stored
    view.setUint16(cursor + 12, time, true);
    view.setUint16(cursor + 14, date, true);
    view.setUint32(cursor + 16, file.crc, true);
    view.setUint32(cursor + 20, file.data.length, true);
    view.setUint32(cursor + 24, file.data.length, true);
    view.setUint16(cursor + 28, file.name.length, true);
    view.setUint16(cursor + 30, 0, true);
    view.setUint16(cursor + 32, 0, true);
    view.setUint16(cursor + 34, 0, true);
    view.setUint16(cursor + 36, 0, true);
    view.setUint32(cursor + 38, 0, true);
    view.setUint32(cursor + 42, offsets[index] ?? 0, true);
    bytes.set(file.name, cursor + 46);
    cursor += 46 + file.name.length;
  });

  view.setUint32(cursor, 0x06054b50, true);
  view.setUint16(cursor + 4, 0, true);
  view.setUint16(cursor + 6, 0, true);
  view.setUint16(cursor + 8, files.length, true);
  view.setUint16(cursor + 10, files.length, true);
  view.setUint32(cursor + 12, cursor - centralStart, true);
  view.setUint32(cursor + 16, centralStart, true);
  view.setUint16(cursor + 20, 0, true);
  return bytes;
}

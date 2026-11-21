/**
 * Read-only access to the BodyLab snapshots preserved in the private archive.
 *
 * `meta/bodylab-private-archive` keeps the original `BodySnapshot` rows
 * (see `bodylab/apps/web/src/lib/types.ts` and `createSnapshot` in BodyLab's
 * store): every snapshot freezes the measurements list that existed when it was
 * taken, plus body parameters, reference profile and assessment.
 *
 * This module never recalculates the assessment and never infers a side, an
 * anatomical landmark or a unit. It only surfaces what the archive already
 * contains, so Progreso can compare two snapshots honestly.
 */

export interface ArchivedSnapshotMeasurement {
  type: string;
  value: number;
  unit: string;
  method: string;
  /** When the measurement itself was taken; falls back to the snapshot timestamp. */
  timestamp: string;
  notes: string;
}

export interface ArchivedSnapshot {
  id: string;
  profileId: string;
  timestamp: string;
  notes: string;
  measurements: ArchivedSnapshotMeasurement[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

/**
 * Accepts the raw archive rows and returns the usable snapshots, newest first.
 *
 * A row is discarded when it lacks a usable `id`, `profileId` or `timestamp`,
 * when `measurements` is not an array, or when it carries a non-finite measure:
 * a snapshot whose numbers are corrupt cannot be compared. Individual
 * measurement entries with a missing type/unit or a non-numeric value are
 * dropped, and the rest of the snapshot is kept.
 */
export function readArchivedSnapshots(
  records: readonly Record<string, unknown>[],
): ArchivedSnapshot[] {
  return records
    .flatMap((record) => {
      const { id, profileId, timestamp, measurements, notes } = record;
      if (
        typeof id !== "string" ||
        !id ||
        typeof profileId !== "string" ||
        !profileId ||
        !validTimestamp(timestamp) ||
        !Array.isArray(measurements)
      )
        return [];

      const parsed: ArchivedSnapshotMeasurement[] = [];
      for (const entry of measurements) {
        if (!isRecord(entry)) continue;
        const { type, value, unit, method, timestamp: measuredAt, notes: entryNotes } = entry;
        if (typeof value === "number" && !Number.isFinite(value)) return [];
        if (typeof type !== "string" || !type) continue;
        if (typeof value !== "number" || !Number.isFinite(value)) continue;
        if (typeof unit !== "string" || !unit) continue;
        parsed.push({
          type,
          value,
          unit,
          method: typeof method === "string" ? method : "",
          timestamp: validTimestamp(measuredAt) ? measuredAt : timestamp,
          notes: typeof entryNotes === "string" ? entryNotes : "",
        });
      }

      return [
        {
          id,
          profileId,
          timestamp,
          notes: typeof notes === "string" ? notes : "",
          measurements: parsed,
        },
      ];
    })
    .sort(
      (a, b) =>
        Date.parse(b.timestamp) - Date.parse(a.timestamp) || a.id.localeCompare(b.id),
    );
}

export interface SnapshotComparisonValue {
  snapshotId: string;
  snapshotTimestamp: string;
  measuredAt: string;
  value: number;
  unit: string;
  method: string;
}

export type SnapshotComparisonReason =
  | "compared"
  | "missing-first-value"
  | "missing-second-value"
  | "unit-mismatch"
  | "method-mismatch";

export interface SnapshotComparisonRow {
  type: string;
  from: SnapshotComparisonValue | null;
  to: SnapshotComparisonValue | null;
  /** `to.value - from.value`, or null when the two values are not comparable. */
  delta: number | null;
  /** Unit of the delta; null unless both sides share it. */
  unit: string | null;
  reason: SnapshotComparisonReason;
}

export interface SnapshotComparison {
  from: { id: string; timestamp: string; notes: string };
  to: { id: string; timestamp: string; notes: string };
  rows: SnapshotComparisonRow[];
}

/** Latest valid measurement of each type, keeping the snapshot's own order. */
function latestByType(
  snapshot: ArchivedSnapshot,
): Map<string, ArchivedSnapshotMeasurement> {
  const latest = new Map<string, ArchivedSnapshotMeasurement>();
  for (const measurement of snapshot.measurements) {
    const previous = latest.get(measurement.type);
    if (
      !previous ||
      Date.parse(measurement.timestamp) >= Date.parse(previous.timestamp)
    )
      latest.set(measurement.type, measurement);
  }
  return latest;
}

function side(
  snapshot: ArchivedSnapshot,
  measurement: ArchivedSnapshotMeasurement,
): SnapshotComparisonValue {
  return {
    snapshotId: snapshot.id,
    snapshotTimestamp: snapshot.timestamp,
    measuredAt: measurement.timestamp,
    value: measurement.value,
    unit: measurement.unit,
    method: measurement.method,
  };
}

/**
 * Compares two archived snapshots row by row.
 *
 * A delta is produced only when both snapshots carry the same measurement type
 * with the same unit and the same non-empty method; otherwise the original
 * values stay visible and `delta` is null. Both sides keep their own dates and
 * numbers, and neither input is modified.
 *
 * Rows follow first appearance: the order of `from`'s measurements, then any
 * type that only appears in `to`.
 */
export function compareArchivedSnapshots(
  from: ArchivedSnapshot,
  to: ArchivedSnapshot,
): SnapshotComparison {
  const fromMeasurements = latestByType(from);
  const toMeasurements = latestByType(to);
  const types = [
    ...fromMeasurements.keys(),
    ...[...toMeasurements.keys()].filter((type) => !fromMeasurements.has(type)),
  ];

  const rows = types.map((type): SnapshotComparisonRow => {
    const first = fromMeasurements.get(type);
    const second = toMeasurements.get(type);
    const firstValue = first ? side(from, first) : null;
    const secondValue = second ? side(to, second) : null;
    let reason: SnapshotComparisonReason = "compared";
    if (!firstValue) reason = "missing-first-value";
    else if (!secondValue) reason = "missing-second-value";
    else if (firstValue.unit !== secondValue.unit) reason = "unit-mismatch";
    else if (
      !firstValue.method.trim() ||
      !secondValue.method.trim() ||
      firstValue.method !== secondValue.method
    )
      reason = "method-mismatch";

    let delta: number | null = null;
    let unit: string | null = null;
    if (reason === "compared" && firstValue && secondValue) {
      delta = secondValue.value - firstValue.value;
      unit = secondValue.unit;
    }
    return { type, from: firstValue, to: secondValue, delta, unit, reason };
  });

  return {
    from: { id: from.id, timestamp: from.timestamp, notes: from.notes },
    to: { id: to.id, timestamp: to.timestamp, notes: to.notes },
    rows,
  };
}

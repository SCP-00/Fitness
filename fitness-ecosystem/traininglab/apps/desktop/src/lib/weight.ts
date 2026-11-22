import { MEASUREMENT_RANGES } from "@fitness/bodylab-measurements";
import { localDayKey, localDayStart, todayKey } from "./day";
import { toKg } from "./units";

/**
 * A body weight the app owns. `day` is the chosen local day, not an instant:
 * the archive's save timestamp is not the day the owner stepped on the scale.
 * `sourceId` keeps the archived row this one came from, if any.
 */
export interface WeightMeasurement {
  id: string;
  day: string;
  kg: number;
  sourceId?: string;
}

export function isWeightMeasurement(
  value: unknown,
): value is WeightMeasurement {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<WeightMeasurement>;
  const { min, max } = MEASUREMENT_RANGES.weight;
  return (
    typeof row.id === "string" &&
    row.id.length > 0 &&
    typeof row.day === "string" &&
    localDayStart(row.day) !== null &&
    typeof row.kg === "number" &&
    Number.isFinite(row.kg) &&
    row.kg >= min &&
    row.kg <= max &&
    (row.sourceId === undefined ||
      (typeof row.sourceId === "string" && row.sourceId.length > 0))
  );
}

export interface ArchivedWeightCandidate {
  id: string;
  sourceId: string;
  day: string;
  kg: number;
  originalValue: number;
  originalUnit: "kg" | "lb" | "lbs";
  /** BodyLab stores save time, not the date chosen during the measurement flow. */
  archivedTimestamp: string;
}

/**
 * Reads `weight` rows from the private BodyLab archive without changing them.
 * A weight has no anatomical landmark, so `method` is deliberately not a filter.
 * The lb -> kg conversion is done once, with the exact factor, and never rounded;
 * `formatWeight` is the only place where presentation rounding happens.
 *
 * `now` is injectable so a test can pin "today" and drop future rows.
 */
export function archivedWeightCandidates(
  records: readonly Record<string, unknown>[],
  now: Date = new Date(),
): ArchivedWeightCandidate[] {
  const latestDay = todayKey(now);
  return records.flatMap((record) => {
    if (
      record.type !== "weight" ||
      (record.unit !== "kg" && record.unit !== "lb" && record.unit !== "lbs") ||
      typeof record.id !== "string" ||
      record.id.length === 0 ||
      typeof record.value !== "number" ||
      !Number.isFinite(record.value) ||
      typeof record.timestamp !== "string"
    )
      return [];
    const day = localDayKey(record.timestamp);
    if (!day || localDayStart(day) === null || day > latestDay) return [];
    const kg = toKg(record.value, record.unit === "lbs" ? "lb" : record.unit);
    if (!isWeightMeasurement({ id: record.id, day, kg })) return [];
    return [
      {
        id: record.id,
        sourceId: record.id,
        day,
        kg,
        originalValue: record.value,
        originalUnit: record.unit,
        archivedTimestamp: record.timestamp,
      },
    ];
  });
}

/**
 * Write-side idempotency: replacing by id keeps the row's position. An edit that
 * omits `sourceId` inherits the previous provenance; an explicit one wins.
 * Invalid input is ignored and the arrays are never mutated.
 */
export function upsertWeightMeasurement(
  rows: readonly WeightMeasurement[],
  row: WeightMeasurement,
): WeightMeasurement[] {
  if (!isWeightMeasurement(row)) return [...rows];
  const index = rows.findIndex((existing) => existing.id === row.id);
  if (index === -1) return [...rows, { ...row }];
  const previous = rows[index];
  const replacement =
    row.sourceId === undefined && previous.sourceId !== undefined
      ? { ...row, sourceId: previous.sourceId }
      : { ...row };
  return rows.map((existing, i) => (i === index ? replacement : existing));
}

/**
 * Copy-side idempotency: a local row always beats an incoming one with the same
 * id, so a correction survives a re-import. First valid incoming row wins for a
 * repeated id. Invalid incoming rows are dropped without affecting the rest.
 */
export function importWeightMeasurements(
  local: readonly WeightMeasurement[],
  incoming: readonly WeightMeasurement[],
): WeightMeasurement[] {
  const merged = local.map((row) => ({ ...row }));
  const seen = new Set(merged.map((row) => row.id));
  for (const row of incoming) {
    if (!isWeightMeasurement(row) || seen.has(row.id)) continue;
    seen.add(row.id);
    merged.push({ ...row });
  }
  return merged;
}

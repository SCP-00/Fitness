/**
 * Read-only access to BodyLab max-effort rows preserved in the private archive.
 *
 * BodyLab's `MaxEffort` (`bodylab/apps/web/src/lib/types.ts`) stores one summary
 * per exercise: the best logged weight, reps and Epley e1RM already computed by
 * BodyLab, the timestamp of the set that produced the summary and the number of
 * sets logged for that exercise. The archive keys these rows by `exerciseId`
 * (`BODYLAB_ARCHIVE_KEYS.maxEfforts`), so the exercise identity is that raw id:
 * no trimming, renaming, recoding or exercise-catalog lookup is performed.
 *
 * The link payload's `personalRecords` is a derived view of this link; it is not
 * the original record and is never read or merged here. This module surfaces
 * only the archived fields, unchanged, for a later UI integration.
 */

export interface ArchivedMaxEffort {
  exerciseId: string;
  bestWeight?: number;
  bestReps?: number;
  bestEst1RM?: number;
  achievedAt: string;
  setCount: number;
}

type OptionalNumber = { present: false } | { present: true; value: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function finiteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** `undefined` means absent; any other non-finite value rejects the row. */
function readOptionalNumber(value: unknown): OptionalNumber | null {
  if (value === undefined) return { present: false };
  if (!finiteNumber(value)) return null;
  return { present: true, value };
}

/**
 * Reads raw `maxEfforts` archive rows into preserved efforts, in archive order.
 *
 * A row is dropped independently when it lacks a non-blank string `exerciseId`,
 * a parsable `achievedAt` timestamp or a finite `setCount`, or when an optional
 * numeric field is present but not finite. Dropping a row never affects the
 * others. Values are copied verbatim: no rounding, coercion, defaulting (absent
 * optional fields stay absent) and no 1RM derivation.
 *
 * Canonical archives have one row per `exerciseId`. If duplicates appear, the
 * first valid row wins and every later valid row with that same raw id is
 * discarded. An invalid row does not reserve an id, so a later valid row may
 * still be kept.
 */
export function readArchivedMaxEfforts(
  records: readonly Record<string, unknown>[],
): ArchivedMaxEffort[] {
  const seen = new Set<string>();
  const efforts: ArchivedMaxEffort[] = [];

  for (const record of records) {
    if (!isRecord(record)) continue;

    const { exerciseId, bestWeight, bestReps, bestEst1RM, achievedAt, setCount } =
      record;
    if (typeof exerciseId !== "string" || !exerciseId.trim()) continue;
    if (!validTimestamp(achievedAt)) continue;
    if (!finiteNumber(setCount)) continue;

    const weight = readOptionalNumber(bestWeight);
    const reps = readOptionalNumber(bestReps);
    const estimate = readOptionalNumber(bestEst1RM);
    if (weight === null || reps === null || estimate === null) continue;
    if (seen.has(exerciseId)) continue;
    seen.add(exerciseId);

    efforts.push({
      exerciseId,
      achievedAt,
      setCount,
      ...(weight.present ? { bestWeight: weight.value } : {}),
      ...(reps.present ? { bestReps: reps.value } : {}),
      ...(estimate.present ? { bestEst1RM: estimate.value } : {}),
    });
  }

  return efforts;
}

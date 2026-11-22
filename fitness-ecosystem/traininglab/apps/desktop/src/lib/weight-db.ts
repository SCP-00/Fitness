import { openDB } from "./db";
import {
  importWeightMeasurements,
  isWeightMeasurement,
  upsertWeightMeasurement,
  type WeightMeasurement,
} from "./weight";

export const WEIGHT_MEASUREMENTS_KEY = "private-weight-measurements";

function readRows(value: unknown): WeightMeasurement[] {
  return Array.isArray(value) ? value.filter(isWeightMeasurement) : [];
}

export async function loadWeightMeasurements(): Promise<WeightMeasurement[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction("meta")
      .objectStore("meta")
      .get(WEIGHT_MEASUREMENTS_KEY);
    request.onsuccess = () => resolve(readRows(request.result?.value));
    request.onerror = () => reject(request.error);
  });
}

async function updateWeight(
  update: (rows: WeightMeasurement[]) => WeightMeasurement[],
): Promise<WeightMeasurement[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("meta", "readwrite");
    const store = transaction.objectStore("meta");
    const request = store.get(WEIGHT_MEASUREMENTS_KEY);
    let rows: WeightMeasurement[];
    let failure: unknown;
    request.onsuccess = () => {
      try {
        const value: unknown = request.result?.value ?? [];
        if (!Array.isArray(value) || !value.every(isWeightMeasurement)) {
          throw new Error("Invalid local weight data");
        }
        rows = update(value);
        store.put({ id: WEIGHT_MEASUREMENTS_KEY, value: rows });
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(rows);
    transaction.onabort = () => reject(failure ?? transaction.error);
  });
}

export function saveWeightMeasurement(
  row: WeightMeasurement,
): Promise<WeightMeasurement[]> {
  if (!isWeightMeasurement(row))
    return Promise.reject(new Error("Invalid weight measurement"));
  return updateWeight((rows) => upsertWeightMeasurement(rows, row));
}

/** Rechecks identity inside the write transaction; a local correction wins. */
export function importWeightMeasurement(
  row: WeightMeasurement,
): Promise<WeightMeasurement[]> {
  if (!isWeightMeasurement(row))
    return Promise.reject(new Error("Invalid weight measurement"));
  return updateWeight((rows) => importWeightMeasurements(rows, [row]));
}

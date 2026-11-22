/**
 * Geometry for the compact measurement trend charts.
 *
 * Pure and presentation-only: the values handed in are already converted to the
 * unit the screen shows, and nothing here writes to storage. Keeping the maths
 * separate makes the chart reusable for weight and waist without a second
 * scale, and keeps the SVG free of layout decisions.
 *
 * @module features/stats/measurement-trend
 */

export const TREND_VIEW = {
  width: 320,
  height: 200,
  left: 50,
  right: 302,
  top: 28,
  bottom: 168,
} as const;

export interface TrendPoint<T> {
  row: T;
  value: number;
  x: number;
  y: number;
}

export interface TrendTick {
  value: number;
  y: number;
}

export interface TrendGeometry<T> {
  points: TrendPoint<T>[];
  ticks: TrendTick[];
  min: number;
  max: number;
}

/**
 * Map rows to SVG coordinates with a small padding so a flat series still has
 * a visible band. Rows with a non-finite value are skipped; the caller has
 * already validated the stored number, but a partial read must not throw.
 */
export function measurementTrendGeometry<T>(
  rows: readonly T[],
  valueOf: (row: T) => number,
): TrendGeometry<T> {
  const values = rows.map(valueOf).filter((value) => Number.isFinite(value));
  if (values.length === 0) {
    return { points: [], ticks: [], min: 0, max: 0 };
  }

  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < Number.EPSILON) {
    const pad = Math.max(Math.abs(max) * 0.05, 0.5);
    min -= pad;
    max += pad;
  } else {
    const pad = (max - min) * 0.15;
    min -= pad;
    max += pad;
  }
  const span = max - min;
  const yFor = (value: number) =>
    TREND_VIEW.bottom - ((value - min) / span) * (TREND_VIEW.bottom - TREND_VIEW.top);
  const xFor = (index: number, count: number) =>
    count === 1
      ? (TREND_VIEW.left + TREND_VIEW.right) / 2
      : TREND_VIEW.left +
        (index * (TREND_VIEW.right - TREND_VIEW.left)) / (count - 1);

  const points: TrendPoint<T>[] = [];
  rows.forEach((row, index) => {
    const value = valueOf(row);
    if (!Number.isFinite(value)) return;
    points.push({ row, value, x: xFor(index, rows.length), y: yFor(value) });
  });

  const ticks = [0, 0.5, 1].map((fraction) => ({
    value: min + fraction * span,
    y: TREND_VIEW.bottom - fraction * (TREND_VIEW.bottom - TREND_VIEW.top),
  }));
  return { points, ticks, min, max };
}

/** Signed presentation of a delta; zero loses the sign. */
export function signedDelta(
  value: number,
  format: (value: number) => string,
  zero = "0",
): string {
  if (!Number.isFinite(value) || Math.abs(value) < Number.EPSILON) return zero;
  return `${value > 0 ? "+" : ""}${format(value)}`;
}

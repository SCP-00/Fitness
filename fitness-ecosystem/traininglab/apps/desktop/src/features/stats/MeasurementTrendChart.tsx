import { useId } from "react";
import {
  measurementTrendGeometry,
  signedDelta,
  TREND_VIEW,
} from "./measurement-trend";

/**
 * One chart contract for both owned measurement cards.
 *
 * Six things travel with every plotted value: date, unit, the value itself, the
 * other end of the comparison, the anatomical/measurement reference and the
 * method (plus the source id when the row came from BodyLab). The SVG is only
 * the visual layer; the table underneath is the accessible record and is what
 * the E2E contract reads.
 *
 * @module features/stats/MeasurementTrendChart
 */

export interface MeasurementChartRow {
  id: string;
  day: string;
  /** Already in the unit shown on screen (kg/lb for weight, cm/in for waist). */
  value: number;
  unit: string;
  reference: string;
  method: string;
  sourceId?: string;
}

export function MeasurementTrendChart({
  title,
  unit,
  rows,
  note,
  es,
  testId = "measurement-trend",
}: {
  title: string;
  unit: string;
  rows: readonly MeasurementChartRow[];
  note: string;
  es: boolean;
  testId?: string;
}) {
  const headingId = useId();
  const format = new Intl.NumberFormat(es ? "es" : "en", {
    maximumFractionDigits: 2,
  });
  const geometry = measurementTrendGeometry(rows, (row) => row.value);
  const first = rows[0];
  const last = rows.at(-1);
  const ariaLabel =
    rows.length === 0
      ? title
      : `${title}: ${rows
          .map(
            (row) =>
              `${row.day}, ${format.format(row.value)} ${unit}, ${row.reference}, ${row.method}`,
          )
          .join("; ")}`;

  return (
    <section
      className="flex flex-col gap-3"
      aria-labelledby={headingId}
      data-testid={testId}
    >
      <h3 id={headingId}>
        {es ? "Evolución comparable" : "Comparable trend"}
      </h3>
      {first && last && (
        <p className="text-sm text-[var(--tl-text-muted)]">
          {title} · {first.day} → {last.day} ·{" "}
          {es ? "eje Y en" : "Y axis in"} {unit}
        </p>
      )}
      <svg
        className="w-full self-center"
        style={{ maxWidth: 512 }}
        viewBox={`0 0 ${TREND_VIEW.width} ${TREND_VIEW.height}`}
        role="img"
        aria-label={ariaLabel}
      >
        <line
          x1={TREND_VIEW.left}
          y1={TREND_VIEW.top}
          x2={TREND_VIEW.left}
          y2={TREND_VIEW.bottom}
          stroke="var(--tl-border)"
        />
        <line
          x1={TREND_VIEW.left}
          y1={TREND_VIEW.bottom}
          x2={TREND_VIEW.right}
          y2={TREND_VIEW.bottom}
          stroke="var(--tl-border)"
        />
        {geometry.ticks.map((tick) => (
          <g key={tick.y}>
            <line
              x1={TREND_VIEW.left}
              y1={tick.y}
              x2={TREND_VIEW.right}
              y2={tick.y}
              stroke="var(--tl-border)"
              strokeDasharray="4 6"
            />
            <text
              x={TREND_VIEW.left - 6}
              y={tick.y + 4}
              textAnchor="end"
              fill="var(--tl-text-muted)"
              fontSize="10"
            >
              {format.format(tick.value)}
            </text>
          </g>
        ))}
        {geometry.points.length > 1 && (
          <polyline
            points={geometry.points
              .map((point) => `${point.x},${point.y}`)
              .join(" ")}
            fill="none"
            stroke="var(--tl-accent)"
            strokeWidth="2"
          />
        )}
        {geometry.points.map((point) => (
          <circle
            key={point.row.id}
            cx={point.x}
            cy={point.y}
            r="4"
            fill="var(--tl-accent)"
          />
        ))}
        {first && geometry.points[0] && (
          <text
            x={geometry.points[0].x}
            y={TREND_VIEW.height - 12}
            textAnchor="middle"
            fill="var(--tl-text-muted)"
            fontSize="10"
          >
            {first.day.slice(5)}
          </text>
        )}
        {last && geometry.points.at(-1) && rows.length > 1 && (
          <text
            x={geometry.points.at(-1)!.x}
            y={TREND_VIEW.height - 12}
            textAnchor="middle"
            fill="var(--tl-text-muted)"
            fontSize="10"
          >
            {last.day.slice(5)}
          </text>
        )}
      </svg>
      <table className="w-full table-fixed text-sm">
        <caption className="text-left text-xs text-[var(--tl-text-muted)]">
          {es
            ? "Datos de la gráfica · alternativa textual"
            : "Chart data · text alternative"}
        </caption>
        <thead>
          <tr>
            <th scope="col" className="text-left">
              {es ? "Fecha" : "Date"}
            </th>
            <th scope="col" className="text-left">
              {es ? `Valor (${unit})` : `Value (${unit})`}
            </th>
            <th scope="col" className="text-left">
              {es ? "Referencia" : "Reference"}
            </th>
            <th scope="col" className="text-left">
              {es ? "Método" : "Method"}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="text-left font-normal">
                <time dateTime={row.day}>{row.day}</time>
              </th>
              <td>{format.format(row.value)}</td>
              <td className="break-words">{row.reference}</td>
              <td className="break-all">
                {row.method}
                {row.sourceId ? ` · ${row.sourceId}` : ""}
              </td>
            </tr>
          ))}
          {first && last && (
            <tr>
              <th scope="row" className="text-left font-normal">
                {es ? "Ambos valores" : "Both values"}
              </th>
              <td colSpan={3}>
                {format.format(first.value)} → {format.format(last.value)}
              </td>
            </tr>
          )}
          {first && last && rows.length > 1 && (
            <tr>
              <th scope="row" className="text-left font-normal">
                {es ? "Cambio" : "Change"}
              </th>
              <td colSpan={3}>
                {signedDelta(last.value - first.value, (value) =>
                  format.format(value),
                )}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="text-sm">{note}</p>
    </section>
  );
}

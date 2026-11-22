import { useEffect, useMemo, useState, type FormEvent } from "react";
import { MEASUREMENT_RANGES } from "@fitness/bodylab-measurements";
import { localDayStart, todayKey } from "../../lib/day";
import { getLanguage } from "../../lib/i18n";
import { parseNumberInput } from "../../lib/parse-num";
import { schedulePrivateAutobackup } from "../../lib/private-autobackup";
import { fromKg, toKg, type WeightUnit } from "../../lib/units";
import { uid } from "../../lib/uid";
import { loadBodyLabArchive } from "../../lib/bodylab-migration-db";
import {
  archivedWeightCandidates,
  isWeightMeasurement,
  type ArchivedWeightCandidate,
  type WeightMeasurement,
} from "../../lib/weight";
import {
  importWeightMeasurement,
  loadWeightMeasurements,
  saveWeightMeasurement,
} from "../../lib/weight-db";
import {
  MeasurementTrendChart,
  type MeasurementChartRow,
} from "./MeasurementTrendChart";
import { WeightProtocolHint } from "./WeightProtocolHint";

export function WeightCard({
  firstDay,
  unit,
}: {
  firstDay: string;
  unit: WeightUnit;
}) {
  const es = getLanguage() === "es";
  const [rows, setRows] = useState<WeightMeasurement[] | null>(null);
  const [archived, setArchived] = useState<ArchivedWeightCandidate[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [day, setDay] = useState(todayKey);
  const [input, setInput] = useState("");
  const [candidateInput, setCandidateInput] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const today = todayKey();
  const { min, max } = MEASUREMENT_RANGES.weight;
  const history = useMemo(
    () =>
      (rows ?? [])
        .filter((row) => row.day >= firstDay && row.day <= today)
        .sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id)),
    [rows, firstDay, today],
  );
  const latest = history.at(-1);
  const first = history[0];
  const format = new Intl.NumberFormat(es ? "es" : "en", {
    maximumFractionDigits: 2,
  });
  const available = archived.filter(
    (item) => !rows?.some((row) => row.id === item.id),
  );
  const archivedById = new Map(archived.map((item) => [item.id, item]));
  const chartRows: MeasurementChartRow[] = history.map((row) => {
    const source = row.sourceId ? archivedById.get(row.sourceId) : undefined;
    return {
      id: row.id,
      day: row.day,
      value: fromKg(row.kg, unit),
      unit,
      reference: source
        ? `${es ? "Registro original" : "Original record"} · ${source.originalUnit}`
        : es
          ? "Báscula / peso corporal"
          : "Scale / body weight",
      method: source ? "BodyLab · manual" : "Manual",
      sourceId: row.sourceId,
    };
  });
  const trendNote =
    history.length > 1
      ? es
        ? "Se comparan pesos del mismo periodo. Se guardan en kg; cambiar la unidad de pantalla no altera la comparación."
        : "Weights in the same period are compared. Storage is kg; changing the display unit does not alter the comparison."
      : es
        ? "Una sola lectura: todavía no hay comparación. Registra otro peso en el mismo periodo para ver la evolución."
        : "One reading only: no comparison yet. Log another weight in the same period to see the trend.";

  useEffect(() => {
    let active = true;
    void Promise.all([loadWeightMeasurements(), loadBodyLabArchive()]).then(
      ([result, archive]) => {
        if (!active) return;
        setRows(result);
        setArchived(archivedWeightCandidates(archive?.data.measurements ?? []));
      },
      () => {
        if (active)
          setError(
            es
              ? "No se pudo leer el historial de peso."
              : "Could not read weight history.",
          );
      },
    );
    return () => {
      active = false;
    };
  }, [es]);

  function clearForm() {
    setEditing(null);
    setSourceId("");
    setInput("");
    setCandidateInput("");
    setDay(today);
  }

  function chooseArchived(id: string) {
    const source = archived.find((row) => row.id === id);
    setSourceId(id);
    setEditing(null);
    setError("");
    setStatus("");
    if (!source) {
      setInput("");
      setCandidateInput("");
      return;
    }
    const displayed = format.format(fromKg(source.kg, unit));
    setDay(source.day);
    setInput(displayed);
    setCandidateInput(displayed);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || rows === null) return;
    const source = sourceId
      ? archived.find((row) => row.id === sourceId)
      : undefined;
    const parsed = parseNumberInput(input);
    const kg =
      source && input === candidateInput
        ? source.kg
        : parsed === null
          ? Number.NaN
          : toKg(parsed, unit);
    const row: WeightMeasurement = {
      id: editing ?? source?.id ?? uid(),
      day,
      kg,
      ...(source ? { sourceId: source.sourceId } : {}),
    };
    setStatus("");
    if (
      !isWeightMeasurement(row) ||
      !day ||
      localDayStart(day) === null ||
      day > today
    ) {
      setError(
        es
          ? `Indica una fecha válida y un peso de ${min} a ${max} kg.`
          : `Enter a valid date and a weight from ${min} to ${max} kg.`,
      );
      return;
    }
    setError("");
    setBusy(true);
    try {
      const next =
        source && !editing
          ? await importWeightMeasurement(row)
          : await saveWeightMeasurement(row);
      setRows(next);
      void schedulePrivateAutobackup();
      setStatus(
        source
          ? es
            ? "Peso de BodyLab incorporado."
            : "BodyLab weight added."
          : es
            ? "Peso guardado."
            : "Weight saved.",
      );
      clearForm();
    } catch {
      setError(
        es
          ? "No se pudo guardar. Puedes reintentar."
          : "Could not save. You can retry.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="weight-title">
      <div className="card-head">
        <div>
          <h2 id="weight-title">{es ? "Peso corporal" : "Body weight"}</h2>
          <span>
            {es
              ? "Tu historial, sin estimar composición corporal."
              : "Your history, without estimating body composition."}
          </span>
        </div>
      </div>
      <div className="card-body flex flex-col gap-3">
        {available.length > 0 && (
          <div className="flex flex-col gap-3">
            <h3>
              {es ? "Pesos guardados en BodyLab" : "Weights saved in BodyLab"}
            </h3>
            <p>
              {es
                ? "BodyLab guardó la hora de registro, no el día elegido en la sesión. Revisa o cambia la fecha antes de incorporar el peso."
                : "BodyLab saved the entry time, not the day chosen in its measurement flow. Review or change the date before adding the weight."}
            </p>
            <label className="field">
              {es ? "Registro de BodyLab" : "BodyLab record"}
              <select
                value={sourceId}
                disabled={busy}
                onChange={(event) => chooseArchived(event.target.value)}
              >
                <option value="">
                  {es ? "Selecciona un peso" : "Select a weight"}
                </option>
                {available.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.day} · {format.format(row.originalValue)}{" "}
                    {row.originalUnit} · {row.id}
                  </option>
                ))}
              </select>
            </label>
            {sourceId && (
              <p className="text-sm text-[var(--tl-text-muted)]">
                {es
                  ? "Fecha y hora originales guardadas:"
                  : "Original saved date and time:"}{" "}
                {archived.find((row) => row.id === sourceId)?.archivedTimestamp}
              </p>
            )}
          </div>
        )}
        <form
          className="flex flex-col gap-3"
          data-testid="measurement-form"
          onSubmit={(event) => void submit(event)}
        >
          <div className="row-wrap">
            <label className="field">
              {es ? "Fecha" : "Date"}
              <input
                type="date"
                max={today}
                value={day}
                required
                disabled={busy}
                onChange={(event) => setDay(event.target.value)}
              />
            </label>
            <label className="field">
              {es ? `Peso (${unit})` : `Weight (${unit})`}
              <input
                inputMode="decimal"
                value={input}
                required
                disabled={busy}
                onChange={(event) => setInput(event.target.value)}
              />
            </label>
          </div>
          <p className="text-sm text-[var(--tl-text-muted)]">
            {es
              ? `Rango admitido: ${min}–${max} kg. Se guarda en kg; la unidad del archivo original se conserva.`
              : `Accepted range: ${min}–${max} kg. Stored in kg; the original archive unit is preserved.`}
          </p>
          <div className="row-wrap">
            <button
              className="btn btn-primary"
              disabled={rows === null || busy}
            >
              {editing
                ? es
                  ? "Guardar corrección"
                  : "Save correction"
                : sourceId
                  ? es
                    ? "Incorporar peso"
                    : "Add weight"
                  : es
                    ? "Guardar peso"
                    : "Save weight"}
            </button>
            {(editing || sourceId) && (
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={clearForm}
              >
                {es ? "Cancelar" : "Cancel"}
              </button>
            )}
          </div>
        </form>
        {error && <p role="alert">{error}</p>}
        {status && <p role="status">{status}</p>}
        <div data-testid="measurement-guide">
          <WeightProtocolHint es={es} />
        </div>
        {chartRows.length > 0 && (
          <MeasurementTrendChart
            title={es ? "Peso corporal" : "Body weight"}
            unit={unit}
            rows={chartRows}
            note={trendNote}
            es={es}
          />
        )}
        {latest && (
          <p>
            {es ? "Último peso del periodo" : "Latest weight in period"} ·{" "}
            {format.format(fromKg(latest.kg, unit))} {unit}
          </p>
        )}
        {first && latest && first.id !== latest.id && (
          <p>
            {es ? "Cambio en el periodo" : "Change over the period"} ·{" "}
            {latest.kg > first.kg ? "+" : ""}
            {format.format(fromKg(latest.kg - first.kg, unit))} {unit}
          </p>
        )}
        {rows !== null && history.length === 0 && (
          <p>
            {es ? "Sin pesos en este periodo." : "No weights in this period."}
          </p>
        )}
        {history.length > 0 && (
          <ul aria-label={es ? "Historial de peso" : "Weight history"}>
            {[...history].reverse().map((row) => (
              <li key={row.id} className="row-wrap">
                <time dateTime={row.day}>{row.day}</time> ·{" "}
                {format.format(fromKg(row.kg, unit))} {unit}
                {row.sourceId && (
                  <span className="text-xs text-[var(--tl-text-muted)]">
                    {es ? "Desde BodyLab" : "From BodyLab"} · {row.sourceId}
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={() => {
                    setEditing(row.id);
                    setSourceId("");
                    setInput(String(fromKg(row.kg, unit)));
                    setCandidateInput("");
                    setDay(row.day);
                    setError("");
                    setStatus("");
                  }}
                >
                  {es ? "Corregir" : "Edit"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

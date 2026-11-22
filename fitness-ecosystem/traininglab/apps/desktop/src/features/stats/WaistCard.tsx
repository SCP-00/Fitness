import { useEffect, useState, type FormEvent } from "react";
import { MEASUREMENT_RANGES } from "@fitness/bodylab-measurements";
import { useStore } from "../../app/store";
import { todayKey } from "../../lib/day";
import { getLanguage } from "../../lib/i18n";
import { parseNumberInput } from "../../lib/parse-num";
import { schedulePrivateAutobackup } from "../../lib/private-autobackup";
import { uid } from "../../lib/uid";
import { loadBodyLabArchive } from "../../lib/bodylab-migration-db";
import {
  archivedWaistCandidates,
  comparableWaistHistory,
  isWaistMeasurement,
  type ArchivedWaistCandidate,
  type WaistMeasurement,
} from "../../lib/waist";
import {
  importWaistMeasurement,
  loadWaistMeasurements,
  saveWaistMeasurement,
} from "../../lib/waist-db";
import { MeasurementProtocolHint } from "./MeasurementProtocolHint";
import {
  MeasurementTrendChart,
  type MeasurementChartRow,
} from "./MeasurementTrendChart";

/** The app stores a length preference only through `settings.unit` (kg → cm, lb → in). */
type LengthUnit = "cm" | "in";
const CM_PER_IN = 2.54;
const displayedCm = (cm: number, unit: LengthUnit) =>
  unit === "in" ? cm / CM_PER_IN : cm;
const storedCm = (value: number, unit: LengthUnit) =>
  unit === "in" ? value * CM_PER_IN : value;

export function WaistCard({ firstDay }: { firstDay: string }) {
  const es = getLanguage() === "es";
  const { settings } = useStore();
  const unit: LengthUnit = settings?.unit === "lb" ? "in" : "cm";
  const [rows, setRows] = useState<WaistMeasurement[] | null>(null);
  const [archived, setArchived] = useState<ArchivedWaistCandidate[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [sourceLandmark, setSourceLandmark] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [landmark, setLandmark] =
    useState<WaistMeasurement["landmark"]>("navel");
  const [day, setDay] = useState(todayKey);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const today = todayKey();
  const history = comparableWaistHistory(rows ?? [], landmark, firstDay, today);
  const latest = history.at(-1);
  const first = history[0];
  const format = new Intl.NumberFormat(es ? "es" : "en", {
    maximumFractionDigits: 2,
  });
  const { min, max } = MEASUREMENT_RANGES.waist;
  const rangeText =
    unit === "cm"
      ? `${min}–${max} cm`
      : `${format.format(displayedCm(min, unit))}–${format.format(
          displayedCm(max, unit),
        )} in`;

  useEffect(() => {
    let active = true;
    void Promise.all([loadWaistMeasurements(), loadBodyLabArchive()]).then(
      ([result, archive]) => {
        if (active) {
          setRows(result);
          setArchived(
            archivedWaistCandidates(archive?.data.measurements ?? []),
          );
        }
      },
      () => {
        if (active)
          setError(
            es
              ? "No se pudieron leer las medidas."
              : "Could not load measurements.",
          );
      },
    );
    return () => {
      active = false;
    };
  }, [es]);

  function clearForm() {
    setEditing(null);
    setInput("");
    setDay(today);
  }

  async function importArchived() {
    const source = archived.find((row) => row.id === sourceId);
    if (
      !source ||
      (sourceLandmark !== "navel" && sourceLandmark !== "narrowest")
    )
      return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const next = await importWaistMeasurement({
        id: source.id,
        day: source.day,
        cm: source.cm,
        landmark: sourceLandmark,
      });
      setRows(next);
      void schedulePrivateAutobackup();
      const saved = next.find((row) => row.id === source.id);
      const matches =
        saved?.day === source.day &&
        saved.cm === source.cm &&
        saved.landmark === sourceLandmark;
      if (matches) setLandmark(sourceLandmark);
      setSourceId("");
      setSourceLandmark("");
      setStatus(
        matches
          ? es
            ? "Medida de BodyLab incorporada."
            : "BodyLab measurement added."
          : es
            ? "Ya existe una medida con este identificador; se conservó la anterior."
            : "A measurement with this ID already exists; the saved value was kept.",
      );
    } catch {
      setError(
        es
          ? "No se pudo incorporar la medida."
          : "Could not add the measurement.",
      );
    } finally {
      setBusy(false);
    }
  }

  const available = archived.filter(
    (item) => !rows?.some((row) => row.id === item.id),
  );
  const archivedIds = new Set(archived.map((row) => row.id));
  const reference =
    landmark === "navel"
      ? es
        ? "Ombligo"
        : "Navel"
      : es
        ? "Punto más estrecho"
        : "Narrowest point";
  const chartRows: MeasurementChartRow[] = history.map((row) => ({
    id: row.id,
    day: row.day,
    value: displayedCm(row.cm, unit),
    unit,
    reference,
    method: archivedIds.has(row.id) ? "BodyLab · manual · F3/Navy" : "Manual · F3/Navy",
    ...(archivedIds.has(row.id) ? { sourceId: row.id } : {}),
  }));
  const storageNote =
    unit === "in"
      ? es
        ? " Se guarda en cm; la conversión a in es solo de pantalla."
        : " Storage is cm; conversion to in is display-only."
      : "";
  const trendNote =
    history.length > 1
      ? es
        ? `Mismo punto (${reference.toLowerCase()}) y cinta no extensible: las lecturas son comparables.${storageNote}`
        : `Same landmark (${reference.toLowerCase()}) and a non-stretch tape: these readings are comparable.${storageNote}`
      : es
        ? `Una sola lectura en ${reference.toLowerCase()}: todavía no hay comparación. Repite el mismo punto para ver la evolución.${storageNote}`
        : `One reading at ${reference.toLowerCase()}: no comparison yet. Repeat the same landmark to see the trend.${storageNote}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || rows === null) return;
    const parsed = parseNumberInput(input);
    const row = {
      id: editing ?? uid(),
      cm: parsed === null ? Number.NaN : storedCm(parsed, unit),
      day,
      landmark,
    };
    setStatus("");
    if (!isWaistMeasurement(row) || day > today) {
      setError(
        es
          ? `Indica una fecha válida y un valor de ${rangeText}.`
          : `Enter a valid date and a value from ${rangeText}.`,
      );
      return;
    }
    setError("");
    setBusy(true);
    try {
      setRows(await saveWaistMeasurement(row));
      void schedulePrivateAutobackup();
      setStatus(es ? "Medida guardada." : "Measurement saved.");
      clearForm();
    } catch {
      setError(
        es
          ? "No se pudo guardar. Puedes reintentar."
          : "Could not save. You can try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="waist-title">
      <div className="card-head">
        <h2 id="waist-title">{es ? "Medir cintura" : "Measure waist"}</h2>
      </div>
      <div className="card-body flex flex-col gap-3">
        {available.length > 0 && (
          <div className="flex flex-col gap-3">
            <h3>{es ? "Medidas de BodyLab" : "BodyLab measurements"}</h3>
            <p>
              {es
                ? "El archivo no indica el punto de medición. Elige cada registro y confirma dónde mediste la cintura."
                : "The archive does not specify the landmark. Choose each record and confirm where you measured."}
            </p>
            <label className="field">
              {es ? "Registro de BodyLab" : "BodyLab record"}
              <select
                value={sourceId}
                disabled={busy}
                onChange={(event) => {
                  setSourceId(event.target.value);
                  setSourceLandmark("");
                }}
              >
                <option value="">
                  {es ? "Selecciona una medida" : "Select a measurement"}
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
              <>
                <label className="field">
                  {es
                    ? "¿Dónde tomaste esta medida?"
                    : "Where was this measurement taken?"}
                  <select
                    value={sourceLandmark}
                    disabled={busy}
                    onChange={(event) => setSourceLandmark(event.target.value)}
                  >
                    <option value="">
                      {es ? "Selecciona el punto" : "Select the landmark"}
                    </option>
                    <option value="navel">
                      {es ? "A la altura del ombligo" : "At the navel"}
                    </option>
                    <option value="narrowest">
                      {es
                        ? "Punto más estrecho del torso"
                        : "Narrowest point of the torso"}
                    </option>
                  </select>
                </label>
                <button
                  type="button"
                  className="btn"
                  disabled={busy || !sourceLandmark}
                  onClick={() => void importArchived()}
                >
                  {es ? "Incorporar medida" : "Add measurement"}
                </button>
              </>
            )}
          </div>
        )}
        <p>
          {es
            ? "De pie, con el abdomen relajado, coloca una cinta no extensible en horizontal y al final de una exhalación normal. Ajusta sin comprimir. Usa el mismo punto al repetir."
            : "Stand relaxed. Keep a non-stretch tape horizontal and take the reading at the end of a normal exhale. Keep it snug without compressing. Use the same landmark each time."}
        </p>
        <form
          className="flex flex-col gap-3"
          data-testid="measurement-form"
          onSubmit={(event) => void submit(event)}
        >
          <label className="field">
            {es ? "Punto de medición" : "Measurement landmark"}
            <select
              value={landmark}
              disabled={busy || editing !== null}
              onChange={(event) =>
                setLandmark(
                  event.target.value === "narrowest" ? "narrowest" : "navel",
                )
              }
            >
              <option value="navel">
                {es ? "A la altura del ombligo" : "At the navel"}
              </option>
              <option value="narrowest">
                {es
                  ? "Punto más estrecho del torso"
                  : "Narrowest point of the torso"}
              </option>
            </select>
          </label>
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
              {es ? `Perímetro (${unit})` : `Circumference (${unit})`}
              <input
                inputMode="decimal"
                value={input}
                required
                disabled={busy}
                onChange={(event) => setInput(event.target.value)}
              />
            </label>
          </div>
          <div className="row-wrap">
            <button
              className="btn btn-primary"
              disabled={rows === null || busy}
            >
              {editing
                ? es
                  ? "Guardar corrección"
                  : "Save correction"
                : es
                  ? "Guardar medida"
                  : "Save measurement"}
            </button>
            {editing && (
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
        <p role="status">{status}</p>
        <div data-testid="measurement-guide">
          <MeasurementProtocolHint id="waist" es={es} />
        </div>
        {chartRows.length > 0 && (
          <MeasurementTrendChart
            testId="waist-trend"
            title={es ? "Cintura" : "Waist"}
            unit={unit}
            rows={chartRows}
            note={trendNote}
            es={es}
          />
        )}
        {latest && (
          <p>
            {es ? "Última medida del periodo" : "Latest measurement in period"}{" "}
            · {format.format(displayedCm(latest.cm, unit))} {unit}
          </p>
        )}
        {first && latest && first.day !== latest.day && (
          <p>
            {es ? "Cambio en el periodo" : "Change over the period"} ·{" "}
            {latest.cm > first.cm ? "+" : ""}
            {format.format(displayedCm(latest.cm - first.cm, unit))} {unit}
          </p>
        )}
        {rows !== null && history.length === 0 && (
          <p>
            {es
              ? "Sin medidas de este punto en el periodo."
              : "No measurements at this landmark in the selected period."}
          </p>
        )}
        {history.length > 0 && (
          <ul aria-label={es ? "Historial de cintura" : "Waist history"}>
            {[...history].reverse().map((row) => (
              <li key={row.id} className="row-wrap">
                <time dateTime={row.day}>{row.day}</time> ·{" "}
                {format.format(displayedCm(row.cm, unit))} {unit}
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={() => {
                    setEditing(row.id);
                    setLandmark(row.landmark);
                    setInput(format.format(displayedCm(row.cm, unit)));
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

import { useEffect, useState } from "react";
import {
  readArchivedMaxEfforts,
  type ArchivedMaxEffort,
} from "../../lib/archived-max-efforts";
import { loadBodyLabArchive } from "../../lib/bodylab-migration-db";
import { getLanguage } from "../../lib/i18n";
import { exerciseName } from "../../lib/plan";

export function ArchivedMaxEffortsCard() {
  const lang = getLanguage();
  const es = lang === "es";
  const [rows, setRows] = useState<ArchivedMaxEffort[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void loadBodyLabArchive()
      .then((archive) => {
        if (active)
          setRows(readArchivedMaxEfforts(archive?.data.maxEfforts ?? []));
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <p role="alert">
        {es
          ? "No se pudieron leer los máximos de BodyLab."
          : "Could not read BodyLab bests."}
      </p>
    );
  }
  const row = rows.find((entry) => entry.exerciseId === selectedId) ?? rows[0];
  if (!row) return null;

  const number = new Intl.NumberFormat(lang, { maximumSignificantDigits: 17 });
  const date = new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const values = [
    {
      label: es ? "Mayor carga (kg)" : "Heaviest load (kg)",
      value: row.bestWeight,
    },
    { label: es ? "Más repeticiones" : "Most reps", value: row.bestReps },
    {
      label: es ? "Mejor 1RM estimado (kg)" : "Best estimated 1RM (kg)",
      value: row.bestEst1RM,
    },
    { label: es ? "Series registradas" : "Logged sets", value: row.setCount },
  ];

  return (
    <section className="card" aria-labelledby="archived-max-efforts-title">
      <div className="card-head">
        <h2 id="archived-max-efforts-title">
          {es ? "Máximos de BodyLab" : "BodyLab bests"}
        </h2>
      </div>
      <div className="card-body stack">
        <p className="small muted">
          {es
            ? "Resumen de la copia de BodyLab. Cada máximo puede venir de una serie distinta."
            : "Summary from the BodyLab archive. Each best may come from a different set."}
        </p>
        <label className="field">
          {es ? "Ejercicio de BodyLab" : "BodyLab exercise"}
          <select
            value={row.exerciseId}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {rows.map(({ exerciseId }) => (
              <option key={exerciseId} value={exerciseId}>
                {exerciseName(exerciseId, lang)}
              </option>
            ))}
          </select>
        </label>
        <p className="small" style={{ overflowWrap: "anywhere" }}>
          <span className="muted">ID</span> {row.exerciseId} ·{" "}
          {es ? "Fecha del resumen" : "Summary date"}{" "}
          <time dateTime={row.achievedAt} title={row.achievedAt}>
            {date.format(new Date(row.achievedAt))}
          </time>
        </p>
        <dl className="stack">
          {values.map(({ label, value }) => (
            <div key={label} className="row">
              <dt>{label}</dt>
              <dd style={{ margin: 0, overflowWrap: "anywhere" }}>
                {value === undefined
                  ? es
                    ? "Sin dato"
                    : "Unavailable"
                  : number.format(value)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

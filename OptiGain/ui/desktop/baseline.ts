import {
  db,
  parseNumberInput,
  dateLabel,
  save,
  type Baseline,
} from "../model.js";
const items = {
  pullup: "Dominadas habituales",
  maxPullups: "Máximo limpio",
  dips: "Fondos",
  pushup: "Flexiones",
};
type Key = keyof typeof items;
const keys = Object.keys(items) as Key[];
function all(): Baseline[] {
  const profile = db.archive?.profile;
  return [
    ...(db.baselines || []),
    ...(profile
      ? [
          {
            at: profile.reported + "T12:00:00",
            ...profile.reference,
            maxPullups: profile.maxPullups,
          },
        ]
      : []),
  ];
}
export function references() {
  const [latest, ...old] = all();
  const numbers = (row: Baseline) =>
    `<div class="totals reference-stats">${keys.map((k) => `<div>${items[k]}<strong>${row[k] ?? "—"}</strong></div>`).join("")}</div>`;
  return `<section class="baseline"><div class="spread"><h2>Mis referencias</h2>${db.live ? "" : '<button type="button" class="link" data-action="baseline">Actualizar</button>'}</div>
 ${latest ? `<small>Declaradas · ${dateLabel(latest.at)}</small>${numbers(latest)}` : "<p>Opcional. Puedes registrar cuántas repeticiones limpias sueles hacer.</p>"}
 <p class="micro">Estas cifras no cuentan como sesiones. El motor usa las habituales para orientar el regreso y conserva el máximo como referencia.</p>
 ${old.length ? `<details class="timeline"><summary>Ver referencias anteriores</summary>${old.map((r) => `<div class="old-reference"><small>${dateLabel(r.at)}</small>${numbers(r)}</div>`).join("")}</details>` : ""}</section>`;
}
export function baselineForm() {
  const current = all()[0];
  return `<p>Registra repeticiones consecutivas con buena técnica. No hace falta hacer una prueba al fallo.</p>
 <div class="pair">${keys.map((k) => `<label>${items[k]}<input name="${k}" inputmode="numeric" value="${current?.[k] ?? ""}" placeholder="Sin dato"></label>`).join("")}</div>
 <p>Deja en blanco lo que desconozcas. Un cero excluye esa variante del plan. En dominadas, indicar cero también excluye los demás agarres sin asistencia.</p>
 <p class="micro">Al guardar se registra una referencia nueva. Los valores anteriores quedan disponibles. Las sesiones recientes tienen prioridad sobre el punto de partida.</p>`;
}
export function saveBaseline(form: FormData) {
  const row: Baseline = { at: new Date().toISOString() };
  for (const key of keys) {
    const raw = String(form.get(key) || "").trim();
    if (raw) row[key] = parseNumberInput(raw, 0, 999, true);
  }
  if (
    row.maxPullups !== undefined &&
    row.pullup !== undefined &&
    row.maxPullups < row.pullup
  )
    throw Error(
      "El máximo de dominadas debe ser igual o mayor que las habituales.",
    );
  save({ baselines: [row, ...(db.baselines || [])] });
}

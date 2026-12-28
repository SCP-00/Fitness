import { db, save } from "../model.js";
const fields = {
  sleep: ["Sueño", "h", 24],
  steps: ["Pasos", "pasos", 250000],
  protein: ["Proteína", "g", 1000],
  kcal: ["Energía ingerida", "kcal", 30000],
  restingHeartRate: ["Frecuencia cardiaca en reposo", "lpm", 250],
  hrv: ["Variabilidad del ritmo cardiaco", "ms", 1000],
} as const;
type Key = keyof typeof fields;
const keys = Object.keys(fields) as Key[];
export type Daily = Partial<Record<Key, number>>;
function date(i: number) {
  const d = new Date();
  d.setDate(d.getDate() - i);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function validDaily(data: Record<string, Daily>) {
  return (
    !!data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    Object.entries(data).every(
      ([day, row]) =>
        /^\d{4}-\d\d-\d\d$/.test(day) &&
        Number.isFinite(Date.parse(day)) &&
        new Date(day).toISOString().startsWith(day) &&
        row &&
        typeof row === "object" &&
        !Array.isArray(row) &&
        Object.keys(row).length > 0 &&
        Object.entries(row).every(
          ([k, v]) =>
            keys.includes(k as Key) &&
            typeof v === "number" &&
            Number.isFinite(v) &&
            v >= 0 &&
            v <= fields[k as Key][2] &&
            (k !== "steps" || Number.isInteger(v)),
        ),
    )
  );
}
const dates = () =>
  Array.from(
    new Set([
      ...Array.from({ length: 28 }, (_, i) => date(i)),
      ...Object.keys(db.daily || {}),
    ]),
  )
    .sort()
    .reverse();
function inputs(day: string) {
  const row = db.daily?.[day];
  return keys
    .map(
      (k) =>
        `<label>${fields[k][0]} (${fields[k][1]})<input type="number" name="${k}" min="0" max="${fields[k][2]}" step="${k === "steps" ? 1 : "any"}" value="${row?.[k] ?? ""}"></label>`,
    )
    .join("");
}
export function dailyForm() {
  return `<label>Día<select name="day">${dates()
    .map(
      (day) =>
        `<option value="${day}">${day}${db.daily?.[day] ? " · registrado" : ""}</option>`,
    )
    .join(
      "",
    )}</select></label><div id="daily-fields">${inputs(date(0))}</div><p class="micro">Anota el sueño al despertar en horas decimales (7,5 = 7 h 30 min). Copia los totales de tu dispositivo o BitePal. Deja en blanco lo desconocido. Al guardar se reemplaza ese día.</p>`;
}
export function bindDaily(form: HTMLFormElement) {
  const choice = form.querySelector("select")!;
  choice.onchange = () => {
    form.querySelector("#daily-fields")!.innerHTML = inputs(choice.value);
  };
}
export function recordDaily(d: FormData) {
  const day = String(d.get("day"));
  const row = Object.fromEntries(
    keys.filter((k) => d.get(k)).map((k) => [k, Number(d.get(k))]),
  );
  if (!dates().includes(day) || !validDaily({ [day]: row }))
    throw Error("Introduce al menos una lectura válida.");
  save({ daily: { ...db.daily, [day]: row } });
}
export function dailyPanel() {
  function mean(k: Key, start: number) {
    const values = Array.from(
      { length: 7 },
      (_, i) => db.daily?.[date(i + start)]?.[k],
    ).filter((x): x is number => x !== undefined);
    return values.length
      ? `${(values.reduce((a, b) => a + b, 0) / values.length).toLocaleString("es-CO", { maximumFractionDigits: k === "sleep" ? 2 : 1 })} ${fields[k][1]} · ${values.length}/7`
      : "Sin datos";
  }
  return `<section class="baseline"><div class="spread"><h2>Diario de recuperación</h2><button type="button" class="link" data-action="daily">Registrar día</button></div><p class="micro">Promedios diarios · últimos 7 días, incluido hoy, y semana anterior. Solo cuentan los días con datos de cada indicador.</p>${keys.map((k) => `<div class="old-reference"><span>${fields[k][0]}</span><strong>${mean(k, 0)}</strong><small>Anterior · ${mean(k, 7)}</small></div>`).join("")}<p class="micro"><button type="button" class="link" data-action="health">Importar de Apple Salud</button><br>Estas cifras acompañan tu progreso y no modifican las cargas automáticamente.</p></section>`;
}

export function monthPanel() {
  const local = (stamp: string) => new Date(stamp).toDateString();
  const trained = new Set(
    db.history
      .filter((s) => s.sets.some((r) => !r.warm && r.reps > 0))
      .map((s) => local(s.at)),
  );
  const weighted = new Set(
    db.entries.filter((e) => e.kind === "weight").map((e) => local(e.at)),
  );
  const days = Array.from({ length: 28 }, (_, i) => {
    const day = date(27 - i),
      at = new Date(day + "T12:00:00");
    return {
      day,
      at,
      flags: [
        trained.has(at.toDateString()),
        db.daily?.[day]?.sleep != null,
        weighted.has(at.toDateString()),
      ],
    };
  });
  const labels = ["Entreno", "Sueño", "Peso"];
  return `<section class="baseline calendar"><div class="spread"><h2>Últimos 28 días</h2><small>${days[0].at.toLocaleDateString("es-CO", { month: "short", day: "numeric" })} – hoy</small></div>
<div class="calendar-key">${labels.map((l, i) => `<span><i class="dot d${i}"></i>${l} · ${days.filter((x) => x.flags[i]).length} días</span>`).join("")}</div>
<div class="calendar-days">${days
    .map(({ day, at, flags }, j) => {
      const summary =
        day +
        " · " +
        (labels.filter((_, i) => flags[i]).join(", ") ||
          "Sin registros de entrenamiento, sueño o peso");
      return `<button type="button" title="${summary}" aria-label="Abrir diario · ${summary}" data-action="journal-${day}" ${j === 27 ? 'aria-current="date"' : ""}><small>${at.toLocaleDateString("es-CO", { weekday: "short" })}</small>${at.getDate()}<span>${flags.map((on, i) => `<i class="dot ${on ? "d" + i : ""}"></i>`).join("")}</span></button>`;
    })
    .join(
      "",
    )}</div><p class="micro">Elige un día para abrir su diario. Los puntos indican registros disponibles. El peso se anota en Medidas.</p></section>`;
}

import { db, names, places, recordedLoad, esc, type State } from "../model.js";
import { icon } from "./art.js";
import { marks, isRecord, type Mark } from "./milestones.js";

type Portrait = (id: string) => string;
type Session = State["history"][number];
const title = (m: Mark) =>
  esc(names[m.id]) +
  " · " +
  (m.grams ? recordedLoad(m.id, m.grams) : "Sin kg externos registrados");
const date = (day: number, year = false) =>
  new Date(day * 86400000).toLocaleDateString("es-CO", {
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
const series = () =>
  marks(db.history, db.location).filter((m) => Object.hasOwn(names, m.id));
const key = (m: Mark) => m.id + "-" + m.grams;
const plural = (n: number, word: string) =>
  n + " " + word + (n === 1 ? "" : "s");

function detail(m: Mark, portrait: Portrait) {
  const latest = m.points.at(-1)!;
  const delta = latest.reps - m.previous;
  const label = !m.previous
    ? "Primera marca"
    : isRecord(m)
      ? "Nuevo récord"
      : delta === 0
        ? "Igualaste tu récord"
        : "Último registro";
  const points = m.points.slice(-8);
  const bars = points
    .map((p) => {
      const full =
        date(p.day, true) + " · " + p.reps + " rep. · Abrir historial";
      const iso = new Date(p.day * 86400000).toISOString().slice(0, 10);
      return `<button type="button" data-action="day-${iso}" title="${full}" aria-label="${full}" class="${p === latest ? "last" : ""}">
      <b>${p.reps}</b><i style="height:${(100 * p.reps) / m.best.reps}px"></i><span>${date(p.day)}</span></button>`;
    })
    .join("");
  return `<div class="mark-grid">
    <div class="mark-lead">
      <small>${icon("medal")} ${label}</small>
      <div><strong>${latest.reps}</strong> rep.</div>
      <p>${!m.previous ? "Tu punto de partida" : delta > 0 ? "+" + delta + " frente a tu mejor serie anterior" : "Mejor serie · " + m.best.reps + " rep."}</p>
      ${portrait(m.id)}
    </div>
    <div class="mark-plot">
      <div class="spread"><b>Mejor serie por día</b><span>${points.length} de ${plural(m.points.length, "día")}</span></div>
      <div class="mark-bars">${bars}</div>
    </div>
  </div>
  <div class="mark-foot"><span>Máximo histórico · <b>${m.best.reps} rep.</b> el ${date(m.best.day, true)}</span><span>Selecciona una barra para ver el día</span></div>
  ${m.flat ? `<div class="mark-review"><b>Posible estancamiento · 4 entrenamientos sin cambios</b><p>Desde el ${date(m.points.at(-4)!.day, true)} repetiste las mismas series, repeticiones y RIR con pausas similares. Revisa la técnica, el descanso y los saltos de carga disponibles. Este aviso no modifica el plan.</p></div>` : ""}`;
}

export function dashboard(portrait: Portrait, selected = "") {
  const all = series();
  const heading = `<h2>Marcas personales · ${places[db.location]}</h2>`;
  if (!all.length)
    return `<section class="marks">${heading}<p>Cierra una sesión con series de trabajo en este lugar para ver tu primera marca. Otro día podrás superarla con la misma carga.</p></section>`;
  const active = all.find((m) => key(m) === selected) ?? all[0];
  return `<section class="marks"><div class="mark-top">${heading}
    <select aria-label="Ejercicio y carga" id="mark-select">${all.map((m) => `<option value="${key(m)}" ${active === m ? "selected" : ""}>${title(m)}${m.flat ? " · Revisar" : isRecord(m) ? " · Récord" : ""}</option>`).join("")}</select></div>
    <div id="mark-detail" aria-live="polite">${detail(active, portrait)}</div>
    <details><summary>Cómo se comparan tus series</summary>
    <p>Cuenta la mejor serie de trabajo de cada día local, con el mismo ejercicio, lugar y carga o asistencia. Un récord supera todos los días anteriores. No incluye calentamientos ni el archivo de Symmetry. El esfuerzo, el peso corporal y el equipo pueden variar. Es un registro de repeticiones, no una estimación de fuerza.</p>
    <p>El aviso experimental revisa los últimos cuatro días del ejercicio en este lugar. Exige al menos dos semanas, sin pausas de más de 14 días, dos o más series previstas y completas, carga, repeticiones y RIR idénticos y descansos registrados entre series con hasta 15 s de diferencia. Si faltan datos, no aparece.</p></details>
    </section>`;
}

export function changeMark(value: string, portrait: Portrait) {
  const mark = series().find((m) => key(m) === value);
  const content = document.getElementById("mark-detail");
  if (mark && content) content.innerHTML = detail(mark, portrait);
}

export function celebration(session: Session, target: number) {
  const work = session.sets.filter((r) => !r.warm);
  if (!work.length) return "";
  const recent = series().filter((m) => m.points.at(-1)!.session === session);
  const records = recent.filter(isRecord);
  const featured = records[0] ?? recent[0];
  const complete = work.length === target;
  const reps = work.reduce((total, r) => total + r.reps, 0);
  return `<section class="celebrate" tabindex="-1" aria-label="Resumen de sesión">
    <div class="award">${icon(complete || records.length ? "medal" : "check")}</div>
    <div><small>${complete ? "¡Plan completo!" : "Sesión cerrada"} · ${work.length} de ${target} series</small>
    <h2>${records.length ? (records.length === 1 ? "¡Nuevo récord personal!" : "¡" + records.length + " nuevos récords!") : plural(new Set(work.map((r) => r.id)).size, "ejercicio") + " · " + reps + " rep."}</h2>
    ${records.map((m) => `<p>${title(m)} · <b>${m.previous} → ${m.best.reps} rep.</b></p>`).join("")}
    </div>
    <button type="button" class="primary" data-action="show-marks-${featured ? key(featured) : ""}">Ver progreso ${icon("go")}</button>
    <button type="button" data-dismiss-award aria-label="Cerrar resumen">${icon("x")}</button>
  </section>`;
}

import {
  db,
  save,
  fmt,
  dateLabel,
  parseNumberInput,
  names,
  places,
  days,
  type Slot,
} from "../model.js";
import { roles, muscle } from "./muscles.js";
function primary(id: string) {
  return roles[id][0].split(" ");
}
export function similarities(slot: Slot) {
  const target = primary(slot.id);
  return [slot, ...(slot.alternatives || [])]
    .map((x) => {
      const current = primary(x.id);
      const common = current.filter((k) => target.includes(k));
      const match = common.length / new Set([...target, ...current]).size;
      const caption =
        x.id === slot.id
          ? "Actual"
          : match === 1
            ? "Mismo foco"
            : match
              ? "Coincidencia parcial"
              : "Cambia el foco";
      return { x, common, match, caption };
    })
    .sort(
      (a, b) =>
        Number(b.x.id === slot.id) - Number(a.x.id === slot.id) ||
        b.match - a.match ||
        a.x.level - b.x.level,
    );
}
export function comparison(slot: Slot, id: string) {
  const item = similarities(slot).find((v) => v.x.id === id)!;
  if (slot.id === id)
    return "<p>Elige una alternativa para comparar las zonas principales.</p>";
  const lost = primary(slot.id).filter((k) => !item.common.includes(k));
  const list = (keys: string[]) => keys.map((k) => muscle[k]).join(", ");
  return `<div class="swap-match"><b>${item.caption}</b><p>${item.common.length ? "Mantienes " + list(item.common) : "No comparte músculos principales con " + names[slot.id] + "."}${lost.length ? " · Dejan de ser principales " + list(lost) : ""}</p></div>`;
}
export function revisionForm(i: number) {
  const h = db.history[i];
  if (!h || db.live)
    throw Error("Finaliza la sesión antes de editar el historial.");
  return `<input type="hidden" name="index" value="${i}"><p>${places[h.location]} · ${dateLabel(h.at)} · Guarda solo lo que realizaste. El plan se recalculará.</p>
 ${h.sets
   .map(
     (
       r,
       j,
     ) => `<fieldset class="edit-row"><legend>${j + 1}. ${names[r.id]}</legend>
 <label>Repeticiones<input name="n${j}" value="${r.reps}" required inputmode="numeric"></label>
 ${r.grams ? `<label>${r.id === "assisted" ? "Asistencia" : "Carga"} · kg<input name="kg${j}" value="${fmt(r.grams / 1000)}" required inputmode="decimal"></label>` : ""}
 <label>Reserva<input name="rir${j}" value="${r.rir ?? ""}" placeholder="Sin dato" inputmode="numeric"></label>
 <label>Pausa · s<input name="sec${j}" value="${r.restSeconds ?? ""}" placeholder="Sin dato" inputmode="numeric"></label>
 <label class="inline"><input type="checkbox" name="w${j}" ${r.warm ? "checked" : ""}>Calentamiento</label></fieldset>`,
   )
   .join("")}
 ${h.revisions?.length ? `<details><summary>Versiones anteriores · ${h.revisions.length}</summary>${h.revisions.map((rev, n) => `<label class="inline"><input type="radio" name="restore" value="${n}">${new Date(rev.changed).toLocaleString("es-CO")} · ${rev.sets.map((s) => `${names[s.id]} ${s.reps} rep. ${s.grams ? fmt(s.grams / 1000) + " kg" : ""} ${s.warm ? "(cal.)" : ""} RIR ${s.rir ?? "—"} pausa ${s.restSeconds ?? "—"} s`).join(" / ")}</label>`).join("")}<label class="inline"><input type="radio" name="restore" value="" checked>Usar los campos editados</label></details>` : ""}`;
}
export function revise(d: FormData) {
  const field = (k: string) => String(d.get(k) ?? "").trim();
  const i = Number(field("index")),
    h = db.history[i];
  if (!h || db.live) throw Error("No se puede cambiar esta sesión ahora.");
  const sets = field("restore")
    ? h.revisions?.[Number(field("restore"))]?.sets
    : h.sets.map((r, j) => ({
        ...r,
        reps: parseNumberInput(field("n" + j), 1, 999, true),
        grams: r.grams
          ? Math.round(1000 * parseNumberInput(field("kg" + j)))
          : 0,
        rir: field("rir" + j)
          ? parseNumberInput(field("rir" + j), 0, 5, true)
          : null,
        restSeconds: field("sec" + j)
          ? parseNumberInput(field("sec" + j), 0, 7200, true)
          : undefined,
        warm: d.has("w" + j),
      }));
  if (!sets) throw Error("No se encontró la versión.");
  if (JSON.stringify(sets) === JSON.stringify(h.sets)) return;
  const updated = {
    ...h,
    sets,
    revisions: [
      { changed: new Date().toISOString(), sets: h.sets },
      ...(h.revisions || []),
    ],
  };
  save({ history: db.history.map((s, j) => (i === j ? updated : s)) });
}
export function weeklyReview() {
  const data = [0, 7].map((start) => {
    const sessions = db.history.filter(
      (s) =>
        days(s.at) >= start &&
        days(s.at) < start + 7 &&
        s.sets.some((r) => !r.warm),
    );
    const sets = sessions.flatMap((s) => s.sets.filter((r) => !r.warm));
    return [
      sessions.length,
      sets.length,
      sets.filter((r) => r.rir === 0).length,
      sets.filter((r) => r.rir != null).length,
    ];
  });
  const [now, prev] = data;
  return `<section class="baseline"><h2>Tu semana frente a la anterior</h2><p class="micro">Últimos siete días, incluido hoy. Solo sesiones cerradas con series de trabajo.</p>
<div class="review-grid">${["Sesiones", "Series efectivas", "Al límite"].map((label, i) => `<div><span>${label}</span><strong>${now[i]}${i === 2 ? " / " + now[3] : ""}</strong><small>Antes · ${prev[i]}${i === 2 ? " / " + prev[3] : ""}</small></div>`).join("")}</div>
<p>${!now[1] ? "Al cerrar tu primera sesión podrás comparar tu trabajo semanal." : now[3] < now[1] ? `Falta la reserva de ${now[1] - now[3]} series. Anótala cuando puedas estimarla para comparar el esfuerzo.` : "La cifra al límite cuenta las series con cero repeticiones en reserva."}</p></section>`;
}

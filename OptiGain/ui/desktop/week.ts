import { db, groups, parseNumberInput, type Plan } from "../model.js";
export function weekForm() {
  return `<p>Elige límites opcionales de series de trabajo para los últimos siete días, contando hoy. Deja vacío cualquier patrón sin límite.</p>
<div class="week-inputs">${Object.entries(groups)
    .map(
      ([k, name]) =>
        `<label>${name}<input name="${k}" inputmode="numeric" placeholder="Sin límite" value="${db.week?.limits[k] ?? ""}"></label>`,
    )
    .join("")}</div>
<label class="inline"><input type="checkbox" name="adaptive" ${db.week?.adaptive!==false?"checked":""}> Ajustar series según mi historial de hipertrofia</label><p class="micro">Desactívalo para volver a las series base. No modifica tus registros ni una sesión en curso.</p>
<label class="inline"><input type="checkbox" name="balance" ${db.week?.balance ? "checked" : ""}> Equilibrar según mis límites</label><p class="micro">Entre patrones con límite, prioriza el menor porcentaje utilizado. Respeta tu prioridad y la rotación. Los patrones sin límite mantienen su posición.</p>
<label class="inline"><input type="checkbox" name="rotate" ${db.week?.rotate ? "checked" : ""}> Posponer grupos entrenados hace menos de 24 h</label>
<p class="micro">La rotación cambia el orden del plan. Los límites recortan el plan si hace falta. Se cuenta una vez cada serie por su patrón principal, sin calentamientos ni sesiones de Symmetry. No se añaden series para alcanzar un límite.</p>`;
}
export function weeklySettings(d: FormData) {
  const limits: Record<string, number> = {};
  for (const key of Object.keys(groups)) {
    const value = String(d.get(key) || "").trim();
    if (value) limits[key] = parseNumberInput(value, 1, 99, true);
  }
  return { adaptive:d.has("adaptive"), balance: d.has("balance"), rotate: d.has("rotate"), limits };
}
export function weekView(plan: Plan) {
  const values = Object.entries(groups).map(([id, name]) => ({
    name,
    n: plan.volume[id] || 0,
    today: plan.slots.filter((s) => s.group === id).reduce((n,s)=>n+s.sets,0),
    cap: db.week?.limits[id],
  }));
  const max = Math.max(1, ...values.map((x) => x.n + x.today));
  return `<section class="baseline weekly"><div class="spread"><h2>Semana en curso</h2>${db.live ? "" : '<button type="button" data-action="week" class="link">Límites y rotación</button>'}</div>
 <p>Últimos siete días · ${db.week?.balance ? "equilibrio proporcional · " : ""} ${db.week?.rotate ? "rotación activa" : "orden por prioridad y volumen"}</p>
 <div class="legend"><i class="tone0"></i>Registradas<i class="tone1"></i>${db.live ? "Sesión abierta" : "Propuesta de hoy"}</div>
 <div class="weekly-list">${values
   .map(
     ({
       name,
       n,
       today,
       cap,
     }) => `<div><div class="spread"><b>${name}</b><span>${n}${today ? " + " + today : ""}${cap ? " / " + cap : ""}</span></div>
 <div class="bar"><span style="width:${(100 * n) / max}%"></span><span style="width:${(100 * today) / max}%"></span></div>
 ${cap && cap <= n ? "<small>Límite alcanzado</small>" : ""}</div>`,
   )
   .join(
     "",
   )}</div><p class="micro">Series por patrón. La barra completa representa ${max} ${max === 1 ? "serie" : "series"}. El número después de la barra diagonal es tu límite personal. El plan puede incluir trabajo indirecto en otras zonas.</p></section>`;
}

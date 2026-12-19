import { insights } from "./insights.js";
import { dailyPanel, monthPanel } from "./daily.js";
import { references } from "./baseline.js";
import { technique } from "./technique.js";
import { timeline } from "./measure-log.js";
import { inspector } from "./exposure.js";
import { describe } from "./protocol.js";
import {
  db,
  recordedLoad,
  fmt,
  esc,
  names,
  groups,
  metrics,
  unit,
  dateLabel,
  days,
  places,
  type Plan,
  type Past,
} from "../model.js";
import { lever } from "./lever.js";
import { muscleMap } from "./muscles.js";
import { storage } from "./persistence.js";
const groupIds: Record<string, string> = {};
for (const [g, ids] of Object.entries({
  push: "lateral press chest bench parkpress pushup wall knee closepush dips overhead push-ups incline-bench-press machine-chest-fly seated-dumbbell-press dumbbell-bench-press dumbbell-fly lateral-raise",
  pull: "machinerow shrug rowpair row pulldown assisted pullup chinup neutral pullover inverted bandrow parkrow pull-ups chin-ups seated-cable-row lat-pulldown dumbbell-row dumbbell-shrugs",
  arms: "reversecurl curl hammer cablecurl bandcurl extension concentration tricep-pushdown tricep-kickback overhead-tricep-extension hammer-curl dumbbell-curl wrist-roller wrist-curl reverse-wrist-curl",
  legs: "legextension pausesquat legpress parklegs goblet squat split lunge sumo leg-press leg-extension barbell-squat reverse-lunge standing-cable-adduction",
  hips: "legcurl sideleg bridge hinge singlebridge loadedbridge good-morning deadlift hip-abduction-machine leg-curl",
  calves: "tibraise calf singlecalf dbcalf seated-calf-raise",
  core: "deadbug crunch birddog kneeraise Crunch-Machine hanging-knee-raise bicycle-crunch lying-leg-raise oblique-crunch sit-up decline-crunch",
}))
  for (const id of ids.split(" ")) groupIds[id] = g;
const translated: Record<string, string> = {
  "Downward Dog to Cobra Push-up": "pushup",
  "Elevaciones laterales con mancuerna": "lateral-raise",
  "Press de hombros con mancuernas (sentado)": "seated-dumbbell-press",
  "Encogimiento con mancuernas": "dumbbell-shrugs",
  "Extensión de tríceps con una mancuerna": "extension",
};
const past = () => db.archive?.ledger ?? [];
export let period = "all",
  exercise = "",
  metric = "weight",
  movement = "",
  loadKey = "";
export function filter(key: string, v: string) {
  if (key === "range") period = v;
  if (key === "exercise") {
    exercise = v;
    loadKey = "";
  }
  if (key === "metric") metric = v;
  if (key === "movement") movement = v;
  if (key === "load") loadKey = v;
}
function pick(
  key: string,
  label: string,
  items: Record<string, string>,
  v: string,
) {
  return `<label>${label}<select data-lab="${key}">${Object.entries(items)
    .map(
      ([k, name]) =>
        `<option value="${esc(k)}" ${v === k ? "selected" : ""}>${esc(name)}</option>`,
    )
    .join("")}</select></label>`;
}
const points = (vals: number[], i: number, r: number) => [
  200 + Math.sin((2 * Math.PI * i) / vals.length) * r,
  162 - Math.cos((2 * Math.PI * i) / vals.length) * r,
];
function radar() {
  const count = Object.fromEntries(Object.keys(groups).map((k) => [k, 0]));
  const prior = { ...count };
  let missing = 0,
    omitted = 0;
  function add(id: string, at: string) {
    const age = days(at);
    if (period !== "all" && age >= Number(period)) {
      if (age < 2 * Number(period)) {
        if (groupIds[id]) prior[groupIds[id]]++;
        else omitted++;
      }
      return;
    }
    if (groupIds[id]) count[groupIds[id]]++;
    else missing++;
  }
  for (const r of past())
    if (!r.warm && r.reps)
      add(r.key || translated[r.name] || "", r.day + "T12:00:00-05:00");
  for (const s of db.history)
    for (const r of s.sets) if (!r.warm) add(r.id, s.at);
  const vals = Object.values(count),
    previous = Object.values(prior),
    max = Math.max(4, ...vals, ...previous);
  const comparison = period !== "all";
  const total = vals.reduce((a, b) => a + b, 0);
  const priorTotal = previous.reduce((a, b) => a + b, 0);
  const details = comparison
    ? `<div class="period-key"><span>Actual · ${total}</span><span>Anterior · ${priorTotal}</span></div>
 <details class="timeline comparison-table"><summary>Comparar por grupo</summary>
 <table><thead><tr><th>Grupo</th><th>Actual</th><th>Anterior</th><th>Cambio</th></tr></thead>
 <tbody>${Object.values(groups)
   .map(
     (label, i) =>
       `<tr><th>${label}</th><td>${vals[i]}</td><td>${previous[i]}</td><td>${vals[i] > previous[i] ? "+" : ""}${vals[i] - previous[i]}</td></tr>`,
   )
   .join("")}</tbody></table>
 <p class="micro">Series con repeticiones en dos periodos consecutivos de ${period} días. En el anterior quedaron ${omitted} sin clasificar. Los días sin registros pueden reflejar datos incompletos.</p></details>`
    : "";

  const polygon = (ring: number, values = vals) =>
    values
      .map((n, i) =>
        points(vals, i, ring < 0 ? (112 * n) / max : ring).join(","),
      )
      .join(" ");
  return `<section><div class="spread"><h2>Distribución</h2>${pick("range", "Periodo", { "7": "7 días", "28": "28 días", all: "Todo" }, period)}</div><svg class="radar" viewBox="0 0 400 310" role="img" aria-label="Series por grupo">${[28, 56, 84, 112].map((n) => `<polygon points="${polygon(n)}" fill="none" stroke="#48465c"/>`).join("")}${vals
    .map((n, i) => {
      const [x, y] = points(vals, i, 112),
        [a, b] = points(vals, i, 139);
      return `<path d="M200 162L${x} ${y}" stroke="#454653"/><text x="${a}" y="${b}" text-anchor="middle" fill="#d6d6e3" font-size="13">${Object.values(groups)[i]}<tspan x="${a}" dy="15" fill="#c0fa53">${n}</tspan></text>`;
    })
    .join(
      "",
    )}${comparison ? `<polygon class="prior" points="${polygon(-1, previous)}" fill="none" stroke-width="2.5" stroke-dasharray="5 4"/>` : ""}<polygon points="${polygon(-1)}" stroke="#b9a5ff" stroke-width="2.4" fill="#a68aff4a"/>${vals
    .map((n, i) => {
      const [x, y] = points(vals, i, (112 * n) / max);
      return `<circle cx="${x}" cy="${y}" r="4" fill="#c0fa53"/>`;
    })
    .join(
      "",
    )}</svg>${details}<p>${total} ${total === 1 ? "serie" : "series"} con repeticiones · borde exterior ${max}</p><p class="micro">Grupo principal de cada ejercicio. Se excluyen calentamientos marcados, tiempos, ceros y ${missing} series sin clasificar. No mide fuerza.</p></section>`;
}
function series(points: { at: string; v: number }[], u: string) {
  if (!points.length) return "<p>Aún no hay datos comparables.</p>";
  const ys = points.map((p) => p.v),
    min = Math.min(...ys),
    max = Math.max(...ys);
  const times = points.map((p) => Date.parse(p.at)),
    first = times[0],
    last = times.at(-1)!;
  const coords = points.map((p, i) => [
    last === first ? 220 : 20 + (400 * (times[i] - first)) / (last - first),
    min === max ? 65 : 115 - (93 * (p.v - min)) / (max - min),
  ]);
  return `<div class="spread readout"><div><small>Último</small><strong>${fmt(ys.at(-1)!)} ${u}</strong></div><div><small>Mínimo</small><strong>${fmt(min)}</strong></div><div><small>Máximo</small><strong>${fmt(max)}</strong></div></div>
 <svg viewBox="0 0 440 136" class="curve" role="img" aria-label="Evolución temporal">${[22, 53, 84, 115].map((y) => `<path d="M20 ${y}H420" stroke="#3d404c"/>`).join("")}<polyline points="${coords.map((c) => c.join(",")).join(" ")}" fill="none" stroke="#bfaaff" stroke-width="3"/>${coords.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="5" fill="#c0fa53"><title>${dateLabel(points[i].at)} · ${fmt(ys[i])} ${u}</title></circle>`).join("")}</svg><div class="spread"><small>${dateLabel(points[0].at)}</small><small>${dateLabel(points.at(-1)!.at)}</small></div>${points.length === 1 ? "<p>Una sola fecha. Aún no hay tendencia.</p>" : ""}`;
}
type Sample = { name: string; at: string; load: string; v: number; u: string };
function trend() {
  const arr: Sample[] = [];
  for (const h of db.history)
    for (const r of h.sets)
      if (!r.warm)
        arr.push({
          name: names[r.id] + " · " + places[h.location],
          at: h.at,
          load: r.grams ? recordedLoad(r.id, r.grams) : "Sin carga externa",
          v: r.reps,
          u: "rep",
        });
  for (const r of past())
    if (!r.warm && (r.reps || r.seconds))
      arr.push({
        name: r.name + " · Symmetry",
        at: r.day + "T12:00:00-05:00",
        load: r.kg
          ? fmt(r.kg) + " kg registrados"
          : "Sin kg externos registrados",
        v: r.reps || r.seconds!,
        u: r.reps ? "rep" : "s",
      });
  if (!arr.length)
    return "<section><h2>Progreso individual</h2><p>Finaliza una sesión para comparar tus series.</p></section>";
  const list = [...new Set(arr.map((r) => r.name))];
  if (!list.includes(exercise)) exercise = list[0];
  const rows = arr.filter((r) => r.name === exercise);
  const loads = [...new Set(rows.map((r) => r.load))];
  if (!loads.includes(loadKey))
    loadKey = loads.sort(
      (a, b) =>
        rows.filter((r) => r.load === b).length -
        rows.filter((r) => r.load === a).length,
    )[0];
  const byDay = new Map<string, number>();
  for (const r of rows.filter((r) => r.load === loadKey))
    byDay.set(r.at, Math.max(byDay.get(r.at) || 0, r.v));
  const opts = (xs: string[]) => Object.fromEntries(xs.map((s) => [s, s]));
  return `<section><h2>Progreso individual</h2>${pick("exercise", "Movimiento", opts(list.sort()), exercise)}${pick("load", "Carga comparable", opts(loads), loadKey)}${series(
    [...byDay].sort().map(([at, v]) => ({ at, v })),
    rows[0].u,
  )}<p class="micro">Mejor serie por registro a la misma carga. Las variantes históricas se comparan por nombre original y separado de OptiGain.</p></section>`;
}
function recovery() {
  if (!db.history.length) return "";
  const byGroup = new Map<
    string,
    { recent: number; sets: number; limit: number }
  >();
  for (const h of db.history)
    for (const r of h.sets) {
      if (r.warm) continue;
      const g = groupIds[r.id];
      if (!g || days(h.at) >= 7) continue;
      const sample = byGroup.get(g) || { recent: 0, sets: 0, limit: 0 };
      sample.recent = Math.max(sample.recent, Date.parse(r.at || h.at));
      sample.sets++;
      if (r.rir === 0) sample.limit++;
      byGroup.set(g, sample);
    }
  return `<section class="baseline"><h2>Esfuerzo de los últimos 7 días</h2>${[...byGroup].map(([g, o]) => `<article><b>${groups[g]}</b> · ${o.sets} ${o.sets === 1 ? "serie" : "series"} · ${o.limit} al límite · última hace ${Math.max(0, Math.floor((Date.now() - o.recent) / 3600000))} h</article>`).join("") || "<p>No hay series recientes.</p>"}<p class="micro">Las horas indican tiempo transcurrido, no recuperación garantizada. La reserva desconocida no se cuenta como fallo.</p></section>`;
}
export function graph() {
  return `<div class="duo">${radar()}${trend()}</div>${monthPanel()}${insights()}${dailyPanel()}${references()}${recovery()}`;
}
export function anatomy(plan: Plan) {
  if (!names[movement]) movement = plan.slots[0]?.id || "pushup";
  const s = plan.slots.find((x) => x.id === movement);
  return `<div class="duo"><section><small>Mapa funcional</small><h2>${names[movement]}</h2><div id="map-panel">${muscleMap(movement)}</div></section><section><h2>Explorar movimientos</h2>${pick("movement", "Catálogo · " + Object.keys(names).length + " ejercicios", names, movement)}<p>${s ? "En tu plan de hoy · " + s.sets + " × " + s.reps : "Vista de consulta. La disponibilidad depende del equipo y la técnica."}</p>${technique(movement, s)}${inspector(plan, movement)}<h3>Tu sesión</h3>${plan.slots.map((x) => `<button class="quick ${x.id === movement ? "active" : ""}" data-action="map-${x.id}">${names[x.id]}</button>`).join("")}<p class="micro">Las variantes pueden cambiar el reparto del esfuerzo. No se estima la carga de un tendón a partir de una foto o un perímetro.</p></section></div>${lever()}`;
}
export function measurements() {
  const rows = db.entries.filter((e) => metrics[e.kind]);
  if (!rows.some((e) => e.kind === metric)) metric = rows[0]?.kind || "weight";
  const options = Object.fromEntries(
    rows.map((e) => [e.kind, metrics[e.kind]]),
  );
  const all = rows.filter((e) => e.kind === metric);
  const data = all
    .filter((e) => e.sample?.method === all[0]?.sample?.method)
    .reverse();
  const val = (k: string) => rows.find((e) => e.kind === k)?.value;
  const w = val("waist"),
    h = val("height"),
    hip = val("hip"),
    p = db.archive?.profile;
  return rows.length
    ? `<div class="duo"><section><h2>Evolución corporal</h2>${pick("metric", "Medición", options, metric)}${series(
        data.map((e) => ({ at: e.at, v: e.value })),
        unit(metric),
      )}<p class="micro">${esc(data.at(-1)?.note || "Registro manual")} · ${data.length} ${data.length === 1 ? "registro" : "registros"}</p>${describe(data.at(-1)?.sample)}${timeline(all)}${
        data.length < all.length
          ? `<details><summary>Otros métodos · ${all.length - data.length}</summary>${all
              .filter((e) => e.sample?.method !== data[0].sample?.method)
              .map(
                (e) =>
                  `<p>${dateLabel(e.at)} · ${fmt(e.value)} ${unit(metric)} · ${esc(e.sample?.method || "Sin método registrado")}</p>`,
              )
              .join("")}</details>`
          : ""
      }</section><section><h2>Proporciones</h2>${p ? `<p>Hombre · ${esc(p.birthDate.split("-").reverse().join("/"))} · ${p.weightRange.join("–")} kg aprox. al ${dateLabel(p.reported + "T12:00:00")}</p>` : ""}${[
        [w, h, "Cintura / estatura"],
        [w, hip, "Cintura / cadera"],
        [val("arm_span"), h, "Envergadura / estatura"],
      ]
        .map(([a, b, label]) =>
          a && b
            ? `<article class="spread">${label}<b>${fmt(Number(a) / Number(b))}</b></article>`
            : "",
        )
        .join(
          "",
        )}<p class="micro">Última lectura de cada medida. Las fechas y métodos pueden diferir. Las proporciones describen forma, no fuerza.</p></section></div>`
    : "";
}
export function archive() {
  if (!db.archive) return "";
  const rows = past(),
    days = [...new Set(rows.map((r) => r.day))].sort().reverse();
  const line = (r: Past) =>
    `<p>${r.warm ? "Calentamiento · " : ""}${esc(r.name)} · ${r.seconds ? r.seconds + " s" : r.reps ? r.reps + " rep" : "0 rep · excluida"}${r.kg ? " · " + fmt(r.kg) + " kg" : ""}${typeof r.total === "string" ? " · total incompleto (" + esc(r.total) + ")" : r.total && r.total !== r.kg ? " · total " + fmt(r.total) + " kg" : ""}${r.note ? " · " + esc(r.note) : ""}</p>`;
  return `<section><div class="spread"><h2>Symmetry · ${days.length} fechas</h2><small>${rows.length} registros</small></div><p>${storage}. Las cargas antiguas no fijan el peso de vuelta.</p>${days
    .map(
      (d) =>
        `<details><summary>${dateLabel(d + "T12:00:00")}<b>${rows.filter((r) => r.day === d).length} registros ＋</b></summary>${rows
          .filter((r) => r.day === d)
          .map(line)
          .join("")}</details>`,
    )
    .join(
      "",
    )}${db.archive.pending ? `<p>${dateLabel(db.archive.pending.day + "T12:00:00")} · ${db.archive.pending.sets} series en revisión, sin sumar.</p>` : ""}</section>`;
}

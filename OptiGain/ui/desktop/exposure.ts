import { db, days, esc, names, type Plan } from "../model.js";
import { muscle, roles } from "./muscles.js";

const position = ["Principal", "Secundario", "Estabilizador"];
function roleOf(id: string, key: string) {
  return (roles[id] || []).findIndex((list) => list.split(" ").includes(key));
}
// Only exact or narrowly matched movement families. Never transfer load or RIR.
const past: Record<string, string> = {
  "pull-ups": "pullup",
  "chin-ups": "chinup",
  dips: "dips",
  "push-ups": "pushup",
  "tricep-pushdown": "extension",
  "dumbbell-row": "row",
  "dumbbell-curl": "curl",
  "hammer-curl": "hammer",
  "overhead-tricep-extension": "extension",
  "seated-dumbbell-press": "overhead",
  "dumbbell-bench-press": "bench",
  "seated-cable-row": "row",
  "lat-pulldown": "pulldown",
  "leg-press": "legpress",
  "lateral-raise": "lateral",
  "dumbbell-shrugs": "shrug",
  "barbell-squat": "pausesquat",
  "reverse-lunge": "lunge",
  crunch: "crunch",
  "decline-crunch": "crunch",
};
let zone = "",
  windowKey = "",
  context: Plan;
function rows() {
  const counts = new Map<string, number>();
  let missed = 0;
  function add(id: string, n = 1) {
    if (!roles[id]) {
      missed += n;
      return;
    }
    counts.set(id, (counts.get(id) || 0) + n);
  }
  if (windowKey === "archive") {
    for (const r of db.archive?.ledger || [])
      if (!r.warm && r.reps && r.reps > 0) add(past[r.key || ""] || "");
  } else if (windowKey === "today") {
    for (const s of context.slots) add(s.id, s.sets);
  } else {
    for (const s of db.history)
      if (days(s.at) < Number(windowKey))
        for (const row of s.sets) if (!row.warm) add(row.id);
  }
  return { counts, missed };
}
function readout() {
  const { counts, missed } = rows();
  const data = [...counts]
    .map(([id, n]) => ({ id, n, role: roleOf(id, zone) }))
    .filter((r) => r.role >= 0);
  const totals = position.map((_, i) =>
    data.filter((r) => r.role === i).reduce((t, r) => t + r.n, 0),
  );
  const inPlan = new Set(
    context.slots.flatMap((s) => [
      s.id,
      ...(s.alternatives || []).map((a) => a.id),
    ]),
  );
  const options = Object.keys(roles)
    .filter((id) => roleOf(id, zone) === 0)
    .sort((a, b) => Number(inPlan.has(b)) - Number(inPlan.has(a)));
  const items = options
    .map(
      (id) =>
        `<button class="movement-chip" type="button" data-action="map-${id}">${names[id]}${inPlan.has(id) ? '<i title="En el plan o entre sus alternativas">✓</i>' : ""}</button>`,
    )
    .join("");
  return `<div class="zone-counts">${totals.map((n, i) => `<div><strong>${n}</strong><span><i class="tone${i}"></i>${position[i]}</span></div>`).join("")}</div>
 <p class="micro">${windowKey === "archive" ? `Aproximación por familia de ejercicio. Se omiten ${missed} series sin equivalencia, además de calentamientos y registros sin repeticiones.` : windowKey === "today" ? "Series previstas en el plan completo, incluidas las ya realizadas." : "Series de sesiones finalizadas en OptiGain. Una serie puede involucrar varias zonas."}</p>
 ${data.length ? `<details><summary>Desglose por ejercicio</summary>${data.map((r) => `<p>${names[r.id]} · ${r.n} · ${position[r.role]}</p>`).join("")}</details>` : ""}
 ${items ? `<h4>Como músculo principal</h4><div>${items}</div>${options.some((id) => inPlan.has(id)) ? '<p class="micro">✓ En el plan o entre sus alternativas.</p>' : ""}` : '<p class="micro">Sin ejercicios principales para esta zona en el catálogo actual.</p>'}`;
}
export function inspector(plan: Plan, id: string) {
  context = plan;
  if (!windowKey)
    windowKey = db.history.length ? "7" : plan.slots.length ? "today" : "7";
  zone = roles[id]?.[0].split(" ")[0] || "chest";
  if (!db.archive && windowKey === "archive") windowKey = "7";
  return `<div id="region-inspector"><h3>Series por zona</h3><p class="micro">Selecciona un músculo en la figura o en la lista.</p>
 <div class="pair"><label>Zona<select id="zone">${Object.entries(muscle)
   .sort((a, b) => a[1].localeCompare(b[1], "es"))
   .map(
     ([key, value]) =>
       `<option value="${key}" ${zone === key ? "selected" : ""}>${esc(value)}</option>`,
   )
   .join("")}</select></label>
 <label>Periodo<select id="zone-window">${[["7", "7 días"], ["28", "28 días"], ["today", "Plan de hoy"], ...(db.archive ? [["archive", "Symmetry"]] : [])].map(([key, value]) => `<option value="${key}" ${windowKey === key ? "selected" : ""}>${value}</option>`).join("")}</select></label></div>
 <div id="zone-stats" aria-live="polite">${readout()}</div></div>`;
}
function inspect(key: string) {
  if (!muscle[key]) return;
  zone = key;
  const input = document.querySelector<HTMLSelectElement>("#zone");
  if (!input) return;
  input.value = zone;
  document
    .querySelectorAll<SVGPathElement>(".anatomy [data-region]")
    .forEach((path) =>
      path.classList.toggle("chosen", path.dataset.region === zone),
    );
  document.querySelector("#zone-stats")!.innerHTML = readout();
}
document.addEventListener("click", (event) => {
  const path = (event.target as Element).closest<SVGPathElement>(
    ".anatomy [data-region]",
  );
  if (path?.dataset.region && muscle[path.dataset.region]) {
    inspect(path.dataset.region);
    if (document.querySelector("[data-zoom][aria-pressed=true]"))
      document
        .querySelector("#region-inspector")
        ?.scrollIntoView({ block: "nearest" });
  }
});
document.addEventListener("change", (event) => {
  const field = event.target as HTMLSelectElement;
  if (field.id === "zone") inspect(field.value);
  if (field.id === "zone-window") {
    windowKey = field.value;
    inspect(zone);
  }
});

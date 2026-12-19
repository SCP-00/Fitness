import {
  db,
  fmt,
  dateLabel,
  metrics,
  unit,
  esc,
  type State,
} from "../model.js";
import { describe, updateGuide } from "./protocol.js";
type Entry = State["entries"][number];
const sets: Record<string, string[]> = {
  general: ["height", "weight", "body_fat_percentage", "body_fat_measured"],
  torso: ["waist", "abdomen", "hip", "hip_upper", "chest", "neck", "shoulder"],
  limb: ["wrist", "forearm", "biceps", "triceps", "thigh", "calf"],
  lengths: [
    "arm_span",
    "stature_sitting",
    "subischial_leg_length",
    "upper_arm_length",
    "forearm_length",
    "grip_radius",
    "hand_length",
    "thigh_length",
    "lower_leg_length",
    "foot_length",
  ],
  widths: ["biacromial", "wrist_breadth", "malleolar_breadth", "hand_width"],
};
const categories: Record<string, string> = {
  all: "Todas",
  general: "Generales",
  torso: "Torso y cadera",
  limb: "Extremidades",
  sides: "Por lado",
  lengths: "Longitudes",
  widths: "Anchuras",
};
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
function cards(search = "", category = "all") {
  const items = Object.entries(metrics).filter(
    ([k, label]) =>
      (category === "all" ||
        (category === "sides"
          ? /[LR]$/.test(k)
          : sets[category]?.includes(k))) &&
      normalize(label).includes(normalize(search)),
  );
  return (
    items
      .map(([k, label]) => {
        const [a, b] = db.entries.filter((e) => e.kind === k);
        const change =
          a && b
            ? a.sample?.method !== b.sample?.method
              ? "Otro método"
              : (a.value > b.value ? "+" : "") +
                fmt(a.value - b.value) +
                " " +
                unit(k)
            : a
              ? dateLabel(a.at)
              : "Añadir";
        return `<button type="button" data-action="measure-${k}" class="metric"><b>${label}</b><strong>${a ? fmt(a.value) + " " + unit(k) : "—"}</strong><small>${change}</small></button>`;
      })
      .join("") ||
    "<p>Ninguna medida coincide. Prueba otra palabra o cambia de categoría.</p>"
  );
}
export function bodyLibrary() {
  return `<section><div class="spread"><h2>Medidas corporales</h2><button class="primary" type="button" data-action="measure">+ Nueva medida</button></div><p>Elige una medida para ver dónde colocar el instrumento y registrar una lectura.</p>
 <div class="pair"><label>Buscar medida<input type="search" id="measure-search" placeholder="Ej. brazo o cintura"></label>
 <label>Categoría<select id="measure-group">${Object.entries(categories)
   .map(([key, title]) => `<option value="${key}">${title}</option>`)
   .join("")}</select></label></div>
 <div class="metrics">${cards()}</div></section>`;
}
document.addEventListener("input", (e) => {
  if (
    !["measure-search", "measure-group"].includes(
      (e.target as HTMLInputElement).id,
    )
  )
    return;
  document.querySelector(".metrics")!.innerHTML = cards(
    document.querySelector<HTMLInputElement>("#measure-search")!.value,
    document.querySelector<HTMLSelectElement>("#measure-group")!.value,
  );
});
export function timeline(entries: Entry[]) {
  return `<details class="timeline"><summary>Ver lecturas y correcciones · ${entries.length}</summary>
 ${entries
   .map(
     (
       e,
     ) => `<article><div class="spread"><span>${dateLabel(e.at)} · <b>${fmt(e.value)} ${unit(e.kind)}</b></span>
 ${e.sample ? `<button type="button" class="link" data-action="amend-${esc(e.id)}">Corregir</button>` : ""}</div><p>${esc(e.note)}</p>
 ${describe(e.sample)}${(e.revisions || []).map((item) => `<p class="micro">Antes de corregir el ${dateLabel(item.edited)} · ${fmt(item.value)} ${unit(e.kind)} · ${esc(item.note)}</p>${describe(item.sample)}`).join("")}</article>`,
   )
   .join("")}</details>`;
}
export function fillCorrection(form: HTMLFormElement, e: Entry) {
  if (!e.sample) return;
  const field = (k: string) => form.elements.namedItem(k) as HTMLInputElement;
  form.dataset.amend = e.id;
  field("kind").disabled = true;
  field("method").value = e.sample.method;
  field("note").value = e.note;
  e.sample.readings.forEach(
    (v, i) => (field(["amount", "repeat", "third"][i]).value = fmt(v)),
  );
  form.querySelector("h2")!.textContent = "Corregir · " + dateLabel(e.at);
  updateGuide(form);
}

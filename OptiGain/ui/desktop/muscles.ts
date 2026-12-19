import { atlas } from "./atlas.js";
import { names, esc } from "../model.js";
export const muscle: Record<string, string> = {
  serratus: "Serrato anterior",
  soleus: "Sóleo",
  shin: "Tibial anterior",
  scapula: "Región escapular",
  chest: "Pectorales",
  shoulder: "Deltoides",
  biceps: "Bíceps",
  triceps: "Tríceps",
  fore: "Antebrazo",
  abs: "Abdominales",
  side: "Oblicuos",
  lat: "Dorsales",
  trap: "Trapecio",
  back: "Erectores",
  glute: "Glúteos",
  quad: "Cuádriceps",
  adductor: "Aductores",
  ham: "Isquiotibiales",
  calf: "Gemelos",
};
export {roles} from "./roles.js";
import {roles} from "./roles.js";
export function bodyChoice() {
  return localStorage.getItem("fb-figure") === "woman" ? "woman" : "man";
}
export function figureControls() {
  return `<div class="switch" role="group" aria-label="Figura anatómica">${["man", "woman"].map((k, i) => `<button type="button" data-figure="${k}" aria-pressed="${bodyChoice() === k}">${i ? "Mujer" : "Hombre"}</button>`).join("")}</div>`;
}
export function drawFigure(rear: boolean, level: (name: string) => number) {
  const kind = bodyChoice(),
    x = kind === "woman" ? (rear ? 1059 : 469) : rear ? 796 : 245;
  const paths = Object.entries(atlas[kind][Number(rear)])
    .map(([name, d]) => {
      const label = muscle[name];
      return `<path class="part ${level(name) >= 0 ? "lit tone" + level(name) : name === "base" ? "base" : ""}" data-region="${name}" d="${d}">${label ? `<title>${label}</title>` : ""}</path>`;
    })
    .join("");
  return `<g transform="translate(${-x} 0)">${paths}</g>`;
}
export function muscleMap(id: string) {
  const lists = (roles[id] || ["", "", ""]).map((x) =>
    x.split(" ").filter(Boolean),
  );
  const level = (k: string) => lists.findIndex((list) => list.includes(k));
  return `<div class="atlas-bar">${figureControls()}<button type="button" class="link" data-zoom aria-pressed="false">Ampliar</button></div>
 <svg class="anatomy" viewBox="0 0 1080 1080" role="img" aria-label="${esc(names[id] || "Movimiento")} · ${bodyChoice() === "man" ? "hombre" : "mujer"}, de frente y de espalda">
 ${[false, true].map((rear, i) => `<g transform="translate(${i ? 809 : 271} 0)">${drawFigure(rear, level)}<text y="1062" text-anchor="middle" font-size="29" letter-spacing="4" fill="var(--muted)">${rear ? "POSTERIOR" : "ANTERIOR"}</text></g>`).join("")}</svg>
 <div class="legend">${lists.map((list, i) => (list.length ? `<p><i class="tone${i}"></i><b>${["Principal", "Secundario", "Estabilizador"][i]}</b> · ${list.map((k) => muscle[k]).join(", ")}</p>` : "")).join("")}</div>
 <p class="micro">Función estimada por ejercicio. La figura elegida solo cambia la ilustración. No mide activación eléctrica.</p>`;
}

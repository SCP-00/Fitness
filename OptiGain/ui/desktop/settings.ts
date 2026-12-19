import { calculator, appliedKit } from "./kit.js";
import {
  db,
  goals,
  groups,
  gearNames,
  fixed,
  fmt,
  places,
  levels,
  parseNumberInput,
  type State,
  type Gear,
} from "../model.js";
import { icon } from "./art.js";
function choices(
  key: string,
  title: string,
  value: string | number,
  list: Record<string, string>,
  notes: string[] = [],
  icons: string[] = [],
) {
  return `<fieldset class="pick ${key}"><legend>${title}</legend><div>${Object.entries(
    list,
  )
    .map(
      ([id, label], i) =>
        `<label><input type="radio" name="${key}" value="${id}" ${String(value) === id ? "checked" : ""}>${icons[i] ? icon(icons[i]) : ""}<b>${label}</b>${notes[i] ? `<span>${notes[i]}</span>` : ""}</label>`,
    )
    .join("")}</div></fieldset>`;
}
export function profileCards() {
  return (
    choices(
      "goal",
      "Objetivo principal",
      db.goal,
      goals,
      [
        "Ganar músculo",
        "Mover más peso",
        "Crear una rutina",
        "Sostener el esfuerzo",
      ],
      ["gear", "bolt", "history", "run"],
    ) +
    choices("focus", "Prioridad del plan", db.focus, {
      all: "Equilibrada",
      ...groups,
    }) +
    choices(
      "technique",
      "Dominio técnico",
      db.technique,
      { 1: "Aprendiendo", 2: "Intermedio", 3: "Avanzado" },
      ["Movimientos sencillos", "Domino lo básico", "Variantes complejas"],
    ) +
    choices(
      "condition",
      "Ritmo de entrenamiento",
      db.condition,
      { 1: "Estoy retomando", 2: "Entreno regularmente", 3: "Alto volumen" },
      ["Una serie por ejercicio", "Hasta dos series", "Hasta tres series"],
    ) +
    '<p class="micro">Puedes retomar con pocas series aunque tengas experiencia técnica. El tiempo disponible y la energía de hoy también influyen.</p>'
  );
}
const sections = [
  ["Pesas", "dumbbells single barbell"],
  ["Calistenia", "bar parallel lowbar"],
  ["Accesorios", "mat rope band"],
  ["Máquinas", ""],
  ["Parque", "parkrow parkpress parklegs"],
];
const manual = sections.flatMap(([, keys]) => keys.split(" "));
sections[3][1] = Object.keys(gearNames)
  .filter((k) => !manual.includes(k))
  .join(" ");
const captions: Record<string, string> = {
  dumbbells: "Peso de cada mancuerna",
  single: "Peso de la mancuerna",
  barbell: "Incluye la barra y los discos",
  assist: "Peso de asistencia",
  bar: "Dominadas y suspensiones",
  parallel: "Fondos y soportes",
  lowbar: "Remo invertido",
  mat: "Trabajo en el suelo",
  rope: "Saltos y cardio",
  band: "Resistencia elástica",
  legcurl: "Trabajo de isquiotibiales",
  legextension: "Trabajo de cuádriceps",
  chest: "Empuje horizontal",
  machinerow: "Tirón horizontal",
  cable: "Curl de bíceps con barra recta",
  pulley: "Jalón al pecho",
  legpress: "Empuje de piernas",
};
const drawings: Record<string, string> = {
  dumbbells:
    "M10 8v12m20-12v12M6 11v6m28-6v6M10 14h20M10 23v12m20-12v12M6 26v6m28-6v6M10 29h20",
  single: "M5 17v7m4-10v13m4-16v19m14-19v19m4-16v13m4-10v7M13 20h14",
  barbell: "M7 33V11m26 22V11M3 14h34M10 24h20M17 24v9m9-9v9M5 10v8m30-8v8",
  bar: "M7 34V10h26v24M3 13l5-5h24l5 5M7 20h2m22 0h2",
  parallel: "M6 33V20l11-7v13M23 33V20l11-7v13M4 21l15-9m2 9 15-9",
  lowbar: "M6 33V17h28v16M3 17h34M3 33h6m22 0h6",
  mat: "M5 10v19a5 5 0 0 0 5 5h24V15H10a5 5 0 1 1 5-5v5M10 10h1m7 10h11m-11 4h11",
  rope: "M9 25C3 8 13 6 20 6s17 2 11 19M7 24l5-1 2 10-5 1zm26 0-5-1-2 10 5 1z",
  band: "M12 31C1 26 15 3 26 8s-3 28-14 23zM14 27C9 24 20 10 24 12s-5 18-10 15z",
  chest: "M6 33h28M11 33V6h11l5 11h5M15 12v13h11m-6 0v8M6 11v15h5",
  cable: "M6 34h28M9 34V6h13v24H9M22 28l9-12m-6 0h12M12 12h7M12 17h7M12 22h7",
  pulley: "M8 34V6h19v6m-8 3 5-3h6l5 3M6 34h28m-11 0v-8m-6 0h12M12 10v18H8",
  legpress: "M4 34h32M7 31l21-22M20 6l13 13M6 18l6 12h10M26 13l8 21",
  assist: "M7 34V7h26v27M3 11l5-5h24l5 5M15 21h10v6H15zm5 6v7M4 34h32",
  legextension:
    "M7 34h28M11 34V7h5M14 12l3 11h10l4 7M20 23v11M28 30a3 3 0 1 1 6 0 3 3 0 1 1-6 0",
  legcurl:
    "M6 34h28M11 34V7h6M15 11l3 11h10l6-4M20 22v12M22 16h6m2 2a3 3 0 1 1 6 0 3 3 0 1 1-6 0",
  machinerow: "M4 34h32M9 34V22h10M22 14v7M14 9l4 12h8v12M33 33l-3-19h-5",
  parkrow: "M6 33h28M11 33v-9h8M25 33V8m-8 5h11l4 7M18 20l6-7",
  parklegs: "M7 33h26M10 33V18h12M18 18l6 10M30 33V8l-6 18M17 28h11",
  parkpress: "M5 33h30M12 33V8l13 6 5 4M15 11v13h10M30 18l-6 8",
};
const drawing = (k: string) =>
  `<svg aria-hidden="true" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="${drawings[k] ?? drawings.chest}"/></svg>`;
const itemName = (key: string) => gearNames[key].split(" · ")[0];
const normalized = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
function panel(location: string, kit: string) {
  const gear = db.gear[location];
  return `<div class="inventory-pane" data-at="${location}">
 <div class="inventory-browser"><div class="inventory-list">${sections
   .map(
     ([category, keys], i) =>
       `<div class="inventory-section" data-category="${i + 1}"><h3>${category}</h3><div>${keys
         .split(" ")
         .filter((k) => gearNames[k])
         .map((k) => {
           const unit = gearNames[k].split(" · ")[1] || "";
           return `<div class="item-tile" data-key="${k}"><label>
 <span class="item-drawing">${drawing(k)}</span><span>${itemName(k)}<small>${captions[k] ?? (unit ? "Carga en kg" : "Sin discos")}</small></span><input type="checkbox" name="tools" value="${k}" ${gear[k] ? "checked" : ""}></label>
 ${
   fixed.includes(k)
     ? ""
     : `<div class="load-editor" ${gear[k] ? "" : "hidden"}><div><span>${unit}</span><button type="button" data-range="${k}">Crear rango</button></div>
 <input aria-label="Pesos · ${gearNames[k]}" name="${k}" value="${(gear[k] || []).map((n) => fmt(n / 1000)).join("; ")}" placeholder="5; 7,5; 10" aria-describedby="hint-${k}">
 <span id="hint-${k}">Separa los pesos con ;</span></div>`
 }
 </div>`;
         })
         .join("")}</div></div>`,
   )
   .join("")}
 <div id="empty-kit" hidden><h3>Sin resultados</h3><p>Prueba con otro nombre o cambia el filtro.</p><button type="button" data-reset-gear>Ver todo</button></div>
 </div>${kit}</div>
 <div class="inventory-summary">
 <div class="gear-overview">
 <small>Mi equipo · ${places[location]}</small>
 <h3 id="selected-count" aria-live="polite"></h3>
 <span>${icon("check")} Peso corporal incluido</span>
 </div>
 <div class="gear-selected"></div>
 <button type="button" data-studio="rack">${icon("gear")} Ver equipo 3D</button>
 </div></div>`;
}
export function inventory(kit: string) {
  return `<div class="gear-controls">
 <div class="gear-locations">${Object.entries(places)
   .map(
     ([k, name]) =>
       `<button type="button" data-venue="${k}">${icon(k === "home" ? "home" : k === "gym" ? "gear" : "sun")}${name}</button>`,
   )
   .join("")}</div>
 <label class="gear-find"><span class="sr">Buscar equipo</span><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg><input type="search" placeholder="Buscar equipo"></label>
 </div>
 <div class="filters">${["Todo", ...sections.map(([label]) => label), "En uso"].map((name, i) => `<button type="button" data-filter="${i}">${name}</button>`).join("")}</div>
 ${panel(db.location, kit)}
 <div class="gear-save-hint"></div>`;
}
type Draft = {
  panes: Map<string, HTMLElement>;
  switchTo: (location: string) => void;
  reveal: (key: string) => void;
};
const drafts = new WeakMap<HTMLFormElement, Draft>();

function listWeights(input: HTMLInputElement) {
  return levels(input.value.replaceAll("\n", ";"));
}

export function collectInventory(form: HTMLFormElement): Partial<State> {
  const draft = drafts.get(form)!;
  const gear = { ...db.gear };
  const kits = { ...db.kits };
  const location =
    form.querySelector<HTMLElement>(".inventory-pane")!.dataset.at!;
  for (const [venue, pane] of draft.panes) {
    const next: Gear = {};
    for (const cb of pane.querySelectorAll<HTMLInputElement>(
      "[name=tools]:checked",
    )) {
      const k = cb.value;
      if (fixed.includes(k)) {
        next[k] = [0];
        continue;
      }
      const input = pane.querySelector<HTMLInputElement>('[name="' + k + '"]')!;
      try {
        next[k] = listWeights(input);
      } catch {
        draft.switchTo(venue);
        draft.reveal(k);
        input.setAttribute("aria-invalid", "true");
        input.focus();
        throw Error(
          places[venue] +
            " · " +
            itemName(k) +
            ". Escribe los pesos en kg. Ejemplo 5; 7,5; 10.",
        );
      }
    }
    gear[venue] = next;
    const kit = appliedKit(pane);
    if (kit) kits[venue] = kit;
  }
  return { location, gear, ...(Object.keys(kits).length ? { kits } : {}) };
}

function renderLoads(tile: HTMLElement) {
  const editor = tile.querySelector<HTMLElement>(".load-editor");
  if (!editor) return;
  const input = editor.querySelector("input")!;
  const hint = editor.querySelector<HTMLSpanElement>("[id^=hint]")!;
  const active = tile.querySelector<HTMLInputElement>("[name=tools]")!.checked;
  editor.hidden = !active;
  input.hidden = !active;
  if (!active) return;
  try {
    const loads = listWeights(input);
    const visible =
      loads.length > 4 ? [loads[0], loads[1], loads.at(-1)!] : loads;
    hint.innerHTML =
      visible
        .map(
          (g, i) =>
            `${i === 2 && loads.length > 4 ? "…" : ""}<i>${fmt(g / 1000)} kg</i>`,
        )
        .join("") + (loads.length > 4 ? " · " + loads.length + " pesos" : "");
    input.removeAttribute("aria-invalid");
  } catch {
    hint.textContent = input.value.trim()
      ? "Revisa los pesos. Ejemplo 5; 7,5; 10"
      : "Separa los pesos con punto y coma.";
  }
}

function showRange(tile: HTMLElement) {
  const open = tile.querySelector<HTMLElement>(".gear-range");
  const btn = tile.querySelector<HTMLButtonElement>("[data-range]")!;
  if (open) {
    open.remove();
    btn.textContent = "Crear rango";
    return;
  }
  btn.textContent = "Cerrar rango";
  tile.querySelector(".load-editor")!.insertAdjacentHTML(
    "beforeend",
    `<div class="gear-range">
 <p>Lista de pesos en kg</p>
 <div>${["Desde", "Hasta", "Salto"].map((name, i) => `<label>${name}<input aria-label="${name}" inputmode="decimal" placeholder="${["5", "50", "2,5"][i]}"></label>`).join("")}</div>
 <span aria-live="polite">Ejemplo de 5 a 50 kg, de 2,5 en 2,5.</span>
 <button type="button" data-use-range>Reemplazar lista</button></div>`,
  );
  const range = tile.querySelector<HTMLElement>(".gear-range")!;
  const fields = Array.from(range.querySelectorAll("input"));
  fields[0].focus();
  range.scrollIntoView({ block: "nearest" });
  range.querySelector<HTMLButtonElement>("[data-use-range]")!.onclick = () => {
    try {
      const [a, b, step] = fields.map((f) =>
        Math.round(parseNumberInput(f.value) * 1000),
      );
      if (a > b || (b - a) % step !== 0)
        throw Error("El salto debe llegar exactamente al peso final.");
      const size = (b - a) / step + 1;
      if (size > 500) throw Error("Usa un rango de hasta 500 pesos.");
      const input = tile.querySelector<HTMLInputElement>(".load-editor>input")!;
      input.value = Array.from({ length: size }, (_, i) =>
        fmt((a + i * step) / 1000),
      ).join("; ");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      showRange(tile);
      input.focus();
    } catch (error) {
      range.querySelector("span")!.textContent = (error as Error).message;
    }
  };
}
export function bindInventory() {
  const form = document.querySelector<HTMLFormElement>("#gear")!;
  const search = form.querySelector<HTMLInputElement>('[type="search"]')!;
  const result = form.querySelector("output")!;
  const venues = form.querySelectorAll<HTMLButtonElement>("[data-venue]");
  const filters = form.querySelectorAll<HTMLButtonElement>("[data-filter]");
  let pane = form.querySelector<HTMLElement>(".inventory-pane")!;
  let mode = 0;
  const panes = new Map([[db.location, pane]]);
  const heading = form.querySelector("h2")!;
  heading.textContent = "Mi equipo";
  function updateSummary() {
    const selected = Array.from(
      pane.querySelectorAll<HTMLInputElement>("[name=tools]:checked"),
    );
    pane.querySelector("#selected-count")!.textContent =
      selected.length === 1
        ? "1 seleccionado"
        : selected.length + " seleccionados";
    pane.querySelector(".gear-selected")!.innerHTML =
      selected
        .map((cb) => {
          const k = cb.value;
          let note = "Disponible";
          if (!fixed.includes(k)) {
            try {
              const loads = listWeights(
                pane.querySelector<HTMLInputElement>('[name="' + k + '"]')!,
              );
              note =
                loads.length > 1
                  ? loads.length +
                    " pesos · " +
                    fmt(loads[0] / 1000) +
                    " – " +
                    fmt(loads.at(-1)! / 1000) +
                    " kg"
                  : fmt(loads[0] / 1000) + " kg";
            } catch {
              note = "Falta indicar los pesos";
            }
          }
          return `<button type="button" data-reveal="${k}"><span>${itemName(k)}<small>${note}</small></span>${icon("go")}</button>`;
        })
        .join("") ||
      "<p>Marca lo que tienes en este lugar para adaptar los ejercicios.</p>";
  }
  function update() {
    const query = normalized(search.value);
    let visible = 0;
    venues.forEach((btn) =>
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.venue === pane.dataset.at),
      ),
    );
    filters.forEach((btn, i) =>
      btn.setAttribute("aria-pressed", String(mode === i)),
    );
    pane
      .querySelectorAll<HTMLElement>(".inventory-section")
      .forEach((group, i) => {
        let count = 0;
        group.querySelectorAll<HTMLElement>(".item-tile").forEach((tile) => {
          const k = tile.dataset.key!;
          const matches = normalized(
            [gearNames[k], sections[i][0], captions[k]].join(" "),
          ).includes(query);
          const active =
            mode === sections.length + 1
              ? !!tile.querySelector(":checked")
              : mode === 0 || mode === i + 1;
          tile.hidden = !matches || !active;
          if (!tile.hidden) count++;
          renderLoads(tile);
        });
        group.hidden = !count;
        visible += count;
      });
    pane.querySelector<HTMLElement>("#empty-kit")!.hidden = !!visible;
    pane.querySelector<HTMLElement>("#kit")!.hidden =
      !!query || !(mode === 0 || mode === 1);
    form.querySelector(".gear-save-hint")!.textContent =
      "Al guardar, " + places[pane.dataset.at!] + " quedará como lugar activo.";
    updateSummary();
  }
  function filter(i: number) {
    mode = i;
    search.value = "";
    update();
    pane.querySelector(".inventory-browser")!.scrollTop = 0;
  }
  function switchTo(location: string) {
    if (location === pane.dataset.at) return;
    let next = panes.get(location);
    if (!next) {
      const template = document.createElement("template");
      template.innerHTML = panel(location, calculator(location));
      next = template.content.firstElementChild as HTMLElement;
      panes.set(location, next);
    }
    result.textContent = "";
    pane.replaceWith(next);
    pane = next;
    filter(0);
  }
  function reveal(k: string) {
    filter(0);
    const tile = pane.querySelector<HTMLElement>('[data-key="' + k + '"]')!;
    (
      tile.querySelector<HTMLInputElement>(".load-editor>input") ??
      tile.querySelector("input")!
    ).focus({ preventScroll: true });
    tile.scrollIntoView({ block: "nearest" });
  }
  drafts.set(form, { panes, switchTo, reveal });
  venues.forEach((btn) => (btn.onclick = () => switchTo(btn.dataset.venue!)));
  filters.forEach((btn, i) => (btn.onclick = () => filter(i)));
  form.addEventListener("change", (e) => {
    if ((e.target as HTMLInputElement).name === "tools") {
      result.textContent = "";
      update();
    }
  });
  form.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    if (t === search) {
      mode = 0;
      update();
      pane.querySelector(".inventory-browser")!.scrollTop = 0;
    }
    if (t.matches(".load-editor>input")) {
      result.textContent = "";
      renderLoads(t.closest<HTMLElement>(".item-tile")!);
      updateSummary();
    }
  });
  form.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const t = e.target as HTMLInputElement;
    if (t === search || t.matches("#kit input,.gear-range input")) {
      e.preventDefault();
      if (t.closest("#kit"))
        pane.querySelector<HTMLButtonElement>("#calculate")!.click();
      t.closest(".gear-range")
        ?.querySelector<HTMLButtonElement>("[data-use-range]")
        ?.click();
    }
  });
  form.addEventListener("click", (e) => {
    const btn = (e.target as Element).closest("button");
    if (btn?.hasAttribute("data-reset-gear")) filter(0);
    if (btn?.dataset.reveal) reveal(btn.dataset.reveal);
    if (btn?.dataset.range) showRange(btn.closest<HTMLElement>(".item-tile")!);
  });
  form.addEventListener("weights-applied", () => {
    result.textContent = "";
    update();
  });
  update();
}

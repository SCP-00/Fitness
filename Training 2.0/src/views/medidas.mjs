import { COMPOSITION_ESTIMATES, MEASUREMENT_CATALOG, PRIORITY_MEASUREMENT_IDS, storageIdFor } from "../domain/measurement-catalog.mjs";
import {
  button,
  el,
  fmt,
  shortDate,
  trackingUI,
  usesImperial,
} from "./historial.mjs";

const tabs = [
  { id: "perimeters", label: "Perímetros" },
  { id: "skinfolds", label: "Pliegues" },
  { id: "breadths", label: "Anchuras" },
  { id: "lengths", label: "Longitudes y básicas" },
  { id: "composition", label: "Composición" },
];

const priorityIds = PRIORITY_MEASUREMENT_IDS.map((id) => id === "biceps" ? "arm" : id);
const families = { perimeter: "perimeters", breadth: "breadths", skinfold: "skinfolds", length: "lengths" };
const instruments = { tape: "Cinta métrica", anthropometer: "Antropómetro", caliper: "Calibre", scale: "Báscula", stadiometer: "Estadiómetro" };

const measures = MEASUREMENT_CATALOG.map((entry) => {
  const figure = entry.id === "waist" ? "waist" : entry.id === "biceps" ? "arm" : null;
  return {
    id: entry.id === "biceps" ? "arm" : entry.id,
    type: entry.id,
    label: entry.id === "shoulders" ? "Perímetro de hombros" : entry.id === "biacromial" ? "Anchura biacromial" : entry.label,
    family: families[entry.family],
    unit: entry.unit,
    sides: entry.sides,
    figure,
    methodLabel: (entry.family === "skinfold" ? "Plicómetro" : instruments[entry.method]) ?? "Lectura manual",
    guideStatus: figure ? "Guía revisada" : "Guía visual pendiente",
    notes: entry.id === "shoulders"
      ? "La guía del perímetro está pendiente. La anchura biacromial se consulta en la pestaña Anchuras."
      : entry.guide.note ?? entry.note,
  };
});

const methods = {
  weight: ["Báscula · misma hora y condiciones", "Otro método documentado"],
  waist: ["F3/Navy", "Otro método documentado"],
  biceps: ["BodyLab · brazo relajado", "Otro método documentado"],
  hips: ["Cinta horizontal · punto más ancho", "Otro método documentado"],
};

function methodsFor(measure) {
  return methods[measure.type] ?? [measure.methodLabel, "Otro método documentado"];
}

function storedType(state, measure) {
  return storageIdFor(measure.type, trackingUI(state).measures.sides?.[measure.id]);
}

function parseDecimal(raw) {
  const normalized = String(raw).trim().replace(/\s+/g, "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function latest(type, state) {
  return [...(state.measurements ?? [])]
    .filter((row) => row.type === type || (type === "biceps" && row.type === "arm"))
    .sort((a, b) => String(a.day).localeCompare(String(b.day)));
}

function measureById(id) {
  return measures.find((item) => item.id === id) ?? measures[0];
}

function unitOptions(state, measure) {
  const units = measure.unit === "kg" ? ["kg", "lb"] : [measure.unit, "in"];
  return usesImperial(state) ? units.reverse() : units;
}

function factorToBase(measure, unit) {
  if (unit === "lb") return 1 / 2.2046226218;
  if (unit === "in") return measure.unit === "mm" ? 25.4 : 2.54;
  return 1;
}

function toBase(measure, value, unit) {
  return value * factorToBase(measure, unit);
}

function displayUnit(state, measure) {
  return unitOptions(state, measure)[0];
}

function fromBase(state, measure, value, unit = displayUnit(state, measure)) {
  return value / factorToBase(measure, unit);
}

function measureText(state, measure, value) {
  return `${fmt(fromBase(state, measure, value))} ${displayUnit(state, measure)}`;
}

function draftFor(state, measure) {
  const ui = trackingUI(state).measures;
  const type = storedType(state, measure);
  const existing = ui.drafts[type];
  if (existing) return existing;
  const last = latest(type, state).at(-1);
  const units = unitOptions(state, measure);
  const unit = units.includes(last?.unit) ? last.unit : units[0];
  const draft = {
    value: last ? String(fromBase(state, measure, last.value, unit)).replace(".", ",") : "",
    unit,
    method: last?.method ?? methodsFor(measure)[0],
    day: last?.day ?? state.today,
    editingId: last?.id ?? null,
    addingNew: false,
  };
  ui.drafts[type] = draft;
  return draft;
}

function pendingCard(title, lines) {
  const card = el("div", "st-card st-pending");
  card.append(el("span", "st-pill st-pill-pending", "Pendiente de validación"), el("h2", "st-card-title", title));
  const list = el("ul", "st-bullets");
  for (const line of lines) list.append(el("li", null, line));
  card.append(list);
  return card;
}

function figure(src, alt, className, overlaySrc) {
  const wrap = el("div", "r2-guide-figure");
  const image = el("img", `r2-guide-image ${className}`);
  image.src = src;
  image.alt = alt;
  wrap.append(image);
  if (overlaySrc) {
    const marks = el("img", "r2-guide-overlay");
    marks.src = overlaySrc;
    marks.alt = "";
    marks.setAttribute("aria-hidden", "true");
    wrap.append(marks);
  }
  return wrap;
}

function guideCard(state, ctx, measure) {
  const ui = trackingUI(state).measures;
  const card = el("div", "st-card st-guide-card");
  card.append(el("span", "st-pill st-pill-reviewed", "Guía revisada · recurso propio"), el("h2", "st-card-title", `${measure.label}: dónde y cómo medir`));

  if (measure.figure === "waist") {
    const male = ui.sex !== "female";
    const sexBar = el("div", "st-controls");
    for (const option of [
      { id: "male", label: "Hombres" },
      { id: "female", label: "Mujeres" },
    ]) {
      const active = (option.id === "female") !== male;
      const node = button(option.label, () =>
        ctx.update((draft) => {
          trackingUI(draft).measures.sex = option.id;
        }), `st-btn st-btn-small${active ? " st-btn-primary" : ""}`,
      );
      node.setAttribute("aria-pressed", String(active));
      sexBar.append(node);
    }
    card.append(sexBar);
    card.append(
      figure(
        male ? "./assets/measurements/cintura-hombres.webp" : "./assets/measurements/cintura-mujeres.webp",
        male ? "Cintura en hombres: cinta horizontal en el punto revisado del ombligo" : "Cintura en mujeres: cinta horizontal en el punto más estrecho",
        "r2-guide-waist",
        male ? "./assets/measurements/cintura-hombres-marcas.svg" : "./assets/measurements/cintura-mujeres-marcas.svg",
      ),
    );
    card.append(
      el(
        "dl",
        "st-guide",
        el("dt", null, "Punto anatómico"),
        el("dd", null, male
          ? "Hombres: centro del ombligo (protocolo histórico de cintura)."
          : "Mujeres: punto más estrecho del torso (cintura natural)."),
        el("dt", null, "Postura y cinta"),
        el("dd", null, "De pie, abdomen relajado; cinta paralela al suelo, sobre la piel y sin hundirla. Lee al final de una exhalación normal."),
        el("dt", null, "Momento e instrumento"),
        el("dd", null, "Cinta métrica flexible no extensible; por la mañana, en ayunas y antes de entrenar."),
        el("dt", null, "Réplicas"),
        el("dd", null, "Dos medidas por sitio; si difieren más de 1 cm, toma una tercera y promedia."),
        el("dt", null, "Límite"),
        el("dd", null, "La cintura es una medición directa. El %grasa por perímetros Navy es una estimación con error publicado (±3,5 %)."),
      ),
    );
    card.append(el("p", "st-note", "Guía del paquete revisado, estado «marcar»: las marcas ayudan a localizar el punto, pero no sustituyen al texto. En hombres comprueba que la marca no tape el ombligo; en mujeres, que no desplace la cinta de la zona estrecha."));
  } else {
    card.append(
      figure("./assets/measurements/brazo-relajado.svg", "Brazo relajado: acromion, punto medio y pliegue del codo", "r2-guide-arm"),
      el("p", "st-note", "1. Acromion · 2. Punto medio · 3. Pliegue del codo"),
      el(
        "dl",
        "st-guide",
        el("dt", null, "Instrumento"),
        el("dd", null, "Cinta métrica flexible no extensible."),
        el("dt", null, "Punto anatómico"),
        el("dd", null, "Punto medio entre el acromion y el pliegue del codo, según BodyLab."),
        el("dt", null, "Postura"),
        el("dd", null, "Brazo colgando de forma natural, con el codo estirado."),
        el("dt", null, "Método"),
        el("dd", null, "Rodea el brazo en la marca con la cinta perpendicular a su eje."),
      ),
      el("p", "st-note", "Esquema propio del paquete revisado; la revisión del atlas unifica bíceps y tríceps en este mismo perímetro relajado."),
    );
  }
  card.append(
    el("p", "st-note", "Tensión de la cinta: floja, ajustada y demasiado apretada."),
    figure("./assets/measurements/tension-cinta.svg", "Comparación de tres tensiones de la cinta sobre el mismo perímetro", "r2-guide-tension"),
  );
  return card;
}

function formCard(state, ctx, measure) {
  const card = el("form", "st-card st-measure-form");
  const draft = draftFor(state, measure);
  card.append(el("h2", "st-card-title", `${measure.label}: registrar y editar`));
  card.append(
    el(
      "p",
      "st-note",
      draft.addingNew
        ? "Modo nueva lectura: se creará una fila nueva al guardar."
        : `Modo edición: se actualiza la lectura ${draft.editingId ?? "más reciente"} sin duplicarla.`,
    ),
  );

  const valueField = el("label", "st-field");
  valueField.append(el("span", "st-label", "Valor (unidad elegida)"));
  const valueInput = el("input", "st-input");
  valueInput.id = "st-measure-value";
  valueInput.name = "value";
  valueInput.type = "text";
  valueInput.inputMode = "decimal";
  valueInput.autocomplete = "off";
  valueInput.value = draft.value;
  valueInput.addEventListener("input", () =>
    ctx.update((next) => {
      draftFor(next, measure).value = valueInput.value;
    }, { redraw: false }),
  );
  valueField.append(valueInput);

  const unitField = el("label", "st-field");
  unitField.append(el("span", "st-label", "Unidad elegida"));
  const unitSelect = el("select", "st-select");
  unitSelect.name = "unit";
  for (const unit of unitOptions(state, measure)) {
    const option = el("option", null, unit);
    option.value = unit;
    option.selected = draft.unit === unit;
    unitSelect.append(option);
  }
  unitSelect.addEventListener("change", () =>
    ctx.update((next) => {
      const current = draftFor(next, measure);
      const value = parseDecimal(current.value);
      if (value !== null) {
        const converted = fromBase(next, measure, toBase(measure, value, current.unit), unitSelect.value);
        current.value = String(Number(converted.toFixed(6))).replace(".", ",");
        valueInput.value = current.value;
      }
      current.unit = unitSelect.value;
    }, { redraw: false }),
  );
  unitField.append(unitSelect);

  const methodField = el("label", "st-field");
  methodField.append(el("span", "st-label", "Método"));
  const methodSelect = el("select", "st-select");
  methodSelect.name = "method";
  for (const method of methodsFor(measure)) {
    const option = el("option", null, method);
    option.value = method;
    option.selected = draft.method === method;
    methodSelect.append(option);
  }
  methodSelect.addEventListener("change", () =>
    ctx.update((next) => {
      draftFor(next, measure).method = methodSelect.value;
    }, { redraw: false }),
  );
  methodField.append(methodSelect);

  const dayField = el("label", "st-field");
  dayField.append(el("span", "st-label", "Fecha base · medición"));
  const dayInput = el("input", "st-input");
  dayInput.name = "day";
  dayInput.type = "date";
  dayInput.value = draft.day;
  dayInput.addEventListener("input", () =>
    ctx.update((next) => {
      draftFor(next, measure).day = dayInput.value;
    }, { redraw: false }),
  );
  dayField.append(dayInput);

  card.append(
    el("div", "r2-form-grid", valueField, unitField, methodField, dayField),
    el(
      "p",
      "st-note",
      `Fecha base: ${draft.day || "sin fecha"} · Unidad elegida: ${unitSelect.value}. Los datos compartidos se guardan en ${measure.unit}; la interfaz puede mostrar otra unidad sin cambiar la medición.`,
    ),
  );

  const actions = el("div", "st-controls");
  actions.append(el("button", null, "Guardar medición"));
  actions.firstChild.type = "submit";
  actions.firstChild.className = "st-btn st-btn-primary";
  const guideToggle = button(
    trackingUI(state).measures.guideOpen ? "Ocultar guía" : "Ver guía",
    () =>
      ctx.update((next) => {
        const ui = trackingUI(next).measures;
        ui.guideOpen = !ui.guideOpen;
      }),
    "st-btn st-btn-small r2-guide-toggle",
  );
  guideToggle.dataset.guideToggle = "true";
  if (measure.figure) actions.append(guideToggle);
  actions.append(
    button("Añadir nueva lectura", () =>
      ctx.update((next) => {
        const nextDraft = draftFor(next, measure);
        nextDraft.addingNew = true;
        nextDraft.editingId = null;
      }), "st-btn st-btn-small"),
  );
  card.append(actions);

  card.addEventListener("submit", (event) => {
    event.preventDefault();
    const current = { ...draftFor(state, measure), value: valueInput.value, day: dayInput.value };
    const value = parseDecimal(current.value);
    if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(current.day || "")) {
      ctx.update((next) => {
        trackingUI(next).measures.message = "Introduce un valor positivo y una fecha válida (puedes usar coma decimal).";
      });
      return;
    }
    const baseValue = toBase(measure, value, current.unit);
    ctx.update((next) => {
      const type = storedType(next, measure);
      const rows = latest(type, next);
      const targetId = current.addingNew ? null : current.editingId ?? rows.at(-1)?.id ?? null;
      const existing = rows.find((row) => row.id === targetId);
      const record = {
        id: existing?.id ?? `r2-${type}-${Date.now()}`,
        type,
        day: current.day,
        value: baseValue,
        unit: current.unit,
        method: current.method,
      };
      if (existing) Object.assign(existing, record);
      else next.measurements.push(record);
      const nextDraft = draftFor(next, measure);
      nextDraft.editingId = record.id;
      nextDraft.addingNew = false;
      nextDraft.value = String(fromBase(next, measure, baseValue, current.unit)).replace(".", ",");
      const supported = latest(type, next).length >= 2;
      trackingUI(next).measures.message = `Guardado: ${fmt(value)} ${current.unit} · ${current.method} · ${current.day}. Sin duplicados.${supported ? " Segunda lectura respaldada." : ""}`;
    });
  });
  if (trackingUI(state).measures.message) {
    card.append(el("p", "st-note st-highlight", trackingUI(state).measures.message));
  }
  return card;
}

function evolutionCard(state, ctx, measure) {
  const card = el("div", "st-card r2-evolution");
  const series = latest(storedType(state, measure), state);
  card.append(el("h2", "st-card-title", `Evolución de ${measure.label.toLowerCase()}`));
  if (series.length < 2) {
    card.append(el("p", "st-note", "Con una sola lectura no hay comparación: no se dibuja una curva de ceros."));
    return card;
  }
  const first = series[0];
  const last = series.at(-1);
  const delta = last.value - first.value;
  const sameMethod = first.method === last.method;
  card.append(
    el(
      "p",
      "st-conclusion",
      `${shortDate(first.day)}: ${measureText(state, measure, first.value)} → ${shortDate(last.day)}: ${measureText(state, measure, last.value)}.${sameMethod ? ` ${delta >= 0 ? "+" : "−"}${fmt(fromBase(state, measure, Math.abs(delta)))} ${displayUnit(state, measure)}` : ""}`,
    ),
  );
  card.append(
    el(
      "p",
      sameMethod ? "st-note st-highlight" : "st-note st-warn",
      `Unidad: ${first.unit} → ${last.unit} · método: ${first.method} → ${last.method}. ${
        sameMethod
          ? first.unit === last.unit
            ? "Misma unidad y método: la comparación es válida."
            : `Las lecturas se comparan en ${displayUnit(state, measure)} con el mismo método.`
          : "Métodos distintos: se muestran las lecturas sin calcular el cambio."
      }`,
    ),
  );
  const wrap = el("div", "st-table-wrap");
  const table = el("table", "st-table");
  const headRow = el("tr");
  for (const title of ["Fecha", "Valor", "Unidad", "Método"]) headRow.append(el("th", null, title));
  headRow.querySelectorAll("th").forEach((th) => th.setAttribute("scope", "col"));
  const body = el("tbody");
  for (const row of series) {
    const tr = el("tr");
    tr.dataset.measureId = row.id;
    tr.append(
      el("td", null, shortDate(row.day)),
      el("td", null, measureText(state, measure, row.value)),
      el("td", null, row.unit),
      el("td", null, row.method),
    );
    body.append(tr);
  }
  table.append(el("thead", null, headRow), body);
  wrap.append(table);
  card.append(wrap);
  return card;
}

function priorityStrip(state, ctx) {
  const current = trackingUI(state).measures.openId;
  const wrap = el("div", "st-card st-priority");
  wrap.append(
    el("h2", "st-card-title", "Empieza por estas cuatro medidas"),
    el("p", "st-note", "Peso, cintura, cadera y brazo relajado. Cada ficha declara si su guía está revisada o pendiente."),
  );
  const grid = el("div", "st-priority-grid");
  for (const id of priorityIds) {
    const item = measureById(id);
    const active = item.id === current;
    const node = button(item.label, () =>
      ctx.update((draft) => {
        const next = trackingUI(draft).measures;
        next.openId = item.id;
        next.tab = item.family;
        next.message = "";
        next.revealGuide = true;
        next.guideOpen = true;
      }), `st-zone st-priority-btn${active ? " st-zone-active" : ""}`,
    );
    node.dataset.quickMeasure = item.id;
    node.setAttribute("aria-pressed", String(active));
    node.append(el("span", "st-note", item.guideStatus));
    grid.append(node);
  }
  wrap.append(grid);
  return wrap;
}

function measurementsPanel(root, ctx) {
  const state = ctx.state;
  const ui = trackingUI(state).measures;
  const catalog = measures.filter((entry) => entry.family === ui.tab);
  const measure = catalog.find((entry) => entry.id === ui.openId) ?? catalog[0];
  const query = (ui.search ?? "").trim().toLocaleLowerCase("es");
  const chips = el("div", "st-zones");
  for (const item of catalog.filter((entry) => !query || entry.label.toLocaleLowerCase("es").includes(query))) {
    const active = item.id === measure.id;
    const node = button(item.label, () =>
      ctx.update((draft) => {
        const next = trackingUI(draft).measures;
        next.openId = item.id;
        next.message = "";
        next.revealGuide = true;
        next.guideOpen = true;
      }), `st-zone${active ? " st-zone-active" : ""}`,
    );
    node.dataset.zoneMeasure = item.id;
    node.setAttribute("aria-pressed", String(active));
    node.append(el("span", "st-note", item.guideStatus.startsWith("Guía revisada") ? "Guía revisada" : "Guía pendiente"));
    chips.append(node);
  }
  if (!chips.children.length) {
    chips.append(el("p", "st-note", "No hay medidas con ese nombre en el catálogo de esta ronda."));
  }

  const searchField = el("label", "st-field r2-search");
  searchField.append(el("span", "st-label", "Buscar medida"));
  const searchInput = el("input", "st-input");
  searchInput.type = "text";
  searchInput.value = ui.search ?? "";
  searchInput.placeholder = "cintura, hombros, brazo…";
  searchInput.dataset.measureSearch = "true";
  searchInput.addEventListener("input", () => {
    ctx.update((draft) => {
      const next = trackingUI(draft).measures;
      next.search = searchInput.value;
      next.searchSelection = searchInput.selectionStart;
    });
  });
  searchField.append(searchInput);

  root.append(
    el(
      "div",
      "st-card",
      el("h2", "st-card-title", "Medida abierta"),
      searchField,
      chips,
    ),
  );

  const open = el("section", "st-stack r2-measure-open");
  open.dataset.measureOpen = measure.id;
  if (measure.figure) {
    const guideSlot = el("div", "r2-guide-slot");
    guideSlot.dataset.guideSlot = "true";
    guideSlot.dataset.guideOpen = String(ui.guideOpen !== false);
    guideSlot.append(guideCard(state, ctx, measure));
    open.append(guideSlot);
  } else {
    open.append(
      pendingCard(`Guía pendiente de ${measure.label}`, [
        measure.notes ?? "Esta ficha aún no tiene una ilustración revisada. Puedes guardar una lectura que ya tengas.",
      ]),
    );
  }
  if (measure.sides === "bilateral") {
    const controls = el("div", "st-controls");
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "Lado de la medición");
    for (const [side, label] of [["", "Sin especificar"], ["left", "Izquierda"], ["right", "Derecha"]]) {
      const node = button(label, () => ctx.update((draft) => {
        const ui = trackingUI(draft).measures;
        ui.sides ??= {};
        ui.sides[measure.id] = side;
        ui.message = "";
      }), "st-btn");
      node.setAttribute("aria-pressed", String((ui.sides?.[measure.id] ?? "") === side));
      controls.append(node);
    }
    open.append(controls);
  }
  open.append(formCard(state, ctx, measure), evolutionCard(state, ctx, measure));
  root.append(open);
}

export function render(root, ctx) {
  const state = ctx.state;
  const ui = trackingUI(state).measures;
  root.append(el("h1", null, "Antropometría"));
  root.append(
    el(
      "p",
      "st-sub",
      "Selecciona una medida para registrar su valor y consultar su evolución.",
    ),
  );

  const tablist = el("div", "st-tabs");
  tablist.id = "st-tabs";
  tablist.setAttribute("role", "tablist");
  tablist.setAttribute("aria-label", "Familias de antropometría");
  const selectTab = (id) =>
    ctx.update((draft) => {
      trackingUI(draft).measures.tab = id;
    });
  for (const tab of tabs) {
    const active = ui.tab === tab.id;
    const node = button(tab.label, () => selectTab(tab.id), "st-tab");
    node.setAttribute("role", "tab");
    node.setAttribute("aria-selected", String(active));
    node.setAttribute("aria-controls", "st-panel");
    node.dataset.tab = tab.id;
    tablist.append(node);
  }
  tablist.addEventListener("keydown", (event) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = tabs.findIndex((tab) => tab.id === ui.tab);
    const next = tabs[(index + step + tabs.length) % tabs.length];
    selectTab(next.id);
    setTimeout(() => document.querySelector(`[data-tab="${next.id}"]`)?.focus(), 0);
  });
  root.append(priorityStrip(state, ctx), tablist);

  const panel = el("section", "st-stack st-panel");
  panel.id = "st-panel";
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", "st-tabs");
  if (ui.tab === "composition") {
    panel.append(pendingCard("Estimaciones de composición", COMPOSITION_ESTIMATES.map(
      (entry) => `${entry.label} (${entry.unit}). ${entry.note}`,
    )));
  } else {
    measurementsPanel(panel, ctx);
  }
  root.append(panel);
  if (ui.searchSelection != null) {
    const input = root.querySelector("[data-measure-search]");
    input?.focus({ preventScroll: true });
    input?.setSelectionRange(ui.searchSelection, ui.searchSelection);
    delete ui.searchSelection;
  }
  if (ui.revealGuide) {
    ui.revealGuide = false;
    setTimeout(() => document.querySelector(".r2-guide-figure")?.scrollIntoView({ block: "center" }), 0);
  }
}

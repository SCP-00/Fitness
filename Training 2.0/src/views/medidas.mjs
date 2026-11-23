import {
  button,
  el,
  fmt,
  lengthUnit,
  lengthValue,
  loadUnit,
  loadValue,
  shortDate,
  trackingUI,
  usesImperial,
} from "./historial.mjs";

const tabs = [
  { id: "perimeters", label: "Perímetros" },
  { id: "skinfolds", label: "Pliegues" },
  { id: "breadths", label: "Anchuras" },
  { id: "composition", label: "Composición" },
];

const priorityIds = ["weight", "waist", "hips", "arm"];

const measures = [
  { id: "weight", label: "Peso corporal", type: "weight", family: "composition", priority: true, allowWithoutGuide: true, guideStatus: " Medida básica sin guía en el paquete revisado" },
  { id: "waist", label: "Cintura", type: "waist", family: "perimeters", priority: true, figure: "waist", guideStatus: "Guía revisada · marcas para localizar el punto" },
  { id: "hips", label: "Cadera", type: "hips", family: "perimeters", priority: true, guideStatus: "Guía pendiente de validación" },
  { id: "arm", label: "Brazo relajado", type: "arm", family: "perimeters", priority: true, figure: "arm", guideStatus: "Guía revisada · esquema propio" },
  { id: "chest", label: "Pecho", type: "chest", family: "perimeters", guideStatus: "Guía pendiente de validación" },
  { id: "neck", label: "Cuello", type: "neck", family: "perimeters", guideStatus: "Guía pendiente de validación" },
  { id: "thigh", label: "Muslo", type: "thigh", family: "perimeters", guideStatus: "Guía pendiente de validación" },
  { id: "calf", label: "Pantorrilla", type: "calf", family: "perimeters", guideStatus: "Guía pendiente de validación" },
  { id: "shoulders", label: "Perímetro de hombros", type: "shoulders", family: "perimeters", guideStatus: "Guía pendiente de validación", notes: "Perímetro de hombros: cinta alrededor de los deltoides. No equivale a la anchura biacromial, que es un diámetro óseo de la familia Anchuras." },
  { id: "biacromial", label: "Anchura biacromial", type: "biacromial", family: "perimeters", guideStatus: "Guía pendiente de validación", notes: "Anchura biacromial: distancia entre acromions con calibrador. Es una anchura, no el perímetro de hombros." },
];

const methods = {
  weight: ["Báscula · misma hora y condiciones", "Otro método documentado"],
  waist: ["F3/Navy", "Otro método documentado"],
  arm: ["BodyLab · brazo relajado", "Otro método documentado"],
  hips: ["Cinta horizontal · punto más ancho", "Otro método documentado"],
};

function parseDecimal(raw) {
  const normalized = String(raw).trim().replace(/\s+/g, "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function latest(type, state) {
  return [...(state.measurements ?? [])]
    .filter((row) => row.type === type)
    .sort((a, b) => String(a.day).localeCompare(String(b.day)));
}

function measureById(id) {
  return measures.find((item) => item.id === id) ?? measures[0];
}

function unitOptions(state, measure) {
  if (measure.type === "weight") return usesImperial(state) ? ["lb", "kg"] : ["kg", "lb"];
  return usesImperial(state) ? ["in", "cm"] : ["cm", "in"];
}

function toBase(measure, value, unit) {
  if (measure.type === "weight") return unit === "lb" ? value / 2.2046226218 : value;
  return unit === "in" ? value * 2.54 : value;
}

function fromBase(state, measure, value) {
  return measure.type === "weight" ? loadValue(state, value) : lengthValue(state, value);
}

function baseUnit(measure) {
  return measure.type === "weight" ? "kg" : "cm";
}

function displayUnit(state, measure) {
  return measure.type === "weight" ? loadUnit(state) : lengthUnit(state);
}

function measureText(state, measure, value) {
  return `${fmt(fromBase(state, measure, value))} ${displayUnit(state, measure)}`;
}

function draftFor(state, measure) {
  const ui = trackingUI(state).measures;
  const existing = ui.drafts[measure.id];
  if (existing) return existing;
  const rows = latest(measure.type, state);
  const last = rows.at(-1);
  const units = unitOptions(state, measure);
  const initialValue = measure.id === "weight" ? "84,0" : measure.id === "waist" ? "84,5" : "";
  const draft = {
    value: last ? String(fromBase(state, measure, last.value)).replace(".", ",") : initialValue,
    unit: last?.unit ?? units[0],
    method: last?.method ?? methods[measure.type]?.[0] ?? "F3/Navy",
    day: last?.day ?? state.today,
    editingId: last?.id ?? null,
    addingNew: false,
  };
  ui.drafts[measure.id] = draft;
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
      draftFor(next, measure).unit = unitSelect.value;
    }, { redraw: false }),
  );
  unitField.append(unitSelect);

  const methodField = el("label", "st-field");
  methodField.append(el("span", "st-label", "Método"));
  const methodSelect = el("select", "st-select");
  methodSelect.name = "method";
  for (const method of methods[measure.type] ?? ["F3/Navy"]) {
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
      `Fecha base: ${draft.day || "sin fecha"} · Unidad elegida: ${unitSelect.value}. Los datos compartidos se guardan en ${baseUnit(measure)}; la interfaz puede mostrar otra unidad sin cambiar la medición.`,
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
  actions.append(guideToggle);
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
    const current = draftFor(state, measure);
    const value = parseDecimal(current.value);
    if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(current.day || "")) {
      ctx.update((next) => {
        trackingUI(next).measures.message = "Introduce un valor positivo y una fecha válida (puedes usar coma decimal).";
      });
      return;
    }
    const baseValue = toBase(measure, value, current.unit);
    ctx.update((next) => {
      const rows = latest(measure.type, next);
      const targetId = current.addingNew ? null : current.editingId ?? rows.at(-1)?.id ?? null;
      const existing = rows.find((row) => row.id === targetId);
      const record = {
        id: existing?.id ?? `r2-${measure.type}-${Date.now()}`,
        type: measure.type,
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
      nextDraft.value = String(fromBase(next, measure, baseValue)).replace(".", ",");
      const supported = latest(measure.type, next).length >= 2;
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
  const series = latest(measure.type, state);
  card.append(el("h2", "st-card-title", `Evolución de ${measure.label.toLowerCase()}`));
  if (series.length < 2) {
    card.append(el("p", "st-note", "Con una sola lectura no hay comparación: no se dibuja una curva de ceros."));
    return card;
  }
  const first = series[0];
  const last = series.at(-1);
  const delta = last.value - first.value;
  const sameMethod = first.method === last.method;
  const sameUnit = first.unit === last.unit;
  card.append(
    el(
      "p",
      "st-conclusion",
      `${shortDate(first.day)}: ${measureText(state, measure, first.value)} → ${shortDate(last.day)}: ${measureText(state, measure, last.value)}. ${delta >= 0 ? "+" : "−"}${fmt(fromBase(state, measure, Math.abs(delta)))} ${displayUnit(state, measure)}`,
    ),
  );
  card.append(
    el(
      "p",
      sameMethod && sameUnit ? "st-note st-highlight" : "st-note st-warn",
      `Unidad: ${first.unit} → ${last.unit} · método: ${first.method} → ${last.method}. ${
        sameMethod && sameUnit
          ? "Misma unidad y método: la comparación es válida."
          : "Unidad o método distintos: la comparación no es válida sin convertir o repetir la medición."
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

function perimetersPanel(root, ctx) {
  const state = ctx.state;
  const ui = trackingUI(state).measures;
  const measure = measureById(ui.openId);
  const catalog = measures.filter((entry) => entry.family === "perimeters");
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
  searchInput.addEventListener("input", () =>
    ctx.update((draft) => {
      trackingUI(draft).measures.search = searchInput.value;
    }),
  );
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

  if (!measure.figure && !measure.allowWithoutGuide) {
    root.append(
      pendingCard(`Guía pendiente de ${measure.label}`, [
        measure.notes ?? "No hay una ilustración revisada para este protocolo en esta ronda.",
        "No se muestra ninguna imagen pendiente como válida ni se dibuja una curva de demostración.",
        "La ficha permanece accesible como catálogo hasta revisar su punto anatómico y su método.",
      ]),
    );
    return;
  }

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
        "Puedes registrar el valor, pero esta ronda no incluye una ilustración revisada para la báscula.",
        "Usa la misma hora, la misma báscula y la misma ropa para que la tendencia sea comparable.",
      ]),
    );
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
      "Cuatro familias. En Perímetros, una sola medida abierta a la vez, con su guía visual, el registro y la evolución en el mismo recorrido.",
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
  switch (ui.tab) {
    case "skinfolds":
      panel.append(
        pendingCard("Pliegues: pendiente de validación", [
          "F2 exige plicómetro: no es un recurso de cinta métrica ni de casa.",
          "Sitios del protocolo: tríceps, subescapular, suprailiaco, abdominal, pecho y muslo; sus figuras no están aprobadas en esta ronda.",
          "No se muestra un porcentaje de grasa individual: el error individual de los pliegues es grande.",
        ]),
      );
      break;
    case "breadths":
      panel.append(
        pendingCard("Anchuras: pendiente de validación", [
          "Diámetros óseos: biacromial, biiliaco, bicéfalo, biepicondíleo, rotuliano y bimaleolar.",
          "Son anclajes estables frente a la grasa, pero no hay figuras validadas ni valores de demostración.",
          "No se presenta ninguna anchura como aprobada hasta revisar su guía.",
        ]),
      );
      break;
    case "composition":
      panel.append(
        pendingCard("Composición: pendiente de validación", [
          "F3 Navy: estimación con error publicado de ±3,5 % frente a pesaje hidrostático.",
          "F2 pliegues: error individual grande; válido para grupos, no para afirmar el %grasa de una persona.",
          "Esta demo no calcula ni muestra un %grasa individual.",
        ]),
      );
      break;
    default:
      perimetersPanel(panel, ctx);
  }
  root.append(panel);
  if (ui.revealGuide) {
    ui.revealGuide = false;
    setTimeout(() => document.querySelector(".r2-guide-figure")?.scrollIntoView({ block: "center" }), 0);
  }
}

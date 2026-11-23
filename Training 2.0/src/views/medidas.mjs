import {
  button,
  el,
  fmt,
  lengthText,
  lengthUnit,
  lengthValue,
  shortDate,
  trackingUI,
} from "./historial.mjs";

const tabs = [
  { id: "perimeters", label: "Perímetros" },
  { id: "skinfolds", label: "Pliegues" },
  { id: "breadths", label: "Anchuras" },
  { id: "composition", label: "Composición" },
];

const zones = [
  { id: "waist", label: "Cintura", type: "waist" },
  { id: "hips", label: "Cadera", type: "hips" },
  { id: "chest", label: "Pecho", type: "chest" },
  { id: "neck", label: "Cuello", type: "neck" },
  { id: "thigh", label: "Muslo", type: "thigh" },
  { id: "calf", label: "Pantorrilla", type: "calf" },
];

function parseDecimal(raw) {
  const normalized = String(raw).trim().replace(/\s+/g, "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function latest(type, state) {
  return [...(state.measurements ?? [])]
    .filter((row) => row.type === type)
    .sort((a, b) => a.day.localeCompare(b.day));
}

function pendingCard(title, lines) {
  const card = el("div", "st-card st-pending");
  card.append(el("span", "st-pill st-pill-pending", "Pendiente de validación"), el("h2", "st-card-title", title));
  const list = el("ul", "st-bullets");
  for (const line of lines) list.append(el("li", null, line));
  card.append(list);
  return card;
}

function guideCard() {
  const card = el("div", "st-card");
  card.append(
    el("span", "st-pill st-pill-reviewed", "Guía revisada · F3/Navy"),
    el("h2", "st-card-title", "Cintura: dónde y cómo medir"),
    el(
      "dl",
      "st-guide",
      el("dt", null, "Punto de referencia"),
      el("dd", null, "Hombres: a la altura del ombligo. Mujeres: en el punto más estrecho del torso, normalmente justo encima del ombligo."),
      el("dt", null, "Postura y cinta"),
      el("dd", null, "Cinta paralela al suelo, apoyada en la piel sin comprimirla; abdomen relajado y exhalación normal."),
      el("dt", null, "Momento e instrumento"),
      el("dd", null, "Por la mañana, en ayunas y antes de entrenar. Cinta métrica no extensible: una cinta de tela se estira y mueve la cifra."),
      el("dt", null, "Réplicas"),
      el("dd", null, "Dos medidas por sitio; si difieren más de 1 cm, toma una tercera y promedia."),
      el("dt", null, "Límite de la afirmación"),
      el("dd", null, "La cintura es una medición directa. El %grasa por perímetros Navy es una estimación con error publicado (±3,5 %), no una medición."),
    ),
    el(
      "p",
      "st-note",
      "Fuente: F3 Hodgdon & Beckett (1984), método Navy; protocolo revisado en docs/ANTHROPOMETRY_MEASUREMENT_PROTOCOL.md §3, §4.2 y §6.",
    ),
  );
  return card;
}

function zoneCard(state, ctx, measures) {
  const card = el("div", "st-card");
  card.append(
    el("h2", "st-card-title", "Zona de la medición"),
    el(
      "p",
      "st-note",
      "Selección equivalente por lista: el mapa 2D del prototipo no está integrado en esta demo y sus figuras siguen pendientes de validación.",
    ),
  );
  const list = el("div", "st-zones");
  for (const zone of zones) {
    const active = measures.zone === zone.id;
    const node = button(zone.label, () =>
      ctx.update((draft) => {
        const ui = trackingUI(draft).measures;
        ui.zone = zone.id;
        const rows = latest(zone.type, draft);
        ui.draft = rows.length ? String(rows[rows.length - 1].value).replace(".", ",") : "";
        ui.message = "";
      }),
    `st-zone${active ? " st-zone-active" : ""}`,
    );
    node.setAttribute("aria-pressed", String(active));
    list.append(node);
  }
  card.append(list);
  return card;
}

function formCard(state, ctx, measures) {
  const card = el("div", "st-card");
  const zone = zones.find((item) => item.id === measures.zone) ?? zones[0];
  card.append(el("h2", "st-card-title", `${zone.label}: registrar valor`));
  const field = el("label", "st-field");
  field.append(el("span", "st-label", `Valor editable (${lengthUnit(state)})`));
  const input = el("input", "st-input");
  input.id = "st-measure-value";
  input.type = "text";
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.value = measures.draft;
  input.addEventListener("input", () =>
    ctx.update((draft) => {
      trackingUI(draft).measures.draft = input.value;
    }, { redraw: false }),
  );
  field.append(input);
  card.append(
    field,
    el("p", "st-note", "Unidad: cm en el registro compartido · método: F3/Navy. Se conservan ambos al guardar."),
  );
  const actions = el(
    "div",
    "st-controls",
    button("Guardar valor", () => {
      const value = parseDecimal(measures.draft);
      if (value === null) {
        ctx.update((draft) => {
          trackingUI(draft).measures.message = "Introduce un valor numérico positivo (puedes usar coma decimal).";
        });
        return;
      }
      ctx.update((draft) => {
        const rows = latest(zone.type, draft);
        if (rows.length) rows[rows.length - 1].value = value;
        else
          draft.measurements.push({
            id: `demo-${zone.type}-${Date.now()}`,
            type: zone.type,
            day: draft.today,
            value,
            unit: "cm",
            method: "F3/Navy",
          });
        trackingUI(draft).measures.message = `Guardado: ${fmt(value)} cm con método F3/Navy.`;
      });
    }, "st-btn st-btn-primary"),
    button("Restablecer 84,5", () =>
      ctx.update((draft) => {
        const rows = latest(zone.type, draft);
        if (rows.length) rows[rows.length - 1].value = 84.5;
        trackingUI(draft).measures.draft = "84,5";
        trackingUI(draft).measures.message = "Valor de demostración restablecido.";
      }),
    ),
  );
  card.append(actions);
  if (measures.message) card.append(el("p", "st-note st-highlight", measures.message));
  return card;
}

function comparisonCard(state, ctx) {
  const card = el("div", "st-card");
  const series = latest("waist", state);
  card.append(el("h2", "st-card-title", "Evolución de cintura"));
  if (series.length < 2) {
    card.append(el("p", "st-note", "Con una sola lectura no hay comparación; no se dibuja una curva de ceros."));
    return card;
  }
  const first = series[0];
  const last = series[series.length - 1];
  const delta = last.value - first.value;
  const sameMethod = first.method === last.method;
  const sameUnit = first.unit === last.unit;
  card.append(
    el(
      "p",
      "st-conclusion",
      `${shortDate(first.day)}: ${lengthText(state, first.value)} → ${shortDate(last.day)}: ${lengthText(state, last.value)}. ${delta >= 0 ? "+" : "−"}${fmt(lengthValue(state, Math.abs(delta)))} ${lengthUnit(state)}`,
    ),
  );
  const compare = el("div", "st-compare");
  compare.append(
    el("div", "st-card st-point", el("span", "st-label", "Inicial"), el("p", "st-value", lengthText(state, first.value)), el("p", "st-note", shortDate(first.day))),
    el("span", "st-arrow", "→"),
    el("div", "st-card st-point", el("span", "st-label", "Actual"), el("p", "st-value", lengthText(state, last.value)), el("p", "st-note", shortDate(last.day))),
  );
  card.append(compare);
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
  const body = el("tbody");
  for (const row of series) {
    const tr = el("tr");
    tr.append(
      el("td", null, shortDate(row.day)),
      el("td", null, `${fmt(row.value)} cm`),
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

function renderPerimeters(root, ctx) {
  const state = ctx.state;
  const measures = trackingUI(state).measures;
  const zone = zones.find((item) => item.id === measures.zone) ?? zones[0];
  root.append(zoneCard(state, ctx, measures));
  if (zone.id === "waist") {
    root.append(guideCard());
    root.append(formCard(state, ctx, measures));
    root.append(comparisonCard(state, ctx));
  } else {
    root.append(
      pendingCard(`Guía de ${zone.label} pendiente de validación`, [
        "Esta ronda solo tiene guía revisada para cintura (F3/Navy).",
        "La figura anatómica de esta zona no está aprobada: no se muestra como válida.",
        "Sin serie de demostración para esta zona: no se dibuja una curva.",
      ]),
    );
  }
}

export function render(root, ctx) {
  const state = ctx.state;
  const measures = trackingUI(state).measures;
  root.append(el("h1", null, "Antropometría"));
  root.append(
    el(
      "p",
      "st-sub",
      "Cuatro familias desde esta ronda. Solo la guía revisada de cintura muestra un recorrido completo.",
    ),
  );

  const tablist = el("div", "st-tabs");
  tablist.id = "st-tabs";
  tablist.setAttribute("role", "tablist");
  tablist.setAttribute("aria-label", "Familias de antropometría");
  const selectTab = (id) => {
    ctx.update((draft) => {
      trackingUI(draft).measures.tab = id;
    });
  };
  for (const tab of tabs) {
    const active = measures.tab === tab.id;
    const node = button(tab.label, () => selectTab(tab.id), "st-tab");
    node.type = "button";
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
    const index = tabs.findIndex((tab) => tab.id === measures.tab);
    const next = tabs[(index + step + tabs.length) % tabs.length];
    selectTab(next.id);
    setTimeout(() => document.querySelector(`[data-tab="${next.id}"]`)?.focus(), 0);
  });
  root.append(tablist);

  const panel = el("section", "st-stack st-panel");
  panel.id = "st-panel";
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", "st-tabs");
  switch (measures.tab) {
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
      renderPerimeters(panel, ctx);
  }
  root.append(panel);
}

// Shared tracking UI state is attached lazily to the demo state so demo.mjs stays untouched.
const UI_KEY = "trackingUI";

const periods = [
  { id: "all", label: "Todo el periodo" },
  { id: "recent", label: "Última semana" },
  { id: "early", label: "1–8 nov (sin registros)" },
];

const numberFormat = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });

export function trackingUI(state) {
  if (!state[UI_KEY]) {
    state[UI_KEY] = {
      history: { exercise: "all", period: "all", selectedId: null },
      progress: { exercise: "all", period: "all" },
      measures: { tab: "perimeters", zone: "waist", draft: "84,5", message: "" },
      units: "metric",
      coachOptIn: false,
    };
  }
  return state[UI_KEY];
}

export function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) {
    if (child === undefined || child === null || child === false) continue;
    node.append(child);
  }
  return node;
}

export function button(label, onClick, className = "st-btn") {
  const node = el("button", className, label);
  node.type = "button";
  if (onClick) node.addEventListener("click", onClick);
  return node;
}

export function fmt(value) {
  return numberFormat.format(value);
}

export function usesImperial(state) {
  return trackingUI(state).units === "imperial";
}

export function loadUnit(state) {
  return usesImperial(state) ? "lb" : "kg";
}

export function lengthUnit(state) {
  return usesImperial(state) ? "in" : "cm";
}

export function loadValue(state, kg) {
  return usesImperial(state) ? kg * 2.2046226218 : kg;
}

export function lengthValue(state, cm) {
  return usesImperial(state) ? cm / 2.54 : cm;
}

export function loadText(state, kg) {
  if (kg === null || kg === undefined) return "Peso corporal";
  return `${fmt(loadValue(state, kg))} ${loadUnit(state)} por mancuerna`;
}

export function lengthText(state, cm) {
  return `${fmt(lengthValue(state, cm))} ${lengthUnit(state)}`;
}

export function shortDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function periodLabel(id) {
  return periods.find((item) => item.id === id)?.label ?? periods[0].label;
}

export function periodMatches(state, iso, period) {
  if (period === "all") return true;
  if (period === "recent") {
    const day = Date.parse(`${iso}T00:00:00Z`);
    const today = Date.parse(`${state.today}T00:00:00Z`);
    return day >= today - 7 * 86400000 && day <= today;
  }
  if (period === "early") {
    const month = state.today.slice(0, 7);
    return iso >= `${month}-01` && iso <= `${month}-08`;
  }
  return true;
}

export function exerciseLabel(state, id) {
  return state.exercises?.[id]?.name ?? id;
}

/** The shared log: state.history plus any set recorded by the session lane. */
export function sharedRows(state) {
  const rows = (state.history ?? []).map((row) => ({ ...row, source: "state.history" }));
  (state.session?.recorded ?? []).forEach((row, index) => {
    rows.push({
      id: row.id ?? `session-record-${index + 1}`,
      day: row.day ?? state.today,
      exerciseId: row.exerciseId ?? state.session?.exerciseId ?? "unknown",
      weightKg: row.weightKg,
      reps: row.reps,
      source: "state.session.recorded",
    });
  });
  return rows.sort((a, b) => a.day.localeCompare(b.day) || String(a.id).localeCompare(String(b.id)));
}

export function rowsFor(state, kind) {
  const filter = trackingUI(state)[kind];
  return sharedRows(state).filter(
    (row) =>
      (filter.exercise === "all" || row.exerciseId === filter.exercise) &&
      periodMatches(state, row.day, filter.period),
  );
}

function selectControl(options, value, onChange, label) {
  const wrap = el("label", "st-field");
  wrap.append(el("span", "st-label", label));
  const select = el("select", "st-select");
  for (const option of options) {
    const node = el("option", null, option.label);
    node.value = option.id;
    if (option.id === value) node.selected = true;
    select.append(node);
  }
  select.addEventListener("change", () => onChange(select.value));
  wrap.append(select);
  return wrap;
}

export function filterBar(state, ctx, kind) {
  const filter = trackingUI(state)[kind];
  const exerciseIds = [...new Set(sharedRows(state).map((row) => row.exerciseId))];
  const exerciseOptions = [
    { id: "all", label: "Todos los ejercicios" },
    ...exerciseIds.map((id) => ({ id, label: exerciseLabel(state, id) })),
  ];
  const select = (label, options, key) =>
    selectControl(
      options,
      filter[key],
      (value) =>
        ctx.update((draft) => {
          const ui = trackingUI(draft);
          ui[kind][key] = value;
          if (kind === "history") ui.history.selectedId = null;
        }),
      label,
    );
  return el(
    "div",
    "st-controls",
    select("Ejercicio", exerciseOptions, "exercise"),
    select("Periodo", periods, "period"),
  );
}

export function emptyCard(title, detail, ctx, reset) {
  const card = el("div", "st-card st-empty");
  card.append(el("h2", "st-card-title", title), el("p", "st-note", detail));
  if (reset) card.append(button("Volver a todo el periodo", reset, "st-btn st-btn-primary"));
  return card;
}

export function render(root, ctx) {
  const state = ctx.state;
  const ui = trackingUI(state);
  const rows = rowsFor(state, "history");
  root.append(el("h1", null, "Historial"));
  root.append(
    el(
      "p",
      "st-sub",
      "Series de origen del registro compartido. Abre una serie y vuelve sin perder ejercicio ni periodo.",
    ),
  );

  if (ui.history.selectedId) {
    const row = sharedRows(state).find((item) => item.id === ui.history.selectedId);
    if (row) {
      renderDetail(root, ctx, row);
      return;
    }
  }

  root.append(filterBar(state, ctx, "history"));
  root.append(
    el(
      "p",
      "st-note",
      `${rows.length} ${rows.length === 1 ? "serie" : "series"} · ${ui.history.exercise === "all" ? "Todos los ejercicios" : exerciseLabel(state, ui.history.exercise)} · ${periodLabel(ui.history.period)}`,
    ),
  );

  if (rows.length === 0) {
    root.append(
      emptyCard(
        "Sin series en este periodo",
        "No hay una curva ni una línea de ceros: sin registros no hay nada que dibujar.",
        ctx,
        () =>
          ctx.update((draft) => {
            trackingUI(draft).history.period = "all";
          }),
      ),
    );
    return;
  }

  const list = el("ul", "st-list");
  for (const row of rows) {
    const item = el("li");
    const open = button("", () =>
      ctx.update((draft) => {
        trackingUI(draft).history.selectedId = row.id;
      }),
    "st-set",
    );
    open.setAttribute("aria-label", `Abrir serie del ${shortDate(row.day)}`);
    open.append(
      el("span", "st-set-date", shortDate(row.day)),
      el("span", "st-set-ex", exerciseLabel(state, row.exerciseId)),
      el("span", "st-set-load", `${loadText(state, row.weightKg)} × ${fmt(row.reps)} repeticiones`),
      el("span", "st-pill", "Abrir serie"),
    );
    item.append(open);
    list.append(item);
  }
  root.append(list);
  root.append(
    el(
      "p",
      "st-note",
      "Fuente: state.history y, si hay una sesión en curso, state.session.recorded. Registrar desde Entrenar alimenta esta misma lista.",
    ),
  );
}

function renderDetail(root, ctx, row) {
  const state = ctx.state;
  const filter = trackingUI(state).history;
  const card = el("article", "st-card st-detail");
  card.append(
    el("span", "st-pill st-pill-source", "Serie de origen · registro compartido"),
    el("h2", "st-card-title", exerciseLabel(state, row.exerciseId)),
    el("p", "st-detail-date", shortDate(row.day)),
    el("p", "st-detail-load", `${loadText(state, row.weightKg)} × ${fmt(row.reps)} repeticiones`),
    el("p", "st-note", `Identificador de origen: ${row.id} · fuente: ${row.source}`),
    el(
      "p",
      "st-note st-highlight",
      `Al volver se conservan ejercicio «${filter.exercise === "all" ? "Todos los ejercicios" : exerciseLabel(state, filter.exercise)}» y periodo «${periodLabel(filter.period)}».`,
    ),
  );
  const actions = el(
    "div",
    "st-controls",
    button("← Volver al historial", () =>
      ctx.update((draft) => {
        trackingUI(draft).history.selectedId = null;
      }),
    "st-btn st-btn-primary",
    ),
    button("Ver en Progreso", () => {
      ctx.update((draft) => {
        trackingUI(draft).progress.exercise = row.exerciseId;
        trackingUI(draft).progress.period = "all";
      }, { redraw: false });
      ctx.navigate("progreso");
    }),
    button("Ver registro en Entrenar", () => ctx.navigate("entrenar")),
  );
  root.append(actions, card);
}

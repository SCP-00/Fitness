// Shared tracking UI state is attached lazily to the demo state so demo.mjs stays untouched.
const UI_KEY = "trackingUI";

const periods = [
  { id: "all", label: "Todo el periodo" },
  { id: "recent", label: "Última semana" },
  { id: "early", label: "1–8 nov (sin registros)" },
];

const numberFormat = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
const pairIds = ["r2-demo-pullups-18nov", "r2-demo-pushups-18nov"];

export function trackingUI(state) {
  if (!state[UI_KEY]) {
    state[UI_KEY] = {
      history: {
        exercise: "all",
        period: "all",
        selectedDay: null,
        returnFocusDay: null,
        demoPair: false,
      },
      progress: { exercise: "all", period: "all", metric: "both", demoGoals: false },
      measures: { tab: "perimeters", openId: "waist", sex: "male", message: "", drafts: {}, revealGuide: false },
      units: "metric",
      coachOptIn: false,
    };
  }
  const ui = state[UI_KEY];
  if (!ui.history) ui.history = { exercise: "all", period: "all", selectedDay: null };
  if (!ui.progress) ui.progress = { exercise: "all", period: "all", metric: "both" };
  if (!ui.measures) ui.measures = { tab: "perimeters", openId: "waist", drafts: {}, revealGuide: false };
  if (!ui.measures.drafts) ui.measures.drafts = {};
  if (ui.measures.revealGuide === undefined) ui.measures.revealGuide = false;
  return ui;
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
  const day = localDay(iso);
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, date)));
}

/** A stored YYYY-MM-DD value is already a local calendar day; an instant is read in local time. */
export function localDay(value) {
  const raw = String(value ?? "");
  const datePart = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (!datePart) return "";
  if (raw.length === 10) return raw;
  const stamp = new Date(raw);
  if (Number.isNaN(stamp.getTime())) return datePart[1];
  const pad = (n) => String(n).padStart(2, "0");
  return `${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())}`;
}

export function periodLabel(id) {
  return periods.find((item) => item.id === id)?.label ?? periods[0].label;
}

export function periodMatches(state, iso, period) {
  if (period === "all") return true;
  const day = localDay(iso);
  if (period === "recent") {
    const stamp = Date.parse(`${day}T00:00:00Z`);
    const today = Date.parse(`${state.today}T00:00:00Z`);
    return stamp >= today - 7 * 86400000 && stamp <= today;
  }
  if (period === "early") {
    const month = state.today.slice(0, 7);
    return day >= `${month}-01` && day <= `${month}-08`;
  }
  return true;
}

export function exerciseLabel(state, id) {
  return state.exercises?.[id]?.name ?? id;
}

const effortLabels = {
  easy: "Fácil",
  near_failure: "Cerca del fallo",
  failure: "Al fallo",
  Fácil: "Fácil",
  "Cerca del fallo": "Cerca del fallo",
  "Al fallo": "Al fallo",
};

export function effortText(row) {
  const raw = row.effort ?? row.rpe ?? null;
  if (raw === null || raw === undefined || raw === "") return "Sin registrar";
  return effortLabels[raw] ?? String(raw);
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
      effort: row.effort ?? null,
      source: "state.session.recorded",
    });
  });
  return rows.sort((a, b) => localDay(a.day).localeCompare(localDay(b.day)) || String(a.id).localeCompare(String(b.id)));
}

export function rowsFor(state, kind) {
  const filter = trackingUI(state)[kind];
  return sharedRows(state).filter(
    (row) =>
      (filter.exercise === "all" || row.exerciseId === filter.exercise) &&
      periodMatches(state, row.day, filter.period),
  );
}

/** One group per local day; exercises and their sets stay inside that group. */
export function groupByDay(rows) {
  const days = new Map();
  for (const row of rows) {
    const day = localDay(row.day);
    if (!days.has(day)) days.set(day, { day, rows: [], ids: new Set() });
    const group = days.get(day);
    group.rows.push(row);
    group.ids.add(row.exerciseId);
  }
  return [...days.values()]
    .map((group) => ({ ...group, exercises: [...group.ids] }))
    .sort((a, b) => b.day.localeCompare(a.day));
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
          if (kind === "history") ui.history.selectedDay = null;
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

/** Demo-only fixture: two exercises on the same local day, with and without an effort mark. */
function pairFixture() {
  return [
    { id: pairIds[0], day: "2026-11-18", exerciseId: "pull-ups", weightKg: null, reps: 8, effort: "near_failure" },
    { id: pairIds[1], day: "2026-11-18", exerciseId: "push-ups", weightKg: 0, reps: 12, effort: null },
  ];
}

function pairControl(state, ctx) {
  const enabled = trackingUI(state).history.demoPair;
  return button(
    enabled ? "Quitar caso: dos ejercicios un mismo día" : "Cargar caso: dos ejercicios un mismo día",
    () =>
      ctx.update((draft) => {
        const ui = trackingUI(draft);
        const present = (draft.history ?? []).some((row) => pairIds.includes(row.id));
        if (ui.history.demoPair || present) {
          draft.history = (draft.history ?? []).filter((row) => !pairIds.includes(row.id));
          ui.history.demoPair = false;
          ui.history.selectedDay = null;
        } else {
          draft.history.push(...pairFixture());
          ui.history.demoPair = true;
        }
      }),
    "st-btn st-btn-small",
  );
}

function sessionCard(state, ctx, group) {
  const card = el("article", "st-card st-session-card");
  card.dataset.sessionDay = group.day;
  const head = el("div", "st-session-head");
  const title = el("div", "st-session-title");
  title.append(
    el("span", "st-pill", "Día local"),
    el("h2", "st-card-title", `Sesión del ${shortDate(group.day)}`),
    el(
      "p",
      "st-note",
      `${group.exercises.length} ${group.exercises.length === 1 ? "ejercicio" : "ejercicios"} · ${group.rows.length} ${group.rows.length === 1 ? "serie" : "series"}`,
    ),
  );
  const open = button("Abrir sesión", () =>
    ctx.update((draft) => {
      const ui = trackingUI(draft);
      ui.history.selectedDay = group.day;
      ui.history.returnFocusDay = group.day;
    }), "st-btn st-btn-primary",
  );
  open.dataset.sessionOpen = group.day;
  head.append(title, open);
  card.append(head);

  const list = el("ul", "st-session-summary");
  for (const id of group.exercises) {
    const sets = group.rows.filter((row) => row.exerciseId === id);
    const item = el("li", "st-session-summary-item");
    item.dataset.setRow = "summary";
    const label = el("strong", null, exerciseLabel(state, id));
    label.dataset.exerciseName = id;
    item.append(
      label,
      el(
        "span",
        "st-note",
        `${sets.length} ${sets.length === 1 ? "serie" : "series"} · ${sets.map((row) => `${loadText(state, row.weightKg)} · ${fmt(row.reps)} repeticiones`).join(", ")}`,
      ),
    );
    list.append(item);
  }
  card.append(list);
  return card;
}

function renderDetail(root, ctx, group) {
  const state = ctx.state;
  const filter = trackingUI(state).history;
  const back = button("← Volver al historial", () =>
    ctx.update((draft) => {
      const ui = trackingUI(draft);
      ui.history.selectedDay = null;
      ui.history.returnFocusDay = group.day;
    }), "st-btn st-btn-primary",
  );
  back.dataset.backHistory = "true";
  root.append(back);
  const card = el("article", "st-card st-detail");
  card.append(
    el("span", "st-pill st-pill-source", "Sesión agrupada · registro compartido"),
    el("h2", "st-card-title", `Sesión del ${shortDate(group.day)}`),
    el("p", "st-detail-date", `Día local: ${group.day}`),
    el(
      "p",
      "st-note st-highlight",
      `Al volver se conservan ejercicio «${filter.exercise === "all" ? "Todos los ejercicios" : exerciseLabel(state, filter.exercise)}» y periodo «${periodLabel(filter.period)}».`,
    ),
  );
  for (const id of group.exercises) {
    const block = el("section", "st-detail-exercise");
    const name = el("h3", null, exerciseLabel(state, id));
    name.dataset.exerciseName = id;
    block.append(name);
    const sets = el("ol", "st-set-list");
    group.rows
      .filter((row) => row.exerciseId === id)
      .forEach((row, index) => {
        const item = el("li", "st-set-row");
        item.dataset.setRow = row.id;
        item.append(
          el("span", "st-set-index", `Serie ${index + 1}`),
          el("span", "st-set-load", loadText(state, row.weightKg)),
          el("span", "st-set-reps", `${fmt(row.reps)} repeticiones`),
          el("span", "st-set-effort", `Esfuerzo: ${effortText(row)}`),
        );
        sets.append(item);
      });
    block.append(sets);
    card.append(block);
  }
  card.append(
    el("p", "st-note", "Fuente: state.history y, si hay una sesión en curso, state.session.recorded."),
  );
  root.append(card);
  root.append(
    el(
      "div",
      "st-controls",
      button("Ver en Progreso", () => {
        ctx.update((draft) => {
          trackingUI(draft).progress.exercise = group.exercises[0];
          trackingUI(draft).progress.period = "all";
        }, { redraw: false });
        ctx.navigate("progreso");
      }),
      button("Ver registro en Entrenar", () => ctx.navigate("entrenar")),
    ),
  );
  setTimeout(() => document.querySelector("[data-back-history]")?.focus(), 0);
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
      "Una tarjeta por día local. Abre la sesión para ver cada ejercicio y sus series con carga, repeticiones y esfuerzo cuando consta.",
    ),
  );

  const groups = groupByDay(rows);
  const selected = groups.find((group) => group.day === ui.history.selectedDay);
  if (ui.history.selectedDay && selected) {
    renderDetail(root, ctx, selected);
    return;
  }
  if (ui.history.selectedDay) ui.history.selectedDay = null;

  root.append(filterBar(state, ctx, "history"));
  root.append(
    el(
      "p",
      "st-note",
      `${groups.length} ${groups.length === 1 ? "sesión" : "sesiones"} · ${rows.length} ${rows.length === 1 ? "serie" : "series"} · ${ui.history.exercise === "all" ? "Todos los ejercicios" : exerciseLabel(state, ui.history.exercise)} · ${periodLabel(ui.history.period)}`,
    ),
  );

  if (groups.length === 0) {
    root.append(
      emptyCard(
        "Sin sesiones en este periodo",
        "No se dibuja una tarjeta vacía ni una curva de ceros: sin registros no hay nada que mostrar.",
        ctx,
        () =>
          ctx.update((draft) => {
            trackingUI(draft).history.period = "all";
          }),
      ),
    );
    root.append(pairControl(state, ctx));
    return;
  }

  const list = el("ul", "st-list");
  for (const group of groups) {
    const item = el("li");
    item.append(sessionCard(state, ctx, group));
    list.append(item);
  }
  root.append(list, pairControl(state, ctx));
  const focusDay = ui.history.returnFocusDay;
  if (focusDay) {
    ui.history.returnFocusDay = null;
    setTimeout(() => document.querySelector(`[data-session-day="${focusDay}"] [data-session-open]`)?.focus(), 0);
  }
}

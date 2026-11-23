// Shared tracking UI state is attached lazily to the demo state so demo.mjs stays untouched.
const UI_KEY = "trackingUI";

const periods = [
  { id: "all", label: "Todo el periodo" },
  { id: "recent", label: "Última semana" },
  { id: "early", label: "1–8 nov (sin registros)" },
];

const numberFormat = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
const pairIds = ["r2-demo-pullups-18nov", "r2-demo-pushups-18nov"];

// Unilateral fixtures live in the shared UI state only: they never enter state.history,
// so the R2 chart, goal radar and global index keep their previous inputs.
export const unilateralCases = [
  { id: "off", label: "Sin caso unilateral" },
  { id: "load", label: "Carga · 12 kg × 8 / 10 kg × 8" },
  { id: "duration", label: "Resistencia · 35 s / 25 s" },
  { id: "missing", label: "Incompleto · lado derecho omitido" },
  { id: "context", label: "Incompleto · contexto distinto" },
];

const extraExerciseLabels = { plank: "Plancha frontal" };

const unilateralFixtures = {
  load: [
    {
      id: "u-load-left", day: "2026-11-16", exerciseId: "dumbbell-floor-press",
      variant: "Press de suelo · mancuerna", round: 2, side: "left", criterion: "load",
      criterionLabel: "Carga a repeticiones iguales", weightKg: 12, amount: 8, amountUnit: "rep",
      effort: "near_failure", status: "complete", technique: "prono, banco plano",
      equipment: "mancuernas", conditions: "mismo tempo y rango", context: "Casa · banco plano · tempo 2-1-1",
    },
    {
      id: "u-load-right", day: "2026-11-16", exerciseId: "dumbbell-floor-press",
      variant: "Press de suelo · mancuerna", round: 2, side: "right", criterion: "load",
      criterionLabel: "Carga a repeticiones iguales", weightKg: 10, amount: 8, amountUnit: "rep",
      effort: null, status: "complete", technique: "prono, banco plano",
      equipment: "mancuernas", conditions: "mismo tempo y rango", context: "Casa · banco plano · tempo 2-1-1",
    },
  ],
  duration: [
    {
      id: "u-duration-left", day: "2026-11-16", exerciseId: "plank",
      variant: "Plancha frontal · antebrazos", round: 2, side: "left", criterion: "endurance",
      criterionLabel: "Resistencia a condiciones iguales", weightKg: null, amount: 35, amountUnit: "s",
      effort: "easy", status: "complete", technique: "antebrazos, cadera neutra",
      equipment: "sin material", conditions: "misma esterilla y postura", context: "Casa · esterilla · cadera neutra",
    },
    {
      id: "u-duration-right", day: "2026-11-16", exerciseId: "plank",
      variant: "Plancha frontal · antebrazos", round: 2, side: "right", criterion: "endurance",
      criterionLabel: "Resistencia a condiciones iguales", weightKg: null, amount: 25, amountUnit: "s",
      effort: null, status: "complete", technique: "antebrazos, cadera neutra",
      equipment: "sin material", conditions: "misma esterilla y postura", context: "Casa · esterilla · cadera neutra",
    },
  ],
  missing: [
    {
      id: "u-missing-left", day: "2026-11-16", exerciseId: "dumbbell-floor-press",
      variant: "Press de suelo · mancuerna", round: 2, side: "left", criterion: "load",
      criterionLabel: "Carga a repeticiones iguales", weightKg: 12, amount: 8, amountUnit: "rep",
      effort: "near_failure", status: "complete", technique: "prono, banco plano",
      equipment: "mancuernas", conditions: "mismo tempo y rango", context: "Casa · banco plano · tempo 2-1-1",
    },
    {
      id: "u-missing-right", day: "2026-11-16", exerciseId: "dumbbell-floor-press",
      variant: "Press de suelo · mancuerna", round: 2, side: "right", criterion: "load",
      criterionLabel: "Carga a repeticiones iguales", weightKg: null, amount: null, amountUnit: "rep",
      effort: null, status: "omitted", technique: "prono, banco plano",
      equipment: "mancuernas", conditions: "mismo tempo y rango", context: "Casa · banco plano · tempo 2-1-1",
      omissionReason: "Lado omitido en la ronda 2",
    },
  ],
  context: [
    {
      id: "u-context-left", day: "2026-11-16", exerciseId: "dumbbell-floor-press",
      variant: "Press de suelo · mancuerna", round: 2, side: "left", criterion: "load",
      criterionLabel: "Carga a repeticiones iguales", weightKg: 12, amount: 8, amountUnit: "rep",
      effort: "near_failure", status: "complete", technique: "prono, banco plano",
      equipment: "mancuernas", conditions: "tempo 2-1-1", context: "Casa · banco plano · tempo 2-1-1",
    },
    {
      id: "u-context-right", day: "2026-11-16", exerciseId: "dumbbell-floor-press",
      variant: "Press de suelo · mancuerna", round: 2, side: "right", criterion: "load",
      criterionLabel: "Carga a repeticiones iguales", weightKg: 10, amount: 8, amountUnit: "rep",
      effort: null, status: "complete", technique: "neutro, banco inclinado",
      equipment: "mancuernas + banda", conditions: "pausa de 2 s", context: "Casa · banco inclinado · pausa de 2 s",
    },
  ],
};

const sideRank = (row) => (row.side === "left" ? 0 : row.side === "right" ? 1 : 2);
const sideLabel = (side) => (side === "left" ? "Izquierdo" : side === "right" ? "Derecho" : side ?? "Lado");

export function trackingUI(state) {
  if (!state[UI_KEY]) {
    state[UI_KEY] = {
      history: {
        exercise: "all",
        period: "all",
        selectedDay: null,
        returnFocusDay: null,
        returnTo: null,
        demoPair: false,
        unilateralFocusId: null,
      },
      unilateral: { caseId: "off" },
      progress: { exercise: "all", period: "all", metric: "both", demoGoals: false },
      measures: { tab: "perimeters", openId: "waist", sex: "male", message: "", drafts: {}, revealGuide: false, search: "", guideOpen: true },
      units: "metric",
      coachOptIn: false,
    };
  }
  const ui = state[UI_KEY];
  if (!ui.history) {
    ui.history = {
      exercise: "all", period: "all", selectedDay: null,
      returnFocusDay: null, returnTo: null, demoPair: false, unilateralFocusId: null,
    };
  }
  if (ui.history.unilateralFocusId === undefined) ui.history.unilateralFocusId = null;
  if (ui.history.returnTo === undefined) ui.history.returnTo = null;
  if (!ui.progress) ui.progress = { exercise: "all", period: "all", metric: "both", demoGoals: false };
  if (!ui.measures) ui.measures = { tab: "perimeters", openId: "waist", drafts: {}, revealGuide: false, search: "", guideOpen: true };
  if (!ui.measures.drafts) ui.measures.drafts = {};
  if (ui.measures.revealGuide === undefined) ui.measures.revealGuide = false;
  if (ui.measures.search === undefined) ui.measures.search = "";
  if (ui.measures.guideOpen === undefined) ui.measures.guideOpen = true;
  if (!ui.unilateral) ui.unilateral = { caseId: "off" };
  if (typeof ui.unilateral.caseId !== "string") ui.unilateral.caseId = "off";
  return ui;
}

/** The same side records that Entrenar and ZEN wrote into the current session. */
export function recordedUnilateralRows(state) {
  const unilateral = state.session?.unilateral;
  if (!unilateral) return [];
  const records = new Map(unilateral.records.map((entry) => [entry.key, entry]));
  return Object.values(unilateral.rounds).flatMap((round) => {
    const rows = Object.entries(round.sides)
      .filter(([, side]) => side.status === "recorded" || side.status === "skipped");
    if (rows.every(([, side]) => side.status !== "recorded")) return [];
    return rows.flatMap(([side, status]) => {
      const record = records.get(status.recordKey);
      if (!record && status.status === "recorded") return [];
      const seconds = state.exercises[round.exerciseId]?.amountKind === "seconds";
      return [{
        id: record?.key ?? `${round.key}|${side}`,
        roundId: round.key,
        round: round.round,
        day: state.today,
        exerciseId: round.exerciseId,
        variant: round.variant,
        side,
        amount: record?.amount ?? null,
        amountUnit: seconds ? "s" : "reps",
        reps: seconds ? null : (record?.amount ?? null),
        seconds: seconds ? (record?.amount ?? null) : null,
        weightKg: record?.weightKg ?? null,
        effort: record?.effort ?? null,
        status: record ? "recorded" : "omitted",
        criterion: seconds ? "endurance" : "load",
        criterionLabel: seconds ? "resistencia" : "rendimiento",
        technique: record?.technique ?? null,
        equipment: record?.equipment ?? null,
        context: "Sesión registrada",
        source: "state.session.unilateral",
        recordedAt: record?.recordedAt ?? "",
      }];
    });
  });
}

export function unilateralRows(state) {
  const real = recordedUnilateralRows(state);
  const caseId = trackingUI(state).unilateral?.caseId ?? "off";
  if (caseId === "off") return real;
  return [...real, ...(unilateralFixtures[caseId] ?? [])
    .map((row) => ({ ...row, source: "trackingUI.unilateral.fixture" }))
    .sort((a, b) => sideRank(a) - sideRank(b))];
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
  return state.exercises?.[id]?.name ?? extraExerciseLabels[id] ?? id;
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
  const matches = (row) =>
    (filter.exercise === "all" || row.exerciseId === filter.exercise) &&
    periodMatches(state, row.day, filter.period);
  const base = sharedRows(state).filter(matches);
  if (kind !== "history") return base;
  return [...base, ...unilateralRows(state).filter(matches)].sort(
    (a, b) => localDay(a.day).localeCompare(localDay(b.day)) || String(a.id).localeCompare(String(b.id)),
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
  const exerciseIds = [
    ...new Set([...sharedRows(state), ...unilateralRows(state)].map((row) => row.exerciseId)),
  ];
  const exerciseOptions = [
    { id: "all", label: "Todos los ejercicios" },
    ...exerciseIds.map((id) => ({ id, label: exerciseLabel(state, id) })),
  ];
  const select = (label, options, key) => {
    const field = selectControl(
      options,
      filter[key],
      (value) =>
        ctx.update((draft) => {
          const ui = trackingUI(draft);
          ui[kind][key] = value;
          if (kind === "history") {
            ui.history.selectedDay = null;
            ui.history.returnTo = null;
          }
        }),
      label,
    );
    const suffix = key.charAt(0).toUpperCase() + key.slice(1);
    field.querySelector("select").dataset[`${kind}${suffix}`] = "true";
    return field;
  };
  return el(
    "div",
    "st-controls",
    select("Ejercicio", exerciseOptions, "exercise"),
    select("Periodo", periods, "period"),
  );
}

/** Shared case selector: the same ronda is used by Historial and Progreso. */
export function unilateralCaseControl(state, ctx) {
  const wrap = el("label", "st-field u-case-field");
  wrap.append(el("span", "st-label", "Caso unilateral"));
  const select = el("select", "st-select");
  for (const option of unilateralCases) {
    const node = el("option", null, option.label);
    node.value = option.id;
    if (option.id === trackingUI(state).unilateral?.caseId) node.selected = true;
    select.append(node);
  }
  select.dataset.unilateralCase = "true";
  select.addEventListener("change", () =>
    ctx.update((draft) => {
      const ui = trackingUI(draft);
      ui.unilateral.caseId = select.value;
      ui.history.unilateralFocusId = null;
    }),
  );
  wrap.append(select);
  return wrap;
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
       ui.history.returnTo = null;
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
    const summaries = sets.map((row) => {
      if (row.source === "trackingUI.unilateral.fixture" || row.side) {
        const status = row.status === "omitted" ? " · omitido" : "";
        return `${sideLabel(row.side)}: ${unilateralLoadText(row)} · ${unilateralAmountText(row)}${status}`;
      }
      return `${loadText(state, row.weightKg)} · ${fmt(row.reps)} repeticiones`;
    });
    item.append(
      label,
      el(
        "span",
        "st-note",
        `${sets.length} ${sets.length === 1 ? "serie" : "series"} · ${summaries.join(", ")}`,
      ),
    );
    list.append(item);
  }
  card.append(list);
  return card;
}

function unilateralLoadText(row) {
  if (row.status === "omitted" || !row) return "Sin registro";
  if (row.weightKg === null || row.weightKg === undefined) return "Sin carga externa";
  return `${fmt(row.weightKg)} kg`;
}

function unilateralAmountText(row) {
  if (row.status === "omitted" || row.amount === null || row.amount === undefined) return "Sin registro";
  return row.amountUnit === "s" ? `${fmt(row.amount)} s` : `${fmt(row.amount)} repeticiones`;
}

function unilateralStatusText(row) {
  if (row.status === "omitted") return "Omitido · sin dato (no cero)";
  if (row.status === "corrected") return "Corregido";
  return "Completado";
}

function unilateralPairBlock(state, rows) {
  const ordered = [...rows].sort((a, b) => sideRank(a) - sideRank(b));
  const block = el("section", "st-card u-pair-card");
  block.dataset.unilateralPair = String(ordered[0]?.round ?? "");
  block.append(
    el("span", "st-pill st-pill-source", `Par unilateral · ronda ${ordered[0]?.round ?? "—"}`),
    el("h3", "u-pair-title", `${exerciseLabel(state, ordered[0]?.exerciseId)} · ${ordered[0]?.variant ?? ""}`),
    el("p", "st-note", `Criterio: ${ordered[0]?.criterionLabel ?? "—"}. Dos filas ordenadas: izquierdo y derecho.`),
  );
  const list = el("ol", "u-pair-rows");
  for (const row of ordered) {
    const item = el("li", "u-side-row");
    item.dataset.unilateralSide = row.side;
    item.dataset.unilateralSource = row.id;
    item.tabIndex = 0;
    const label = el("span", "u-side-label", sideLabel(row.side));
    label.dataset.sideLabel = row.side;
    const values = el(
      "span",
      "u-side-values",
      `${unilateralLoadText(row)} · ${unilateralAmountText(row)} · Esfuerzo: ${row.status === "omitted" ? "Sin registrar" : effortText(row)}`,
    );
    const status = el(
      "span",
      `u-side-status ${row.status === "omitted" ? "u-status-omitted" : "u-status-complete"}`,
      unilateralStatusText(row),
    );
    status.dataset.unilateralStatus = row.status;
    const source = button(
      `Ver serie de origen ${row.id}`,
      () => {
        item.scrollIntoView({ block: "center" });
        item.focus();
      },
      "st-btn st-btn-small u-source-btn",
    );
    source.dataset.unilateralSourceButton = row.id;
    source.setAttribute("aria-label", `Ver serie de origen ${sideLabel(row.side)} ${row.id}`);
    item.append(label, values, status, source);
    list.append(item);
  }
  block.append(list);
  block.append(
    el(
      "p",
      "u-note",
      "Cada lado es un registro independiente. Un lado omitido se lee como «sin dato», nunca como cero ni como par comparable.",
    ),
  );
  return block;
}

function renderDetail(root, ctx, group) {
  const state = ctx.state;
  const filter = trackingUI(state).history;
  const focusId = filter.unilateralFocusId;
  filter.unilateralFocusId = null;
  const returnToProgreso = filter.returnTo === "progreso";
  const back = button(returnToProgreso ? "← Volver a Progreso" : "← Volver al historial", () => {
    ctx.update((draft) => {
      const ui = trackingUI(draft);
      ui.history.selectedDay = null;
      ui.history.returnFocusDay = group.day;
      ui.history.returnTo = null;
    }, { redraw: !returnToProgreso });
    if (returnToProgreso) ctx.navigate("progreso");
  }, "st-btn st-btn-primary");
  back.dataset.backHistory = "true";
  root.append(back);
  const card = el("article", "st-card st-detail");
  card.dataset.sessionDetail = group.day;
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
    const exerciseRows = group.rows.filter((row) => row.exerciseId === id);
    const pairRows = exerciseRows.filter(
      (row) => row.source === "trackingUI.unilateral.fixture" || Boolean(row.side),
    );
    const regularRows = exerciseRows.filter((row) => !pairRows.includes(row));
    if (pairRows.length) block.append(unilateralPairBlock(state, pairRows));
    if (regularRows.length) {
      const sets = el("ol", "st-set-list");
      regularRows.forEach((row, index) => {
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
    }
    card.append(block);
  }
  card.append(
    el(
      "p",
      "st-note",
      "Fuente: state.history y, si hay una sesión en curso, state.session.recorded. El par unilateral procede del caso sintético cargado y no modifica esa serie.",
    ),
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
  if (focusId) {
    setTimeout(() => {
      const target = document.querySelector(`[data-unilateral-source="${focusId}"]`);
      target?.scrollIntoView({ block: "center" });
      target?.focus();
    }, 0);
  } else {
    setTimeout(() => document.querySelector("[data-back-history]")?.focus(), 0);
  }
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
  if (ui.history.selectedDay && !selected) ui.history.selectedDay = null;

  const layout = el("div", "st-historial-layout");
  layout.dataset.detailOpen = String(Boolean(selected));
  const listPane = el("div", "st-historial-list");
  const detailPane = el("div", "st-historial-detail");
  layout.append(listPane, detailPane);
  root.append(layout);

  const controls = filterBar(state, ctx, "history");
  controls.append(unilateralCaseControl(state, ctx));
  listPane.append(controls);
  listPane.append(
    el(
      "p",
      "st-note",
      `${groups.length} ${groups.length === 1 ? "sesión" : "sesiones"} · ${rows.length} ${rows.length === 1 ? "serie" : "series"} · ${ui.history.exercise === "all" ? "Todos los ejercicios" : exerciseLabel(state, ui.history.exercise)} · ${periodLabel(ui.history.period)}`,
    ),
  );

  if (groups.length === 0) {
    listPane.append(
      emptyCard(
        "Sin sesiones en este periodo",
        "No se dibuja una tarjeta vacía ni una curva de ceros: sin registros no hay nada que mostrar.",
        ctx,
        () =>
          ctx.update((draft) => {
            trackingUI(draft).history.period = "all";
          }),
      ),
      pairControl(state, ctx),
    );
  } else {
    const list = el("ul", "st-list");
    for (const group of groups) {
      const item = el("li");
      item.append(sessionCard(state, ctx, group));
      list.append(item);
    }
    listPane.append(list, pairControl(state, ctx));
  }

  if (selected) {
    renderDetail(detailPane, ctx, selected);
  } else {
    detailPane.append(
      el(
        "div",
        "st-card st-detail-placeholder",
        el("h2", "st-card-title", "Detalle de la sesión"),
        el("p", "st-note", "Selecciona un día para ver sus ejercicios y series aquí."),
      ),
    );
  }

  const focusDay = ui.history.returnFocusDay;
  if (focusDay) {
    ui.history.returnFocusDay = null;
    setTimeout(() => document.querySelector(`[data-session-day="${focusDay}"] [data-session-open]`)?.focus(), 0);
  }
}

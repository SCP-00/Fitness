import { exposureSetsFromState } from "../domain/exposure-records.mjs";
import { muscleExposure, EFFORT_LABELS } from "../domain/muscle-exposure.mjs";
import { compareSides } from "../domain/unilateral.mjs";
import {
  button,
  el,
  effortText,
  emptyCard,
  exerciseLabel,
  filterBar,
  fmt,
  loadText,
  loadUnit,
  loadValue,
  localDay,
  periodMatches,
  rowsFor,
  shortDate,
  trackingUI,
  unilateralCaseControl,
  unilateralRows,
} from "./historial.mjs";

// UI1 · Evolución widget contract (shared vocabulary, no global index):
//  - "carga": last set per local day for one exercise, kg per dumbbell (or lb in demo display).
//    Compare only the same exercise id/variant and the same load kind; bodyweight has no kg value.
//  - "repeticiones": same set, unit "rep"; meaningful only together with the exercise id.
//  - "cintura": latest measurement per day, cm (or in), only same unit + same method (F3/Navy).
//  - "peso corporal": profile body mass, kg; a different series from any exercise load.
//  - goals: three independent explicit targets (bench, push-ups, arm girth), each 0–100 % of its
//    own target. Never aggregate them into a product figure; missing data stays "sin dato".

const metrics = [
  { id: "both", label: "Carga + repeticiones (ejes dobles)" },
  { id: "load", label: "Carga por mancuerna" },
  { id: "reps", label: "Repeticiones" },
];

const targets = [
  { id: "bench", label: "Banca", axis: "Banca", target: 25, unit: "kg", unitKey: "load" },
  { id: "pushups", label: "Flexiones", axis: "Flexiones", target: 12, unit: "repeticiones", unitKey: "reps" },
  { id: "arm", label: "Brazo", axis: "Brazo", target: 36, unit: "cm", unitKey: "length" },
];

function openSource(ctx, row) {
  ctx.update((draft) => {
    const ui = trackingUI(draft);
    ui.history.exercise = row.exerciseId;
    ui.history.period = "all";
    ui.history.selectedDay = localDay(row.day);
    ui.history.returnTo = "progreso";
    ui.history.unilateralFocusId = row.id ?? null;
  }, { redraw: false });
  ctx.navigate("historial");
}

/** Last set of each local day: a point always names the set it came from. */
export function chartPoints(rows, exerciseId) {
  const byDay = new Map();
  for (const row of rows.filter((item) => item.exerciseId === exerciseId)) {
    const day = localDay(row.day);
    const previous = byDay.get(day);
    if (!previous || String(row.id).localeCompare(String(previous.id)) > 0) byDay.set(day, row);
  }
  return [...byDay.entries()]
    .map(([day, row]) => ({ day, row, load: row.weightKg, reps: row.reps }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

function latestOf(rows, predicate) {
  return rows.filter(predicate).sort((a, b) => String(a.day).localeCompare(String(b.day))).at(-1) ?? null;
}

/** Each axis is an explicit goal; "sin dato" is never turned into zero. */
export function goalValues(state, useDemoGoals = false) {
  const history = state.history ?? [];
  const measurements = state.measurements ?? [];
  const extraHistory = useDemoGoals
    ? [{ id: "r2-goal-pushups", day: "2026-11-21", exerciseId: "push-ups", weightKg: 0, reps: 10 }]
    : [];
  const extraMeasures = useDemoGoals
    ? [{ id: "r2-goal-arm", type: "arm", day: "2026-11-21", value: 34.2, unit: "cm", method: "F3/Navy" }]
    : [];
  const rows = [...history, ...extraHistory];
  const values = [...measurements, ...extraMeasures];
  const bench = latestOf(rows, (row) => row.exerciseId === "dumbbell-floor-press" && row.weightKg !== null);
  const pushups = latestOf(rows, (row) => row.exerciseId === "push-ups" && row.reps !== null);
  const arm = latestOf(values, (row) => row.type === "arm" || row.type === "biceps");
  return {
    bench: bench?.weightKg ?? null,
    pushups: pushups?.reps ?? null,
    arm: arm?.value ?? null,
    sources: { bench: bench?.id ?? null, pushups: pushups?.id ?? null, arm: arm?.id ?? null },
  };
}

function goalControl(state, ctx) {
  const active = trackingUI(state).progress.demoGoals;
  return button(
    active ? "Quitar caso de metas" : "Cargar caso de metas",
    () =>
      ctx.update((draft) => {
        const ui = trackingUI(draft);
        ui.progress.demoGoals = !ui.progress.demoGoals;
      }),
    "st-btn st-btn-small",
  );
}

/** Pure provisional comparison until Codebuff publishes the unilateral domain contract. */
export function compareUnilateral(rows) {
  const left = rows.find((row) => row.side === "left") ?? null;
  const right = rows.find((row) => row.side === "right") ?? null;
  const base = { left, right, comparable: false, delta: "", result: "Sin comparación", reason: "" };
  if (!left || !right) {
    return { ...base, reason: "Falta un lado: una ronda sin par no cuenta como comparable." };
  }
  if (left.status === "omitted" || right.status === "omitted") {
    const missing = left.status === "omitted" ? "izquierdo" : "derecho";
    return {
      ...base,
      reason: `Lado ${missing} omitido: se lee como «sin registro», no como cero. Una ronda con un lado ausente no es un par comparable.`,
    };
  }
  const different = [];
  if (left.exerciseId !== right.exerciseId) different.push("ejercicio");
  if (left.variant !== right.variant) different.push("variante");
  if (left.criterion !== right.criterion) different.push("criterio");
  if (left.technique !== right.technique) different.push("técnica");
  if (left.equipment !== right.equipment) different.push("equipo");
  if (left.conditions !== right.conditions) different.push("condiciones");
  if (left.context !== right.context) different.push("contexto");
  if (different.length) {
    return {
      ...base,
      reason: `Contexto no comparable: ${different.join(", ")} distinto(s) entre los dos lados.`,
    };
  }
  if (left.criterion === "load") {
    if (left.amountUnit !== right.amountUnit || Number(left.amount) !== Number(right.amount)) {
      return {
        ...base,
        reason: "Criterio no comparable: cambian la carga y las repeticiones a la vez.",
      };
    }
    const deltaKg = Math.abs(Number(left.weightKg) - Number(right.weightKg));
    return {
      ...base,
      comparable: true,
      delta: `${fmt(deltaKg)} kg`,
      result: `Diferencia observada: ${fmt(deltaKg)} kg a ${fmt(left.amount)} repeticiones (izquierdo ${fmt(left.weightKg)} kg · derecho ${fmt(right.weightKg)} kg).`,
    };
  }
  if (left.criterion === "endurance") {
    const deltaSec = Math.abs(Number(left.amount) - Number(right.amount));
    return {
      ...base,
      comparable: true,
      delta: `${fmt(deltaSec)} s`,
      result: `Diferencia observada: ${fmt(deltaSec)} s bajo las mismas condiciones (izquierdo ${fmt(left.amount)} s · derecho ${fmt(right.amount)} s).`,
    };
  }
  return { ...base, reason: "Criterio no reconocido: no se calcula una diferencia." };
}

function unilateralReadingValue(row) {
  if (!row) return "Sin registro";
  if (row.status === "omitted") return "Omitido · sin registro";
  if (row.criterion === "endurance") return `${fmt(row.amount)} s · resistencia`;
  return `${row.weightKg == null ? "Peso corporal" : fmt(row.weightKg) + " kg"} · ${fmt(row.amount)} rep`;
}

function unilateralReading(state, ctx, row, label) {
  const article = el("article", "u-reading");
  article.dataset.unilateralReading = row?.side ?? label.toLowerCase();
  const effort = row?.status === "omitted" ? "Sin registrar" : effortText(row ?? {});
  article.append(
    el("h3", "u-reading-title", label),
    el("p", "u-reading-value", unilateralReadingValue(row)),
    el(
      "p",
      "u-note",
      row
        ? `${exerciseLabel(state, row.exerciseId)} · ${row.variant} · criterio: ${row.criterionLabel} · fecha: ${shortDate(row.day)} · esfuerzo: ${effort} · técnica: ${row.technique ?? "sin declarar"} · equipo: ${row.equipment ?? "sin declarar"} · ${row.context} · origen ${row.id}`
        : "Sin registro de origen.",
    ),
  );
  if (row) {
    const source = button(
      `Abrir registro ${label.toLowerCase()} · ${row.id}`,
      () => openSource(ctx, row),
      "st-btn st-btn-small u-source-link",
    );
    source.dataset.unilateralSourceLink = row.side;
    article.append(source);
  }
  return article;
}

function unilateralCard(state, ctx) {
  const caseId = trackingUI(state).unilateral?.caseId ?? "off";
  const available = unilateralRows(state);
  const newest = available.filter((row) => row.recordedAt)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0];
  const rows = newest
    ? available.filter((row) => row.roundId === newest.roundId)
    : available;
  let comparison = compareUnilateral(rows);
  if (newest) {
    const source = compareSides({
      exercise: {
        id: newest.exerciseId, name: exerciseLabel(state, newest.exerciseId),
        mode: "per-side", measure: newest.amountUnit === "s" ? "seconds" : "reps",
      },
      round: { round: newest.round, sides: Object.fromEntries(rows.map((row) => [row.side, row])) },
    });
    comparison = {
      ...comparison,
      comparable: source.comparable,
      reason: source.reason,
      result: source.summary,
      delta: source.difference ? `${fmt(source.difference.value)} ${source.difference.unit}` : "",
    };
  }
  const card = el("section", "st-card u-compare-card");
  card.dataset.unilateralComparison = newest ? "recorded" : caseId;
  card.append(
    el("span", "st-pill st-pill-source", "Seguimiento unilateral · una sola ronda"),
    el("h2", "st-card-title", "Comparación entre lados"),
    el(
      "p",
      "st-note",
      "Mismo ejercicio, variante, criterio y contexto. Una sola ronda describe una diferencia observada: no evalúa asimetría persistente ni sugiere ajustes.",
    ),
  );
  if (!rows.length) {
    card.append(
      el(
        "p",
        "u-note",
        "Cuando registres una ronda por lado, verás aquí la comparación.",
      ),
    );
    return card;
  }

  const grid = el("div", "u-compare-grid");
  grid.append(
    unilateralReading(state, ctx, comparison.left, "Izquierdo"),
    el("div", "u-compare-arrow", "↔"),
    unilateralReading(state, ctx, comparison.right, "Derecho"),
  );
  card.append(grid);

  const result = el(
    "p",
    comparison.comparable ? "u-result u-result-observed" : "u-result u-result-blocked",
    comparison.comparable ? comparison.result : "No comparable.",
  );
  result.dataset.unilateralResult = comparison.comparable ? "observed" : "blocked";
  card.append(result);
  if (comparison.comparable) {
    const delta = el("p", "u-delta", `${comparison.delta} · ${comparison.left.criterionLabel}`);
    delta.dataset.unilateralDelta = comparison.delta;
    card.append(delta);
  } else {
    const reason = el("p", "u-reason", `Motivo: ${comparison.reason}`);
    reason.dataset.unilateralReason = comparison.reason;
    card.append(reason);
  }
  card.append(
    el(
      "p",
      "u-note",
      "Fuente: dos registros independientes de la misma ronda. Este par no se agrega al radar de metas ni al índice global.",
    ),
  );
  return card;
}

function axisMax(values) {
  const max = Math.max(...values.filter((value) => Number.isFinite(value)), 1);
  return Math.ceil(max * 1.15 * 2) / 2;
}

function svg(tag, attrs = {}, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

function plotChart(state, ctx, points, metric, exerciseId) {
  const wrap = el("div", "st-plot");
  const showLoad = metric !== "reps";
  const showReps = metric !== "load";
  const rightAxis = metric === "both";
  const width = 720;
  const height = 280;
  const left = 58;
  const right = rightAxis ? 62 : 24;
  const top = 22;
  const bottom = 46;
  const innerWidth = width - left - right;
  const innerHeight = height - top - bottom;
  const loadMax = axisMax(points.map((point) => point.load ?? 0));
  const repsMax = axisMax(points.map((point) => point.reps ?? 0));
  const x = (index) => (points.length === 1 ? left + innerWidth / 2 : left + (innerWidth * index) / (points.length - 1));
  const y = (value, max) => top + innerHeight - (innerHeight * value) / max;

  const graphic = svg("svg", {
    viewBox: `0 0 ${width} ${height}`,
    preserveAspectRatio: "xMidYMid meet",
    "aria-hidden": "true",
    class: "st-plot-svg",
  });
  for (const fraction of [0, 0.5, 1]) {
    const yGrid = top + innerHeight * (1 - fraction);
    graphic.append(svg("line", { x1: left, x2: left + innerWidth, y1: yGrid, y2: yGrid, class: "st-grid-line" }));
  }
  graphic.append(svg("line", {
    x1: left, x2: left + innerWidth, y1: top + innerHeight, y2: top + innerHeight, class: "st-axis-line",
  }));

  const loadLabel = `Carga (${loadUnit(state)} por mancuerna)`;
  if (showLoad) {
    for (const fraction of [0, 0.5, 1]) {
      const value = loadValue(state, loadMax * fraction);
      const yTick = y(loadMax * fraction, loadMax);
      graphic.append(svg("text", { x: left - 8, y: yTick + 4, "text-anchor": "end", class: "st-tick" }, fmt(value)));
    }
    const line = svg("polyline", {
      points: points.map((point, index) => `${x(index)},${y(point.load ?? 0, loadMax)}`).join(" "),
      class: "st-series-load",
    });
    graphic.append(line);
    points.forEach((point, index) => {
      const circle = svg("circle", {
        cx: x(index), cy: y(point.load ?? 0, loadMax), r: 6, class: "st-marker st-marker-load",
        "data-point-index": index, role: "button",
      });
      circle.append(svg("title", {}, `Abrir sesión del ${shortDate(point.day)}`));
      circle.addEventListener("click", () => openSource(ctx, point.row));
      graphic.append(circle);
    });
  }
  if (showReps) {
    const positions = rightAxis ? left + innerWidth + 8 : left - 8;
    for (const fraction of [0, 0.5, 1]) {
      const yTick = y(repsMax * fraction, repsMax);
      graphic.append(svg("text", {
        x: positions, y: yTick + 4, "text-anchor": rightAxis ? "start" : "end", class: "st-tick st-tick-reps",
      }, fmt(repsMax * fraction)));
    }
    const line = svg("polyline", {
      points: points.map((point, index) => `${x(index)},${y(point.reps ?? 0, repsMax)}`).join(" "),
      class: "st-series-reps",
    });
    graphic.append(line);
    points.forEach((point, index) => {
      const circle = svg("circle", {
        cx: x(index), cy: y(point.reps ?? 0, repsMax), r: 5, class: "st-marker st-marker-reps",
        "data-reps-index": index,
      });
      circle.append(svg("title", {}, `${fmt(point.reps)} repeticiones · ${shortDate(point.day)}`));
      circle.addEventListener("click", () => openSource(ctx, point.row));
      graphic.append(circle);
    });
  }
  points.forEach((point, index) => {
    graphic.append(svg("text", {
      x: x(index), y: height - 16, "text-anchor": "middle", class: "st-tick", "data-x-label": "true",
    }, shortDate(point.day).replace(/ \d{4}$/, "")));
  });
  wrap.append(graphic);

  const axes = el("div", "st-plot-axes");
  if (showLoad) {
    const node = el("span", null, loadLabel);
    node.dataset.axisLoad = "true";
    axes.append(node);
  }
  if (showReps) {
    const node = el("span", "st-axis-reps", `Repeticiones (rep)${rightAxis ? " · eje derecho" : ""}`);
    node.dataset.axisReps = "true";
    axes.append(node);
  }
  wrap.append(axes);

  const legend = el("div", "st-legend");
  if (showLoad) legend.append(el("span", "st-legend-item", el("i", "st-swatch st-swatch-load"), `Carga · ${loadUnit(state)}`));
  if (showReps) legend.append(el("span", "st-legend-item", el("i", "st-swatch st-swatch-reps"), "Repeticiones · rep"));
  wrap.append(legend);

  const table = el("table", "st-table st-chart-table");
  const caption = el("caption", null, `Puntos de ${exerciseLabel(state, exerciseId)}: cada fila abre la sesión de ese día.`);
  table.append(caption);
  const headRow = el("tr");
  for (const title of ["Fecha local", "Carga", "Repeticiones", "Sesión"]) headRow.append(el("th", null, title));
  headRow.querySelectorAll("th").forEach((th) => th.setAttribute("scope", "col"));
  table.append(el("thead", null, headRow));
  const body = el("tbody");
  points.forEach((point, index) => {
    const row = el("tr");
    row.append(
      el("td", null, shortDate(point.day)),
      el("td", null, showLoad ? loadText(state, point.load) : "—"),
      el("td", null, showReps ? `${fmt(point.reps)} rep` : "—"),
    );
    const cell = el("td");
    const open = button(`Abrir sesión del ${shortDate(point.day)}`, () => openSource(ctx, point.row), "st-btn st-btn-small");
    open.dataset.pointRow = index;
    cell.append(open);
    row.append(cell);
    body.append(row);
  });
  table.append(body);
  wrap.append(table);
  return wrap;
}

function plotRadar(state, ctx) {
  const values = goalValues(state, trackingUI(state).progress.demoGoals);
  const known = targets.filter((target) => Number.isFinite(values[target.id])).length;
  const card = el("section", "st-card st-radar");
  card.append(
    el("span", "st-pill st-pill-reviewed", "Metas explícitas · escala común 0–100 %"),
    el("h2", "st-card-title", "Cumplimiento de metas"),
    el(
      "p",
      "st-note",
      `${known} de 3 metas con dato. Cada eje se mide contra su propia meta; ningún valor ausente cuenta como cero. Sin índice global.`,
    ),
  );

  const graphic = svg("svg", { viewBox: "0 0 340 300", class: "st-radar-svg", "aria-hidden": "true" });
  const cx = 170;
  const cy = 146;
  const radius = 96;
  const angle = (index) => -Math.PI / 2 + (index * 2 * Math.PI) / targets.length;
  const pointAt = (index, fraction) => [
    cx + Math.cos(angle(index)) * radius * fraction,
    cy + Math.sin(angle(index)) * radius * fraction,
  ];
  for (const fraction of [0.25, 0.5, 0.75, 1]) {
    const ring = svg("polygon", {
      points: targets.map((_, index) => pointAt(index, fraction).join(",")).join(" "),
      class: "st-radar-ring",
      "data-radar-ring": fraction,
    });
    graphic.append(ring);
  }
  targets.forEach((target, index) => {
    const [ex, ey] = pointAt(index, 1);
    graphic.append(svg("line", { x1: cx, y1: cy, x2: ex, y2: ey, class: "st-radar-spoke" }));
  });
  const fractions = targets.map((target) => {
    const value = values[target.id];
    return Number.isFinite(value) ? Math.min(1.25, value / target.target) : null;
  });
  const filled = fractions.filter((value) => value !== null);
  if (filled.length >= 2) {
    const polygon = targets.map((target, index) => {
      const fraction = fractions[index] ?? 0;
      return pointAt(index, Math.min(1, fraction)).join(",");
    }).join(" ");
    graphic.append(svg("polygon", { points: polygon, class: "st-radar-area" }));
  }
  targets.forEach((target, index) => {
    const fraction = fractions[index];
    if (fraction === null) {
      const [mx, my] = pointAt(index, 0);
      graphic.append(svg("circle", { cx: mx, cy: my, r: 5, class: "st-radar-missing", "data-radar-missing": target.id }));
    } else {
      const [px, py] = pointAt(index, Math.min(1, fraction));
      graphic.append(svg("circle", { cx: px, cy: py, r: 5, class: "st-radar-point" }));
    }
    const [lx, ly] = pointAt(index, 1.27);
    const label = svg("text", {
      x: lx, y: ly, "text-anchor": "middle", class: "st-radar-label", "data-radar-axis": target.id,
    }, target.axis);
    graphic.append(label);
  });
  card.append(graphic);
  card.append(el("p", "st-note", "Anillos: 0 %, 25 %, 50 %, 75 % y 100 % de cada meta."));

  const legend = el("dl", "st-goal-list");
  targets.forEach((target) => {
    const value = values[target.id];
    const knownValue = Number.isFinite(value);
    legend.append(el("dt", null, `${target.axis} · meta ${fmt(target.target)} ${target.unit}`));
    legend.append(
      el(
        "dd",
        null,
        knownValue
          ? `Referencia: ${fmt(value)} ${target.unit} (${fmt(Math.round((value / target.target) * 100))} % de la meta). Escala 0–100 % de esta meta. Procedencia: registro ${values.sources[target.id]}.`
          : `Sin dato: no se dibuja un cero. Escala 0–100 % de esta meta. Procedencia: sin registro.`,
      ),
    );
  });
  card.append(legend, goalControl(state, ctx));
  return card;
}

function effortCard(state, filters) {
  const input = exposureSetsFromState(state);
  const sets = input.sets.filter((set) =>
    periodMatches(state, set.day, filters.period) &&
    (filters.exercise === "all" || filters.exercise === set.exerciseId),
  );
  const exposure = muscleExposure({ ...input, sets });
  const { recordedSets, setsWithEffort } = exposure.totals;
  const section = el("section", "st-card");
  section.dataset.progressEffort = "true";
  section.append(el("h2", "st-card-title", "Esfuerzo registrado"));
  section.append(el("p", "st-note", `${setsWithEffort} de ${recordedSets} registros con esfuerzo · cada lado cuenta por separado.`));
  if (!recordedSets) return section;
  const summary = Object.entries(exposure.effort)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => `${EFFORT_LABELS[key]} ${count}`);
  section.append(el("p", null, summary.join(" · ")));
  return section;
}

export function render(root, ctx) {
  const state = ctx.state;
  const ui = trackingUI(state);
  const rows = rowsFor(state, "progress");
  root.append(el("h1", null, "Progreso"));
  root.append(
    el(
      "p",
      "st-sub",
      "Gráfico cartesiano con fecha y métrica elegida, unidades en los ejes, leyenda y tabla equivalente. Cada punto abre la sesión que lo produjo.",
    ),
  );

  const bar = filterBar(state, ctx, "progress");
  const metricField = el("label", "st-field");
  metricField.append(el("span", "st-label", "Métrica del gráfico"));
  const metricSelect = el("select", "st-select");
  for (const metric of metrics) {
    const option = el("option", null, metric.label);
    option.value = metric.id;
    if (metric.id === ui.progress.metric) option.selected = true;
    metricSelect.append(option);
  }
  metricSelect.addEventListener("change", () =>
    ctx.update((draft) => {
      trackingUI(draft).progress.metric = metricSelect.value;
    }),
  );
  metricSelect.dataset.progressMetric = "true";
  metricField.append(metricSelect);
  bar.append(metricField, unilateralCaseControl(state, ctx));
  root.append(bar, unilateralCard(state, ctx));

  if (rows.length === 0) {
    root.append(
      emptyCard(
        "Sin datos en este periodo",
        "Sin series no hay gráfico ni radar: no se dibuja una curva de ceros ni una meta inventada.",
        ctx,
        () =>
          ctx.update((draft) => {
            trackingUI(draft).progress.period = "all";
          }),
      ),
    );
    return;
  }

  const exerciseId =
    ui.progress.exercise !== "all"
      ? ui.progress.exercise
      : [...new Set(rows.map((row) => row.exerciseId))].find(
          (id) => chartPoints(rows, id).length >= 2,
        ) ?? rows[0].exerciseId;
  const points = chartPoints(rows, exerciseId);

  if (points.length < 2) {
    const card = el("div", "st-card st-empty");
    card.append(
      el("h2", "st-card-title", "Sin comparación temporal"),
      el(
        "p",
        "st-note",
        `Solo hay una fecha con datos de ${exerciseLabel(state, exerciseId)}. El estado sin datos no se rellena con una curva.`,
      ),
    );
    card.append(button("Ver la serie registrada", () => openSource(ctx, points[0].row), "st-btn st-btn-primary"));
    root.append(card, effortCard(state, ui.progress), plotRadar(state, ctx));
    return;
  }

  const first = points[0];
  const last = points.at(-1);
  const deltaKg = (last.load ?? 0) - (first.load ?? 0);
  const deltaText = `${deltaKg >= 0 ? "+" : "−"}${fmt(Math.abs(loadValue(state, deltaKg)))} ${loadUnit(state)}`;
  const range = el(
    "p",
    "st-note st-range-summary",
    `Rango visible: ${shortDate(first.day)} → ${shortDate(last.day)} · ${points.length} ${points.length === 1 ? "fecha" : "fechas"} · carga en ${loadUnit(state)}`,
  );
  range.dataset.rangeSummary = "true";
  root.append(range);
  root.append(
    el(
      "p",
      "st-conclusion",
      `${exerciseLabel(state, exerciseId)}: ${loadText(state, first.load)} → ${loadText(state, last.load)}, ${fmt(first.reps)} → ${fmt(last.reps)} repeticiones. ${deltaText} entre el ${shortDate(first.day)} y el ${shortDate(last.day)}.`,
    ),
  );
  root.append(plotChart(state, ctx, points, ui.progress.metric, exerciseId));
  root.append(
    el(
      "p",
      "st-note",
      "Cada punto es la última serie registrada de ese día local. La tabla muestra los mismos valores y sirve como equivalente legible con teclado.",
    ),
  );
  root.append(effortCard(state, ui.progress), plotRadar(state, ctx));
}

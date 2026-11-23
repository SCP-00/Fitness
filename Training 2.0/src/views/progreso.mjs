import {
  button,
  el,
  emptyCard,
  exerciseLabel,
  filterBar,
  fmt,
  loadText,
  loadUnit,
  loadValue,
  rowsFor,
  shortDate,
  trackingUI,
} from "./historial.mjs";

function openSource(ctx, row) {
  ctx.update((draft) => {
    const ui = trackingUI(draft);
    ui.history.exercise = row.exerciseId;
    ui.history.period = "all";
    ui.history.selectedId = row.id;
  }, { redraw: false });
  ctx.navigate("historial");
}

function pointCard(state, ctx, row, max, label) {
  const card = el("div", "st-card st-point");
  card.append(
    el("span", "st-label", label),
    el("p", "st-value", loadText(state, row.weightKg)),
    el("p", "st-note", `${fmt(row.reps)} repeticiones · ${shortDate(row.day)}`),
  );
  const bar = el("div", "st-bar");
  bar.setAttribute("aria-hidden", "true");
  const fill = el("span");
  fill.style.setProperty("--w", `${Math.max(6, (row.weightKg / max) * 100)}%`);
  bar.append(fill);
  card.append(bar);
  card.append(button(`Ver origen · ${shortDate(row.day)}`, () => openSource(ctx, row), "st-btn st-btn-small"));
  return card;
}

function comparisonTable(state, ctx, series) {
  const wrap = el("div", "st-table-wrap");
  const table = el("table", "st-table");
  const head = el("thead");
  const headRow = el("tr");
  for (const title of ["Fecha", "Serie", "Carga", "Repeticiones", "Origen"]) {
    headRow.append(el("th", null, title));
  }
  head.append(headRow);
  const body = el("tbody");
  for (const row of series) {
    const tr = el("tr");
    tr.append(
      el("td", null, shortDate(row.day)),
      el("td", null, exerciseLabel(state, row.exerciseId)),
      el("td", null, loadText(state, row.weightKg)),
      el("td", null, fmt(row.reps)),
    );
    const cell = el("td");
    cell.append(button("Abrir serie", () => openSource(ctx, row), "st-btn st-btn-small"));
    tr.append(cell);
    body.append(tr);
  }
  table.append(head, body);
  wrap.append(table);
  return wrap;
}

export function render(root, ctx) {
  const state = ctx.state;
  const rows = rowsFor(state, "progress");
  root.append(el("h1", null, "Progreso"));
  root.append(
    el(
      "p",
      "st-sub",
      "Comparación de carga por mancuerna con fechas, repeticiones y enlace a la serie de origen.",
    ),
  );
  root.append(filterBar(state, ctx, "progress"));

  if (rows.length === 0) {
    root.append(
      emptyCard(
        "Sin registros en este periodo",
        "No se dibuja una curva de ceros: sin series no hay comparación ni línea que trazar.",
        ctx,
        () =>
          ctx.update((draft) => {
            trackingUI(draft).progress.period = "all";
          }),
      ),
    );
    return;
  }

  const filter = trackingUI(state).progress;
  const exerciseId =
    filter.exercise !== "all"
      ? filter.exercise
      : [...new Set(rows.map((row) => row.exerciseId))].find(
          (id) => rows.filter((row) => row.exerciseId === id).length >= 2,
        ) ?? rows[0].exerciseId;
  const series = rows.filter((row) => row.exerciseId === exerciseId);

  const hasLoad = (row) => row.weightKg !== null && row.weightKg !== undefined;
  if (series.length < 2 || !series.every(hasLoad)) {
    const card = el("div", "st-card st-empty");
    card.append(
      el("h2", "st-card-title", "Aún no hay comparación"),
      el(
        "p",
        "st-note",
        `Solo hay una serie comparable de ${exerciseLabel(state, exerciseId)} en este periodo (${shortDate(series[0].day)}). Falta una segunda fecha; no se inventa una curva.`,
      ),
    );
    card.append(
      button("Ver la serie registrada", () => openSource(ctx, series[0]), "st-btn st-btn-primary"),
    );
    root.append(card);
    return;
  }

  const first = series[0];
  const last = series[series.length - 1];
  const deltaKg = last.weightKg - first.weightKg;
  const deltaText = `${deltaKg >= 0 ? "+" : "−"}${fmt(Math.abs(loadValue(state, deltaKg)))} ${loadUnit(state)}`;
  const percent = first.weightKg ? (deltaKg / first.weightKg) * 100 : 0;
  const max = Math.max(first.weightKg, last.weightKg) || 1;

  root.append(
    el(
      "p",
      "st-conclusion",
      `${exerciseLabel(state, exerciseId)}: ${loadText(state, first.weightKg)} → ${loadText(state, last.weightKg)}, ${fmt(first.reps)} → ${fmt(last.reps)} repeticiones. ${deltaText} (${fmt(percent)} %) entre el ${shortDate(first.day)} y el ${shortDate(last.day)}.`,
    ),
  );

  const compare = el("div", "st-compare");
  compare.append(
    pointCard(state, ctx, first, max, "Lectura inicial"),
    el("span", "st-arrow", "→"),
    pointCard(state, ctx, last, max, "Lectura más reciente"),
  );
  root.append(compare);
  root.append(
    el(
      "p",
      "st-note",
      `Escala de las barras: 0 – ${fmt(loadValue(state, max))} ${loadUnit(state)} por mancuerna. El texto muestra los valores exactos; ambas series tienen ${fmt(first.reps)} repeticiones${first.reps === last.reps ? " (mismo número)" : " (número distinto)"}.`,
    ),
  );
  root.append(comparisonTable(state, ctx, series));
}

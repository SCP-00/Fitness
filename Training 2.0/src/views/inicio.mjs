import {
  baseGear,
  effectiveGear,
  formatLongDate,
  gearImage,
  gearName,
  resolveExercise,
  toggleGearForToday,
  ui1,
} from "./equipo.mjs";

const WEIGHT_TYPES = new Set(["weight", "body-weight", "bodyWeight", "bodyweight", "peso", "body"]);
const numberFormat = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function fmt(value) {
  return value === null || value === undefined || !Number.isFinite(Number(value))
    ? "—"
    : numberFormat.format(Number(value));
}

function dayMonth(day) {
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(
    new Date(`${day}T12:00:00`),
  );
}

/** Defensive: UI3 may publish a body-weight series under either shape. */
export function weightSeries(state) {
  const fromMeasurements = (state.measurements ?? [])
    .filter((row) => WEIGHT_TYPES.has(row?.type) && Number.isFinite(Number(row?.value)))
    .map((row) => ({ day: row.day, value: Number(row.value), source: row.id ?? "medidas" }));
  const extra = state.bodyWeight;
  if (typeof extra === "number" && Number.isFinite(extra)) {
    fromMeasurements.push({ day: state.today, value: extra, source: "state.bodyWeight" });
  } else if (extra && Number.isFinite(Number(extra.value))) {
    fromMeasurements.push({
      day: extra.day ?? state.today,
      value: Number(extra.value),
      source: "state.bodyWeight",
    });
  }
  return fromMeasurements.sort((a, b) => String(a.day).localeCompare(String(b.day)));
}

function exerciseRows(state) {
  const day = state.week[0];
  return day.exerciseIds
    .map((id, index) => resolveExercise(state, id))
    .map((item, index) => {
      const display = item.status === "substitute" ? item.substitute.name : item.name;
      const tag =
        item.status === "unavailable"
          ? '<span class="org-tag org-tag--none">Sin sustituto</span>'
          : item.status === "substitute"
            ? '<span class="org-tag org-tag--swap">Alternativa</span>'
            : '<span class="org-tag org-tag--ok">Listo</span>';
      return `<li class="org-hero__row"><span class="org-bullet">${index + 1}</span><span class="org-hero__name">${esc(display)}</span>${tag}</li>`;
    })
    .join("");
}

function gearChips(state) {
  const gear = baseGear(state);
  const today = effectiveGear(state, state.today);
  const extraToday = today.filter((id) => !gear.includes(id));
  return [...gear, ...extraToday]
    .map((id) => {
      const available = today.includes(id);
      const name = gearName(id);
      return `<button type="button" class="org-gear org-gear--chip${available ? "" : " org-gear--off"}" data-action="toggle-gear" data-gear="${esc(id)}" aria-pressed="${available}" aria-label="${esc(name)} · ${available ? "disponible hoy; pulsar para marcar que hoy no está" : "marcado como no disponible hoy; pulsar para volver a marcar"}">
        ${gearImage(id)}<span class="org-gear__name">${esc(name)}</span><span class="org-gear__state">${available ? "Sí" : "No"}</span>
      </button>`;
    })
    .join("");
}

function medal() {
  return '<svg class="org-medal" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="15" r="5" /><path d="M9 3l3 7 3-7M8 3h8" /></svg>';
}

function records(state) {
  const rows = [...(state.history ?? []), ...(state.session?.recorded ?? [])]
    .filter((row) => row && Number.isFinite(Number(row.weightKg)))
    .sort((a, b) => String(a.day ?? state.today).localeCompare(String(b.day ?? state.today)));
  const best = rows.reduce((top, row) => (!top || Number(row.weightKg) > Number(top.weightKg) ? row : top), null);
  if (!best) {
    return '<li class="org-record__empty">Sin récords registrados todavía.</li>';
  }
  const latest = rows[rows.length - 1];
  const name = state.exercises?.[best.exerciseId]?.name ?? "Ejercicio";
  return `<li class="org-record__row">
      <span class="org-record__badge">${medal()}<span class="org-sr-only">Récord</span></span>
      <span class="org-record__text"><strong>${esc(name)}</strong><small>Récord ${fmt(best.weightKg)} kg × ${esc(best.reps ?? "—")} rep · ${esc(dayMonth(best.day ?? state.today))}</small></span>
    </li>
    <li class="org-record__row org-record__row--last">
      <span class="org-record__badge org-record__badge--soft">${medal()}<span class="org-sr-only">Último registro</span></span>
      <span class="org-record__text"><strong>Último registro</strong><small>${fmt(latest.weightKg)} kg × ${esc(latest.reps ?? "—")} rep · ${esc(dayMonth(latest.day ?? state.today))}</small></span>
      <button type="button" class="org-link" data-action="record-session" data-id="${esc(latest.id ?? "")}" aria-label="Abrir sesión del ${esc(latest.day ?? state.today)} en Historial">Ver sesión</button>
    </li>`;
}

function streakStrip(state) {
  const labels = ["L", "M", "X", "J", "V", "S", "D"];
  const completed = new Set((state.history ?? []).map((row) => row.day));
  const planned = new Set(state.week.map((day) => day.day));
  const monday = new Date(`${state.today}T12:00:00`);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return labels
    .map((label, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      const isDone = completed.has(iso);
      const isPlan = !isDone && planned.has(iso) && iso >= state.today;
      const kind = isDone ? "done" : isPlan ? "plan" : "idle";
      const title = `${iso} · ${isDone ? "completado" : isPlan ? "planificado" : "sin sesión"}`;
      return `<span data-kind="${kind}" data-today="${iso === state.today}" title="${esc(title)}" aria-label="${esc(title)}">${label}</span>`;
    })
    .join("");
}

function streakCount(state) {
  const days = [...new Set((state.history ?? []).map((row) => row.day))].sort();
  let count = 0;
  for (let index = days.length - 1; index > 0; index -= 1) {
    const gap = (Date.parse(`${days[index]}T00:00:00Z`) - Date.parse(`${days[index - 1]}T00:00:00Z`)) / 86400000;
    if (gap > 7) break;
    count += 1;
  }
  return days.length ? count + 1 : 0;
}

function sparkline(values, label) {
  if (!values.length) return '<p class="org-evo__empty">Sin datos para dibujar.</p>';
  if (values.length === 1) {
    return `<p class="org-evo__empty">Única lectura: ${fmt(values[0])}. Sin curva de dos puntos.</p>`;
  }
  const width = 132;
  const height = 30;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * (width - 4) + 2;
      const y = height - 3 - ((value - min) / span) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return `<svg class="org-spark" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}: ${values.map(fmt).join(", ")}">
      <polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>`;
}

/**
 * Contract with UI3: metric ids `load`, `weight`, `measure`. Each card exposes
 * label, unit, reference, target and a comparable series. Explicit goals come
 * from `state.goals`; a suggestion is labelled as such, never as a goal.
 */
export function evolutionMetrics(state) {
  const loadRows = [...(state.history ?? []), ...(state.session?.recorded ?? [])]
    .filter((row) => row && Number.isFinite(Number(row.weightKg)))
    .sort((a, b) => String(a.day ?? state.today).localeCompare(String(b.day ?? state.today)));
  const load = loadRows.map((row) => Number(row.weightKg));
  const lastLoad = load[load.length - 1];
  const suggestedLoad = Number.isFinite(lastLoad) ? Math.round((lastLoad + 2.5) * 10) / 10 : null;
  const loads = weightSeries(state);
  const weights = loads.map((row) => row.value);
  const measures = (state.measurements ?? [])
    .filter((row) => row?.type === "waist" && Number.isFinite(Number(row?.value)))
    .sort((a, b) => String(a.day).localeCompare(String(b.day)));
  const measureValues = measures.map((row) => Number(row.value));
  const goals = state.goals ?? {};
  const exerciseName = state.exercises?.[state.session?.exerciseId]?.name ?? "ejercicio principal";
  return [
    {
      id: "load",
      label: "Carga y reps",
      unit: "kg",
      series: load,
      reference: load[0] ?? null,
      target: Number.isFinite(Number(goals.loadKg)) ? Number(goals.loadKg) : suggestedLoad,
      targetKind: Number.isFinite(Number(goals.loadKg)) ? "objetivo" : "sugerencia",
      note: loadRows.length
        ? `${exerciseName} · ${esc(loadRows[loadRows.length - 1].reps ?? "—")} rep en la última serie`
        : "Sin cargas registradas",
    },
    {
      id: "weight",
      label: "Peso corporal",
      unit: "kg",
      series: weights,
      reference: weights[0] ?? null,
      target: Number.isFinite(Number(goals.weightKg)) ? Number(goals.weightKg) : null,
      targetKind: "objetivo",
      note: loads.length ? `Registro de Medidas · ${esc(dayMonth(loads[loads.length - 1].day))}` : "Sin registro de peso",
    },
    {
      id: "measure",
      label: "Cintura",
      unit: "cm",
      series: measureValues,
      reference: measureValues[0] ?? null,
      target: Number.isFinite(Number(goals.waistCm)) ? Number(goals.waistCm) : null,
      targetKind: "objetivo",
      note: measures.length ? `Última medida · ${esc(dayMonth(measures[measures.length - 1].day))}` : "Sin medidas",
    },
  ];
}

function evolutionBody(state) {
  const metrics = evolutionMetrics(state);
  const index = ((ui1(state).evolutionIndex ?? 0) % metrics.length + metrics.length) % metrics.length;
  const metric = metrics[index];
  return `<div class="org-evo__body" data-role="evo-body" data-metric="${esc(metric.id)}">
      <p class="org-evo__title">${esc(metric.label)}</p>
      <p class="org-evo__value">${fmt(metric.series.at(-1))} <span>${esc(metric.unit)}</span></p>
      ${sparkline(metric.series, metric.label)}
      <dl class="org-evo__meta">
        <div><dt>Referencia</dt><dd>${fmt(metric.reference)} ${esc(metric.unit)}</dd></div>
        <div><dt>Objetivo</dt><dd>${fmt(metric.target)}${metric.target === null ? "" : ` ${esc(metric.unit)}`}${metric.target === null ? "" : `<small>${esc(metric.targetKind)}</small>`}</dd></div>
      </dl>
      <p class="org-evo__note" title="${esc(metric.note)}">${metric.note}</p>
    </div>`;
}

export function render(root, { state, navigate, update } = {}) {
  const today = state.week[0];
  const ctaLabel = state.session.recorded?.length ? "Continuar sesión" : "Empezar sesión";
  const completed = new Set((state.history ?? []).map((row) => row.day)).size;
  const planned = state.week.length;
  const metrics = evolutionMetrics(state);

  root.innerHTML = `<div class="org-view org-home">
    <header class="org-home__head">
      <div>
        <p class="org-eyebrow">Training 2.0 · semana sintética</p>
        <h1 class="org-greeting" data-role="greeting">Hola, ${esc(state.athlete)}</h1>
      </div>
      <p class="org-date" title="${esc(formatLongDate(state.today))}">${esc(formatLongDate(state.today))}</p>
    </header>

    <div class="org-home__grid">
      <section class="org-card org-hero" aria-labelledby="org-today-title">
        <div class="org-card-top">
          <p class="org-eyebrow">Rutina de hoy</p>
          <span class="org-chip">${esc(today.title)} · ${esc(today.exerciseIds.length)} ejercicios</span>
        </div>
        <h2 id="org-today-title">Plan de hoy</h2>
        <p class="org-hero__meta">${esc(state.exercises[today.exerciseIds[0]]?.name ?? "Sesión")} · ${esc(today.exerciseIds.length * 3)} series previstas</p>
        <ul class="org-hero__list" data-role="hero-list">${exerciseRows(state)}</ul>
        <div class="org-hero__actions">
          <button type="button" class="org-cta" data-action="start" data-testid="cta-inicio">${esc(ctaLabel)}</button>
          <button type="button" class="org-link" data-action="week">Ver semana</button>
        </div>
      </section>

      <div class="org-minis">
        <section class="org-card org-mini" aria-labelledby="org-gear-title">
          <div class="org-card-top">
            <p class="org-eyebrow">Equipo</p>
            <span class="org-chip" data-role="gear-count">${esc(effectiveGear(state).length)} disponibles hoy</span>
          </div>
          <h2 id="org-gear-title" class="org-mini__title">Selección rápida</h2>
          <div class="org-gear-list" data-role="gear-list">${gearChips(state)}</div>
        </section>

        <section class="org-card org-mini org-record" aria-labelledby="org-record-title">
          <div class="org-card-top">
            <p class="org-eyebrow">Récords</p>
            <span class="org-chip">Últimos logros</span>
          </div>
          <h2 id="org-record-title" class="org-mini__title">Mejores marcas</h2>
          <ul class="org-record__list" data-role="record-list">${records(state)}</ul>
        </section>

        <section class="org-card org-mini org-evo" aria-labelledby="org-evo-title">
          <div class="org-card-top org-evo__head">
            <p class="org-eyebrow">Evolución</p>
            <label class="org-evo__select"><span class="org-sr-only">Métrica de evolución</span>
              <select data-action="evo-select">
                ${metrics
                  .map(
                    (metric, index) =>
                      `<option value="${index}"${index === (ui1(state).evolutionIndex % metrics.length) ? " selected" : ""}>${esc(metric.label)}</option>`,
                  )
                  .join("")}
              </select>
            </label>
            <div class="org-evo__controls">
              <button type="button" class="org-evo__step" data-action="evo-prev" aria-label="Métrica anterior">‹</button>
              <button type="button" class="org-evo__step" data-action="evo-next" aria-label="Métrica siguiente">›</button>
            </div>
          </div>
          <h2 id="org-evo-title" class="org-sr-only">Evolución elegible</h2>
          ${evolutionBody(state)}
        </section>

        <section class="org-card org-mini" aria-labelledby="org-streak-title">
          <div class="org-card-top">
            <p class="org-eyebrow">Racha</p>
            <span class="org-chip">Futuro = plan</span>
          </div>
          <h2 id="org-streak-title" class="org-mini__title">Constancia</h2>
          <p class="org-streak__counts"><strong>${esc(streakCount(state))}</strong> racha · <strong>${esc(completed)}</strong> completados · <strong>${esc(planned)}</strong> planificados</p>
          <div class="org-streak" role="list" aria-label="Días de la semana: completado, planificado o sin sesión">${streakStrip(state)}</div>
        </section>
      </div>
    </div>
  </div>`;

  const patchHome = () => {
    const list = root.querySelector('[data-role="hero-list"]');
    if (list) list.innerHTML = exerciseRows(state);
    const chips = root.querySelector('[data-role="gear-list"]');
    if (chips) chips.innerHTML = gearChips(state);
    const count = root.querySelector('[data-role="gear-count"]');
    if (count) count.textContent = `${effectiveGear(state).length} disponibles hoy`;
    for (const button of root.querySelectorAll('[data-action="toggle-gear"]')) {
      const available = effectiveGear(state).includes(button.dataset.gear);
      button.setAttribute("aria-pressed", String(available));
      button.classList.toggle("org-gear--off", !available);
      const stateLabel = button.querySelector(".org-gear__state");
      if (stateLabel) stateLabel.textContent = available ? "Sí" : "No";
      button.setAttribute(
        "aria-label",
        `${gearName(button.dataset.gear)} · ${available ? "disponible hoy; pulsar para marcar que hoy no está" : "marcado como no disponible hoy; pulsar para volver a marcar"}`,
      );
    }
  };

  const patchEvolution = () => {
    const body = root.querySelector('[data-role="evo-body"]');
    if (body) body.outerHTML = evolutionBody(state);
    const select = root.querySelector('[data-action="evo-select"]');
    if (select) select.value = String(ui1(state).evolutionIndex % metrics.length);
  };

  const step = (delta) => {
    if (!update) return;
    const total = evolutionMetrics(state).length;
    update((draftState) => {
      const ui = ui1(draftState);
      ui.evolutionIndex = ((ui.evolutionIndex ?? 0) + delta + total) % total;
    }, { redraw: false });
    patchEvolution();
  };

  // root is reused by the shell: properties replace handlers from prior renders.
  root.onclick = (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || !root.contains(button)) return;
    const action = button.dataset.action;
    if (action === "start" && navigate) {
      navigate("entrenar");
    } else if (action === "week" && navigate) {
      navigate("rutinas");
    } else if (action === "toggle-gear" && update) {
      update((draftState) => {
        toggleGearForToday(draftState, button.dataset.gear);
      }, { redraw: false });
      patchHome();
    } else if (action === "evo-prev") {
      step(-1);
    } else if (action === "evo-next") {
      step(1);
    } else if (action === "record-session" && navigate) {
      update((draftState) => {
        ui1(draftState).recordSessionId = button.dataset.id || null;
        if (draftState.trackingUI?.history) draftState.trackingUI.history.selectedId = button.dataset.id || null;
      }, { redraw: false });
      navigate("historial");
    }
  };

  root.onchange = (event) => {
    const select = event.target.closest('[data-action="evo-select"]');
    if (!select || !root.contains(select) || !update) return;
    update((draftState) => {
      ui1(draftState).evolutionIndex = Number(select.value) || 0;
    }, { redraw: false });
    patchEvolution();
  };
}

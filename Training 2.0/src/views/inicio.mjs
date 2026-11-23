import { effectiveProfileId, formatLongDate, gearName, resolveExercise } from "./equipo.mjs";

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function dayMonth(day) {
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(new Date(`${day}T12:00:00`));
}

function streakStrip(state) {
  const labels = ["L", "M", "X", "J", "V", "S", "D"];
  const done = new Set(state.week.map((day) => day.day));
  const monday = new Date(`${state.today}T12:00:00`);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

  return labels
    .map((label, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      const isToday = iso === state.today;
      const isDone = done.has(iso);
      return `<span data-done="${isDone}" data-today="${isToday}" title="${esc(iso)}">${label}</span>`;
    })
    .join("");
}

export function render(root, { state, navigate, update } = {}) {
  const today = state.week[0];
  const profileId = effectiveProfileId(state);
  const profile = state.profiles[profileId];
  const resolved = today.exerciseIds.map((id) => resolveExercise(state, id));
  const ctaLabel = state.session.recorded?.length ? "Continuar sesión" : "Empezar sesión";

  const history = [...state.history].sort((a, b) => a.day.localeCompare(b.day));
  const latest = history[history.length - 1];
  const previous = history[history.length - 2];
  const delta = latest && previous ? latest.weightKg - previous.weightKg : 0;

  const measures = [...state.measurements]
    .filter((item) => item.type === "waist")
    .sort((a, b) => a.day.localeCompare(b.day));
  const firstMeasure = measures[0];
  const lastMeasure = measures[measures.length - 1];
  const measureDelta = firstMeasure && lastMeasure ? lastMeasure.value - firstMeasure.value : 0;
  const unit = lastMeasure?.unit ?? "cm";

  root.innerHTML = `<div class="org-view org-home">
    <header class="org-home__head">
      <div>
        <p class="org-eyebrow">Training 2.0 · semana sintética</p>
        <h1 class="org-greeting">Hola, ${esc(state.athlete)}</h1>
      </div>
      <p class="org-date">${esc(formatLongDate(state.today))}</p>
    </header>

    <div class="org-home__grid">
      <section class="org-card org-hero" aria-labelledby="org-today-title">
        <div class="org-card-top">
          <p class="org-eyebrow">Rutina de hoy</p>
          <span class="org-chip">${esc(profile?.name ?? profileId)} · ${esc(today.exerciseIds.length)} ejercicios</span>
        </div>
        <h2 id="org-today-title">${esc(today.title)}</h2>
        <p class="org-hero__meta">Plan original · ${esc(today.exerciseIds.length * 3)} series previstas</p>
        <ul class="org-hero__list">
          ${resolved
            .map((item, index) => {
              const display = item.status === "substitute" ? item.substitute.name : item.name;
              return `<li class="org-hero__row"><span class="org-bullet">${index + 1}</span><span class="org-hero__name">${esc(display)}</span><span class="org-tag ${item.status === "unavailable" ? "org-tag--none" : item.status === "substitute" ? "org-tag--swap" : "org-tag--ok"}">${item.status === "unavailable" ? "Sin sustituto" : item.status === "substitute" ? "Alternativa" : "Listo"}</span></li>`;
            })
            .join("")}
        </ul>
        <div class="org-hero__actions">
          <button type="button" class="org-cta" data-action="start" data-testid="cta-inicio">${esc(ctaLabel)}</button>
          <button type="button" class="org-link" data-action="week">Ver semana</button>
        </div>
      </section>

      <div class="org-minis">
        <section class="org-card org-mini" aria-labelledby="org-gear-title">
          <p class="org-eyebrow">Equipo</p>
          <h2 id="org-gear-title" class="org-mini__title">Selección rápida</h2>
          <p class="org-mini__value">${esc(profile?.name ?? profileId)}</p>
          <p class="org-mini__sub">${esc((profile?.gear ?? []).map(gearName).join(", ") || "sin equipo")}</p>
          <div class="org-mini__actions">
            <button type="button" class="org-pill" data-action="quick-home">Casa</button>
            <button type="button" class="org-pill" data-action="quick-away">Fuera de casa</button>
          </div>
        </section>

        <section class="org-card org-mini" aria-labelledby="org-record-title">
          <p class="org-eyebrow">Récord</p>
          <h2 id="org-record-title" class="org-mini__title">Press de suelo</h2>
          <p class="org-mini__value">${esc(latest?.weightKg ?? "—")} kg × ${esc(latest?.reps ?? "—")}</p>
          <p class="org-mini__sub">${esc(latest ? dayMonth(latest.day) : "sin datos")} · ${delta > 0 ? "+" : ""}${esc(delta)} kg vs. anterior</p>
        </section>

        <section class="org-card org-mini" aria-labelledby="org-progress-title">
          <p class="org-eyebrow">Evolución</p>
          <h2 id="org-progress-title" class="org-mini__title">Cintura</h2>
          <p class="org-mini__value">${esc(firstMeasure?.value ?? "—")} → ${esc(lastMeasure?.value ?? "—")} ${esc(unit)}</p>
          <p class="org-mini__sub">Referencia: ${esc(firstMeasure?.value ?? "—")} ${esc(unit)} (${esc(firstMeasure ? dayMonth(firstMeasure.day) : "—")}) · ${esc(measureDelta)} ${esc(unit)}</p>
        </section>

        <section class="org-card org-mini" aria-labelledby="org-streak-title">
          <p class="org-eyebrow">Racha</p>
          <h2 id="org-streak-title" class="org-mini__title">${esc(state.week.length)} sesiones esta semana</h2>
          <p class="org-mini__value">${esc(state.week.length)} de 7 días</p>
          <div class="org-streak" aria-label="Días con sesión: lunes, miércoles y viernes">${streakStrip(state)}</div>
        </section>
      </div>
    </div>
  </div>`;

  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || !root.contains(button)) return;
    const action = button.dataset.action;

    if (action === "start" && navigate) {
      navigate("entrenar");
    } else if (action === "week" && navigate) {
      navigate("rutinas");
    } else if ((action === "quick-home" || action === "quick-away") && update && navigate) {
      const id = action === "quick-home" ? "home" : "away";
      if (state.profiles[id]) update((draftState) => { draftState.pendingEquipment = id; });
      navigate("equipo");
    }
  });
}

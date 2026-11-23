import {
  effectiveGear,
  formatShortDay,
  formatWeekRange,
  gearName,
  resolveExercise,
  scopeLabel,
  ui1,
} from "./equipo.mjs";

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function templateCard(state, day, frequency) {
  const exercises = day.exerciseIds
    .map((id) => state.exercises?.[id])
    .filter(Boolean)
    .map((exercise) => {
      const gear = (exercise.gear ?? []).map(gearName).join(" + ") || "sin equipo";
      return `<li><strong>${esc(exercise.name)}</strong><small>${esc(gear)}</small></li>`;
    })
    .join("");
  return `<article class="org-routine org-routine--template" data-day="${esc(day.day)}">
      <header class="org-routine__head">
        <span class="org-routine__label">${esc(day.title)}</span>
        <span class="org-tag">${esc(frequency)}×/semana</span>
      </header>
      <p class="org-routine__meta">${esc(formatShortDay(day.day))} · ${esc(day.exerciseIds.length)} ejercicios · plantilla intacta</p>
      <details class="org-routine__detail"><summary>Ver detalle</summary>
        <ul class="org-exercise-list">${exercises}</ul>
      </details>
    </article>`;
}

function effectiveLine(state, id, day) {
  const item = resolveExercise(state, id, day);
  const display = item.status === "substitute" ? item.substitute.name : item.name;
  const tag =
    item.status === "ready"
      ? '<span class="org-tag org-tag--ok">Listo</span>'
      : item.status === "substitute"
        ? '<span class="org-tag org-tag--swap">Alternativa</span>'
        : '<span class="org-tag org-tag--none">Sin sustituto</span>';
  return `<li class="org-exercise"><span><strong>${esc(display)}</strong>${item.status === "substitute" ? `<small>antes: ${esc(item.name)}</small>` : ""}</span>${tag}</li>`;
}

function effectiveCard(state, day) {
  const gear = effectiveGear(state, day.day).map(gearName).join(" · ") || "sin equipo";
  return `<article class="org-routine org-routine--effective" data-day="${esc(day.day)}">
      <header class="org-routine__head">
        <span class="org-routine__label">${esc(formatShortDay(day.day))}</span>
        <span class="org-chip">${esc(scopeLabel(state, day.day))}</span>
      </header>
      <h3>${esc(day.title)}</h3>
      <p class="org-routine__meta">Equipo efectivo: ${esc(gear)}</p>
      <ul class="org-exercise-list">${day.exerciseIds.map((id) => effectiveLine(state, id, day.day)).join("")}</ul>
    </article>`;
}

export function render(root, { state, navigate, update } = {}) {
  const ui = ui1(state);
  const origin = ui.routineOrigin ?? "Plantilla";
  const counts = new Map();
  for (const day of state.week) counts.set(day.title, (counts.get(day.title) ?? 0) + 1);
  const templateDays = state.week
    .map((day) => templateCard(state, day, counts.get(day.title) ?? 1))
    .join("");
  const effectiveDays = state.week.map((day) => effectiveCard(state, day)).join("");

  root.innerHTML = `<div class="org-view org-rutinas">
    <header class="org-page-head">
      <div><p class="org-eyebrow">Planificación</p><h1>Rutinas</h1></div>
      <p class="org-date">Semana sintética · ${esc(formatWeekRange(state))}</p>
    </header>

    <div class="org-week-layout">
      <section class="org-card" aria-labelledby="org-template-title">
        <h2 id="org-template-title" class="org-card-title">Plantillas de la app</h2>
        <p class="org-note">Etiqueta, frecuencia y detalle. No cambian con el equipo.</p>
        <div class="org-routine-list">${templateDays}</div>
      </section>

      <section class="org-card" aria-labelledby="org-active-title">
        <div class="org-section-head">
          <h2 id="org-active-title" class="org-card-title">Rutina activa</h2>
          ${navigate ? '<button type="button" class="org-link" data-action="equipment">Cambiar equipo</button>' : ""}
        </div>
        <div class="org-origin">
          <label for="org-origin-select">Origen</label>
          <select id="org-origin-select" data-action="origin">
            ${["Propia", "Plantilla", "Recomendada"]
              .map(
                (option) =>
                  `<option value="${option}"${option === origin ? " selected" : ""}>${option}</option>`,
              )
              .join("")}
          </select>
          <span class="org-chip" data-role="origin-chip">${esc(origin)}</span>
        </div>
        <p class="org-note" role="status">Semana efectiva ${esc(formatWeekRange(state))}. Solo se adapta lo pendiente de la rutina activa; las plantillas y las series registradas no se reescriben.</p>
        <div class="org-routine-list">${effectiveDays}</div>
      </section>
    </div>
  </div>`;

  root.onclick = (event) => {
    const button = event.target.closest('[data-action="equipment"]');
    if (button && root.contains(button) && navigate) navigate("equipo");
  };

  root.onchange = (event) => {
    const select = event.target.closest('[data-action="origin"]');
    if (!select || !root.contains(select) || !update) return;
    update((draftState) => {
      ui1(draftState).routineOrigin = select.value;
    }, { redraw: false });
    const chip = root.querySelector('[data-role="origin-chip"]');
    if (chip) chip.textContent = select.value;
  };
}

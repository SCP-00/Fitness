import {
  effectiveProfileId,
  formatShortDay,
  formatWeekRange,
  gearName,
  resolveExercise,
  scopeLabel,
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

function gearList(state, profileId) {
  const gear = state.profiles[profileId]?.gear ?? [];
  return gear.length ? gear.map(gearName).join(" · ") : "sin equipo";
}

function exerciseLine(state, id, day) {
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

export function render(root, { state, navigate } = {}) {
  const templateDays = state.week
    .map(
      (day) => `<article class="org-day" data-day="${esc(day.day)}">
        <header class="org-day__head"><span class="org-day__name">${esc(formatShortDay(day.day))}</span><span class="org-tag">${esc(day.exerciseIds.length)} ejercicios</span></header>
        <h3>${esc(day.title)}</h3>
        <ul class="org-exercise-list">${day.exerciseIds.map((id) => exerciseLine(state, id, day.day)).join("")}</ul>
      </article>`,
    )
    .join("");

  const effectiveDays = state.week
    .map((day) => {
      const profileId = effectiveProfileId(state, day.day);
      const profile = state.profiles[profileId];
      const isFriday = day.day === state.week[state.week.length - 1].day;
      return `<article class="org-day org-day--effective ${isFriday ? "org-day--friday" : ""}" data-day="${esc(day.day)}">
        <header class="org-day__head"><span class="org-day__name">${esc(formatShortDay(day.day))}</span><span class="org-tag org-tag--swap">${esc(scopeLabel(state, day.day))}</span></header>
        <h3>${esc(day.title)}</h3>
        <p class="org-day__gear"><span class="org-chip">${esc(profile?.name ?? profileId)}</span>${esc(gearList(state, profileId))}</p>
        <ul class="org-exercise-list">${day.exerciseIds.map((id) => exerciseLine(state, id, day.day)).join("")}</ul>
      </article>`;
    })
    .join("");

  root.innerHTML = `<div class="org-view org-rutinas">
    <header class="org-page-head">
      <div><p class="org-eyebrow">Planificación</p><h1>Rutinas</h1></div>
      <p class="org-date">Semana sintética · ${esc(formatWeekRange(state))}</p>
    </header>

    <div class="org-week-layout">
      <section class="org-card" aria-labelledby="org-template-title">
        <h2 id="org-template-title" class="org-card-title">Plantilla semanal</h2>
        <p class="org-note">Los tres días prescritos. No se modifica al cambiar de equipo.</p>
        <div class="org-day-list">${templateDays}</div>
      </section>

      <section class="org-card" aria-labelledby="org-effective-title">
        <div class="org-section-head">
          <h2 id="org-effective-title" class="org-card-title">Vista efectiva</h2>
          ${navigate ? '<button type="button" class="org-link" data-action="equipment">Cambiar equipo</button>' : ""}
        </div>
        <p class="org-note" role="status">Hoy: ${esc(state.profiles[effectiveProfileId(state)]?.name)} · viernes: ${esc(state.profiles[effectiveProfileId(state, state.week[state.week.length - 1].day)]?.name)}. Las series registradas no se reescriben.</p>
        <div class="org-day-list">${effectiveDays}</div>
        <p class="org-note">«Sin sustituto» significa que el catálogo de demo no ofrece una alternativa compatible: no se inventa una.</p>
      </section>
    </div>
  </div>`;

  root.addEventListener("click", (event) => {
    const button = event.target.closest('[data-action="equipment"]');
    if (button && root.contains(button) && navigate) navigate("equipo");
  });
}

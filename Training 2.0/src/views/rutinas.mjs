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

const PROGRAMS = [
  { id: "full", name: "Cuerpo completo", days: [
    ["Cuerpo completo A", "dumbbell-floor-press", "dumbbell-split-squat", "pull-ups"],
    ["Cuerpo completo B", "push-ups", "reverse-lunge", "glute-bridge"],
    ["Cuerpo completo C", "dips", "pull-ups", "dumbbell-split-squat"],
  ] },
  { id: "split", name: "Tren superior e inferior", days: [
    ["Tren superior", "dumbbell-floor-press", "pull-ups", "dips"],
    ["Tren inferior", "dumbbell-split-squat", "glute-bridge"],
    ["Cuerpo completo", "dumbbell-floor-press", "pull-ups", "dumbbell-split-squat"],
  ] },
  { id: "bodyweight", name: "Peso corporal", days: [
    ["Empuje y pierna", "push-ups", "reverse-lunge"],
    ["Pierna y glúteos", "glute-bridge", "reverse-lunge"],
    ["Cuerpo completo", "push-ups", "reverse-lunge", "glute-bridge"],
  ] },
];

function programEquipment(state, program) {
  const gear = new Set();
  for (const [, ...ids] of program.days) {
    for (const id of ids) {
      for (const item of state.exercises?.[id]?.gear ?? []) gear.add(item);
    }
  }
  return gear.size ? [...gear].map(gearName).join(" · ") : "sin equipo";
}

function programCard(state, program, editable) {
  const equipment = programEquipment(state, program);
  return `<article class="org-routine org-routine--template" data-program="${esc(program.id)}" data-days="${program.days.length}" data-equipment="${esc(equipment)}">
    <h3>${esc(program.name)}</h3>
    <p class="org-routine__meta">${program.days.length} días/semana · Equipo: ${esc(equipment)}</p>
    <details><summary>Ver ejercicios</summary><ul>${program.days.map(([title, ...ids]) =>
      `<li><strong>${esc(title)}</strong> · ${ids.map((id) => esc(state.exercises[id]?.name ?? id)).join(" · ")}</li>`
    ).join("")}</ul></details>
    <button type="button" class="org-pill" data-action="apply-program" data-program="${program.id}" ${editable ? "" : "disabled"}>Usar plantilla</button>
  </article>`;
}

export function render(root, { state, navigate, update } = {}) {
  const ui = ui1(state);
  const origin = ui.routineOrigin ?? "Plantilla";
  const editable = state.session.status === "planned" && state.session.recorded.length === 0;
  const templateDays = PROGRAMS.map((program) => programCard(state, program, editable)).join("");
  const effectiveDays = state.week.map((day) => effectiveCard(state, day)).join("");

  root.innerHTML = `<div class="org-view org-rutinas">
    <header class="org-page-head">
      <div><p class="org-eyebrow">Planificación</p><h1>Rutinas</h1></div>
      <p class="org-date">Semana sintética · ${esc(formatWeekRange(state))}</p>
    </header>

    <div class="org-week-layout">
      <section class="org-card" aria-labelledby="org-template-title" data-role="catalog" data-testid="rutinas-catalogo">
        <h2 id="org-template-title" class="org-card-title">Catálogo de rutinas</h2>
        <p class="org-note">Nombre, frecuencia y equipo de cada plantilla. El catálogo no cambia con el equipo del día.</p>
        <div class="org-routine-list">${templateDays}</div>
      </section>

      <section class="org-card" aria-labelledby="org-active-title" data-role="active" data-testid="rutina-activa">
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
    const button = event.target.closest("[data-action]");
    if (!button || !root.contains(button)) return;
    if (button.dataset.action === "equipment" && navigate) navigate("equipo");
    if (button.dataset.action === "apply-program" && editable && update) {
      const program = PROGRAMS.find((item) => item.id === button.dataset.program);
      if (!program) return;
      update((draft) => {
        draft.week = draft.week.map((day, index) => {
          const plan = program.days[index];
          return plan ? { ...day, title: plan[0], exerciseIds: plan.slice(1) } : day;
        });
        ui1(draft).routineOrigin = "Plantilla";
        draft.session.exerciseId = draft.week[0].exerciseIds[0];
        draft.session.suggestionMeta = null;
      });
    }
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

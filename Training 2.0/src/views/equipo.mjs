import { DEMO_SUBSTITUTES, effectiveProfileId as profileForDay, planWeek } from "../domain/plan-equipment.mjs";

const GEAR_NAMES = {
  dumbbells: "mancuernas",
  "pull-up-bar": "barra de dominadas",
  "dip-bars": "paralelas",
  "jump-rope": "cuerda",
};

export function gearName(id) {
  return GEAR_NAMES[id] ?? id;
}

function equipmentContext(state) {
  return {
    today: state.today,
    baseProfileId: "home",
    changes: state.equipmentChanges ?? [],
  };
}

export function effectiveProfileId(state, day = state.today) {
  return profileForDay({ ...equipmentContext(state), day });
}

export function scopeLabel(state, day = state.today) {
  if (state.temporaryProfile && day === state.today) return "Solo hoy";
  if (state.profileId !== "home") return "Desde hoy";
  return "Perfil base";
}

export function resolveExercise(state, exerciseId, day = state.today) {
  const exercise = state.exercises[exerciseId];
  if (!exercise) {
    return { id: exerciseId, name: exerciseId, status: "unavailable", detail: "Ejercicio no disponible en la demo." };
  }

  const requiredGear = exercise.gear ?? [];
  const recordedSets = day === state.today
    ? Object.fromEntries([[exerciseId, state.session.recorded.filter((row) => row.exerciseId === exerciseId).length]])
    : {};
  const projection = planWeek({
    ...equipmentContext(state),
    exercises: state.exercises,
    profiles: state.profiles,
    week: [{ day, exerciseIds: [exerciseId], recordedSets }],
    substitutes: DEMO_SUBSTITUTES,
  }).days[0].exercises[0];
  const missingGear = projection.status === "substitute"
    ? requiredGear.filter((item) => !state.profiles[effectiveProfileId(state, day)]?.gear.includes(item))
    : projection.missingGear;
  const substitute = projection.status === "substitute" ? projection : null;

  if (missingGear.length === 0) {
    return {
      id: exerciseId,
      name: exercise.name,
      status: "ready",
      requiredGear,
      missingGear: [],
      gearLabel: requiredGear.length ? requiredGear.map(gearName).join(" + ") : "sin equipo",
      substitute: null,
      detail: "Disponible con el equipo de este día.",
    };
  }

  if (substitute) {
    return {
      id: exerciseId,
      name: exercise.name,
      status: "substitute",
      requiredGear,
      missingGear,
      gearLabel: missingGear.map(gearName).join(" + "),
      substitute,
      detail: `Falta ${missingGear.map(gearName).join(" + ")}. Alternativa de demo: ${substitute.name}.`,
    };
  }

  return {
    id: exerciseId,
    name: exercise.name,
    status: "unavailable",
    requiredGear,
    missingGear,
    gearLabel: missingGear.map(gearName).join(" + "),
    substitute: null,
    detail: `Falta ${missingGear.map(gearName).join(" + ")}. Sin sustituto compatible en el catálogo de demo.`,
  };
}

export function applyEquipmentChoice(state, scope) {
  const draft = state.pendingEquipment;
  if (!draft || !state.profiles[draft]) return false;

  if (scope === "today") {
    state.temporaryProfile = draft;
  } else if (scope === "from-today") {
    state.profileId = draft;
    state.temporaryProfile = null;
  } else {
    return false;
  }

  const changes = state.equipmentChanges ?? [];
  state.equipmentChanges = changes.filter(
    (change) => change.appliedOn !== state.today || (scope === "today" && change.scope !== "today"),
  );
  state.equipmentChanges.push({ scope, profileId: draft, appliedOn: state.today });
  state.pendingEquipment = null;
  return true;
}

export function cancelEquipmentDraft(state) {
  if (!state.pendingEquipment) return false;
  state.pendingEquipment = null;
  return true;
}

export function formatLongDate(day) {
  return new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${day}T12:00:00`),
  );
}

export function formatShortDay(day) {
  return new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric" }).format(new Date(`${day}T12:00:00`));
}

export function formatWeekRange(state) {
  const first = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(
    new Date(`${state.week[0].day}T12:00:00`),
  );
  const last = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(
    new Date(`${state.week[state.week.length - 1].day}T12:00:00`),
  );
  return `${first} – ${last}`;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function profileGear(state, profileId) {
  return (state.profiles[profileId]?.gear ?? []).map(gearName).join(", ") || "sin equipo";
}

function statusTag(status) {
  if (status === "ready") return '<span class="org-tag org-tag--ok">Listo</span>';
  if (status === "substitute") return '<span class="org-tag org-tag--swap">Alternativa</span>';
  return '<span class="org-tag org-tag--none">Sin sustituto</span>';
}

export function render(root, { state, navigate, update } = {}) {
  const draft = state.pendingEquipment;
  const baseId = state.profileId;
  const todayProfileId = effectiveProfileId(state);
  const friday = state.week[state.week.length - 1].day;
  const fridayProfileId = effectiveProfileId(state, friday);
  const draftName = draft ? state.profiles[draft]?.name : null;

  const rows = state.week.map((day) => {
    const profileId = effectiveProfileId(state, day.day);
    const profile = state.profiles[profileId];
    const resolved = day.exerciseIds.map((id) => resolveExercise(state, id, day.day));
    const exercises = resolved
      .map((item) => {
        const display = item.status === "substitute" ? item.substitute.name : item.name;
        return `<li class="org-preview-line"><span>${esc(display)}</span>${statusTag(item.status)}</li>`;
      })
      .join("");
    return `<tr data-day="${esc(day.day)}">
      <th scope="row"><strong>${esc(formatShortDay(day.day))}</strong><small>${esc(day.title)}</small></th>
      <td><span class="org-chip">${esc(profile?.name ?? profileId)}</span><small>${esc(profileGear(state, profileId))}</small></td>
      <td><ul class="org-preview-list">${exercises}</ul></td>
    </tr>`;
  }).join("");

  const recorded = state.session.recorded ?? [];
  const recordedRows = recorded.length
    ? recorded
        .map((set) => {
          const name = set.exerciseId ? state.exercises[set.exerciseId]?.name ?? "Serie registrada" : "Serie registrada";
          const load = set.weightKg == null ? "Peso corporal" : `${set.weightKg} kg`;
          return `<li><strong>${esc(name)}</strong><small>${esc(load)} × ${esc(set.reps)} rep · tal como se registró</small></li>`;
        })
        .join("")
    : '<li class="org-muted">Sin series registradas en esta demo.</li>';

  const recordedIds = new Set(recorded.map((set) => set.exerciseId).filter(Boolean));
  const pending = state.week[0].exerciseIds
    .filter((id) => !recordedIds.has(id))
    .map((id) => {
      const item = resolveExercise(state, id);
      const display = item.status === "substitute" ? item.substitute.name : item.name;
      return `<li><strong>${esc(display)}</strong><small>${esc(item.detail)}</small></li>`;
    })
    .join("");

  let statusText = `Perfil base: ${state.profiles[baseId]?.name ?? baseId}. Sin cambios temporales.`;
  if (state.temporaryProfile) {
    statusText = `Solo hoy: ${state.profiles[state.temporaryProfile]?.name}. El ${esc(formatShortDay(friday))} sigue con ${state.profiles[fridayProfileId]?.name}.`;
  } else if (state.profileId !== "home") {
    statusText = `Desde hoy: ${state.profiles[state.profileId]?.name} en los tres días pendientes.`;
  }

  root.innerHTML = `<div class="org-view org-equipo">
    <header class="org-page-head">
      <div><p class="org-eyebrow">Equipo disponible</p><h1>Equipamiento</h1></div>
      <p class="org-date">Semana sintética · ${esc(formatWeekRange(state))}</p>
    </header>

    <div class="org-equip-layout">
      <section class="org-card" aria-labelledby="org-profiles-title">
        <h2 id="org-profiles-title" class="org-card-title">Perfiles</h2>
        <p class="org-note">Base actual: <strong>${esc(state.profiles[baseId]?.name ?? baseId)}</strong> · hoy: <strong>${esc(state.profiles[todayProfileId]?.name ?? todayProfileId)}</strong></p>
        <div class="org-profile-options">
          ${Object.entries(state.profiles)
            .map(([id, profile]) => {
              const selected = draft === id || (!draft && todayProfileId === id);
              return `<button type="button" class="org-profile" data-action="draft" data-profile="${esc(id)}" aria-pressed="${selected}">
                <strong>${esc(profile.name)}</strong>
                <small>${esc(profileGear(state, id))}</small>
                <span class="org-tag ${selected ? "org-tag--ok" : ""}">${selected ? "Seleccionado" : "Elegir"}</span>
              </button>`;
            })
            .join("")}
        </div>
      </section>

      <section class="org-card" aria-labelledby="org-scope-title">
        <h2 id="org-scope-title" class="org-card-title">Alcance del cambio</h2>
        ${draft
          ? `<p class="org-draft">Borrador: <strong>${esc(draftName)}</strong></p>
             <div class="org-scope-buttons">
               <button type="button" class="org-cta org-cta--small" data-action="scope-today">Solo hoy</button>
               <button type="button" class="org-cta org-cta--small" data-action="scope-from">Desde hoy</button>
               <button type="button" class="org-pill" data-action="cancel">Cancelar</button>
             </div>
             <p class="org-note">Solo hoy afecta al ${esc(state.today)}. Desde hoy afecta a los tres días pendientes. Cancelar no toca nada.</p>`
          : `<p class="org-note org-empty">Elige Casa o Fuera de casa para ver «Solo hoy», «Desde hoy» y «Cancelar».</p>`}
        <p class="org-status" role="status">${statusText}</p>
        ${state.temporaryProfile
          ? `<button type="button" class="org-link" data-action="review-friday">Revisar el viernes →</button>`
          : ""}
      </section>
    </div>

    <section class="org-card org-week-preview" aria-labelledby="org-week-title">
      <div class="org-section-head">
        <div><h2 id="org-week-title" class="org-card-title">Semana efectiva</h2><p class="org-note">Plantilla intacta a la izquierda; resultado según el equipo disponible a la derecha.</p></div>
      </div>
      <div class="org-table-wrap">
        <table class="org-table">
          <thead><tr><th scope="col">Día</th><th scope="col">Equipo efectivo</th><th scope="col">Ejercicios y sustitutos</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p class="org-note">Press de suelo con mancuernas → flexiones (alternativa de demo). Dominadas sin barra → sin sustituto compatible.</p>
    </section>

    <section class="org-card org-session-preview" aria-labelledby="org-session-title">
      <h2 id="org-session-title" class="org-card-title">Sesión de hoy · ${esc(state.session.status === "planned" ? "planificada" : "en curso")}</h2>
      <div class="org-session-cols">
        <div><h3>Registrado</h3><ul>${recordedRows}</ul></div>
        <div><h3>Pendiente</h3><ul>${pending || '<li class="org-muted">Nada pendiente.</li>'}</ul></div>
      </div>
      <p class="org-note">Cambiar de equipo no reescribe las series registradas: solo altera la vista previa de lo pendiente.</p>
    </section>
  </div>`;

  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || !root.contains(button)) return;
    const action = button.dataset.action;

    if (action === "draft" && update) {
      const id = button.dataset.profile;
      if (state.profiles[id]) update((draftState) => { draftState.pendingEquipment = id; });
    } else if (action === "scope-today" && update) {
      update((draftState) => applyEquipmentChoice(draftState, "today"));
    } else if (action === "scope-from" && update) {
      update((draftState) => applyEquipmentChoice(draftState, "from-today"));
    } else if (action === "cancel" && update) {
      update((draftState) => cancelEquipmentDraft(draftState));
    } else if (action === "review-friday" && navigate) {
      navigate("rutinas");
    }
  });
}

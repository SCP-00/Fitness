import { ACTIVE_GYM_IDS, EQUIPMENT_CATALOG, equipmentOf } from "../domain/equipment-catalog.mjs";
import { DEMO_SUBSTITUTES, equipmentRevision } from "../domain/plan-equipment.mjs";

const GEAR_NAMES = {
  dumbbells: "mancuernas",
  "pull-up-bar": "barra de dominadas",
  "dip-bars": "paralelas",
  "jump-rope": "cuerda",
  barbell: "Barra olímpica",
  plates: "Discos",
  bench: "Banco ajustable",
  rack: "Rack de sentadillas",
  cables: "Polea",
  "leg-press": "Prensa de piernas",
  "lat-pulldown": "Jalón al pecho",
  "leg-extension": "Extensión de piernas",
};

const GEAR_VISUALS = {
  dumbbells: { category: "pesas" },
  "pull-up-bar": { category: "accesorios" },
  "dip-bars": { category: "accesorios" },
  "jump-rope": { category: "accesorios" },
  barbell: { category: "pesas", gym: true },
  plates: { category: "pesas", gym: true },
  bench: { category: "maquinas", gym: true },
  rack: { category: "maquinas", gym: true },
  cables: { category: "maquinas", gym: true, priority: true },
  "leg-press": { category: "maquinas", gym: true, priority: true },
  "lat-pulldown": { category: "maquinas", gym: true, priority: true },
  "leg-extension": { category: "maquinas", gym: true, priority: true },
};

const CATEGORY_LABELS = {
  pesas: "Pesas",
  maquinas: "Máquinas",
  accesorios: "Accesorios",
};

const GEAR_GLYPHS = {
  dumbbells:
    '<path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12" />',
  "pull-up-bar":
    '<path d="M3 4v16M21 4v16M3 5h18M8 5v4M16 5v4" />',
  "dip-bars":
    '<path d="M5 20V9h3v11M16 20V9h3v11M5 9h3M16 9h3" />',
  "jump-rope":
    '<path d="M6 4v4M18 4v4M6 8c0 6 12 2 12 8M6 16v4M18 16v4M6 8c0 6-2 8-2 8M18 16c0 0 2 2 2 2" />',
};
const GENERIC_GLYPH = '<circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" />';

/** UI1's lazily-created fields. demo.mjs is never edited. */
export function ui1(state) {
  if (!state.ui1) {
    state.ui1 = {
      evolutionIndex: 0,
      routineOrigin: "Plantilla",
      gearCategory: "maquinas",
      profile: {
        birthDate: "",
        sex: "",
        heightCm: null,
        email: "",
        notifications: false,
        notificationStatus: "",
      },
      profileText: { heightCm: "", weightKg: "" },
      ajustesMessage: "",
      recordSessionId: null,
    };
  }
  const current = state.ui1;
  current.profile ??= {
    birthDate: "",
    sex: "",
    heightCm: null,
    email: "",
    notifications: false,
    notificationStatus: "",
  };
  current.profileText ??= { heightCm: "", weightKg: "" };
  current.evolutionIndex ??= 0;
  current.routineOrigin ??= "Plantilla";
  current.gearCategory ??= "maquinas";
  current.ajustesMessage ??= "";
  current.recordSessionId ??= null;
  return current;
}

export function gearName(id) {
  return GEAR_NAMES[id] ?? equipmentOf(id)?.name ?? String(id ?? "");
}

/** Own line icons: no external assets, no third-party icon font. */
export function gearIcon(id, className = "org-gear__icon") {
  const glyph = GEAR_GLYPHS[id] ?? GENERIC_GLYPH;
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${glyph}</svg>`;
}

export function gearCategory(id) {
  return GEAR_VISUALS[id]?.category ?? equipmentOf(id)?.category ?? "accesorios";
}

export function gearImage(id, className = "org-gear__image") {
  const name = gearName(id);
  if (!GEAR_VISUALS[id]) return gearIcon(id, className);
  const src = `./assets/equipment/${encodeURIComponent(id)}.svg`;
  return `<img class="${className}" src="${esc(src)}" alt="${esc(name)}" width="24" height="24" loading="lazy" decoding="async" data-gear-image="${esc(id)}">`;
}

export function equipmentChanges(state) {
  if (!Array.isArray(state.equipmentChanges)) state.equipmentChanges = [];
  return state.equipmentChanges;
}

export function baseProfileId(state) {
  const candidate = state.baseProfileId ?? state.profileId ?? "home";
  return state.profiles?.[candidate] ? candidate : "home";
}

export function baseGear(state) {
  return [...(state.profiles?.[baseProfileId(state)]?.gear ?? [])];
}

/**
 * Stable declared catalog. It is captured once from the shared state so an
 * edit cannot make an item vanish from the editor before it can be cancelled.
 */
export function declaredInventory(state) {
  if (!Array.isArray(state.inventoryCatalog) || state.inventoryCatalog.length === 0) {
    const initial = [...baseGear(state)];
    const addInitial = (value) => {
      const id = typeof value === "string" ? value : value?.id;
      if (typeof id === "string" && id && !initial.includes(id)) initial.push(id);
    };
    for (const profile of Object.values(state.profiles ?? {})) {
      for (const item of profile?.gear ?? []) addInitial(item);
    }
    for (const item of Array.isArray(state.inventory) ? state.inventory : []) addInitial(item);
    if (state.gearCatalog && typeof state.gearCatalog === "object") {
      for (const id of Object.keys(state.gearCatalog)) addInitial(id);
    }
    state.inventoryCatalog = initial;
  }
  const ids = [...state.inventoryCatalog];
  const add = (value) => {
    const id = typeof value === "string" ? value : value?.id;
    if (typeof id === "string" && id && !ids.includes(id)) ids.push(id);
  };
  for (const profile of Object.values(state.profiles ?? {})) {
    for (const item of profile?.gear ?? []) add(item);
  }
  for (const item of Array.isArray(state.inventory) ? state.inventory : []) add(item);
  if (state.gearCatalog && typeof state.gearCatalog === "object") {
    for (const id of Object.keys(state.gearCatalog)) add(id);
  }
  for (const entry of EQUIPMENT_CATALOG) {
    if (entry.source === "extension" && entry.engine.support !== "none") add(entry.id);
  }
  return ids;
}

export function effectiveProfileId(state, day = state.today) {
  const changes = [...equipmentChanges(state)]
    .map((change, index) => ({ change, index }))
    .sort(
      (a, b) =>
        String(a.change.appliedOn).localeCompare(String(b.change.appliedOn)) || a.index - b.index,
    )
    .map((entry) => entry.change);
  let profileId = baseProfileId(state);
  let temporaryId = null;
  for (const change of changes) {
    if (String(change.appliedOn) > String(day)) continue;
    if (change.scope === "today") {
      if (change.appliedOn === day && day === state.today) temporaryId = change.profileId;
    } else if (change.scope === "from-today") {
      profileId = change.profileId;
    }
  }
  if (!changes.length && state.temporaryProfile && day === state.today) {
    temporaryId = state.temporaryProfile;
  }
  return temporaryId && state.profiles?.[temporaryId] ? temporaryId : profileId;
}

/** Gear actually usable on a civil day. `gearToday` never touches the base. */
export function effectiveGear(state, day = state.today) {
  if (day === state.today && Array.isArray(state.gearToday)) return [...state.gearToday];
  const profileId = effectiveProfileId(state, day);
  return [...(state.profiles?.[profileId]?.gear ?? [])];
}

export function scopeLabel(state, day = state.today) {
  if (Array.isArray(state.gearToday) && day === state.today) return "Solo hoy";
  if (state.temporaryProfile && day === state.today) return "Solo hoy";
  if (baseProfileId(state) !== "home") return "Desde hoy";
  return "Perfil base";
}

export function resolveExercise(state, exerciseId, day = state.today) {
  const exercise = state.exercises?.[exerciseId];
  if (!exercise) {
    return {
      id: exerciseId,
      name: exerciseId,
      status: "unavailable",
      requiredGear: [],
      missingGear: [],
      gearLabel: "sin dato",
      substitute: null,
      detail: "Ejercicio no disponible en la demo.",
    };
  }

  const gear = effectiveGear(state, day);
  const requiredGear = [...(exercise.gear ?? [])];
  const missingGear = requiredGear.filter((id) => !gear.includes(id));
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

  const alternates = DEMO_SUBSTITUTES[exerciseId] ?? state.substitutes?.[exerciseId] ?? [];
  const alternateId = alternates.find((id) => {
    const candidate = state.exercises?.[id];
    return candidate && (candidate.gear ?? []).every((item) => gear.includes(item));
  });
  if (alternateId) {
    const alternate = state.exercises[alternateId];
    return {
      id: exerciseId,
      name: exercise.name,
      status: "substitute",
      requiredGear,
      missingGear,
      gearLabel: missingGear.map(gearName).join(" + "),
      substitute: { id: alternateId, name: alternate.name, gear: alternate.gear ?? [] },
      detail: `Falta ${missingGear.map(gearName).join(" + ")}. Alternativa de demo: ${alternate.name}.`,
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

/** Custom event for UI2. No session/week card is duplicated here. */
export function announceGearChange(state, change) {
  const gear = effectiveGear(state, state.today);
  const profileId = effectiveProfileId(state, state.today);
  const revision = equipmentRevision({ gear, profileId });
  state.equipmentRevision = revision;
  const exerciseIds = state.week.find((entry) => entry.day === state.today)?.exerciseIds ?? [];
  const unavailable = exerciseIds
    .map((id) => resolveExercise(state, id))
    .filter((entry) => entry.status !== "ready");
  const detail = {
    revision,
    today: state.today,
    appliedOn: state.today,
    source: change.source,
    scope: change.scope,
    gearId: change.gearId ?? null,
    gear,
    baseGear: baseGear(state),
    profileId,
    unavailable,
  };
  state.lastEquipmentChange = detail;
  if (typeof window !== "undefined" && typeof window.CustomEvent === "function") {
    window.dispatchEvent(new window.CustomEvent("training2:equipmentchange", { detail }));
  }
  return detail;
}

/** Inicio: one touch changes today only, never the inventory base. */
export function toggleGearForToday(state, id) {
  if (!declaredInventory(state).includes(id)) return null;
  const before = Array.isArray(state.gearToday) ? [...state.gearToday] : effectiveGear(state, state.today);
  const enabled = !before.includes(id);
  const gear = enabled ? [...before, id] : before.filter((item) => item !== id);
  state.gearToday = gear;
  return announceGearChange(state, { source: "inicio", scope: "today", gearId: id });
}

const sameGear = (a, b) => a.length === b.length && a.every((id) => b.includes(id));

/** Equipo: the contextual scope bar appears only after a real edit. */
export function beginInventoryDraft(state, gear) {
  const proposed = [...new Set(gear.filter((id) => declaredInventory(state).includes(id)))];
  if (sameGear(proposed, baseGear(state))) {
    state.inventoryDraft = null;
    state.inventoryDraftBefore = null;
    return false;
  }
  state.inventoryDraftBefore = {
    gearToday: Array.isArray(state.gearToday) ? [...state.gearToday] : null,
    baseGear: baseGear(state),
    temporaryProfile: state.temporaryProfile ?? null,
  };
  state.inventoryDraft = proposed;
  return true;
}

export function editInventoryDraft(state, id) {
  if (!declaredInventory(state).includes(id)) return null;
  const before = Array.isArray(state.inventoryDraft) ? state.inventoryDraft : baseGear(state);
  const proposed = before.includes(id) ? before.filter((item) => item !== id) : [...before, id];
  if (sameGear(proposed, baseGear(state)) && !Array.isArray(state.gearToday)) {
    state.inventoryDraft = null;
    state.inventoryDraftBefore = null;
    return null;
  }
  return beginInventoryDraft(state, proposed) ? { gear: proposed } : null;
}

export function commitInventoryDraft(state, scope) {
  const draft = state.inventoryDraft;
  if (!draft) return null;
  const previous = state.inventoryDraftBefore;
  if (scope === "today") {
    state.gearToday = [...draft];
  } else if (scope === "from-today") {
    const profile = state.profiles[baseProfileId(state)];
    if (!profile) return null;
    profile.gear = [...draft];
    state.gearToday = null;
  } else if (scope === "cancel") {
    if (previous) {
      state.gearToday = previous.gearToday ? [...previous.gearToday] : null;
      state.temporaryProfile = previous.temporaryProfile;
      const profile = state.profiles[baseProfileId(state)];
      if (profile) profile.gear = [...previous.baseGear];
    }
    state.inventoryDraft = null;
    state.inventoryDraftBefore = null;
    return announceGearChange(state, { source: "equipo", scope: "cancel" });
  } else {
    return null;
  }
  state.inventoryDraft = null;
  state.inventoryDraftBefore = null;
  return announceGearChange(state, { source: "equipo", scope });
}

/** Legacy profile-level choice, kept compatible with the existing QA suite. */
export function applyEquipmentChoice(state, scope) {
  const draft = state.pendingEquipment;
  if (!draft || !state.profiles[draft]) return false;
  if (scope === "today") {
    state.temporaryProfile = draft;
    state.gearToday = [...(state.profiles[draft].gear ?? [])];
  } else if (scope === "from-today") {
    state.profileId = draft;
    state.temporaryProfile = null;
    state.gearToday = null;
  } else {
    return false;
  }
  const changes = equipmentChanges(state);
  state.equipmentChanges = changes.filter(
    (change) => change.appliedOn !== state.today || (scope === "today" && change.scope !== "today"),
  );
  state.equipmentChanges.push({ scope, profileId: draft, appliedOn: state.today });
  state.pendingEquipment = null;
  announceGearChange(state, { source: "equipo", scope: scope === "from-today" ? "from-today" : "today" });
  return true;
}

export function cancelEquipmentDraft(state) {
  if (!state.pendingEquipment && !state.inventoryDraft) return false;
  if (state.inventoryDraft) commitInventoryDraft(state, "cancel");
  state.pendingEquipment = null;
  return true;
}

export function formatLongDate(day) {
  return new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${day}T12:00:00`),
  );
}

export function formatShortDay(day) {
  return new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric" }).format(
    new Date(`${day}T12:00:00`),
  );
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

function statusTag(status) {
  if (status === "ready") return '<span class="org-tag org-tag--ok">Listo</span>';
  if (status === "substitute") return '<span class="org-tag org-tag--swap">Alternativa</span>';
  return '<span class="org-tag org-tag--none">Sin sustituto</span>';
}

function gearButton(state, id, editable, { stateLabel = "base", gym = false } = {}) {
  const selected = (state.inventoryDraft ?? baseGear(state)).includes(id);
  const available = effectiveGear(state, state.today).includes(id);
  const flagged = editable ? selected : available;
  const name = gearName(id);
  const visual = GEAR_VISUALS[id] ?? {};
  const stateText =
    stateLabel === "today" ? (flagged ? "Hoy sí" : "Hoy no") : selected ? "En la base" : "Fuera";
  const priority = visual.priority
    ? '<span class="org-gear__priority" aria-hidden="true">Clave</span>'
    : "";
  return `<button type="button" class="org-gear${flagged ? "" : " org-gear--off"}${visual.priority ? " org-gear--priority" : ""}" data-gear="${esc(id)}" data-action="${editable ? "edit-gear" : "toggle-gear"}" data-state-label="${stateLabel}" data-category="${esc(gearCategory(id))}" data-gym="${gym ? "true" : "false"}" aria-pressed="${flagged}" aria-label="${esc(name)} · ${esc(stateText)}">
    ${gearImage(id)}<span class="org-gear__name">${esc(name)}</span>${priority}<span class="org-gear__state">${esc(stateText)}</span>
  </button>`;
}

/** Brief only: the substitution detail belongs to Entrenar. */
export function gearTip(state) {
  const gear = effectiveGear(state, state.today).map(gearName);
  const missing = (state.week[0]?.exerciseIds ?? [])
    .map((id) => resolveExercise(state, id))
    .filter((item) => item.status === "unavailable")
    .map((item) => item.name);
  const hint = missing.length
    ? ` ${missing.join(", ")}: sin sustituto compatible; detalle en Entrenar.`
    : " Cubre los ejercicios pendientes de hoy.";
  return `Material de hoy: ${gear.join(" · ") || "sin equipo"}.${hint}`;
}

export function render(root, { state, navigate, update } = {}) {
  const ui = ui1(state);
  const draft = Array.isArray(state.inventoryDraft) ? state.inventoryDraft : null;
  const todayProfileId = effectiveProfileId(state);
  const friday = state.week[state.week.length - 1].day;
  const fridayProfileId = effectiveProfileId(state, friday);
  const inventory = declaredInventory(state);
  const gym = [...ACTIVE_GYM_IDS, ...EQUIPMENT_CATALOG.filter((item) => item.source === "extension").map((item) => item.id)];
  const catalogIds = [...new Set([...inventory, ...EQUIPMENT_CATALOG.map((item) => item.id)])];
  const scopeText = Array.isArray(state.gearToday)
    ? `Solo hoy: ${effectiveGear(state).map(gearName).join(" · ") || "sin equipo"}. El ${formatShortDay(friday)} sigue con ${state.profiles[fridayProfileId]?.name ?? fridayProfileId}.`
    : baseProfileId(state) !== "home"
      ? `Desde hoy: base ${state.profiles[baseProfileId(state)]?.name}.`
      : `Inventario base: ${state.profiles[baseProfileId(state)]?.name ?? baseProfileId(state)}. Sin cambios temporales.`;

  root.innerHTML = `<div class="org-view org-equipo">
    <header class="org-page-head">
      <div><p class="org-eyebrow">Equipo disponible</p><h1>Equipamiento</h1></div>
      <p class="org-date">Semana sintética · ${esc(formatWeekRange(state))}</p>
    </header>

    <div class="org-equip-layout">
      <section class="org-card" aria-labelledby="org-current-title">
        <div class="org-section-head">
          <h2 id="org-current-title" class="org-card-title">Equipo actual</h2>
          <span class="org-chip">${esc(state.profiles[todayProfileId]?.name ?? todayProfileId)}</span>
        </div>
        <p class="org-note">Toca un material para editar el inventario. Base: ${esc(state.profiles[baseProfileId(state)]?.name ?? baseProfileId(state))}.</p>
        <div class="org-inventory" data-role="inventory">
          ${inventory.filter((id) => !gym.includes(id) || baseGear(state).includes(id)).map((id) => gearButton(state, id, true, { stateLabel: "today" })).join("")}
        </div>
        <p class="org-tip" data-role="gear-tip">${esc(gearTip(state))}</p>
      </section>

      <section class="org-card" aria-labelledby="org-scope-title">
        <h2 id="org-scope-title" class="org-card-title">Alcance del cambio</h2>
        <div data-role="scope-bar" ${draft ? "" : "hidden"}>
          <p class="org-draft" data-role="draft-summary">Borrador: <strong>${esc((draft ?? []).map(gearName).join(" · ") || "sin equipo")}</strong></p>
          <div class="org-scope-buttons">
            <button type="button" class="org-cta org-cta--small" data-action="scope-today">Solo hoy</button>
            <button type="button" class="org-cta org-cta--small" data-action="scope-from">Desde hoy</button>
            <button type="button" class="org-pill" data-action="cancel">Cancelar</button>
          </div>
          <p class="org-note">Solo hoy no toca la base. Desde hoy la actualiza. Cancelar vuelve al estado previo.</p>
        </div>
        <p class="org-note org-empty" data-role="scope-empty" ${draft ? "hidden" : ""}>El desplegable aparece solo después de un cambio real.</p>
        <p class="org-status" role="status" data-role="scope-status">${esc(scopeText)}</p>
        ${Array.isArray(state.gearToday) ? '<p class="org-note">Equipamiento temporal activo: solo afecta a hoy. Las sustituciones se detallan en Entrenar.</p>' : ""}
      </section>
    </div>

    <section class="org-card org-gym-catalog" aria-labelledby="org-gym-title">
      <div class="org-section-head">
        <h2 id="org-gym-title" class="org-card-title">Catálogo de gimnasio</h2>
        <span class="org-chip">${catalogIds.length} piezas</span>
      </div>
      <div class="org-categories" role="group" aria-label="Categorías del catálogo">
        ${Object.entries(CATEGORY_LABELS)
          .map(
            ([id, label]) =>
              `<button type="button" class="org-category${ui.gearCategory === id ? " org-category--active" : ""}" data-action="gear-category" data-category="${id}" aria-pressed="${ui.gearCategory === id}">${esc(label)}</button>`,
          )
          .join("")}
      </div>
      <div class="org-inventory org-inventory--catalog">
        ${catalogIds
          .filter((id) => gearCategory(id) === ui.gearCategory)
          .sort(
            (a, b) =>
              Number(Boolean(GEAR_VISUALS[b]?.priority)) - Number(Boolean(GEAR_VISUALS[a]?.priority)) ||
              gearName(a).localeCompare(gearName(b), "es"),
          )
          .map((id) => {
            const item = equipmentOf(id);
            if (item?.source === "extension" && item.engine.support === "none") {
              return `<div class="org-gear" data-catalog-only="${esc(id)}">${gearIcon(id)}<span class="org-gear__name">${esc(item.name)}</span><span class="org-gear__state">Solo catálogo</span></div>`;
            }
            return gearButton(state, id, true, { gym: Boolean(GEAR_VISUALS[id]?.gym || item?.source === "extension") });
          })
          .join("")}
      </div>
      <p class="org-note" data-role="catalog-note">Las piezas marcadas como Solo catálogo todavía no se usan para planificar.</p>
    </section>

    ${Array.isArray(state.gearToday)
      ? `<section class="org-card org-temporary" aria-labelledby="org-temporary-title">
          <h2 id="org-temporary-title" class="org-card-title">Equipamiento temporal</h2>
          <p class="org-note">Hoy: ${esc(effectiveGear(state).map(gearName).join(" · ") || "sin equipo")} · Base: ${esc(baseGear(state).map(gearName).join(" · ") || "sin equipo")}.</p>
          ${navigate ? '<button type="button" class="org-link" data-action="review-friday">Revisar el viernes →</button>' : ""}
        </section>`
      : ""}
  </div>`;

  const patch = () => {
    const bar = root.querySelector('[data-role="scope-bar"]');
    const empty = root.querySelector('[data-role="scope-empty"]');
    const active = Array.isArray(state.inventoryDraft);
    if (bar) bar.hidden = !active;
    if (empty) empty.hidden = active;
    const summary = root.querySelector('[data-role="draft-summary"]');
    if (summary) summary.innerHTML = `Borrador: <strong>${esc((state.inventoryDraft ?? []).map(gearName).join(" · ") || "sin equipo")}</strong>`;
    for (const button of root.querySelectorAll('[data-action="edit-gear"]')) {
      const id = button.dataset.gear;
      const selected = (state.inventoryDraft ?? baseGear(state)).includes(id);
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("org-gear--off", !selected);
      const label = button.querySelector(".org-gear__state");
      if (label) {
        label.textContent =
          button.dataset.stateLabel === "today"
            ? selected
              ? "Hoy sí"
              : "Hoy no"
            : selected
              ? "En la base"
              : "Fuera";
      }
    }
    const tip = root.querySelector('[data-role="gear-tip"]');
    if (tip) tip.textContent = gearTip(state);
    const status = root.querySelector('[data-role="scope-status"]');
    if (status) status.textContent = Array.isArray(state.gearToday)
      ? `Solo hoy: ${effectiveGear(state).map(gearName).join(" · ") || "sin equipo"}. El ${formatShortDay(friday)} sigue con ${state.profiles[fridayProfileId]?.name ?? fridayProfileId}.`
      : baseProfileId(state) !== "home"
        ? `Desde hoy: base ${state.profiles[baseProfileId(state)]?.name}.`
        : `Inventario base: ${state.profiles[baseProfileId(state)]?.name ?? baseProfileId(state)}. Sin cambios temporales.`;
  };

  root.onclick = (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || !root.contains(button)) return;
    const action = button.dataset.action;
    if (action === "gear-category" && update) {
      update((draftState) => {
        ui1(draftState).gearCategory = button.dataset.category;
      });
    } else if (action === "edit-gear" && update) {
      update((draftState) => {
        editInventoryDraft(draftState, button.dataset.gear);
      }, { redraw: false });
      patch();
    } else if (action === "scope-today" && update) {
      update((draftState) => commitInventoryDraft(draftState, "today"));
    } else if (action === "scope-from" && update) {
      update((draftState) => commitInventoryDraft(draftState, "from-today"));
    } else if (action === "cancel" && update) {
      update((draftState) => commitInventoryDraft(draftState, "cancel"));
    } else if (action === "review-friday" && navigate) {
      navigate("rutinas");
    }
  };
}

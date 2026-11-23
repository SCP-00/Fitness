/**
 * Training 2.0 — active session surface (table + shared ZEN logic).
 *
 * The engine owns the next-set number. This module only asks it, renders the
 * editable fields and keeps the athlete's manual corrections. Everything that
 * Zen needs (drafts, ids, progress, timers) lives here so both routes read one
 * session object and one set of UI memories.
 */
import {
  previewNextSet,
  proposeSetCountChange,
  resolveSetCountChange,
} from "../domain/next-set.ts";

/** Event emitted by UI1 when the effective equipment changes. */
export const SESSION_EVENT = "training2:equipmentchange";

/** Demo catalogue contract, overridable per exercise by Sol. */
export const TARGET_REPS = Object.freeze({ min: 8, max: 12 });
export const SECONDS_PER_REP = 3;

/** Demo gear limits. The cap and step come from here, never from a screenshot. */
export const GEAR_LIMITS = Object.freeze({
  dumbbells: Object.freeze({ stepKg: 2, capKg: 30, loadKind: "loaded" }),
  "dip-bars": Object.freeze({ stepKg: 0, capKg: 0, loadKind: "bodyweight" }),
  "pull-up-bar": Object.freeze({ stepKg: 0, capKg: 0, loadKind: "bodyweight" }),
  "jump-rope": Object.freeze({ stepKg: 0, capKg: 0, loadKind: "bodyweight" }),
});

const DEMO_REST = Object.freeze({
  restAfterNearFailureSec: 105,
  restAfterFailureSec: 120,
});

export const EFFORTS = Object.freeze([
  Object.freeze({ id: "easy", label: "Fácil", marker: null }),
  Object.freeze({ id: "near", label: "Cerca del fallo", marker: "D" }),
  Object.freeze({ id: "failure", label: "Al fallo", marker: "F" }),
  Object.freeze({ id: null, label: "Sin registrar", marker: null }),
]);

/** Transient UI memory, shared with Zen by module identity. */
export const ui = {
  focusAfterRender: null,
  announce: "",
  returnFocus: null,
  manualWarning: "",
};

/** Draft values are kept by set number across table ↔ Zen navigation. */
export const drafts = new Map();

const timers = new Map();
let ticker = null;
let sessionContext = null;
let sessionEventsInstalled = false;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function button(label, className = "action") {
  const node = element("button", className, label);
  node.type = "button";
  return node;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function trimNumber(value) {
  if (value === null || value === undefined) return "";
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

export function readNumber(input, { allowNull = false, integer = false } = {}) {
  const raw = String(input.value ?? "").trim().replace(",", ".");
  if (raw === "") return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  if (integer) return Math.max(1, Math.round(parsed));
  return Math.max(0, parsed);
}

export function weightLabel(value) {
  if (value === 0) return "0 kg de lastre";
  return value === null || value === undefined || value === ""
    ? "Peso corporal"
    : `${trimNumber(value)} kg`;
}

export function repsLabel(value) {
  return value === null || value === undefined ? "— rep" : `${value} rep`;
}

export function restLabel(value) {
  return value === null || value === undefined ? "— s" : `${value} s`;
}

function signedDuration(seconds) {
  const sign = seconds > 0 ? "+" : seconds < 0 ? "−" : "";
  const absolute = Math.abs(Math.round(seconds));
  const minutes = Math.floor(absolute / 60);
  const remainder = absolute % 60;
  if (minutes === 0) return `${sign}${remainder} s`;
  if (remainder === 0) return `${sign}${minutes} min`;
  return `${sign}${minutes} min ${remainder} s`;
}

function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function recordedThrough(session) {
  return session.recorded.reduce((highest, entry) => Math.max(highest, entry.set), 0);
}

function focusNode(node) {
  if (!node) return;
  node.focus({ preventScroll: false });
  node.classList.add("focus-target");
  node.addEventListener("blur", () => node.classList.remove("focus-target"), { once: true });
}

export function setAnnouncement(root, message) {
  const live = root.querySelector('[data-testid="announcement"]');
  if (live) live.textContent = message;
}

export function normalizeEffort(value) {
  return value === "easy" || value === "near" || value === "failure" ? value : null;
}

export function effortMarker(effort) {
  const item = EFFORTS.find((option) => option.id === normalizeEffort(effort));
  return item?.marker ?? null;
}

export function effortLabel(effort) {
  const item = EFFORTS.find((option) => option.id === normalizeEffort(effort));
  return item?.label ?? "Sin registrar";
}

export function ensureSession(session) {
  if (!session) return;
  if (!session.previous) session.previous = { weightKg: 20, reps: 10, restSec: 75 };
  if (!session.preview) session.preview = { ...session.previous };
  if (!Array.isArray(session.recorded)) session.recorded = [];
  if (!Array.isArray(session.skipped)) session.skipped = [];
  if (!session.status) session.status = "planned";
  ensureTimer(session);
}

function ensureTimer(session) {
  let timer = timers.get(session);
  if (!timer) {
    timer = {
      sessionStart: Date.now(),
      restEndsAt: null,
      restRemainingMs: 0,
      restTotalMs: 0,
      restRunning: false,
    };
    timers.set(session, timer);
    session.timer = timer;
  }
  return timer;
}

function ensureTicker() {
  if (ticker !== null || typeof window === "undefined") return;
  ticker = window.setInterval(() => {
    for (const [session, timer] of timers) {
      if (timer.restRunning && timer.restEndsAt !== null) {
        timer.restRemainingMs = Math.max(0, timer.restEndsAt - Date.now());
        if (timer.restRemainingMs === 0) {
          timer.restRunning = false;
          timer.restEndsAt = null;
        }
      }
      session.timer = timer;
    }
    for (const clock of document.querySelectorAll('[data-timer="session"]')) {
      const session = sessionContext?.state?.session;
      if (session) clock.textContent = formatClock(Date.now() - ensureTimer(session).sessionStart);
    }
    for (const clock of document.querySelectorAll('[data-timer="rest"]')) {
      const session = sessionContext?.state?.session;
      if (!session) continue;
      const timer = ensureTimer(session);
      clock.textContent = formatClock(timer.restRemainingMs);
      clock.dataset.running = String(timer.restRunning);
    }
    for (const bar of document.querySelectorAll('[data-role="rest-progress"]')) {
      const session = sessionContext?.state?.session;
      if (!session) continue;
      const timer = ensureTimer(session);
      const ratio = timer.restTotalMs > 0 ? timer.restRemainingMs / timer.restTotalMs : 0;
      bar.style.width = `${Math.min(100, Math.max(0, ratio * 100))}%`;
    }
  }, 250);
}

export function timerSnapshot(session) {
  const timer = ensureTimer(session);
  return {
    sessionMs: Date.now() - timer.sessionStart,
    restRemainingMs: timer.restRunning && timer.restEndsAt !== null
      ? Math.max(0, timer.restEndsAt - Date.now())
      : timer.restRemainingMs,
    restTotalMs: timer.restTotalMs,
    restRunning: timer.restRunning,
  };
}

export function startRest(seconds, context) {
  const timer = ensureTimer(context.state.session);
  const total = Math.max(0, Number(seconds) || 0) * 1000;
  timer.restTotalMs = total;
  timer.restRemainingMs = total;
  timer.restEndsAt = total > 0 ? Date.now() + total : null;
  timer.restRunning = total > 0;
  ensureTicker();
  ui.announce = total > 0 ? `Descanso de ${restLabel(seconds)} iniciado.` : "Descanso sin tiempo.";
  setAnnouncement(context.root, ui.announce);
  for (const clock of document.querySelectorAll('[data-timer="rest"]')) {
    clock.textContent = formatClock(timer.restRemainingMs);
    clock.dataset.running = String(timer.restRunning);
  }
}

export function toggleRest(context) {
  const timer = ensureTimer(context.state.session);
  if (timer.restRunning) {
    timer.restRemainingMs = Math.max(0, timer.restEndsAt - Date.now());
    timer.restEndsAt = null;
    timer.restRunning = false;
    ui.announce = "Descanso pausado.";
  } else {
    timer.restEndsAt = Date.now() + timer.restRemainingMs;
    timer.restRunning = timer.restRemainingMs > 0;
    ui.announce = timer.restRunning ? "Descanso reanudado." : "Descanso terminado; reinícialo para volver a contar.";
  }
  ensureTicker();
  setAnnouncement(context.root, ui.announce);
}

export function resetRest(context) {
  const timer = ensureTimer(context.state.session);
  timer.restEndsAt = null;
  timer.restRemainingMs = 0;
  timer.restTotalMs = 0;
  timer.restRunning = false;
  ui.announce = "Descanso reiniciado.";
  setAnnouncement(context.root, ui.announce);
}

/** Gear limits are an explicit demo input; the engine still owns the number. */
export function gearContext(state, exerciseId = state?.session?.exerciseId) {
  const profileGear = state?.profiles?.[state.profileId]?.gear;
  const gear = Array.isArray(profileGear)
    ? [...profileGear]
    : Array.isArray(state?.session?.gear)
      ? [...state.session.gear]
      : [];
  const exercise = state?.exercises?.[exerciseId];
  const loaded = gear
    .map((item) => GEAR_LIMITS[item])
    .filter((limit) => limit && limit.loadKind === "loaded");
  const stepFromGear = loaded.length ? Math.max(...loaded.map((limit) => limit.stepKg)) : null;
  const capFromGear = loaded.length ? Math.min(...loaded.map((limit) => limit.capKg)) : null;
  const loadKind =
    exercise?.loadKind ??
    (exercise && exercise.gear?.length === 0
      ? "bodyweight"
      : loaded.length > 0
        ? "loaded"
        : gear.length > 0
          ? "bodyweight"
          : "loaded");
  return {
    gear,
    stepKg: exercise?.stepKg ?? (loadKind === "loaded" ? stepFromGear : null),
    capKg: exercise?.capKg ?? (loadKind === "loaded" ? capFromGear : null),
    loadKind,
    targetReps: exercise?.targetReps ?? TARGET_REPS,
    demo: true,
  };
}

/** A mark only feeds the next set of the same exercise. */
export function lastRecordedSet(session) {
  const own = session.recorded.filter(
    (entry) => !entry.exerciseId || entry.exerciseId === session.exerciseId,
  );
  return own.length ? own[own.length - 1] : session.previous;
}

export function proposalFor(session, state) {
  const last = lastRecordedSet(session);
  const gear = gearContext(state, session.exerciseId);
  const effort = normalizeEffort(last.effort);
  const demo = effort === "near" || effort === "failure" ? DEMO_REST : undefined;
  const proposal = previewNextSet({
    previous: {
      weightKg: last.weightKg,
      reps: last.reps,
      restSec: last.restSec ?? session.previous.restSec,
      intensity: effortMarker(effort),
      exerciseId: last.exerciseId ?? session.exerciseId,
    },
    targetReps: gear.targetReps,
    stepKg: gear.stepKg,
    capKg: gear.capKg,
    suggestionKg: session.previous.weightKg,
    loadKind: gear.loadKind,
    exerciseId: session.exerciseId,
    ...(demo ? { demo } : {}),
  });
  const demoRest = proposal.changes.some(
    (change) => change.field === "restSec" && change.source === "demo",
  );
  return {
    ...proposal,
    gear,
    effortScope: "mismo ejercicio",
    demoRest,
    suggestionKey: JSON.stringify([
      proposal.editable,
      proposal.evidence.rule,
      effort,
      gear.stepKg,
      gear.capKg,
      gear.loadKind,
    ]),
  };
}

export function nextPendingNumber(session) {
  const highest = Math.max(session.plannedSets, recordedThrough(session), 1);
  for (let number = 1; number <= highest; number += 1) {
    const recorded = session.recorded.some((entry) => entry.set === number);
    const skipped = session.skipped.includes(number);
    if (!recorded && !skipped) return number;
  }
  return null;
}

function hasManualValue(draft) {
  return Boolean(draft && Object.values(draft.manual ?? {}).some(Boolean));
}

function ensureDraft(number, base = {}) {
  let draft = drafts.get(number);
  if (!draft) {
    draft = {
      weightKg: base.weightKg,
      reps: base.reps,
      restSec: base.restSec,
      effort: base.effort ?? null,
      manual: {},
      recalculated: false,
      lastSuggestionKey: "",
    };
    drafts.set(number, draft);
  }
  draft.manual ??= {};
  return draft;
}

/** Recompute only the next pending row; recorded rows are never rewritten. */
export function recomputeSuggestion(state) {
  const session = state.session;
  ensureSession(session);
  const proposal = proposalFor(session, state);
  session.preview = { ...proposal.editable };
  session.engineReason = proposal.reason;
  session.suggestionMeta = {
    rule: proposal.evidence.rule,
    marker: proposal.evidence.marker,
    stepKg: proposal.gear.stepKg,
    capKg: proposal.gear.capKg,
    loadKind: proposal.gear.loadKind,
    loadState: proposal.evidence.loadState,
    gear: proposal.gear.gear,
    demoRest: proposal.demoRest,
    scope: proposal.effortScope,
    source: proposal.changes[0]?.source ?? "none",
    suggestionKey: proposal.suggestionKey,
  };
  const next = nextPendingNumber(session);
  if (next === null) return proposal;
  const draft = drafts.get(next);
  if (hasManualValue(draft)) {
    draft.recalculated = draft.lastSuggestionKey !== proposal.suggestionKey;
    draft.lastSuggestionKey = proposal.suggestionKey;
  } else {
    drafts.set(next, {
      weightKg: proposal.editable.weightKg,
      reps: proposal.editable.reps ?? session.previous.reps,
      restSec: proposal.editable.restSec ?? session.previous.restSec,
      effort: draft?.effort ?? null,
      manual: {},
      recalculated: false,
      lastSuggestionKey: proposal.suggestionKey,
    });
  }
  return proposal;
}

export function readRowValues(number, inputs) {
  const draft = drafts.get(number);
  const valueOf = (key, input) => {
    if (draft && draft[key] !== undefined) return draft[key];
    return readNumber(input, {
      allowNull: key === "weightKg",
      integer: key !== "weightKg",
    });
  };
  return {
    weightKg: valueOf("weightKg", inputs.weight),
    reps: valueOf("reps", inputs.reps) ?? inputs.fallback.reps,
    restSec: valueOf("restSec", inputs.rest) ?? inputs.fallback.restSec,
    effort: normalizeEffort(draft?.effort ?? inputs.effort),
  };
}

/** One set per click: never touches another row, never duplicates a record. */
export function saveRow(number, context, values, { correction = false } = {}) {
  const { state, update, root } = context;
  const session = state.session;
  const record = {
    set: number,
    weightKg: values.weightKg,
    reps: values.reps ?? session.previous.reps,
    restSec: values.restSec ?? session.previous.restSec,
    effort: normalizeEffort(values.effort),
    exerciseId: session.exerciseId,
    ...(correction ? { corrected: true } : {}),
  };
  update((draftState) => {
    const list = draftState.session.recorded;
    const index = list.findIndex((entry) => entry.set === number);
    if (index === -1) list.push(record);
    else list[index] = { ...list[index], ...record };
    draftState.session.skipped = draftState.session.skipped.filter((set) => set !== number);
    drafts.delete(number);
    if (draftState.session.status === "planned") draftState.session.status = "in-progress";
    recomputeSuggestion(draftState);
    const following = nextPendingNumber(draftState.session);
    ui.focusAfterRender = following === null ? `complete-${number}` : `weight-${following}`;
    ui.returnFocus = ui.focusAfterRender;
    const effort = record.effort ? ` · ${effortLabel(record.effort)}` : " · esfuerzo desconocido";
    ui.announce = `Serie ${number} ${correction ? "corregida" : "guardada"}: ${weightLabel(record.weightKg)} × ${record.reps} rep${effort}. Sin duplicados.`;
  });
  setAnnouncement(root, ui.announce);
  startRest(values.restSec, context);
}

export function undoRow(number, context) {
  const { state, update, root } = context;
  const entry = state.session.recorded.find((item) => item.set === number);
  if (!entry) return;
  update((draftState) => {
    draftState.session.recorded = draftState.session.recorded.filter(
      (item) => item.set !== number,
    );
    drafts.delete(number);
    recomputeSuggestion(draftState);
    ui.focusAfterRender = `weight-${number}`;
    ui.returnFocus = ui.focusAfterRender;
    ui.announce = `Registro de la serie ${number} deshecho. No se borró ninguna otra serie.`;
  });
  setAnnouncement(root, ui.announce);
}

export function skipRow(number, context) {
  const { state, update, root } = context;
  if (state.session.recorded.some((entry) => entry.set === number)) return;
  update((draftState) => {
    if (!draftState.session.skipped.includes(number)) draftState.session.skipped.push(number);
    recomputeSuggestion(draftState);
    const following = nextPendingNumber(draftState.session);
    ui.focusAfterRender = following === null ? `recover-${number}` : `weight-${following}`;
    ui.returnFocus = ui.focusAfterRender;
    ui.announce = `Serie ${number} omitida. Puedes recuperarla sin completar ninguna otra serie.`;
  });
  setAnnouncement(root, ui.announce);
}

export function recoverRow(number, context) {
  const { state, update, root } = context;
  if (!state.session.skipped.includes(number)) return;
  update((draftState) => {
    draftState.session.skipped = draftState.session.skipped.filter((set) => set !== number);
    recomputeSuggestion(draftState);
    ui.focusAfterRender = `weight-${number}`;
    ui.returnFocus = ui.focusAfterRender;
    ui.announce = `Serie ${number} recuperada. Sigue pendiente.`;
  });
  setAnnouncement(root, ui.announce);
}

export function applySuggestion(number, context) {
  const { state, update, root } = context;
  const base = state.session.preview;
  update((draftState) => {
    const draft = ensureDraft(number, {
      weightKg: base.weightKg,
      reps: base.reps,
      restSec: base.restSec,
    });
    draft.weightKg = base.weightKg;
    draft.reps = base.reps;
    draft.restSec = base.restSec;
    draft.manual = {};
    draft.recalculated = false;
    draft.lastSuggestionKey = draftState.session.suggestionMeta?.suggestionKey ?? "";
    ui.focusAfterRender = `weight-${number}`;
    ui.announce = "Sugerencia del motor reaplicada en esta fila.";
  }, { redraw: false });
  setAnnouncement(root, ui.announce);
  const refresh = root.querySelector('[data-testid="training-shell"], [data-testid="zen-shell"]');
  if (refresh) {
    const weights = refresh.querySelectorAll(`[data-role="weight"][data-set="${number}"]`);
    for (const input of weights) input.value = base.weightKg === null ? "" : String(base.weightKg);
    const reps = refresh.querySelectorAll(`[data-role="reps"][data-set="${number}"]`);
    for (const input of reps) input.value = String(base.reps ?? "");
    const rest = refresh.querySelectorAll(`[data-role="rest"][data-set="${number}"]`);
    for (const input of rest) input.value = String(base.restSec ?? "");
  }
}

export function setEffort(number, effort, context) {
  const { state, root } = context;
  const session = state.session;
  const entry = session.recorded.find((item) => item.set === number);
  const draft = ensureDraft(number, {
    weightKg: entry?.weightKg ?? session.preview.weightKg,
    reps: entry?.reps ?? session.preview.reps,
    restSec: entry?.restSec ?? session.preview.restSec,
    effort,
  });
  draft.effort = normalizeEffort(effort);
  for (const selector of root.querySelectorAll(`[data-role="effort"][data-set="${number}"]`)) {
    syncEffortSelector(selector, draft.effort);
  }
  for (const status of root.querySelectorAll(`[data-role="status"][data-set="${number}"]`)) {
    status.textContent = entry
      ? draft.effort !== entry.effort
        ? `Cambio sin guardar · ${effortLabel(draft.effort)}`
        : `Registrada · ${effortLabel(draft.effort)}`
      : `Pendiente · ${effortLabel(draft.effort)}`;
  }
  setAnnouncement(root, `Serie ${number}: esfuerzo ${effortLabel(draft.effort).toLowerCase()}.`);
}

function syncEffortSelector(group, value) {
  const options = [...group.querySelectorAll('[role="radio"]')];
  for (const option of options) {
    const selected = option.dataset.effortValue === (value ?? "");
    option.setAttribute("aria-checked", String(selected));
    option.tabIndex = selected ? 0 : -1;
    option.classList.toggle("is-selected", selected);
  }
}

function buildEffortSelector(number, effort, context, { ariaLabel }) {
  const group = element("div", "effort-selector");
  group.dataset.role = "effort";
  group.dataset.set = String(number);
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", ariaLabel ?? `Esfuerzo de la serie ${number}`);
  for (const option of EFFORTS) {
    const control = button(option.label, "effort-option");
    control.dataset.effortValue = option.id ?? "";
    control.dataset.focus = `effort-${option.id ?? "none"}-${number}`;
    control.setAttribute("role", "radio");
    control.setAttribute("aria-checked", String(normalizeEffort(effort) === option.id));
    control.tabIndex = normalizeEffort(effort) === option.id ? 0 : -1;
    if (normalizeEffort(effort) === option.id) control.classList.add("is-selected");
    control.addEventListener("click", () => setEffort(number, option.id, context));
    control.addEventListener("keydown", (event) => {
      const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
      if (!keys.includes(event.key)) return;
      event.preventDefault();
      const options = [...group.querySelectorAll('[role="radio"]')];
      const index = options.indexOf(control);
      let nextIndex = index;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (index + 1) % options.length;
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (index - 1 + options.length) % options.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = options.length - 1;
      const next = options[nextIndex];
      const value = next.dataset.effortValue || null;
      setEffort(number, value, context);
      next.focus();
    });
    group.append(control);
  }
  return group;
}

function suggestionChip(number, field, text, meta) {
  const chip = element("span", "suggestion-chip");
  chip.dataset.testid = `suggestion-${field}-${number}`;
  chip.dataset.source = meta?.source ?? "none";
  chip.dataset.rule = meta?.rule ?? "";
  chip.dataset.step = meta?.stepKg === null || meta?.stepKg === undefined ? "" : String(meta.stepKg);
  chip.dataset.cap = meta?.capKg === null || meta?.capKg === undefined ? "" : String(meta.capKg);
  chip.append(element("span", "suggestion-arrow", "↳"));
  chip.append(element("span", "suggestion-text", text));
  return chip;
}

function inputWithSuggestion(number, field, values, context, config) {
  const { key, label, unit, fallback, changed, chipText, testid } = config;
  const cell = element("div", "set-cell set-field");
  cell.dataset.col = field;
  const caption = element("span", "zen-field-caption", { weight: "Carga (kg)", reps: "Reps", rest: "Descanso (s)" }[field]);
  caption.setAttribute("aria-hidden", "true");
  cell.append(caption);
  const isNext = Boolean(config.isNext);
  const meta = context.state.session.suggestionMeta;
  const draft = drafts.get(number);

  if (isNext && changed && chipText) {
    cell.append(suggestionChip(number, field, chipText, meta));
  }
  if (isNext && draft?.recalculated && draft.manual?.[key]) {
    const badge = element("span", "recalc-badge", "Recalculada · tu corrección sigue intacta");
    badge.dataset.testid = `recalc-${field}-${number}`;
    cell.append(badge);
  }

  const input = element("input", "numeric-input");
  input.type = "number";
  input.inputMode = key === "weightKg" ? "decimal" : "numeric";
  input.min = "0";
  input.step = key === "weightKg" ? "0.5" : "1";
  if (key === "weightKg" && meta?.capKg) input.max = String(meta.capKg);
  if (key !== "weightKg") input.min = "1";
  input.value = values[key] === null || values[key] === undefined ? "" : String(values[key]);
  input.dataset.role = field;
  input.dataset.set = String(number);
  input.dataset.focus = `${field}-${number}`;
  input.setAttribute("aria-label", label);
  if (testid) input.dataset.testid = testid;

  const note = element("span", "field-note", config.note ?? "");
  note.dataset.role = `${field}-note`;
  cell.append(input, note);

  input.addEventListener("input", () => {
    const nextDraft = ensureDraft(number, {
      weightKg: values.weightKg,
      reps: values.reps,
      restSec: values.restSec,
      effort: values.effort,
    });
    const parsed = readNumber(input, {
      allowNull: key === "weightKg",
      integer: key !== "weightKg",
    });
    nextDraft[key] = parsed;
    nextDraft.manual[key] = true;
    nextDraft.recalculated = false;
    cell.dataset.manual = "true";
    if (field === "weight") note.textContent = parsed === null ? "Peso corporal" : "";
    setAnnouncement(context.root, `${label}: ${parsed === null ? "sin valor" : String(parsed)} ${unit}. Corrección manual conservada.`);
  });
  return { cell, input };
}

/** Shared by the table and Zen: same set number, same ids, same drafts. */
export function buildRow(context, number, { zen = false } = {}) {
  const { state } = context;
  const session = state.session;
  const entry = session.recorded.find((item) => item.set === number) ?? null;
  const skipped = session.skipped.includes(number);
  const draft = drafts.get(number);
  const next = nextPendingNumber(session);
  const isNext = !entry && !skipped && number === next;
  const suggestion = isNext ? session.preview : session.previous;
  const last = lastRecordedSet(session);
  const meta = session.suggestionMeta ?? {};
  const values = {
    weightKg: draft?.weightKg ?? entry?.weightKg ?? suggestion.weightKg,
    reps: draft?.reps ?? entry?.reps ?? suggestion.reps ?? last.reps,
    restSec: draft?.restSec ?? entry?.restSec ?? suggestion.restSec ?? last.restSec,
    effort: normalizeEffort(draft?.effort ?? entry?.effort),
  };
  const row = element(zen ? "div" : "tr", zen ? "session-row zen-row" : "session-row");
  row.dataset.recorded = String(Boolean(entry));
  row.dataset.skipped = String(skipped);
  row.dataset.set = String(number);
  row.dataset.next = String(isNext);
  row.dataset.testid = `set-row-${number}`;
  row.dataset.effort = values.effort ?? "unknown";
  row.dataset.state = skipped
    ? "skipped"
    : entry
      ? entry.corrected ? "corrected" : "recorded"
      : isNext ? "next" : "pending";
  if (hasManualValue(draft)) row.dataset.manual = "true";

  const index = element(zen ? "div" : "th", "set-index", String(number));
  index.dataset.col = "index";
  if (!zen) index.scope = "row";

  const previous = element(zen ? "div" : "td", "set-cell set-previous");
  previous.dataset.col = "previous";
  previous.append(
    element(
      "span",
      "previous-values",
      `${weightLabel(last.weightKg)} × ${last.reps} rep · ${restLabel(last.restSec)}`,
    ),
  );
  const status = element(
    "span",
    `row-status${skipped ? " is-skipped" : ""}`,
    skipped
      ? "Omitida · pendiente de recuperar"
      : entry
        ? entry.corrected
          ? `Registrada y corregida · ${effortLabel(values.effort)}`
          : `Registrada · ${effortLabel(values.effort)}`
        : isNext
          ? `Pendiente · ${effortLabel(values.effort)} · siguiente`
          : `Pendiente · ${effortLabel(values.effort)}`,
  );
  status.dataset.role = "status";
  status.dataset.set = String(number);
  previous.append(status);

  const weightInput = inputWithSuggestion(number, "weight", values, context, {
    key: "weightKg",
    isNext,
    label: `Carga en kilogramos de la serie ${number}`,
    unit: "kg",
    fallback: last,
    changed: isNext && suggestion.weightKg !== last.weightKg,
    chipText: isNext && suggestion.weightKg !== last.weightKg
      ? `${weightLabel(last.weightKg)} → ${weightLabel(suggestion.weightKg)}`
      : "",
    note: values.weightKg === null ? "Peso corporal" : "",
  });
  const repsInput = inputWithSuggestion(number, "reps", values, context, {
    key: "reps",
    isNext,
    label: `Repeticiones de la serie ${number}`,
    unit: "rep",
    fallback: last,
    changed: isNext && suggestion.reps !== last.reps,
    chipText: isNext && suggestion.reps !== last.reps
      ? `${last.reps} → ${suggestion.reps} rep`
      : "",
  });
  const restInput = inputWithSuggestion(number, "rest", values, context, {
    key: "restSec",
    isNext,
    label: `Descanso en segundos de la serie ${number}`,
    unit: "s",
    fallback: last,
    changed: isNext && suggestion.restSec !== last.restSec,
    chipText: isNext && suggestion.restSec !== last.restSec
      ? `${last.restSec} → ${suggestion.restSec} s${meta.demoRest ? " · demo" : ""}`
      : "",
  });

  const effortCell = element(zen ? "div" : "td", "set-cell set-effort");
  effortCell.dataset.col = "effort";
  effortCell.append(buildEffortSelector(number, values.effort, context, {
    ariaLabel: `Esfuerzo de la serie ${number}: Fácil, Cerca del fallo, Al fallo o Sin registrar`,
  }));

  const actions = element(zen ? "div" : "td", "set-cell set-actions");
  actions.dataset.col = "complete";
  const complete = button(entry ? "Guardar corrección" : "✓ Completar", "action action-primary complete-button");
  complete.dataset.focus = `complete-${number}`;
  complete.dataset.testid = `complete-${number}`;
  complete.setAttribute("aria-label", entry ? `Guardar corrección de la serie ${number}` : `Completar serie ${number}`);
  complete.addEventListener("click", () => {
    const draft = drafts.get(number);
    saveRow(number, context, {
      weightKg: draft?.weightKg ?? values.weightKg,
      reps: draft?.reps ?? values.reps,
      restSec: draft?.restSec ?? values.restSec,
      effort: currentEffort(number, context.root),
    }, { correction: Boolean(entry) });
  });
  actions.append(complete);

  if (!entry) {
    const toggle = button(skipped ? "Recuperar" : "Omitir", "action action-quiet row-action");
    toggle.dataset.focus = `${skipped ? "recover" : "skip"}-${number}`;
    toggle.dataset.testid = `${skipped ? "recover" : "skip"}-${number}`;
    toggle.setAttribute("aria-label", skipped ? `Recuperar serie ${number}` : `Omitir serie ${number}`);
    toggle.addEventListener("click", () => skipped ? recoverRow(number, context) : skipRow(number, context));
    actions.append(toggle);
  } else {
    const undo = button("Deshacer registro", "action action-quiet row-action");
    undo.dataset.focus = `undo-${number}`;
    undo.dataset.testid = `undo-${number}`;
    undo.setAttribute("aria-label", `Deshacer el registro de la serie ${number}`);
    undo.addEventListener("click", () => undoRow(number, context));
    actions.append(undo);
  }

  if (isNext && hasManualValue(draft) && draft.recalculated) {
    const reapply = button("Reaplicar sugerencia", "action action-quiet row-action");
    reapply.dataset.focus = `reapply-${number}`;
    reapply.dataset.testid = `reapply-${number}`;
    reapply.addEventListener("click", () => applySuggestion(number, context));
    actions.append(reapply);
  }

  if (zen) row.append(index, previous, weightInput.cell, repsInput.cell, restInput.cell, effortCell, actions);
  else row.append(index, previous, weightInput.cell, repsInput.cell, restInput.cell, effortCell, actions);
  return row;
}

function currentEffort(number, root) {
  const selector = root.querySelector(`[data-role="effort"][data-set="${number}"]`);
  return selector?.querySelector('[role="radio"][aria-checked="true"]')?.dataset.effortValue || null;
}

export function buildTable(context) {
  const section = element("section", "card table-card");
  section.dataset.testid = "session-table";
  const table = element("table", "sets-table");
  table.dataset.testid = "sets-table";
  table.append(element("caption", null, "Serie · Anterior · Carga · Reps · Descanso · Esfuerzo · Acciones"));
  const head = element("thead");
  const headRow = element("tr");
  for (const [label, column] of [
    ["#", "index"],
    ["Anterior / estado", "previous"],
    ["Carga", "weight"],
    ["Reps", "reps"],
    ["Descanso", "rest"],
    ["Esfuerzo", "effort"],
    ["Acciones", "complete"],
  ]) {
    const cell = element("th", null, label);
    cell.dataset.col = column;
    cell.scope = "col";
    headRow.append(cell);
  }
  head.append(headRow);
  const body = element("tbody");
  const session = context.state.session;
  const highest = Math.max(session.plannedSets, recordedThrough(session), 1);
  for (let number = 1; number <= highest; number += 1) body.append(buildRow(context, number));
  table.append(head, body);
  section.append(table);
  return section;
}

export function buildRestPanel(context) {
  const section = element("section", "card rest-card");
  section.dataset.testid = "rest-panel";
  section.append(element("h2", null, "Temporizador y descanso"));
  const clocks = element("div", "clock-grid");
  const sessionClock = element("div", "clock");
  sessionClock.append(element("span", "clock-label", "Sesión"));
  const sessionValue = element("strong", "clock-value", "0:00");
  sessionValue.dataset.timer = "session";
  sessionClock.append(sessionValue);
  const restClock = element("div", "clock");
  restClock.append(element("span", "clock-label", "Descanso"));
  const restValue = element("strong", "clock-value", "0:00");
  restValue.dataset.timer = "rest";
  restValue.dataset.running = "false";
  restClock.append(restValue);
  const progress = element("div", "rest-progress");
  const bar = element("span", "rest-progress-bar");
  bar.dataset.role = "rest-progress";
  progress.append(bar);
  restClock.append(progress);
  clocks.append(sessionClock, restClock);
  section.append(clocks);

  const controls = element("div", "rest-controls");
  const start = button("Iniciar descanso", "action action-primary");
  start.dataset.testid = "rest-start";
  start.addEventListener("click", () => {
    const number = nextPendingNumber(context.state.session) ?? 1;
    const value = drafts.get(number)?.restSec ?? context.state.session.preview.restSec ?? context.state.session.previous.restSec;
    startRest(value, context);
  });
  const pause = button("Pausar / reanudar", "action");
  pause.dataset.testid = "rest-toggle";
  pause.addEventListener("click", () => toggleRest(context));
  const reset = button("Reiniciar", "action");
  reset.dataset.testid = "rest-reset";
  reset.addEventListener("click", () => resetRest(context));
  controls.append(start, pause, reset);
  section.append(controls);
  section.append(
    element(
      "p",
      "rest-note",
      "El mismo temporizador sigue activo al entrar y salir de ZEN. El descanso propuesto se edita en la fila.",
    ),
  );
  return section;
}

function setCountProposal(context, delta) {
  const { state, update, root } = context;
  const session = state.session;
  const workSecPerSet = Math.max(1, (session.preview.reps ?? session.previous.reps) * SECONDS_PER_REP);
  const restSecPerSet = Math.max(0, session.preview.restSec ?? session.previous.restSec ?? 0);
  const proposal = proposeSetCountChange({
    currentSets: session.plannedSets,
    remainingSets: Math.max(0, session.plannedSets - recordedThrough(session) - session.skipped.length),
    proposedSets: session.plannedSets + delta,
    workSecPerSet,
    restSecPerSet,
  });
  update((draftState) => {
    draftState.session.pendingSetChange = { ...proposal, source: "engine", demo: true };
    ui.focusAfterRender = "accept-change";
    ui.announce = proposal.reason;
  });
  setAnnouncement(root, proposal.reason);
}

function manualSetChange(context, delta) {
  const { state, update, root } = context;
  const session = state.session;
  const proposed = session.plannedSets + delta;
  if (proposed < Math.max(1, recordedThrough(session))) {
    ui.announce = "No se pueden quitar series ya registradas.";
    setAnnouncement(root, ui.announce);
    return;
  }
  update((draftState) => {
    draftState.session.plannedSets = proposed;
    draftState.session.pendingSetChange = null;
    const workload = `${draftState.session.recorded.length} de ${draftState.session.plannedSets}`;
    ui.manualWarning = `Aviso informativo · serie añadida o retirada sin confirmación. Carga de trabajo ahora: ${workload}. No se ha bloqueado la acción.`;
    ui.focusAfterRender = delta > 0 ? `weight-${proposed}` : "add-series";
    ui.returnFocus = ui.focusAfterRender;
    ui.announce = `Plan manual: ${draftState.session.plannedSets} series, sin diálogo de confirmación.`;
  });
  setAnnouncement(root, ui.announce);
}

export function buildRecommendations(context) {
  const { state, update, root } = context;
  const session = state.session;
  const section = element("section", "card recommendations-card");
  section.dataset.testid = "recommendations";
  section.append(element("h2", null, "Recomendaciones"));

  const reason = element("p", "recommendation-reason", `Motivo opcional · ${session.engineReason ?? "Aún no hay una decisión del motor para esta serie."}`);
  reason.dataset.testid = "recommendation-reason";
  section.append(reason);

  const meta = session.suggestionMeta ?? {};
  const last = lastRecordedSet(session);
  const contextRow = element("div", "recommendation-context");
  for (const [label, value] of [
    ["Esfuerzo anterior", effortLabel(last.effort)],
    ["Carga de trabajo", `${session.recorded.length}/${session.plannedSets} series`],
    ["Alcance", meta.scope ?? "mismo ejercicio"],
    ["Origen", meta.demoRest ? "motor + descanso de demostración" : "motor validado"],
    ["Equipo", (meta.gear ?? []).join(", ") || "sin equipo declarado"],
  ]) {
    const chip = element("span", "context-chip");
    chip.append(element("b", null, `${label}: `), document.createTextNode(value));
    contextRow.append(chip);
  }
  section.append(contextRow);

  if (ui.manualWarning) {
    const warning = element("p", "manual-warning", ui.manualWarning);
    warning.dataset.testid = "manual-warning";
    warning.setAttribute("role", "status");
    section.append(warning);
  }

  const manual = element("div", "recommendation-controls");
  manual.append(element("span", "control-label", "Acción manual · un toque, sin confirmación"));
  const add = button("+ Añadir serie", "action action-primary");
  add.dataset.testid = "add-series";
  add.dataset.focus = "add-series";
  add.addEventListener("click", () => manualSetChange(context, 1));
  const remove = button("− Quitar serie pendiente", "action");
  remove.dataset.testid = "remove-series-manual";
  remove.dataset.focus = "remove-series-manual";
  remove.addEventListener("click", () => manualSetChange(context, -1));
  manual.append(add, remove);
  section.append(manual);

  const engine = element("div", "recommendation-controls");
  engine.append(element("span", "control-label", "Propuesta del motor · exige confirmación y muestra tiempo"));
  const engineAdd = button("Sugerencia del motor: añadir", "action");
  engineAdd.dataset.testid = "engine-add-series";
  engineAdd.addEventListener("click", () => setCountProposal(context, 1));
  const engineRemove = button("Sugerencia del motor: quitar", "action");
  engineRemove.dataset.testid = "engine-remove-series";
  engineRemove.addEventListener("click", () => setCountProposal(context, -1));
  engine.append(engineAdd, engineRemove);
  section.append(engine);

  const pending = session.pendingSetChange;
  if (pending) {
    const panel = element("div", "set-change-panel");
    panel.dataset.testid = "set-change-pending";
    panel.setAttribute("role", "group");
    panel.append(element("h3", null, `Cambiar de ${pending.currentSets} a ${pending.proposedSets} series`));
    panel.append(element("p", null, pending.reason));
    panel.append(
      element(
        "p",
        "time-impact",
        `Impacto temporal estimado: ${signedDuration(pending.timeDeltaSec)} (${pending.workSecPerSet} s de trabajo + ${pending.restSecPerSet} s de descanso por serie). Estimación de demostración.`,
      ),
    );
    const actions = element("div", "confirm-actions");
    const accept = button("Aceptar", "action action-primary");
    accept.dataset.testid = "accept-change";
    accept.dataset.focus = "accept-change";
    accept.addEventListener("click", () => {
      update((draftState) => {
        const resolution = resolveSetCountChange(draftState.session.pendingSetChange, "accept");
        draftState.session.plannedSets = resolution.plannedSets;
        draftState.session.pendingSetChange = null;
        ui.focusAfterRender = "engine-add-series";
        ui.announce = `Plan actualizado a ${resolution.plannedSets} series.`;
      });
      setAnnouncement(root, ui.announce);
    });
    const keep = button("Mantener el plan", "action");
    keep.dataset.testid = "keep-plan";
    keep.dataset.focus = "keep-plan";
    keep.addEventListener("click", () => {
      update((draftState) => {
        draftState.session.pendingSetChange = null;
        ui.focusAfterRender = "engine-add-series";
        ui.announce = `Plan mantenido en ${draftState.session.plannedSets} series.`;
      });
      setAnnouncement(root, ui.announce);
    });
    actions.append(accept, keep);
    panel.append(actions);
    section.append(panel);
  }
  return section;
}

const MAP_REGIONS = Object.freeze([
  { key: "chest", label: "Pecho", view: "front", shape: '<rect x="14" y="20" width="35" height="22" rx="7"/>' },
  { key: "front-delts", label: "Hombros frontales", view: "front", shape: '<ellipse cx="9" cy="26" rx="8" ry="12"/><ellipse cx="55" cy="26" rx="8" ry="12"/>' },
  { key: "biceps", label: "Bíceps", view: "front", shape: '<rect x="0" y="40" width="8" height="30" rx="4"/><rect x="56" y="40" width="8" height="30" rx="4"/>' },
  { key: "forearms", label: "Antebrazos", view: "front", shape: '<rect x="0" y="72" width="8" height="30" rx="4"/><rect x="56" y="72" width="8" height="30" rx="4"/>' },
  { key: "abs", label: "Abdomen", view: "front", shape: '<rect x="20" y="45" width="24" height="33" rx="6"/>' },
  { key: "obliques", label: "Oblicuos", view: "front", shape: '<rect x="14" y="50" width="7" height="26" rx="3"/><rect x="43" y="50" width="7" height="26" rx="3"/>' },
  { key: "quads", label: "Cuádriceps", view: "front", shape: '<rect x="16" y="82" width="13" height="42" rx="6"/><rect x="35" y="82" width="13" height="42" rx="6"/>' },
  { key: "calves", label: "Gemelos", view: "front", shape: '<rect x="18" y="126" width="10" height="30" rx="5"/><rect x="36" y="126" width="10" height="30" rx="5"/>' },
  { key: "back", label: "Espalda alta", view: "back", shape: '<rect x="14" y="20" width="36" height="24" rx="7"/>' },
  { key: "rear-delts", label: "Hombros posteriores", view: "back", shape: '<ellipse cx="9" cy="26" rx="8" ry="12"/><ellipse cx="55" cy="26" rx="8" ry="12"/>' },
  { key: "triceps", label: "Tríceps", view: "back", shape: '<rect x="0" y="40" width="8" height="30" rx="4"/><rect x="56" y="40" width="8" height="30" rx="4"/>' },
  { key: "lower-back", label: "Zona lumbar", view: "back", shape: '<rect x="20" y="47" width="24" height="28" rx="6"/>' },
  { key: "glutes", label: "Glúteos", view: "back", shape: '<rect x="16" y="78" width="32" height="24" rx="10"/>' },
  { key: "hamstrings", label: "Isquiotibiales", view: "back", shape: '<rect x="16" y="104" width="13" height="38" rx="6"/><rect x="35" y="104" width="13" height="38" rx="6"/>' },
]);

const REGION_ALIASES = Object.freeze({
  "1": "chest", "2": "front-delts", "3": "biceps", "4": "triceps",
  "5": "forearms", "6": "abs", "7": "obliques", "8": "quads",
  "9": "hamstrings", "10": "glutes", "11": "calves", "12": "back",
  "13": "lower-back",
});

function regionKey(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  return REGION_ALIASES[raw] ?? raw.replaceAll(" ", "-");
}

function participationFor(state) {
  const exercise = state?.exercises?.[state?.session?.exerciseId];
  const muscles = exercise?.muscles ?? exercise?.muscleParticipation ?? null;
  if (!muscles || typeof muscles !== "object") return null;
  const categories = ["primary", "secondary", "stabilizers"];
  const supported = categories.some((key) => Array.isArray(muscles[key]) && muscles[key].length > 0);
  if (!supported) return null;
  return {
    primary: (muscles.primary ?? []).map(regionKey),
    secondary: (muscles.secondary ?? []).map(regionKey),
    stabilizers: (muscles.stabilizers ?? []).map(regionKey),
  };
}

export function buildTechnique(state) {
  const aside = element("aside", "card technique-card");
  aside.dataset.testid = "technique-demo";
  aside.append(element("h2", null, "Técnica y mapa muscular 2D"));
  const exercise = state?.exercises?.[state?.session?.exerciseId];
  const participation = participationFor(state);
  const regionImage = state?.resources?.bodyMapRegions ?? null;

  const figure = element("div", "muscle-map");
  figure.setAttribute("role", "img");
  figure.setAttribute(
    "aria-label",
    participation
      ? "Mapa muscular 2D propio con participación declarada por el catálogo"
      : "Mapa muscular 2D propio en estado neutro: el catálogo no declara participación",
  );
  if (regionImage) {
    const image = element("img", "muscle-map-image");
    image.src = regionImage;
    image.alt = "Mapa de regiones musculares del catálogo";
    figure.append(image);
  } else {
    const parts = MAP_REGIONS.map((region) => {
      const role = participation?.primary.includes(region.key)
        ? "primary"
        : participation?.secondary.includes(region.key)
          ? "secondary"
          : participation?.stabilizers.includes(region.key)
            ? "stabilizers"
            : "none";
      return `<g class="map-region" data-region="${region.key}" data-participation="${role}"><title>${escapeHtml(region.label)}</title>${region.shape}</g>`;
    }).join("");
    figure.innerHTML = `<svg viewBox="0 0 64 166" aria-hidden="true" focusable="false"><g class="map-outline"><rect x="14" y="18" width="36" height="60" rx="14"/><rect x="16" y="80" width="32" height="82" rx="12"/></g>${parts}</svg>`;
  }
  aside.append(figure);

  const legend = element("div", "muscle-legend");
  for (const [key, label] of [
    ["primary", "Principal"],
    ["secondary", "Secundaria"],
    ["stabilizers", "Estabilización"],
    ["none", "Sin dato"],
  ]) {
    const item = element("span", `legend-item legend-${key}`);
    item.append(element("i", "legend-swatch"), document.createTextNode(label));
    legend.append(item);
  }
  aside.append(legend);

  if (participation) {
    const lines = [
      ["Principal", participation.primary],
      ["Secundaria", participation.secondary],
      ["Estabilización", participation.stabilizers],
    ]
      .filter(([, keys]) => keys.length)
      .map(([label, keys]) => {
        const names = keys.map((key) => MAP_REGIONS.find((region) => region.key === key)?.label ?? key);
        return `${label}: ${names.join(", ")}.`;
      });
    aside.append(element("p", "technique-note", lines.join(" ")));
  } else {
    aside.append(
      element(
        "p",
        "technique-note",
        "El catálogo cargado no declara participación muscular para este ejercicio: todas las regiones quedan neutras. No se inventan porcentajes.",
      ),
    );
  }
  const source = exercise?.technique?.setup ?? exercise?.technique?.summary ?? null;
  aside.append(
    element(
      "p",
      "technique-note",
      source ? `Técnica del catálogo: ${source}` : "Técnica: sin descripción validada en el catálogo de la demo; no se inventa una instrucción.",
    ),
  );
  aside.append(
    element(
      "p",
      "technique-source",
      regionImage
        ? "Mapa 2D propio con la imagen de regiones disponible en la raíz servida."
        : "Mapa 2D propio. Los archivos de regiones del monorepo no están en la raíz servida de esta revisión; no se han importado recursos de aplicaciones archivadas.",
    ),
  );
  return aside;
}

function normalizeEquipmentNotice(detail, state) {
  if (!detail || detail.scope === "cancel") return null;
  const revision = String(detail.revision ?? `${detail.profileId ?? "gear"}@${detail.appliedOn ?? state?.today ?? "hoy"}`);
  const unavailable = Array.isArray(detail.unavailable)
    ? detail.unavailable.map((item) => ({
        id: String(item.id ?? ""),
        name: String(item.name ?? item.id ?? "Ejercicio"),
        missingGear: Array.isArray(item.missingGear) ? [...item.missingGear] : [],
        substituteId: item.substituteId ?? item.substitute?.id ?? null,
      }))
    : [];
  return {
    revision,
    profileId: String(detail.profileId ?? ""),
    scope: String(detail.scope ?? "today"),
    appliedOn: String(detail.appliedOn ?? state?.today ?? ""),
    gear: Array.isArray(detail.gear) ? [...detail.gear] : [],
    unavailable,
    reason: String(detail.reason ?? "Equipo efectivo cambiado; revisa las sustituciones pendientes."),
  };
}

export function installSessionEvents(context) {
  sessionContext = context;
  if (sessionEventsInstalled || typeof window === "undefined") return;
  sessionEventsInstalled = true;
  window.addEventListener(SESSION_EVENT, (event) => {
    if (!sessionContext) return;
    const notice = normalizeEquipmentNotice(event.detail, sessionContext.state);
    sessionContext.update((draftState) => {
      draftState.session.equipmentNotice = notice;
      ui.announce = notice
        ? `Cambio de equipo ${notice.revision}: hay sustituciones pendientes.`
        : "Cambio de equipo cancelado; el aviso de sustituciones se ha cerrado.";
    });
  });
}

export function buildEquipmentNotice(context) {
  const { state, update, root } = context;
  const session = state.session;
  const change = state.lastEquipmentChange ?? state.equipmentChange;
  const fromState = normalizeEquipmentNotice(change, state);
  if (change?.scope === "cancel") session.equipmentNotice = null;
  if (fromState && session.substitutionClosedFor !== fromState.revision) session.equipmentNotice = fromState;
  const notice = session.equipmentNotice;
  if (!notice || session.status === "finished" || session.substitutionClosedFor === notice.revision) return null;

  const section = element("section", "card equipment-notice");
  section.dataset.testid = "equipment-notice";
  section.setAttribute("role", "status");
  section.append(element("h2", null, "Sustituciones pendientes por equipo"));
  section.append(
    element(
      "p",
      "notice-reason",
      `${notice.reason} Perfil ${notice.profileId || "sin nombre"} · revisión ${notice.revision} · ${notice.scope}.`,
    ),
  );
  const list = element("ul", "notice-list");
  if (notice.unavailable.length === 0) {
    list.append(element("li", null, "No se han declarado ejercicios incompatibles en el evento; revisa el equipo efectivo."));
  }
  for (const item of notice.unavailable) {
    const line = `${item.name}${item.missingGear.length ? ` · falta ${item.missingGear.join(", ")}` : ""} · ${
      item.substituteId ? `sustituto ${item.substituteId}` : "sin sustituto compatible"
    }`;
    list.append(element("li", null, line));
  }
  section.append(list);
  section.append(
    element(
      "p",
      "notice-preserved",
      `${session.recorded.length} series previas intactas: conservan su ejercicio, carga, reps y esfuerzo.`,
    ),
  );
  const finish = button("Finalizar sesión con este equipo", "action action-primary");
  finish.dataset.testid = "finish-with-gear";
  finish.addEventListener("click", () => {
    update((draftState) => {
      draftState.session.status = "finished";
      draftState.session.substitutionClosedFor = notice.revision;
      draftState.session.equipmentRevision = notice.revision;
      draftState.session.finishedAt = new Date().toISOString();
      ui.announce = `Sesión cerrada con la revisión ${notice.revision}. El aviso queda cerrado; las series no se han tocado.`;
    });
    setAnnouncement(root, ui.announce);
  });
  section.append(finish);
  return section;
}

export function buildHeader(context, { zen = false } = {}) {
  const { state, navigate } = context;
  const session = state.session;
  const header = element("header", zen ? "zen-header" : "training-header");
  header.append(element("h1", null, zen ? "ZEN · Entrenar" : "Entrenar"));
  const exercise = state?.exercises?.[session.exerciseId]?.name ?? session.exerciseId ?? "Ejercicio";
  header.append(
    element(
      "p",
      "session-context",
      `${exercise} · Anterior ${weightLabel(session.previous.weightKg)} × ${session.previous.reps} rep · ${restLabel(session.previous.restSec)}`,
    ),
  );
  const progress = element("p", "progress-summary");
  progress.dataset.testid = "progress-summary";
  progress.setAttribute("aria-live", "polite");
  progress.textContent = `${session.recorded.length} de ${session.plannedSets} registradas${
    session.skipped.length ? ` · ${session.skipped.length} omitidas` : ""
  }`;
  header.append(progress);
  const statusLine = element("p", "session-status-line", `Estado: ${session.status} · alcance del esfuerzo: mismo ejercicio · temporizador compartido`);
  statusLine.dataset.testid = "session-status";
  header.append(statusLine);

  const actions = element("div", "header-actions");
  const switchButton = button(zen ? "Volver a la tabla" : "Modo ZEN", "action action-primary");
  switchButton.dataset.testid = zen ? "zen-exit" : "zen-open";
  switchButton.dataset.focus = zen ? "zen-exit" : "zen-open";
  switchButton.addEventListener("click", () => {
    if (zen) {
      ui.returnFocus = `weight-${nextPendingNumber(session) ?? Math.max(1, recordedThrough(session))}`;
    } else {
      ui.enteringZen = true;
      ui.returnFocus = `weight-${nextPendingNumber(session) ?? 1}`;
    }
    navigate(zen ? "entrenar" : "zen");
  });
  actions.append(switchButton);
  const history = button("Ver historial compartido", "action action-quiet");
  history.dataset.focus = "history-link";
  history.addEventListener("click", () => navigate("historial"));
  actions.append(history);
  header.append(actions);

  const live = element("p", "announcement");
  live.dataset.testid = "announcement";
  live.setAttribute("aria-live", "polite");
  header.append(live);
  return header;
}

export function finalizeRender(shell, context, { zen = false } = {}) {
  sessionContext = context;
  installSessionEvents(context);
  ensureTicker();
  const snapshot = timerSnapshot(context.state.session);
  for (const clock of shell.querySelectorAll('[data-timer="session"]')) {
    clock.textContent = formatClock(snapshot.sessionMs);
  }
  for (const clock of shell.querySelectorAll('[data-timer="rest"]')) {
    clock.textContent = formatClock(snapshot.restRemainingMs);
    clock.dataset.running = String(snapshot.restRunning);
  }
  setAnnouncement(shell, ui.announce);
  if (ui.returnFocus) {
    const target = shell.querySelector(`[data-focus="${ui.returnFocus}"]`);
    if (target) {
      if (zen && ui.enteringZen) window.scrollTo(0, 0);
      const bounds = target.getBoundingClientRect();
      if (!zen || !ui.enteringZen || bounds.bottom > window.innerHeight) {
        target.scrollIntoView({ block: "center", inline: "nearest" });
      }
      focusNode(target);
    }
    ui.returnFocus = null;
  } else if (ui.focusAfterRender) {
    const target = shell.querySelector(`[data-focus="${ui.focusAfterRender}"]`);
    focusNode(target ?? shell.querySelector('[data-focus="add-series"]'));
  }
  ui.focusAfterRender = null;
  ui.enteringZen = false;
  if (zen) shell.dataset.view = "zen";
}

export function render(root, context) {
  context.root = root;
  ensureSession(context.state.session);
  const session = context.state.session;
  if (!session.suggestionMeta) recomputeSuggestion(context.state);
  const shell = element("div", "training-shell");
  shell.dataset.testid = "training-shell";
  shell.append(buildHeader(context));

  const layout = element("div", "training-layout");
  const main = element("div", "training-main");
  main.append(buildTable(context));
  main.append(buildRestPanel(context));
  main.append(buildRecommendations(context));
  const aside = element("aside", "session-aside");
  const notice = buildEquipmentNotice(context);
  if (notice) aside.append(notice);
  aside.append(buildTechnique(context.state));
  layout.append(main, aside);
  shell.append(layout);
  root.replaceChildren(shell);
  finalizeRender(shell, context);
}

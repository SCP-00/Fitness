import { EXERCISE_PARTICIPATION } from "../state/exercise-participation.mjs";
import { rolesFromInvolvement, muscleExposure, EFFORT_LABELS } from "../domain/muscle-exposure.mjs";
import { exposureSetsFromState } from "../domain/exposure-records.mjs";
import { applySessionClose, sessionHistoryRows } from "../domain/session-history.mjs";
import { restForEffort } from "../domain/rest-policy.mjs";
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
import { exerciseMedia, exerciseMediaGap } from "../../assets/exercises/manifest.mjs";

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

/**
 * Unilateral vocabulary. The recording mode is an explicit catalog field;
 * nothing below infers it from the exercise name.
 */
export const SIDES = Object.freeze([
  Object.freeze({ id: "left", label: "Izquierdo", short: "Izq." }),
  Object.freeze({ id: "right", label: "Derecho", short: "Der." }),
]);
export const SIDE_LABELS = Object.freeze({ left: "Izquierdo", right: "Derecho" });
export const SIDE_IDS = Object.freeze(["left", "right"]);

/**
 * Synthetic catalog declarations used until Codebuff's domain adapter lands.
 * Keyed by exercise id, never by name: `recordingMode`, `amountKind` and
 * `variant` are data, and an existing catalog value always wins.
 */
const UNILATERAL_DEMO_CATALOG = Object.freeze({
  "dumbbell-floor-press": Object.freeze({ recordingMode: "single", amountKind: "reps", variant: "base" }),
  "pull-ups": Object.freeze({ recordingMode: "single", amountKind: "reps", variant: "base" }),
  dips: Object.freeze({ recordingMode: "single", amountKind: "reps", variant: "base" }),
  "dumbbell-split-squat": Object.freeze({ recordingMode: "single", amountKind: "reps", variant: "base" }),
  "glute-bridge": Object.freeze({ recordingMode: "single", amountKind: "reps", variant: "base" }),
  "push-ups": Object.freeze({ recordingMode: "single", amountKind: "reps", variant: "base" }),
  "reverse-lunge": Object.freeze({ recordingMode: "single", amountKind: "reps", variant: "base" }),
  "isometric-side-plank": Object.freeze({
    name: "Plancha isométrica por lado",
    gear: [],
    recordingMode: "unilateral",
    amountKind: "seconds",
    variant: "demo-side-plank",
    demoUnilateral: Object.freeze({ left: 35, right: 25, loadKg: 0 }),
    lastBySide: Object.freeze({
      left: Object.freeze({ amount: 30, weightKg: 0, effort: "near", restSec: 60, day: "2026-11-16" }),
      right: Object.freeze({ amount: 20, weightKg: 0, effort: "easy", restSec: 60, day: "2026-11-16" }),
    }),
  }),
  "single-arm-dumbbell-row": Object.freeze({
    name: "Remo con mancuerna por lado",
    gear: ["dumbbells"],
    recordingMode: "unilateral",
    amountKind: "reps",
    variant: "demo-single-arm-row",
    demoUnilateral: Object.freeze({ left: 12, right: 10, loadKg: 12.5 }),
    lastBySide: Object.freeze({
      left: Object.freeze({ amount: 10, weightKg: 12.5, effort: "near", restSec: 75, day: "2026-11-16" }),
      right: Object.freeze({ amount: 8, weightKg: 12.5, effort: "easy", restSec: 75, day: "2026-11-16" }),
    }),
  }),
});

/** Defensive demo catalog: real catalog fields win; the fallback is single-row. */
export function ensureCatalogFixtures(state) {
  if (!state || typeof state !== "object") return;
  if (!state.exercises || typeof state.exercises !== "object") state.exercises = {};
  for (const [id, fields] of Object.entries(UNILATERAL_DEMO_CATALOG)) {
    const current = state.exercises[id] ?? {};
    if (!current.name && fields.name) current.name = fields.name;
    if (!Array.isArray(current.gear) && fields.gear) current.gear = [...fields.gear];
    if (current.recordingMode === undefined) current.recordingMode = fields.recordingMode;
    if (current.amountKind === undefined) current.amountKind = fields.amountKind;
    if (current.variant === undefined) current.variant = fields.variant;
    if (fields.demoUnilateral && current.demoUnilateral === undefined) {
      current.demoUnilateral = { ...fields.demoUnilateral };
    }
    if (EXERCISE_PARTICIPATION[id]) current.muscles ??= EXERCISE_PARTICIPATION[id];
    state.exercises[id] = current;
  }
}

export function recordingInfo(state, exerciseId) {
  const catalog = state?.exercises?.[exerciseId] ?? {};
  const declaredMode = catalog.recordingMode === "unilateral" ? "unilateral" : "single";
  return {
    exerciseId,
    mode: declaredMode,
    modeSource: catalog.recordingMode ? "catalog" : "default-single",
    amountKind: catalog.amountKind === "seconds" ? "seconds" : "reps",
    variant: catalog.variant ?? "base",
    name: catalog.name ?? exerciseId ?? "Ejercicio",
  };
}

function roundKey(exerciseId, variant, number) {
  return `${exerciseId}|${variant}|${number}`;
}

function sideRecordKey(round, side) {
  return `${round.exerciseId}|${round.variant}|${round.round}|${side}`;
}

function focusKey(number, side) {
  return `${number}:${side}`;
}

function sideDraftKey(state, number, side) {
  const info = recordingInfo(state, state?.session?.exerciseId);
  return `${info.exerciseId}|${info.variant}|${number}|${side}`;
}

function otherSide(side) {
  return side === "left" ? "right" : "left";
}

function loadText(value) {
  return value === 0 || value === "0" ? "Peso corporal" : weightLabel(value);
}

/** Defensive shared state. Sol owns the app, so no field is assumed to pre-exist. */
export function ensureUnilateralState(state) {
  if (!state?.session) return null;
  const session = state.session;
  const u = (session.unilateral ??= {});
  u.activeSide = SIDE_IDS.includes(u.activeSide) ? u.activeSide : "left";
  u.order = Array.isArray(u.order) && u.order.length === 2 ? [...u.order] : [...SIDE_IDS];
  u.rounds ??= {};
  u.records ??= [];
  u.suggestions ??= {};
  u.timings ??= {};
  u.timings.sidePauseSec = u.timings.sidePauseSec ?? 10;
  u.timings.roundRestSec = u.timings.roundRestSec ?? 60;
  u.timings.workSec ??= { left: 35, right: 25 };
  for (const side of SIDE_IDS) {
    u.timings.workSec[side] = u.timings.workSec[side] ?? (side === "left" ? 35 : 25);
  }
  if (u.timings.autoSidePause === undefined) u.timings.autoSidePause = true;

  for (const [exerciseId, fields] of Object.entries(UNILATERAL_DEMO_CATALOG)) {
    if (!fields.lastBySide) continue;
    for (const side of SIDE_IDS) {
      const last = fields.lastBySide[side];
      const key = `${exerciseId}|${fields.variant}|0|${side}`;
      if (u.records.some((record) => record.key === key)) continue;
      u.records.push({
        key,
        exerciseId,
        variant: fields.variant,
        round: 0,
        side,
        status: "recorded",
        amount: last.amount,
        amountKind: fields.amountKind,
        weightKg: last.weightKg,
        restSec: last.restSec,
        effort: normalizeEffort(last.effort),
        history: true,
        source: "demo-history",
        day: last.day,
      });
    }
  }
  return u;
}

export function unilateralRound(state, number) {
  ensureCatalogFixtures(state);
  const u = ensureUnilateralState(state);
  const info = recordingInfo(state, state.session.exerciseId);
  if (info.mode !== "unilateral") return null;
  const key = roundKey(info.exerciseId, info.variant, number);
  let round = u.rounds[key];
  if (!round) {
    round = {
      key,
      exerciseId: info.exerciseId,
      variant: info.variant,
      round: number,
      order: [...u.order],
      sides: {},
      startedAt: new Date().toISOString(),
    };
    u.rounds[key] = round;
  }
  round.sides ??= {};
  for (const side of SIDE_IDS) round.sides[side] ??= { status: "pending" };
  return round;
}

function sideRecordFor(state, round, side) {
  const u = ensureUnilateralState(state);
  const key = sideRecordKey(round, side);
  return u.records.find((record) => record.key === key) ?? null;
}

function lastSideRecord(state, round, side) {
  const u = ensureUnilateralState(state);
  const currentKey = sideRecordKey(round, side);
  return u.records
    .filter(
      (record) =>
        record.status === "recorded" &&
        record.exerciseId === round.exerciseId &&
        record.variant === round.variant &&
        record.side === side &&
        record.key !== currentKey,
    )
    .sort((a, b) => (b.round ?? 0) - (a.round ?? 0) || String(b.day ?? b.recordedAt ?? "").localeCompare(String(a.day ?? a.recordedAt ?? "")))[0] ?? null;
}

function sideTerminal(round, side) {
  return ["recorded", "skipped"].includes(round.sides[side]?.status);
}

function roundTerminal(round) {
  return SIDE_IDS.every((side) => sideTerminal(round, side));
}

function roundComparable(round) {
  return SIDE_IDS.every((side) => round.sides[side]?.status === "recorded");
}

export function activeSideForRound(state, round) {
  const pending = SIDE_IDS.filter((side) => round.sides[side]?.status === "pending");
  if (pending.length === 1) return pending[0];
  return state.session.unilateral.activeSide;
}

function nextUnilateralRound(state) {
  const session = state.session;
  const info = recordingInfo(state, session.exerciseId);
  const own = Object.values(session.unilateral.rounds).filter(
    (round) => round.exerciseId === info.exerciseId && round.variant === info.variant,
  );
  const highest = Math.max(session.plannedSets, ...own.map((round) => round.round), 1);
  for (let number = 1; number <= highest; number += 1) {
    if (!roundTerminal(unilateralRound(state, number))) return number;
  }
  return null;
}

function ensureSideDraft(state, number, side, base = {}) {
  const key = sideDraftKey(state, number, side);
  let draft = drafts.get(key);
  if (!draft) {
    draft = {
      weightKg: base.weightKg,
      amount: base.amount,
      effort: base.effort ?? null,
      manual: {},
      recalculated: false,
      lastSuggestionKey: "",
    };
    drafts.set(key, draft);
  }
  draft.manual ??= {};
  return draft;
}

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

export function ensureSession(session, state = null) {
  if (!session) return;
  if (!session.previous) session.previous = { weightKg: 20, reps: 10, restSec: 75 };
  if (!session.preview) session.preview = { ...session.previous };
  if (!Array.isArray(session.recorded)) session.recorded = [];
  if (!Array.isArray(session.skipped)) session.skipped = [];
  if (!session.status) session.status = "planned";
  if (state) {
    ensureCatalogFixtures(state);
    ensureUnilateralState(state);
  }
  ensureTimer(session);
}

function freshClockChannel() {
  return { endsAt: null, remainingMs: 0, totalMs: 0, running: false };
}

function ensureTimer(session) {
  let timer = timers.get(session);
  if (!timer) {
    timer = {
      sessionStart: Date.now(),
      channels: {
        work: freshClockChannel(),
        side: freshClockChannel(),
        round: freshClockChannel(),
      },
      activeChannel: null,
      // Legacy mirrors for the single-row flow; `round` is the source of truth.
      restEndsAt: null,
      restRemainingMs: 0,
      restTotalMs: 0,
      restRunning: false,
    };
    timers.set(session, timer);
    session.timer = timer;
  }
  if (!timer.channels) {
    timer.channels = {
      work: freshClockChannel(),
      side: freshClockChannel(),
      round: freshClockChannel(),
    };
  }
  timer.activeChannel ??= null;
  return timer;
}

function syncLegacyRest(timer) {
  const round = timer.channels.round;
  timer.restEndsAt = round.endsAt;
  timer.restRemainingMs = round.remainingMs;
  timer.restTotalMs = round.totalMs;
  timer.restRunning = round.running;
}

function channelLabel(channel) {
  return { work: "Trabajo", side: "Pausa entre lados", round: "Descanso entre rondas" }[channel] ?? channel;
}

function pauseChannel(timer, channel) {
  const clock = timer.channels[channel];
  if (clock.running && clock.endsAt !== null) {
    clock.remainingMs = Math.max(0, clock.endsAt - Date.now());
    clock.endsAt = null;
    clock.running = false;
  }
  syncLegacyRest(timer);
}

function pauseAllChannels(timer, except = null) {
  for (const channel of ["work", "side", "round"]) {
    if (channel !== except) pauseChannel(timer, channel);
  }
  if (except && !timer.channels[except].running) timer.activeChannel = null;
  syncLegacyRest(timer);
}

function ensureTicker() {
  if (ticker !== null || typeof window === "undefined") return;
  ticker = window.setInterval(() => {
    for (const [session, timer] of timers) {
      for (const channel of ["work", "side", "round"]) {
        const clock = timer.channels[channel];
        if (clock.running && clock.endsAt !== null) {
          clock.remainingMs = Math.max(0, clock.endsAt - Date.now());
          if (clock.remainingMs === 0) {
            clock.running = false;
            clock.endsAt = null;
            if (timer.activeChannel === channel) timer.activeChannel = null;
          }
        }
      }
      syncLegacyRest(timer);
      session.timer = timer;
    }
    const session = sessionContext?.state?.session;
    if (!session) return;
    const timer = ensureTimer(session);
    for (const clock of document.querySelectorAll('[data-timer="session"]')) {
      clock.textContent = formatClock(Date.now() - timer.sessionStart);
    }
    for (const channel of ["work", "side", "round"]) {
      const channelClock = timer.channels[channel];
      for (const clock of document.querySelectorAll(`[data-timer="${channel}"]`)) {
        clock.textContent = formatClock(channelClock.remainingMs);
        clock.dataset.running = String(channelClock.running);
      }
      for (const bar of document.querySelectorAll(`[data-progress-channel="${channel}"]`)) {
        const ratio = channelClock.totalMs > 0 ? channelClock.remainingMs / channelClock.totalMs : 0;
        bar.style.width = `${Math.min(100, Math.max(0, ratio * 100))}%`;
      }
    }
    for (const bar of document.querySelectorAll('[data-role="rest-progress"]')) {
      const ratio = timer.channels.round.totalMs > 0
        ? timer.channels.round.remainingMs / timer.channels.round.totalMs
        : 0;
      bar.style.width = `${Math.min(100, Math.max(0, ratio * 100))}%`;
    }
  }, 250);
}

export function timerSnapshot(session) {
  const timer = ensureTimer(session);
  const channels = {};
  for (const name of ["work", "side", "round"]) {
    const clock = timer.channels[name];
    channels[name] = {
      remainingMs: clock.running && clock.endsAt !== null ? Math.max(0, clock.endsAt - Date.now()) : clock.remainingMs,
      totalMs: clock.totalMs,
      running: clock.running,
    };
  }
  syncLegacyRest(timer);
  return {
    sessionMs: Date.now() - timer.sessionStart,
    restRemainingMs: channels.round.remainingMs,
    restTotalMs: channels.round.totalMs,
    restRunning: channels.round.running,
    activeChannel: timer.activeChannel,
    channels,
  };
}

/** One timer manager per session; starting a channel pauses the other two. */
export function startClock(channel, seconds, context, { message } = {}) {
  const timer = ensureTimer(context.state.session);
  const total = Math.max(0, Number(seconds) || 0) * 1000;
  pauseAllChannels(timer, channel);
  const clock = timer.channels[channel];
  clock.totalMs = total;
  clock.remainingMs = total;
  clock.endsAt = total > 0 ? Date.now() + total : null;
  clock.running = total > 0;
  timer.activeChannel = clock.running ? channel : null;
  syncLegacyRest(timer);
  ensureTicker();
  ui.announce = message ?? (total > 0
    ? `${channelLabel(channel)} de ${restLabel(seconds)} iniciado.`
    : `${channelLabel(channel)} sin tiempo.`);
  setAnnouncement(context.root, ui.announce);
  for (const node of document.querySelectorAll(`[data-timer="${channel}"]`)) {
    node.textContent = formatClock(clock.remainingMs);
    node.dataset.running = String(clock.running);
  }
  for (const node of document.querySelectorAll('[data-timer="rest"]')) {
    node.textContent = formatClock(timer.channels.round.remainingMs);
    node.dataset.running = String(timer.channels.round.running);
  }
  return timerSnapshot(context.state.session);
}

export function toggleChannel(channel, context) {
  const timer = ensureTimer(context.state.session);
  const clock = timer.channels[channel];
  if (clock.running) {
    clock.remainingMs = Math.max(0, clock.endsAt - Date.now());
    clock.endsAt = null;
    clock.running = false;
    timer.activeChannel = null;
    ui.announce = `${channelLabel(channel)} pausado.`;
  } else {
    if (clock.remainingMs <= 0) {
      ui.announce = `${channelLabel(channel)} terminado; reinícialo para volver a contar.`;
    } else {
      pauseAllChannels(timer, channel);
      clock.endsAt = Date.now() + clock.remainingMs;
      clock.running = true;
      timer.activeChannel = channel;
      ui.announce = `${channelLabel(channel)} reanudado.`;
    }
  }
  syncLegacyRest(timer);
  ensureTicker();
  setAnnouncement(context.root, ui.announce);
  return timerSnapshot(context.state.session);
}

export function resetChannel(channel, context) {
  const timer = ensureTimer(context.state.session);
  timer.channels[channel] = freshClockChannel();
  if (timer.activeChannel === channel) timer.activeChannel = null;
  syncLegacyRest(timer);
  ui.announce = `${channelLabel(channel)} reiniciado.`;
  setAnnouncement(context.root, ui.announce);
  return timerSnapshot(context.state.session);
}

export function startRest(seconds, context) {
  return startClock("round", seconds, context, {
    message: Number(seconds) > 0 ? `Descanso de ${restLabel(seconds)} iniciado.` : "Descanso sin tiempo.",
  });
}

export function startSidePause(seconds, context, message) {
  return startClock("side", seconds, context, { message });
}

export function startWorkClock(seconds, context, message) {
  return startClock("work", seconds, context, { message });
}

export function startRoundRest(seconds, context, message) {
  return startClock("round", seconds, context, { message });
}

export function toggleRest(context) {
  return toggleChannel("round", context);
}

export function resetRest(context) {
  return resetChannel("round", context);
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
  // The app's rest policy is relative to the session's baseline rest, not to
  // the previous suggestion: otherwise marking two sets near failure would
  // creep 75 → 105 → 135 s. The engine labels the change as a demo rule.
  const baseRest = session.previous.restSec;
  const nearRest = restForEffort(baseRest, "near");
  const failureRest = restForEffort(baseRest, "failure");
  const demo =
    nearRest.restSec !== null
      ? {
          restAfterNearFailureSec: nearRest.restSec,
          restAfterFailureSec: failureRest.restSec,
        }
      : undefined;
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

/** The next suggestion is read from the history of the side about to train. */
export function proposalForSide(state, number, side) {
  const info = recordingInfo(state, state.session.exerciseId);
  const round = unilateralRound(state, number);
  const last = lastSideRecord(state, round, side);
  const catalog = state.exercises?.[info.exerciseId] ?? {};
  const demo = catalog.demoUnilateral ?? {};
  const amountDefault = demo[side] ?? (info.amountKind === "seconds" ? 30 : 8);
  const restSec = state.session.unilateral.timings.roundRestSec ?? state.session.previous.restSec;
  let editable;
  let rule;

  if (last && info.amountKind === "reps") {
    const gear = gearContext(state, info.exerciseId);
    const proposal = previewNextSet({
      previous: {
        weightKg: last.weightKg,
        reps: last.amount,
        restSec: last.restSec ?? restSec,
        intensity: effortMarker(last.effort),
        exerciseId: last.exerciseId ?? info.exerciseId,
      },
      targetReps: gear.targetReps,
      stepKg: gear.stepKg,
      capKg: gear.capKg,
      suggestionKg: last.weightKg,
      loadKind: gear.loadKind,
      exerciseId: info.exerciseId,
    });
    editable = {
      weightKg: proposal.editable.weightKg,
      amount: proposal.editable.reps,
      restSec: proposal.editable.restSec ?? restSec,
    };
    rule = proposal.evidence.rule;
  } else if (last) {
    editable = { weightKg: last.weightKg, amount: amountDefault, restSec };
    rule = "demo-side-seconds";
  } else {
    editable = {
      weightKg: demo.loadKg ?? (info.amountKind === "seconds" ? 0 : state.session.previous.weightKg),
      amount: amountDefault,
      restSec,
    };
    rule = "demo-side-values";
  }

  const unit = info.amountKind === "seconds" ? "s" : "rep";
  return {
    editable,
    last,
    side,
    amountKind: info.amountKind,
    demo: true,
    evidence: { rule, scope: `historial del ${SIDE_LABELS[side]}`, side },
    reason: last
      ? `Último ${SIDE_LABELS[side]} (${loadText(last.weightKg)} × ${last.amount} ${unit}) · sugerencia de demostración para este mismo lado.`
      : `Sin historial del ${SIDE_LABELS[side]}: se muestran valores de demostración, no una prescripción.`,
    suggestionKey: JSON.stringify([info.exerciseId, info.variant, side, editable, rule]),
  };
}

export function recomputeSideSuggestion(state, number, side) {
  const proposal = proposalForSide(state, number, side);
  const u = ensureUnilateralState(state);
  u.suggestions[`${proposal.suggestionKey}`] = {
    side,
    amountKind: proposal.amountKind,
    source: proposal.evidence.rule,
    scope: proposal.evidence.scope,
    reason: proposal.reason,
  };
  const key = sideDraftKey(state, number, side);
  const existing = drafts.get(key);
  if (hasManualValue(existing)) {
    existing.recalculated = existing.lastSuggestionKey !== proposal.suggestionKey;
    existing.lastSuggestionKey = proposal.suggestionKey;
  } else {
    drafts.set(key, {
      weightKg: proposal.editable.weightKg,
      amount: proposal.editable.amount,
      effort: existing?.effort ?? null,
      manual: {},
      recalculated: false,
      lastSuggestionKey: proposal.suggestionKey,
    });
  }
  return proposal;
}

function sideLastText(last, amountKind, side) {
  if (!last) return `Sin historial de ${SIDE_LABELS[side]}: valores de demostración.`;
  const unit = amountKind === "seconds" ? "s" : "rep";
  return `Último ${SIDE_LABELS[side]} (demo): ${loadText(last.weightKg)} × ${last.amount} ${unit} · ${restLabel(last.restSec)} · ${effortLabel(last.effort)}`;
}

export function nextPendingNumber(session, state = null) {
  if (state && recordingInfo(state, session.exerciseId).mode === "unilateral") {
    return nextUnilateralRound(state);
  }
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
    // Saving after a close reopens the session: the closed sets are already in
    // history, and the new one gets its own ID.
    if (["planned", "finished"].includes(draftState.session.status)) {
      draftState.session.status = "in-progress";
    }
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

/** Close the session: its recorded sets move to history once, keeping effort. */
export function closeSession(context) {
  const { state, update, root } = context;
  if (state.session.status === "finished") {
    ui.announce = "La sesión ya está cerrada.";
    setAnnouncement(root, ui.announce);
    return 0;
  }
  let rows = [];
  update((draftState) => {
    rows = sessionHistoryRows(draftState);
    applySessionClose(draftState, { finishedAt: new Date().toISOString() });
    const sides = (draftState.session.unilateral?.records ?? []).filter(
      (record) => !record.history && record.exerciseId === draftState.session.exerciseId,
    ).length;
    const moved = rows.length
      ? `${rows.length} serie${rows.length === 1 ? " pasa" : "s pasan"} al historial con su esfuerzo`
      : "no había series bilaterales que mover";
    const kept = sides
      ? ` ${sides} registro${sides === 1 ? "" : "s"} por lado siguen en Historial.`
      : "";
    ui.announce = `Sesión cerrada: ${moved}.${kept}`;
  });
  setAnnouncement(root, ui.announce);
  return rows.length;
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
  const cell = element(config.zen ? "div" : "td", "set-cell set-field");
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

  const fieldRow = element("span", "field-row");
  const unitBadge = element("span", "unit-badge", unit);
  unitBadge.setAttribute("aria-hidden", "true");
  fieldRow.append(input, unitBadge);
  const note = element("span", "field-note", config.note ?? "");
  note.dataset.role = `${field}-note`;
  cell.append(fieldRow, note);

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
  if (recordingInfo(state, session.exerciseId).mode === "unilateral") {
    return buildUnilateralRow(context, number, { zen });
  }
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
    zen,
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
    zen,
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
    zen,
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

function currentSideEffort(context, round, side) {
  const selector = context.root.querySelector(
    `[data-role="effort"][data-set="${round.round}"][data-side="${side}"]`,
  );
  return selector?.querySelector('[role="radio"][aria-checked="true"]')?.dataset.effortValue || null;
}

function syncSideEffortSelector(group, value) {
  for (const option of group.querySelectorAll('[role="radio"]')) {
    const selected = option.dataset.effortValue === (value ?? "");
    option.setAttribute("aria-checked", String(selected));
    option.tabIndex = selected ? 0 : -1;
    option.classList.toggle("is-selected", selected);
  }
}

function sideStatusText(status, effort, active) {
  if (status === "skipped") return "Omitida · no comparable";
  if (status === "recorded") return `Registrada · ${effortLabel(effort)}`;
  return `Pendiente · ${effortLabel(effort)}${active ? " · lado activo" : ""}`;
}

export function setSideEffort(context, number, side, effort, round = null) {
  const state = context.state;
  const target = round ?? unilateralRound(state, number);
  const draft = ensureSideDraft(state, number, side, { effort });
  context.update(() => {
    draft.effort = normalizeEffort(effort);
  }, { redraw: false });
  for (const group of context.root.querySelectorAll(
    `[data-role="effort"][data-set="${number}"][data-side="${side}"]`,
  )) {
    syncSideEffortSelector(group, draft.effort);
  }
  for (const status of context.root.querySelectorAll(
    `[data-role="side-status"][data-set="${number}"][data-side="${side}"]`,
  )) {
    status.textContent = sideStatusText(target.sides[side]?.status, draft.effort, activeSideForRound(state, target) === side);
  }
  setAnnouncement(context.root, `Lado ${SIDE_LABELS[side]}: esfuerzo ${effortLabel(draft.effort).toLowerCase()}. Corrección manual conservada.`);
}

function buildSideEffortSelector(round, side, effort, context) {
  const group = element("div", "effort-selector");
  group.dataset.role = "effort";
  group.dataset.set = String(round.round);
  group.dataset.side = side;
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", `Esfuerzo del lado ${SIDE_LABELS[side]}, ronda ${round.round}`);
  for (const option of EFFORTS) {
    const control = button(option.label, "effort-option");
    control.dataset.effortValue = option.id ?? "";
    control.setAttribute("role", "radio");
    control.setAttribute("aria-checked", String(normalizeEffort(effort) === option.id));
    control.tabIndex = normalizeEffort(effort) === option.id ? 0 : -1;
    if (normalizeEffort(effort) === option.id) control.classList.add("is-selected");
    control.addEventListener("click", () => setSideEffort(context, round.round, side, option.id, round));
    group.append(control);
  }
  return group;
}

function sideInput(context, round, side, draft, config) {
  const { role, caption, value, unit, field, note, chipText, testid } = config;
  const cell = element("label", "side-field");
  cell.dataset.manual = String(Boolean(draft.manual?.[field]));
  cell.append(element("span", "side-field-caption", caption));
  if (chipText) {
    const chip = element("span", "suggestion-chip");
    chip.dataset.testid = testid;
    chip.dataset.source = "demo";
    chip.append(element("span", "suggestion-arrow", "↳"));
    chip.append(element("span", "suggestion-text", chipText));
    cell.append(chip);
  }
  const input = element("input", "numeric-input");
  input.type = "number";
  input.inputMode = field === "weightKg" ? "decimal" : "numeric";
  input.min = field === "weightKg" ? "0" : "1";
  input.step = field === "weightKg" ? "0.5" : "1";
  input.value = value === null || value === undefined ? "" : String(value);
  input.dataset.role = role;
  input.dataset.set = String(round.round);
  input.dataset.side = side;
  input.dataset.focus = `${role}-${focusKey(round.round, side)}`;
  input.setAttribute("aria-label", `${caption} del lado ${SIDE_LABELS[side]}, ronda ${round.round}`);
  const fieldRow = element("span", "field-row");
  const unitBadge = element("span", "unit-badge", unit);
  unitBadge.setAttribute("aria-hidden", "true");
  fieldRow.append(input, unitBadge);
  const footnote = element("span", "field-note", note ?? "");
  footnote.dataset.role = `${role}-note`;
  cell.append(fieldRow, footnote);

  input.addEventListener("input", () => {
    const current = ensureSideDraft(context.state, round.round, side, draft);
    const parsed = readNumber(input, {
      allowNull: field === "weightKg",
      integer: field !== "weightKg",
    });
    current[field] = parsed;
    current.manual[field] = true;
    current.recalculated = false;
    cell.dataset.manual = "true";
    if (field === "weightKg") footnote.textContent = parsed === null ? "Peso corporal" : "";
    setAnnouncement(context.root, `${caption} · ${SIDE_LABELS[side]}: ${parsed === null ? "sin valor" : String(parsed)} ${unit}. Corrección manual conservada.`);
  });
  return { cell, input };
}

function readSideValues(context, round, side) {
  const state = context.state;
  const info = recordingInfo(state, state.session.exerciseId);
  const proposal = proposalForSide(state, round.round, side);
  const record = sideRecordFor(state, round, side);
  const base = record
    ? { weightKg: record.weightKg, amount: record.amount, effort: record.effort }
    : proposal.editable;
  const draft = ensureSideDraft(state, round.round, side, base);
  const panel = context.root.querySelector(
    `[data-role="side-panel"][data-set="${round.round}"][data-side="${side}"]`,
  );
  const weightInput = panel?.querySelector('[data-role="weight"]');
  const amountInput = panel?.querySelector('[data-role="amount"]');
  return {
    weightKg: draft.weightKg ?? (weightInput ? readNumber(weightInput, { allowNull: true }) : base.weightKg),
    amount: draft.amount ?? (amountInput ? readNumber(amountInput, { integer: true }) : base.amount) ?? proposal.editable.amount,
    effort: draft.effort ?? currentSideEffort(context, round, side),
    amountKind: info.amountKind,
  };
}

export function saveSide(context, round, side, values, { correction = false } = {}) {
  const state = context.state;
  const u = ensureUnilateralState(state);
  const info = recordingInfo(state, state.session.exerciseId);
  const key = sideRecordKey(round, side);
  const other = otherSide(side);
  const otherStatus = round.sides[other]?.status ?? "pending";
  const willTerminal = ["recorded", "skipped"].includes(otherStatus);
  const willBothRecorded = otherStatus === "recorded";
  const record = {
    key,
    exerciseId: round.exerciseId,
    variant: round.variant,
    round: round.round,
    side,
    status: "recorded",
    amount: values.amount,
    amountKind: info.amountKind,
    weightKg: values.weightKg,
    effort: normalizeEffort(values.effort),
    restSec: u.timings.roundRestSec,
    corrected: correction,
    source: "manual",
    recordedAt: new Date().toISOString(),
  };
  context.update((draftState) => {
    const du = ensureUnilateralState(draftState);
    const target = unilateralRound(draftState, round.round);
    const list = du.records;
    const index = list.findIndex((item) => item.key === key);
    if (index === -1) list.push(record);
    else list[index] = { ...list[index], ...record };
    target.sides[side] = { status: "recorded", recordKey: key };
    if (draftState.session.status === "finished") draftState.session.status = "in-progress";
    drafts.delete(sideDraftKey(draftState, round.round, side));
    recomputeSideSuggestion(draftState, round.round, side);
    recomputeSideSuggestion(draftState, round.round, other);
    du.activeSide = willTerminal ? du.order[0] : other;
    if (roundTerminal(target)) {
      target.completedAt = new Date().toISOString();
      target.comparable = roundComparable(target);
    }
    const next = nextUnilateralRound(draftState);
    if (!willTerminal) ui.returnFocus = `weight-${focusKey(round.round, other)}`;
    else if (next !== null) ui.returnFocus = `weight-${focusKey(next, du.activeSide)}`;
    else ui.returnFocus = `complete-side-${round.round}-${side}`;
    ui.focusAfterRender = ui.returnFocus;
    ui.announce = `Lado ${SIDE_LABELS[side]} de la ronda ${round.round} ${correction ? "corregido" : "guardado"}: ${loadText(values.weightKg)} × ${values.amount} ${info.amountKind === "seconds" ? "s" : "rep"}. Sin duplicados.`;
  });

  const saveMessage = ui.announce;
  const pause = u.timings.sidePauseSec;
  const rest = u.timings.roundRestSec;
  let clockStarted = false;
  if (willBothRecorded) {
    startRoundRest(rest, context, `Par completo: descanso entre rondas de ${restLabel(rest)} iniciado.`);
    clockStarted = true;
  } else if (!willTerminal && u.timings.autoSidePause) {
    startSidePause(pause, context, `Lado ${SIDE_LABELS[other]} activo: pausa entre lados de ${restLabel(pause)} iniciada.`);
    clockStarted = true;
  }
  if (clockStarted) ui.announce = `${saveMessage} ${ui.announce}`;
  setAnnouncement(context.root, ui.announce);
}

export function skipSide(context, round, side) {
  const state = context.state;
  const u = ensureUnilateralState(state);
  if (round.sides[side]?.status === "recorded") return;
  if (round.sides[side]?.status === "skipped") {
    recoverSide(context, round, side);
    return;
  }
  const other = otherSide(side);
  const otherStatus = round.sides[other]?.status ?? "pending";
  const willTerminal = ["recorded", "skipped"].includes(otherStatus);
  context.update((draftState) => {
    const du = ensureUnilateralState(draftState);
    const target = unilateralRound(draftState, round.round);
    target.sides[side] = { status: "skipped" };
    if (draftState.session.status === "finished") draftState.session.status = "in-progress";
    drafts.delete(sideDraftKey(draftState, round.round, side));
    recomputeSideSuggestion(draftState, round.round, side);
    recomputeSideSuggestion(draftState, round.round, other);
    du.activeSide = willTerminal ? du.order[0] : other;
    if (roundTerminal(target)) {
      target.completedAt = new Date().toISOString();
      target.comparable = false;
    }
    ui.returnFocus = willTerminal
      ? `weight-${focusKey(round.round, side)}`
      : `weight-${focusKey(round.round, other)}`;
    ui.announce = `Lado ${SIDE_LABELS[side]} omitido. No se escribió en el otro lado; el par no es comparable.`;
  });
  const skipMessage = ui.announce;
  if (!willTerminal && u.timings.autoSidePause) {
    startSidePause(u.timings.sidePauseSec, context, `Lado ${SIDE_LABELS[other]} activo: pausa entre lados iniciada.`);
    ui.announce = `${skipMessage} ${ui.announce}`;
  }
  setAnnouncement(context.root, ui.announce);
}

export function recoverSide(context, round, side) {
  context.update((draftState) => {
    const du = ensureUnilateralState(draftState);
    const target = unilateralRound(draftState, round.round);
    target.sides[side] = { status: "pending" };
    du.activeSide = side;
    drafts.delete(sideDraftKey(draftState, round.round, side));
    ui.returnFocus = `weight-${focusKey(round.round, side)}`;
    ui.announce = `Lado ${SIDE_LABELS[side]} recuperado. Sigue pendiente; el otro lado no se ha tocado.`;
  });
  setAnnouncement(context.root, ui.announce);
}

export function undoSide(context, round, side) {
  context.update((draftState) => {
    const du = ensureUnilateralState(draftState);
    const target = unilateralRound(draftState, round.round);
    const key = sideRecordKey(target, side);
    du.records = du.records.filter((record) => record.key !== key);
    target.sides[side] = { status: "pending" };
    target.comparable = false;
    du.activeSide = side;
    drafts.delete(sideDraftKey(draftState, round.round, side));
    recomputeSideSuggestion(draftState, round.round, side);
    ui.returnFocus = `weight-${focusKey(round.round, side)}`;
    ui.announce = `Registro del lado ${SIDE_LABELS[side]} deshecho. El otro lado sigue intacto.`;
  });
  setAnnouncement(context.root, ui.announce);
}

export function applySideSuggestion(context, round, side) {
  const state = context.state;
  const proposal = proposalForSide(state, round.round, side);
  const draft = ensureSideDraft(state, round.round, side, proposal.editable);
  context.update(() => {
    draft.weightKg = proposal.editable.weightKg;
    draft.amount = proposal.editable.amount;
    draft.manual = {};
    draft.recalculated = false;
    draft.lastSuggestionKey = proposal.suggestionKey;
  }, { redraw: false });
  const panel = context.root.querySelector(
    `[data-role="side-panel"][data-set="${round.round}"][data-side="${side}"]`,
  );
  if (panel) {
    const weight = panel.querySelector('[data-role="weight"]');
    const amount = panel.querySelector('[data-role="amount"]');
    if (weight) weight.value = proposal.editable.weightKg === null ? "" : String(proposal.editable.weightKg);
    if (amount) amount.value = String(proposal.editable.amount);
    for (const cell of panel.querySelectorAll(".side-field")) cell.dataset.manual = "false";
    for (const badge of panel.querySelectorAll(".recalc-badge")) badge.remove();
  }
  setAnnouncement(context.root, `Sugerencia del lado ${SIDE_LABELS[side]} reaplicada en esta ronda.`);
}

export function switchSide(context) {
  const state = context.state;
  const u = ensureUnilateralState(state);
  const number = nextUnilateralRound(state) ?? 1;
  const round = unilateralRound(state, number);
  const current = activeSideForRound(state, round);
  const next = otherSide(current);
  const pause = u.timings.sidePauseSec;
  const message = u.timings.autoSidePause
    ? `Cambio a ${SIDE_LABELS[next]}: pausa entre lados de ${restLabel(pause)} iniciada.`
    : `Cambio a ${SIDE_LABELS[next]} sin pausa automática.`;
  if (u.timings.autoSidePause) startSidePause(pause, context, message);
  context.update((draftState) => {
    const du = ensureUnilateralState(draftState);
    du.activeSide = next;
    ui.returnFocus = `weight-${focusKey(number, next)}`;
    ui.announce = message;
  });
  if (!u.timings.autoSidePause) setAnnouncement(context.root, message);
}

function buildSidePanel(context, round, side) {
  const state = context.state;
  const info = recordingInfo(state, state.session.exerciseId);
  const proposal = proposalForSide(state, round.round, side);
  const record = sideRecordFor(state, round, side);
  const status = round.sides[side]?.status ?? "pending";
  const active = activeSideForRound(state, round) === side;
  const base = record
    ? { weightKg: record.weightKg, amount: record.amount, effort: record.effort }
    : proposal.editable;
  const draft = ensureSideDraft(state, round.round, side, base);

  const panel = element("div", "side-panel");
  panel.dataset.role = "side-panel";
  panel.dataset.set = String(round.round);
  panel.dataset.side = side;
  panel.dataset.status = status;
  panel.dataset.active = String(active);
  panel.dataset.lastAmount = String(proposal.last?.amount ?? "");
  panel.dataset.lastWeight = String(proposal.last?.weightKg ?? "");
  panel.dataset.testid = `side-panel-${round.round}-${side}`;

  const head = element("div", "side-head");
  head.append(element("strong", "side-label", SIDE_LABELS[side]));
  if (active) head.append(element("span", "side-active-chip", "Lado activo"));
  panel.append(head);

  const last = element("p", "side-last", sideLastText(proposal.last, info.amountKind, side));
  last.dataset.role = "side-last";
  panel.append(last);

  const amountUnit = info.amountKind === "seconds" ? "s" : "rep";
  const weightChipText = proposal.last && proposal.last.weightKg !== null && proposal.editable.weightKg !== null && proposal.last.weightKg !== proposal.editable.weightKg
    ? `${weightLabel(proposal.last.weightKg)} → ${weightLabel(proposal.editable.weightKg)} · demo`
    : "";
  const amountChipText = proposal.last && proposal.editable.amount !== proposal.last.amount
    ? `${proposal.last.amount} → ${proposal.editable.amount} ${amountUnit} · demo`
    : "";
  if (draft.recalculated && hasManualValue(draft)) {
    const badge = element("span", "recalc-badge", "Recalculada · tu corrección sigue intacta");
    badge.dataset.testid = `recalc-${info.amountKind}-${round.round}-${side}`;
    panel.append(badge);
  }

  const fields = element("div", "side-fields");
  const weight = sideInput(context, round, side, draft, {
    role: "weight",
    caption: "Carga externa (kg)",
    value: draft.weightKg,
    unit: "kg",
    field: "weightKg",
    note: draft.weightKg === null ? "Peso corporal" : "",
    chipText: weightChipText,
    testid: `suggestion-weight-${round.round}-${side}`,
  });
  const amount = sideInput(context, round, side, draft, {
    role: "amount",
    caption: info.amountKind === "seconds" ? "Segundos" : "Repeticiones",
    value: draft.amount,
    unit: amountUnit,
    field: "amount",
    chipText: amountChipText,
    testid: `suggestion-${info.amountKind}-${round.round}-${side}`,
  });
  amount.input.dataset.amountKind = info.amountKind;
  fields.append(weight.cell, amount.cell);
  panel.append(fields);

  panel.append(buildSideEffortSelector(round, side, draft.effort, context));

  const statusNode = element("span", "row-status side-status", sideStatusText(status, draft.effort, active));
  if (status === "skipped") statusNode.classList.add("is-skipped");
  statusNode.dataset.role = "side-status";
  statusNode.dataset.set = String(round.round);
  statusNode.dataset.side = side;
  panel.append(statusNode);

  const actions = element("div", "set-actions side-actions");
  const complete = button(status === "recorded" ? "Guardar corrección" : "✓ Completar", "action action-primary complete-button");
  complete.dataset.testid = `complete-side-${round.round}-${side}`;
  complete.dataset.focus = `complete-side-${round.round}-${side}`;
  complete.addEventListener("click", () => {
    saveSide(context, round, side, readSideValues(context, round, side), { correction: status === "recorded" });
  });
  actions.append(complete);

  if (status === "recorded") {
    const undo = button("Deshacer", "action action-quiet row-action");
    undo.dataset.testid = `undo-side-${round.round}-${side}`;
    undo.addEventListener("click", () => undoSide(context, round, side));
    actions.append(undo);
  } else if (status === "skipped") {
    const recover = button("Recuperar", "action action-quiet row-action");
    recover.dataset.testid = `recover-side-${round.round}-${side}`;
    recover.addEventListener("click", () => recoverSide(context, round, side));
    actions.append(recover);
  } else {
    const skip = button("Omitir", "action action-quiet row-action");
    skip.dataset.testid = `skip-side-${round.round}-${side}`;
    skip.addEventListener("click", () => skipSide(context, round, side));
    actions.append(skip);
  }

  if (draft.recalculated && hasManualValue(draft)) {
    const reapply = button("Reaplicar sugerencia", "action action-quiet row-action");
    reapply.dataset.testid = `reapply-side-${round.round}-${side}`;
    reapply.addEventListener("click", () => applySideSuggestion(context, round, side));
    actions.append(reapply);
  }
  panel.append(actions);
  return panel;
}

export function buildUnilateralRow(context, number, { zen = false } = {}) {
  const state = context.state;
  const info = recordingInfo(state, state.session.exerciseId);
  const round = unilateralRound(state, number);
  const u = state.session.unilateral;
  const active = activeSideForRound(state, round);
  const recordCount = u.records.filter(
    (record) => record.round === number && record.exerciseId === info.exerciseId && record.variant === info.variant,
  ).length;
  const comparable = roundComparable(round);
  const terminal = roundTerminal(round);

  const row = element(zen ? "div" : "tr", zen ? "session-row zen-row unilateral-row" : "session-row unilateral-row");
  row.dataset.recorded = String(comparable);
  row.dataset.skipped = String(SIDE_IDS.some((side) => round.sides[side]?.status === "skipped"));
  row.dataset.set = String(number);
  row.dataset.next = String(!terminal);
  row.dataset.testid = `set-row-${number}`;
  row.dataset.mode = "unilateral";
  row.dataset.comparable = String(comparable);
  row.dataset.recordCount = String(recordCount);
  row.dataset.activeSide = active;

  if (zen) {
    const head = element("div", "unilateral-round-head");
    head.append(element("strong", null, `Ronda ${number}`));
    head.append(element("span", "unilateral-round-status", terminal
      ? comparable ? "Par comparable · completo" : "Par incompleto · no comparable"
      : `Pendiente · lado activo ${SIDE_LABELS[active]}`));
    row.append(head, buildSidePanel(context, round, active));
    const other = otherSide(active);
    const otherChip = element("p", "zen-other-side", `Otro lado: ${SIDE_LABELS[other]} · ${sideStatusText(round.sides[other]?.status, null, false)}`);
    otherChip.dataset.role = "zen-other-side";
    row.append(otherChip);
    return row;
  }

  const index = element("th", "set-index", String(number));
  index.scope = "row";
  index.dataset.col = "index";
  const roundCell = element("td", "unilateral-round-cell");
  roundCell.dataset.col = "round";
  roundCell.append(element("strong", null, `Ronda ${number}`));
  roundCell.append(element("span", "unilateral-round-status", terminal
    ? comparable ? "Par comparable" : "Par incompleto · no comparable"
    : "Par pendiente"));
  roundCell.append(element("span", "unilateral-count", `${recordCount} registro${recordCount === 1 ? "" : "s"} del par`));

  const leftCell = element("td", "unilateral-side-cell");
  leftCell.dataset.col = "left";
  leftCell.append(buildSidePanel(context, round, "left"));
  const rightCell = element("td", "unilateral-side-cell");
  rightCell.dataset.col = "right";
  rightCell.append(buildSidePanel(context, round, "right"));

  const pairCell = element("td", "unilateral-pair-cell");
  pairCell.dataset.col = "pair";
  const pairBadge = element("span", `pair-badge${comparable ? " is-complete" : ""}`, comparable
    ? "Par comparable"
    : terminal ? "Lado omitido · no comparable" : "Par incompleto");
  pairBadge.dataset.role = "round-comparable";
  pairCell.append(pairBadge);
  pairCell.append(element("span", "unilateral-count", `Lado activo: ${SIDE_LABELS[active]}`));
  row.append(index, roundCell, leftCell, rightCell, pairCell);
  return row;
}

export function buildUnilateralPanel(context) {
  const state = context.state;
  const info = recordingInfo(state, state.session.exerciseId);
  if (info.mode !== "unilateral") return null;
  const u = ensureUnilateralState(state);
  const number = nextUnilateralRound(state) ?? 1;
  const round = unilateralRound(state, number);
  const active = activeSideForRound(state, round);
  const section = element("section", "card unilateral-card");
  section.dataset.testid = "unilateral-panel";
  section.append(element("h2", null, "Registro por lado"));
  const mode = element("p", "unilateral-mode");
  mode.dataset.testid = "unilateral-mode";
  mode.textContent = `Modo: ${info.mode} · origen: ${info.modeSource === "catalog" ? "catálogo" : "valor seguro por defecto"} · variante: ${info.variant} · cantidad: ${info.amountKind === "seconds" ? "segundos" : "repeticiones"}.`;
  section.append(mode);

  const unit = info.amountKind === "seconds" ? "s" : "rep";
  const demo = state.exercises?.[info.exerciseId]?.demoUnilateral ?? {};
  section.append(element(
    "p",
    "unilateral-demo",
    `Valores de demostración, no una prescripción: izquierda ${demo.left ?? 35} ${unit} → pausa entre lados ${restLabel(u.timings.sidePauseSec)} → derecha ${demo.right ?? 25} ${unit} → descanso entre rondas ${restLabel(u.timings.roundRestSec)}.`,
  ));
  const activeLine = element("p", "unilateral-active");
  activeLine.dataset.role = "active-side";
  activeLine.textContent = `Lado activo: ${SIDE_LABELS[active]} · ronda ${number}`;
  section.append(activeLine);

  const controls = element("div", "unilateral-controls");
  controls.append(element("span", "control-label", "Control de lado · distinto de los descansos"));
  const switchButton = button("Cambiar de lado", "action action-primary");
  switchButton.dataset.testid = "unilateral-switch-side";
  switchButton.dataset.focus = "switch-side";
  switchButton.addEventListener("click", () => switchSide(context));
  controls.append(switchButton);
  section.append(controls);
  return section;
}

export function buildTable(context) {
  const section = element("section", "card table-card");
  section.dataset.testid = "session-table";
  const info = recordingInfo(context.state, context.state.session.exerciseId);
  const unilateral = info.mode === "unilateral";
  const table = element("table", "sets-table");
  table.dataset.testid = "sets-table";
  table.dataset.mode = info.mode;
  const columns = unilateral
    ? [
        ["#", "index"],
        ["Ronda", "round"],
        ["Izquierdo", "left"],
        ["Derecho", "right"],
        ["Par", "pair"],
      ]
    : [
        ["#", "index"],
        ["Anterior / estado", "previous"],
        ["Carga", "weight"],
        ["Reps", "reps"],
        ["Descanso", "rest"],
        ["Esfuerzo", "effort"],
        ["Acciones", "complete"],
      ];
  table.append(element("caption", null, unilateral
    ? "Ronda · Izquierdo · Derecho · estado del par: dos registros independientes"
    : "Serie · Anterior · Carga · Reps · Descanso · Esfuerzo · Acciones"));
  const head = element("thead");
  const headRow = element("tr");
  for (const [label, column] of columns) {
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
  const { state } = context;
  const info = recordingInfo(state, state.session.exerciseId);
  const unilateral = info.mode === "unilateral";
  const u = state.session.unilateral;
  const timed = unilateral && info.amountKind === "seconds";
  const section = element("section", "card rest-card");
  section.dataset.testid = "rest-panel";
  section.dataset.mode = info.mode;
  section.append(element("h2", null, "Temporizador y descanso"));

  const clocks = element("div", "clock-grid");
  const sessionClock = element("div", "clock");
  sessionClock.append(element("span", "clock-label", "Sesión"));
  const sessionValue = element("strong", "clock-value", "0:00");
  sessionValue.dataset.timer = "session";
  sessionClock.append(sessionValue);
  clocks.append(sessionClock);

  function addClock(label, channel) {
    const clock = element("div", "clock");
    clock.append(element("span", "clock-label", label));
    const value = element("strong", "clock-value", "0:00");
    value.dataset.timer = channel;
    value.dataset.running = "false";
    clock.append(value);
    const progress = element("div", "rest-progress");
    const bar = element("span", "rest-progress-bar");
    bar.dataset.progressChannel = channel;
    if (channel === "round") bar.dataset.role = "rest-progress";
    progress.append(bar);
    clock.append(progress);
    clocks.append(clock);
  }
  if (timed) addClock("Trabajo", "work");
  if (unilateral) addClock("Pausa entre lados", "side");
  addClock(unilateral ? "Descanso entre rondas" : "Descanso", "round");
  section.append(clocks);

  const timingInput = (testid, label, value, field, side = null) => {
    const wrapper = element("label", "timing-field");
    wrapper.append(element("span", "side-field-caption", label));
    const input = element("input", "numeric-input");
    input.type = "number";
    input.inputMode = "numeric";
    input.min = "1";
    input.step = "1";
    input.value = String(value);
    input.dataset.testid = testid;
    input.setAttribute("aria-label", label);
    const note = element("span", "field-note", "Se aplica al próximo uso");
    note.dataset.role = `${testid}-note`;
    input.addEventListener("input", () => {
      const parsed = readNumber(input, { integer: true }) ?? value;
      context.update((draftState) => {
        const timing = ensureUnilateralState(draftState).timings;
        if (side) timing[field][side] = parsed;
        else timing[field] = parsed;
      }, { redraw: false });
      note.textContent = `Aplicado: ${restLabel(parsed)} · próximo uso`;
      setAnnouncement(context.root, `${label}: ${restLabel(parsed)}. Corrección manual conservada, sin redibujar la vista.`);
    });
    wrapper.append(input, note);
    return wrapper;
  };

  if (!unilateral) {
    const controls = element("div", "rest-controls");
    const start = button("Iniciar descanso", "action action-primary");
    start.dataset.testid = "rest-start";
    start.addEventListener("click", () => {
      const number = nextPendingNumber(state.session) ?? 1;
      const value = drafts.get(number)?.restSec ?? state.session.preview.restSec ?? state.session.previous.restSec;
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
    section.append(element("p", "rest-note", "El mismo temporizador sigue activo al entrar y salir de ZEN. El descanso propuesto se edita en la fila."));
    return section;
  }

  const controls = element("div", "unilateral-clock-controls");
  if (timed) {
    const workGroup = element("div", "clock-control-group");
    workGroup.append(element("span", "control-label", "Reloj de trabajo · ejercicio cronometrado"));
    workGroup.append(
      timingInput("unilateral-work-left-input", "Trabajo izquierdo (s)", u.timings.workSec.left, "workSec", "left"),
      timingInput("unilateral-work-right-input", "Trabajo derecho (s)", u.timings.workSec.right, "workSec", "right"),
    );
    const workStart = button("Iniciar reloj de trabajo", "action action-primary");
    workStart.dataset.testid = "unilateral-work-start";
    workStart.addEventListener("click", () => {
      const number = nextUnilateralRound(state) ?? 1;
      const round = unilateralRound(state, number);
      const side = activeSideForRound(state, round);
      const seconds = u.timings.workSec[side];
      startWorkClock(seconds, context, `Trabajo de ${SIDE_LABELS[side]}: ${restLabel(seconds)} iniciado.`);
    });
    const workToggle = button("Pausar trabajo", "action");
    workToggle.dataset.testid = "unilateral-work-toggle";
    workToggle.addEventListener("click", () => toggleChannel("work", context));
    workGroup.append(workStart, workToggle);
    controls.append(workGroup);
  }

  const sideGroup = element("div", "clock-control-group");
  sideGroup.append(element("span", "control-label", "Pausa entre lados · distinta del descanso"));
  sideGroup.append(timingInput("unilateral-side-pause-input", "Pausa entre lados (s)", u.timings.sidePauseSec, "sidePauseSec"));
  const sideStart = button("Iniciar pausa entre lados", "action");
  sideStart.dataset.testid = "unilateral-side-pause-start";
  sideStart.addEventListener("click", () => startSidePause(u.timings.sidePauseSec, context));
  const auto = element("label", "timing-checkbox");
  const autoInput = element("input");
  autoInput.type = "checkbox";
  autoInput.checked = u.timings.autoSidePause !== false;
  autoInput.dataset.testid = "unilateral-auto-pause";
  autoInput.addEventListener("change", () => {
    context.update((draftState) => {
      ensureUnilateralState(draftState).timings.autoSidePause = autoInput.checked;
    }, { redraw: false });
    setAnnouncement(context.root, autoInput.checked
      ? "Cambiar de lado iniciará la pausa corta elegida."
      : "Cambiar de lado no iniciará pausa automática.");
  });
  auto.append(autoInput, document.createTextNode(" Iniciar pausa al cambiar de lado"));
  sideGroup.append(sideStart, auto);
  controls.append(sideGroup);

  const restGroup = element("div", "clock-control-group");
  restGroup.append(element("span", "control-label", "Descanso entre rondas · al terminar el par"));
  restGroup.append(timingInput("unilateral-round-rest-input", "Descanso entre rondas (s)", u.timings.roundRestSec, "roundRestSec"));
  const roundStart = button("Iniciar descanso entre rondas", "action action-primary");
  roundStart.dataset.testid = "unilateral-round-rest-start";
  roundStart.dataset.legacyTestid = "rest-start";
  roundStart.addEventListener("click", () => startRoundRest(u.timings.roundRestSec, context));
  const roundToggle = button("Pausar / reanudar descanso", "action");
  roundToggle.dataset.testid = "rest-toggle";
  roundToggle.addEventListener("click", () => toggleChannel("round", context));
  const roundReset = button("Reiniciar descanso", "action");
  roundReset.dataset.testid = "rest-reset";
  roundReset.addEventListener("click", () => resetChannel("round", context));
  restGroup.append(roundStart, roundToggle, roundReset);
  controls.append(restGroup);

  section.append(controls);
  section.append(element(
    "p",
    "rest-note",
    "Un solo reloj compartido por tabla y ZEN: iniciar uno de estos controles pausa los demás. Duraciones introducidas como valores de demostración, no prescripción.",
  ));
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
  { key: "adductors", label: "Aductores", view: "front", shape: '<path d="M27 87h9l-4 31h-2z"/>' },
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
  chest_upper: "chest", chest_lower: "chest",
  anterior_deltoid: "front-delts", lateral_deltoid: "front-delts",
  posterior_deltoid: "rear-delts",
  triceps_long: "triceps", triceps_lateral: "triceps", triceps_medial: "triceps",
  biceps_long: "biceps", biceps_short: "biceps", brachialis: "biceps",
  forearm_flexors: "forearms", forearm_extensors: "forearms", brachioradialis: "forearms",
  rectus_abdominis: "abs",
  rectus_femoris: "quads", vastus_lateralis: "quads", vastus_medialis: "quads", vastus_intermedius: "quads", quadriceps: "quads",
  biceps_femoris: "hamstrings", semitendinosus: "hamstrings", semimembranosus: "hamstrings",
  gluteus_maximus: "glutes", gluteus_medius: "glutes", gluteus_minimus: "glutes",
  gastrocnemius: "calves", soleus: "calves",
  lats_upper: "back", lats_mid: "back", lats_lower: "back", latissimus_dorsi: "back", trapezius_upper: "back", trapezius_middle: "back", trapezius_lower: "back", rhomboids: "back", teres_major: "back",
  erector_spinae: "lower-back",
});

function regionKey(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  return REGION_ALIASES[raw] ?? raw.replaceAll(" ", "-");
}

function participationFor(state) {
  const exercise = state?.exercises?.[state?.session?.exerciseId];
  const involvement = exercise?.muscles ?? exercise?.muscleParticipation ?? null;
  const roles = Array.isArray(involvement) ? rolesFromInvolvement(involvement) : involvement;
  const muscles = roles && { ...roles, stabilizers: roles.stabilization ?? roles.stabilizers };
  if (!muscles || typeof muscles !== "object") return null;
  const categories = ["primary", "secondary", "stabilizers"];
  const supported = categories.some((key) => Array.isArray(muscles[key]) && muscles[key].length > 0);
  if (!supported) return null;
  const primary = [...new Set((muscles.primary ?? []).map(regionKey))];
  const secondary = [...new Set((muscles.secondary ?? []).map(regionKey))].filter((region) => !primary.includes(region));
  const stabilizers = [...new Set((muscles.stabilizers ?? []).map(regionKey))].filter(
    (region) => !primary.includes(region) && !secondary.includes(region),
  );
  return { primary, secondary, stabilizers };
}

function buildExerciseMedia(exerciseId) {
  const media = exerciseMedia(exerciseId);
  if (!media) {
    const gap = exerciseMediaGap(exerciseId);
    const missing = element("p", "exercise-media-missing");
    missing.dataset.testid = "exercise-media-missing";
    missing.dataset.exercise = exerciseId;
    missing.append(element("strong", null, "Sin referencia exacta"));
    missing.append(
      document.createTextNode(
        ` · ${gap ?? "No hay una imagen local que coincida con movimiento, equipo y variante."} La técnica escrita sigue disponible.`,
      ),
    );
    return missing;
  }
  const figure = element("figure", "exercise-media-card");
  figure.dataset.testid = "exercise-media";
  figure.dataset.exercise = exerciseId;
  figure.dataset.source = media.sourceKey;
  const image = element("img", "exercise-media-image");
  image.src = media.still;
  image.alt = media.stillAlt;
  image.width = media.width;
  image.height = media.height;
  image.loading = "eager";
  image.decoding = "async";
  figure.append(image);
  figure.append(element("figcaption", "exercise-media-caption", `${media.caption} · ${media.source}`));
  return figure;
}

export function buildTechnique(state) {
  const aside = element("aside", "card technique-card");
  aside.dataset.testid = "technique-demo";
  aside.append(element("h2", null, "Técnica y mapa muscular 2D"));
  const exerciseId = state?.session?.exerciseId;
  const exercise = state?.exercises?.[exerciseId];
  const participation = participationFor(state);
  const regionImage = state?.resources?.bodyMapRegions ?? null;

  aside.append(buildExerciseMedia(exerciseId));

  const roleNames = (keys) =>
    [...new Set(keys)].map((key) => MAP_REGIONS.find((region) => region.key === key)?.label ?? key).join(", ");
  const participationRows = [
    ["Principal", participation?.primary ?? []],
    ["Secundaria", participation?.secondary ?? []],
    ["Estabilización", participation?.stabilizers ?? []],
  ].map(([label, keys]) => `${label}: ${keys.length ? roleNames(keys) : "sin dato"}`);
  const participationSummary = element("p", "participation-summary", participationRows.join(" · "));
  participationSummary.dataset.testid = "participation-summary";
  aside.append(participationSummary);

  const effortLegend = element(
    "p",
    "effort-legend",
    "Esfuerzo declarado por serie: Fácil · Cerca del fallo · Al fallo · Sin registrar. No es intensidad por músculo.",
  );
  effortLegend.dataset.testid = "effort-legend";
  aside.append(effortLegend);
  const input = exposureSetsFromState(state, { period: { from: state.today, to: state.today } });
  const exposure = muscleExposure({ ...input, sets: input.sets.filter((set) => set.exerciseId === exerciseId) });
  const effortSummary = element("p", "technique-note");
  effortSummary.dataset.testid = "recorded-effort-summary";
  const sides = exposure.byExercise[0]?.bySide;
  effortSummary.textContent = sides && exposure.totals.recordedSets
    ? [["both", "Serie"], ["left", "Izquierda"], ["right", "Derecha"]]
        .filter(([side]) => sides[side]?.registeredSets)
        .map(([side, label]) => `${label}: ${Object.entries(sides[side].effort)
          .filter(([, count]) => count > 0)
          .map(([effort, count]) => `${EFFORT_LABELS[effort]} ${count}`).join(", ")}`).join(" · ")
    : "Todavía no hay esfuerzo registrado para este ejercicio hoy.";
  aside.append(effortSummary);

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
    const parts = (view) => MAP_REGIONS.filter((region) => region.view === view).map((region) => {
      const role = participation?.primary.includes(region.key)
        ? "primary"
        : participation?.secondary.includes(region.key)
          ? "secondary"
          : participation?.stabilizers.includes(region.key)
            ? "stabilizers"
            : "none";
      return `<g class="map-region" data-region="${region.key}" data-participation="${role}"><title>${escapeHtml(region.label)}</title>${region.shape}</g>`;
    }).join("");
    const outline = '<g class="map-outline"><rect x="14" y="18" width="36" height="60" rx="14"/><rect x="16" y="80" width="32" height="82" rx="12"/></g>';
    figure.innerHTML = `<svg viewBox="0 0 148 170" aria-hidden="true" focusable="false"><g transform="translate(5 0)">${outline}${parts("front")}</g><g transform="translate(79 0)">${outline}${parts("back")}</g></svg>`;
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

  aside.append(
    element(
      "p",
      "technique-note",
      participation
        ? "Participación según el catálogo cargado; el mapa no deduce porcentajes ni asigna esfuerzo por músculo."
        : "El catálogo cargado no declara participación muscular para este ejercicio: todas las regiones quedan neutras. No se inventan porcentajes.",
    ),
  );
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
      const rows = applySessionClose(draftState, { finishedAt: new Date().toISOString() });
      draftState.session.substitutionClosedFor = notice.revision;
      draftState.session.equipmentRevision = notice.revision;
      ui.announce = `Sesión cerrada con la revisión ${notice.revision}: ${rows.length} serie${rows.length === 1 ? " pasa" : "s pasan"} al historial con su esfuerzo; el aviso queda cerrado.`;
    });
    setAnnouncement(root, ui.announce);
  });
  section.append(finish);
  return section;
}

export function buildHeader(context, { zen = false } = {}) {
  const { state, navigate } = context;
  const session = state.session;
  const info = recordingInfo(state, session.exerciseId);
  const unilateral = info.mode === "unilateral";
  const header = element("header", zen ? "zen-header" : "training-header");
  header.dataset.mode = info.mode;
  header.append(element("h1", null, zen ? "ZEN · Entrenar" : "Entrenar"));

  const exercise = info.name;
  const contextText = unilateral
    ? `${exercise} · modo ${info.mode} (${info.modeSource === "catalog" ? "catálogo" : "por defecto"}) · variante ${info.variant} · cantidad en ${info.amountKind === "seconds" ? "segundos" : "repeticiones"}`
    : `${exercise} · Anterior ${weightLabel(session.previous.weightKg)} × ${session.previous.reps} rep · ${restLabel(session.previous.restSec)}`;
  header.append(element("p", "session-context", contextText));

  const selector = element("select", "exercise-select");
  selector.dataset.testid = "exercise-select";
  selector.setAttribute("aria-label", "Ejercicio de demostración");
  for (const [id, item] of Object.entries(state.exercises ?? {})) {
    const option = element("option", null, item.name ?? id);
    option.value = id;
    selector.append(option);
  }
  selector.value = session.exerciseId;
  selector.addEventListener("change", () => {
    const chosen = selector.value;
    context.update((draftState) => {
      draftState.session.exerciseId = chosen;
      const chosenInfo = recordingInfo(draftState, chosen);
      const u = ensureUnilateralState(draftState);
      u.activeSide = "left";
      ui.returnFocus = chosenInfo.mode === "unilateral"
        ? `weight-${focusKey(1, "left")}`
        : "weight-1";
      ui.announce = chosenInfo.mode === "unilateral"
        ? `Ejercicio de demostración: ${chosenInfo.name}. Registro por lado declarado en el catálogo.`
        : `Ejercicio de demostración: ${chosenInfo.name}. Una sola fila, sin registro por lado.`;
    });
  });
  header.append(selector);

  const progress = element("p", "progress-summary");
  progress.dataset.testid = "progress-summary";
  progress.setAttribute("aria-live", "polite");
  if (unilateral) {
    const u = session.unilateral;
    const complete = Object.values(u.rounds).filter(
      (round) => round.exerciseId === info.exerciseId && round.variant === info.variant && roundTerminal(round),
    ).length;
    const comparable = Object.values(u.rounds).filter(
      (round) => round.exerciseId === info.exerciseId && round.variant === info.variant && roundComparable(round),
    ).length;
    progress.textContent = `${complete} de ${session.plannedSets} rondas terminadas · ${comparable} pares comparables · ${u.records.filter((record) => !record.history && record.exerciseId === info.exerciseId).length} registros de lado`;
  } else {
    progress.textContent = `${session.recorded.length} de ${session.plannedSets} registradas${
      session.skipped.length ? ` · ${session.skipped.length} omitidas` : ""
    }`;
  }
  header.append(progress);

  let activeFocus = "weight-1";
  if (unilateral) {
    const number = nextUnilateralRound(state) ?? 1;
    const round = unilateralRound(state, number);
    const active = activeSideForRound(state, round);
    activeFocus = `weight-${focusKey(number, active)}`;
  }
  const statusLine = element(
    "p",
    "session-status-line",
    unilateral
      ? `Estado: ${session.status} · lado activo: ${SIDE_LABELS[activeSideForRound(state, unilateralRound(state, nextUnilateralRound(state) ?? 1))]} · temporizador compartido`
      : `Estado: ${session.status} · alcance del esfuerzo: mismo ejercicio · temporizador compartido`,
  );
  statusLine.dataset.testid = "session-status";
  header.append(statusLine);

  const actions = element("div", "header-actions");
  const switchButton = button(zen ? "Volver a la tabla" : "Modo ZEN", "action action-primary");
  switchButton.dataset.testid = zen ? "zen-exit" : "zen-open";
  switchButton.dataset.focus = zen ? "zen-exit" : "zen-open";
  switchButton.addEventListener("click", () => {
    ui.enteringZen = !zen;
    ui.returnFocus = activeFocus;
    navigate(zen ? "entrenar" : "zen");
  });
  actions.append(switchButton);
  const history = button("Ver historial compartido", "action action-quiet");
  history.dataset.focus = "history-link";
  history.addEventListener("click", () => navigate("historial"));
  actions.append(history);
  if (session.status !== "finished") {
    const close = button("Finalizar sesión", "action action-quiet");
    close.dataset.testid = "finish-session";
    close.addEventListener("click", () => closeSession(context));
    actions.append(close);
  }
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
  for (const channel of ["work", "side", "round"]) {
    for (const clock of shell.querySelectorAll(`[data-timer="${channel}"]`)) {
      clock.textContent = formatClock(snapshot.channels[channel].remainingMs);
      clock.dataset.running = String(snapshot.channels[channel].running);
    }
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
  ensureSession(context.state.session, context.state);
  const session = context.state.session;
  const info = recordingInfo(context.state, session.exerciseId);
  if (!session.suggestionMeta) recomputeSuggestion(context.state);
  if (info.mode === "unilateral") {
    const number = nextUnilateralRound(context.state) ?? 1;
    for (const side of SIDE_IDS) recomputeSideSuggestion(context.state, number, side);
  }
  const shell = element("div", "training-shell");
  shell.dataset.testid = "training-shell";
  shell.dataset.mode = info.mode;
  shell.append(buildHeader(context));

  const layout = element("div", "training-layout");
  const main = element("div", "training-main");
  const unilateralPanel = buildUnilateralPanel(context);
  if (unilateralPanel) main.append(unilateralPanel);
  main.append(buildTable(context));
  main.append(buildRestPanel(context));
  const aside = element("aside", "session-aside");
  const notice = buildEquipmentNotice(context);
  if (notice) aside.append(notice);
  aside.append(buildRecommendations(context));
  aside.append(buildTechnique(context.state));
  layout.append(main, aside);
  shell.append(layout);
  root.replaceChildren(shell);
  finalizeRender(shell, context);
}

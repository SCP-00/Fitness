#!/usr/bin/env node
/**
 * Evaluation harness for the TrainingLab training-evolution index.
 *
 * This is **not** product code. It implements the candidate formula from
 * `docs/T03-1B_PROPUESTA_SOL_INDICE.md` over synthetic logs, to answer two
 * questions before anything touches the engine:
 *
 *   1. does the 60/25/15 index behave as its specification says, including the
 *      cases the execution plan makes mandatory;
 *   2. where is the specification ambiguous, misleading or unable to represent
 *      what TrainingLab actually stores?
 *
 * No dependencies, no build step, no I/O beyond stdout:
 *
 *     node scripts/evaluate-training-evolution.mjs
 *
 * The day key is computed from the instant with a fixed UTC−5 offset so the
 * midnight cases are reproducible on any machine. Production must use
 * `localDayKey()` from `traininglab/apps/desktop/src/lib/day.ts`, which reads
 * the machine's own local time; the harness prints both when they disagree.
 */

const TODAY = "2026-11-22";
const WINDOW_DAYS = 28;
const RECENT_FROM = addDays(TODAY, -(WINDOW_DAYS - 1)); // 2026-10-26
const BASE_FROM = addDays(RECENT_FROM, -WINDOW_DAYS); // 2026-09-28
const BASE_TO = addDays(RECENT_FROM, -1); // 2026-10-25
const OFFSET_MIN = -300; // UTC−5, the owner's zone
const DELTA_CAP = 0.1;
const MIN_DAYS = 2;
const MIN_EXERCISES = 2;

// ─────────────────────────────────────────────────────────────────────────────
// Dates
// ─────────────────────────────────────────────────────────────────────────────

function pad(n) {
  return String(n).padStart(2, "0");
}

function addDays(dayKey, delta) {
  const date = new Date(`${dayKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** Local day of an instant, shifted by `offsetMinutes` (simulation timezone). */
function dayKeyAt(iso, offsetMinutes = OFFSET_MIN) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms + offsetMinutes * 60000).toISOString().slice(0, 10);
}

/** Instant of a local wall-clock time on `dayKey`. */
function instantAt(dayKey, minuteOfDay = 600, offsetMinutes = OFFSET_MIN) {
  const ms =
    Date.parse(`${dayKey}T00:00:00Z`) +
    minuteOfDay * 60000 -
    offsetMinutes * 60000;
  return new Date(ms).toISOString();
}

function isBetween(day, from, to) {
  return day >= from && day <= to;
}

/** Whole days from `fromDay` to `toDay` (positive when `toDay` is later). */
function daysBetween(fromDay, toDay) {
  return Math.round(
    (Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) /
      86400000,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Small maths
// ─────────────────────────────────────────────────────────────────────────────

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function round(value, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function pct(value, digits = 2) {
  return value === null ? "—" : `${round(value * 100, digits)} %`;
}

function show(value) {
  return value === null || value === undefined ? "—" : String(round(value, 2));
}

/** `daysMax`: one value per local day, the maximum of the rows that qualify. */
function daysMax(rows, valueOf) {
  const byDay = new Map();
  for (const row of rows) {
    const value = valueOf(row);
    if (!Number.isFinite(value)) continue;
    const current = byDay.get(row.day);
    if (current === undefined || value > current) byDay.set(row.day, value);
  }
  return byDay;
}

// ─────────────────────────────────────────────────────────────────────────────
// Input model (evaluation-only)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A log under evaluation:
 *
 *   sets: TLSet-shaped rows. `assistanceKg` is an **evaluation-only** field:
 *     the product's `TLSet` has no assistance column, and the harness exists to
 *     show what the formula would need before that gap is closed.
 *   sessions: TLSession-shaped rows, used to show that two sessions on one day
 *     count once for continuity.
 *   goals: the plan's weekly goal by date (days/week and working sets/week).
 *     TrainingLab has no single weekly set goal today — the volume card reads
 *     per-family bands — so this is a candidate contract, not an existing one.
 *   exercises: per-exercise mode and label. Modes: loaded, bodyweight,
 *     loaded_bodyweight (lastre), assisted, timed.
 *   bodyMassByDay: optional kg per local day, for lastre/asistance comparisons
 *     and for the "body mass changed" guard.
 */

function collectRows(input, offsetMinutes = OFFSET_MIN) {
  const byId = new Map();
  for (const set of input.sets ?? []) {
    if (!byId.has(set.id)) byId.set(set.id, set);
  }
  const rows = [];
  for (const set of byId.values()) {
    if (set.warmup === true) continue;
    const day = dayKeyAt(set.timestamp, offsetMinutes);
    if (!day || !isBetween(day, BASE_FROM, TODAY)) continue;
    const weight =
      typeof set.weight === "number" && Number.isFinite(set.weight)
        ? set.weight
        : null;
    const reps =
      typeof set.reps === "number" && Number.isFinite(set.reps)
        ? set.reps
        : null;
    const durationSec =
      typeof set.durationSec === "number" && set.durationSec > 0
        ? set.durationSec
        : null;
    if (weight === null && reps === null && durationSec === null) continue;
    rows.push({
      id: set.id,
      exerciseId: set.exerciseId,
      variant: set.variant ?? "",
      day,
      timestamp: set.timestamp,
      weight,
      reps,
      durationSec,
      assistanceKg:
        typeof set.assistanceKg === "number" ? set.assistanceKg : null,
      effort: set.effort ?? null,
      meta: input.exercises?.[set.exerciseId] ?? {},
    });
  }
  return rows;
}

function modeOf(rows, meta) {
  if (meta.mode) return meta.mode;
  if (rows.some((row) => row.durationSec !== null)) return "timed";
  if (rows.every((row) => row.weight === null || row.weight <= 0)) {
    return "bodyweight";
  }
  return "loaded";
}

// ─────────────────────────────────────────────────────────────────────────────
// P · comparable performance
// ─────────────────────────────────────────────────────────────────────────────

function bodyMassShift(rows, bodyMassByDay) {
  if (!bodyMassByDay) return null;
  const base = median(
    rows
      .filter((row) => row.day <= BASE_TO)
      .map((row) => bodyMassByDay[row.day])
      .filter((value) => Number.isFinite(value)),
  );
  const recent = median(
    rows
      .filter((row) => row.day >= RECENT_FROM)
      .map((row) => bodyMassByDay[row.day])
      .filter((value) => Number.isFinite(value)),
  );
  if (base === null || recent === null || base <= 0) return null;
  return recent / base - 1;
}

function loadedCandidates(group, mode, bodyMassByDay) {
  const base = group.filter((row) => row.day <= BASE_TO);
  const recent = group.filter((row) => row.day >= RECENT_FROM);
  const effectiveLoad = (row) => {
    if (mode === "loaded_bodyweight") {
      const mass = bodyMassByDay?.[row.day];
      if (Number.isFinite(mass)) return mass + (row.weight ?? 0);
    }
    return row.weight;
  };

  const candidates = [];
  const repCounts = new Set();
  for (const row of group) {
    if (row.reps !== null && row.reps >= 1 && row.reps <= 12 && row.weight > 0) {
      repCounts.add(row.reps);
    }
  }
  for (const reps of [...repCounts].sort((a, b) => a - b)) {
    const baseValues = daysMax(
      base.filter((row) => row.reps === reps && row.weight > 0),
      effectiveLoad,
    );
    const recentValues = daysMax(
      recent.filter((row) => row.reps === reps && row.weight > 0),
      effectiveLoad,
    );
    if (baseValues.size === 0 || recentValues.size === 0) continue;
    candidates.push({
      kind: "reps",
      anchor: reps,
      baseDays: baseValues.size,
      recentDays: recentValues.size,
      base: [...baseValues.values()],
      recent: [...recentValues.values()],
    });
  }

  // Comparing reps at a fixed load is only meaningful for external load. With
  // lastre the effective load depends on a body mass we may not have, so that
  // mode stops at the fixed-rep comparison above.
  if (mode !== "loaded_bodyweight") {
    const loads = new Set();
    for (const row of group) {
      if (row.weight > 0 && row.reps !== null && row.reps >= 1 && row.reps <= 12) {
        loads.add(row.weight);
      }
    }
    for (const load of [...loads].sort((a, b) => a - b)) {
      const baseValues = daysMax(
        base.filter(
          (row) =>
            row.weight === load && row.reps !== null && row.reps >= 1 && row.reps <= 12,
        ),
        (row) => row.reps,
      );
      const recentValues = daysMax(
        recent.filter(
          (row) =>
            row.weight === load && row.reps !== null && row.reps >= 1 && row.reps <= 12,
        ),
        (row) => row.reps,
      );
      if (baseValues.size === 0 || recentValues.size === 0) continue;
      candidates.push({
        kind: "load",
        anchor: load,
        baseDays: baseValues.size,
        recentDays: recentValues.size,
        base: [...baseValues.values()],
        recent: [...recentValues.values()],
      });
    }
  }

  candidates.sort((a, b) => {
    const coverage =
      Math.min(b.baseDays, b.recentDays) - Math.min(a.baseDays, a.recentDays);
    if (coverage !== 0) return coverage;
    const total =
      b.baseDays + b.recentDays - (a.baseDays + a.recentDays);
    if (total !== 0) return total;
    // Tie-break without looking at the magnitude or the sign of the change:
    // fixed reps first, then the smaller anchor value.
    if (a.kind !== b.kind) return a.kind === "reps" ? -1 : 1;
    return Number(a.anchor) - Number(b.anchor);
  });

  return candidates;
}

function performanceComponent(input, rows) {
  const byExercise = new Map();
  for (const row of rows) {
    const key = `${row.exerciseId}::${row.variant}`;
    const list = byExercise.get(key) ?? [];
    list.push(row);
    byExercise.set(key, list);
  }

  const details = [];
  const deltas = [];

  for (const [key, group] of [...byExercise.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const exerciseId = group[0].exerciseId;
    const meta = group[0].meta ?? {};
    const label = meta.label ?? exerciseId;
    const mode = modeOf(group, meta);

    if (mode === "timed") {
      const base = group.filter((row) => row.day <= BASE_TO);
      const recent = group.filter((row) => row.day >= RECENT_FROM);
      const baseBest = Math.max(
        ...base.map((row) => row.durationSec ?? 0),
        0,
      );
      const recentBest = Math.max(
        ...recent.map((row) => row.durationSec ?? 0),
        0,
      );
      details.push({
        key,
        label,
        status: "descriptive",
        mode,
        reason:
          "trabajo cronometrado: se muestra aparte y no puntúa en P hasta calibrar su aporte",
        baseBest,
        recentBest,
        delta: baseBest > 0 ? recentBest / baseBest - 1 : null,
      });
      continue;
    }

    if (mode === "assisted") {
      const mass = input.bodyMassByDay;
      if (!mass) {
        details.push({
          key,
          label,
          status: "excluded",
          mode,
          reason: "asistencia sin masa corporal contemporánea: no hay carga efectiva",
        });
        continue;
      }
    }

    if (mode === "bodyweight") {
      const shift = bodyMassShift(group, input.bodyMassByDay);
      if (shift !== null && Math.abs(shift) > 0.02) {
        details.push({
          key,
          label,
          status: "excluded",
          mode,
          reason: `peso corporal cambió ${pct(shift, 1)}: compara repeticiones de otro cuerpo`,
        });
        continue;
      }
    }

    let candidates;
    if (mode === "bodyweight") {
      const baseValues = daysMax(
        group.filter((row) => row.day <= BASE_TO && row.reps > 0),
        (row) => row.reps,
      );
      const recentValues = daysMax(
        group.filter((row) => row.day >= RECENT_FROM && row.reps > 0),
        (row) => row.reps,
      );
      candidates =
        baseValues.size && recentValues.size
          ? [
              {
                kind: "reps",
                anchor: null,
                baseDays: baseValues.size,
                recentDays: recentValues.size,
                base: [...baseValues.values()],
                recent: [...recentValues.values()],
              },
            ]
          : [];
    } else if (mode === "assisted") {
      const usable = (row) =>
        Number.isFinite(input.bodyMassByDay?.[row.day]) &&
        row.assistanceKg !== null;
      const base = group.filter((row) => row.day <= BASE_TO && usable(row));
      const recent = group.filter((row) => row.day >= RECENT_FROM && usable(row));
      const repCounts = new Set(
        [...base, ...recent]
          .map((row) => row.reps)
          .filter((reps) => reps !== null && reps >= 1 && reps <= 12),
      );
      candidates = [];
      for (const reps of [...repCounts].sort((a, b) => a - b)) {
        const valueOf = (row) =>
          input.bodyMassByDay[row.day] - row.assistanceKg;
        const baseValues = daysMax(
          base.filter((row) => row.reps === reps),
          valueOf,
        );
        const recentValues = daysMax(
          recent.filter((row) => row.reps === reps),
          valueOf,
        );
        if (baseValues.size === 0 || recentValues.size === 0) continue;
        candidates.push({
          kind: "reps",
          anchor: reps,
          baseDays: baseValues.size,
          recentDays: recentValues.size,
          base: [...baseValues.values()],
          recent: [...recentValues.values()],
        });
      }
    } else {
      candidates = loadedCandidates(group, mode, input.bodyMassByDay);
    }

    const usable = candidates.filter(
      (candidate) =>
        candidate.baseDays >= MIN_DAYS && candidate.recentDays >= MIN_DAYS,
    );

    if (usable.length === 0) {
      const best = candidates[0] ?? null;
      details.push({
        key,
        label,
        status: "excluded",
        mode,
        reason: best
          ? `sin ancla con ${MIN_DAYS} días por ventana (mejor: ${best.baseDays} base / ${best.recentDays} reciente)`
          : "sin resultados comparables en las dos ventanas",
      });
      continue;
    }

    const chosen = usable[0];
    const baseMedian = median(chosen.base);
    const recentMedian = median(chosen.recent);
    let delta;
    if (chosen.kind === "reps" && mode === "bodyweight") {
      delta = recentMedian / baseMedian - 1;
    } else if (chosen.kind === "reps") {
      delta = recentMedian / baseMedian - 1;
    } else {
      delta = (1 + recentMedian / 30) / (1 + baseMedian / 30) - 1;
    }
    const capped = clamp(delta, -DELTA_CAP, DELTA_CAP);
    deltas.push(capped);
    details.push({
      key,
      label,
      status: "scored",
      mode,
      anchor:
        chosen.kind === "reps"
          ? mode === "bodyweight"
            ? "peso corporal, reps"
            : `${chosen.anchor} reps fijas`
          : `${chosen.anchor} kg fijos`,
      baseDays: chosen.baseDays,
      recentDays: chosen.recentDays,
      baseMedian,
      recentMedian,
      delta,
      capped,
      effective:
        mode === "loaded_bodyweight" && !input.bodyMassByDay
          ? "solo lastre añadido: falta masa corporal"
          : mode === "loaded_bodyweight"
            ? "carga efectiva (masa + lastre)"
            : mode === "assisted"
              ? "carga efectiva (masa − asistencia)"
              : undefined,
    });
  }

  if (deltas.length < MIN_EXERCISES) {
    return {
      value: null,
      details,
      mean: deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : null,
      reason: `solo ${deltas.length} ejercicio(s) comparable(s); se exigen ${MIN_EXERCISES}`,
    };
  }

  const mean = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  return {
    value: clamp(50 + (50 * mean) / DELTA_CAP, 0, 100),
    details,
    mean,
    reason: null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// C · continuity, V · recorded volume
// ─────────────────────────────────────────────────────────────────────────────

function goalAt(goals, day) {
  let active = null;
  for (const goal of goals ?? []) {
    if (goal.from <= day) active = goal;
  }
  return active;
}

function recentBlocks() {
  return [0, 1, 2, 3].map((index) => ({
    from: addDays(RECENT_FROM, index * 7),
    to: addDays(RECENT_FROM, index * 7 + 6),
  }));
}

function continuityAndVolume(input, rows) {
  const recentRows = rows.filter((row) => row.day >= RECENT_FROM);
  const trainedDays = new Set(recentRows.map((row) => row.day));
  const blocks = recentBlocks().map((block) => {
    const goal = goalAt(input.goals, block.from);
    const days = [...trainedDays].filter((day) =>
      isBetween(day, block.from, block.to),
    ).length;
    const sets = recentRows.filter((row) =>
      isBetween(row.day, block.from, block.to),
    ).length;
    return {
      ...block,
      days,
      sets,
      targetDays: goal?.daysPerWeek ?? 0,
      targetSets: goal?.setsPerWeek ?? 0,
    };
  });

  const totalTargetDays = blocks.reduce((acc, b) => acc + b.targetDays, 0);
  const totalTargetSets = blocks.reduce((acc, b) => acc + b.targetSets, 0);
  const continuity =
    totalTargetDays > 0
      ? (100 *
          blocks.reduce(
            (acc, b) => acc + Math.min(b.days, b.targetDays),
            0,
          )) /
        totalTargetDays
      : null;
  const volume =
    totalTargetSets > 0
      ? (100 *
          blocks.reduce(
            (acc, b) => acc + Math.min(b.sets, b.targetSets),
            0,
          )) /
        totalTargetSets
      : null;

  return { continuity, volume, blocks };
}

/**
 * The distinct goal versions in force inside a window, in order of appearance.
 * A version is `daysPerWeek/setsPerWeek`; two windows are comparable only when
 * each holds a single version and both versions are the same one.
 */
function windowGoals(goals, from, to) {
  const seen = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const goal = goalAt(goals, day);
    const key = goal ? `${goal.daysPerWeek}/${goal.setsPerWeek}` : "sin meta";
    if (!seen.includes(key)) seen.push(key);
  }
  return seen;
}

function goalComparison(goals) {
  const base = windowGoals(goals, BASE_FROM, BASE_TO);
  const recent = windowGoals(goals, RECENT_FROM, TODAY);
  const changed = !(
    base.length === 1 &&
    recent.length === 1 &&
    base[0] === recent[0]
  );
  return {
    base,
    recent,
    changed,
    verdict: changed
      ? "meta distinta entre ventanas: el índice no es comparable como evolución"
      : "misma meta en las dos ventanas",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Double progression · Epley fallback (evaluation-only, not the proposal)
// ─────────────────────────────────────────────────────────────────────────────

/** Epley's estimated 1RM, the same shape `epleyOneRm` uses in the product. */
function epley(weight, reps) {
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || reps < 1) return null;
  return weight * (1 + reps / 30);
}

/** Best estimated 1RM inside a window, with the set that produced it. */
function bestE1rm(rows, from, to) {
  let best = null;
  for (const row of rows) {
    if (!isBetween(row.day, from, to)) continue;
    if (row.weight === null || row.reps === null) continue;
    const estimate = epley(row.weight, row.reps);
    if (estimate === null) continue;
    if (best === null || estimate > best.estimate) {
      best = {
        estimate,
        weight: row.weight,
        reps: row.reps,
        day: row.day,
        id: row.id,
      };
    }
  }
  return best;
}

/**
 * The smallest relative change Epley can express: one more repetition at the
 * base set. `w(1+(r+1)/30) / w(1+r/30) - 1 = 1/(30+r)`. A delta below it cannot
 * be separated from having counted one rep differently, so it is not evidence.
 */
function epleyGranularity(baseReps) {
  return 1 / (30 + baseReps);
}

/**
 * Candidate reading: when a loaded exercise has no exact anchor, fall back to
 * the estimated 1RM — but only publish it when the change clears the estimator's
 * own granularity. Otherwise the exercise stays visible as not comparable.
 */
function evaluateWithOneRmFallback(input) {
  const rows = collectRows(input);
  const base = evaluateIndex(input);
  const deltas = base.performance.details
    .filter((detail) => detail.status === "scored")
    .map((detail) => detail.capped);
  const details = base.performance.details.map((detail) => ({ ...detail }));
  const groups = new Map();
  for (const row of rows) {
    const key = `${row.exerciseId}::${row.variant}`;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }

  for (const detail of details) {
    if (detail.status !== "excluded" || detail.mode !== "loaded") continue;
    const group = groups.get(detail.key) ?? [];
    const first = bestE1rm(group, BASE_FROM, BASE_TO);
    const last = bestE1rm(group, RECENT_FROM, TODAY);
    if (!first || !last) continue;
    const delta = last.estimate / first.estimate - 1;
    const granularity = epleyGranularity(first.reps);
    const demonstrable = Math.abs(delta) >= granularity;
    detail.status = demonstrable ? "estimated" : "not_comparable";
    detail.method = "1RM estimado (Epley)";
    detail.baseSet = `${first.weight} kg × ${first.reps}`;
    detail.recentSet = `${last.weight} kg × ${last.reps}`;
    detail.baseEstimate = first.estimate;
    detail.recentEstimate = last.estimate;
    detail.delta = delta;
    detail.capped = clamp(delta, -DELTA_CAP, DELTA_CAP);
    detail.granularity = granularity;
    detail.reason = demonstrable
      ? "sin ancla directa; la estimación de 1RM supera el salto de una repetición"
      : "sin ancla directa y cambio menor que el salto de una repetición: Sin comparación directa";
    if (demonstrable) deltas.push(detail.capped);
  }

  const mean = deltas.length
    ? deltas.reduce((acc, value) => acc + value, 0) / deltas.length
    : null;
  const value =
    deltas.length >= MIN_EXERCISES
      ? clamp(50 + (50 * mean) / DELTA_CAP, 0, 100)
      : null;
  return { ...base, performance: { ...base.performance, value, mean, details } };
}

// ─────────────────────────────────────────────────────────────────────────────
// The whole index
// ─────────────────────────────────────────────────────────────────────────────

function evaluateIndex(input, options = {}) {
  const offsetMinutes = options.offsetMinutes ?? OFFSET_MIN;
  const rows = collectRows(input, offsetMinutes);
  const performance = performanceComponent(input, rows);
  const { continuity, volume, blocks } = continuityAndVolume(input, rows);
  const index =
    performance.value !== null && continuity !== null && volume !== null
      ? 0.6 * performance.value + 0.25 * continuity + 0.15 * volume
      : null;
  return { performance, continuity, volume, index, blocks, rows };
}

// ─────────────────────────────────────────────────────────────────────────────
// Contrast: comparable pairs (the 2026-11-22 report's alternative A)
// ─────────────────────────────────────────────────────────────────────────────

function evaluateComparablePairs(input) {
  const rows = collectRows(input);
  const byExercise = new Map();
  for (const row of rows) {
    const list = byExercise.get(row.exerciseId) ?? [];
    list.push(row);
    byExercise.set(row.exerciseId, list);
  }

  const contributions = [];
  for (const [exerciseId, group] of byExercise) {
    const mode = modeOf(group, group[0].meta ?? {});
    if (mode === "timed") continue;
    if (mode === "assisted" && !input.bodyMassByDay) continue;

    const base = group.filter((row) => row.day <= BASE_TO);
    const recent = group.filter((row) => row.day >= RECENT_FROM);
    let anchor = null;

    if (mode === "bodyweight") {
      const shift = bodyMassShift(group, input.bodyMassByDay);
      if (shift !== null && Math.abs(shift) > 0.02) continue;
      const baseValues = daysMax(base.filter((row) => row.reps > 0), (r) => r.reps);
      const recentValues = daysMax(
        recent.filter((row) => row.reps > 0),
        (r) => r.reps,
      );
      if (baseValues.size === 0 || recentValues.size === 0) continue;
      anchor = {
        kind: "reps",
        baseDays: baseValues.size,
        recentDays: recentValues.size,
        base: [...baseValues.values()],
        recent: [...recentValues.values()],
        bodyweight: true,
      };
    } else {
      // Same load first; the fixed-rep pair is the documented fallback.
      const candidates = loadedCandidates(group, mode, input.bodyMassByDay).sort(
        (a, b) => {
          if (a.kind !== b.kind) return a.kind === "load" ? -1 : 1;
          return (
            Math.min(b.baseDays, b.recentDays) -
              Math.min(a.baseDays, a.recentDays) ||
            Number(b.anchor) - Number(a.anchor)
          );
        },
      );
      anchor = candidates.find(
        (candidate) => candidate.baseDays >= 1 && candidate.recentDays >= 1,
      );
    }
    if (!anchor) continue;

    const baseMedian = median(anchor.base);
    const recentMedian = median(anchor.recent);
    let delta;
    if (anchor.kind === "reps" || anchor.bodyweight) {
      delta = recentMedian / baseMedian - 1;
    } else {
      delta = (1 + recentMedian / 30) / (1 + baseMedian / 30) - 1;
    }

    const baseRows = base.filter((row) => row.day <= BASE_TO);
    const recentRows = recent.filter((row) => row.day >= RECENT_FROM);
    const identical = Math.abs(baseMedian - recentMedian) < 1e-9;
    const effortBonus =
      identical &&
      baseRows.some((row) => row.effort === "F") &&
      recentRows.some((row) => row.effort === "D");
    if (effortBonus) delta += 0.005;

    const weight = anchor.bodyweight ? 0.5 : Math.min(3, anchor.recentDays);
    contributions.push({
      exerciseId,
      delta,
      capped: clamp(delta, -DELTA_CAP, DELTA_CAP),
      weight,
      effortBonus,
      baseDays: anchor.baseDays,
      recentDays: anchor.recentDays,
    });
  }

  if (contributions.length < MIN_EXERCISES) {
    return { value: null, contributions, reason: "menos de 2 ejercicios con par" };
  }
  const totalWeight = contributions.reduce((acc, row) => acc + row.weight, 0);
  const mean =
    contributions.reduce(
      (acc, row) => acc + row.capped * row.weight,
      0,
    ) / totalWeight;
  return {
    value: clamp(50 + (50 * mean) / DELTA_CAP, 0, 100),
    contributions,
    mean,
    reason: null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures
// ─────────────────────────────────────────────────────────────────────────────

const BASE_FIXTURE = {
  bench: { mode: "loaded", label: "Banca" },
  squat: { mode: "loaded", label: "Sentadilla" },
  row: { mode: "loaded", label: "Remo" },
  pullup: { mode: "bodyweight", label: "Dominadas" },
  assisted: { mode: "assisted", label: "Dominadas asistidas" },
  dip: { mode: "loaded_bodyweight", label: "Fondos con lastre" },
  plank: { mode: "timed", label: "Plancha" },
};

function item(id, sets, base, recent) {
  return { id, sets, base, recent };
}

function benchSquat({
  benchBase = { weight: 60, reps: 8 },
  benchRecent = { weight: 62.5, reps: 8 },
  squatBase = { weight: 100, reps: 10 },
  squatRecent = { weight: 100, reps: 12 },
  benchSets = 4,
  squatSets = 4,
} = {}) {
  return {
    0: [item("bench", benchSets, benchBase, benchRecent)],
    1: [item("squat", squatSets, squatBase, squatRecent)],
    3: [item("bench", benchSets, benchBase, benchRecent)],
    4: [item("squat", squatSets, squatBase, squatRecent)],
  };
}

function buildFixture({
  week,
  exercises = BASE_FIXTURE,
  goals,
  weeks = 8,
  start = BASE_FROM,
  from = BASE_FROM,
  until = TODAY,
}) {
  const sets = [];
  const sessions = [];
  const weeklySets = Object.values(week)
    .flat()
    .reduce((acc, entry) => acc + entry.sets, 0);
  const days = Object.keys(week).length;

  for (let w = 0; w < weeks; w += 1) {
    const weekStart = addDays(start, 7 * w);
    for (const [weekday, items] of Object.entries(week)) {
      const day = addDays(weekStart, Number(weekday));
      if (day < from || day > until) continue;
      const recent = day >= RECENT_FROM;
      const daySets = [];
      let minute = 600;
      for (const entry of items) {
        const spec = recent ? entry.recent : entry.base;
        const count = recent
          ? (entry.recentSets ?? entry.sets)
          : (entry.baseSets ?? entry.sets);
        for (let k = 0; k < count; k += 1) {
          const set = {
            id: `${day}-${entry.id}-${k}`,
            exerciseId: entry.id,
            dayId: `day-${day}`,
            timestamp: instantAt(day, minute),
            weight: spec.weight ?? null,
            reps: spec.reps ?? null,
          };
          if (spec.durationSec != null) set.durationSec = spec.durationSec;
          if (spec.assistanceKg != null) set.assistanceKg = spec.assistanceKg;
          if (spec.effort) set.effort = spec.effort;
          daySets.push(set);
          minute += 2;
        }
        minute += 5;
      }
      sets.push(...daySets);
      sessions.push({
        id: `sess-${day}`,
        dayId: `day-${day}`,
        startedAt: daySets[0].timestamp,
        completedAt: instantAt(day, 780),
        setIds: daySets.map((set) => set.id),
      });
    }
  }

  return {
    sets,
    sessions,
    goals:
      goals ??
      [
        {
          from: "2026-09-01",
          daysPerWeek: days,
          setsPerWeek: weeklySets,
        },
      ],
    exercises,
  };
}

function withBodyMass(input, valueFor) {
  const bodyMassByDay = {};
  for (const session of input.sessions) {
    const day = dayKeyAt(session.startedAt);
    bodyMassByDay[day] = valueFor(day);
  }
  return { ...input, bodyMassByDay };
}

function withoutDays(input, from, to) {
  const keep = (row) => !isBetween(dayKeyAt(row.timestamp), from, to);
  const sets = input.sets.filter(keep);
  const ids = new Set(sets.map((set) => set.id));
  const sessions = input.sessions
    .map((session) => ({
      ...session,
      setIds: session.setIds.filter((id) => ids.has(id)),
    }))
    .filter(
      (session) =>
        session.setIds.length > 0 &&
        !isBetween(dayKeyAt(session.startedAt), from, to),
    );
  return { ...input, sets, sessions };
}

function withoutExerciseOnRecentDays(input, exerciseId, keepDays = []) {
  const keep = (set) => {
    if (set.exerciseId !== exerciseId) return true;
    const day = dayKeyAt(set.timestamp);
    if (day < RECENT_FROM) return true;
    return keepDays.includes(day);
  };
  const sets = input.sets.filter(keep);
  const ids = new Set(sets.map((set) => set.id));
  const sessions = input.sessions
    .map((session) => ({
      ...session,
      setIds: session.setIds.filter((id) => ids.has(id)),
    }))
    .filter((session) => session.setIds.length > 0);
  return { ...input, sets, sessions };
}

function addSession(input, day, entries, minuteOfDay = 1080) {
  const sets = [];
  let minute = minuteOfDay;
  for (const entry of entries) {
    for (let k = 0; k < entry.sets; k += 1) {
      sets.push({
        id: `${day}-${entry.id}-extra-${k}`,
        exerciseId: entry.id,
        dayId: `day-${day}`,
        timestamp: instantAt(day, minute),
        weight: entry.weight ?? null,
        reps: entry.reps ?? null,
        ...(entry.durationSec != null ? { durationSec: entry.durationSec } : {}),
      });
      minute += 2;
    }
    minute += 5;
  }
  return {
    ...input,
    sets: [...input.sets, ...sets],
    sessions: [
      ...input.sessions,
      {
        id: `sess-${day}-extra`,
        dayId: `day-${day}`,
        startedAt: sets[0].timestamp,
        completedAt: instantAt(day, 1200),
        setIds: sets.map((set) => set.id),
      },
    ],
  };
}

function moveSession(input, fromDay, toDay, minuteOfDay = 600) {
  const target = input.sessions.filter(
    (session) => dayKeyAt(session.startedAt) === fromDay,
  );
  const movedIds = new Set(target.flatMap((session) => session.setIds));
  const sets = input.sets.map((set) => {
    if (!movedIds.has(set.id)) return set;
    return {
      ...set,
      id: set.id,
      dayId: `day-${toDay}`,
      timestamp: instantAt(toDay, minuteOfDay),
    };
  });
  const sessions = input.sessions.map((session) => {
    if (!target.includes(session)) return session;
    return {
      ...session,
      dayId: `day-${toDay}`,
      startedAt: instantAt(toDay, minuteOfDay),
      completedAt: instantAt(toDay, minuteOfDay + 90),
    };
  });
  return { ...input, sets, sessions };
}

/**
 * Read the same log as of an earlier date. The window constants stay fixed, so
 * the log is shifted forward by the gap: what happened on `asOf` lands on TODAY,
 * the 27 days before it land in the recent window, and anything after `asOf` is
 * pushed past TODAY, where `collectRows` drops it — it had not happened yet.
 * Goals shift with it, so a version's effective date keeps its distance.
 */
function replayAsOf(input, asOf) {
  const shift = daysBetween(asOf, TODAY);
  if (shift === 0) return input;
  const moveIso = (iso) =>
    new Date(Date.parse(iso) + shift * 86400000).toISOString();
  const bodyMassByDay = input.bodyMassByDay
    ? Object.fromEntries(
        Object.entries(input.bodyMassByDay).map(([day, value]) => [
          addDays(day, shift),
          value,
        ]),
      )
    : undefined;
  return {
    ...input,
    sets: input.sets.map((set) => ({
      ...set,
      timestamp: moveIso(set.timestamp),
    })),
    sessions: input.sessions.map((session) => ({
      ...session,
      startedAt: moveIso(session.startedAt),
      completedAt: moveIso(session.completedAt),
    })),
    goals: (input.goals ?? []).map((goal) => ({
      ...goal,
      from: addDays(goal.from, shift),
    })),
    bodyMassByDay,
  };
}

function evaluateAsOf(input, asOf) {
  return evaluateIndex(replayAsOf(input, asOf));
}

/** One row of a by-date replay: the components plus how much evidence is left. */
function replayReading(input, asOf) {
  const shifted = replayAsOf(input, asOf);
  const result = evaluateIndex(shifted);
  const scored = result.performance.details.filter(
    (detail) => detail.status === "scored",
  );
  const scoredKeys = new Set(scored.map((detail) => detail.key));
  const comparableDays = new Set();
  for (const row of result.rows) {
    if (row.day < RECENT_FROM) continue;
    if (!scoredKeys.has(`${row.exerciseId}::${row.variant}`)) continue;
    comparableDays.add(row.day);
  }
  const last = result.rows.reduce((acc, row) => (row.day > acc ? row.day : acc), "");
  return {
    result,
    scored: scored.length,
    excluded: result.performance.details.filter(
      (detail) => detail.status === "excluded",
    ).length,
    comparableDays: comparableDays.size,
    sinceLast: last ? daysBetween(last, TODAY) : null,
    goals: goalComparison(shifted.goals),
  };
}

/**
 * How much evidence supports one as-of reading: the distinct comparable
exercises and days inside each 28-day window, the newest comparable day in
each window, and the newest day with any work set at all. An exercise counts
only when it has a scored pair; a day counts once no matter how many sessions
or sets it holds.
 */
function coverageOf(input, asOf) {
  const shift = daysBetween(asOf, TODAY);
  const result = evaluateIndex(replayAsOf(input, asOf));
  const scored = new Set(
    result.performance.details
      .filter((detail) => detail.status === "scored")
      .map((detail) => detail.key),
  );
  const windowOf = (from, to) => {
    const rows = result.rows.filter(
      (row) =>
        row.day >= from &&
        row.day <= to &&
        scored.has(`${row.exerciseId}::${row.variant}`),
    );
    const days = [...new Set(rows.map((row) => row.day))].sort();
    return {
      exercises: new Set(rows.map((row) => `${row.exerciseId}::${row.variant}`))
        .size,
      days: days.length,
      // Back to the real calendar: the replay shifted the whole log forward.
      last: days.length ? addDays(days[days.length - 1], -shift) : null,
      lastShifted: days.length ? days[days.length - 1] : null,
    };
  };
  const lastShifted = result.rows.reduce(
    (acc, row) => (acc === null || row.day > acc ? row.day : acc),
    null,
  );
  return {
    base: windowOf(BASE_FROM, BASE_TO),
    recent: windowOf(RECENT_FROM, TODAY),
    lastEvidence: lastShifted ? addDays(lastShifted, -shift) : null,
    sinceLast: lastShifted ? daysBetween(lastShifted, TODAY) : null,
    performance: result.performance.value,
    index: result.index,
  };
}

/** Rewrite the bench working sets of the recent window (same ids, new load/reps). */
function withBenchSets(input, weight, reps) {
  return {
    ...input,
    sets: input.sets.map((set) =>
      set.exerciseId === "bench" && dayKeyAt(set.timestamp) >= RECENT_FROM
        ? { ...set, weight, reps }
        : set,
    ),
  };
}

function duplicateEverything(input) {
  return {
    ...input,
    sets: [...input.sets, ...input.sets.map((set) => ({ ...set }))],
    sessions: [
      ...input.sessions,
      ...input.sessions.map((session) => ({ ...session })),
      ...input.sessions.map((session) => ({
        ...session,
        id: `${session.id}-copy`,
      })),
    ],
  };
}

function manualFixture(entries, { exercises = BASE_FIXTURE, goals = [] } = {}) {
  const sets = [];
  const sessions = [];
  for (const entry of entries) {
    const daySets = [];
    let minute = entry.minute ?? 600;
    for (const work of entry.work) {
      for (let k = 0; k < work.sets; k += 1) {
        daySets.push({
          id: `${entry.day}-${work.id}-${k}`,
          exerciseId: work.id,
          dayId: `day-${entry.day}`,
          timestamp: instantAt(entry.day, minute),
          weight: work.weight ?? null,
          reps: work.reps ?? null,
        });
        minute += 2;
      }
      minute += 5;
    }
    sets.push(...daySets);
    sessions.push({
      id: `sess-${entry.day}-${daySets[0].id}`,
      dayId: `day-${entry.day}`,
      startedAt: daySets[0].timestamp,
      completedAt: instantAt(entry.day, 720),
      setIds: daySets.map((set) => set.id),
    });
  }
  return { sets, sessions, goals, exercises };
}

// ─────────────────────────────────────────────────────────────────────────────
// Scenarios
// ─────────────────────────────────────────────────────────────────────────────

const baseline = () => buildFixture({ week: benchSquat() });

/**
 * 40 days without logging and a gradual return. Fourteen weeks of history from
 * 2026-07-06 make both 28-day windows have data at every as-of date of the
 * replay; the last pre-pause session is 2026-10-09, the gap runs 2026-10-10 →
 * 2026-11-18, and the return is one lighter session on 2026-11-19 and a second
 * one back at the old load on 2026-11-21.
 */
function fortyDayPauseFixture() {
  const week = {
    0: [item("bench", 3, { weight: 60, reps: 8 }, { weight: 60, reps: 8 })],
    1: [item("squat", 3, { weight: 100, reps: 10 }, { weight: 100, reps: 10 })],
    3: [item("bench", 3, { weight: 60, reps: 8 }, { weight: 60, reps: 8 })],
    4: [item("squat", 3, { weight: 100, reps: 10 }, { weight: 100, reps: 10 })],
  };
  const history = buildFixture({
    week,
    weeks: 14,
    start: "2026-07-06",
    from: "2026-07-06",
    goals: [{ from: "2026-07-01", daysPerWeek: 4, setsPerWeek: 12 }],
  });
  const first = addSession(
    history,
    "2026-11-19",
    [
      { id: "bench", sets: 3, weight: 55, reps: 8 },
      { id: "squat", sets: 3, weight: 90, reps: 10 },
    ],
    600,
  );
  return addSession(
    first,
    "2026-11-21",
    [
      { id: "bench", sets: 3, weight: 60, reps: 8 },
      { id: "squat", sets: 3, weight: 100, reps: 10 },
    ],
    600,
  );
}

/**
 * The same sessions and sets throughout; only the goal changes, on 2026-11-09.
 * Twenty weeks from 2026-07-06 so a replay can start before the change with
 * both windows populated. The goal versions are the candidate contract: the
 * product stores a single `daysPerWeek` and no weekly set goal.
 */
function sameLogGoalFixture() {
  const week = {
    0: [item("bench", 3, { weight: 60, reps: 8 }, { weight: 60, reps: 8 })],
    1: [item("squat", 3, { weight: 100, reps: 10 }, { weight: 100, reps: 10 })],
    3: [item("bench", 3, { weight: 60, reps: 8 }, { weight: 60, reps: 8 })],
  };
  return buildFixture({
    week,
    weeks: 20,
    start: "2026-07-06",
    from: "2026-07-06",
    goals: [
      { from: "2026-07-01", daysPerWeek: 4, setsPerWeek: 16 },
      { from: "2026-11-09", daysPerWeek: 3, setsPerWeek: 9 },
    ],
  });
}

const SCENARIOS = [
  {
    id: "base",
    title: "Base: banca +2,5 kg × 8 y sentadilla +2 reps a 100 kg",
    build: baseline,
    expect: { p: 72.92, c: 100, v: 100, index: 83.75 },
    notes: "Caso canónico de la propuesta: P = 50 + 50 × 4,5833 % / 10 %.",
  },
  {
    id: "bench_2_5",
    title: "Solo banca +2,5 kg a 8 reps (sentadilla estable)",
    build: () =>
      buildFixture({
        week: benchSquat({
          squatBase: { weight: 100, reps: 10 },
          squatRecent: { weight: 100, reps: 10 },
        }),
      }),
    expect: { p: 60.42, c: 100, v: 100, index: 76.25 },
  },
  {
    id: "two_reps",
    title: "Dos reps extra a la misma carga (banca estable)",
    build: () =>
      buildFixture({
        week: benchSquat({
          benchRecent: { weight: 60, reps: 8 },
        }),
      }),
    expect: { p: 62.5, c: 100, v: 100, index: 77.5 },
  },
  {
    id: "sets_below",
    title: "3 → 5 series idénticas por debajo de la meta (24 series/semana)",
    build: () =>
      buildFixture({
        week: benchSquat({
          benchBase: { weight: 60, reps: 8 },
          benchRecent: { weight: 60, reps: 8 },
          squatBase: { weight: 100, reps: 10 },
          squatRecent: { weight: 100, reps: 10 },
          benchSets: 3,
          squatSets: 3,
        }),
        goals: [{ from: "2026-09-01", daysPerWeek: 4, setsPerWeek: 24 }],
      }),
    expect: { p: 50, c: 100, v: 50, index: 62.5 },
    notes: "Doce series semanales frente a una meta de 24: P y V quedan en 50.",
  },
  {
    id: "sets_below_3to5",
    title: "3 series en la base → 5 series idénticas recientes, por debajo de la meta",
    build: () => {
      const week = benchSquat({
        benchBase: { weight: 60, reps: 8 },
        benchRecent: { weight: 60, reps: 8 },
        squatBase: { weight: 100, reps: 10 },
        squatRecent: { weight: 100, reps: 10 },
      });
      week[0][0].baseSets = 3;
      week[0][0].recentSets = 5;
      week[1][0].baseSets = 3;
      week[1][0].recentSets = 5;
      week[3][0].baseSets = 3;
      week[3][0].recentSets = 5;
      week[4][0].baseSets = 3;
      week[4][0].recentSets = 5;
      return buildFixture({
        week,
        goals: [{ from: "2026-09-01", daysPerWeek: 4, setsPerWeek: 24 }],
      });
    },
    expect: { p: 50, c: 100, v: 83.33, index: 67.5 },
    notes:
      "P sigue en 50; V sube a 83,33 (20/24) y el índice +5 puntos: es volumen bajo la meta, no rendimiento.",
  },
  {
    id: "sets_above_same",
    title: "5 → 5 series idénticas por encima de la meta (12 series/semana)",
    build: () =>
      buildFixture({
        week: benchSquat({
          benchBase: { weight: 60, reps: 8 },
          benchRecent: { weight: 60, reps: 8 },
          squatBase: { weight: 100, reps: 10 },
          squatRecent: { weight: 100, reps: 10 },
          benchSets: 5,
          squatSets: 5,
        }),
        goals: [{ from: "2026-09-01", daysPerWeek: 4, setsPerWeek: 12 }],
      }),
    expect: { p: 50, c: 100, v: 100, index: 70 },
  },
  {
    id: "sets_above_change",
    title: "3 → 5 series idénticas por encima de la meta (12 series/semana)",
    build: () => {
      const week = benchSquat({
        benchBase: { weight: 60, reps: 8 },
        benchRecent: { weight: 60, reps: 8 },
        squatBase: { weight: 100, reps: 10 },
        squatRecent: { weight: 100, reps: 10 },
      });
      week[0][0].baseSets = 3;
      week[0][0].recentSets = 5;
      week[1][0].baseSets = 3;
      week[1][0].recentSets = 5;
      week[3][0].baseSets = 3;
      week[3][0].recentSets = 5;
      week[4][0].baseSets = 3;
      week[4][0].recentSets = 5;
      return buildFixture({
        week,
        goals: [{ from: "2026-09-01", daysPerWeek: 4, setsPerWeek: 12 }],
      });
    },
    expect: { p: 50, c: 100, v: 100, index: 70 },
    notes: "Mismo índice que 5 → 5: 0,00 puntos. La meta ya estaba saturada.",
  },
  {
    id: "double_session",
    title: "Dos sesiones el mismo día (segunda con series nuevas idénticas)",
    build: () => {
      const input = buildFixture({
        week: benchSquat(),
        goals: [{ from: "2026-09-01", daysPerWeek: 4, setsPerWeek: 20 }],
      });
      return addSession(input, "2026-11-19", [
        { id: "bench", sets: 4, weight: 62.5, reps: 8 },
      ]);
    },
    expect: { p: 72.92, c: 100, v: 85, index: 81.5 },
    notes:
      "C sigue en 100 (un día cuenta una vez); V sube de 80 a 85 una sola vez por las 4 series nuevas.",
  },
  {
    id: "pause_week",
    title: "Semana de pausa dentro de la ventana reciente",
    build: () => withoutDays(baseline(), "2026-11-02", "2026-11-08"),
    expect: { p: 72.92, c: 75, v: 75, index: 73.75 },
  },
  {
    id: "return_28",
    title: "Vuelta tras 28 días: una sola sesión hoy",
    build: () => {
      const input = buildFixture({ week: benchSquat() });
      const trimmed = withoutDays(input, RECENT_FROM, addDays(TODAY, -1));
      return addSession(
        trimmed,
        TODAY,
        [
          { id: "bench", sets: 4, weight: 62.5, reps: 8 },
          { id: "squat", sets: 4, weight: 100, reps: 12 },
        ],
        600,
      );
    },
    expect: { p: null, c: 6.25, v: 12.5, index: null },
    notes: "Un día no alcanza el mínimo de 2 por ventana: P queda en hueco.",
  },
  {
    id: "return_56",
    title: "Vuelta tras 56 días: sin registros en la ventana reciente",
    build: () => {
      const input = buildFixture({ week: benchSquat() });
      return withoutDays(input, RECENT_FROM, TODAY);
    },
    expect: { p: null, c: 0, v: 0, index: null },
    notes:
      "C y V son 0 porque hay meta y no registros; P es hueco, no cero: no hay evidencia comparable.",
  },
  {
    id: "pause_40_return",
    title: "40 días sin registrar y vuelta gradual (2026-11-19 y 2026-11-21)",
    build: fortyDayPauseFixture,
    expect: { p: 27.08, c: 12.5, v: 25, index: 23.13 },
    notes:
      "La vuelta es más ligera que la base (55 y 60 kg de banca; 90 y 100 de sentadilla): P lee −4,17 % y −5 % frente a un historial previo a la pausa, y C/V solo cuentan dos días. El total vuelve a publicarse, pero a 23,13, no cerca de los 70 de antes.",
  },
  {
    id: "goal_change",
    title: "Meta modificada a mitad de la ventana (4/16 → 5/24 desde 2026-11-09)",
    build: () => {
      const input = baseline();
      return {
        ...input,
        goals: [
          { from: "2026-09-01", daysPerWeek: 4, setsPerWeek: 16 },
          { from: "2026-11-09", daysPerWeek: 5, setsPerWeek: 24 },
        ],
      };
    },
    expect: { p: 72.92, c: 88.89, v: 80, index: 77.97 },
    notes: "Los bloques anteriores a la fecha conservan su meta; el cambio rige desde el bloque siguiente.",
  },
  {
    id: "late_move",
    title: "Entrenamiento tardío movido de 2026-11-19 a 2026-10-20 con los mismos IDs",
    build: () => moveSession(baseline(), "2026-11-19", "2026-10-20"),
    expect: { p: 72.92, c: 93.75, v: 93.75, index: 81.25 },
    notes:
      "El total de series no cambia; la ventana reciente pierde 4 series y un día, la base gana el mismo registro.",
  },
  {
    id: "dedupe",
    title: "Desduplicación: series y sesiones repetidas con el mismo ID",
    build: () => duplicateEverything(baseline()),
    expect: { p: 72.92, c: 100, v: 100, index: 83.75 },
  },
  {
    id: "midnight_local",
    title: "Día local cerca de medianoche (23:30 en UTC−5)",
    build: () => {
      const days = [
        "2026-10-24",
        "2026-10-25",
        "2026-11-05",
        "2026-11-12",
      ];
      return manualFixture(
        days.map((day) => ({
          day,
          minute: 23 * 60 + 30,
          work: [
            { id: "bench", sets: 4, weight: 60, reps: 8 },
            { id: "squat", sets: 4, weight: 100, reps: 10 },
          ],
        })),
      );
    },
    expect: { p: 50, c: null, v: null, index: null },
    notes:
      "Con la zona local, 2026-10-25 23:30 sigue en la base. Si se recorta el ISO en UTC cae en 2026-10-26 y la base se queda con un solo día: P pasa a hueco.",
  },
  {
    id: "body_modes",
    title: "Peso corporal, lastre y asistencia (con masa corporal constante de 80 kg)",
    build: () => {
      const week = {
        0: [
          item("pullup", 4, { reps: 10 }, { reps: 12 }),
          item("assisted", 4, { reps: 10, assistanceKg: 30 }, { reps: 10, assistanceKg: 20 }),
          item("bench", 4, { weight: 60, reps: 8 }, { weight: 60, reps: 8 }),
        ],
        1: [item("dip", 4, { weight: 10, reps: 8 }, { weight: 12.5, reps: 8 })],
        3: [
          item("pullup", 4, { reps: 10 }, { reps: 12 }),
          item("assisted", 4, { reps: 10, assistanceKg: 30 }, { reps: 10, assistanceKg: 20 }),
          item("bench", 4, { weight: 60, reps: 8 }, { weight: 60, reps: 8 }),
        ],
        4: [item("dip", 4, { weight: 10, reps: 8 }, { weight: 12.5, reps: 8 })],
      };
      const input = buildFixture({ week, exercises: BASE_FIXTURE });
      return withBodyMass(input, () => 80);
    },
    expect: { p: 78.47, c: 100, v: 100, index: 87.08 },
    notes:
      "Dominadas y asistencia se topan a +10 %; el lastre de fondos suma solo +2,78 % porque se compara la carga efectiva (80 + 10 → 80 + 12,5). La banca estable aporta 0.",
  },
  {
    id: "lastre_no_mass",
    title: "Fondos con lastre +10 → +12,5 kg sin masa corporal registrada",
    build: () => {
      const week = {
        0: [
          item("dip", 4, { weight: 10, reps: 8 }, { weight: 12.5, reps: 8 }),
          item("bench", 4, { weight: 60, reps: 8 }, { weight: 60, reps: 8 }),
        ],
        1: [item("squat", 4, { weight: 100, reps: 10 }, { weight: 100, reps: 10 })],
        3: [
          item("dip", 4, { weight: 10, reps: 8 }, { weight: 12.5, reps: 8 }),
          item("bench", 4, { weight: 60, reps: 8 }, { weight: 60, reps: 8 }),
        ],
        4: [item("squat", 4, { weight: 100, reps: 10 }, { weight: 100, reps: 10 })],
      };
      return buildFixture({ week, exercises: BASE_FIXTURE });
    },
    expect: { p: 66.67, c: 100, v: 100, index: 80 },
    notes:
      "Sin masa corporal, el arnés compara el lastre añadido (+25 %, topado a +10) y lo marca como supuesto; con masa conocida el mismo cambio puntuaba +2,78 %. Banca y sentadilla estables diluyen la media a un tercio.",
  },
  {
    id: "body_mass_change",
    title: "Peso corporal cambia 78 → 82 kg con dominadas 10 → 12",
    build: () => {
      const week = {
        0: [
          item("pullup", 4, { reps: 10 }, { reps: 12 }),
          item("bench", 4, { weight: 60, reps: 8 }, { weight: 60, reps: 8 }),
        ],
        1: [item("squat", 4, { weight: 100, reps: 10 }, { weight: 100, reps: 10 })],
        3: [
          item("pullup", 4, { reps: 10 }, { reps: 12 }),
          item("bench", 4, { weight: 60, reps: 8 }, { weight: 60, reps: 8 }),
        ],
        4: [item("squat", 4, { weight: 100, reps: 10 }, { weight: 100, reps: 10 })],
      };
      const input = buildFixture({ week, exercises: BASE_FIXTURE });
      return withBodyMass(input, (day) => (day < RECENT_FROM ? 78 : 82));
    },
    expect: { p: 50, c: 100, v: 100, index: 70 },
    notes:
      "Dominadas se excluye con motivo: +5,1 % de masa cambia el cuerpo que hace las reps. P queda con banca y sentadilla estables.",
  },
  {
    id: "no_common_anchor",
    title: "Progreso real sin ancla: banca 60 kg × 8 → 62,5 kg × 7",
    build: () =>
      buildFixture({
        week: benchSquat({
          benchBase: { weight: 60, reps: 8 },
          benchRecent: { weight: 62.5, reps: 7 },
          squatBase: { weight: 100, reps: 10 },
          squatRecent: { weight: 100, reps: 10 },
        }),
      }),
    expect: { p: null, c: 100, v: 100, index: null },
    notes:
      "No hay reps comunes ni carga común: la banca queda fuera y, con la sentadilla estable, P no alcanza 2 ejercicios. Es el patrón de doble progresión más habitual y el índice no lo ve.",
  },
  {
    id: "goal_lowered_before",
    title: "Meta antigua 4 días/16 series con 3 días/9 series registrados",
    build: () => {
      const week = {
        0: [item("bench", 3, { weight: 60, reps: 8 }, { weight: 60, reps: 8 })],
        1: [item("squat", 3, { weight: 100, reps: 10 }, { weight: 100, reps: 10 })],
        3: [item("bench", 3, { weight: 60, reps: 8 }, { weight: 60, reps: 8 })],
      };
      return buildFixture({
        week,
        goals: [{ from: "2026-09-01", daysPerWeek: 4, setsPerWeek: 16 }],
      });
    },
    expect: { p: 50, c: 75, v: 56.25, index: 57.19 },
  },
  {
    id: "goal_lowered",
    title: "La misma persona rebaja la meta a 3 días/9 series",
    build: () => {
      const week = {
        0: [item("bench", 3, { weight: 60, reps: 8 }, { weight: 60, reps: 8 })],
        1: [item("squat", 3, { weight: 100, reps: 10 }, { weight: 100, reps: 10 })],
        3: [item("bench", 3, { weight: 60, reps: 8 }, { weight: 60, reps: 8 })],
      };
      return buildFixture({
        week,
        goals: [{ from: "2026-09-01", daysPerWeek: 3, setsPerWeek: 9 }],
      });
    },
    expect: { p: 50, c: 100, v: 100, index: 70 },
    notes:
      "Sin cambiar una serie, bajar la meta sube el índice de 57,19 a 70 (+12,81). El número mide cumplimiento relativo a la meta, no entrenamiento absoluto.",
  },
  {
    id: "goal_lowered_versioned",
    title: "La meta baja con fecha de vigencia (4/16 → 3/9 desde 2026-11-02)",
    build: () => {
      const week = {
        0: [item("bench", 3, { weight: 60, reps: 8 }, { weight: 60, reps: 8 })],
        1: [item("squat", 3, { weight: 100, reps: 10 }, { weight: 100, reps: 10 })],
        3: [item("bench", 3, { weight: 60, reps: 8 }, { weight: 60, reps: 8 })],
      };
      return buildFixture({
        week,
        goals: [
          { from: "2026-09-01", daysPerWeek: 4, setsPerWeek: 16 },
          { from: "2026-11-02", daysPerWeek: 3, setsPerWeek: 9 },
        ],
      });
    },
    expect: { p: 50, c: 92.31, v: 83.72, index: 65.635 },
    notes:
      "El primer bloque de la ventana conserva 4/16 y los tres siguientes usan 3/9: el índice queda en 65,64, entre 57,19 (meta vieja) y 70,00 (meta nueva aplicada a todo).",
  },
  {
    id: "goal_change_same_log",
    title: "Cambio de meta con las mismas sesiones y series (4/16 → 3/9 desde 2026-11-09)",
    build: sameLogGoalFixture,
    expect: { p: 50, c: 85.71, v: 72, index: 62.23 },
    notes:
      "El registro no cambia: 180 series de trabajo y 60 sesiones en las dos versiones. Solo cambia la meta, y el total sube de 57,19 a 62,23 sin una repetición más.",
  },
  {
    id: "partial_2days",
    title: "Cobertura parcial: banca solo 2 días recientes (mínimo)",
    build: () => {
      const week = {
        0: [
          item("bench", 4, { weight: 60, reps: 8 }, { weight: 62.5, reps: 8 }),
          item("row", 4, { weight: 70, reps: 10 }, { weight: 70, reps: 10 }),
        ],
        1: [item("squat", 4, { weight: 100, reps: 10 }, { weight: 100, reps: 12 })],
        3: [
          item("bench", 4, { weight: 60, reps: 8 }, { weight: 62.5, reps: 8 }),
          item("row", 4, { weight: 70, reps: 10 }, { weight: 70, reps: 10 }),
        ],
        4: [item("squat", 4, { weight: 100, reps: 10 }, { weight: 100, reps: 12 })],
      };
      const input = buildFixture({ week });
      return withoutExerciseOnRecentDays(input, "bench", [
        "2026-11-16",
        "2026-11-19",
      ]);
    },
    expect: { p: 65.28, c: 100, v: 75, index: 75.42 },
  },
  {
    id: "partial_1day",
    title: "Cobertura parcial: banca solo 1 día reciente (excluida)",
    build: () => {
      const week = {
        0: [
          item("bench", 4, { weight: 60, reps: 8 }, { weight: 62.5, reps: 8 }),
          item("row", 4, { weight: 70, reps: 10 }, { weight: 70, reps: 10 }),
        ],
        1: [item("squat", 4, { weight: 100, reps: 10 }, { weight: 100, reps: 12 })],
        3: [
          item("bench", 4, { weight: 60, reps: 8 }, { weight: 62.5, reps: 8 }),
          item("row", 4, { weight: 70, reps: 10 }, { weight: 70, reps: 10 }),
        ],
        4: [item("squat", 4, { weight: 100, reps: 10 }, { weight: 100, reps: 12 })],
      };
      const input = buildFixture({ week });
      return withoutExerciseOnRecentDays(input, "bench", ["2026-11-19"]);
    },
    expect: { p: 62.5, c: 100, v: 70.83, index: 73.12 },
    notes:
      "P se calcula con sentadilla (+5 %) y remo (0 %); la banca queda listada como excluida.",
  },
  {
    id: "no_goal",
    title: "Ausencia de objetivo: sin plan de días ni de series",
    build: () => ({ ...baseline(), goals: [] }),
    expect: { p: 72.92, c: null, v: null, index: null },
    notes: "P sigue disponible; C y V quedan sin base y no se publica un total incompleto.",
  },
  {
    id: "extreme",
    title: "Caso extremo: +50 % en banca y sentadilla",
    build: () =>
      buildFixture({
        week: benchSquat({
          benchRecent: { weight: 90, reps: 8 },
          squatRecent: { weight: 150, reps: 10 },
        }),
      }),
    expect: { p: 100, c: 100, v: 100, index: 100 },
    notes: "Cada delta se topa a +10 %: P llega a 100, no a 300.",
  },
  {
    id: "timed",
    title: "Plancha 40 → 46 s junto a banca y sentadilla",
    build: () => {
      const week = benchSquat();
      week[4] = [
        item("squat", 4, { weight: 100, reps: 10 }, { weight: 100, reps: 12 }),
        item("plank", 2, { durationSec: 40 }, { durationSec: 46 }),
      ];
      return buildFixture({ week });
    },
    expect: { p: 72.92, c: 100, v: 100, index: 83.75 },
    notes: "La plancha se informa como +15 % descriptivo y no altera P.",
  },
  {
    id: "effort",
    title: "Mismo trabajo con esfuerzo D en la base y F en la reciente",
    build: () =>
      buildFixture({
        week: benchSquat({
          benchRecent: { weight: 60, reps: 8, effort: "F" },
          benchBase: { weight: 60, reps: 8, effort: "D" },
          squatRecent: { weight: 100, reps: 10, effort: "F" },
          squatBase: { weight: 100, reps: 10, effort: "D" },
        }),
      }),
    expect: { p: 50, c: 100, v: 100, index: 70 },
    notes: "Buscar el fallo sin mover carga ni reps no sube P, V ni el índice.",
  },
  {
    id: "one_exercise",
    title: "Un solo ejercicio comparable",
    build: () =>
      buildFixture({
        week: { 0: [item("bench", 4, { weight: 60, reps: 8 }, { weight: 62.5, reps: 8 })] },
        goals: [{ from: "2026-09-01", daysPerWeek: 4, setsPerWeek: 4 }],
      }),
    expect: { p: null, c: 25, v: 100, index: null },
    notes:
      "El ejercicio tiene 4 días por ventana, pero el agregado exige 2 ejercicios: P queda en hueco y se muestra el detalle.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Runner
// ─────────────────────────────────────────────────────────────────────────────

function matches(actual, expected) {
  if (expected === null) return actual === null;
  if (actual === null || actual === undefined) return false;
  return Math.abs(actual - expected) <= 0.005;
}

function run() {
  console.log("TrainingLab · simulación del índice de evolución 60/25/15");
  console.log(`Hoy: ${TODAY} · ventana reciente ${RECENT_FROM} → ${TODAY}`);
  console.log(`Base: ${BASE_FROM} → ${BASE_TO} · zona fija UTC−5`);
  console.log("");

  let failures = 0;
  const summary = [];
  const results = new Map();
  const extraChecks = [];
  const check = (id, ok, detail) => {
    if (!ok) failures += 1;
    extraChecks.push({ id, ok, detail });
  };

  for (const scenario of SCENARIOS) {
    const input = scenario.build();
    const result = evaluateIndex(input);
    results.set(scenario.id, { input, result });

    const p = result.performance.value;
    const c = result.continuity;
    const v = result.volume;
    const index = result.index;
    const ok =
      matches(p, scenario.expect.p) &&
      matches(c, scenario.expect.c) &&
      matches(v, scenario.expect.v) &&
      matches(index, scenario.expect.index);
    if (!ok) failures += 1;

    summary.push({
      id: scenario.id,
      title: scenario.title,
      p,
      c,
      v,
      index,
      expected: scenario.expect,
      ok,
    });

    console.log(`■ ${scenario.id} · ${scenario.title}`);
    console.log(
      `  P ${show(p)} · C ${show(c)} · V ${show(v)} · I ${show(index)}  ${
        ok ? "OK" : "FALLA"
      }`,
    );
    for (const detail of result.performance.details) {
      if (detail.status === "scored") {
        console.log(
          `  · ${detail.label} [${detail.anchor}] días ${detail.baseDays}/${detail.recentDays} · ${round(
            detail.baseMedian,
            2,
          )} → ${round(detail.recentMedian, 2)} · Δ ${pct(detail.delta)} → topado ${pct(
            detail.capped,
          )}${detail.effective ? ` · ${detail.effective}` : ""}`,
        );
      } else if (detail.status === "excluded") {
        console.log(`  · ${detail.label} EXCLUIDO: ${detail.reason}`);
      } else {
        console.log(
          `  · ${detail.label} DESCRIPTIVO: ${detail.baseBest} → ${detail.recentBest} (${pct(
            detail.delta,
          )}) · ${detail.reason}`,
        );
      }
    }
    if (result.performance.reason) {
      console.log(`  · P: ${result.performance.reason}`);
    }
    if (scenario.notes) console.log(`  ${scenario.notes}`);
    if (!ok) {
      console.log(
        `  Esperado: P ${show(scenario.expect.p)} · C ${show(
          scenario.expect.c,
        )} · V ${show(scenario.expect.v)} · I ${show(scenario.expect.index)}`,
      );
    }
    console.log("");
  }

  // Midnight: same fixture read in UTC instead of the local zone.
  const midnight = results.get("midnight_local");
  const utc = evaluateIndex(midnight.input, { offsetMinutes: 0 });
  console.log("■ midnight_utc · la misma noche leída recortando el ISO en UTC");
  console.log(
    `  P ${show(utc.performance.value)} (local ${show(
      midnight.result.performance.value,
    )}) · ${utc.performance.reason ?? "comparable"}  ${
      utc.performance.value === null && midnight.result.performance.value !== null
        ? "OK"
        : "FALLA"
    }`,
  );
  if (!(utc.performance.value === null && midnight.result.performance.value !== null)) {
    failures += 1;
  }
  console.log("");

  // Goal lowered with an effective date: same log, three readings.
  console.log("Meta con fecha de vigencia · mismo registro, tres lecturas");
  const loweredInput = results.get("goal_lowered_before").input;
  const loweredVersioned = results.get("goal_lowered_versioned");
  const asV1 = evaluateIndex({
    ...loweredInput,
    goals: [{ from: "2026-09-01", daysPerWeek: 4, setsPerWeek: 16 }],
  });
  const asV2 = evaluateIndex({
    ...loweredInput,
    goals: [{ from: "2026-09-01", daysPerWeek: 3, setsPerWeek: 9 }],
  });
  const goalShift = goalComparison(loweredVersioned.input.goals);
  console.log(
    `  meta v1 4/16 en todo el periodo: P ${show(asV1.performance.value)} · C ${show(
      asV1.continuity,
    )} · V ${show(asV1.volume)} · I ${show(asV1.index)}`,
  );
  console.log(
    `  meta v2 3/9 desde 2026-11-02: P ${show(
      loweredVersioned.result.performance.value,
    )} · C ${show(loweredVersioned.result.continuity)} · V ${show(
      loweredVersioned.result.volume,
    )} · I ${show(loweredVersioned.result.index)}`,
  );
  console.log(
    `  meta v2 3/9 en todo el periodo: P ${show(asV2.performance.value)} · C ${show(
      asV2.continuity,
    )} · V ${show(asV2.volume)} · I ${show(asV2.index)}`,
  );
  console.log(
    `  ventanas · base ${goalShift.base.join(" → ")} · reciente ${goalShift.recent.join(
      " → ",
    )} · ${goalShift.verdict}`,
  );
  check(
    "meta_p_igual",
    asV1.performance.value === 50 &&
      loweredVersioned.result.performance.value === 50 &&
      asV2.performance.value === 50,
    "el rendimiento (P) no cambia al cambiar la meta",
  );
  check(
    "meta_orden",
    asV1.index < loweredVersioned.result.index &&
      loweredVersioned.result.index < asV2.index,
    `${show(asV1.index)} < ${show(loweredVersioned.result.index)} < ${show(
      asV2.index,
    )}`,
  );
  check(
    "meta_cambio_marcado",
    goalShift.changed === true,
    goalShift.verdict,
  );
  console.log("");

  // Double progression: direct anchor vs Epley estimate.
  console.log("Doble progresión · ancla directa frente a 1RM estimado");
  const doubleProgressionInput = results.get("no_common_anchor").input;
  for (const [weight, reps] of [
    [62.5, 7],
    [67.5, 6],
    [70, 6],
  ]) {
    const variant = withBenchSets(doubleProgressionInput, weight, reps);
    const direct = evaluateIndex(variant);
    const fallback = evaluateWithOneRmFallback(variant);
    const bench = fallback.performance.details.find(
      (detail) => detail.key === "bench::",
    );
    const label = `60 kg × 8 → ${weight} kg × ${reps}`;
    console.log(
      `  ${label} · directo P ${show(
        direct.performance.value,
      )} (banca ${bench?.status === "estimated" || bench?.status === "not_comparable" ? "sin ancla" : "…"}) · e1RM ${
        show(bench?.baseEstimate)
      } kg (${bench?.baseSet ?? "—"}) → ${show(
        bench?.recentEstimate,
      )} kg (${bench?.recentSet ?? "—"}) · ${pct(
        bench?.delta ?? null,
      )} · umbral ${pct(bench?.granularity ?? null)} · ${
        bench?.status === "estimated"
          ? `mejora estimada, P ${show(fallback.performance.value)}`
          : "Sin comparación directa"
      }`,
    );
  }
  const dpNarrow = evaluateWithOneRmFallback(
    withBenchSets(doubleProgressionInput, 62.5, 7),
  );
  const dpNarrowBench = dpNarrow.performance.details.find(
    (detail) => detail.key === "bench::",
  );
  const dpClear = evaluateWithOneRmFallback(
    withBenchSets(doubleProgressionInput, 67.5, 6),
  );
  const dpClearBench = dpClear.performance.details.find(
    (detail) => detail.key === "bench::",
  );
  check(
    "doble_progresion_directa_falta",
    results.get("no_common_anchor").result.performance.value === null,
    "la fórmula directa no tiene ancla y deja P en hueco",
  );
  check(
    "doble_progresion_sin_comparacion",
    dpNarrowBench?.status === "not_comparable" &&
      dpNarrow.performance.value === null,
    "+1,43 % no supera el umbral de 2,63 % (una repetición): Sin comparación directa",
  );
  check(
    "doble_progresion_estimada",
    dpClearBench?.status === "estimated" &&
      matches(dpClear.performance.value, 66.45),
    "+6,58 % sí supera el umbral: mejora estimada, P 66,45, nunca récord",
  );
  check(
    "series_control",
    results.get("sets_above_change").result.performance.value === 50 &&
      results.get("sets_below_3to5").result.performance.value === 50,
    "3 → 5 series idénticas: P queda igual en ambas metas",
  );
  console.log("");

  // 40 days off and a gradual return: the same log read as of each date.
  console.log("Pausa de 40 días y vuelta gradual · la misma historia leída por fecha");
  const pauseInput = results.get("pause_40_return").input;
  const pauseDates = [
    "2026-10-09",
    "2026-10-25",
    "2026-11-01",
    "2026-11-02",
    "2026-11-05",
    "2026-11-15",
    "2026-11-19",
    "2026-11-21",
  ];
  const pauseReadings = pauseDates.map((day) => ({
    day,
    ...replayReading(pauseInput, day),
  }));
  console.log(
    "  fecha · P · C · V · índice · ejercicios comparables · días comparables · días desde el último registro",
  );
  for (const row of pauseReadings) {
    console.log(
      `  ${row.day} · ${show(row.result.performance.value)} · ${show(
        row.result.continuity,
      )} · ${show(row.result.volume)} · ${show(
        row.result.index,
      )} · ${row.scored} · ${row.comparableDays} · ${show(row.sinceLast)}`,
    );
  }
  const loggedDays = [
    ...new Set(collectRows(pauseInput).map((row) => row.day)),
  ].sort();
  let longestGap = 0;
  let gapStart = null;
  for (let i = 1; i < loggedDays.length; i += 1) {
    const gap = daysBetween(loggedDays[i - 1], loggedDays[i]) - 1;
    if (gap > longestGap) {
      longestGap = gap;
      gapStart = addDays(loggedDays[i - 1], 1);
    }
  }
  const beforePause = pauseReadings.find((row) => row.day === "2026-10-09");
  const duringPause = pauseReadings.find((row) => row.day === "2026-11-01");
  const afterCoverage = pauseReadings.find((row) => row.day === "2026-11-02");
  const emptyWindow = pauseReadings.find((row) => row.day === "2026-11-15");
  const firstReturn = pauseReadings.find((row) => row.day === "2026-11-19");
  const secondReturn = pauseReadings.find((row) => row.day === "2026-11-21");
  console.log(
    `  hueco real: ${longestGap} días sin una sola serie desde ${gapStart} · antes de la pausa el total era ${show(
      beforePause.result.index,
    )}`,
  );
  console.log(
    `  Ejemplo engañoso: el 2026-11-01 llevan ${duringPause.sinceLast} días sin registrar y el total sigue publicándose en ${show(
      duringPause.result.index,
    )} porque P (${show(
      duringPause.result.performance.value,
    )}) se calcula con series de hace más de tres semanas.`,
  );
  check(
    "pausa_40_sin_registro",
    longestGap === 40,
    `hueco de ${longestGap} días desde ${gapStart}`,
  );
  check(
    "pausa_40_p_helado",
    duringPause.result.performance.value === 50 && duringPause.sinceLast === 23,
    `P ${show(duringPause.result.performance.value)} con el último registro ${duringPause.sinceLast} días antes`,
  );
  check(
    "pausa_40_base_perdida",
    afterCoverage.result.performance.value === null &&
      afterCoverage.result.index === null &&
      emptyWindow.result.continuity === 0 &&
      emptyWindow.result.volume === 0,
    "sin 2 días por ejercicio P se va a hueco y no hay total; C y V pueden ser 0",
  );
  check(
    "pausa_40_total_vuelve",
    firstReturn.result.index === null &&
      secondReturn.result.index !== null &&
      matches(secondReturn.result.index, 23.13),
    `una sesión → sin total; dos sesiones → índice ${show(secondReturn.result.index)}`,
  );
  check(
    "pausa_40_vuelta_no_es_mejora",
    secondReturn.result.performance.value < 50 &&
      secondReturn.result.index < beforePause.result.index,
    `P ${show(secondReturn.result.performance.value)} e índice ${show(
      secondReturn.result.index,
    )} frente a ${show(beforePause.result.performance.value)} y ${show(
      beforePause.result.index,
    )} antes de la pausa`,
  );

  // Coverage: what is actually comparable inside each window at every date.
  console.log(
    "  cobertura · fecha · base ejercicios/días/último · reciente ejercicios/días/último · evidencia más reciente",
  );
  const pauseCoverage = pauseDates.map((day) => ({
    day,
    ...coverageOf(pauseInput, day),
  }));
  for (const row of pauseCoverage) {
    console.log(
      `  ${row.day} · ${row.base.exercises}/${row.base.days}/${row.base.last ?? "—"} · ${row.recent.exercises}/${row.recent.days}/${row.recent.last ?? "—"} · ${row.lastEvidence ?? "—"} (hace ${show(row.sinceLast)} días)`,
    );
  }
  const coverageDuring = pauseCoverage.find((row) => row.day === "2026-11-01");
  const coverageLost = pauseCoverage.find((row) => row.day === "2026-11-02");
  const coverageEmpty = pauseCoverage.find((row) => row.day === "2026-11-15");
  console.log(
    `  El 2026-11-01 P = ${show(coverageDuring.performance)} sigue apoyado en ${coverageDuring.recent.exercises} ejercicios y ${coverageDuring.recent.days} días; el día comparable más nuevo es el ${coverageDuring.recent.last}, hace ${coverageDuring.sinceLast} días.`,
  );
  check(
    "pausa_cobertura_por_ventana",
    coverageDuring.base.exercises === 2 &&
      coverageDuring.base.days >= 2 &&
      coverageDuring.recent.exercises === 2 &&
      coverageDuring.recent.days === 4 &&
      coverageDuring.recent.last === "2026-10-09" &&
      coverageDuring.sinceLast === 23,
    `base ${coverageDuring.base.exercises} ejercicios / ${coverageDuring.base.days} días hasta ${coverageDuring.base.last}; reciente ${coverageDuring.recent.exercises} / ${coverageDuring.recent.days} hasta ${coverageDuring.recent.last}`,
  );
  check(
    "pausa_cobertura_sin_base",
    coverageLost.recent.exercises === 1 &&
      coverageLost.recent.days === 2 &&
      coverageLost.index === null &&
      coverageEmpty.recent.exercises === 0 &&
      coverageEmpty.recent.days === 0 &&
      coverageEmpty.lastEvidence === "2026-10-09" &&
      coverageEmpty.sinceLast === 37,
    `11-02: ${coverageLost.recent.exercises} ejercicio / ${coverageLost.recent.days} días; 11-15: ${coverageEmpty.recent.exercises} / ${coverageEmpty.recent.days} y última evidencia ${coverageEmpty.lastEvidence}`,
  );

  // Two sessions on the same day add work, never a second day of evidence.
  const duplicateReturn = addSession(
    pauseInput,
    "2026-11-21",
    [
      { id: "bench", sets: 3, weight: 60, reps: 8 },
      { id: "squat", sets: 3, weight: 100, reps: 10 },
    ],
    1140,
  );
  const singleDayCoverage = coverageOf(pauseInput, "2026-11-21");
  const doubleDayCoverage = coverageOf(duplicateReturn, "2026-11-21");
  console.log(
    `  dos sesiones el 2026-11-21 · ${pauseInput.sessions.length} → ${duplicateReturn.sessions.length} sesiones y ${pauseInput.sets.length} → ${duplicateReturn.sets.length} series · días comparables ${singleDayCoverage.recent.days} → ${doubleDayCoverage.recent.days} · ejercicios ${singleDayCoverage.recent.exercises} → ${doubleDayCoverage.recent.exercises}`,
  );
  check(
    "pausa_mismo_dia_un_solo_dia",
    duplicateReturn.sessions.length === pauseInput.sessions.length + 1 &&
      duplicateReturn.sets.length === pauseInput.sets.length + 6 &&
      doubleDayCoverage.recent.days === singleDayCoverage.recent.days &&
      doubleDayCoverage.recent.exercises === singleDayCoverage.recent.exercises,
    `+6 series y +1 sesión el mismo día: los días comparables siguen en ${doubleDayCoverage.recent.days}`,
  );
  console.log("");

  // Goal change on an unchanged log: the same sessions, read by date.
  console.log("Cambio de meta con las mismas sesiones y series · lectura por fecha");
  const goalSameInput = results.get("goal_change_same_log").input;
  const goalV1 = evaluateIndex({
    ...goalSameInput,
    goals: [{ from: "2026-07-01", daysPerWeek: 4, setsPerWeek: 16 }],
  });
  const goalV2 = results.get("goal_change_same_log").result;
  console.log(
    `  mismo registro en las dos lecturas: ${goalSameInput.sets.length} series · ${goalSameInput.sessions.length} sesiones`,
  );
  console.log(
    `  meta 4/16 en todo el periodo: P ${show(goalV1.performance.value)} · C ${show(
      goalV1.continuity,
    )} · V ${show(goalV1.volume)} · I ${show(goalV1.index)}`,
  );
  console.log(
    `  meta 4/16 → 3/9 desde 2026-11-09: P ${show(goalV2.performance.value)} · C ${show(
      goalV2.continuity,
    )} · V ${show(goalV2.volume)} · I ${show(goalV2.index)}`,
  );
  const goalDates = [
    "2026-10-25",
    "2026-11-08",
    "2026-11-09",
    "2026-11-15",
    "2026-11-22",
  ];
  const goalReadings = goalDates.map((day) => ({
    day,
    ...replayReading(goalSameInput, day),
  }));
  console.log(
    "  fecha · P · C · V · índice · ejercicios comparables · días comparables · meta base / reciente · ¿comparable?",
  );
  for (const row of goalReadings) {
    console.log(
      `  ${row.day} · ${show(row.result.performance.value)} · ${show(
        row.result.continuity,
      )} · ${show(row.result.volume)} · ${show(row.result.index)} · ${
        row.scored
      } · ${row.comparableDays} · ${row.goals.base.join(" → ")} / ${row.goals.recent.join(
        " → ",
      )} · ${row.goals.changed ? "no" : "sí"}`,
    );
  }
  const goalBefore = goalReadings.find((row) => row.day === "2026-11-08");
  const goalOn = goalReadings.find((row) => row.day === "2026-11-09");
  const goalAfter = goalReadings.find((row) => row.day === "2026-11-15");
  const goalNow = goalReadings.find((row) => row.day === "2026-11-22");
  console.log(
    `  La meta rige desde 2026-11-09, pero un bloque se juzga con la meta vigente al inicio del bloque: el 11-09 los cuatro bloques siguen en 4/16 y el índice no se mueve (${show(
      goalOn.result.index,
    )}). El primer bloque que empieza después del cambio entra el 2026-11-15 (${show(
      goalAfter.result.index,
    )}).`,
  );
  check(
    "meta_mismo_registro",
    goalV1.rows.length === goalV2.rows.length &&
      goalV1.rows.every((row, index) => row.id === goalV2.rows[index]?.id),
    `mismas ${goalV1.rows.length} series de trabajo y ${goalSameInput.sessions.length} sesiones en las dos lecturas`,
  );
  check(
    "meta_solo_suben_c_v",
    goalV1.performance.value === goalV2.performance.value &&
      goalV2.continuity > goalV1.continuity &&
      goalV2.volume > goalV1.volume &&
      goalV2.index > goalV1.index,
    `P ${show(goalV2.performance.value)} igual; C ${show(
      goalV1.continuity,
    )} → ${show(goalV2.continuity)}; V ${show(goalV1.volume)} → ${show(
      goalV2.volume,
    )}`,
  );
  check(
    "meta_replay_p_constante",
    goalReadings.every((row) => row.result.performance.value === 50),
    "P = 50 en las cinco fechas: el registro no cambia",
  );
  check(
    "meta_bloque_anclado",
    matches(goalOn.result.index, goalBefore.result.index),
    `el índice no se mueve el día del cambio (${show(
      goalBefore.result.index,
    )} → ${show(goalOn.result.index)})`,
  );
  check(
    "meta_replay_total_sube",
    goalAfter.result.index > goalBefore.result.index &&
      goalNow.result.index > goalAfter.result.index,
    `${show(goalBefore.result.index)} → ${show(
      goalAfter.result.index,
    )} → ${show(goalNow.result.index)} sin tocar el registro`,
  );
  check(
    "meta_comparable_marcada",
    goalBefore.goals.changed === false && goalNow.goals.changed === true,
    "antes del cambio las dos ventanas comparten 4/16; después, base 4/16 y reciente 4/16 → 3/9",
  );
  console.log("");

  // Goal changed mid-week: the warning arrives before the number moves.
  console.log("Meta cambiada a mitad de semana · el aviso llega antes que la cifra");
  const midweekInput = {
    ...goalSameInput,
    goals: [
      { from: "2026-07-01", daysPerWeek: 4, setsPerWeek: 16 },
      { from: "2026-11-11", daysPerWeek: 3, setsPerWeek: 9 },
    ],
  };
  const midweekDates = [
    "2026-11-10",
    "2026-11-11",
    "2026-11-12",
    "2026-11-16",
    "2026-11-17",
  ];
  const midweekReadings = midweekDates.map((day) => ({
    day,
    ...replayReading(midweekInput, day),
  }));
  console.log(
    "  fecha · P · C · V · índice · meta base / reciente · ¿comparable? · metas de los cuatro bloques",
  );
  for (const row of midweekReadings) {
    const blocks = row.result.blocks
      .map((block) => `${block.from.slice(5)} ${block.targetDays}/${block.targetSets}`)
      .join(" · ");
    console.log(
      `  ${row.day} · ${show(row.result.performance.value)} · ${show(
        row.result.continuity,
      )} · ${show(row.result.volume)} · ${show(row.result.index)} · ${row.goals.base.join(
        " → ",
      )} / ${row.goals.recent.join(" → ")} · ${
        row.goals.changed ? "no" : "sí"
      } · ${blocks}`,
    );
  }
  const midweekBefore = midweekReadings.find((row) => row.day === "2026-11-10");
  const midweekOn = midweekReadings.find((row) => row.day === "2026-11-11");
  const midweekNext = midweekReadings.find((row) => row.day === "2026-11-12");
  const midweekLater = midweekReadings.find((row) => row.day === "2026-11-17");
  check(
    "meta_midweek_aviso",
    midweekBefore.goals.changed === false &&
      midweekOn.goals.changed === true &&
      midweekNext.goals.changed === true,
    `11-10 comparable; 11-11 y 11-12 marcadas como no comparables`,
  );
  check(
    "meta_midweek_cifra_igual",
    matches(midweekBefore.result.index, midweekOn.result.index) &&
      matches(midweekOn.result.index, midweekNext.result.index) &&
      midweekOn.result.performance.value === 50,
    `índice ${show(midweekBefore.result.index)} en 11-10, 11-11 y 11-12 mientras la meta ya cambió`,
  );
  check(
    "meta_midweek_bloques",
    midweekOn.result.blocks.every(
      (block) => block.targetDays === 4 && block.targetSets === 16,
    ) &&
      midweekLater.result.blocks[3].targetDays === 3 &&
      midweekLater.result.blocks[3].targetSets === 9 &&
      midweekLater.result.index > midweekOn.result.index,
    `11-11: cuatro bloques en 4/16; 11-17: el último bloque arranca en 3/9 y el índice sube a ${show(
      midweekLater.result.index,
    )}`,
  );
  console.log(
    `  La meta rige desde el 2026-11-11; el índice no se mueve hasta el 2026-11-17 porque el bloque que cubre los últimos siete días empieza seis días antes de la fecha leída (11-10 el 11-16, 11-11 el 11-17) y se juzga con la meta vigente al inicio.`,
  );
  console.log("");

  // Contrast with comparable pairs.
  console.log("Contraste · pares comparables (alternativa A del informe previo)");
  for (const id of ["base", "partial_1day", "body_modes", "timed"]) {
    const entry = results.get(id);
    const pairs = evaluateComparablePairs(entry.input);
    console.log(
      `■ ${id}: 60/25/15 → P ${show(
        entry.result.performance.value,
      )} · I ${show(entry.result.index)} | pares → ${show(pairs.value)}`,
    );
    if (pairs.reason) console.log(`  ${pairs.reason}`);
    if (pairs.contributions?.length) {
      for (const row of pairs.contributions) {
        console.log(
          `  · ${row.exerciseId}: Δ ${pct(row.delta)} → ${pct(
            row.capped,
          )}, peso ${row.weight}, días ${row.baseDays}/${row.recentDays}${
            row.effortBonus ? " (+0,5 pp por esfuerzo)" : ""
          }`,
        );
      }
    }
  }
  console.log("");

  // Component sensitivity: the 60/25/15 weights with the same data behind them.
  console.log("Sensibilidad de los pesos (P, C, V → índice)");
  const grid = [
    [50, 100, 100],
    [75, 100, 100],
    [100, 100, 100],
    [100, 50, 100],
    [100, 100, 50],
    [100, 0, 0],
    [0, 0, 0],
  ];
  for (const [p, c, v] of grid) {
    console.log(
      `  P ${p} · C ${c} · V ${v} → I ${round(0.6 * p + 0.25 * c + 0.15 * v, 2)}`,
    );
  }
  console.log("");

  if (extraChecks.length > 0) {
    console.log("Comprobaciones adicionales");
    for (const row of extraChecks) {
      console.log(`  ${row.ok ? "OK" : "FALLA"} · ${row.id} · ${row.detail}`);
    }
    console.log("");
  }

  console.log("Resumen");
  console.log(
    "  id · P · C · V · índice · esperado · estado",
  );
  for (const row of summary) {
    console.log(
      `  ${row.id} · ${show(row.p)} · ${show(row.c)} · ${show(row.v)} · ${show(
        row.index,
      )} · ${show(row.expected.p)}/${show(row.expected.c)}/${show(
        row.expected.v,
      )}/${show(row.expected.index)} · ${row.ok ? "OK" : "FALLA"}`,
    );
  }
  console.log("");
  const totalChecks = SCENARIOS.length + 1 + extraChecks.length;
  console.log(
    failures === 0
      ? `Todos los escenarios reproducen lo esperado (${totalChecks}).`
      : `${failures} de ${totalChecks} comprobaciones no reproducen lo esperado.`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

run();

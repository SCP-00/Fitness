/**
 * Training 2.0 — the next set as something the athlete can edit.
 *
 * The validated engine (`fitness-ecosystem/traininglab/.../lib/set-proposal.ts`)
 * decides one number: the load of the next set, from how the previous working
 * set ended. This module adapts that rule to the session surface. It returns
 * three things kept apart on purpose:
 *
 *   1. `editable` — what the next row shows in its fields (load, reps, rest);
 *   2. `changes`  — only the parameters that differ from the previous set, so
 *      the UI can draw one arrow next to each and nothing else;
 *   3. `evidence` — the numbers and the rule the decision used.
 *
 * `support` states, per field, what actually backs the recommendation. The
 * validated engine only decides **load**:
 *
 *   load      ✓ validated. Below the range → −1 step; F inside the range →
 *             −10 % rounded down to the gear's step; D → repeat; unmarked at
 *             the top → +1 step (capped); otherwise repeat.
 *   effort    ✓ the mark is now explicit: `easy`, `near` or `failure`. An
 *             absent mark stays unknown — never read as near failure.
 *   reps      ✗ the engine never changes them. They are carried from the
 *             previous set and stay editable; `support.reps` says so.
 *   rest      ✗ the engine never changes it. A rest change only exists when an
 *             explicit `demo` parameter asks for it (`source: "demo"`).
 *   fatigue   ✗ no validated between-exercise rule; `support` returns
 *             `insufficient` instead of inventing one.
 *
 * An explicit `easy` mark inside the range has no validated rule. Without the
 * `demo.raiseOnEasy` parameter the preview holds and says why; with it, the
 * preview raises one gear step and labels the change `source: "demo"`.
 *
 * Load data is classified instead of collapsed:
 *
 *   `bodyweight`  no external load and the movement is bodyweight (null);
 *   `zero-load`   an explicit 0 kg (bodyweight work logged as 0 kg lastre);
 *   `loaded`      a positive external load;
 *   `unrecorded`  a loaded movement with no weight in the log. The old engine
 *                 read this as bodyweight; here it refuses to guess.
 *
 * Pure: no DOM, no clock, no I/O. Tested at `tests/next-set.test.ts`.
 *
 * @module domain/next-set
 */

export type LoadKind = "loaded" | "bodyweight";

/** How the previous set's load was actually recorded. */
export type LoadState = "loaded" | "bodyweight" | "zero-load" | "unrecorded";

export type ChangeSource = "engine" | "demo";

/** Explicit effort as the session row records it. */
export type EffortMark = "easy" | "near" | "failure";

export type RuleId =
  | "first"
  | "below-range"
  | "failure-backoff"
  | "hold-hard"
  | "raise-top"
  | "capped"
  | "hold-unmarked"
  | "easy-insufficient"
  | "easy-raise-demo"
  | "bodyweight-below"
  | "bodyweight-above"
  | "bodyweight-hold"
  | "load-unrecorded";

export interface PreviousSet {
  weightKg?: number | null;
  reps?: number | null;
  restSec?: number | null;
  /** Explicit effort state. Legacy `intensity`/`notes` still work. */
  effort?: EffortMark | string | null;
  /** Legacy carrier of the D/F mark. */
  intensity?: string | null;
  /** Legacy free-text carrier of the same mark, read as a fallback. */
  notes?: string;
  warmup?: boolean;
}

export interface DemoRestRules {
  /** Rest (s) proposed after a set marked F. Not engine-validated. */
  restAfterFailureSec?: number | null;
  /** Rest (s) proposed after a set marked D. Not engine-validated. */
  restAfterNearFailureSec?: number | null;
  /**
   * Demo-only: an explicit `easy` inside the range raises one gear step.
   * The validated engine has no such rule. Defaults to false.
   */
  raiseOnEasy?: boolean;
}

export interface NextSetInput {
  /** The last working set, or null before the first one. */
  previous?: PreviousSet | null;
  /** Today's prescribed rep range for the exercise. */
  targetReps?: { min: number; max: number } | null;
  /** The gear's own increment (kg), when known. */
  stepKg?: number | null;
  /** The heaviest load the gear can put on the movement (kg), when known. */
  capKg?: number | null;
  /** The planner's first-set suggestion (kg). */
  suggestionKg?: number | null;
  /** Bodyweight movements carry no external load. Defaults to "loaded". */
  loadKind?: LoadKind;
  exerciseId?: string;
  /** Explicitly demo-only rules. Absent → the engine proposes no rest/easy raise. */
  demo?: DemoRestRules | null;
}

export interface PreviewChange {
  field: "weightKg" | "reps" | "restSec";
  from: number | null;
  to: number | null;
  unit: "kg" | "reps" | "s";
  direction: "up" | "down";
  /** "engine" is the validated rule; "demo" is a parameterised example. */
  source: ChangeSource;
  reason: string;
}

export interface ProposalEvidence {
  lastWeightKg: number | null;
  lastReps: number | null;
  lastRestSec: number | null;
  /** "E" easy, "D" near failure, "F" failure; null when unrecorded. */
  marker: "E" | "D" | "F" | null;
  effort: EffortMark | null;
  loadState: LoadState;
  targetMin: number | null;
  targetMax: number | null;
  stepKg: number | null;
  capKg: number | null;
  rule: RuleId;
}

/** What backs each field: a validated rule, a demo parameter, or nothing. */
export type DecisionBasis = "engine" | "demo" | "insufficient";

export interface DecisionSupport {
  load: DecisionBasis;
  reps: DecisionBasis;
  rest: DecisionBasis;
  interExerciseFatigue: DecisionBasis;
  /** Plain-language explanation for the UI, in Spanish. */
  summary: string;
}

export interface NextSetAdaptation {
  type:
    | "eccentric_tempo"
    | "band_assist"
    | "load_adjust"
    | "myo_reps"
    | "variant_regress";
  label: string;
  description: string;
}

export interface NextSetPreview {
  /** The three fields the next row renders. Reps are never rewritten. */
  editable: {
    weightKg: number | null;
    reps: number | null;
    restSec: number | null;
  };
  /** Only the parameters that differ from the previous set. */
  changes: PreviewChange[];
  /** What the decision read and which rule fired. */
  evidence: ProposalEvidence;
  /** Which fields the engine, a demo parameter, or nothing supports. */
  support: DecisionSupport;
  move: "first" | "repeat" | "increase" | "decrease";
  reason: string;
  adaptation?: NextSetAdaptation;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

function normalizeWeight(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? round1(value)
    : null;
}

function normalizeReps(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : null;
}

function normalizeRest(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? round1(value)
    : null;
}

/** Read the explicit effort, structured field first and legacy carriers next. */
function effortOf(set: PreviousSet): EffortMark | null {
  if (set.warmup === true) return null;
  const spell = (value: string): EffortMark | null => {
    const token = value.trim().toLowerCase();
    if (["easy", "e", "facil", "fácil", "ligero"].includes(token))
      return "easy";
    if (
      [
        "near",
        "near-failure",
        "d",
        "cerca",
        "cerca del fallo",
        "duro",
      ].includes(token)
    )
      return "near";
    if (["failure", "f", "fallo", "al fallo"].includes(token)) return "failure";
    return null;
  };

  if (typeof set.effort === "string") {
    const explicit = spell(set.effort);
    if (explicit) return explicit;
  }
  if (typeof set.intensity === "string") {
    const legacy = spell(set.intensity);
    if (legacy) return legacy;
  }
  const note = typeof set.notes === "string" ? set.notes.trim() : "";
  // Only the historical D/F badges are read from free text; "easy" is not a
  // legacy note the app ever wrote, so it must not be guessed from prose.
  if (/^d\.?$/i.test(note)) return "near";
  if (/^f\.?$/i.test(note)) return "failure";
  return null;
}

/**
 * The effort badge: "E" easy, "D" near failure, "F" failure, null unknown.
 * (`markerOf` keeps its old name for callers that only know D/F.)
 */
export function markerOf(set: PreviousSet): "E" | "D" | "F" | null {
  const effort = effortOf(set);
  if (effort === "easy") return "E";
  if (effort === "near") return "D";
  if (effort === "failure") return "F";
  return null;
}

function loadStateOf(weight: number | null, kind: LoadKind): LoadState {
  if (weight === null)
    return kind === "bodyweight" ? "bodyweight" : "unrecorded";
  if (weight === 0) return "zero-load";
  return "loaded";
}

/** The engine's clamp, unchanged: cap first, then never below one step. */
function clampToGear(
  weight: number,
  step: number | null,
  cap: number | null,
): number {
  const capped = cap !== null ? Math.min(weight, cap) : weight;
  return round1(Math.max(step ?? 0.5, capped));
}

function isPullUpOrDip(exerciseId: string | undefined): boolean {
  return Boolean(
    exerciseId?.includes("pull-up") ||
    exerciseId?.includes("chin-up") ||
    exerciseId?.includes("dip"),
  );
}

function weightChange(
  from: number,
  to: number,
  reason: string,
  source: ChangeSource = "engine",
): PreviewChange | null {
  if (to === from) return null;
  return {
    field: "weightKg",
    from,
    to,
    unit: "kg",
    direction: to > from ? "up" : "down",
    source,
    reason,
  };
}

function supportFor({
  rule,
  loadState,
  changes,
}: {
  rule: RuleId;
  loadState: LoadState;
  changes: readonly PreviewChange[];
}): DecisionSupport {
  const demoLoad = changes.some(
    (change) => change.field === "weightKg" && change.source === "demo",
  );
  const demoRest = changes.some((change) => change.field === "restSec");
  let load: DecisionBasis;
  if (demoLoad) load = "demo";
  else if (loadState !== "loaded" || rule === "easy-insufficient")
    load = "insufficient";
  else load = "engine";

  const parts = [
    load === "demo"
      ? "El motor validado no sube carga por facilidad dentro del rango: esa subida es una regla de demostración."
      : load === "insufficient"
        ? rule === "easy-insufficient"
          ? "El motor validado no tiene una regla para subir carga solo porque la serie fue fácil dentro del rango."
          : "Sin carga externa no hay kilos que el motor pueda decidir."
        : "El motor validado decide la carga.",
    "Las repeticiones y la fatiga entre ejercicios no tienen regla validada: se conservan y quedan editables.",
    demoRest
      ? "El cambio de descanso es de demostración, no del motor."
      : "El descanso no tiene regla validada: solo cambia si lo editas tú.",
  ];

  return {
    load,
    reps: "insufficient",
    rest: demoRest ? "demo" : "insufficient",
    interExerciseFatigue: "insufficient",
    summary: parts.join(" "),
  };
}

function firstSupport(hasSuggestion: boolean): DecisionSupport {
  return {
    load: hasSuggestion ? "engine" : "insufficient",
    reps: "insufficient",
    rest: "insufficient",
    interExerciseFatigue: "insufficient",
    summary: hasSuggestion
      ? "La primera serie usa la sugerencia del plan; no hay serie anterior que juzgar."
      : "No hay serie anterior ni sugerencia de carga: el motor no puede proponer kilos.",
  };
}

/**
 * Preview the next set: editable values, the parameters that changed, the
 * evidence behind them and what actually supports each field.
 */
export function proposeNextSet(input: NextSetInput): NextSetPreview {
  const previous = input.previous ?? null;
  const kind = input.loadKind ?? "loaded";
  const min = input.targetReps?.min ?? null;
  const max = input.targetReps?.max ?? null;
  const step =
    typeof input.stepKg === "number" && input.stepKg > 0 ? input.stepKg : null;
  const cap =
    typeof input.capKg === "number" && input.capKg > 0 ? input.capKg : null;

  if (!previous || previous.warmup === true) {
    const suggestion = normalizeWeight(input.suggestionKg);
    return {
      editable: { weightKg: suggestion, reps: null, restSec: null },
      changes: [],
      evidence: {
        lastWeightKg: null,
        lastReps: null,
        lastRestSec: null,
        marker: null,
        effort: null,
        loadState: kind === "bodyweight" ? "bodyweight" : "unrecorded",
        targetMin: min,
        targetMax: max,
        stepKg: step,
        capKg: cap,
        rule: "first",
      },
      support: firstSupport(suggestion !== null),
      move: "first",
      reason:
        suggestion === null
          ? kind === "bodyweight"
            ? "Primera serie sin carga externa: peso corporal."
            : "Primera serie sin carga registrada: empieza por el valor que decidas y regístralo."
          : `Primera serie: la sugerencia del plan es ${round1(suggestion)} kg.`,
    };
  }

  const lastWeight = normalizeWeight(previous.weightKg);
  const lastReps = normalizeReps(previous.reps);
  const lastRest = normalizeRest(previous.restSec);
  const effort = effortOf(previous);
  const loadState = loadStateOf(lastWeight, kind);

  const evidence: ProposalEvidence = {
    lastWeightKg: lastWeight,
    lastReps: lastReps,
    lastRestSec: lastRest,
    marker: markerOf(previous),
    effort,
    loadState,
    targetMin: min,
    targetMax: max,
    stepKg: step,
    capKg: cap,
    rule: "hold-unmarked",
  };

  let editable: NextSetPreview["editable"] = {
    weightKg: lastWeight,
    reps: lastReps,
    restSec: lastRest,
  };
  const changes: PreviewChange[] = [];
  let move: NextSetPreview["move"] = "repeat";
  let reason = "";
  let adaptation: NextSetAdaptation | undefined;

  // ── No external load, or no load datum at all ─────────────────────────────
  if (loadState !== "loaded") {
    if (loadState === "unrecorded") {
      evidence.rule = "load-unrecorded";
      reason =
        "No se registró la carga de la serie anterior: la vista previa no puede proponer kilos. Registra el peso o confirma que el ejercicio es de peso corporal.";
    } else {
      const pullUpOrDip = isPullUpOrDip(input.exerciseId);
      if (lastReps !== null && min !== null && lastReps < min) {
        move = "decrease";
        evidence.rule = "bodyweight-below";
        reason = pullUpOrDip
          ? `Hiciste ${lastReps} reps (por debajo del rango ${min}-${max}): para la siguiente serie usa una banda de asistencia o bajadas excéntricas de 4-5 s.`
          : `Hiciste ${lastReps} reps (por debajo de ${min}): prueba una variante más accesible para mantenerte en el rango.`;
        adaptation = {
          type: "eccentric_tempo",
          label: pullUpOrDip ? "Excéntricas / banda" : "Ajuste de palanca",
          description: pullUpOrDip
            ? "Banda elástica o bajada controlada de 4-5 s"
            : "Reduce la dificultad para completar reps",
        };
      } else if (lastReps !== null && max !== null && lastReps > max) {
        move = "increase";
        evidence.rule = "bodyweight-above";
        reason = `Superaste el rango con ${lastReps} reps (máx ${max}): añade lastre (+2,5 a +5 kg) o una pausa de 2 s en máximo estiramiento.`;
        adaptation = {
          type: "load_adjust",
          label: "+Lastre / pausa",
          description: "Añadir 2,5-5 kg o pausa de 2 s",
        };
      } else if (effort === "easy") {
        evidence.rule = "bodyweight-hold";
        reason =
          loadState === "zero-load"
            ? "0 kg de lastre registrados y serie fácil: no hay kilos que subir; añade repeticiones o lastre cuando quieras."
            : "Peso corporal y serie fácil: no hay carga externa que subir; añade repeticiones o lastre cuando quieras.";
      } else {
        evidence.rule = "bodyweight-hold";
        reason =
          loadState === "zero-load"
            ? "0 kg de lastre registrados: la siguiente serie mantiene el peso corporal y el lastre en 0."
            : "Peso corporal: no hay carga externa que ajustar; mantén las repeticiones en el rango.";
      }
    }
  } else if (lastWeight !== null) {
    // ── Validated load rules (ported from lib/set-proposal.ts) ──────────────
    if (lastReps !== null && min !== null && lastReps < min) {
      // Below the range is judged first: the load was too heavy, whatever the
      // mark says. Without a step there is no honest number to propose.
      const next =
        step !== null ? clampToGear(lastWeight - step, step, cap) : lastWeight;
      move = next < lastWeight ? "decrease" : "repeat";
      evidence.rule = "below-range";
      editable.weightKg = next;
      reason =
        next < lastWeight
          ? `La serie anterior quedó en ${lastReps} reps, por debajo de ${min}: la carga era alta. Baja un paso, a ${round1(next)} kg.`
          : `La serie anterior quedó en ${lastReps} reps, por debajo de ${min}, y el equipo no tiene un paso menor: mantén ${round1(lastWeight)} kg y prioriza completar el rango.`;
      const change = weightChange(lastWeight, next, reason);
      if (change) changes.push(change);
    } else if (effort === "failure" && step !== null) {
      // Failure inside the range: back off ~10 %, rounded down to the step.
      const next = clampToGear(
        Math.floor((lastWeight * 0.9) / step) * step,
        step,
        cap,
      );
      move = next < lastWeight ? "decrease" : "repeat";
      evidence.rule = "failure-backoff";
      editable.weightKg = next;
      reason =
        next < lastWeight
          ? `Llegaste al fallo en el rango: la siguiente serie baja a ${round1(next)} kg (−10 % redondeado al paso) para volver a completar el rango con fatiga.`
          : "Llegaste al fallo, pero el equipo no permite bajar de forma segura: mantén la carga y prioriza la técnica.";
      const change = weightChange(lastWeight, next, reason);
      if (change) changes.push(change);
    } else if (effort === "failure" || effort === "near") {
      // Near failure (or failure without a step): that load produced the
      // stimulus, so repeat it.
      evidence.rule = "hold-hard";
      reason =
        effort === "near"
          ? `Cerca del fallo en ${lastReps ?? "el rango"}: repite ${round1(lastWeight)} kg, que es la carga que produjo el estímulo.`
          : "Llegaste al fallo y el equipo no tiene un paso para redondear: mantén la carga.";
    } else if (
      lastReps !== null &&
      max !== null &&
      lastReps >= max &&
      step !== null
    ) {
      // Beat the top: too light, whether the mark says easy or nothing.
      const next = clampToGear(lastWeight + step, step, cap);
      if (next > lastWeight) {
        move = "increase";
        evidence.rule = "raise-top";
        editable.weightKg = next;
        reason =
          effort === "easy"
            ? `Marcaste fácil y superaste el tope con ${lastReps} reps: sube un paso, a ${round1(next)} kg.`
            : `Superaste el tope con ${lastReps} reps y sin marca de esfuerzo: sube un paso, a ${round1(next)} kg.`;
        const change = weightChange(lastWeight, next, reason);
        if (change) changes.push(change);
      } else {
        evidence.rule = "capped";
        reason = `El equipo no permite pasar de ${round1(cap ?? lastWeight)} kg: mantén la carga y añade repeticiones o una pausa.`;
      }
    } else if (effort === "easy") {
      // No validated rule raises load on ease alone. Parameterised demo only.
      if (step !== null && input.demo?.raiseOnEasy === true) {
        const next = clampToGear(lastWeight + step, step, cap);
        if (next > lastWeight) {
          move = "increase";
          evidence.rule = "easy-raise-demo";
          editable.weightKg = next;
          reason = `Serie fácil dentro del rango: sube un paso, a ${round1(next)} kg. Es una regla de demostración; el motor validado solo sube carga al superar el tope.`;
          const change = weightChange(lastWeight, next, reason, "demo");
          if (change) changes.push(change);
        } else {
          evidence.rule = "capped";
          reason = `El equipo no permite pasar de ${round1(cap ?? lastWeight)} kg: mantén la carga y añade repeticiones o una pausa.`;
        }
      } else {
        evidence.rule = "easy-insufficient";
        reason = `Marcaste la serie como fácil, pero el motor validado no sube carga por facilidad dentro del rango: mantén ${round1(lastWeight)} kg o sube tú un paso. Supera el tope o registra D/F para que la próxima propuesta lo respalde.`;
      }
    } else {
      // Inside the range, unmarked: keep it and ask for the mark that makes the
      // next proposal trust it. An absent mark is NOT near failure.
      evidence.rule = "hold-unmarked";
      reason = `Mantén ${round1(lastWeight)} kg y registra el esfuerzo (fácil, D cerca del fallo, F al fallo) para que la próxima propuesta sepa si la serie fue productiva.`;
    }
  } else {
    // Unreachable by construction (a "loaded" state always has a number), but
    // it keeps the preview honest instead of printing an empty reason.
    evidence.rule = "load-unrecorded";
    reason =
      "No se pudo leer la carga registrada: confirma el peso de la serie anterior.";
  }

  // ── Demo-only rest rule, explicitly not engine-validated ─────────────────
  if (input.demo && lastRest !== null && effort !== null) {
    const target =
      effort === "failure"
        ? input.demo.restAfterFailureSec
        : effort === "near"
          ? input.demo.restAfterNearFailureSec
          : null;
    const rest = normalizeRest(target);
    if (rest !== null && rest !== lastRest) {
      editable = { ...editable, restSec: rest };
      changes.push({
        field: "restSec",
        from: lastRest,
        to: rest,
        unit: "s",
        direction: rest > lastRest ? "up" : "down",
        source: "demo",
        reason:
          "Descanso ampliado de demostración: el motor validado no decide descansos.",
      });
    }
  }

  return {
    editable,
    changes,
    evidence,
    support: supportFor({
      rule: evidence.rule,
      loadState,
      changes,
    }),
    move,
    reason,
    ...(adaptation ? { adaptation } : {}),
  };
}

/** The preview under the name the coordinator uses for the contract. */
export const previewNextSet = proposeNextSet;

// ── Changing the number of sets: always a question, never a silent edit ─────

export interface SetCountProposal {
  /** A set-count change is never applied without the athlete's answer. */
  requiresConfirmation: true;
  currentSets: number;
  proposedSets: number;
  completedSets: number;
  remainingSets: number;
  deltaSets: number;
  workSecPerSet: number;
  restSecPerSet: number;
  /** Positive when sets are added, negative when removed. */
  timeDeltaSec: number;
  reason: string;
}

export type SetCountDecision = "accept" | "keep";

export interface SetCountResolution {
  accepted: boolean;
  plannedSets: number;
  remainingSets: number;
  timeDeltaSec: number;
}

export interface SetCountInput {
  currentSets: number;
  remainingSets: number;
  proposedSets: number;
  /** Work per set (s) — the estimated time under tension/rest of one set. */
  workSecPerSet: number;
  /** Rest between sets (s) that the change would add or save. */
  restSecPerSet: number;
}

/**
 * Propose a different number of sets with its time impact. The delta counts
 * both the work of each added/removed set and the rest that goes with it.
 */
export function proposeSetCountChange(input: SetCountInput): SetCountProposal {
  const currentSets = Math.max(0, Math.round(input.currentSets));
  const remaining = Math.max(0, Math.round(input.remainingSets));
  const completed = Math.max(0, currentSets - remaining);
  const proposed = Math.max(completed, Math.round(input.proposedSets));
  const deltaSets = proposed - currentSets;
  const work = Math.max(0, Math.round(input.workSecPerSet));
  const rest = Math.max(0, Math.round(input.restSecPerSet));
  const timeDeltaSec = deltaSets * (work + rest);

  return {
    requiresConfirmation: true,
    currentSets,
    proposedSets: proposed,
    completedSets: completed,
    remainingSets: Math.max(0, proposed - completed),
    deltaSets,
    workSecPerSet: work,
    restSecPerSet: rest,
    timeDeltaSec,
    reason:
      deltaSets === 0
        ? "El plan ya tiene ese número de series: no hay cambio."
        : deltaSets > 0
          ? `Añadir ${deltaSets} serie${deltaSets === 1 ? "" : "s"} suma unos ${Math.abs(timeDeltaSec)} s de trabajo y descanso. ¿Aceptas el cambio?`
          : `Quitar ${Math.abs(deltaSets)} serie${Math.abs(deltaSets) === 1 ? "" : "s"} ahorra unos ${Math.abs(timeDeltaSec)} s de trabajo y descanso. ¿Aceptas el cambio?`,
  };
}

/** Apply the proposal only on "accept"; "keep" leaves the plan untouched. */
export function resolveSetCountChange(
  proposal: SetCountProposal,
  decision: SetCountDecision,
): SetCountResolution {
  const accepted = decision === "accept";
  return {
    accepted,
    plannedSets: accepted ? proposal.proposedSets : proposal.currentSets,
    remainingSets: accepted
      ? proposal.remainingSets
      : Math.max(0, proposal.currentSets - proposal.completedSets),
    timeDeltaSec: accepted ? proposal.timeDeltaSec : 0,
  };
}

// ── Adding a set by hand: the athlete's call, no confirmation ───────────────

export interface ManualSetAddition {
  requiresConfirmation: false;
  plannedSets: number;
  remainingSets: number;
  reason: string;
}

/**
 * A set the athlete adds by hand is an explicit action, not an engine
 * proposal: it applies immediately and never opens the confirmation panel.
 */
export function addSetManually(input: {
  plannedSets: number;
  remainingSets: number;
}): ManualSetAddition {
  const plannedSets = Math.max(1, Math.round(input.plannedSets));
  const remainingSets = Math.max(0, Math.round(input.remainingSets));
  return {
    requiresConfirmation: false,
    plannedSets: plannedSets + 1,
    remainingSets: remainingSets + 1,
    reason:
      "Serie añadida a mano: la decide el atleta y no pide confirmación. Solo los cambios propuestos por el motor la piden.",
  };
}

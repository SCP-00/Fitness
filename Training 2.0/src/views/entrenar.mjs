import { previewNextSet } from "../domain/next-set.ts";

const SECONDS_PER_REP = 3;
const EXAMPLE_LIGHTER_KG = 16;
const EXAMPLE_REST = [75, 105];

const ui = {
  focusAfterRender: null,
  announce: "",
};

const drafts = new Map();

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

function trimNumber(value) {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

function readNumber(input, { allowNull = false, integer = false } = {}) {
  const raw = input.value.trim().replace(",", ".");
  if (raw === "") return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  if (integer) return Math.max(1, Math.round(parsed));
  return Math.max(0, parsed);
}

function weightLabel(value) {
  if (value === 0) return "0 kg de lastre";
  return value === null || value === undefined || value === "" ? "Peso corporal" : `${trimNumber(value)} kg`;
}

function repsLabel(value) {
  return `${value} rep`;
}

function restLabel(value) {
  return `${value} s`;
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

function recordedThrough(session) {
  return session.recorded.reduce((highest, entry) => Math.max(highest, entry.set), 0);
}

function focusNode(node) {
  if (!node) return;
  node.focus({ preventScroll: false });
  node.classList.add("focus-target");
  node.addEventListener("blur", () => node.classList.remove("focus-target"), { once: true });
}

function setAnnouncement(root, message) {
  const live = root.querySelector('[data-testid="announcement"]');
  if (live) live.textContent = message;
}

function ensureSession(session) {
  const fallback = { weightKg: 20, reps: 10, restSec: 75 };
  if (!session.previous) session.previous = { ...fallback };
  if (!session.preview) session.preview = { ...session.previous };
  if (!Array.isArray(session.recorded)) session.recorded = [];
}

function saveRow(number, weightInput, repsInput, context) {
  const { state, update, root } = context;
  const session = state.session;
  const weightKg = readNumber(weightInput, { allowNull: true });
  const reps = readNumber(repsInput, { integer: true }) ?? session.previous.reps;
  const recorded = {
    set: number,
    weightKg,
    reps,
    restSec: session.preview.restSec,
    effort: null,
    exerciseId: session.exerciseId,
  };

  update((draft) => {
    const list = draft.session.recorded;
    const index = list.findIndex((entry) => entry.set === number);
    if (index === -1) list.push(recorded);
    else list[index] = { ...list[index], ...recorded };
    drafts.delete(number);
    if (number === recordedThrough(draft.session)) {
      const suggestion = previewNextSet({
        previous: recorded,
        targetReps: { min: 8, max: 12 },
        stepKg: 2,
        capKg: 24,
        exerciseId: draft.session.exerciseId,
        loadKind: draft.exercises[draft.session.exerciseId]?.gear.length ? "loaded" : "bodyweight",
      });
      draft.session.preview = { ...draft.session.preview, ...suggestion.editable };
      draft.session.engineReason = suggestion.reason;
    }
    ui.focusAfterRender =
      number < draft.session.plannedSets ? `weight-${number + 1}` : "preview-weightKg";
    ui.announce = `Serie ${number} guardada: ${weightLabel(weightKg)} × ${reps} rep. Sin duplicados.`;
  });
  setAnnouncement(root, ui.announce);
}

function buildTable(context) {
  const { state, update, root } = context;
  const session = state.session;
  const table = element("table", "sets-table");
  table.dataset.testid = "sets-table";
  const caption = element("caption", null, "Anterior · Carga · Reps · ✓");
  table.append(caption);

  const head = element("thead");
  const headRow = element("tr");
  for (const [label, column] of [
    ["#", "index"],
    ["Anterior", "previous"],
    ["Carga", "weight"],
    ["Reps", "reps"],
    ["✓", "complete"],
  ]) {
    const cell = element("th", null, label);
    cell.dataset.col = column;
    cell.scope = "col";
    headRow.append(cell);
  }
  head.append(headRow);

  const body = element("tbody");
  const bySet = new Map(session.recorded.map((entry) => [entry.set, entry]));
  const rowCount = Math.max(session.plannedSets, recordedThrough(session), 1);

  for (let number = 1; number <= rowCount; number += 1) {
    const entry = bySet.get(number);
    const isRecorded = Boolean(entry);
    const draft = drafts.get(number) ?? {};
    const initialWeight =
      draft.weightKg !== undefined
        ? draft.weightKg
        : entry
          ? entry.weightKg
          : session.previous.weightKg;
    const initialReps =
      draft.reps !== undefined ? draft.reps : entry ? entry.reps : session.previous.reps;

    const row = element("tr");
    row.dataset.recorded = String(isRecorded);
    row.dataset.set = String(number);
    row.dataset.testid = `set-row-${number}`;

    const index = element("th", "set-index", String(number));
    index.dataset.col = "index";
    index.scope = "row";

    const previous = element("td", "set-previous");
    previous.dataset.col = "previous";
    previous.append(
      element(
        "span",
        "previous-values",
        `${weightLabel(session.previous.weightKg)} × ${session.previous.reps} rep · ${restLabel(session.previous.restSec)}`,
      ),
    );
    previous.append(
      element(
        "span",
        "row-status",
        isRecorded ? "✓ Registrada · esfuerzo desconocido" : "Pendiente",
      ),
    );

    const weight = element("td", "set-field");
    weight.dataset.col = "weight";
    const weightInput = element("input", "numeric-input");
    weightInput.type = "number";
    weightInput.inputMode = "decimal";
    weightInput.min = "0";
    weightInput.step = "0.5";
    weightInput.value = initialWeight === null ? "" : String(initialWeight);
    weightInput.dataset.role = "weight";
    weightInput.dataset.set = String(number);
    weightInput.dataset.focus = `weight-${number}`;
    weightInput.setAttribute("aria-label", `Carga en kilogramos de la serie ${number}`);
    const weightNote = element("span", "field-note", initialWeight === null ? "Peso corporal" : "");
    weightNote.dataset.role = "weight-note";
    weight.append(weightInput, weightNote);

    const reps = element("td", "set-field");
    reps.dataset.col = "reps";
    const repsInput = element("input", "numeric-input");
    repsInput.type = "number";
    repsInput.inputMode = "numeric";
    repsInput.min = "1";
    repsInput.step = "1";
    repsInput.value = String(initialReps);
    repsInput.dataset.role = "reps";
    repsInput.dataset.set = String(number);
    repsInput.dataset.focus = `reps-${number}`;
    repsInput.setAttribute("aria-label", `Repeticiones de la serie ${number}`);
    reps.append(repsInput);

    for (const [input, key] of [
      [weightInput, "weightKg"],
      [repsInput, "reps"],
    ]) {
      input.addEventListener("input", () => {
        drafts.set(number, {
          ...drafts.get(number),
          [key]: key === "weightKg" ? readNumber(input, { allowNull: true }) : readNumber(input, { integer: true }),
        });
        if (key === "weightKg") {
          weightNote.textContent = input.value.trim() === "" ? "Peso corporal" : "";
        }
      });
    }

    const complete = element("td", "set-complete");
    complete.dataset.col = "complete";
    const completeButton = button("✓", "complete-button");
    completeButton.dataset.focus = `complete-${number}`;
    completeButton.setAttribute("aria-label", `Completar serie ${number}`);
    if (isRecorded) completeButton.setAttribute("aria-description", "Esta serie ya está registrada; volver a guardarla la actualiza sin duplicarla.");
    completeButton.addEventListener("click", () => saveRow(number, weightInput, repsInput, context));
    complete.append(completeButton);

    row.append(index, previous, weight, reps, complete);
    body.append(row);
  }

  table.append(head, body);
  return table;
}

function comparisonFields() {
  return [
    {
      key: "weightKg",
      label: "Carga",
      unit: "kg",
      format: weightLabel,
      allowNull: true,
      formatInput: (value) => (value === null ? "" : String(value)),
      aria: "Carga en kilogramos de la siguiente serie",
    },
    {
      key: "reps",
      label: "Reps",
      unit: "rep",
      format: repsLabel,
      integer: true,
      formatInput: (value) => String(value),
      aria: "Repeticiones de la siguiente serie",
    },
    {
      key: "restSec",
      label: "Descanso",
      unit: "s",
      format: restLabel,
      integer: true,
      formatInput: (value) => String(value),
      aria: "Descanso en segundos de la siguiente serie",
    },
  ];
}

function syncComparison(root, session, reasonText) {
  for (const field of comparisonFields()) {
    const row = root.querySelector(`[data-testid="compare-${field.key}"]`);
    if (!row) continue;
    const previousValue = session.previous[field.key];
    const nextValue = session.preview[field.key];
    const changed = previousValue !== nextValue;
    row.dataset.changed = String(changed);
    row.querySelector(".compare-previous-value").textContent = field.format(previousValue);
    const input = row.querySelector("input");
    if (document.activeElement !== input) input.value = field.formatInput(nextValue);
    const note = row.querySelector(".preview-null-note");
    if (note) note.hidden = nextValue !== null;
  }
  if (reasonText) reasonText.textContent = optionalReason(session);
}

function optionalReason(session) {
  if (session.engineReason) return session.engineReason;
  const changes = [];
  if (session.preview.weightKg !== session.previous.weightKg) {
    changes.push(`carga ${weightLabel(session.preview.weightKg)} frente a ${weightLabel(session.previous.weightKg)}`);
  }
  if (session.preview.reps !== session.previous.reps) {
    changes.push(`${session.preview.reps} repeticiones frente a ${session.previous.reps}`);
  }
  if (session.preview.restSec !== session.previous.restSec) {
    changes.push(`${session.preview.restSec} s de descanso frente a ${session.previous.restSec} s`);
  }
  if (changes.length === 0) {
    return "Motivo opcional: sin cambios frente al registro anterior. Puedes editar carga, repeticiones o descanso.";
  }
  return `Motivo opcional · demo: ${changes.join("; ")}. Ajuste de ejemplo, no una prescripción automática.`;
}

function buildPreview(context) {
  const { state, update, root } = context;
  const session = state.session;
  const card = element("section", "card preview-card");
  card.dataset.testid = "next-preview";
  card.append(element("h2", null, "Siguiente serie · vista previa editable"));
  card.append(
    element(
      "p",
      "card-intro",
      "Comparación con el registro anterior. Solo se señala el parámetro que cambia.",
    ),
  );

  const grid = element("div", "compare-grid");
  for (const field of comparisonFields()) {
    const row = element("div", "compare-row");
    row.dataset.testid = `compare-${field.key}`;
    row.dataset.changed = "false";

    const label = element("span", "compare-label", field.label);
    const previous = element("span", "compare-previous-value");
    previous.className = "compare-previous-value";
    const arrow = element("span", "compare-arrow", "→");
    arrow.setAttribute("aria-hidden", "true");

    const previewField = element("div", "preview-field");
    const input = element("input", "numeric-input");
    input.type = "number";
    input.inputMode = field.integer ? "numeric" : "decimal";
    input.step = field.integer ? "1" : "0.5";
    if (field.integer) input.min = "1";
    else input.min = "0";
    input.value = field.formatInput(session.preview[field.key]);
    input.dataset.role = `preview-${field.key}`;
    input.dataset.focus = `preview-${field.key}`;
    input.setAttribute("aria-label", field.aria);
    const unit = element("span", "unit", field.unit);
    const nullNote = element("span", "preview-null-note", "Peso corporal");
    nullNote.hidden = session.preview[field.key] !== null;
    previewField.append(input, unit, nullNote);

    input.addEventListener("input", () => {
      const parsed = readNumber(input, { allowNull: field.allowNull, integer: field.integer });
      const value = field.key === "reps" || field.key === "restSec" ? (parsed ?? session.previous[field.key]) : parsed;
      update((draft) => {
        draft.session.preview[field.key] = value;
      }, { redraw: false });
      syncComparison(root, state.session, reasonText);
      nullNote.hidden = value !== null;
      setAnnouncement(root, `Vista previa: ${field.label.toLowerCase()} ${field.format(value)}.`);
    });

    row.append(label, previous, arrow, previewField);
    grid.append(row);
  }
  card.append(grid);

  const samples = element("div", "example-group");
  samples.append(element("span", "example-label", "Estados de ejemplo"));
  const sampleButtons = [
    [`Conservar ${weightLabel(session.previous.weightKg)}`, "keep-weight", () => session.previous.weightKg],
    [`Bajar a ${EXAMPLE_LIGHTER_KG} kg`, "lower-weight", () => EXAMPLE_LIGHTER_KG],
    [`Descanso ${EXAMPLE_REST[0]} s`, "rest-75", () => EXAMPLE_REST[0]],
    [`Descanso ${EXAMPLE_REST[1]} s`, "rest-105", () => EXAMPLE_REST[1]],
  ];
  for (const [label, key, valueOf] of sampleButtons) {
    const sample = button(label, "sample-button");
    sample.dataset.example = key;
    sample.addEventListener("click", () => {
      const value = valueOf();
      const field = key.startsWith("rest") ? "restSec" : "weightKg";
      update((draft) => {
        draft.session.preview[field] = value;
      }, { redraw: false });
      const input = root.querySelector(`input[data-role="preview-${field}"]`);
      if (input) input.value = String(value);
      syncComparison(root, state.session, reasonText);
      setAnnouncement(root, `Estado de ejemplo: ${weightLabel(state.session.previous.weightKg)} × ${state.session.previous.reps} rep · ${restLabel(state.session.preview.restSec)}.`);
    });
    samples.append(sample);
  }
  card.append(samples);

  const reason = element("details", "reason");
  reason.dataset.testid = "why-details";
  reason.append(element("summary", null, "¿Por qué?"));
  const reasonText = element("p", "reason-text", optionalReason(session));
  reasonText.dataset.testid = "reason-text";
  reason.append(reasonText);
  card.append(reason);

  return card;
}

function proposeSetChange(delta, context) {
  const { state, update, root } = context;
  const session = state.session;
  const previousSets = session.plannedSets;
  const proposedSets = previousSets + delta;
  const through = recordedThrough(session);
  if (proposedSets < Math.max(1, through)) {
    setAnnouncement(root, "No se pueden quitar series ya registradas.");
    return;
  }
  const secondsPerSet = session.preview.reps * SECONDS_PER_REP + session.preview.restSec;
  update((draft) => {
    draft.session.pendingSetChange = {
      previousSets,
      proposedSets,
      remainingBefore: Math.max(previousSets - recordedThrough(draft.session), 0),
      remainingAfter: Math.max(proposedSets - recordedThrough(draft.session), 0),
      secondsPerSet,
      deltaSeconds: delta * secondsPerSet,
      delta,
    };
    ui.focusAfterRender = "accept-change";
    ui.announce = `Propuesta de ${delta > 0 ? "añadir" : "quitar"} una serie. Pendiente de aceptar.`;
  });
  setAnnouncement(root, ui.announce);
}

function buildSetChange(context) {
  const { state, update, root } = context;
  const session = state.session;
  const section = element("section", "card set-change-card");
  section.dataset.testid = "set-change";
  section.append(element("h2", null, "Número de series"));

  const controls = element("div", "set-controls");
  const add = button("+ Añadir una serie", "action action-primary");
  add.dataset.focus = "add-series";
  add.dataset.testid = "add-series";
  add.addEventListener("click", () => proposeSetChange(1, context));

  const remove = button("− Quitar una serie", "action");
  remove.dataset.focus = "remove-series";
  remove.dataset.testid = "remove-series";
  remove.addEventListener("click", () => proposeSetChange(-1, context));
  controls.append(add, remove);
  section.append(controls);

  const pending = session.pendingSetChange;
  if (!pending) return section;

  const panel = element("div", "set-change-panel");
  panel.dataset.testid = "set-change-pending";
  panel.setAttribute("role", "group");
  panel.setAttribute("aria-labelledby", "set-change-title");
  const title = element("h3", null, `Cambiar de ${pending.previousSets} a ${pending.proposedSets} series`);
  title.id = "set-change-title";
  panel.append(title);
  panel.append(
    element(
      "p",
      null,
      `Series restantes: ${pending.remainingBefore} de ${pending.previousSets} → ${pending.remainingAfter} de ${pending.proposedSets}.`,
    ),
  );
  panel.append(
    element(
      "p",
      "time-impact",
      `Impacto temporal estimado: ${signedDuration(pending.deltaSeconds)} (${pending.secondsPerSet} s por serie: ${SECONDS_PER_REP} s por repetición + descanso). Estimación de demo.`,
    ),
  );

  const actions = element("div", "confirm-actions");
  const accept = button("Aceptar", "action action-primary");
  accept.dataset.focus = "accept-change";
  accept.dataset.testid = "accept-change";
  accept.setAttribute("aria-label", `Aceptar cambio a ${pending.proposedSets} series`);
  accept.addEventListener("click", () => {
    update((draft) => {
      const change = draft.session.pendingSetChange;
      draft.session.plannedSets = change.proposedSets;
      draft.session.pendingSetChange = null;
      ui.focusAfterRender =
        change.delta > 0 ? `weight-${change.proposedSets}` : "add-series";
      ui.announce = `Plan actualizado a ${draft.session.plannedSets} series.`;
    });
    setAnnouncement(root, ui.announce);
  });

  const keep = button("Mantener el plan", "action");
  keep.dataset.focus = "keep-plan";
  keep.dataset.testid = "keep-plan";
  keep.setAttribute("aria-label", `Mantener el plan en ${pending.previousSets} series`);
  keep.addEventListener("click", () => {
    update((draft) => {
      ui.announce = `Plan mantenido en ${draft.session.plannedSets} series.`;
      draft.session.pendingSetChange = null;
      ui.focusAfterRender = "add-series";
    });
    setAnnouncement(root, ui.announce);
  });

  actions.append(accept, keep);
  panel.append(actions);
  section.append(panel);
  return section;
}

function buildTechnique(exerciseName) {
  const aside = element("aside", "card technique-card");
  aside.dataset.testid = "technique-demo";
  aside.append(element("h2", null, "Demostración técnica"));

  const figure = element("div", "technique-figure");
  figure.setAttribute("role", "img");
  figure.setAttribute("aria-label", "Esquema de press de suelo con mancuernas");
  figure.append(
    element("span", "figure-dumbbell figure-dumbbell-left"),
    element("span", "figure-arm figure-arm-left"),
    element("span", "figure-body"),
    element("span", "figure-arm figure-arm-right"),
    element("span", "figure-dumbbell figure-dumbbell-right"),
    element("span", "figure-floor"),
  );
  aside.append(figure);
  aside.append(
    element(
      "p",
      "technique-note",
      "Ilustración detallada pendiente de validación. Guía textual: apoya los omóplatos, baja las mancuernas con control y empuja sin bloquear el codo.",
    ),
  );
  aside.append(
    element(
      "p",
      "technique-source",
      `Ejercicio: ${exerciseName} · la demostración es un esquema propio del prototipo.`,
    ),
  );
  return aside;
}

function exerciseNameOf(state) {
  return state.exercises?.[state.session.exerciseId]?.name ?? "Press de suelo con mancuernas";
}

export function render(root, { state, navigate, update }) {
  ensureSession(state.session);
  const session = state.session;
  const exerciseName = exerciseNameOf(state);
  const shell = element("div", "training-shell");
  shell.dataset.testid = "training-shell";

  const header = element("header", "training-header");
  header.append(element("h1", null, "Entrenar"));
  header.append(
    element(
      "p",
      "session-context",
      `${exerciseName} · Anterior ${weightLabel(session.previous.weightKg)} × ${session.previous.reps} rep · ${restLabel(session.previous.restSec)}`,
    ),
  );
  const progress = element("p", "progress-summary");
  progress.dataset.testid = "progress-summary";
  progress.setAttribute("aria-live", "polite");
  progress.textContent = `${session.recorded.length} de ${session.plannedSets} registradas`;
  header.append(progress);

  const historyLink = button("Ver historial compartido", "action action-quiet");
  historyLink.dataset.focus = "history-link";
  historyLink.addEventListener("click", () => navigate("historial"));
  header.append(historyLink);

  const live = element("p", "announcement");
  live.dataset.testid = "announcement";
  live.setAttribute("aria-live", "polite");
  header.append(live);

  const layout = element("div", "training-layout");
  const main = element("div", "training-main");
  main.append(buildTable({ state, update, root: shell }));
  main.append(buildPreview({ state, update, root: shell }));
  main.append(buildSetChange({ state, update, root: shell }));
  layout.append(main, buildTechnique(exerciseName));

  shell.append(header, layout);
  root.replaceChildren(shell);

  const reasonText = shell.querySelector('[data-testid="reason-text"]');
  syncComparison(shell, session, reasonText);
  setAnnouncement(shell, ui.announce);

  if (ui.focusAfterRender) {
    const target = shell.querySelector(`[data-focus="${ui.focusAfterRender}"]`);
    focusNode(target ?? shell.querySelector('[data-focus="preview-weightKg"]'));
  }
}

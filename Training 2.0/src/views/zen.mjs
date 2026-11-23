/**
 * Training 2.0 — focused session route.
 *
 * It does not own state: it renders the same session object, draft map, set ids
 * and timers as `entrenar.mjs`. Exiting returns to the table at the active row.
 */
import {
  buildHeader,
  buildRecommendations,
  buildRestPanel,
  buildRow,
  buildTechnique,
  buildUnilateralPanel,
  ensureSession,
  finalizeRender,
  nextPendingNumber,
  recomputeSideSuggestion,
  recomputeSuggestion,
  recordedThrough,
  effortLabel,
  recordingInfo,
  unilateralRound,
  activeSideForRound,
  SIDE_LABELS,
} from "./entrenar.mjs";

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

export function render(root, context) {
  context.root = root;
  ensureSession(context.state.session, context.state);
  const session = context.state.session;
  if (!session.suggestionMeta) recomputeSuggestion(context.state);
  const info = recordingInfo(context.state, session.exerciseId);
  const unilateral = info.mode === "unilateral";
  if (unilateral) {
    const number = nextPendingNumber(session, context.state) ?? 1;
    for (const side of ["left", "right"]) recomputeSideSuggestion(context.state, number, side);
  }

  const shell = element("div", "training-shell zen-shell");
  shell.dataset.testid = "zen-shell";
  shell.dataset.mode = info.mode;
  shell.append(buildHeader(context, { zen: true }));

  const stage = element("section", "zen-stage");
  stage.dataset.testid = "zen-stage";
  stage.append(element("p", "zen-eyebrow", "Modo concentrado · una fila a la vez"));

  const exercise = info.name;
  stage.append(element("h2", "zen-exercise", exercise));

  const activeNumber = nextPendingNumber(session, context.state) ?? Math.max(1, recordedThrough(session));
  const entry = session.recorded.find((item) => item.set === activeNumber);
  const round = unilateral ? unilateralRound(context.state, activeNumber) : null;
  const activeSide = round ? activeSideForRound(context.state, round) : null;
  stage.append(
    element(
      "p",
      "zen-set-counter",
      unilateral
        ? `Ronda ${activeNumber} de ${session.plannedSets} · lado activo: ${SIDE_LABELS[activeSide]}`
        : `Serie ${activeNumber} de ${session.plannedSets} · ${
            entry ? `registrada · ${effortLabel(entry.effort)}` : "pendiente"
          }`,
    ),
  );

  const sequence = element("div", "zen-sequence");
  sequence.dataset.testid = "zen-sequence";
  for (let number = 1; number <= Math.max(session.plannedSets, recordedThrough(session)); number += 1) {
    const recorded = unilateral
      ? ["left", "right"].every((side) => unilateralRound(context.state, number).sides[side]?.status === "recorded")
      : session.recorded.some((item) => item.set === number);
    const skipped = unilateral
      ? ["left", "right"].some((side) => unilateralRound(context.state, number).sides[side]?.status === "skipped")
      : session.skipped.includes(number);
    const chip = element("span", "zen-sequence-chip", String(number));
    chip.dataset.set = String(number);
    chip.dataset.state = skipped ? "skipped" : recorded ? "recorded" : number === activeNumber ? "active" : "pending";
    if (number === activeNumber) chip.dataset.focus = `sequence-${number}`;
    chip.setAttribute(
      "aria-label",
      `Serie ${number}: ${skipped ? "omitida" : recorded ? "registrada" : "pendiente"}`,
    );
    sequence.append(chip);
  }
  stage.append(sequence);

  const panel = buildUnilateralPanel(context);
  if (panel) stage.append(panel);

  const active = element("div", "zen-active-row");
  active.dataset.testid = "zen-active";
  active.append(buildRow(context, activeNumber, { zen: true }));
  stage.append(active);

  stage.append(buildRestPanel(context));

  const technique = element("details", "zen-technique");
  technique.append(element("summary", null, "Técnica y mapa muscular (opcional)"));
  technique.append(buildTechnique(context.state));
  stage.append(technique);

  const layout = element("div", "zen-layout");
  const aside = element("aside", "zen-recommendations");
  aside.append(buildRecommendations(context));
  layout.append(stage, aside);
  shell.append(layout);
  root.replaceChildren(shell);
  finalizeRender(shell, context, { zen: true });
}

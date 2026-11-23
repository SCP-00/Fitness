/**
 * Training 2.0 — focused session route.
 *
 * It does not own state: it renders the same session object, draft map, set ids
 * and timers as `entrenar.mjs`. Exiting returns to the table at the active row.
 */
import {
  buildHeader,
  buildRestPanel,
  buildRow,
  buildTechnique,
  ensureSession,
  finalizeRender,
  nextPendingNumber,
  recomputeSuggestion,
  recordedThrough,
  effortLabel,
} from "./entrenar.mjs";

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

export function render(root, context) {
  context.root = root;
  ensureSession(context.state.session);
  const session = context.state.session;
  if (!session.suggestionMeta) recomputeSuggestion(context.state);

  const shell = element("div", "training-shell zen-shell");
  shell.dataset.testid = "zen-shell";
  shell.append(buildHeader(context, { zen: true }));

  const stage = element("section", "zen-stage");
  stage.dataset.testid = "zen-stage";
  stage.append(element("p", "zen-eyebrow", "Modo concentrado · una fila a la vez"));

  const exercise = context.state?.exercises?.[session.exerciseId]?.name ?? session.exerciseId ?? "Ejercicio";
  stage.append(element("h2", "zen-exercise", exercise));

  const activeNumber = nextPendingNumber(session) ?? Math.max(1, recordedThrough(session));
  const entry = session.recorded.find((item) => item.set === activeNumber);
  stage.append(
    element(
      "p",
      "zen-set-counter",
      `Serie ${activeNumber} de ${session.plannedSets} · ${
        entry ? `registrada · ${effortLabel(entry.effort)}` : "pendiente"
      }`,
    ),
  );

  const sequence = element("div", "zen-sequence");
  sequence.dataset.testid = "zen-sequence";
  for (let number = 1; number <= Math.max(session.plannedSets, recordedThrough(session)); number += 1) {
    const recorded = session.recorded.some((item) => item.set === number);
    const skipped = session.skipped.includes(number);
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

  const active = element("div", "zen-active-row");
  active.dataset.testid = "zen-active";
  active.append(buildRow(context, activeNumber, { zen: true }));
  stage.append(active);

  stage.append(buildRestPanel(context));

  const technique = element("details", "zen-technique");
  technique.append(element("summary", null, "Técnica y mapa muscular (opcional)"));
  technique.append(buildTechnique(context.state));
  stage.append(technique);

  shell.append(stage);
  root.replaceChildren(shell);
  finalizeRender(shell, context, { zen: true });
}

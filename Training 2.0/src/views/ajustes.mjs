import { button, el, trackingUI } from "./historial.mjs";

const oneDecimal = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

export function render(root, ctx) {
  const state = ctx.state;
  const ui = trackingUI(state);
  root.append(el("h1", null, "Ajustes"));
  root.append(
    el("p", "st-sub", "Preferencias de demostración. No se escribe nada fuera de este prototipo."),
  );

  const units = el("div", "st-card");
  units.append(
    el("h2", "st-card-title", "Unidades de la demo"),
    el(
      "p",
      "st-note",
      "Los datos compartidos siguen guardados en kg y cm; cambia solo la presentación en Historial, Progreso y Antropometría.",
    ),
  );
  const choices = el("div", "st-segments");
  for (const option of [
    { id: "metric", label: "kg · cm" },
    { id: "imperial", label: "lb · in" },
  ]) {
    const active = ui.units === option.id;
    const node = button(option.label, () =>
      ctx.update((draft) => {
        trackingUI(draft).units = option.id;
      }),
    `st-segment${active ? " st-segment-active" : ""}`,
    );
    node.setAttribute("aria-pressed", String(active));
    choices.append(node);
  }
  units.append(choices);
  units.append(
    el(
      "p",
      "st-note",
      `Ejemplo con la carga de la demo: 20 kg = ${oneDecimal.format(20 * 2.2046226218)} lb · 84,5 cm = ${oneDecimal.format(84.5 / 2.54)} in.`,
    ),
  );
  root.append(units);

  const coach = el("details", "st-card st-coach");
  const summary = el("summary", "st-summary", "Coach (opcional)");
  coach.append(summary);
  coach.open = false;
  coach.append(
    el(
      "p",
      "st-note",
      "El coach es una capa opcional: puede proponer una serie o una semana, pero las reglas del prototipo validan carga, equipo, repeticiones y tiempo antes de aplicar nada.",
    ),
    el(
      "p",
      "st-note",
      "No hay modelo conectado en esta demo. No se consulta, no se envía nada y no se activa nada por defecto: la decisión final sigue siendo tuya.",
    ),
  );
  const optIn = el("label", "st-check");
  const checkbox = el("input");
  checkbox.type = "checkbox";
  checkbox.checked = ui.coachOptIn;
  checkbox.addEventListener("change", () =>
    ctx.update((draft) => {
      trackingUI(draft).coachOptIn = checkbox.checked;
    }),
  );
  optIn.append(checkbox, el("span", null, "Activar explicaciones del coach en la demo (opcional)"));
  coach.append(optIn);
  if (ui.coachOptIn) {
    coach.append(
      el(
        "p",
        "st-note st-highlight",
        "Opción activada solo en esta sesión: sigue sin haber modelo conectado ni sugerencias automáticas.",
      ),
    );
  }
  root.append(coach);
}

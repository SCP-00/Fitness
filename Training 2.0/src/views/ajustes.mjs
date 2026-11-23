import { trackingUI } from "./historial.mjs";
import { ui1 } from "./equipo.mjs";

const WEIGHT_TYPES = new Set(["weight", "body-weight", "bodyWeight", "bodyweight", "peso", "body"]);
const oneDecimal = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) {
    if (child === undefined || child === null || child === false) continue;
    node.append(child);
  }
  return node;
}

function button(label, onClick, className = "aj-btn") {
  const node = el("button", className, label);
  node.type = "button";
  if (onClick) node.addEventListener("click", onClick);
  return node;
}

function parseDecimal(raw) {
  const normalized = String(raw).trim().replace(/\s+/g, "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function latestWeight(state) {
  const rows = (state.measurements ?? [])
    .filter((row) => WEIGHT_TYPES.has(row?.type) && Number.isFinite(Number(row?.value)))
    .sort((a, b) => String(a.day).localeCompare(String(b.day)));
  if (rows.length) return rows[rows.length - 1];
  const extra = state.bodyWeight;
  if (typeof extra === "number" && Number.isFinite(extra)) {
    return { day: state.today, value: extra, source: "state.bodyWeight", external: true };
  }
  if (extra && Number.isFinite(Number(extra.value))) {
    return { day: extra.day ?? state.today, value: Number(extra.value), source: "state.bodyWeight", external: true };
  }
  return null;
}

function card(title, note) {
  const node = el("section", "aj-card");
  node.append(el("h2", "aj-card__title", title));
  if (note) node.append(el("p", "aj-note", note));
  return node;
}

function group(title, testId) {
  const node = el("section", "aj-group");
  node.setAttribute("data-testid", testId);
  node.append(el("h2", "aj-group__title", title));
  return node;
}

function field(labelText, control, help) {
  const wrapper = el("label", "aj-field");
  wrapper.append(el("span", "aj-label", labelText), control);
  if (help) wrapper.append(el("small", "aj-help", help));
  return wrapper;
}

function textInput(id, value, { type = "text", inputMode, autocomplete } = {}) {
  const input = el("input", "aj-input");
  input.id = id;
  input.type = type;
  if (inputMode) input.inputMode = inputMode;
  if (autocomplete) input.autocomplete = autocomplete;
  input.value = value ?? "";
  return input;
}

export function render(root, { state, update } = {}) {
  const ui = ui1(state);
  const shared = trackingUI(state);
  const measured = latestWeight(state);
  const view = el("div", "aj-view");
  const grid = el("div", "aj-grid");
  view.append(
    el("h1", null, "Ajustes"),
    el("p", "aj-intro", "Datos locales de demostración. Nada se envía fuera de este prototipo."),
    grid,
  );
  root.replaceChildren(view);
  const message = el("p", "aj-message", ui.ajustesMessage ?? "");
  message.setAttribute("role", "status");
  message.hidden = !ui.ajustesMessage;

  const setMessage = (text) => {
    if (!update) return;
    update((draft) => {
      ui1(draft).ajustesMessage = text;
    }, { redraw: false });
    message.textContent = text;
    message.hidden = !text;
  };

  const profileGroup = group("Perfil", "ajustes-perfil");
  const preferencesGroup = group("Preferencias", "ajustes-preferencias");
  const coachGroup = group("Coach", "ajustes-coach");
  grid.append(profileGroup, preferencesGroup, coachGroup);

  const profile = card(
    "Perfil",
    "Nombre, datos personales y peso. Solo se guarda en esta demo; el peso se comparte con Medidas.",
  );

  const name = textInput("aj-name", state.athlete ?? "", { autocomplete: "name" });
  name.addEventListener("input", () => {
    if (!update) return;
    update((draft) => {
      draft.athlete = name.value;
    }, { redraw: false });
  });
  profile.append(field("Nombre", name, "Se refleja en el saludo de Inicio al volver."));

  const birth = textInput("aj-birth", ui.profile.birthDate ?? "", { type: "date" });
  birth.addEventListener("input", () => {
    if (!update) return;
    update((draft) => {
      ui1(draft).profile.birthDate = birth.value;
    }, { redraw: false });
  });
  profile.append(field("Nacimiento", birth, "Fecha local; la demo no calcula edad automáticamente."));

  const sex = el("select", "aj-input");
  sex.id = "aj-sex";
  for (const option of [
    { value: "", label: "Sin especificar" },
    { value: "femenino", label: "Mujer" },
    { value: "masculino", label: "Hombre" },
    { value: "otro", label: "Otra / prefiero no decirlo" },
  ]) {
    const node = el("option", null, option.label);
    node.value = option.value;
    if ((ui.profile.sex ?? "") === option.value) node.selected = true;
    sex.append(node);
  }
  sex.addEventListener("change", () => {
    if (!update) return;
    update((draft) => {
      ui1(draft).profile.sex = sex.value;
    }, { redraw: false });
  });
  profile.append(field("Sexo", sex));

  const height = textInput("aj-height", ui.profileText.heightCm ?? "", { inputMode: "decimal" });
  height.addEventListener("input", () => {
    if (!update) return;
    update((draft) => {
      ui1(draft).profileText.heightCm = height.value;
    }, { redraw: false });
  });
  height.addEventListener("change", () => {
    const value = parseDecimal(height.value);
    if (height.value.trim() && value === null) {
      setMessage("Estatura: introduce un número positivo (puedes usar coma decimal).");
      return;
    }
    if (!update) return;
    update((draft) => {
      const current = ui1(draft);
      current.profile.heightCm = value;
      current.profileText.heightCm = value === null ? "" : String(value).replace(".", ",");
    }, { redraw: false });
  });
  profile.append(field("Estatura (cm)", height, "Ejemplo: 168 o 168,5."));

  const initialWeight =
    ui.profileText.weightKg !== ""
      ? ui.profileText.weightKg
      : measured && !measured.external
        ? String(measured.value).replace(".", ",")
        : "";
  const weight = textInput("aj-weight", initialWeight, { inputMode: "decimal" });
  weight.addEventListener("input", () => {
    if (!update) return;
    update((draft) => {
      ui1(draft).profileText.weightKg = weight.value;
    }, { redraw: false });
  });
  weight.addEventListener("change", () => {
    const value = parseDecimal(weight.value);
    if (weight.value.trim() && value === null) {
      setMessage("Peso: introduce un número positivo (puedes usar coma decimal).");
      return;
    }
    if (!update) return;
    update((draft) => {
      const current = ui1(draft);
      const rows = (draft.measurements ?? [])
        .filter((row) => WEIGHT_TYPES.has(row?.type))
        .sort((a, b) => String(a.day).localeCompare(String(b.day)));
      if (value === null) {
        if (rows.length) {
          const index = draft.measurements.indexOf(rows[rows.length - 1]);
          if (index >= 0) draft.measurements.splice(index, 1);
        }
        current.profileText.weightKg = "";
        current.ajustesMessage = "Registro de peso eliminado.";
      } else if (rows.length && !rows[rows.length - 1].external) {
        rows[rows.length - 1].value = value;
        rows[rows.length - 1].day = draft.today;
        rows[rows.length - 1].method = "Ajustes";
        current.profileText.weightKg = "";
        current.ajustesMessage = `Peso actualizado en Medidas: ${oneDecimal.format(value)} kg.`;
      } else if (!rows.length) {
        draft.measurements ??= [];
        draft.measurements.push({
          id: `demo-weight-${Date.now()}`,
          type: "weight",
          day: draft.today,
          value,
          unit: "kg",
          method: "Ajustes",
        });
        current.profileText.weightKg = "";
        current.ajustesMessage = `Peso guardado en Medidas: ${oneDecimal.format(value)} kg.`;
      } else {
        current.profileText.weightKg = "";
        current.ajustesMessage = "Hay un peso gestionado por Medidas; edítalo allí para evitar dos registros vigentes.";
      }
    }, { redraw: false });
    message.textContent = ui1(state).ajustesMessage ?? "";
    message.hidden = !message.textContent;
  });
  profile.append(
    field(
      "Peso (kg)",
      weight,
      measured
        ? `Origen: ${measured.external ? "registro externo" : "Medidas"} · ${String(measured.day)}. Un único registro vigente.`
        : "Se guarda como medición de peso, no como un segundo campo.",
    ),
  );

  const email = textInput("aj-email", ui.profile.email ?? "", { type: "email", autocomplete: "email" });
  email.addEventListener("input", () => {
    if (!update) return;
    update((draft) => {
      ui1(draft).profile.email = email.value;
    }, { redraw: false });
  });
  profile.append(field("Correo (opcional)", email, "Local y vacío por defecto. No se envía nada."));

  profileGroup.append(profile, message);

  const notifications = card(
    "Notificaciones",
    "Control de demo: no se solicita permiso al abrir Ajustes ni se programa ningún aviso.",
  );
  const check = el("input");
  check.type = "checkbox";
  check.id = "aj-notifications";
  check.checked = Boolean(ui.profile.notifications);
  check.addEventListener("change", () => {
    if (!update) return;
    update((draft) => {
      ui1(draft).profile.notifications = check.checked;
    }, { redraw: false });
  });
  const checkLabel = el("label", "aj-check");
  checkLabel.append(check, el("span", null, "Activar avisos en la demo"));
  notifications.append(checkLabel);
  const permissionStatus = el("p", "aj-note", ui.profile.notificationStatus || "Permiso: no solicitado.");
  notifications.append(
    permissionStatus,
    button("Comprobar permiso", async () => {
      let status;
      if (typeof Notification === "undefined") {
        status = "Este navegador no ofrece notificaciones.";
      } else {
        status = await Notification.requestPermission();
      }
      if (update) {
        update((draft) => {
          ui1(draft).profile.notificationStatus = status;
        }, { redraw: false });
      }
      permissionStatus.textContent = `Permiso: ${status}.`;
    }, "aj-btn aj-btn--ghost"),
  );
  preferencesGroup.append(notifications);

  const units = card(
    "Unidades",
    "Los datos compartidos siguen en kg y cm; cambia solo la presentación en Historial, Progreso y Antropometría.",
  );
  const segments = el("div", "aj-segments");
  for (const option of [
    { id: "metric", label: "kg · cm" },
    { id: "imperial", label: "lb · in" },
  ]) {
    const active = shared.units === option.id;
    const node = button(option.label, () => {
      if (!update) return;
      update((draft) => {
        trackingUI(draft).units = option.id;
      }, { redraw: false });
      for (const other of segments.children) {
        other.setAttribute("aria-pressed", String(other === node));
        other.classList.toggle("aj-segment--active", other === node);
      }
    }, `aj-segment${active ? " aj-segment--active" : ""}`);
    node.id = `aj-units-${option.id}`;
    node.setAttribute("aria-pressed", String(active));
    segments.append(node);
  }
  units.append(
    segments,
    el(
      "p",
      "aj-note",
      `Ejemplo: 20 kg = ${oneDecimal.format(20 * 2.2046226218)} lb · 84,5 cm = ${oneDecimal.format(84.5 / 2.54)} in.`,
    ),
  );
  preferencesGroup.append(units);

  const coach = el("details", "aj-card aj-coach");
  const summary = el("summary", "aj-summary", "Coach (opcional)");
  coach.append(summary);
  coach.open = false;
  coach.append(
    el(
      "p",
      "aj-note",
      "El coach propone; las reglas del prototipo validan carga, equipo, repeticiones y tiempo antes de aplicar nada.",
    ),
    el("p", "aj-note", "No hay modelo conectado: no se consulta ni se envía nada."),
  );
  const coachCheck = el("input");
  coachCheck.type = "checkbox";
  coachCheck.id = "aj-coach";
  coachCheck.checked = Boolean(shared.coachOptIn);
  coachCheck.addEventListener("change", () => {
    if (!update) return;
    update((draft) => {
      trackingUI(draft).coachOptIn = coachCheck.checked;
    }, { redraw: false });
  });
  const coachLabel = el("label", "aj-check");
  coachLabel.append(coachCheck, el("span", null, "Activar explicaciones del coach en la demo"));
  coach.append(coachLabel);
  coachGroup.append(coach);
}

const storageKey = "traininglab-grafito-cobre-demo-v1";
const media = "../../traininglab/apps/desktop/public/exercises/images/chest-supported-dumbbell-row/";
const previous = { weight: 20, reps: 10 };
const suggestion = { weight: 22.5, reps: 10 };
const targetSets = 3;
const initialRest = 60;
const values = new Intl.NumberFormat("es", { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat("es", { maximumFractionDigits: 2, signDisplay: "exceptZero" });
const screen = document.querySelector("#screen");
const announcement = document.querySelector("#announcement");
const dialog = document.querySelector("#dialog");

function emptySession() {
  return { startedAt: null, finishedAt: null, sets: [], rest: null };
}

function load() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (stored && Array.isArray(stored.sets)) return stored;
  } catch {
    // A fresh prototype can still open if its local data is unavailable.
  }
  return emptySession();
}

let state = load();
let lastRoute;

function save(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    const error = document.querySelector("dialog[open] .error") ?? screen.querySelector(".error");
    const message = "No se pudo guardar. Abre el prototipo en un navegador que permita guardar datos locales.";
    if (error) error.textContent = message;
    else announcement.textContent = message;
    return false;
  }
  state = next;
  return true;
}

function line(set) {
  return `${values.format(set.weight)} kg × ${set.reps}`;
}

function heading(label, title, action = "") {
  return `<div class="screen-heading">
    <div><p class="eyebrow">${label}</p><h1 tabindex="-1">${title}</h1></div>
    ${action}
  </div>`;
}

function home() {
  const progress = state.sets.length;
  const action = state.finishedAt
    ? '<a class="button primary large" href="#cierre">Ver cómo te fue <span aria-hidden="true">↗</span></a>'
    : `<button type="button" class="button primary large" data-action="start">${state.startedAt ? "Continuar sesión" : "Empezar sesión"} <span aria-hidden="true">→</span></button>`;
  return `<section class="home-hero" aria-labelledby="today-title">
    <div class="hero-content">
      <p class="eyebrow">${state.finishedAt ? "Sesión guardada" : state.startedAt ? "Sesión en curso" : "Entrenamiento de hoy"}</p>
      <h1 id="today-title" tabindex="-1">Espalda<br>en foco.</h1>
      <p class="muted">8 min previstos · Mancuernas y banco</p>
      ${action}
    </div>
    <div class="hero-image">
      <img src="${media}1.jpg" alt="Remo con mancuernas y el pecho apoyado en un banco inclinado">
      <p class="hero-caption">Remo con apoyo</p>
    </div>
  </section>
  <div class="home-detail">
    <section class="card">
      <h2>${state.finishedAt ? "Lo que registraste" : "Tu sesión"}</h2>
      <div class="movement-row">
        <img src="${media}0.jpg" alt="">
        <div><strong>Remo con apoyo</strong>
          <p class="small muted">${progress ? `${progress} de ${targetSets} series guardadas` : "3 series · 8–12 repeticiones · 60 s de descanso"}</p>
        </div>
      </div>
    </section>
    <section class="card">
      <h2>Última vez</h2>
      <p><strong class="tabular">${line(previous)}</strong> <span class="muted">· por mancuerna</span></p>
      <a class="button ghost" href="#progreso" style="margin-top:12px">Ver progreso <span aria-hidden="true">↗</span></a>
    </section>
  </div>`;
}

function secondsLeft(rest = state.rest) {
  if (!rest) return 0;
  return rest.endsAt === null ? rest.remaining : Math.max(0, Math.ceil((rest.endsAt - Date.now()) / 1000));
}

function timeLabel(seconds) {
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function fields(set) {
  return `<div class="field-grid">
    <label>Carga por mancuerna (kg)<input name="weight" inputmode="decimal" autocomplete="off" value="${values.format(set.weight)}"></label>
    <label>Repeticiones<input name="reps" inputmode="numeric" autocomplete="off" value="${set.reps}"></label>
  </div>`;
}

function session() {
  const count = state.sets.length;
  const next = state.sets.at(-1) ?? suggestion;
  const steps = Array.from({ length: targetSets }, (_, i) =>
    `<li class="${i < count ? "done" : i === count ? "current" : ""}"></li>`,
  ).join("");
  const resting = state.rest && secondsLeft() > 0;
  const active = count < targetSets;
  let controls;
  if (resting) {
    controls = `<div class="controls resting">
      <div class="rest-panel">
        <p class="saved"><strong>✓ Serie ${count} guardada</strong> · ${line(next)}</p>
        <div class="rest-main">
          <div><p class="small muted">${state.rest.endsAt === null ? "Descanso en pausa" : "Descanso"}</p>
          <p id="rest-time" role="timer" class="rest-time display-number tabular">${timeLabel(secondsLeft())}</p></div>
          <button class="button" data-action="pause">${state.rest.endsAt === null ? "Reanudar" : "Pausar"}</button>
        </div>
        <progress id="rest-track" aria-label="Tiempo de descanso restante" max="${state.rest.total}" value="${secondsLeft()}"></progress>
        <p class="small muted">Sigue la serie ${count + 1} de ${targetSets} · ${line(next)} de partida</p>
        <div class="rest-actions">
          <button class="button" data-action="extend" aria-label="Añadir 15 segundos">+15 s</button>
          <button class="button ghost" data-action="skip">Saltar descanso</button>
          <button class="button ghost" data-action="undo">Deshacer serie</button>
        </div>
      </div>
    </div>`;
  } else if (active) {
    controls = `<div class="controls ready">
      <form id="register">
        ${fields(next)}
        <p class="small control-hint">Objetivo de hoy · 8–12 repeticiones</p>
        <p class="small error" role="alert"></p>
        <div class="mobile-shelf">
          <button class="button primary large register" type="submit"><span>Registrar serie</span><kbd aria-hidden="true">Enter ↵</kbd></button>
        </div>
      </form>
    </div>`;
  } else {
    controls = `<div class="controls ready">
      <p class="saved"><strong>✓ ${targetSets} series guardadas</strong></p>
      <p class="small muted">Tu sesión está lista para cerrar.</p>
      <p class="small error" role="alert"></p>
      <div class="mobile-shelf" style="margin-top:12px">
        <button class="button primary large register" data-action="finish"><span>Terminar y ver el resumen</span><span aria-hidden="true">→</span></button>
      </div>
    </div>`;
  }
  return heading("Espalda en foco", "Remo con apoyo", active
    ? '<button class="button ghost" data-action="finish">Terminar sesión</button>'
    : "") + `<div class="session-layout">
      <section class="card board" aria-labelledby="set-heading">
        <div class="board-heading">
          <h2 id="set-heading">${resting ? "Recupera el aliento" : active ? `Serie ${count + 1} de ${targetSets}` : "Bloque completado"}</h2>
          <ol class="steps" aria-label="${count} de ${targetSets} series guardadas">${steps}</ol>
        </div>
        <p class="previous small">Última vez · <strong class="tabular">${line(previous)}</strong> <span>por mancuerna</span></p>
        ${controls}
        ${count ? history() : ""}
        <p class="board-footer small error" id="session-error" role="alert"></p>
      </section>
      <aside class="context" aria-label="Contexto del ejercicio">
        <section class="card">
          <h2>Técnica</h2>
          <img src="${media}1.jpg" alt="Posición final del remo con mancuernas apoyado en banco">
          <p class="small muted">Mantén el pecho apoyado mientras llevas los codos hacia atrás.</p>
          <button class="button ghost" data-action="technique">Ver las dos posiciones</button>
        </section>
        <section class="card">
          <h2>Por qué esta carga</h2>
          <p class="small muted">En este ejemplo, la serie anterior fue de ${line(previous)}. La propuesta es probar ${values.format(suggestion.weight)} kg por mancuerna y mantener el rango de 8–12.</p>
        </section>
      </aside>
    </div>`;
}

function history() {
  return `<section class="history" aria-labelledby="log-heading">
    <h2 id="log-heading">Series guardadas</h2>
    <ul>
      ${state.sets.map((set, index) => `<li>
        <span class="muted">Serie ${index + 1}</span><strong class="tabular">${line(set)}</strong>
        <button class="button ghost" data-action="edit" data-index="${index}" aria-label="Corregir serie ${index + 1}">Corregir</button>
      </li>`).join("")}
    </ul>
  </section>`;
}

function bestComparable(sets) {
  return sets.filter((set) => set.reps === previous.reps).reduce(
    (best, set) => !best || set.weight > best.weight ? set : best, null,
  );
}

function result() {
  const best = bestComparable(state.sets);
  const gain = best ? best.weight - previous.weight : null;
  return heading("Espalda en foco", "Sesión guardada") + `<div class="result-layout">
    <section class="card result-feature">
      <p class="eyebrow">${best ? "Remo con apoyo · comparación a 10 reps" : "Tu registro de hoy"}</p>
      <p class="display-number tabular">${best ? `${signed.format(gain)} kg` : `${state.sets.length} series`}</p>
      <h2>${best ? "por mancuerna frente a la última vez" : "de trabajo guardadas"}</h2>
      <p class="muted">${best ? `${line(previous)} → ${line(best)}` : "Tu historial conserva la carga y las repeticiones de cada serie."}</p>
      <a href="#progreso" class="button primary large">Ver en Progreso <span aria-hidden="true">↗</span></a>
    </section>
    <section class="card">
      <h2>Remo con apoyo</h2>
      <table class="log-table">
        <thead><tr><th scope="col">Serie</th><th scope="col">Kg por mancuerna</th><th scope="col">Reps</th></tr></thead>
        <tbody>${state.sets.map((set, index) => `<tr><td>${index + 1}</td><td>${values.format(set.weight)}</td><td>${set.reps}</td></tr>`).join("")}</tbody>
      </table>
      <button class="button ghost" data-action="restart" style="margin-top:16px">Volver a probar</button>
    </section>
  </div>`;
}

function progress() {
  const sample = [{ when: "Hace 2 sesiones", weight: 17.5 }, { when: "Última sesión", weight: previous.weight }];
  const best = bestComparable(state.sets);
  if (state.finishedAt && best) sample.push({ when: "Sesión de hoy", weight: best.weight });
  const max = Math.max(...sample.map(({ weight }) => weight));
  return heading("Historial del ejercicio", "Progreso") + `<div class="result-layout">
    <section class="card">
      <h2>Remo con apoyo</h2>
      <p class="small muted">Carga por mancuerna · series de 10 repeticiones</p>
      <div class="profile-meter">
        ${sample.map(({ when, weight }) => `<div class="metric">
          <span>${when}</span><strong class="tabular">${values.format(weight)} kg</strong>
          <meter class="metric-bar" aria-label="${when}" max="${max}" value="${weight}"></meter>
        </div>`).join("")}
      </div>
    </section>
    <section class="card">
      <h2>Registro de hoy</h2>
      <p class="muted">${state.finishedAt ? `${state.sets.length} series de trabajo guardadas` : "Tu sesión aparecerá aquí al terminar."}</p>
      ${state.finishedAt ? '<a class="button ghost" href="#cierre" style="margin-top:12px">Ver series de hoy</a>' : '<a class="button ghost" href="#hoy" style="margin-top:12px">Ir a Hoy</a>'}
    </section>
  </div>`;
}

function route() {
  const requested = location.hash.slice(1);
  if (requested === "progreso") return requested;
  if (requested === "cierre" && state.finishedAt) return requested;
  if (requested === "sesion" && state.startedAt && !state.finishedAt) return requested;
  return "hoy";
}

function render(focus) {
  const current = route();
  if (lastRoute !== current) {
    window.scrollTo(0, 0);
    lastRoute = current;
  }
  document.querySelectorAll(".shell nav a").forEach((link) => {
    if (link.hash === `#${current}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  screen.className = current === "sesion" ? "session-active" : "";
  screen.innerHTML = { hoy: home, sesion: session, cierre: result, progreso: progress }[current]();
  if (focus) requestAnimationFrame(() => screen.querySelector(focus)?.focus({ preventScroll: true }));
}

function notify(text) {
  announcement.textContent = text;
}

function restActions(action, keyboard) {
  const rest = state.rest;
  if (!rest) return;
  const remaining = secondsLeft(rest);
  if (action === "skip") {
    if (save({ ...state, rest: null })) {
      notify("Siguiente serie preparada.");
      render(keyboard ? '#register [name="reps"]' : undefined);
    }
  } else if (action === "extend") {
    const next = rest.endsAt === null
      ? { ...rest, remaining: remaining + 15 }
      : { ...rest, endsAt: Date.now() + (remaining + 15) * 1000 };
    if (save({ ...state, rest: { ...next, total: rest.total + 15 } })) render('[data-action="extend"]');
  } else {
    const next = rest.endsAt === null
      ? { ...rest, endsAt: Date.now() + remaining * 1000 }
      : { ...rest, remaining, endsAt: null };
    if (save({ ...state, rest: next })) render('[data-action="pause"]');
  }
}

function finish() {
  if (!save({ ...state, rest: null, finishedAt: Date.now() })) return;
  if (dialog.open) dialog.close();
  location.hash = "cierre";
}

function openDialog(title, body) {
  dialog.innerHTML = `<h2 id="dialog-title">${title}</h2>${body}`;
  dialog.showModal();
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  const keyboard = event.detail === 0;
  switch (action) {
    case "start":
      if (state.startedAt || save({ ...state, startedAt: Date.now() })) location.hash = "sesion";
      break;
    case "finish":
      if (state.sets.length === targetSets) finish();
      else openDialog("Terminar antes de tiempo", `<p>${state.sets.length
        ? `El resumen conservará ${state.sets.length} de ${targetSets} series guardadas.`
        : "Todavía no has guardado ninguna serie. Puedes continuar o volver a Hoy."}</p>
        <p class="error small" role="alert"></p><div class="dialog-actions">
        <button class="button" data-action="close" autofocus>Seguir entrenando</button>
        <button class="button primary" data-action="${state.sets.length ? "confirm-finish" : "return-home"}">${state.sets.length ? "Guardar y terminar" : "Volver a Hoy"}</button>
        </div>`);
      break;
    case "confirm-finish":
      finish();
      break;
    case "restart":
      openDialog("Volver a probar", `<p>Esto reinicia la sesión de ejemplo de este prototipo.</p>
        <p class="error small" role="alert"></p><div class="dialog-actions">
          <button class="button" data-action="close" autofocus>Conservar sesión</button>
          <button class="button primary" data-action="confirm-restart">Reiniciar ejemplo</button>
        </div>`);
      break;
    case "confirm-restart":
      if (save(emptySession())) {
        dialog.close();
        location.hash = "hoy";
      }
      break;
    case "return-home":
      dialog.close();
      location.hash = "hoy";
      break;
    case "close":
      dialog.close();
      break;
    case "pause":
    case "extend":
    case "skip":
      restActions(action, keyboard);
      break;
    case "undo":
      if (save({ ...state, sets: state.sets.slice(0, -1), rest: null })) {
        notify("Se retiró la última serie.");
        render(keyboard ? '#register [name="reps"]' : undefined);
      }
      break;
    case "edit": {
      const index = Number(button.dataset.index);
      openDialog(`Corregir serie ${index + 1}`, `<form id="edit-set" data-index="${index}">
        ${fields(state.sets[index])}
        <p class="error small" role="alert"></p>
        <div class="dialog-actions"><button class="button primary">Guardar corrección</button>
          <button type="button" class="button" data-action="close">Cancelar</button></div>
      </form>`);
      break;
    }
    case "technique":
      openDialog("Remo con apoyo", `<img src="${media}0.jpg" alt="Inicio del remo, brazos extendidos">
        <img src="${media}1.jpg" alt="Final del remo, codos hacia atrás">
        <button class="button" data-action="close" autofocus>Cerrar técnica</button>`);
      break;
  }
});

document.addEventListener("submit", (event) => {
  if (!["register", "edit-set"].includes(event.target.id)) return;
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  const weightText = String(data.get("weight")).trim();
  const repsText = String(data.get("reps")).trim();
  const weight = Number(weightText.replace(",", "."));
  const reps = Number(repsText);
  if (!/^\d{1,3}(?:[,.]\d{1,2})?$/.test(weightText) || !/^\d{1,3}$/.test(repsText) || reps < 1) {
    form.querySelector(".error").textContent = "Escribe una carga válida (por ejemplo, 22,5) y al menos una repetición.";
    return;
  }
  if (form.id === "edit-set") {
    const index = Number(form.dataset.index);
    const sets = state.sets.map((set, i) => i === index ? { ...set, weight, reps } : set);
    if (!save({ ...state, sets })) return;
    dialog.close();
    notify(`Serie ${index + 1} corregida.`);
    render(`[data-action="edit"][data-index="${index}"]`);
    return;
  }
  if (state.sets.length >= targetSets || secondsLeft()) return;
  const now = Date.now();
  const sets = [...state.sets, { weight, reps, at: now }];
  const rest = sets.length < targetSets ? { total: initialRest, endsAt: now + initialRest * 1000 } : null;
  if (!save({ ...state, sets, rest })) return;
  notify(`Serie ${sets.length} guardada.`);
  const desktop = matchMedia("(min-width: 761px)").matches;
  render(desktop ? (rest ? '[data-action="skip"]' : '[data-action="finish"]') : undefined);
});

setInterval(() => {
  if (route() !== "sesion" || !state.rest || state.rest.endsAt === null) return;
  const remaining = secondsLeft();
  if (!remaining) {
    if (!screen.querySelector("#rest-time")) return;
    notify("Descanso terminado. Siguiente serie preparada.");
    render(matchMedia("(min-width: 761px)").matches ? '#register [name="reps"]' : undefined);
    return;
  }
  const timer = screen.querySelector("#rest-time");
  const track = screen.querySelector("#rest-track");
  if (timer) timer.textContent = timeLabel(remaining);
  if (track) track.value = remaining;
}, 250);

function updateKeyboardInset() {
  const viewport = window.visualViewport;
  const inset = viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
  document.documentElement.style.setProperty("--keyboard", `${Math.round(inset)}px`);
}

window.visualViewport?.addEventListener("resize", updateKeyboardInset);
window.visualViewport?.addEventListener("scroll", updateKeyboardInset);
window.addEventListener("hashchange", () => render(
  route() === "sesion" && matchMedia("(min-width: 761px)").matches ? '#register [name="reps"]' : "h1",
));
render();

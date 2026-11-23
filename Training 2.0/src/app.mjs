import { createDemoState } from "./state/demo.mjs";

const routes = {
  "inicio": "Inicio",
  "entrenar": "Entrenar",
  "rutinas": "Rutinas",
  "equipo": "Equipamiento",
  "historial": "Historial",
  "progreso": "Progreso",
  "medidas": "Antropometría",
  "ajustes": "Ajustes"
};
const internalRoutes = new Set(["zen"]);
const state = createDemoState();
const screenRoot = document.querySelector("#screen");
const navigation = document.querySelector("#navigation");

const primary = new Set(["inicio", "entrenar", "historial", "progreso"]);
const more = document.createElement("details");
const moreLabel = document.createElement("summary");
moreLabel.textContent = "Más";
more.append(moreLabel);

for (const [id, label] of Object.entries(routes)) {
  const link = document.createElement("a");
  link.href = "#" + id;
  link.textContent = label;
  link.toggleAttribute("data-secondary", !primary.has(id));
  navigation.append(link);
  if (!primary.has(id)) more.append(link.cloneNode(true));
}
navigation.append(more);
more.addEventListener("click", (event) => {
  if (event.target.closest("a")) more.open = false;
});

function navigate(id) {
  if ((Object.hasOwn(routes, id) || internalRoutes.has(id))) location.hash = id;
}

let renderVersion = 0;
let renderedRoute;
async function render() {
  const version = ++renderVersion;
  const requested = location.hash.slice(1);
  const screen = (Object.hasOwn(routes, requested) || internalRoutes.has(requested)) ? requested : "inicio";
  for (const link of navigation.querySelectorAll("a")) {
    if (link.hash === "#" + (screen === "zen" ? "entrenar" : screen)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const view = await import("./views/" + screen + ".mjs");
  if (version !== renderVersion) return;
  const changedRoute = screen !== renderedRoute;
  renderedRoute = screen;
  screenRoot.replaceChildren();
  if (changedRoute) window.scrollTo(0, 0);
  view.render(screenRoot, {
    state, navigate,
    update(edit, { redraw = true } = {}) {
      edit(state);
      if (redraw) void render();
    },
  });
}

window.addEventListener("hashchange", render);
void render();

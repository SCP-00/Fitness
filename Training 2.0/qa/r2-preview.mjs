/**
 * R2 · local QA harness.
 * Mirrors app.mjs's render contract with one extra route (`zen`) and loads
 * zen.css itself. Owned by UI2; Sol's app.mjs/index.html remain untouched.
 */
import { createDemoState } from "../src/state/demo.mjs";
import * as entrenar from "../src/views/entrenar.mjs";
import * as zen from "../src/views/zen.mjs";

const routes = ["inicio", "entrenar", "zen", "historial"];
const state = createDemoState();
const screenRoot = document.querySelector("#screen");
const navigation = document.querySelector("#navigation");

for (const id of routes) {
  const link = document.createElement("a");
  link.href = "#" + id;
  link.textContent = id === "zen" ? "ZEN" : id;
  navigation.append(link);
}

function navigate(id) {
  if (routes.includes(id)) location.hash = id;
}

let renderVersion = 0;
async function render() {
  const version = ++renderVersion;
  const requested = location.hash.slice(1);
  const screen = routes.includes(requested) ? requested : "entrenar";
  for (const link of navigation.querySelectorAll("a")) {
    if (link.hash === "#" + screen) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const view = screen === "zen" ? zen : screen === "entrenar" ? entrenar : null;
  if (!view) {
    screenRoot.replaceChildren();
    return;
  }
  screenRoot.replaceChildren();
  view.render(screenRoot, {
    state,
    navigate,
    update(edit, { redraw = true } = {}) {
      edit(state);
      if (redraw) void render();
    },
  });
}

window.addEventListener("hashchange", render);
window.__r2 = { state, render, navigate };
void render();

import { drawFigure, roles, muscle } from "./muscles.js";
import { names, fmt, type Plan, type Slot } from "../model.js";
type P = [number, number];
const pi = Math.PI / 180;
function bone([x, y]: P, r: number, a: number): P {
  return [x + r * Math.cos(a * pi), y + r * Math.sin(a * pi)];
}
function bend([x, y]: P, [a, b]: P, half: number, side = 1): P {
  const d = Math.hypot(a - x, b - y),
    h = (side * Math.sqrt(Math.max(0, half ** 2 - d ** 2 / 4))) / d;
  return [(a + x) / 2 - (b - y) * h, (y + b) / 2 + (a - x) * h];
}
const movable =
  "squat goblet pausesquat curl hammer reversecurl pullup chinup neutral dips pushup closepush knee wall row rowpair".split(
    " ",
  );
function pose(id: string, t: number) {
  let foot: P = [121, 231],
    k = bone(foot, 44, -88),
    hip = bone(k, 46, -92),
    s = bone(hip, 61, -90),
    el = bone(s, 32, 90),
    hand = bone(el, 33, 90),
    props = "",
    floor = true,
    weight = false;
  const line = (a: P, b: P, w: number, color = "var(--muted)") =>
    `<path d="M${a}L${b}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
  const dot = (a: P, r: number, color: string) =>
    `<circle cx="${a[0]}" cy="${a[1]}" r="${r}" fill="${color}"/>`;
  const bar = (a: P) => dot(a, 7, "var(--third)");
  if (["squat", "goblet", "pausesquat"].includes(id)) {
    if (id === "pausesquat") t = Math.min(1, t * 1.15);
    k = bone(foot, 44, -88 + 31 * t);
    hip = bone(k, 46, -92 - 80 * t);
    s = bone(hip, 61, -90 + 30 * t);
    weight = id === "goblet";
    if (weight) {
      el = bone(s, 32, 62);
      hand = bone(el, 33, -86);
    } else {
      el = bone(s, 32, 64 - 67 * t);
      hand = bone(el, 33, 55 - 60 * t);
    }
  } else if (["pullup", "chinup", "neutral"].includes(id)) {
    floor = false;
    hand = [153, 39];
    s = [139 - 13 * t, 101 - 54 * t];
    el = bend(s, hand, 33);
    hip = bone(s, 61, 87);
    k = bone(hip, 46, 83);
    foot = bone(k, 44, 116);
    props = bar(hand);
  } else if (id === "dips") {
    floor = false;
    hand = [132, 106];
    s = [137 + 19 * t, 42 + 37 * t];
    el = bend(s, hand, 33);
    hip = bone(s, 61, 98 + 14 * t);
    k = bone(hip, 46, 90);
    foot = bone(k, 44, 145);
    props = bar(hand);
  } else if (["pushup", "closepush", "knee", "wall"].includes(id)) {
    const wall = id === "wall",
      knees = id === "knee",
      a = wall ? -72 + 15 * t : knees ? -35 + 24 * t : -24 + 16 * t;
    foot = wall ? [91, 231] : [38, 231];
    k = bone(foot, 44, knees ? 0 : a);
    hip = bone(k, 46, a);
    s = bone(hip, 61, a);
    hand = wall ? [201, 94] : [knees ? 170 : 179, 231];
    el = bend(s, hand, 33, 1);
    if (wall) props = line([204, 38], [204, 234], 6);
  } else if (id === "row" || id === "rowpair") {
    k = bone(foot, 44, -74);
    hip = bone(k, 46, -125);
    s = bone(hip, 61, -30);
    el = bone(s, 32, 90 + 105 * t);
    hand = bone(el, 33, 90 + 16 * t);
    weight = true;
    if (id === "row")
      props =
        line(hip, [144, 161], 12) +
        line([144, 161], [166, 231], 11) +
        line(s, [159, 132], 9) +
        line([159, 132], [141, 160], 8);
  } else {
    el = bone(s, 32, 90);
    hand = bone(el, 33, 80 - 139 * t);
    weight = true;
  }
  const direction = Math.atan2(s[1] - hip[1], s[0] - hip[0]) / pi;
  const head = bone(s, 23, direction);
  return `${floor ? line([17, 240], [252, 240], 2, "var(--grid)") : ""}${props}${line(foot, k, 12)}${line(k, hip, 16)}${line(foot, bone(foot, 14, 8), 8)}${line(hip, s, 23, "var(--second)")}${line(s, head, 8)}${dot(head, 12, "var(--txt)")}${dot(bone(head, 7, direction + 90), 2, "var(--stage)")}${line(s, el, 11, "var(--spot)")}${line(el, hand, 9, "var(--spot)")}${[hip, s, el, k, hand].map((p) => dot(p, 3, "var(--stage)")).join("")}${weight ? dot(hand, 11, "var(--third)") + dot(hand, 5, "var(--stage)") : ""}`;
}
export function demo(id: string) {
  if (!movable.includes(id)) return "";
  return `<div class="demo" data-pose="${id}"><svg viewBox="${["pushup", "knee", "closepush"].includes(id) ? "0 122 270 132" : "0 0 270 256"}" role="img" aria-label="${names[id]} · esquema lateral">${pose(id, 0)}</svg><div><button type="button" data-play>Reproducir</button><input type="range" aria-label="Fase del movimiento" value="0" min="0" max="100"></div><p class="micro">Vista lateral simplificada · desliza para explorar. Consulta las indicaciones de agarre y postura.</p></div>`;
}
function display(box: HTMLElement, v: number) {
  box.querySelector("svg")!.innerHTML = pose(box.dataset.pose!, v);
}
document.addEventListener("input", (e) => {
  const field = e.target as HTMLInputElement,
    box = field.closest<HTMLElement>(".demo");
  if (!box) return;
  box.querySelector("button")!.textContent = "Reproducir";
  display(box, Number(field.value) / 100);
});
document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest("button[data-play]"),
    box = b?.closest<HTMLElement>(".demo");
  if (!box || !b) return;
  box.dataset.token = String(Number(box.dataset.token || 0) + 1);
  const token = box.dataset.token;
  if (b.textContent === "Pausar") {
    b.textContent = "Reproducir";
    return;
  }
  b.textContent = "Pausar";
  const slider = box.querySelector("input")!,
    start =
      performance.now() -
      (Math.acos(1 - Number(slider.value) / 50) * 2000) / Math.PI;
  const step = (time: number) => {
    if (
      box.dataset.token !== token ||
      !box.isConnected ||
      b.textContent !== "Pausar"
    )
      return;
    if (box.closest("details:not([open]),dialog:not([open])")) {
      b.textContent = "Reproducir";
      return;
    }
    const v = (1 - Math.cos(((time - start) * Math.PI) / 2000)) / 2;
    slider.value = String(Math.round(v * 100));
    display(box, v);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
});
export function preview(id: string) {
  const lists = roles[id].map((x) => x.split(" ").filter(Boolean));
  const level = (key: string) => lists.findIndex((l) => l.includes(key));
  return `<div class="pattern-preview"><svg viewBox="0 0 1080 1080" role="img" aria-label="Participación muscular anterior y posterior"><g transform="translate(270 0)">${drawFigure(false, level)}</g><g transform="translate(810 0)">${drawFigure(true, level)}</g></svg><div>${lists.map((list, i) => (list.length ? `<p><b class="tone${i}">${["Principal · 1", "Secundario · ½", "Estabilizador · 0"][i]}</b>${list.map((k) => muscle[k]).join(", ")}</p>` : "")).join("")}</div></div>`;
}
export function liveMap(s: Slot, plan: Plan) {
  return `<section class="session-map"><h2>Músculos por serie</h2>${preview(s.id)}${s.id==="dbcalf"||s.id==="goblet"?'<p class="micro">El antebrazo sostiene la carga. El abdomen estabiliza el tronco. Pueden fatigarse antes que el músculo principal.</p>':""}<p class="micro">Series equivalentes por zona. El esfuerzo lo indicas en reserva. Estos valores no miden crecimiento ni activación.</p>${plan.adjusted?.includes(s.id) ? "<p>Una serie menos por trabajo muscular acumulado.</p>" : ""}</section>`;
}
export function fractional(plan: Plan) {
  const rows = Object.entries(plan.muscle_volume || {}).sort(
    (a, b) => b[1][0] + b[1][1] / 2 - a[1][0] - a[1][1] / 2,
  );
  if (!rows.length) return "";
  const max = Math.max(...rows.map(([, v]) => v[0] + v[1] / 2));
  return `<section class="baseline"><h2>Series equivalentes · 7 días</h2><p class="micro">Cada zona suma 1 por serie principal y ½ por secundaria. Los estabilizadores se muestran sin sumar. No sumes zonas para calcular las series de la sesión.</p>${rows.map(([key, [a, b]]) => `<div class="fraction"><b>${muscle[key]}</b><div><i style="width:${(100 * a) / max}%"></i><i style="width:${(50 * b) / max}%"></i></div><span>${a} + ${b} × ½ = <b>${fmt(a + b / 2)}</b></span></div>`).join("")}</section>`;
}

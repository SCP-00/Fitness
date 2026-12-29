import {sensor} from "./livePulse.js";
window.addEventListener("pagehide",()=>sensor.stop());
import {coachStudy} from "./coachStudy.js";
import {compareSymmetry,confirmReview,reviewText} from "./symmetry.js";
import {linkPanel,bindContext,sessionContext} from "./context.js";
import {foodPage,bindFood} from "./nutrition.js";
import {weekNotice,detail,volumePanel,volumeTitle} from "./volume.js";
import * as torso from "./torso.js";
import * as auto from "./automatic.js";
import * as calendar from "./planner.js";
import { localDate } from "./schedule.js";
import { dashboard, changeMark, celebration } from "./achievements.js";
import { rhythm, timeline, bindTimeline, todayRecap } from "./timeline.js";
import { bounds } from "./portrait-bounds.js";
import { evidence, bindShortcuts, reserveButtons } from "./shortcuts.js";
import {
  similarities,
  comparison,
  revise,
  revisionForm,
  weeklyReview,
} from "./review.js";
import { profileCards, inventory, bindInventory, collectInventory } from "./settings.js";
import { liveMap, preview, fractional } from "./motion.js";
import { checkIn, answers, estimateLabel } from "./response.js";
import { bindHealth, healthForm, importHealth } from "./health.js";
import { dailyForm, bindDaily, recordDaily } from "./daily.js";
import { baselineForm, saveBaseline } from "./baseline.js";
import { technique } from "./technique.js";
import { bodyLibrary, fillCorrection } from "./measure-log.js";
import { weekForm, weekView, weeklySettings } from "./week.js";
import {
  calculator,
  showAssembly,
  mounting,
} from "./kit.js";
import { muscleMap, muscle, drawFigure, roles } from "./muscles.js";
import { guide, updateGuide, submitMeasure } from "./protocol.js";
import { themeButton } from "./theme.js";

import * as lab from "./lab.js";
import {
  initialize,
  backupBar,
  backupPanel,
  readPoints,
  previewPoint,
  keepPoint,
  restorePoint,
} from "./persistence.js";
import * as m from "../model.js";
import {
  db,
  today,
  places,
  groups,
  goals,
  names,
  fmt,
  gearNames,
  metrics,
  activities,
  esc,
} from "../model.js";
import { art, icon } from "./art.js";
const main = document.querySelector("main")!,
  dialog = document.querySelector("dialog")!,
  status = document.querySelector<HTMLElement>("[role=status]")!;
const logState = { date: "", filter: "all", limit: 15 };
let selectedMark = "";
let view = "home",
  plan: m.Plan,
  index = 0,
  revision = 0,
  timeout = 0;
const nav: Record<string, string> = {
  home: "Hoy",
  bolt: "Entrenar",
  calendar: "Agenda",
  graph: "Progreso",
  food: "Nutrición",
  heart: "Músculos",
  tape: "Medidas",
  history: "Historial",
  gear: "Equipo",
  tune: "Perfil",
};
const button = (id: string, label: string, cls = "") =>
  `<button type="button" data-action="${id}" class="${cls}">${label}</button>`;
const options = (items: Record<string, string>, selected: string | number) =>
  Object.entries(items)
    .map(
      ([k, v]) =>
        `<option value="${k}" ${k === String(selected) ? "selected" : ""}>${v}</option>`,
    )
    .join("");
const select = (
  name: string,
  label: string,
  list: Record<string, string>,
  value: string | number,
) =>
  `<label>${label}<select name="${name}">${options(list, value)}</select></label>`;
function info(text: string) {
  status.textContent = text;
  clearTimeout(timeout);
  timeout = window.setTimeout(() => (status.textContent = ""), 3500);
}
function report(e: unknown) {
  const text =
    e instanceof Error ? e.message : "No se pudo completar la acción.";
  if (dialog.open) dialog.querySelector("output")!.textContent = text;
  else info(text);
}
function modal(title: string, id: string, body: string, label = "Guardar") {
  dialog.innerHTML = `<form id="${id}"><div class="spread"><h2>${title}</h2>${button("close", icon("x") + '<span class="sr">Cerrar</span>')}</div>${body}<output></output><button class="primary">${label} ${icon("check")}</button></form>`;
  dialog.showModal();
}
function profile() {
  modal("Tu perfil", "profile", profileCards(), "Guardar perfil");
}
function checkin(booked = false) {
  const workout = booked ? calendar.plannedToday() : undefined;
  const isBooking = workout?.kind === "strength";
  modal(
    isBooking ? "Ajustar sesión de la agenda" : "Ajustar sesión libre",
    isBooking ? "booking-energy" : "today",
    select(
      "energy",
      "Energía de hoy",
      {
        ready: "Me siento bien",
        low: "Prefiero algo suave",
        rest: "Hoy descanso",
      },
      today.energy,
    ) +
      `${isBooking ? '<input type="hidden" name="day" value="' + localDate() + '">' : ""}<label>Minutos disponibles<input name="minutes" inputmode="numeric" value="${isBooking ? workout.minutes : db.minutes}"></label><b>Excluir por hoy</b><p>Marca los movimientos que quieras evitar. Si sientes dolor, detén el ejercicio.</p><div class="checks">${Object.entries(
        groups,
      )
        .map(
          ([k, v]) =>
            `<label><input type="checkbox" name="blocked" value="${k}" ${today.blocked.includes(k) ? "checked" : ""}>${v}</label>`,
        )
        .join("")}</div>`,
    "Actualizar plan",
  );
}
function equipment() {
  modal(
    "Mi equipo",
    "gear",
    inventory(calculator()),
    "Guardar equipo",
  );
  bindInventory();
}
function entry(body: boolean, id = body ? "weight" : "walk") {
  const picker = select(
    "kind",
    body ? "Medida" : "Actividad",
    body ? metrics : activities,
    id,
  );
  if (body) {
    modal(
      "Nueva medida",
      "measure",
      picker + `<div id="guide">${guide(id)}</div>`,
    );
    updateGuide(dialog.querySelector("form")!);
  } else
    modal(
      "Registrar actividad",
      "activity",
      picker +
        `<p>Registra el tiempo total de la actividad.</p><label>Minutos<input inputmode="decimal" required name="amount"></label><label>Nota opcional<input name="note" maxlength="140"></label>`,
    );
}
dialog.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.form?.id === "measure" && t.name !== "kind") updateGuide(t.form);
});
import { monthView, monthLoad } from "./month.js";
import { gainPanel } from "./response.js";
import * as signals from "./signals.js";
signals.installSignals(info);
let monthDay = "";
let focusMode = localStorage.getItem("optigain-focus")==="1";
let freeDay = "";
function homeBooking(){
  const b=calendar.plannedToday();
  return view==="home" && freeDay!==localDate() && b?.kind==="strength"?b:undefined;
}
function currentLocation(){return db.live?.workout?.location??homeBooking()?.location??db.location}
function side() {
  return `<aside>${rhythm()}
 <section class="home-actions"><h2>Registro rápido</h2>${button("activity", icon("run") + "Añadir actividad" + icon("plus"), "quick")}${button("measure", icon("tape") + "Tomar medida" + icon("plus"), "quick")}</section>
 ${sessionContext()}<section><div class="spread"><h2>Tu equipo</h2>${homeBooking()?button("calendar","Agenda","link"):button("gear", "Editar", "link")}</div><p>${places[currentLocation()]} · Peso corporal</p><details class="home-kit"><summary>Ver equipo disponible</summary>${
   Object.keys(db.gear[currentLocation()])
     .map((k) => `<div class="tag">${gearNames[k].split(" ·")[0]}</div>`)
     .join("") ||
   "<p>Añade mancuernas, barras o máquinas para adaptar el plan.</p>"
 }</details></section></aside>`;
}
const scenes = new Set(Object.keys(roles));
function portrait(id?: string) {
  if (!id || !scenes.has(id)) return "";
  const sex = localStorage.getItem("fb-figure") === "woman" ? "f" : "m";
  return `<img class="athlete" alt="" data-figure="${id}" style="object-view-box:inset(${bounds[sex + "-" + id]})" src="./portraits/${sex}-${id}.png">`;
}
function figureTile(id: string) {
  const role = roles[id] || ["", "", ""];
  const [primary, secondary] = role.map((v) => v.split(" "));
  const rear = primary.some((k) =>
    [
      "trap",
      "glute",
      "ham",
      "triceps",
      "lat",
      "calf",
      "back",
      "scapula",
    ].includes(k),
  );
  return `<svg class="zone-tile" aria-hidden="true" viewBox="-540 0 1080 1080">${drawFigure(rear, (k) => (primary.includes(k) ? 0 : secondary.includes(k) ? 1 : -1))}</svg>`;
}
// Sin retratos PNG (recursos pendientes de recuperar) la interfaz usa la figura
// muscular en las tarjetas y el arte de discos en la portada. Evita imágenes rotas.
function fallbackPortrait(img: HTMLImageElement) {
  const tile = img.closest(".hero") ? art() : figureTile(img.dataset.figure || "");
  img.insertAdjacentHTML("afterend", tile);
  img.remove();
}
document.addEventListener(
  "error",
  (e) => {
    const target = e.target;
    if (target instanceof HTMLImageElement && target.classList.contains("athlete"))
      fallbackPortrait(target);
  },
  true,
);
function exerciseTile(id: string) {
  const image = portrait(id);
  return image || figureTile(id);
}
function recoveryNote(s: m.Slot) {
  const r = s.recovery;
  if (!r) return "";
  const profile =
    r.profile === "fast"
      ? "rápido"
      : r.profile === "slow"
        ? "lento"
        : "estándar";
  return `<p class="recovery-note"><strong>${muscle[r.zone]} · ${r.votes} de 3 escenarios con fatiga residual alta</strong><br>Ritmo ${profile} · ${r.samples} días valorados en 28 días. ${r.samples < 4 ? "Se requieren cuatro días para personalizar. " : ""}Estimación experimental según series, reserva y tiempo. ${s.reason === "residual" ? "Se aplaza la progresión." : ""}</p>`;
}
function cover(id?: string) {
  const img = portrait(id);
  if (!img || !id) return art();
  return `${img}<button type="button" class="watch" data-studio="${id}" aria-label="Reproducir en 3D · ${names[id]}" title="${names[id]}"><svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M5 3v14l12-7Z"/></svg>3D</button>`;
}
function bindCover() {
  const hero = main.querySelector<HTMLElement>(".hero");
  const list = main.querySelector<HTMLElement>(".agenda");
  if (!hero || !list) return;
  const first = plan.slots[0]?.id;
  let active: string | undefined = first;
  const show = (id?: string) => {
    if (active === id) return;
    active = id;
    hero.querySelectorAll(".athlete,.art,.watch").forEach((e) => e.remove());
    hero.insertAdjacentHTML("afterbegin", cover(id));
  };
  list.querySelectorAll<HTMLElement>(":scope > details > summary").forEach((summary, i) => {
    const preview = () => show(plan.slots[i]?.id);
    let timer = 0;
    summary.onmouseenter = () => {
      timer = window.setTimeout(preview, 220);
    };
    summary.onmouseleave = () => clearTimeout(timer);
    summary.onfocus = preview;
  });
}
function techniqueStudy(slot:m.Slot){
  if(slot.coachSwitch==="dbcalf")return '<p class="recovery-note"><strong>Cambio por límite del equipo.</strong> En dos sesiones alcanzaste el rango alto con al menos 2 RIR y la carga máxima disponible. El motor recalculó el trabajo a una pierna sin carga externa. Registra ambos lados como una serie con las repeticiones del lado más débil. Puedes usar Cambiar ejercicio antes de registrar.</p>';
  const cue=coachStudy(slot,db,currentLocation(),today.energy,today.blocked);
  return cue ? `<div class="grip-choice"><small>Comparación técnica · sin series extra</small><p>${cue.why}</p><button type="button" class="link" data-studio="${cue.id}">${cue.label}</button></div>` : "";
}
function gripChoice(){
  const place=currentLocation();
  if(db.live||db.technique<2)return "";
  const chosen=db.preferred?.[place]?.calves==="singlecalf";
  const relevant=plan.slots.some(s=>s.id==="dbcalf")||db.history.some(s=>s.location===place&&m.days(s.at)<=28&&s.sets.some(r=>!r.warm&&r.id==="dbcalf"));
  if(!relevant&&!chosen)return "";
  return '<section class="grip-choice"><small>Gemelos · '+places[place]+'</small><h2>'+(chosen?"Una pierna con apoyo":"¿Se agota antes el agarre?")+'</h2><p>'+(chosen?"Sin carga externa. Registra una serie tras completar ambos lados y anota las repeticiones del lado con menos repeticiones.":"Puedes priorizar la variante a una pierna con apoyo, sin sostener mancuernas. Tendrá su propio historial.")+'</p>'+button(chosen?"calves-auto":"calves-single",chosen?"Volver a selección automática":"Priorizar una pierna", "link")+'</section>';
}
function home() {
  const recap = todayRecap();
  const booked = calendar.plannedToday(), scheduledHome=homeBooking();
  const slots = plan.slots;
  return `${scheduledHome?"":calendar.reminder()}<div class="columns"><div><div class="hero">${cover(slots[0]?.id)}<div class="front"><small>${icon("bolt")} ${db.live ? "EN CURSO" : scheduledHome ? "SESIÓN PROGRAMADA" : booked ? "FUERA DE LA AGENDA" : recap ? "PRÓXIMA SESIÓN" : "SESIÓN DE HOY"}</small><h1>${!slots.length ? "Día de pausa" : scheduledHome ? calendar.title(scheduledHome) : db.focus !== "all" && slots[0].group === db.focus ? groups[db.focus] : today.energy === "low" ? "Sesión suave" : goals[db.goal]}</h1><div class="stats">${icon("time")} ${Math.ceil(plan.seconds / 60)} min aprox. · ${slots.length} ejercicios · ${m.count(plan)} series</div>${button(scheduledHome ? (slots.length?"preview-booking":"booking-energy") : slots.length ? (booked ? "free-workout" : "bolt") : "today", (scheduledHome && slots.length ? "Revisar sesión" : db.live ? "Continuar sesión" : booked && slots.length ? "Entrenar por libre" : slots.length ? "Empezar sesión" : "Revisar ajustes") + icon("go"), "primary")}</div></div>
 ${scheduledHome?calendar.reminder(true):""}${recap}${gripChoice()}${weekNotice(plan)}<section class="agenda"><div class="spread"><h2>${scheduledHome?"Ejercicios de hoy":booked?"Alternativa libre":"Tu plan"}</h2>${db.live ? "" : button(scheduledHome?"booking-energy":"today", icon("tune") + "Ajustar", "link")}</div>${slots.map((s, i) => `<details><summary><span class="num">${exerciseTile(s.id)}</span><div><h3>${names[s.id]}</h3>${s.dose&&s.dose.action!=="keep"?'<small>'+m.esc(volumeTitle(s))+'</small>':""}<p>${groups[s.group]} · ${s.grams === null ? (s.options[0] === 0 ? m.kg(s, 0) : "Calibrar carga") : m.kg(s, s.grams)}</p></div><b>${s.sets} × ${s.reps}</b>${icon("down")}</summary><p>${m.reasons[s.reason]}${s.archive_days ? " Hace "+s.archive_days+" días. Solo para calibrar." : ""} Rango orientativo de ${s.low} a ${s.high} repeticiones. Descanso de ${s.rest} s.</p>${plan.adjusted?.includes(s.id) ? "<p>Una serie menos por volumen acumulado en un músculo principal durante los últimos siete días.</p>" : ""}${detail(s,true)}${ceilingNote(s)}${techniqueStudy(s)}${recoveryNote(s)}${restNote(s)}${evidence(s)}${button("map-" + s.id, "Ver músculos", "link")}${!db.live && s.alternatives?.length ? button("swap-" + i, "Cambiar ejercicio", "link") : ""}</details>`).join("") || "<p>Descansa o revisa el equipo y los movimientos excluidos.</p>"}${plan.deferred?.length ? `<p class="micro">Límite semanal alcanzado · ${plan.deferred.map((g) => groups[g]).join(", ")}</p>` : ""}</section></div>${side()}</div>`;
}
function ceilingNote(s:m.Slot){
  if(s.reason!=="limit")return "";
  return '<p class="micro">Ya alcanzaste el límite del equipo. '+(s.id==="dbcalf"?"Si el agarre limita, prueba una pierna con apoyo desde Hoy.":s.alternatives?.length?"Revisa Cambiar ejercicio y calibra la nueva variante por separado.":"Conserva la carga y registra el esfuerzo real.")+'</p>';
}
function restNote(s: m.Slot) {
  const review=s.rest_review;
  if(review){
    const why={
      few:"Necesito al menos tres días con rendimiento sostenido para ajustar la pausa.",
      base:"La pausa base ya cubre tu mediana sin acortar el descanso.",
      mixed:"Faltan resultados consistentes con una pausa similar. Mantengo la base.",
      budget:"Alargar todas las pausas superaría el tiempo disponible.",
      extend:"Con pausas similares (±15 s) mantuviste el rendimiento en "+review.stable+" de "+review.comparable+" días. Probamos esta pausa."
    }[review.decision];
    return '<p class="micro"><b>Descanso · '+s.rest+' s</b> · '+why+'</p>'+
      '<p class="micro">En '+review.maintained+' de '+review.days+' días mantuviste las repeticiones y la reserva con esta carga.'+
      (review.typical?' Mediana de esos descansos · '+review.typical+' s.':'')+' Es una observación, no demuestra la causa.</p>';
  }
  if(!s.rest_days&&s.rest>=150&&db.goal==="muscle"){
    return '<p class="micro">Pausa de '+s.rest+' s · '+(s.rest===180?"dominadas con referencia o series recientes de menos de 8 repeticiones":(["pullup","neutral","chinup","assisted"].includes(s.id)?"tirón vertical exigente":"series cortas en un ejercicio compuesto"))+'. Puedes añadir 30 s durante la pausa.</p>';
  }
  return s.rest_days
    ? `<p class="micro">Pausa personalizada · ${s.rest} s. En ${s.rest_days} días mantuviste las repeticiones y la reserva con esta carga. Se usa la mediana de tus pausas, con un máximo de 60 s extra.</p>`
    : "";
}
function pausePanel(s: m.Slot) {
  const live = db.live!,
    last = live.session.sets.at(-1);
  const eligible = last?.id === s.id && !last.warm && last.at;
  return `<div class="pause-panel">${eligible ? `<div class="spread"><div><small>Objetivo · ${s.rest} s</small><b id="elapsed"></b></div>${button("mark-rest", live.measured == null ? "Empiezo la serie" : "Reanudar pausa", "link")}</div><progress id="pause-meter" max="${s.rest}" value="0" aria-label="Descanso transcurrido"></progress>` : ""}
<label>Descanso previo · segundos (opcional)<input name="pause" type="number" min="0" max="7200" value="${eligible ? (live.measured ?? "") : ""}" placeholder="Sin medir"></label>
${eligible ? '<p class="micro">Desde el registro anterior. Marca el inicio antes de entrenar o corrige los segundos a mano.</p>' : ""}</div>`;
}
function session() {
  const live = db.live!,
    slots = plan.slots,
    s = slots[index],
    done = m.rows(s),
    row = done.at(-1);
  const work = live.session.sets.filter((r) => !r.warm).length;
  const prep = live.session.sets.filter((r) => r.warm && r.id === s.id);
  const flag = row && (row.rir === 0 || row.reps < Math.min(s.low,s.reps));
  const change =
    !done.length && s.alternatives?.length
      ? button("swap-" + index, "Cambiar ejercicio", "link")
      : "";
  const caution = flag
    ? '<p class="notice">La última serie quedó por debajo del mínimo ajustado o al límite. Puedes reducir la exigencia, pasar al siguiente ejercicio o cerrar la sesión.</p>'
    : "";

  const r = s.recovery;
  const context =
    r || s.rest_review || s.rest_days || s.rest>=150
      ? `<details class="readiness" ${r?.hold || s.reason === "residual" ? "open" : ""}><summary>Recuperación</summary>${recoveryNote(s)}${restNote(s)}</details>`
      : "";
  const form =
    done.length >= s.sets
      ? "<p>Series completadas.</p>"
      : `<form id="set"><div class="set-target"><span>Objetivo · <b>${s.reps} rep.</b></span><span>Pausa base · ${s.rest} s</span><div>${Array.from({ length: s.sets }, (_, i) => `<i class="${i < done.length ? "complete" : i === done.length ? "next" : ""}"></i>`).join("")}</div></div><div class="inputs"><label>Carga<select required name="grams">${s.grams === null && s.options[0] !== 0 && !row ? '<option value="">Elige un peso</option>' : ""}${s.options.map((n) => `<option value="${n}" ${(row?.grams ?? s.grams) === n ? "selected" : ""}>${m.kg(s, n)}</option>`).join("")}</select></label>${s.options.length>1?'<div class="quick-load"><button type="button" data-load="-1" title="Reducir carga" aria-label="Reducir carga">− kg</button><button type="button" data-load="1" title="Aumentar carga" aria-label="Aumentar carga">+ kg</button></div>':""}<div class="counter"><label for="reps">Repeticiones</label><div><button type="button" data-step="-1" aria-label="Restar repetición">−</button><input id="reps" name="reps" inputmode="numeric" required value="${row?.reps ?? s.reps}"><button type="button" data-step="1" aria-label="Sumar repetición">+</button></div></div><div class="reserve">${select("rir", "En reserva", { "": "No sé", 0: "0 · Al límite", 1: "1", 2: "2", 3: "3", 4: "4", 5: "5 o más" }, "")}${reserveButtons()}</div></div><p class="micro">En reserva · repeticiones extra que podrías hacer con buena técnica. Si duele, detente.</p>${select("limiter","¿Qué te limitó?",{"":"Sin indicar",grip:"Agarre o antebrazos",target:"Músculo objetivo",core:"Estabilidad del torso",general:"Cansancio general"},"")}${done.length ? pausePanel(s) : estimateLabel(s) + `<div class="feelings">${checkIn(s.id)}</div>`}<button type="submit" class="primary">Registrar serie efectiva ${icon("check")}</button><button type="submit" class="link" name="warm" value="explicit">Guardar solo como calentamiento</button>${mounting(s)}</form>`;
  return `<div class="columns training${focusMode?" focus-mode":""}"><section><div class="spread"><small>SERIE ${Math.min(done.length + 1, s.sets)} DE ${s.sets}</small><button type="button" class="link" data-action="mode-focus" aria-pressed="${focusMode}">${focusMode?"Vista completa":"Modo rápido"}</button><b id="timer" role="timer"></b></div>${signals.soundPanel()}<div class="signal-tools" data-pulse><button type="button">Conectar pulsómetro</button><output></output></div><div class="move-head"><div><h1>${names[s.id]}</h1><p>${m.reasons[s.reason]}${s.archive_days ? " Hace "+s.archive_days+" días. Solo para calibrar." : ""}</p></div>${scenes.has(s.id) ? `<button class="move-preview" type="button" data-studio="${s.id}" aria-label="Ver ${names[s.id]} en 3D">${portrait(s.id)}<span>▶ 3D</span></button>` : ""}</div><div class="move-actions">${button("map-" + s.id, "Ver músculos", "link")}${change}${technique(s.id, s)}${context}</div>${s.id==="dbcalf"?"<p class=\"micro\">Si el agarre te limita, puedes priorizar gemelos a una pierna en Hoy al cerrar la sesión.</p>":s.id==="singlecalf"?"<p class=\"micro\">Con apoyo y sin peso externo · completa ambos lados antes de registrar una serie.</p>":""}${ceilingNote(s)}${techniqueStudy(s)}${evidence(s, done.length < s.sets && !flag)}${done.length < s.sets ? caution : ""}${form}${detail(s,s.dose?.action==="deload")}${prep.map((r) => `<article>Calentamiento · ${m.kg(s, r.grams)} × ${r.reps}</article>`).join("")}${done.map((r, i) => `<article>${i + 1} · ${m.kg(s, r.grams)} × ${r.reps} · RIR ${r.rir ?? "—"}</article>`).join("")}${live.session.sets.length ? button("undo", "Deshacer última serie", "link") : ""}</section><aside><section class="route"><div class="milestone"><div class="dial" style="--progress:${(100 * work) / m.count(plan)}%"><strong>${Math.round((100 * work) / m.count(plan))}%</strong></div><div><small>${work === m.count(plan) ? "PLAN COMPLETO" : "TU SESIÓN"}</small><h2>${work} de ${m.count(plan)} series</h2></div></div>${slots.map((x, i) => button("slot-" + i, `${exerciseTile(x.id)}<span>${names[x.id]}</span><b>${m.rows(x).length === x.sets ? icon("check") : m.rows(x).length + "/" + x.sets}</b>`, "quick " + (index === i ? "active" : ""))).join("")}${button("finish", live.session.sets.length ? "Finalizar sesión" : "Salir sin registrar", work === m.count(plan) ? "primary" : "finish-link")}</section>${liveMap(s, plan)}</aside></div>`;
}
function body() {
  return lab.measurements() + bodyLibrary();
}
async function render() {
  const rev = ++revision;
  const scheduledToday=view==="graph"?calendar.plannedToday():homeBooking();
  const next = await m.suggest(scheduledToday?.kind==="strength"?scheduledToday:undefined);
  if (rev !== revision) return;
  plan = next;
  main.innerHTML = `<nav><div class="brand"><img src="./mark.svg" alt="" width="40" height="40">OptiGain</div>${Object.entries(
    nav,
  )
    .map(([k, v]) => button(k, icon(k) + v, k === view ? "active" : ""))
    .join(
      "",
    )}<footer>OPTIGAIN · 0.7.6<br>${icon("check")} Datos locales</footer></nav><div class="page"><header><div><small>${new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" })}</small><h2>${view === "home" ? "Hoy" : nav[view]}</h2></div><div class="tools">${select("location", "", places, currentLocation())}${button(homeBooking()?"booking-energy":"today", icon("time") + (db.live?.workout?.minutes ?? homeBooking()?.minutes ?? db.minutes) + " min")}${button("tune", icon("tune") + goals[db.goal])}${themeButton()}</div></header>${view === "food" ? foodPage() : view === "calendar" ? (monthDay?monthView(monthDay):calendar.planner(portrait)) : view === "graph" ? gainPanel()+linkPanel() + dashboard(portrait, selectedMark) + weeklyReview() + lab.graph() + fractional(plan) + weekView(plan) + volumePanel(plan) : view === "heart" ? lab.anatomy(plan) : view === "bolt" ? session() : view === "tape" ? body() : view === "history" ? `${backupBar()}${compareSymmetry()}${timeline(logState.date)}${lab.archive()}` : home()}</div>`;
  const location = main.querySelector<HTMLSelectElement>("[name=location]")!;
  location.setAttribute("aria-label", "Lugar");
  location.disabled = !!db.live || !!homeBooking();
  if(view==="calendar"){const month=main.querySelector<HTMLElement>(".month-view"); if(month)void monthLoad(month).catch(report);else void auto.preview(main,portrait);}
  if (view === "graph") bindContext();
  if (view === "food") bindFood(()=>{render().catch(report)});
  if (view === "home") bindCover();
  sensor.attach(main.querySelector<HTMLElement>("[data-pulse]"));
  if (view === "history")
    bindTimeline(
      main.querySelector<HTMLElement>(".timeline")!,
      portrait,
      logState,
    );
  if (view === "bolt") {
    bindShortcuts(main, plan.slots[index], info);
    void showAssembly();
  }
  tick();
}
function tick() {
  if (!dialog.open && !db.live && m.rollover()) {
    auto.reconcile();
    render().catch(report);
    return;
  }

  const t = document.getElementById("timer");
  if (t && db.live) {
    const extend = main.querySelector<HTMLButtonElement>('[data-action="extend-rest"]');
    if(extend)extend.hidden=db.live.measured!=null||db.live.restUntil<=Date.now()||db.live.restUntil-Date.now()>570000||db.live.session.sets.filter(r=>!r.warm).length>=m.count(plan);
    const elapsed = document.getElementById("elapsed"),
      last = db.live.session.sets.at(-1);
    if (elapsed && last?.at) {
      const seconds =
        db.live.measured ??
        Math.max(0, Math.floor((Date.now() - Date.parse(last.at)) / 1000));
      elapsed.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}${db.live.measured == null ? "" : " · medido"}`;
      const meter=document.getElementById("pause-meter") as HTMLProgressElement;
      if(db.live.restUntil>0){
        const goal=Math.round((db.live.restUntil-Date.parse(last.at))/1000);
        if(goal>0&&goal<=7200){
          meter.max=goal;
          const caption=document.querySelector(".pause-panel small");
          if(caption)caption.textContent="Objetivo · "+goal+" s";
        }
      }
      meter.value=seconds;
      if (db.live.measured != null) {
        t.textContent = "Serie en curso";
        t.classList.remove("ticking");
        return;
      }
    }
    const left = Math.ceil((db.live.restUntil - Date.now()) / 1000);
    t.style.setProperty(
      "--rest",
      Math.min(
        100,
        Math.max(0, (100 * left) / (plan.slots[index]?.rest || 1)),
      ) + "%",
    );
    t.classList.toggle("ticking", left > 0);
    t.textContent = left > 0 ? "Descanso · " + left + " s" : "Listo";
  }
}
setInterval(tick, 500);
let scheduled: { day: string; state: m.State; plan: m.Plan } | undefined;
async function previewBooking() {
  const workout = calendar.plannedToday();
  if (workout?.kind !== "strength")
    throw Error("Vuelve a abrir la agenda de hoy.");
  const day = localDate(),
    state = db,
    rev = revision;
  const proposed = await m.suggest(workout);
  if (state !== db || rev !== revision || dialog.open || day !== localDate())
    return;
  if (!proposed.slots.length) {
    modal(
      "Sin ejercicios disponibles",
      "review-day",
      "<p>El plan de hoy queda vacío con tu energía, equipo, tiempo o límites actuales. Puedes revisar los ajustes o reprogramarlo en Agenda.</p>",
      "Revisar ajustes",
    );
    return;
  }
  scheduled = { day, state, plan: proposed };
  modal(
    "Tu sesión de hoy",
    "start-booking",
    calendar.proposal(proposed),
    "Empezar sesión",
  );
}
import {openTrip,transfer} from "./travel.js";
function action(id: string) {
  if(id==="sound-test"){void signals.testSound();return}
  if(id==="extend-rest"){
    const l=db.live;
    if(!l||l.measured!=null||l.restUntil<=Date.now()||l.restUntil-Date.now()>570000)return;
    m.save({live:{...l,restUntil:l.restUntil+30000}});
    tick();info("Pausa ampliada 30 s");return;
  }
  if(id==="calves-single"||id==="calves-auto"){
    if(db.live)return;
    const place=currentLocation(),pref={...db.preferred?.[place]};
    if(id==="calves-single")pref.calves="singlecalf";else delete pref.calves;
    m.save({preferred:{...db.preferred,[place]:pref}});
    render().catch(report);return;
  }
  if(/^month-\d{4}-\d{2}-\d{2}$/.test(id)){
    monthDay=id.slice(6);view="calendar";
    render().then(()=>window.scrollTo(0,0)).catch(report);
    return;
  }
  if(id==="calendar"||id.startsWith("pick-"))monthDay="";
  if(id==="mode-focus"){
    focusMode=!focusMode;
    main.querySelector(".training")?.classList.toggle("focus-mode",focusMode);
    const toggle=main.querySelector<HTMLButtonElement>("[data-action=mode-focus]")!;
    toggle.setAttribute("aria-pressed",String(focusMode));
    toggle.textContent=focusMode?"Vista completa":"Modo rápido";
    localStorage.setItem("optigain-focus",focusMode?"1":"0");
    return;
  }
  if(id==="home"||id==="calendar") freeDay="";
  if(id==="free-workout"&&homeBooking()){freeDay=localDate();render().catch(report);return;}
  if(id==="events"||id==="receive"||id.startsWith("trip-"))return openTrip(id,modal);
  if(id.startsWith("torso-"))return torso.blockDialog(id.slice(6),modal);
  if(id.startsWith("stopblock-")&&/^stopblock-\d{4}-\d{2}-\d{2}$/.test(id))return modal("Desactivar especialización","stopblock",'<input type="hidden" name="from" value="'+id.slice(10)+'"><p>Se mantienen las fechas, los entrenamientos registrados y la sesión abierta. Las siguientes sesiones vuelven al plan normal de torso.</p>',"Desactivar");
  if(id.startsWith("auto-")||id.startsWith("away-")||id==="alarm")return auto.configure(id,modal);
  if(id==="sync-symmetry")return modal("Conciliar con Symmetry","sync-symmetry","<p>"+reviewText()+"</p>","Confirmar");
  if (id === "calendar" || id.startsWith("pick-")) {
    const key = id === "calendar" ? localDate() : id.slice(5);
    calendar.selectDay(key);
    view = "calendar";
    render()
      .then(() => {
        const day = main.querySelector<HTMLButtonElement>(
          '.calendar-days [aria-pressed="true"]',
        );
        day?.focus({ preventScroll: true });
        if (day) window.scrollTo(0, 0);
      })
      .catch(report);
    return;
  }
  if (/^(edit|move|remove)-booking-/.test(id)) {
    calendar.editDialog(modal, id);
    if (id.startsWith("edit-"))
      calendar.toggleFields(dialog.querySelector("form")!);
    return;
  }
  if (id === "booking-energy") {
    dialog.close();
    return checkin(true);
  }
  if (id === "active-goal") return calendar.goalDialog(modal);
  if (
    id === "preview-booking" ||
    (id === "bolt" && calendar.plannedToday()?.kind === "strength")
  ) {
    void previewBooking().catch(report);
    return;
  }
  if (id === "log-booking") {
    const booking = calendar.plannedToday();
    if (booking?.kind !== "activity")
      throw Error("Vuelve a abrir la agenda de hoy.");
    entry(false, booking.sport);
    dialog.querySelector<HTMLInputElement>('[name="amount"]')!.value = String(
      booking.minutes,
    );
    return;
  }
  if (id === "free-workout") id = "bolt";
  if (id.startsWith("show-marks-")) {
    selectedMark = id.slice("show-marks-".length);
    view = "graph";
    render()
      .then(() => document.getElementById("mark-select")?.focus())
      .catch(report);
    return;
  }
  if (/^day-\d{4}-\d{2}-\d{2}$/.test(id)) {
    Object.assign(logState, { date: id.slice(4), filter: "all", limit: 15 });
    view = "history";
    render().catch(report);
    return;
  }
  if (id === "history")
    Object.assign(logState, { date: "", filter: "all", limit: 15 });
  if (id.startsWith("revise-"))
    return modal(
      "Revisar sesión",
      "revision",
      revisionForm(Number(id.slice(7))),
      "Guardar versión",
    );
  if (id === "mark-rest" && db.live) {
    const live = db.live,
      last = live.session.sets.at(-1);
    if (!last?.at || last.warm || last.id !== plan.slots[index].id) return;
    const measured =
      live.measured == null
        ? Math.floor((Date.now() - Date.parse(last.at)) / 1000)
        : undefined;
    if (
      measured != null &&
      (!Number.isFinite(measured) || measured < 0 || measured > 7200)
    )
      return info("Revisa la pausa y escribe los segundos manualmente.");
    m.save({ live: { ...live, measured } });
    document.querySelector<HTMLInputElement>("#set [name=pause]")!.value =
      String(measured ?? "");
    document.querySelector<HTMLButtonElement>(
      '[data-action="mark-rest"]',
    )!.textContent = measured == null ? "Empiezo la serie" : "Reanudar pausa";
    tick();
    return;
  }
  if (id.startsWith("map-")) {
    lab.filter("movement", id.slice(4));
    view = "heart";
    render().catch(report);
    return;
  }
  if (id.startsWith("swap-")) {
    const slot = plan.slots[Number(id.slice(5))];
    if (db.live && m.rows(slot).length)
      return info("Ya registraste trabajo en este movimiento.");
    const choices = Object.fromEntries(
      similarities(slot).map(({ x, caption }) => [
        x.id,
        names[x.id] + " · " + caption,
      ]),
    );
    modal(
      "Alternativas",
      "swap",
      select(
        "alternative",
        "Movimiento para " + places[currentLocation()],
        choices,
        slot.id,
      ) +
        `<div id="swap-preview"></div><input type="hidden" name="group" value="${slot.group}"><p>${db.live ? "Solo cambia esta sesión. Se conserva el calentamiento y el historial de cada variante." : "Elige una variante del mismo grupo. Se guardará en este lugar con su propia carga."}</p>`,
      db.live ? "Cambiar solo hoy" : "Guardar para " + places[currentLocation()],
    );
    const field =
      dialog.querySelector<HTMLSelectElement>("[name=alternative]")!;
    const refresh = () => {
      const choice = [slot, ...(slot.alternatives || [])].find(
        (x) => x.id === field.value,
      )!;
      dialog.querySelector("#swap-preview")!.innerHTML =
        `<small>${gearNames[choice.gear] || "Peso corporal"} · nivel ${choice.level}/3</small>${comparison(slot, choice.id)}${preview(choice.id)}${technique(choice.id)}`;
    };
    field.onchange = refresh;
    refresh();
    return;
  }

  if (db.live && ["today", "gear", "tune"].includes(id))
    return info("Termina la sesión antes de cambiar el plan.");
  if (id === "backups") {
    modal("Copias de seguridad", "backups", backupPanel(), "Restaurar copia");
    void readPoints(dialog.querySelector("form")!);
    return;
  }
  if (id === "close") return dialog.close();
  if (id === "health") {
    modal(
      "Importar de Apple Salud",
      "health",
      healthForm(),
      "Añadir al diario",
    );
    return bindHealth(dialog.querySelector("form")!);
  }
  if (id === "daily" || id.startsWith("journal-")) {
    modal("Diario de recuperación", "daily", dailyForm());
    bindDaily(dialog.querySelector("form")!);
    if (id.startsWith("journal-")) {
      const day = dialog.querySelector<HTMLSelectElement>("#daily select")!;
      day.value = id.slice(8);
      day.dispatchEvent(new Event("change"));
    }
    return;
  }
  if (id === "baseline" && !db.live)
    return modal("Actualizar referencias", "baseline", baselineForm());
  if (id === "week") {
    if (db.live) return info("Finaliza la sesión antes de ajustar la semana.");
    return modal("Límites y rotación", "week", weekForm(), "Guardar límites");
  }
  if (id === "tune") return profile();
  if (id === "today") return checkin();
  if (id === "gear") return equipment();
  if (id === "activity") return entry(false);
  if (id.startsWith("amend-")) {
    const original = db.entries.find((e) => e.id === id.slice(6));
    if (!original?.sample) return;
    entry(true, original.kind);
    fillCorrection(dialog.querySelector("form")!, original);
    return;
  }
  if (id.startsWith("measure")) return entry(true, id.split("-")[1]);
  if (id === "bolt") {
    if (!plan.slots.length) return checkin();
    m.start(plan);
    view = "bolt";
    index = Math.max(
      0,
      plan.slots.findIndex((s) => m.rows(s).length < s.sets),
    );
  } else if (id.startsWith("slot-")) index = Number(id.slice(5));
  else if (id === "undo") {
    const last = db.live?.session.sets.at(-1);
    if (last)
      index = Math.max(
        0,
        plan.slots.findIndex((s) => s.id === last.id),
      );
    m.undo();
  } else if (id === "finish")
    return modal(
      "Cerrar sesión",
      "finish",
      `<p>Se guardarán las ${db.live?.session.sets.length} series registradas. Los ejercicios sin completar se omitirán.</p>`,
      "Confirmar",
    );
  else view = id;
  render().catch(report);
}
document.addEventListener("click", (e) => {
  const control = (e.target as Element).closest("button");
  if (control?.hasAttribute("data-dismiss-award")) {
    control.closest(".celebrate")?.remove();
    main.querySelector<HTMLButtonElement>(".hero .primary")?.focus();
    return;
  }
  if (control?.hasAttribute("data-preserve") && control.form) {
    void keepPoint(control.form);
    return;
  }
  if (control?.dataset.figure) {
    if (control.getAttribute("aria-pressed") === "true") return;
    const box = document.querySelector<HTMLElement>("#map-panel")!;
    const expanded =
      box.querySelector("[data-zoom]")?.getAttribute("aria-pressed") === "true";
    localStorage.setItem("fb-figure", control.dataset.figure);
    box.innerHTML = muscleMap(lab.movement);
    if (expanded) box.querySelector<HTMLButtonElement>("[data-zoom]")?.click();
    box
      .querySelector<HTMLButtonElement>('[data-figure][aria-pressed="true"]')
      ?.focus({ preventScroll: true });
    return;
  }
  if (control?.hasAttribute("data-zoom")) {
    const big = control.getAttribute("aria-pressed") !== "true";
    control.setAttribute("aria-pressed", String(big));
    control.textContent = big ? "Reducir" : "Ampliar";
    return;
  }
  if(control?.dataset.load){
    const field=main.querySelector<HTMLSelectElement>("#set [name=grams]")!;
    if(!field.value)return info("Primero elige la carga que utilizaste.");
    const options=Array.from(field.options).filter(o=>o.value!=="").map(o=>Number(o.value)).sort((a,b)=>a-b);
    const next=options[options.indexOf(Number(field.value))+Number(control.dataset.load)];
    if(next===undefined)return info("Límite del equipo disponible");
    field.value=String(next);
    field.dispatchEvent(new Event("change",{bubbles:true}));
    return;
  }
  if (control?.dataset.step) {
    const field = document.querySelector<HTMLInputElement>("#reps")!;
    field.value = String(
      Math.min(
        999,
        Math.max(1, (Number(field.value) || 0) + Number(control.dataset.step)),
      ),
    );
    return;
  }
  const id = control?.dataset.action;
  if (id)
    try {
      action(id);
    } catch (e) {
      report(e);
    }
});
document.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement;
  if(t.id==="signal-level")return signals.setLevel(t.value);
  if (t.name === "category" && t.form?.id === "edit-booking")
    return calendar.toggleFields(t.form);
  if (t.id === "mark-select") {
    selectedMark = t.value;
    changeMark(t.value, portrait);
    return;
  }
  if (t.id === "points" && t.form) {
    void previewPoint(t.form, Number(t.value));
    return;
  }
  if (t.dataset.lab) {
    lab.filter(t.dataset.lab, t.value);
    render().catch(report);
    return;
  }
  if (t.name === "location") {
    m.save({ location: t.value });
    render().catch(report);
  }
  if (t.name === "tools") {
    const input = dialog.querySelector<HTMLInputElement>(
      "[name=" + t.value + "]",
    );
    if (input) input.hidden = !t.checked;
  }
  if (t.name === "kind" && metrics[t.value]) {
    dialog.querySelector("output")!.textContent = "";
    document.getElementById("guide")!.innerHTML = guide(t.value);
    updateGuide(t.form!);
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target as HTMLFormElement,
    d = new FormData(f),
    v = (k: string) => String(d.get(k) ?? "");
  try {
    let summary = "";
    switch (f.id) {
      case "events":case "trip":case "receive":case "approve-trip":{
        const submit=f.querySelector<HTMLButtonElement>("button.primary")!;
        if(submit.disabled)return;
        submit.disabled=true;
        try{
          if(!await transfer(f,d,modal)||!f.isConnected)return;
          info(f.id==="approve-trip"?"Sesión incorporada":"Archivo preparado");
        }finally{submit.disabled=false}
        break;
      }
      case "torso": info(torso.commitBlock(d));break;
      case "stopblock": torso.stopBlock(v("from")); info("Bloque desactivado");break;
      case "auto":case "away":case "alarm":
        info(auto.submit(f.id,d));
        break;
      case "sync-symmetry":
        confirmReview();
        info("Historial conciliado");
        break;
      case "edit-booking":
      case "move-booking":
      case "remove-booking":
        calendar.submitBooking(f.id, d);
        info(
          f.id === "remove-booking"
            ? "Plan retirado"
            : f.id === "move-booking"
              ? "Plan reprogramado"
              : "Plan guardado",
        );
        break;
      case "active-goal":
        m.save({
          activeDaysGoal: v("days")
            ? m.parseNumberInput(v("days"), 1, 7, true)
            : undefined,
        });
        break;
      case "review-day":
        dialog.close();
        return checkin(true);
      case "booking-energy":
        calendar.adjustBudget(
          v("day"),
          m.parseNumberInput(v("minutes"), 5, 180, true),
        );
        m.setToday(v("energy"), d.getAll("blocked").map(String));
        break;
      case "start-booking": {
        const workout = calendar.plannedToday();
        if (
          !scheduled ||
          scheduled.state !== db ||
          scheduled.day !== localDate() ||
          workout?.kind !== "strength"
        )
          throw Error("El día o el plan cambió. Cierra y revisa la agenda.");
        m.start(scheduled.plan, { day: scheduled.day, workout });
        scheduled = undefined;
        index = 0;
        view = "bolt";
        break;
      }
      case "backups":
        void restorePoint(f);
        return;
      case "swap":
        if (db.live) {
          if (v("alternative") !== plan.slots[index].id) {
            const submit =
              f.querySelector<HTMLButtonElement>("button.primary")!;
            submit.disabled = true;
            try {
              await m.substitute(v("group"), v("alternative"));
            } finally {
              submit.disabled = false;
            }
          }
          break;
        }
        m.save({
          preferred: {
            ...db.preferred,
            [currentLocation()]: {
              ...db.preferred?.[currentLocation()],
              [v("group")]: v("alternative"),
            },
          },
        });
        break;
      case "health":
        importHealth(f);
        info("Diario actualizado");
        break;
      case "daily":
        recordDaily(d);
        break;
      case "revision":
        revise(d);
        info("Historial revisado");
        break;
      case "baseline":
        saveBaseline(d);
        break;
      case "week":
        m.save({ week: weeklySettings(d) });
        break;
      case "profile":
        m.save({
          goal: v("goal"),
          focus: v("focus"),
          technique: Number(v("technique")),
          condition: Number(v("condition")),
        });
        break;
      case "today":
        m.save({ minutes: m.parseNumberInput(v("minutes"), 5, 180, true) });
        m.setToday(v("energy"), d.getAll("blocked").map(String));
        break;
      case "gear":
        m.save(collectInventory(f));
        info("Equipo actualizado");
        break;
      case "measure": {
        const { kind, raw, data } = submitMeasure(f);
        m.record(kind, raw, v("note"), data, f.dataset.amend);
        lab.filter("metric", kind);
        info("Medida guardada");
        break;
      }
      case "activity":
        m.record(v("kind"), v("amount"), v("note"));
        Object.assign(logState, { date: "", filter: "all", limit: 15 });
        info("Registro guardado");
        break;
      case "set": {
        const warm = e.submitter instanceof HTMLButtonElement && e.submitter.name === "warm" && e.submitter.value === "explicit";
        const s = plan.slots[index];
        if(f !== document.getElementById("set")) return;
        m.log(
          s,
          Number(v("grams")),
          v("reps"),
          v("rir"),
          warm,
          answers(s.id, d),
          v("pause"),
          v("limiter"),
        );
        const record=signals.afterSet(warm,m.rows(s).length===s.sets);
        info(
          record ? "¡Récord de repeticiones! "+names[s.id]+" · "+v("reps")+" a igual carga" :
          warm
            ? "Calentamiento guardado"
            : `${names[s.id]} · Serie ${m.rows(s).length} de ${s.sets} guardada`,
        );
        if (m.rows(s).length === s.sets) {
          const next = plan.slots.findIndex((x) => m.rows(x).length < x.sets);
          if (next >= 0) index = next;
        }
        break;
      }
      case "finish":
        if (db.live) {
          const { session, plan } = db.live;
          m.finish();
          if(session.sets.some(r=>!r.warm))signals.finished();
          if (session.sets.length)
            summary = celebration(db.history[0], m.count(plan));
        }
        view = "home";
        break;
    }
    dialog.close();
    const reopen =
      !!document.querySelector("#lever[open]") && f.id === "measure";
    render()
      .then(() => {
        if (view === "calendar")
          main
            .querySelector<HTMLButtonElement>(
              '.calendar-days [aria-pressed="true"]',
            )
            ?.focus({ preventScroll: true });
        if (summary && view === "home" && !db.live) {
          main.querySelector("header")?.insertAdjacentHTML("afterend", summary);
          main.querySelector<HTMLElement>(".celebrate")?.focus();
        }
        if (reopen) {
          const panel = document.querySelector<HTMLDetailsElement>("#lever");
          if (panel) {
            panel.open = true;
            panel.scrollIntoView({ block: "center" });
          }
        }
      })
      .catch(report);
  } catch (e) {
    report(e);
  }
});
initialize()
  .then(()=>{auto.reconcile();auto.notify(info);void auto.syncReminder();setInterval(()=>{auto.notify(info);void auto.syncReminder();},15000);return render()})
  .then(() => {
    if (main.querySelector(".hero"))
      return (
        window as Window & {
          __TAURI__?: { core: { invoke: (cmd: string) => Promise<void> } };
        }
      ).__TAURI__?.core.invoke("rendered");
  })
  .catch((err) => {
    main.textContent =
      err === "already_open"
        ? "OptiGain ya está abierto en otra ventana. Usa esa ventana para continuar."
        : "No se pudo abrir el registro local. Conserva el perfil de Windows y la carpeta private. Revisa el espacio y la versión de la aplicación.";
    report(err);
  });

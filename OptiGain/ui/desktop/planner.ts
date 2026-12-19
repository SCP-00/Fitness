import {
  db,
  places,
  groups,
  activities,
  save,
  parseNumberInput,
  type Plan,
  names,
  today,
  count,
} from "../model.js";
import {
  calendarFacts,
  goalStats,
  localDate,
  monday,
  noon,
  offset,
  status,
  updateCalendar,
  validAgenda,
  validDay,
  type Booking,
} from "./schedule.js";
import { icon } from "./art.js";

import {weekNotice,detail} from "./volume.js";
import {blockPanel,rationale} from "./torso.js";
import {controls} from "./automatic.js";
type Portrait = (id: string) => string;
type Item = ReturnType<typeof status>;
const focusNames: Record<string, string> = { all: "Equilibrada", ...groups };
const sample: Record<string, string> = {
  all: "goblet",
  push: "pushup",
  pull: "row",
  arms: "curl",
  legs: "squat",
  hips: "hinge",
  core: "deadbug",
  calves: "calf",
};
const dayNames = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const button = (action: string, label: string, cls = "") =>
  `<button type="button" data-action="${action}" class="${cls}">${label}</button>`;
const label = (key: string) =>
  noon(key).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
const short = (key: string) =>
  noon(key).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
export const title = (b: Booking) =>
  b.kind === "rest"
    ? "Descanso"
    : b.kind === "activity"
      ? activities[b.sport]
      : (b.split==="upper"?"Torso"+(b.torso?" "+b.torso:""):b.split==="lower"?"Piernas y abdomen":b.split==="full"?"Cuerpo completo":"Fuerza · " + focusNames[b.focus]);
const subtitle = (b: Booking) =>
  b.kind === "rest"
    ? "Día reservado sin entrenamiento"
    : b.kind === "activity"
      ? b.minutes + " min"
      : (b.movedFrom?"Movida del "+short(b.movedFrom)+" · ":"")+places[b.location] + " · Hasta " + b.minutes + " min";
const symbol = (b?: Booking) =>
  b?.kind === "rest"
    ? "moon"
    : b?.kind === "strength"
      ? "bolt"
      : b
        ? "run"
        : "plus";
const actual = ({ f }: Item) =>
  [
    f?.sets ? f.sets + (f.sets === 1 ? " serie" : " series") : "",
    f?.minutes ? f.minutes + " min de actividad" : "",
  ]
    .filter(Boolean)
    .join(" · ");
const stateText = (key: string, item: Item) =>
  item.live
    ? "En curso"
    : item.logged || (item.b?.kind==="strength" && item.b.automatic && item.f?.sets)
      ? "Con registro"
      : item.b?.kind === "rest"
        ? "Descanso"
        : item.b
          ? key < localDate()
            ? item.b.kind==="strength"&&item.b.handled?"Reprogramada":"Sin vincular"
            : "Programado"
          : item.f
            ? "Con registro"
            : "Libre";
let selected = "";
export function selectDay(key: string) {
  if (!validDay(key)) throw Error("Revisa la fecha.");
  selected = key;
}
export function booking(key: string) {
  return validAgenda(db.agenda ?? {}) ? db.agenda?.[key] : undefined;
}
export function plannedToday() {
  const key = localDate();
  const b = booking(key);
  if(b?.kind==="strength"&&b.automatic&&calendarFacts(db).get(key)?.sets)return;
  return b && !db.live && !status(db, key, calendarFacts(db)).logged
    ? b
    : undefined;
}
function todayAction(b: Booking) {
  if (db.live) return "";
  if (b.kind === "strength")
    return button("preview-booking", "Revisar sesión " + icon("go"), "primary");
  if (b.kind === "activity")
    return button(
      "log-booking",
      "Registrar actividad " + icon("go"),
      "primary",
    );
  return button("today", "Revisar energía", "link");
}
export function reminder(showPlan=false) {
  const b = plannedToday();
  if (!b) return "";
  return `<section class="calendar-note ${showPlan?"agenda-strip":""}"><div><small>Agenda de hoy</small>${showPlan?"":"<h2>"+title(b)+"</h2>"}<p>${subtitle(b)}</p></div><div>${showPlan?button("free-workout","Ver sesión libre","link"):todayAction(b)}${button("calendar", "Ver agenda", "link")}</div></section>`;
}

export function planner(portrait: Portrait) {
  if (!validAgenda(db.agenda ?? {}))
    return "<section>Agenda incompatible. Revisa tu copia en Historial.</section>";
  const now = localDate(),
    key = selected || now,
    first = monday(key),
    last = offset(first, 6);
  const facts = calendarFacts(db),
    dates = Array.from({ length: 7 }, (_, i) => offset(first, i));
  const item = status(db, key, facts),
    { b, locked, live, logged } = item;
  const rows = dates.map((date) => ({ date, ...status(db, date, facts) }));
  const target =
    db.activeDaysGoal &&
    Number.isInteger(db.activeDaysGoal) &&
    db.activeDaysGoal > 0 &&
    db.activeDaysGoal <= 7
      ? db.activeDaysGoal
      : undefined;
  const activeCount = rows.filter((r) => r.f).length;
  const { count: n, streak } = goalStats(facts, now, target ?? 7);
  const entries = rows.filter((r) => r.b || r.f || r.live);
  const booked = rows.filter((r) => r.b && r.b.kind !== "rest" && !(r.b.kind==="strength" && r.b.handled));
  const minutes = booked.reduce(
    (total, r) => total + (r.b && r.b.kind !== "rest" ? r.b.minutes : 0),
    0,
  );
  const selectedDate = key === now ? "Hoy · " + label(key) : label(key);
  const pending = b && !(b.kind==="strength"&&b.handled) && !locked && key < now && b.kind !== "rest";
  const dayControls = [
    live ? button("bolt", "Continuar sesión", "primary") : "",
    b && b.kind!=="strength" && key === now && !locked ? todayAction(b) : "",
    !b && !locked && key >= now
      ? button("edit-booking-" + key, icon("plus") + "Programar", "primary")
      : "",
    b && !locked && key >= now ? button("edit-booking-" + key, "Editar") : "",
    b && !locked
      ? button("move-booking-" + key, pending ? "Reprogramar" : "Mover")
      : "",
    b && !locked ? button("remove-booking-" + key, "Quitar") : "",
    item.f ? button("day-" + key, "Ver historial " + icon("go")) : "",
  ].join("");
  const figure = b?.kind === "strength" ? portrait(sample[b.focus]) : "";
  return `<section class="planner">
    <div class="calendar-top"><div><small>Semana de entrenamiento</small><h2>${short(first)}${first.slice(0, 4) !== last.slice(0, 4) ? " de " + first.slice(0, 4) : ""} – ${short(last)} de ${last.slice(0, 4)}</h2></div>
    <div class="week-step">${button("month-"+key,"Mes")}
    <button type="button" data-action="pick-${offset(key, -7)}" aria-label="Semana anterior">${icon("go")}</button>
    ${button("pick-" + now, "Hoy")}
    <button type="button" data-action="pick-${offset(key, 7)}" aria-label="Semana siguiente">${icon("go")}</button></div></div>
    ${controls(first)}<div class="calendar-days">${rows
      .map((row, i) => {
        const { date, b, f, live } = row;
        const caption = live ? "En curso" : f?.sets ? "Hecho" : b?.kind==="strength" ?
          b.handled ? "Movida" : b.split==="upper" ? "Torso" : b.split==="lower" ? "Piernas" : b.split==="full" ? "Completo" : "Fuerza" :
          b?.kind==="rest" ? "Descanso" : b || f ? "Actividad" : date < now ? "Sin datos" : "Libre";
        return `<button type="button" data-action="pick-${date}" aria-pressed="${date === key}" ${date === now ? 'aria-current="date"' : ""} aria-label="${label(date)} · ${b ? title(b) + " · " : ""}${stateText(date, row)}">
        <span>${date === now ? "Hoy" : dayNames[i]}</span><b>${noon(date).getDate()}</b>
        <i class="${live ? "current" : f ? "done" : (b?.kind ?? "free")}">${icon(live ? "time" : f ? "check" : !b && date < now ? "history" : symbol(b))}</i><strong>${caption}</strong>
      </button>`;
      })
      .join("")}</div>
    <div class="week-guide">${booked.length ? "Elige un día para ver o editar la sesión." : "Pulsa «Sugerir días y ejercicios» para organizar la semana o elige un día para programarlo."} Libre admite cambios. Descanso reserva el día.</div>
  </section>
  <div class="calendar-split">
    <section class="calendar-feature ${figure ? "with-figure" : ""}" aria-live="polite">
      ${figure || '<div class="calendar-emblem">' + icon(b ? symbol(b) : item.f ? "check" : "calendar") + "</div>"}
      <small>${selectedDate}</small>
      <h2>${b ? title(b) : live ? "Sesión en curso" : item.f ? "Día activo" : key < now ? "Sin registros" : "Sin plan para este día"}</h2>
      <p>${b ? subtitle(b) : key < now || item.f || live ? "" : "Elige fuerza, una actividad o un descanso."}</p>
      ${b?.kind==="strength" && key===now && !locked && !db.live ? todayAction(b) : ""}
      ${item.f ? `<p class="calendar-fact">${actual(item)}${logged ? " · Registro vinculado" : b ? " · Fuera del plan" : ""}</p>` : ""}
      ${pending ? "<p>Sin registro vinculado. Puedes mover el plan a un día libre.</p>" : ""}
      ${b?.kind === "strength" && !locked && key >= now ? '<p class="forecast" data-forecast="'+key+'">Calculando ejercicios…</p><p class="micro">Series × repeticiones. Se ajustan al iniciar según tu recuperación y registros.</p>' : ""}
      <div class="calendar-actions">${dayControls}${b?.kind==="strength"&&!locked&&!item.f?.sets&&key>=now&&!db.live?button("trip-"+key,"Llevar al móvil","link"):""}</div>
    </section>
    <section class="calendar-goal"><small>Actividad · semana actual</small>
      <div><div class="goal-ring" style="--fill:${Math.min(100, (100 * n) / (target ?? 7))}%"><b>${n}${target ? " / " + target : ""}</b></div>
      <div><h2>Días con registro</h2><p>${target ? (streak ? "Racha · " + streak + (streak === 1 ? " semana" : " semanas") : "Meta de " + target + (target === 1 ? " día" : " días")) : "Sin meta semanal"}</p></div></div>
      ${button("active-goal", target ? "Editar meta" : "Elegir mi meta", "link")}</section>
  </div>
  ${blockPanel(first)}
  <section class="calendar-list"><div class="spread"><h2>Tu agenda</h2><span>${minutes} min previstos · ${activeCount} ${activeCount === 1 ? "día activo" : "días activos"}</span></div>
    ${
      entries
        .map(
          (
            r,
          ) => `<button type="button" data-action="pick-${r.date}" class="plan-row" aria-pressed="${r.date === key}">
       <span>${short(r.date)}</span><div><b>${r.b ? title(r.b) : r.live ? "Sesión abierta" : "Actividad registrada"}</b><p>${r.b ? subtitle(r.b) : actual(r)}${r.b && r.f ? " · " + actual(r) : ""}</p>${r.b?.kind==="strength"&&r.date>=now&&!r.locked?'<p class="forecast" data-forecast="'+r.date+'">Calculando…</p>':""}</div><span>${stateText(r.date, r)}</span>${icon("go")}
    </button>`,
        )
        .join("") ||
      "<p>Selecciona un día del calendario para añadir tu primer plan.</p>"
    }
    ${db.live ? "" : button("week", "Límites y rotación del motor", "link")}
  </section>`;
}

type Modal = (title: string, id: string, body: string, confirm: string) => void;
const options = (data: Record<string, string>, current: string) =>
  Object.entries(data)
    .map(
      ([key, name]) =>
        `<option value="${key}" ${key === current ? "selected" : ""}>${name}</option>`,
    )
    .join("");
export function toggleFields(form: HTMLFormElement) {
  const kind = (form.elements.namedItem("category") as HTMLSelectElement).value;
  for (const field of form.querySelectorAll<HTMLElement>("[data-for-kind]")) {
    field.hidden = !field.dataset.forKind!.split(" ").includes(kind);
    for (const c of field.querySelectorAll<
      HTMLInputElement | HTMLSelectElement
    >("input,select"))
      c.disabled = field.hidden;
  }
}
export function editDialog(modal: Modal, id: string) {
  const key = id.slice(-10),
    b = booking(key);
  if (!validDay(key)) throw Error("Revisa la fecha.");
  const date = `<input type="hidden" name="from" value="${key}"><p>${label(key)}</p>`;
  if (id.startsWith("remove-booking-") && b)
    return modal(
      "¿Quitar el plan?",
      "remove-booking",
      date +
        `<b>${title(b)}</b><p>Se conservarán todos los registros de entrenamiento.</p>`,
      "Quitar del calendario",
    );
  if (id.startsWith("move-booking-") && b) {
    let free = offset(
      key < localDate() ? localDate() : key,
      key < localDate() ? 0 : 1,
    );
    while (
      db.agenda?.[free] ||
      (db.live && localDate(new Date(db.live.session.at)) === free)
    )
      free = offset(free, 1);
    return modal(
      "Mover plan",
      "move-booking",
      date +
        `<b>${title(b)} · ${subtitle(b)}</b><label>Nueva fecha<input type="date" name="destination" required min="${localDate()}" value="${free}"></label><p>Elige un día libre, incluso de otra semana. El historial se conserva en la fecha original.</p>`,
      "Mover plan",
    );
  }
  modal(
    b ? "Editar plan" : "Programar día",
    "edit-booking",
    date +
      `<label>Tipo de plan<select name="category">${options({ strength: "Fuerza", activity: "Actividad", rest: "Descanso" }, b?.kind ?? "strength")}</select></label>
    <div data-for-kind="strength"><label>Sesión<select name="split">${options({full:"Cuerpo completo",upper:"Torso",lower:"Piernas y abdomen"},b?.kind==="strength"?b.split??"full":"full")}</select></label><label>Prioridad<select name="priority">${options(focusNames, b?.kind === "strength" ? b.focus : db.focus)}</select></label>
    <label>Lugar<select name="venue">${options(places, b?.kind === "strength" ? b.location : db.location)}</select></label></div>
    <label data-for-kind="activity">Actividad<select name="sport">${options(activities, b?.kind === "activity" ? b.sport : "walk")}</select></label>
    <label data-for-kind="strength activity">Minutos disponibles<input required inputmode="numeric" name="budget" value="${b && b.kind !== "rest" ? b.minutes : db.minutes}"></label>
    <p data-for-kind="rest">Reserva el día sin asignar trabajo. Puedes cambiarlo cuando quieras.</p>`,
    "Guardar plan",
  );
}
export function submitBooking(form: string, d: FormData) {
  const val = (k: string) => String(d.get(k) ?? "");
  const key = val("from"),
    dest = form === "move-booking" ? val("destination") : key;
  let b: Booking | null = null;
  if (form === "edit-booking") {
    switch (val("category")) {
      case "rest":
        b = { kind: "rest" };
        break;
      case "activity":
        b = {
          kind: "activity",
          sport: val("sport"),
          minutes: parseNumberInput(val("budget"), 1, 1440, true),
        };
        break;
      case "strength":
        b = {
          kind: "strength",
          location: val("venue"),
          split:val("split")==="upper"?"upper":val("split")==="lower"?"lower":"full",
          focus: val("priority"),
          minutes: parseNumberInput(val("budget"), 5, 180, true),
        };
        break;
      default:
        throw Error("Selecciona un tipo.");
    }
  } else if (form === "move-booking") {
    const prev = booking(key);
    if (!prev || dest === key) throw Error("Elige una fecha distinta.");
    b = prev;
  }
  const original=booking(key);
  if(form==="edit-booking"&&b?.kind==="strength"&&b.split==="upper"&&original?.kind==="strength"&&original.block)
    b={...b,block:original.block,torso:original.torso};
  const agenda = updateCalendar(db, key, dest, b);
  save({ agenda });
  selectDay(dest);
}
export function adjustBudget(day: string, minutes: number) {
  const b = plannedToday();
  if (localDate() !== day || b?.kind !== "strength")
    throw Error("El plan ha cambiado. Revisa la agenda.");
  save({ agenda: updateCalendar(db, day, day, { ...b, minutes }) });
}
export function goalDialog(modal: Modal) {
  modal(
    "Meta semanal",
    "active-goal",
    `<label>Días activos por semana<select name="days"><option value="">Sin meta</option>${[1, 2, 3, 4, 5, 6, 7].map((n) => '<option value="' + n + '" ' + (db.activeDaysGoal === n ? "selected" : "") + ">" + n + (n === 1 ? " día" : " días") + "</option>").join("")}</select></label>
  <p>Cuenta cada día con series de trabajo o actividad registrada una sola vez. El descanso entre sesiones no corta la racha.</p><p>La racha se recalcula con esta meta para las semanas consecutivas de lunes a domingo. Una semana en curso aún por completar no la interrumpe.</p>`,
    "Guardar meta",
  );
}
export function proposal(plan: Plan) {
  const b = plannedToday();
  if (b?.kind !== "strength") throw Error("Vuelve a abrir la agenda.");
  return `<b>${title(b)} · ${subtitle(b)}</b><p>${Math.ceil(plan.seconds / 60)} min estimados · ${count(plan)} series · ${today.energy === "low" ? "Sesión suave" : "Energía habitual"}</p>
  ${b.torso?"<p>"+rationale(b,plan)+"</p>":""}
  ${weekNotice(plan)}<div class="scheduled-preview">${plan.slots.map((s) => `<div><div class="spread"><span>${names[s.id]}</span><b>${s.sets} × ${s.reps}</b></div>${detail(s)}</div>`).join("")}</div>
  ${b.focus !== "all" && !plan.slots.some((s) => s.group === b.focus) ? "<p>Tu prioridad no está disponible con las condiciones de hoy. Revisa las alternativas antes de empezar.</p>" : ""}
  <p>Conservas tus exclusiones y límites. Tiempo y prioridad solo para hoy.${b.location!==db.location?" Al empezar cambiarás a "+places[b.location]+".":""}</p>
  ${button("booking-energy", "Ajustar tiempo, energía y exclusiones", "link")}`;
}

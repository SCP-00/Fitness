import {
  db,
  activities,
  dateLabel,
  esc,
  fmt,
  names,
  places,
  progress,
  recordedLoad,
  type State,
} from "../model.js";
import { icon } from "./art.js";

type Session = State["history"][number];
type Item = ReturnType<typeof progress>[number];
const pad = (n: number) => String(n).padStart(2, "0");
function localDay(d: Date) {
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
}
const work = (s: Session) => s.sets.filter((r) => !r.warm);
const plural = (n: number, one: string, many: string) =>
  n + " " + (n === 1 ? one : many);
const categories = {
  all: "Todo",
  training: "Sesiones",
  activity: "Actividades",
  body: "Medidas",
};
function kind(e: Item) {
  return "sets" in e
    ? "training"
    : Object.hasOwn(activities, e.kind)
      ? "activity"
      : "body";
}

export function todayRecap() {
  if (db.live) return "";
  const key = localDay(new Date());
  const rows = db.history
    .filter((h) => localDay(new Date(h.at)) === key)
    .flatMap(work);
  if (!rows.length) return "";
  const moves = new Set(rows.map((r) => r.id)).size;
  return `<button type="button" class="day-recap" data-action="day-${key}"><span>${icon("check")}</span><div><b>Tu trabajo de hoy</b><p>${plural(moves, "ejercicio", "ejercicios")} · ${plural(rows.length, "serie", "series")} · ${plural(
    rows.reduce((n, r) => n + r.reps, 0),
    "repetición",
    "repeticiones",
  )}</p></div>${icon("go")}</button>`;
}

export function rhythm() {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i - 6);
    return {
      d,
      key: localDay(d),
      sessions: 0,
      sets: 0,
      minutes: 0,
      records: 0,
    };
  });
  const byDate = new Map(days.map((day) => [day.key, day]));
  for (const s of db.history) {
    const day = byDate.get(localDay(new Date(s.at)));
    if (!day) continue;
    day.records++;
    const sets = work(s).length;
    if (sets) day.sessions++;
    day.sets += sets;
  }
  for (const e of db.entries) {
    const day = byDate.get(localDay(new Date(e.at)));
    if (!day) continue;
    day.records++;
    if (Object.hasOwn(activities, e.kind)) day.minutes += e.value;
  }
  const active = days.filter((day) => day.sets || day.minutes).length;
  const total = (key: "sessions" | "sets" | "minutes") =>
    days.reduce((sum, d) => sum + d[key], 0);
  return `<section class="rhythm"><div class="spread"><h2>Tu semana</h2><button type="button" data-action="graph" class="link" aria-label="Abrir progreso">${icon("graph")}</button></div>
  <div class="beat-label">${active ? plural(active, "día activo", "días activos") + " de 7" : "Últimos 7 días"} · Elige un día</div>
  <div class="beats">${days
    .map(({ d, key, sets, minutes, records }, i) => {
      const label =
        d.toLocaleDateString("es-CO", {
          weekday: "long",
          day: "numeric",
          month: "long",
        }) +
        " · " +
        plural(records, "registro", "registros") +
        (sets ? " · " + plural(sets, "serie", "series") : "") +
        (minutes ? " · " + minutes + " min" : "");
      return `<button type="button" class="beat ${sets ? "strength" : ""} ${minutes ? "aerobic" : ""}" data-action="day-${key}" aria-label="${label}" title="${label}" ${i === 6 ? 'aria-current="date"' : ""}><small>${["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][d.getDay()]}</small><span>${d.getDate()}</span><i class="${records ? "marked" : ""}"></i></button>`;
    })
    .join("")}</div>
  <div class="totals"><div><strong>${total("sessions")}</strong>Sesiones</div><div><strong>${total("sets")}</strong>Series</div><div><strong>${fmt(total("minutes"))}</strong>Min extra</div></div>
  <div class="beat-key"><span>Fuerza</span><span>Actividad</span><span>Registro</span></div>
  <button type="button" data-action="calendar" class="calendar-open">${icon("calendar")} Planificar semana</button>
  ${db.live ? "" : '<button type="button" data-action="week" class="link">Límites y rotación</button>'}</section>`;
}

function sessionRows(session: Session, portrait: (id: string) => string) {
  const groups = new Map<string, Session["sets"]>();
  for (const row of session.sets) {
    if (!groups.has(row.id)) groups.set(row.id, []);
    groups.get(row.id)!.push(row);
  }
  return [...groups]
    .map(
      ([id, rows]) =>
        `<div class="log-exercise"><span class="log-photo">${portrait(id)}</span><div><h3>${esc(names[id] ?? "Ejercicio")}</h3><div class="set-tags">${rows.map((r) => `<span>${r.warm ? "Calentamiento · " : ""}${r.grams ? recordedLoad(id, r.grams) + " × " : ""}${r.reps} rep.${r.rir == null ? "" : " · RIR " + (r.rir === 5 ? "5+" : r.rir)}</span>`).join("")}</div></div></div>`,
    )
    .join("");
}

function card(
  e: Item,
  portrait: (id: string) => string,
  indices: Map<string, number>,
) {
  const session = "sets" in e ? e : null;
  const type = kind(e);
  const title = session
    ? places[session.location] +
      " · " +
      (work(session).length
        ? plural(work(session).length, "serie de trabajo", "series de trabajo")
        : "Solo calentamiento")
    : e.title;
  const time = new Date(e.at).toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `<article class="log-card ${type}"><div class="log-head"><span class="log-icon">${icon(session ? "bolt" : type === "body" ? "tape" : "run")}</span><div><small>${dateLabel(e.at)} · ${time}</small><h3>${esc(title)}</h3></div>
    ${session && !db.live ? `<button type="button" class="link" data-action="revise-${indices.get(session.id)}">Revisar series</button>` : ""}</div>
    ${session ? sessionRows(session, portrait) : e.note ? `<p>${esc(e.note)}</p>` : ""}</article>`;
}

export function timeline(date: string) {
  return `<section class="timeline"><div class="spread"><h2>Actividad reciente</h2><button type="button" data-action="activity">+ Actividad</button></div>
    <div class="log-filters"><div role="group" aria-label="Tipo de registro">${Object.entries(
      categories,
    )
      .map(
        ([id, label]) =>
          `<button type="button" data-kind="${id}" aria-pressed="${id === "all"}">${label}</button>`,
      )
      .join("")}</div>
    <input type="date" aria-label="Filtrar por fecha" value="${date}" max="${localDay(new Date())}"></div>
    <div class="log-count"><span aria-live="polite"></span><button class="link" type="button" data-reset hidden>Quitar filtros</button></div>
    <div class="log-list"></div><button type="button" data-more hidden>Ver más registros</button></section>`;
}

export function bindTimeline(
  root: HTMLElement,
  portrait: (id: string) => string,
  state: { date: string; filter: string; limit: number },
) {
  const entries = progress();
  const indices = new Map(db.history.map((s, i) => [s.id, i]));
  const date = root.querySelector("input")!;
  const tabs = root.querySelectorAll<HTMLButtonElement>("[data-kind]");
  const list = root.querySelector<HTMLElement>(".log-list")!;
  const reset = root.querySelector<HTMLButtonElement>("[data-reset]")!;
  const more = root.querySelector<HTMLButtonElement>("[data-more]")!;
  let { filter, limit } = state;
  function update() {
    Object.assign(state, { date: date.value, filter, limit });
    const results = entries.filter(
      (e) =>
        (filter === "all" || kind(e) === filter) &&
        (!date.value || localDay(new Date(e.at)) === date.value),
    );
    for (const b of tabs)
      b.setAttribute("aria-pressed", String(b.dataset.kind === filter));
    reset.hidden = !date.value && filter === "all";
    more.hidden = results.length <= limit;
    root.querySelector(".log-count span")!.textContent =
      plural(results.length, "registro", "registros") +
      (date.value ? " · " + dateLabel(date.value + "T12:00:00") : "");
    list.innerHTML =
      results
        .slice(0, limit)
        .map((e) => card(e, portrait, indices))
        .join("") ||
      (entries.length
        ? "<p>No hay registros para estos filtros. Prueba otra fecha o consulta todo el historial.</p>"
        : "<p>Aquí verás tus sesiones, actividades y medidas cuando registres la primera.</p>");
  }
  for (const b of tabs)
    b.onclick = () => {
      filter = b.dataset.kind!;
      limit = 15;
      update();
    };
  date.onchange = () => {
    limit = 15;
    update();
  };
  reset.onclick = () => {
    date.value = "";
    filter = "all";
    limit = 15;
    update();
    tabs[0].focus();
  };
  more.onclick = () => {
    const start = limit;
    limit += 15;
    update();
    const next = list.children[start] as HTMLElement;
    next.tabIndex = -1;
    next.focus();
  };
  update();
  if (date.value) date.focus();
}

import { activities, groups, places, type State } from "../model.js";

export type Workout = {
  kind: "strength";
  split?: "upper"|"lower"|"full";
  movedFrom?: string;
  handled?: boolean;
  automatic?: boolean;
  block?:string;
  torso?:"A"|"B";
  location: string;
  minutes: number;
  focus: string;
};
export type Booking =
  | Workout
  | { kind: "activity"; sport: string; minutes: number }
  | { kind: "rest" };
export type Agenda = Record<string, Booking>;

export function localDate(d = new Date()) {
  return [
    String(d.getFullYear()).padStart(4, "0"),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const noon = (key: string) => new Date(key + "T12:00:00");
export function offset(key: string, n: number) {
  const d = noon(key);
  d.setDate(d.getDate() + n);
  return localDate(d);
}
export function monday(key: string) {
  return offset(key, -((noon(key).getDay() + 6) % 7));
}
export const validDay = (key: string) =>
  typeof key === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(key) &&
  localDate(noon(key)) === key;
export function validBooking(b: Booking) {
  if (!b || typeof b !== "object" || Array.isArray(b)) return false;
  if (b.kind === "rest") return true;
  if (!Number.isInteger(b.minutes)) return false;
  if (b.kind === "activity")
    return (
      typeof b.sport === "string" &&
      Object.hasOwn(activities, b.sport) &&
      b.minutes >= 1 &&
      b.minutes <= 1440
    );
  return (
    b.kind === "strength" &&
    (b.split===undefined||b.split==="upper"||b.split==="lower"||b.split==="full") &&
    (b.movedFrom===undefined||validDay(b.movedFrom)) &&
    ((b.block===undefined&&b.torso===undefined)||(b.split==="upper"&&b.block!==undefined&&validDay(b.block)&&(b.torso==="A"||b.torso==="B"))) &&
    (b.automatic===undefined||typeof b.automatic==="boolean") &&
    (b.handled===undefined||typeof b.handled==="boolean") &&
    typeof b.location === "string" &&
    Object.hasOwn(places, b.location) &&
    typeof b.focus === "string" &&
    (b.focus === "all" || Object.hasOwn(groups, b.focus)) &&
    b.minutes >= 5 &&
    b.minutes <= 180
  );
}
export function validAgenda(book: Agenda) {
  return (
    !!book &&
    typeof book === "object" &&
    !Array.isArray(book) &&
    Object.entries(book).every(([k, b]) => validDay(k) && validBooking(b))
  );
}
type Facts = {
  sets: number;
  booked: boolean;
  minutes: number;
  sports: Set<string>;
};
export function calendarFacts(state: State, now = Date.now()) {
  const facts = new Map<string, Facts>();
  function get(at: string) {
    const key = localDate(new Date(at));
    let row = facts.get(key);
    if (!row) {
      row = { sets: 0, minutes: 0, sports: new Set(), booked: false };
      facts.set(key, row);
    }
    return row;
  }
  for (const s of state.history) {
    if (!(Date.parse(s.at) <= now)) continue;
    const work = s.sets.filter((r) => !r.warm && r.reps > 0).length;
    if (!work) continue;
    const row = get(s.at);
    row.sets += work;
    if (s.scheduledFor === localDate(new Date(s.at))) row.booked = true;
  }
  for (const e of state.entries) {
    if (
      !(Date.parse(e.at) <= now) ||
      !Object.hasOwn(activities, e.kind) ||
      !(e.value > 0)
    )
      continue;
    const row = get(e.at);
    row.minutes += e.value;
    row.sports.add(e.kind);
  }
  return facts;
}

export function status(state: State, key: string, facts: Map<string, Facts>) {
  const b = state.agenda?.[key],
    f = facts.get(key);
  const live =
    !!state.live && localDate(new Date(state.live.session.at)) === key;
  const logged =
    (b?.kind === "strength" && !!f?.booked) ||
    (b?.kind === "activity" && !!f?.sports.has(b.sport));
  return { live, logged, locked: live || logged || !!(b?.kind==="strength" && b.automatic && f?.sets), f, b };
}

// Recheck dates and conflicts at commit time, including after midnight.
export function updateCalendar(
  state: State,
  from: string,
  to: string,
  booking: Booking | null,
  now = Date.now(),
) {
  const today = localDate(new Date(now)),
    agenda = { ...state.agenda };
  if (!validDay(from) || !validDay(to) || (booking && !validBooking(booking)))
    throw Error("Revisa la fecha y los datos del plan.");
  const facts = calendarFacts(state, now);
  if (status(state, from, facts).locked || status(state, to, facts).locked)
    throw Error(
      "Ese día ya tiene una sesión en curso o un registro vinculado.",
    );
  if (from !== to && (!agenda[from] || agenda[to]))
    throw Error("Elige un día libre. No se reemplazó ningún plan.");
  if ((to < today && booking) || (from < today && !agenda[from]))
    throw Error("Elige hoy o una fecha futura.");
  if (from !== to || !booking) delete agenda[from];
  if (booking) agenda[to] = booking;
  return agenda;
}

// Count unique active days. The open week never breaks a streak.
export function goalStats(
  facts: Map<string, Facts>,
  today: string,
  target: number,
) {
  const weeks = new Map<string, number>();
  for (const day of facts.keys()) {
    const week = monday(day);
    weeks.set(week, (weeks.get(week) ?? 0) + 1);
  }
  const current = monday(today),
    count = weeks.get(current) ?? 0;
  let streak = count >= target ? 1 : 0;
  for (
    let k = offset(current, -7);
    (weeks.get(k) ?? 0) >= target;
    k = offset(k, -7)
  )
    streak++;
  return { count, streak };
}

import {usableReference} from "./forecast.js";
import {
  db,
  esc,
  fmt,
  names,
  places,
  recordedLoad,
  type State,
  type Slot,
} from "../model.js";
import { roles, muscle } from "./muscles.js";
import { localDate, offset } from "./schedule.js";
import { icon } from "./art.js";

type Row = State["history"][number]["sets"][number];
type Sample = {
  day: string;
  started: number;
  first: Row;
  position: number;
  tired: string[];
  rated: number;
  zones: number;
  sleep?: number;
};
function median(a: number[]) {
  const sorted = [...a].sort((x, y) => x - y);
  return (
    (sorted[Math.floor((a.length - 1) / 2)] +
      sorted[Math.floor(a.length / 2)]) /
    2
  );
}
function sameSetup(a: Sample, b: Sample) {
  return (
    usableReference(a.first) && usableReference(b.first) &&
    a.position === b.position &&
    a.first.grams === b.first.grams &&
    a.first.rir != null &&
    Number.isInteger(a.first.rir) &&
    a.first.rir >= 0 &&
    a.first.rir < 5 &&
    a.first.rir === b.first.rir
  );
}

// No estimates of physiological recovery. Never inspect the two days being
// evaluated when constructing their reference, or skip an intervening change.
// Adjacent sessions only. Include no outcome from today's pending session.
function intervalHistory(samples: Sample[], now: number) {
  if (!samples.length) return null;
  const elapsed = (now - samples[0].started) / 3600000;
  if (elapsed < 0 || elapsed > 168) return null;
  const prior: number[] = [];
  for (let i = 0; i + 1 < samples.length; i++) {
    const hours = (samples[i].started - samples[i+1].started) / 3600000;
    if (hours > 0 && hours <= 168 && Math.abs(hours - elapsed) <= 12)
      prior.push(samples[i].first.reps);
  }
  return prior.length < 3 ? null : { hours: Math.floor(elapsed), count: prior.length,
    mid: median(prior), low: Math.min(...prior), high: Math.max(...prior) };
}
// Newest first. Score each observation only against its strictly older prefix in time.
// RIR is an observed matching condition, so this is descriptive, not prospective.
function intervalCheck(samples: Sample[]) {
  let count = 0, matched = 0, last = 0;
  for (let i = 0; i + 4 < samples.length; i++) {
    const historical = samples.slice(i + 1);
    const reference = intervalHistory(historical, samples[i].started);
    if (!reference) continue;
    const actual = samples[i].first.reps;
    matched += Math.abs(reference.mid - actual);
    last += Math.abs(historical[0].first.reps - actual);
    count++;
  }
  return count < 3 ? null : { count, matched: matched / count, last: last / count };
}
export function recoverySignals(
  state: Pick<State, "history" | "location" | "daily">,
  now = Date.now(),
) {
  const today = localDate(new Date(now)),
    from = offset(today, -83),
    recent = offset(today, -13);
  const sessions = state.history
    .filter(
      (s) =>
        s.location === state.location &&
        Date.parse(s.at) <= now &&
        localDate(new Date(s.at)) >= from,
    )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const byExercise = new Map<string, Sample[]>();
  for (const session of sessions) {
    const day = localDate(new Date(session.at)),
      seen = new Set<string>();
    for (const r of session.sets) {
      if (r.warm || seen.has(r.id) || !Object.hasOwn(names, r.id)) continue;
      seen.add(r.id);
      const samples = byExercise.get(r.id) ?? [];
      if (samples.length >= 10 || samples.at(-1)?.day === day) continue;
      const areas = (roles[r.id]?.[0] || "").split(" ").filter(Boolean);
      const tired = areas.filter((k) => r.readiness?.[k] === 1);
      const rated = areas.filter((k) =>
        [1, 2, 3].includes(r.readiness?.[k] ?? 0),
      ).length;
      samples.push({
        day,
        started: Date.parse(session.at),
        first: r,
        position: seen.size,
        tired,
        rated,
        zones: areas.length,
        sleep: state.daily?.[day]?.sleep,
      });
      byExercise.set(r.id, samples);
    }
  }
  const result = [];
  for (const [id, samples] of byExercise) {
    const [latest, previous] = samples;
    if (latest.day < recent) continue;
    const comparable: Sample[] = [];
    for (const s of samples) {
      if (
        !sameSetup(s, latest) ||
        !Number.isInteger(s.first.reps) ||
        s.first.reps < 1 ||
        s.first.reps > 999 ||
        !Number.isInteger(s.first.grams) ||
        s.first.grams < 0
      )
        break;
      comparable.push(s);
    }
    const values = comparable.slice(2).map((s) => s.first.reps);
    const paired = !!previous && previous.day >= recent;
    const reference =
      paired && values.length >= 3
        ? {
            mid: median(values),
            low: Math.min(...values),
            high: Math.max(...values),
            n: values.length,
          }
        : null;
    const below =
      !!reference &&
      latest.first.reps < reference.low &&
      previous.first.reps < reference.low;
    const repeated = paired
      ? latest.tired.filter((k) => previous.tired.includes(k))
      : [];
    result.push({
      id,
      latest,
      previous,
      paired,
      comparable,
      interval: intervalHistory(comparable, now),
      check: intervalCheck(comparable),
      reference,
      below,
      repeated,
      review: below || repeated.length > 0,
    });
  }
  return result.sort(
    (a, b) =>
      Number(b.review) - Number(a.review) ||
      b.latest.day.localeCompare(a.latest.day),
  );
}
type Signal = ReturnType<typeof recoverySignals>[number];
const zones = (keys: string[]) => keys.map((k) => muscle[k]).join(", ");
const date = (day: string) =>
  new Date(day + "T12:00").toLocaleDateString("es-CO", {
    month: "short",
    day: "numeric",
  });
const load = (s: Sample) =>
  s.first.grams
    ? recordedLoad(s.first.id, s.first.grams)
    : "Sin kg externos registrados";
const rir = (s: Sample) =>
  s.first.rir === 5 ? "5+" : (s.first.rir ?? "sin dato");
function intervalText(s: Signal) {
  const v = s.interval;
  return v ? `Han pasado ${v.hours} h. Tras pausas similares (±12 h), tu primera serie tuvo una mediana de ${fmt(v.mid)} rep. (${v.low}–${v.high}, ${v.count} intervalos).` : "";
}
function message(s: Signal) {
  const { latest, previous, below, repeated, reference, comparable } = s;
  const sentences = [];
  if (repeated.length)
    sentences.push(
      "Anotaste fatiga en las dos últimas sesiones de este ejercicio (" + zones(repeated) + ").",
    );
  if (reference)
    sentences.push(
      `${previous.first.reps} y ${latest.first.reps} rep. en las dos últimas fechas. Antes, ${fmt(reference.mid)} de mediana en ${reference.n} días (rango ${reference.low}–${reference.high}).`,
    );
  else if (!usableReference(latest.first))
    sentences.push("Esta serie cuenta como trabajo. No la uso para medir recuperación porque registraste una descarga o un límite externo.");
  else if (latest.first.rir == null || latest.first.rir === 5)
    sentences.push(
      "La última serie de referencia no tiene una reserva exacta. Registra el RIR si puedes estimarlo.",
    );
  else if (!s.paired)
    sentences.push("Solo hay una fecha en los últimos 14 días.");
  else
    sentences.push(
      `Faltan datos para comparar. Hay ${comparable.length} de 5 fechas comparables para este ejercicio.`,
    );
  if (below)
    sentences.push("Ambos resultados quedaron por debajo del rango anterior.");
  if (s.interval) sentences.push(intervalText(s));
  return sentences.join(" ");
}
function bars(s: Signal) {
  const points = s.comparable;
  const max = Math.max(1, ...points.map((o) => o.first.reps));
  return (
    '<div aria-hidden="true" class="rec-bars">' +
    [...points]
      .reverse()
      .map(
        (o, i) =>
          `<span data-pair="${i >= points.length - 2}">${o.first.reps}<i style="height:${Math.max(2, (60 * o.first.reps) / max)}px"></i></span>`,
      )
      .join("") +
    "</div>"
  );
}
function checkText(s: Signal) {
  if (!s.check) return "";
  const { count, matched, last } = s.check;
  const score = (v: number) => fmt(Math.round(10 * v) / 10);
  return `<p class="rec-check"><b>¿Ayudó comparar las pausas?</b> En ${count} fechas, el error absoluto medio fue de ${score(matched)} rep. con pausas similares y ${score(last)} al repetir el resultado anterior. Menos error es mejor. Cada comparación usa solo fechas anteriores y el RIR registrado. Es una revisión retrospectiva con pocos datos.</p>`;
}
function evidence(s: Signal) {
  const { latest, previous, comparable, review, reference } = s;
  const rows =
    comparable.length > 2
      ? comparable
      : [latest, ...(previous ? [previous] : [])];
  return `<details class="recovery-case" ${review ? 'data-review="true"' : ""}>
   <summary><span><b>${esc(names[s.id])}</b><span>${date(latest.day)} · ${load(latest)} · RIR ${rir(latest)}</span></span>
    <span class="rec-label">${review ? "Revisar" : reference ? "Con referencia" : "Muestra limitada"}</span>${icon("down")}</summary>
   <p>${message(s)}${s.paired ? " Entre los dos últimos inicios de sesión pasaron " + fmt(Math.round((latest.started - previous.started) / 360000) / 10) + " h." : ""}</p>
   <div class="rec-log">${rows
     .map(
       (v) => `<div class="rec-point">
      <span>${date(v.day)}</span><b>${v.first.reps} rep.</b>
      <span>${load(v)} · RIR ${rir(v)} · orden ${v.position}</span>
      <span>${v.tired.length ? "Fatiga · " + zones(v.tired) : v.rated === 0 ? "Sin valoración" : v.rated < v.zones ? "Valoración parcial" : "Sin fatiga declarada"}<br>${v.sleep == null ? "Sueño sin registrar" : fmt(v.sleep) + " h de sueño"}</span></div>`,
     )
     .join("")}</div>
    ${checkText(s)}
    ${review ? "<p>Antes de repetir la sesión, revisa cómo te sientes y los ajustes de energía de hoy. El historial por sí solo no explica la causa.</p>" : ""}
  </details>`;
}
export function personalRecoveryPanel() {
  const signals = recoverySignals(db);
  const flags = signals.filter((s) => s.review);
  const current = flags[0] ?? signals.find((s) => s.reference) ?? signals[0];
  return `<section id="personal-recovery" class="baseline">
    <div class="rec-title">${icon("heart")} <h2>Recuperación personal</h2><small>${places[db.location]} · 14 días</small></div>
    ${
      current
        ? `<div class="rec-feature"><div><small>${flags.length ? "Para revisar" : "Tu historial"} · ${date(current.latest.day)}</small>
    <h3>${esc(names[current.id])}</h3><p>${message(current)}</p></div>${current.reference ? bars(current) : ""}</div>`
        : "<p>Al registrar la primera serie de cada ejercicio, indica cómo te sientes y cuántas repeticiones te quedaban. Cada ejercicio aparecerá aquí al cerrar la sesión.</p>"
    }
    ${signals.map(evidence).join("")}
    <details class="rec-method"><summary>Cómo se interpreta</summary>
    <p>Compara la primera serie de trabajo de cada ejercicio en este lugar. Si hay varias sesiones el mismo día, cuenta la última que incluye el ejercicio. Se revisan dos fechas recientes frente a entre tres y ocho anteriores de las últimas 12 semanas. La carga o asistencia, el RIR de 0 a 4 y el orden del ejercicio deben coincidir. Un cambio, una descarga o un límite externo interrumpen la comparación.</p>
    <p>Se destaca la fatiga declarada dos veces seguidas en la misma zona o dos resultados inferiores al rango anterior. Son señales experimentales y la muestra es pequeña. El peso corporal, el equipo y la técnica pueden variar. Los intervalos comparan inicios de sesión separados hasta siete días. Se muestran al menos tres pausas cercanas a la actual (±12 h). El margen es un filtro descriptivo. El sueño solo aporta contexto. Este panel no estima horas de recuperación ni cambia el plan.</p></details></section>`;
}
export function recoveryCue(slot: Slot) {
  const s = recoverySignals(db).find((v) => v.id === slot.id);
  if (!s) return "";
  if (!s.review) return s.interval && slot.grams === s.latest.first.grams
    ? `<p class="rec-cue">${intervalText(s)} Referencia histórica a RIR ${rir(s.latest)}, no una meta.</p>` : "";
  const signal = s.repeated.length
    ? "Fatiga anotada dos veces en " + zones(s.repeated)
    : slot.grams === s.latest.first.grams
      ? "Dos registros por debajo de tu rango anterior"
      : "";
  return signal
    ? `<p class="rec-cue">${signal} · ${date(s.latest.day)}. Revisa tu estado de hoy.</p>`
    : "";
}

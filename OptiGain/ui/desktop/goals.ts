import { db, activities, goals, type State } from "../model.js";
import { localDate, offset } from "./schedule.js";

const fmt = (value: number, digits = 1) =>
  value.toLocaleString("es-CO", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
const roundTo = (value: number, step: number) => Math.round(value / step) * step;
function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}
const dayNumber = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86400000;
};
const inWindow = (day: string, from: string, to: string) => day >= from && day <= to;

type Plan = {
  label: string;
  proteinPerKg: number;
  proteinRange: [number, number];
  energyFactor: number;
  energyNote: string;
  weightHint: string;
};
const plans: Record<string, Plan> = {
  muscle: {
    label: "Hipertrofia",
    proteinPerKg: 1.8,
    proteinRange: [1.6, 2.2],
    energyFactor: 1.1,
    energyNote: "10 % extra por tu meta Hipertrofia",
    weightHint: "La meta Hipertrofia suele buscar una subida lenta; la báscula no distingue grasa, músculo ni agua.",
  },
  strength: {
    label: "Fuerza",
    proteinPerKg: 1.8,
    proteinRange: [1.6, 2.2],
    energyFactor: 1.05,
    energyNote: "5 % extra por tu meta Fuerza",
    weightHint: "La meta Fuerza no fija un cambio de peso; compara la tendencia con tu rendimiento y tu recuperación.",
  },
  habit: {
    label: "Crear hábito",
    proteinPerKg: 1.2,
    proteinRange: [1.0, 1.4],
    energyFactor: 1,
    energyNote: "mantenimiento por tu meta Crear hábito",
    weightHint: "La meta Crear hábito no fija un cambio de peso; usa la tendencia junto con cómo te sientes.",
  },
  endurance: {
    label: "Resistencia muscular",
    proteinPerKg: 1.4,
    proteinRange: [1.2, 1.6],
    energyFactor: 1.05,
    energyNote: "5 % extra por tu meta Resistencia muscular",
    weightHint: "La meta Resistencia muscular no fija un cambio de peso; vigila la tendencia sin buscar bajadas rápidas.",
  },
};

export type Target = {
  value: number;
  min: number;
  max: number;
  unit: string;
  detail: string;
};
export type TargetEstimate = {
  goal: string;
  goalLabel: string;
  weightKg: number | null;
  weightNote: string;
  protein: Target | null;
  energy: Target | null;
  missingWeight: boolean;
};

function dailyWeights(state: State, now: Date) {
  const today = localDate(now);
  const days = new Map<string, number[]>();
  for (const entry of state.entries) {
    if (entry.kind !== "weight" || !(entry.value > 0)) continue;
    const time = Date.parse(entry.at);
    if (!Number.isFinite(time) || time > now.getTime()) continue;
    const day = localDate(new Date(time));
    if (day > today) continue;
    days.set(day, [...(days.get(day) ?? []), entry.value]);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, values]) => ({ day, kg: median(values) }));
}
function referenceWeight(state: State, now: Date) {
  const today = localDate(now);
  const recentStart = offset(today, -6);
  const all = dailyWeights(state, now);
  const recent = all.filter((point) => point.day >= recentStart);
  if (recent.length) {
    return {
      kg: median(recent.map((point) => point.kg)),
      note: recent.length === 1
        ? "último pesaje (" + recent[0].day + ")"
        : "mediana de " + recent.length + " días con pesaje (últimos 7 días)",
    };
  }
  if (all.length) {
    const last = all[all.length - 1];
    return { kg: last.kg, note: "último pesaje (" + last.day + ")" };
  }
  const range = state.archive?.profile?.weightRange;
  if (
    Array.isArray(range) &&
    range.length >= 2 &&
    range.every((value) => Number.isFinite(value) && value > 0) &&
    range[1] >= range[0]
  ) {
    return {
      kg: (range[0] + range[1]) / 2,
      note: "punto medio del rango declarado en tu perfil de Symmetry (" + fmt(range[0], 1) + "–" + fmt(range[1], 1) + " kg)",
    };
  }
  return null;
}

function activeDays(state: State, now: Date, size = 7) {
  const today = localDate(now);
  const from = offset(today, -(size - 1));
  const days = new Set<string>();
  for (const session of state.history) {
    const time = Date.parse(session.at);
    if (!Number.isFinite(time) || time > now.getTime()) continue;
    if (!session.sets.some((set) => !set.warm && set.reps > 0)) continue;
    const day = localDate(new Date(time));
    if (inWindow(day, from, today)) days.add(day);
  }
  for (const entry of state.entries) {
    if (!Object.hasOwn(activities, entry.kind) || !(entry.value > 0)) continue;
    const time = Date.parse(entry.at);
    if (!Number.isFinite(time) || time > now.getTime()) continue;
    const day = localDate(new Date(time));
    if (inWindow(day, from, today)) days.add(day);
  }
  return { from, to: today, days };
}

function ageAt(birthDate: string | undefined, now: Date) {
  if (typeof birthDate !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  let age = now.getFullYear() - year;
  if (now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day)) age--;
  return age >= 14 && age <= 100 ? age : null;
}

function latestHeight(state: State, now: Date) {
  const rows = state.entries
    .filter((entry) => entry.kind === "height" && entry.value > 0 && Date.parse(entry.at) <= now.getTime())
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return rows[0]?.value ?? null;
}

// All numbers are estimated locally from the user's own records.
export function estimateTargets(state: State, now = new Date()): TargetEstimate {
  const plan = plans[state.goal] ?? plans.habit;
  const goalLabel = goals[state.goal] ?? plan.label;
  const weight = referenceWeight(state, now);
  if (!weight) {
    return {
      goal: state.goal,
      goalLabel,
      weightKg: null,
      weightNote: "Sin pesajes registrados",
      protein: null,
      energy: null,
      missingWeight: true,
    };
  }
  const proteinValue = Math.round(plan.proteinPerKg * weight.kg);
  const proteinMin = Math.round(plan.proteinRange[0] * weight.kg);
  const proteinMax = Math.round(plan.proteinRange[1] * weight.kg);
  const protein: Target = {
    value: proteinValue,
    min: proteinMin,
    max: proteinMax,
    unit: "g",
    detail:
      fmt(plan.proteinPerKg, 1) + " g/kg × " + fmt(weight.kg) + " kg · meta " + goalLabel +
      ". Rango orientativo " + fmt(plan.proteinRange[0], 1) + "–" + fmt(plan.proteinRange[1], 1) + " g/kg.",
  };

  const height = latestHeight(state, now);
  const profile = state.archive?.profile;
  const age = ageAt(profile?.birthDate, now);
  const active = activeDays(state, now);
  const activeCount = active.days.size;
  const [activityFactor, activityLabel] =
    activeCount <= 1
      ? [1.2, "baja"]
      : activeCount <= 3
        ? [1.375, "ligera"]
        : activeCount <= 5
          ? [1.55, "moderada"]
          : [1.725, "alta"];
  let maintenance: number;
  let detail: string;
  if (profile && height && age) {
    const bmr = 10 * weight.kg + 6.25 * height - 5 * age + 5;
    maintenance = bmr * activityFactor;
    detail =
      "Mifflin-St Jeor (hombre): " + fmt(Math.round(bmr)) + " kcal de metabolismo basal × " +
      fmt(activityFactor, 3) + " de actividad " + activityLabel + " (" + activeCount +
      (activeCount === 1 ? " día activo" : " días activos") + " en 7) = " +
      fmt(Math.round(maintenance)) + " kcal de mantenimiento; " + plan.energyNote + ".";
  } else {
    maintenance = weight.kg * 30;
    detail =
      "Referencia aproximada de 30 kcal/kg × " + fmt(weight.kg) + " kg; " + plan.energyNote +
      ". Falta estatura o fecha de nacimiento para usar Mifflin-St Jeor y ajustar por actividad.";
  }
  const energyRaw = maintenance * plan.energyFactor;
  const energy: Target = {
    value: roundTo(energyRaw, 10),
    min: roundTo(energyRaw * 0.9, 10),
    max: roundTo(energyRaw * 1.1, 10),
    unit: "kcal",
    detail,
  };
  return {
    goal: state.goal,
    goalLabel,
    weightKg: weight.kg,
    weightNote: weight.note + " · " + fmt(weight.kg) + " kg",
    protein,
    energy,
    missingWeight: false,
  };
}

export type WeightTrend = {
  latestKg: number | null;
  latestNote: string;
  points: number;
  spanDays: number;
  weeklyKg: number | null;
  firstKg: number | null;
  lastKg: number | null;
  from: string;
  to: string;
};
export function weightTrend(state: State, now = new Date()): WeightTrend {
  const today = localDate(now);
  const start = offset(today, -27);
  const all = dailyWeights(state, now);
  const points = all.filter((point) => inWindow(point.day, start, today));
  const reference = referenceWeight(state, now);
  const latestKg = reference?.kg ?? null;
  const latestNote = reference?.note ?? "Sin pesajes registrados";
  if (points.length < 2) {
    return {
      latestKg,
      latestNote,
      points: points.length,
      spanDays: 0,
      weeklyKg: null,
      firstKg: points[0]?.kg ?? null,
      lastKg: points.at(-1)?.kg ?? null,
      from: points[0]?.day ?? start,
      to: points.at(-1)?.day ?? today,
    };
  }
  const first = points[0], last = points[points.length - 1];
  const spanDays = dayNumber(last.day) - dayNumber(first.day);
  const xs = points.map((point) => dayNumber(point.day) - dayNumber(first.day));
  const ys = points.map((point) => point.kg);
  const meanX = xs.reduce((sum, value) => sum + value, 0) / xs.length;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / ys.length;
  const numerator = xs.reduce((sum, x, i) => sum + (x - meanX) * (ys[i] - meanY), 0);
  const denominator = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
  const weeklyKg = spanDays >= 7 && denominator > 0 ? (numerator / denominator) * 7 : null;
  return {
    latestKg,
    latestNote,
    points: points.length,
    spanDays,
    weeklyKg,
    firstKg: first.kg,
    lastKg: last.kg,
    from: first.day,
    to: last.day,
  };
}

export type WeeklyAdherence = {
  from: string;
  to: string;
  training: {
    activeDays: number;
    target: number | null;
    source: "goal" | "plan" | null;
    percent: number | null;
    plannedDays: number;
  };
  logging: { days: number; percent: number };
  within: { days: number; loggedDays: number; percent: number | null };
};

export function weeklyAdherence(
  state: State,
  targets: TargetEstimate,
  now = new Date(),
): WeeklyAdherence {
  const active = activeDays(state, now);
  const goalTarget =
    Number.isInteger(state.activeDaysGoal) && state.activeDaysGoal! >= 1 && state.activeDaysGoal! <= 7
      ? state.activeDaysGoal!
      : null;
  const planned = new Set<string>();
  for (const [day, booking] of Object.entries(state.agenda ?? {})) {
    if (!inWindow(day, active.from, active.to)) continue;
    if (booking.kind === "strength" || booking.kind === "activity") planned.add(day);
  }
  const target = goalTarget ?? (planned.size ? planned.size : null);
  const source: WeeklyAdherence["training"]["source"] =
    goalTarget !== null ? "goal" : planned.size ? "plan" : null;
  const trainingPercent =
    target === null ? null : Math.round((100 * active.days.size) / target);

  let loggingDays = 0;
  let withinDays = 0;
  for (let i = 0; i < 7; i++) {
    const day = offset(active.from, i);
    const row = state.daily?.[day];
    if (!row) continue;
    if (row.kcal == null && row.protein == null) continue;
    loggingDays++;
    if (
      targets.protein &&
      targets.energy &&
      row.kcal != null &&
      row.protein != null &&
      row.protein >= targets.protein.min &&
      row.protein <= targets.protein.max &&
      row.kcal >= targets.energy.min &&
      row.kcal <= targets.energy.max
    )
      withinDays++;
  }
  return {
    from: active.from,
    to: active.to,
    training: {
      activeDays: active.days.size,
      target,
      source,
      percent: trainingPercent,
      plannedDays: planned.size,
    },
    logging: {
      days: loggingDays,
      percent: Math.round((100 * loggingDays) / 7),
    },
    within: {
      days: withinDays,
      loggedDays: loggingDays,
      percent: loggingDays ? Math.round((100 * withinDays) / loggingDays) : null,
    },
  };
}

const signed = (value: number, digits = 1) =>
  (value > 0 ? "+" : value < 0 ? "−" : "") + fmt(Math.abs(value), digits);

export function goalsPanel(state: State = db, now = new Date()) {
  const targets = estimateTargets(state, now);
  const trend = weightTrend(state, now);
  const adherence = weeklyAdherence(state, targets, now);
  const plan = plans[state.goal] ?? plans.habit;
  const today = state.daily?.[localDate(now)];
  const todayProtein = today?.protein;
  const todayEnergy = today?.kcal;
  const targetCard = (
    key: "protein" | "energy",
    label: string,
    target: Target | null,
    todayValue: number | undefined,
    unit: string,
  ) => {
    if (!target) {
      return `<article data-goal="${key}"><small>${label}</small><strong>—</strong><span>Falta tu peso</span><p>Registra tu peso en Medidas para calcular este objetivo.</p></article>`;
    }
    return `<article data-goal="${key}"><small>${label}</small><strong>${fmt(target.value, 0)} ${unit}</strong><span>Rango orientativo ${fmt(target.min, 0)}–${fmt(target.max, 0)} ${unit}</span><p>${target.detail}</p><small>${
      todayValue == null ? "Hoy sin registro" : "Hoy registrado: " + fmt(todayValue, 0) + " " + unit
    }</small></article>`;
  };

  const trendBlock =
    trend.latestKg == null
      ? `<article id="weight-trend" data-trend="weight"><h3>Tendencia de peso</h3><p>Sin pesajes. Registra tu peso en Medidas para ver tu tendencia.</p></article>`
      : `<article id="weight-trend" data-trend="weight"><h3>Tendencia de peso</h3><strong>${fmt(trend.latestKg)} kg</strong><small>${trend.latestNote}</small>${
          trend.weeklyKg != null
            ? `<b>${signed(trend.weeklyKg)} kg/semana</b><p>De ${fmt(trend.firstKg!)} a ${fmt(trend.lastKg!)} kg en ${trend.spanDays} días · ${trend.points} ${trend.points === 1 ? "día" : "días"} con pesaje. Se usa la mediana si hubo varios pesajes el mismo día.</p>`
            : `<p>Aún no hay tendencia: se necesitan al menos dos días con pesaje separados por 7 días o más. Llevas ${trend.points} ${trend.points === 1 ? "día" : "días"} con pesaje en los últimos 28 días.</p>`
        }<p class="micro">${plan.weightHint} La tendencia es una estimación lineal de tus registros y no mide grasa, músculo ni agua.</p></article>`;

  const training = adherence.training;
  const trainingNote =
    training.source === "goal"
      ? "Meta semanal: " + training.target + (training.target === 1 ? " día activo." : " días activos.")
      : training.source === "plan"
        ? "Sin meta semanal: se comparan los " + training.plannedDays + " días con fuerza o actividad en tu agenda de los últimos 7 días."
        : "Sin meta semanal ni planes en los últimos 7 días.";
  const adherenceBlock = `<article id="weekly-adherence" data-adherence="weekly"><h3>Adherencia semanal · últimos 7 días</h3>
    <div class="adherence-row" data-week="training"><div><b>Entrenamiento</b><span>${training.activeDays} de ${training.target ?? "—"} días activos</span></div><div class="bar"><i style="width:${Math.min(100, training.percent ?? 0)}%"></i></div><strong>${training.percent == null ? "—" : training.percent + " %"}</strong><small>${trainingNote} <button type="button" class="link" data-action="active-goal">${training.target ? "Editar meta" : "Definir meta"}</button></small></div>
    <div class="adherence-row" data-week="logging"><div><b>Registro diario</b><span>${adherence.logging.days} de 7 días</span></div><div class="bar"><i style="width:${Math.min(100, adherence.logging.percent)}%"></i></div><strong>${adherence.logging.percent} %</strong><small>Días de los últimos 7 con energía o proteína anotada.</small></div>
    <div class="adherence-row" data-week="within"><div><b>Días cerca del objetivo</b><span>${adherence.within.days} de ${adherence.within.loggedDays} días registrados</span></div><div class="bar"><i style="width:${Math.min(100, adherence.within.percent ?? 0)}%"></i></div><strong>${adherence.within.percent == null ? "—" : adherence.within.percent + " %"}</strong><small>${
      targets.protein && targets.energy
        ? "Días con ambos datos dentro de los rangos: proteína " + fmt(targets.protein.min, 0) + "–" + fmt(targets.protein.max, 0) + " g y energía " + fmt(targets.energy.min, 0) + "–" + fmt(targets.energy.max, 0) + " kcal."
        : "Sin objetivos calculados hasta registrar tu peso."
    }</small></div>
    <p class="micro">La adherencia cuenta días, no perfección. Un día con actividad o series de trabajo cuenta una sola vez; los calentamientos no cuentan. Los días fuera de objetivo no se ocultan.</p></article>`;

  return `<section id="daily-goals" class="daily-goals">
    <div class="spread"><div><small>OBJETIVOS DIARIOS · CÁLCULO LOCAL</small><h2>Tu referencia de hoy</h2></div><span class="goal-chip">${targets.goalLabel}</span></div>
    <div class="goal-cards">${targetCard("protein", "Proteína diaria", targets.protein, todayProtein, "g")}${targetCard("energy", "Energía diaria", targets.energy, todayEnergy, "kcal")}</div>
    <div class="goal-insights">${trendBlock}${adherenceBlock}</div>
    <p class="micro">Cálculo local con tus registros; no se envía nada. La proteína es una referencia por kilo de peso. La energía es una estimación del gasto, no una medición ni una indicación médica. El peso puede cambiar por agua, comida o entrenamiento; la tendencia usa varios pesajes y no distingue grasa ni músculo. Ajusta tus metas con un profesional de salud si tienes una condición.</p>
  </section>`;
}

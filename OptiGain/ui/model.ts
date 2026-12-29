import {adaptCalves} from "./desktop/coachStudy.js";
import type { Agenda, Workout } from "./desktop/schedule.js";
export const places: Record<string, string> = {
  home: "Casa",
  gym: "Gimnasio",
  park: "Parque",
};
export const goals: Record<string, string> = {
  muscle: "Hipertrofia",
  strength: "Fuerza",
  habit: "Crear hábito",
  endurance: "Resistencia muscular",
};
export const groups: Record<string, string> = {
  push: "Empuje",
  pull: "Tirón",
  legs: "Piernas",
  hips: "Cadera",
  arms: "Brazos",
  core: "Abdomen",
  calves: "Pantorrillas",
};
export const gearNames: Record<string, string> = {
  mat: "Colchoneta",
  rope: "Cuerda de saltar",
  dumbbells: "Dos mancuernas · kg por mano",
  single: "Una mancuerna · kg",
  parkrow: "Remo de parque sin discos",
  parkpress: "Press de parque sin discos",
  parklegs: "Prensa de parque sin discos",
  bar: "Barra de dominadas",
  parallel: "Paralelas",
  lowbar: "Barra baja",
  band: "Banda elástica",
  chest: "Press de pecho · kg",
  machinerow: "Remo sentado con apoyo · kg",
  cable: "Polea baja · kg",
  pulley: "Polea alta · kg",
  legpress: "Prensa de piernas · kg",
  legextension: "Extensión de rodilla en máquina · kg",
  legcurl: "Curl femoral sentado · kg",
  assist: "Dominadas · kg de asistencia",
  barbell: "Barra con banco y soportes · kg totales",
};
export const fixed = [
  "mat",
  "rope",
  "bar",
  "parallel",
  "lowbar",
  "band",
  "parkrow",
  "parkpress",
  "parklegs",
];
export const names: Record<string, string> = {
  rowpair: "Remo inclinado con dos mancuernas",
  lateral: "Elevaciones laterales",
  shrug: "Encogimientos con mancuernas",
  reversecurl: "Curl inverso con mancuernas",
  tibraise: "Elevación de puntas en pared",
  sideleg: "Abducción de cadera de lado",
  pausesquat: "Sentadilla con pausa",
  chinup: "Dominadas supinas",
  neutral: "Dominadas neutras",
  pullover: "Pullover de suelo",
  closepush: "Flexiones cerradas",
  knee: "Flexiones de rodillas",
  overhead: "Press de hombro de pie",
  hammer: "Curl martillo",
  extension: "Extensión de tríceps",
  concentration: "Curl concentrado",
  lunge: "Zancada atrás",
  split: "Sentadilla dividida",
  sumo: "Sentadilla sumo",
  singlebridge: "Puente a una pierna",
  loadedbridge: "Puente con mancuerna",
  crunch: "Crunch",
  birddog: "Bird dog",
  kneeraise: "Rodillas al pecho en barra",
  singlecalf: "Talones a una pierna",
  dbcalf: "Gemelos con mancuernas",
  parkrow: "Remo en máquina de parque",
  parklegs: "Prensa en máquina de parque",
  parkpress: "Press en máquina de parque",
  press: "Press de suelo con mancuernas",
  chest: "Press en máquina",
  bench: "Press de banca con barra",
  dips: "Fondos en paralelas",
  pushup: "Flexiones",
  wall: "Flexiones en pared",
  row: "Remo con una mancuerna",
  machinerow: "Remo sentado con apoyo de pecho",
  pulldown: "Jalón al pecho",
  assisted: "Dominadas asistidas",
  pullup: "Dominadas",
  inverted: "Remo invertido",
  bandrow: "Remo con banda",
  legpress: "Prensa de piernas",
  legextension: "Extensión de rodilla en máquina",
  legcurl: "Curl femoral sentado",
  goblet: "Sentadilla goblet",
  squat: "Sentadilla libre",
  hinge: "Peso muerto rumano",
  bridge: "Puente de glúteos",
  curl: "Curl con mancuernas",
  cablecurl: "Curl en polea baja",
  bandcurl: "Curl con banda",
  deadbug: "Dead bug",
  calf: "Elevación de talones",
};
export const reasons: Record<string, string> = {
  grip_hold:"El agarre limitó tu última sesión. Mantén la carga y revisa el apoyo antes de avanzar.",
  core_hold:"Marcaste la estabilidad del torso como límite. Repite con control antes de aumentar la carga.",
  general_hold:"Indicabas cansancio general. No aumento la carga ni las repeticiones con esa referencia.",
  return_volume:"Revisa tu recuperación antes de volver al volumen habitual. No aumentes el peso en esta transición.",
  volume:"Conserva la carga y las repeticiones de referencia. Evalúa el esfuerzo de la serie adicional.",
  week_light:"Semana de descarga. Mantén un esfuerzo cómodo y evita buscar marcas.",
  deload:"Descarga local para esta sesión. Deja margen y no busques una marca.",
  rebuild:
    "Completaste la sesión corta con margen. Recupera una repetición con la misma carga antes de volver al rango.",
  historical: "Referencia provisional de Symmetry. Comprueba la técnica y la carga antes de continuar. Sin estimar el RIR.",
  returning:
    "Vuelta al entrenamiento. Referencia de repeticiones habituales declarada, sin prueba máxima.",
  extend:
    "Confirmaste el rango de regreso en dos días con margen. Prueba una repetición más con tu peso corporal.",
  decline:
    "La serie más corta bajó al menos dos repeticiones con el mismo peso. Repite antes de progresar y revisa descanso y técnica.",
  residual:
    "Se acumula trabajo reciente en una zona principal. Mantén la carga y revisa cómo te sientes.",
  recent: "Hay trabajo reciente en este grupo. Hoy no se aumenta la exigencia.",
  baseline:
    "Primera referencia. Empieza con una variante cómoda y deja margen. Registra lo que consigas.",
  reset: "Cambió el equipo o pasaron más de 28 días. Vuelve a calibrar.",
  mixed: "La carga varió entre series. Elige una referencia cómoda.",
  ease: "Menos exigencia por energía baja, esfuerzo máximo o pocas repeticiones. Si hace falta, omite el ejercicio.",
  hold: "Repite antes de avanzar. Faltan series o margen confirmado.",
  rep: "Completaste las series con margen. Prueba una repetición más.",
  confirm:
    "Confirma el máximo del rango otro día con dos repeticiones en reserva.",
  limit:
    "Tope de equipo o peso corporal. Mantén la técnica y revisa la variante.",
  gap: "El siguiente salto supera el 10 %. Mantén esta carga.",
  advance:
    "Dos días en el máximo del rango con margen. Prueba el siguiente paso disponible.",
};
export const metrics: Record<string, string> = {
  wrist: "Muñeca",
  biceps: "Brazo",
  calf: "Pantorrilla",
  thigh: "Muslo",
  forearm: "Antebrazo",
  triceps: "Brazo · tríceps",
  hip_upper: "Cadera alta",
  body_fat_percentage: "Grasa declarada",
  body_fat_measured: "Grasa registrada",
  stature_sitting: "Estatura sentado",
  arm_span: "Envergadura",
  subischial_leg_length: "Longitud de pierna",
  upper_arm_length: "Longitud de brazo",
  grip_radius: "Codo al centro del agarre",
  forearm_length: "Longitud de antebrazo",
  hand_length: "Longitud de mano",
  thigh_length: "Longitud de muslo",
  lower_leg_length: "Longitud de pierna inferior",
  foot_length: "Longitud de pie",
  biacromial: "Anchura biacromial",
  wrist_breadth: "Anchura de muñeca",
  malleolar_breadth: "Anchura de tobillo",
  hand_width: "Anchura de mano",
  weight: "Peso",
  height: "Estatura",
  waist: "Cintura",
  hip: "Cadera",
  chest: "Pecho",
  neck: "Cuello",
  shoulder: "Hombros",
  abdomen: "Abdomen al ombligo",
  wristL: "Muñeca izquierda",
  wristR: "Muñeca derecha",
  armL: "Brazo izquierdo",
  armR: "Brazo derecho",
  foreL: "Antebrazo izquierdo",
  foreR: "Antebrazo derecho",
  thighL: "Muslo izquierdo",
  thighR: "Muslo derecho",
  calfL: "Pantorrilla izquierda",
  calfR: "Pantorrilla derecha",
};
export const activities: Record<string, string> = {
  walk: "Caminata",
  run: "Carrera",
  bike: "Ciclismo",
  swim: "Natación",
  rope: "Saltar la cuerda",
  mobility: "Movilidad",
  sport: "Deporte",
  other: "Otra actividad",
};
export const unit = (id: string) =>
  id === "weight" ? "kg" : id.startsWith("body_fat") ? "%" : "cm";
export const guide = (id: string) =>
  id.startsWith("body_fat")
    ? "Solo si tienes una medición externa. Registra el método en la nota."
    : id.includes("length") ||
        id.includes("breadth") ||
        ["biacromial", "arm_span", "stature_sitting", "hand_width"].includes(id)
      ? "Medida lineal en centímetros. Indica ambos puntos de referencia, postura e instrumento para repetir el método."
      : id === "waist"
        ? "Cinta horizontal a medio camino entre la última costilla palpable y la parte superior de la cadera, al final de una exhalación normal."
        : id === "hip"
          ? "Cinta horizontal en el contorno más amplio de los glúteos."
          : id === "weight"
            ? "Usa la misma báscula en condiciones similares."
            : id === "height"
              ? "Sin zapatos, de pie contra una pared, con la mirada al frente."
              : "Repite el mismo punto, postura y lado. Mantén la cinta sin comprimir la piel. Anota tu referencia.";
export function parseNumberInput(
  input: string,
  min = 0.001,
  max = 1000,
  integer = false,
) {
  const raw = input.trim().replace(",", ".");
  const n = Number(raw);
  if (
    !/^\d+(\.\d{1,3})?$/.test(raw) ||
    n < min ||
    n > max ||
    (integer && !Number.isInteger(n))
  )
    throw Error(
      "Escribe " +
        (integer ? "un entero" : "un valor") +
        " entre " +
        min +
        " y " +
        max +
        ".",
    );
  return n;
}
export function levels(raw: string) {
  return [
    ...new Set(
      raw.split(";").map((v) => Math.round(parseNumberInput(v) * 1000)),
    ),
  ].sort((a, b) => a - b);
}
export const fmt = (n: number) =>
  n.toLocaleString("es-CO", { useGrouping: false });
export type Gear = Record<string, number[]>;
export type Kit = { handle: number; capacity: number; stock: number[] };
export type Slot = {
  coachSwitch?:"dbcalf";
  dose?:{action:"add"|"keep"|"retain"|"deload"|"light"|"resume";why:string;base:number;weekly:number;cap:number;comparison?:[number,number,number]|null;
    samples:{days:number;reps:number;sets:number;reserve:number[];load:number}[]};
  recovery?: {
    zone: string;
    profile: string;
    votes: number;
    samples: number;
    hold: boolean;
  } | null;
  evidence?: {
    days: number;
    reps: number[];
    grams: number[];
    rir: (number | null)[];
    change: number | null;
  } | null;
  id: string;
  group: string;
  gear: string;
  level: number;
  sets: number;
  low: number;
  high: number;
  grams: number | null;
  reps: number;
  reason: string;
  rest: number;
  rest_days?: number;
  rest_review?: {
    days:number; maintained:number; typical:number; comparable:number; stable:number;
    decision:"few"|"base"|"mixed"|"budget"|"extend";
  };
  archive_days?: number;
  options: number[];
  alternatives?: { id: string; gear: string; level: number; group: string }[];
};
export type Plan = {
  recovery_week?:{triggers:string[];remaining:number;start:boolean};
  muscle_volume?: Record<string, [number, number]>;
  adjusted?: string[];
  deferred?: string[];
  slots: Slot[];
  seconds: number;
  volume: Record<string, number>;
};
type Row = {
  limiter?: string;
  readiness?: Record<string, number>;
  restSeconds?: number;
  trialBase?:number;
  unloading?:boolean;
  weekTrigger?:string[];
  plannedReps?: number;
  plannedGrams?: number | null;
  warm?: boolean;
  id: string;
  grams: number;
  reps: number;
  rir: number | null;
  target: number;
  at?: string;
};
type Session = {
  block?:string;
  symmetryReviewed?: string;
  scheduledFor?: string;
  revisions?: { changed: string; sets: Row[] }[];
  id: string;
  at: string;
  location: string;
  sets: Row[];
  seconds: number;
};
export type Sample = { method: string; readings: number[]; protocol: 1 };
type Entry = {
  revisions?: { note: string; value: number; sample: Sample; edited: string }[];
  sample?: Sample;
  id: string;
  at: string;
  kind: string;
  value: number;
  note: string;
};
export type Past = {
  day: string;
  key: string | null;
  name: string;
  kg: number | null;
  total: number | string | null;
  reps: number | null;
  seconds: number | null;
  warm: boolean;
  line: number;
  note?: string;
};
export type Baseline = {
  at: string;
  pullup?: number;
  maxPullups?: number;
  dips?: number;
  pushup?: number;
};
export type State = {
  agenda?: Agenda;
  activeDaysGoal?: number;
  reminderTime?:string;
  reminderStartup?:boolean;
  lastReminder?:string;
  checkIn?: { date: number; energy: string; blocked: string[] };
  biteImported?:number;
  daily?: Record<string, import("./desktop/daily.js").Daily>;
  baselines?: Baseline[];
  week?: { adaptive?:boolean; balance?: boolean; rotate: boolean; limits: Record<string, number> };
  kits?: Record<string, Kit>;
  archive?: {
    id: string;
    ledger: Past[];
    profile: {
      inventory?: {
        handleWithCollarsKg: number;
        plates: Record<string, number>;
      };
      birthDate: string;
      weightRange: number[];
      reference: Record<string, number>;
      maxPullups: number;
      reported: string;
      gear: Gear;
      preferred: Record<string, Record<string, string>>;
      goal: string;
      condition: number;
      technique: number;
      focus: string;
      location: string;
    };
    pending?: { day: string; sets: number; minutes: number };
  };
  preferred?: Record<string, Record<string, string>>;
  location: string;
  gear: Record<string, Gear>;
  technique: number;
  condition: number;
  goal: string;
  minutes: number;
  focus: string;
  history: Session[];
  entries: Entry[];
  live: null | {
    workout?: Workout;
    plan: Plan;
    session: Session;
    restUntil: number;
    measured?: number;
  };
};
const key = "freebody-v1";
const desktopVault = Boolean(
  (window as Window & { __TAURI__?: { core?: unknown } }).__TAURI__?.core,
);
export let unreadable = false;
function load(): State {
  const raw = localStorage.getItem(key);
  if (raw) {
    try {
      const data = JSON.parse(raw);
      if (
        Array.isArray(data.entries) &&
        Array.isArray(data.history) &&
        data.gear &&
        data.location
      )
        return data;
    } catch {}
    unreadable = true;
  }
  return {
    location: "home",
    gear: { home: {}, gym: {}, park: {} },
    technique: 1,
    condition: 1,
    goal: "habit",
    minutes: 25,
    focus: "all",
    history: [],
    entries: [],
    live: null,
  };
}
export let db = load();
export function save(change: Partial<State>) {
  replaceState({ ...db, ...change });
}
export function replaceState(next: State) {
  if (!desktopVault) localStorage.setItem(key, JSON.stringify(next));
  db = next;
  window.dispatchEvent(new Event("freebody-save"));
}
const dayKey = "freebody-day-v1";
const emptyDay = { energy: "ready", blocked: [] as string[] };
const storedDay = (() => {
  try {
    return JSON.parse(localStorage.getItem(dayKey) || "null");
  } catch {
    return null;
  }
})();
let todayKey = day(new Date());
export let today: typeof emptyDay =
  storedDay?.date === day(new Date()) ? storedDay : emptyDay;
export function syncToday() {
  if (db.checkIn) today = db.checkIn.date === todayKey ? db.checkIn : emptyDay;
  else if (storedDay?.date === todayKey)
    save({ checkIn: { ...today, date: todayKey } });
}
export function rollover() {
  const key = day(new Date());
  if (todayKey === key) return false;
  todayKey = key;
  today = emptyDay;
  return true;
}
export function setToday(energy: string, blocked: string[]) {
  todayKey = day(new Date());
  if (desktopVault) save({ checkIn: { date: todayKey, energy, blocked } });
  else
    localStorage.setItem(
      dayKey,
      JSON.stringify({ date: day(new Date()), energy, blocked }),
    );
  today = { energy, blocked };
}
function day(t: Date) {
  return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 86400000;
}
export function days(at: string) {
  return Math.max(0, day(new Date()) - day(new Date(at)));
}
// Exact variation names only. Do not transfer machine stacks, barbell loads,
 // alternating reps or an aggregate of two dumbbells to another movement.
export function symmetryPriors(state: State, location: string) {
  const out:Record<string,{days:number;grams:number;reps:number;samples:number}>={};
  const map:Record<string,string>={
    "Standard Push-ups":"pushup", "Pull-ups (Pronated Grip)":"pullup",
    "Lateral Raises (Dumbbell)":"lateral", "One Arm Row (Dumbbell)":"row",
    "Dumbbell Shrugs":"shrug","Bilateral Bicep Curl with Rotation (Dumbbell)":"curl"
  };
  for(const [name,id] of Object.entries(map)){
    const body=id==="pullup"||id==="pushup";
    if(body&&state.baselines?.[0]?.[id as "pullup"|"pushup"]!=null)continue;
    const rows=(state.archive?.ledger??[]).filter(r=>r.name===name&&!r.warm&&
      Number.isInteger(r.reps)&&r.reps!>0&&r.reps!<=999&&
      (body?!r.kg:typeof r.kg==="number"&&r.kg>0&&r.kg<=1000));
    const latest=rows.map(r=>r.day).sort().at(-1);
    if(!latest)continue;
    const age=days(latest+"T12:00:00");
    if(!age||age>120||state.history.some(h=>h.location===location&&days(h.at)<=age&&h.sets.some(r=>!r.warm&&r.id===id)))continue;
    const same=rows.filter(r=>r.day===latest);
    const grams=Math.min(...same.map(r=>Math.round((r.kg??0)*1000)));
    const samples=same.filter(r=>Math.round((r.kg??0)*1000)===grams);
    if(samples.length>=2)out[id]={grams,days:age,reps:Math.min(...samples.map(r=>r.reps!)),samples:samples.length};
  }
  return out;
}
export async function suggest(workout?: Workout): Promise<Plan> {
  if (db.live) return db.live.plan;
  return computePlan(
    db.preferred?.[workout?.location ?? db.location] ?? {},
    workout,
  );
}
export function computePlan(preferred: Record<string, string>, workout?: Workout, ahead=0) {
  const { goal, technique, condition, history } = db;
  const { minutes, focus, location } = workout ?? db;
  const input = {
    goal,
    technique,
    condition,
    minutes,
    focus,
    location,
    torso:workout?.split==="upper"?workout.torso:undefined,
    energy:ahead?"ready":today.energy,
    blocked:[...(ahead?[]:today.blocked),...(workout?.split==="upper"?["legs","hips","calves","core"]:workout?.split==="lower"?["pull","push","arms"]:[])],
    preferred,
    adaptive:db.week?.adaptive!==false,
    balance: db.week?.balance ?? false,
    rotate: db.week?.rotate ?? false,
    limits: db.week?.limits ?? {},
    reference: db.baselines?.length
      ? {
          pullup:
            db.baselines[0].pullup ??
            (db.baselines[0].maxPullups === 0 ? 0 : undefined),
          pushup: db.baselines[0].pushup,
          dips: db.baselines[0].dips,
        }
      : (db.archive?.profile.reference ?? {}),
    gear: db.gear[location],
    archive: symmetryPriors(db, location),
    history: history
      .map((s) => ({ ...s, sets: s.sets.flatMap((row,i) =>
        row.warm ? [] : [s.sets[i-1]?.warm ? {...row,restSeconds:undefined} : row]) }))
      .filter((s) => Date.parse(s.at)<=Date.now() && s.sets.length && days(s.at)+ahead <= 28)
      .map((s) => ({
        ...s,
        days: days(s.at)+ahead,
        hours: Math.max(
          0,
          Math.floor(
            (Date.now() + ahead*86400000 - Date.parse(s.sets.at(-1)?.at || s.at)) / 3600000,
          ),
        ),
      })),
  };
  const snapshot=db;
  return requestEngine<Plan>(input).then(plan=>{
    if(ahead||db!==snapshot)return plan;
    return adaptCalves(plan,snapshot,location,input.energy,input.blocked,preferred,
      ()=>requestEngine<Plan>({...input,preferred:{...preferred,calves:"singlecalf"}}));
  });
}
export async function substitute(group: string, id: string) {
  const live = db.live;
  const old = live?.plan.slots.find((s) => s.group === group);
  if (
    !live ||
    !old ||
    rows(old).length ||
    !old.alternatives?.some((a) => a.id === id)
  )
    throw Error("Revisa la alternativa o las series ya realizadas.");
  const plan = await computePlan(
    {
      ...db.preferred?.[db.location],
      [group]: id,
    },
    live.workout,
  );
  const swap = plan.slots.find((s) => s.group === group && s.id === id);
  if (!swap || db.live !== live || swap.sets > old.sets)
    throw Error(
      "No se ha podido cambiar este movimiento con la configuración actual.",
    );
  const seconds =
    live.plan.seconds +
    (swap.sets - old.sets) * 60 +
    swap.rest * (swap.sets - 1) -
    old.rest * (old.sets - 1);
  if (
    seconds > (live.workout?.minutes ?? db.minutes) * 60 &&
    seconds > live.plan.seconds
  )
    throw Error("La alternativa supera el tiempo disponible.");
  save({
    live: {
      ...live,
      plan: {
        ...live.plan,
        adjusted: [
          ...(live.plan.adjusted || []).filter((x) => x !== old.id),
          ...(plan.adjusted?.includes(id) ? [id] : []),
        ],
        seconds,
        slots: live.plan.slots.map((s) => (s === old ? swap : s)),
      },
    },
  });
}
export async function requestEngine<T>(input: unknown): Promise<T> {
  const android = (
    window as Window & { FreeBodyAndroid?: { plan: (input: string) => string } }
  ).FreeBodyAndroid;
  if (android) {
    const output = android.plan(JSON.stringify(input));
    if (!output)
      throw Error("Revisa el equipo y el historial para calcular el plan.");
    return JSON.parse(output) as T;
  }
  const native = (
    window as Window & {
      __TAURI__?: {
        core: { invoke: (cmd: string, args: unknown) => Promise<T> };
      };
    }
  ).__TAURI__;
  if (native) return native.core.invoke("plan", { input });
  const res = await fetch("/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok)
    throw Error("Error al calcular el plan. Revisa el equipo y los valores.");
  return res.json();
}
export function start(plan: Plan, booking?: { day: string; workout: Workout }) {
  if (!db.live && plan.slots.length)
    save({
      location: booking?.workout.location ?? db.location,
      live: {
        plan,
        workout: booking?.workout,
        session: {
          scheduledFor: booking?.day,
          block: booking?.workout.block,
          at: new Date().toISOString(),
          location: booking?.workout.location ?? db.location,
          sets: [],
          seconds: 0,
          id: crypto.randomUUID(),
        },
        restUntil: 0,
      },
    });
}
export function rows(s: Slot) {
  return db.live?.session.sets.filter((r) => r.id === s.id && !r.warm) ?? [];
}
export function log(
  s: Slot,
  grams: number,
  reps: string,
  rir: string,
  warm = false,
  readiness?: Record<string, number>,
  rest = "",
  limiter = "",
) {
  const l = db.live;
  if (!l || !s.options.includes(grams) || rows(s).length >= s.sets)
    throw Error("Revisa la carga elegida.");
  const row = {
    id: s.id,
    grams,
    warm,
    limiter: !warm && ["grip","target","core","general"].includes(limiter)?limiter:undefined,
    reps: parseNumberInput(reps, 1, 999, true),
    rir: rir === "" ? null : parseNumberInput(rir, 0, 5, true),
    target: s.sets,
    weekTrigger:!warm&&l.plan.recovery_week?.start?l.plan.recovery_week.triggers:undefined,
    unloading:!warm&&(s.dose?.action==="deload"||s.dose?.action==="light"||(s.dose?.action==="resume"&&s.sets<s.dose.base))?true:undefined,
    trialBase: !warm && (s.dose?.action==="add"||s.dose?.action==="retain")?s.dose.base:undefined,
    plannedReps: warm ? undefined : s.reps,
    plannedGrams: warm ? undefined : s.grams,
    readiness: warm ? undefined : readiness,
    restSeconds:
      !warm && rest.trim() ? parseNumberInput(rest, 0, 7200, true) : undefined,
    at: new Date().toISOString(),
  };
  save({
    live: {
      ...l,
      measured: undefined,
      restUntil: Date.now() + s.rest * 1000,
      session: { ...l.session, sets: [...l.session.sets, row] },
    },
  });
}
export function undo() {
  const l = db.live;
  if (l)
    save({
      live: {
        ...l,
        measured: undefined,
        restUntil: 0,
        session: { ...l.session, sets: l.session.sets.slice(0, -1) },
      },
    });
}
export function finish() {
  const l = db.live;
  if (!l) return;
  const session = {
    ...l.session,
    seconds: Math.max(
      0,
      Math.round((Date.now() - Date.parse(l.session.at)) / 1000),
    ),
  };
  save({
    live: null,
    history: session.sets.length ? [session, ...db.history] : db.history,
  });
}
export function record(
  kind: string,
  raw: string,
  note: string,
  sample?: Sample,
  amend?: string,
) {
  if (!Object.hasOwn(metrics, kind) && !Object.hasOwn(activities, kind))
    throw Error("Selecciona una opción.");
  const value =
    unit(kind) === "%"
      ? parseNumberInput(raw, 0, 100)
      : activities[kind]
        ? parseNumberInput(raw, 1, 1440, true)
        : parseNumberInput(raw);
  if (amend) {
    const original = db.entries.find((e) => e.id === amend && e.kind === kind);
    if (!original?.sample || !sample)
      throw Error("Solo puedes corregir lecturas manuales de esta versión.");
    const prior = {
      value: original.value,
      note: original.note,
      sample: original.sample,
      edited: new Date().toISOString(),
    };
    const replacement = {
      ...original,
      sample,
      value,
      note: note.trim().slice(0, 140),
      revisions: [prior, ...(original.revisions || [])],
    };
    save({
      entries: db.entries.map((e) => (e === original ? replacement : e)),
    });
    return;
  }
  save({
    entries: [
      {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        kind,
        value,
        note: note.trim().slice(0, 140),
        sample,
      },
      ...db.entries,
    ],
  });
}
export function progress() {
  return [
    ...db.entries.map((e) => ({
      ...e,
      title:
        (metrics[e.kind] || activities[e.kind]) +
        " · " +
        fmt(e.value) +
        " " +
        (metrics[e.kind] ? unit(e.kind) : "min"),
    })),
    ...db.history.map((h) => ({
      ...h,
      title: places[h.location] + " · " + h.sets.length + " series",
      note: h.sets
        .map(
          (r) =>
            (r.warm ? "Calentamiento · " : "") +
            names[r.id] +
            " " +
            r.reps +
            " rep" +
            (r.grams
              ? " × " +
                fmt(r.grams / 1000) +
                " kg" +
                (r.id === "assisted" ? " asistencia" : "")
              : "") +
            (r.rir !== null ? " (RIR " + r.rir + ")" : ""),
        )
        .join(" · "),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}
export const esc = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function recordedLoad(id: string, grams: number) {
  return (
    fmt(grams / 1000) +
    " kg" +
    ([
      "curl",
      "press",
      "overhead",
      "hammer",
      "split",
      "dbcalf",
      "hinge",
      "rowpair",
      "lateral",
      "shrug",
      "reversecurl",
    ].includes(id)
      ? " por mano"
      : id === "assisted"
        ? " de asistencia"
        : "")
  );
}
export function kg(s: Slot, n: number) {
  return n
    ? fmt(n / 1000) +
        " kg" +
        (s.gear === "dumbbells"
          ? " por mano"
          : s.gear === "assist"
            ? " de asistencia"
            : "")
    : s.gear === "band"
      ? "Banda"
      : "Peso corporal";
}
export const dateLabel = (at: string) =>
  new Date(at).toLocaleDateString("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const count = (p: Plan) => p.slots.reduce((a, b) => a + b.sets, 0);

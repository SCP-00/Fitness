import {watchHealth} from "./watchHealth.js";
import {healthInput} from "./healthArchive.js";
import {intervals} from "./intervals.js";
import { db, save, esc, activities } from "../model.js";
import { validDaily, type Daily } from "./daily.js";

const fields = {
  sleep: "Sueño",
  steps: "Pasos",
  protein: "Proteína",
  kcal: "Energía ingerida",
  restingHeartRate: "Frecuencia cardiaca en reposo",
  hrv: "Variabilidad del ritmo cardiaco (HRV)",
};
type Field = keyof Daily;
type Totals = Record<string, Daily>;
const order: Field[] = ["sleep", "steps", "protein", "kcal", "restingHeartRate", "hrv"];
const averages: Field[] = ["restingHeartRate", "hrv"];
const ids: Record<string, Field> = {
  HKCategoryTypeIdentifierSleepAnalysis: "sleep",
  HKQuantityTypeIdentifierStepCount: "steps",
  HKQuantityTypeIdentifierDietaryProtein: "protein",
  HKQuantityTypeIdentifierDietaryEnergyConsumed: "kcal",
  HKQuantityTypeIdentifierRestingHeartRate: "restingHeartRate",
  HKQuantityTypeIdentifierHeartRateVariabilitySDNN: "hrv",
};
const units: Record<string, string[]> = {
  steps: ["count"],
  protein: ["g"],
  kcal: ["kcal"],
  restingHeartRate: ["count/min", "bpm"],
  hrv: ["ms"],
};
const hour = 3600000;

async function healthXml(file: File) {
  return (await healthInput(file)).stream();
}
function timestamp(s: string) {
  const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d)$/.exec(s);
  if(!m||!Number.isFinite(Date.parse(m[1]))||new Date(m[1]).toISOString().slice(0,10)!==m[1]||m[2].startsWith("24:"))return NaN;
  return m ? Date.parse(m[1] + "T" + m[2] + m[3] + ":" + m[4]) : NaN;
}
function civilDate(ms:number,local=false){
  if(local){
    const d=new Date(ms);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  }
  return new Date(ms - 5 * hour).toISOString().slice(0, 10);
}
function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return (
    (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) /
    2
  );
}
function workoutMinutes(attrs: Record<string, string>, start: number, end: number) {
  const raw = attrs.duration === undefined || attrs.duration === "" ? NaN : Number(attrs.duration);
  const unit = (attrs.durationUnit || "min").toLowerCase();
  const factor = unit === "min" ? 1 : unit === "hr" || unit === "h" ? 60 : unit === "s" || unit === "sec" ? 1 / 60 : NaN;
  const fromAttr = Number.isFinite(raw) && raw > 0 && Number.isFinite(factor) ? raw * factor : NaN;
  return Number.isFinite(fromAttr) ? fromAttr : (end - start) / 60000;
}
const workoutTypes: Record<string, { kind: string; label: string }> = {
  HKWorkoutActivityTypeWalking: { kind: "walk", label: "Caminata" },
  HKWorkoutActivityTypeHiking: { kind: "walk", label: "Caminata" },
  HKWorkoutActivityTypeRunning: { kind: "run", label: "Carrera" },
  HKWorkoutActivityTypeCycling: { kind: "bike", label: "Ciclismo" },
  HKWorkoutActivityTypeSwimming: { kind: "swim", label: "Natación" },
  HKWorkoutActivityTypeJumpRope: { kind: "rope", label: "Saltar la cuerda" },
  HKWorkoutActivityTypeYoga: { kind: "mobility", label: "Yoga" },
  HKWorkoutActivityTypePilates: { kind: "mobility", label: "Pilates" },
  HKWorkoutActivityTypeFlexibility: { kind: "mobility", label: "Estiramientos" },
  HKWorkoutActivityTypeMindAndBody: { kind: "mobility", label: "Movilidad" },
  HKWorkoutActivityTypeCooldown: { kind: "mobility", label: "Enfriamiento" },
  HKWorkoutActivityTypeTraditionalStrengthTraining: { kind: "sport", label: "Entrenamiento de fuerza" },
  HKWorkoutActivityTypeFunctionalStrengthTraining: { kind: "sport", label: "Entrenamiento funcional" },
  HKWorkoutActivityTypeHighIntensityIntervalTraining: { kind: "sport", label: "HIIT" },
  HKWorkoutActivityTypeCrossTraining: { kind: "sport", label: "Entrenamiento cruzado" },
  HKWorkoutActivityTypeCoreTraining: { kind: "sport", label: "Abdomen" },
  HKWorkoutActivityTypeElliptical: { kind: "sport", label: "Elíptica" },
  HKWorkoutActivityTypeRowing: { kind: "sport", label: "Remo" },
  HKWorkoutActivityTypeStairClimbing: { kind: "sport", label: "Escaleras" },
  HKWorkoutActivityTypeBasketball: { kind: "sport", label: "Baloncesto" },
  HKWorkoutActivityTypeSoccer: { kind: "sport", label: "Fútbol" },
  HKWorkoutActivityTypeTennis: { kind: "sport", label: "Tenis" },
  HKWorkoutActivityTypeBadminton: { kind: "sport", label: "Bádminton" },
  HKWorkoutActivityTypeBoxing: { kind: "sport", label: "Boxeo" },
  HKWorkoutActivityTypeMartialArts: { kind: "sport", label: "Artes marciales" },
  HKWorkoutActivityTypeDance: { kind: "sport", label: "Baile" },
  HKWorkoutActivityTypeMixedCardio: { kind: "sport", label: "Cardio mixto" },
  HKWorkoutActivityTypeOther: { kind: "other", label: "Otra actividad" },
};
const workoutKind = (type: string) =>
  workoutTypes[type] ?? { kind: "other", label: "Otra actividad" };

type Bucket = { sum: number; count: number; extra?:number; duplicates?:number };
type DailySources = Map<Field, Map<string, Map<string, Bucket>>>;
type WeightDay = { day: string; kg: number; at: number; count: number };
type WorkoutItem = {
  at: string;
  day: string;
  start: number;
  kind: string;
  label: string;
  minutes: number;
  source: string;
  note: string;
};
type Parsed = {
  daily: DailySources;
  overlaps:Map<string,number>;
  weights: Map<string, Map<string, WeightDay>>;
  workouts: Map<string, WorkoutItem[]>;
};

// Streaming projection of Apple Health Record and Workout start tags. Never render raw markup.
export async function readHealth(file:File, local:boolean, active:()=>boolean, progress:(text:string)=>void):Promise<Parsed>{
  const date=(ms:number)=>civilDate(ms,local);
  const parsed: Parsed = { daily: new Map(), overlaps:new Map(), weights: new Map(), workouts: new Map() };
  const nights = new Map<string, Array<[number, number, number]>>();
  const steps = new Map<string, Array<[number, number, number]>>();
  const weightDrafts = new Map<string, Map<string, { values: number[]; latest: number }>>();
  const stream = (
    (await healthXml(file)) as unknown as ReadableStream<BufferSource>
  )
    .pipeThrough(new TextDecoderStream("utf-8", { fatal: true }))
    .getReader();
  let rest = "",
    count = 0,
    root = false,
    closed = false;
  const seen = new Set<string>();
  try {
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      if (!active())
        throw Error("Cancelado");
      const chunk = rest + value;
      if (chunk.includes("<HealthData")) root = true;
      if (chunk.includes("</HealthData>")) closed = true;
      const cut = chunk.lastIndexOf(">");
      rest = chunk.slice(cut + 1);
      if (rest.length > 1048576) throw Error("Registro demasiado largo");
      const slice = chunk.slice(0, cut + 1);
      for (const match of slice.matchAll(/<Record\s+([^<>]*)>/g)) {
        const raw = match[1];
        if (
          !/Identifier(?:SleepAnalysis|StepCount|DietaryProtein|DietaryEnergyConsumed|RestingHeartRate|HeartRateVariabilitySDNN|BodyMass)"/.test(
            raw,
          )
        )
          continue;
        const duplicate=seen.has("r:" + raw);
        if(duplicate&&!/Identifier(?:DietaryEnergyConsumed|DietaryProtein|StepCount)"/.test(raw))continue;
        seen.add("r:" + raw);
        const attrs = Object.fromEntries(
          Array.from(raw.matchAll(/(\w+)="([^"]*)"/g), (a) => [a[1], a[2]]),
        );
        const src = attrs.sourceName;
        if (!src) continue;
        const start = timestamp(attrs.startDate),
          end = timestamp(attrs.endDate);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end > Date.now())
          continue;
        if (attrs.type === "HKQuantityTypeIdentifierBodyMass") {
          const n = Number(attrs.value);
          const kg = attrs.unit === "kg" ? n : attrs.unit === "lb" || attrs.unit === "lbs" ? n * 0.45359237 : NaN;
          if (!attrs.value || !Number.isFinite(kg) || !(kg > 0) || kg > 1000) continue;
          const map = weightDrafts.get(src) ?? new Map<string, { values: number[]; latest: number }>();
          const key = date(start);
          const draft = map.get(key) ?? { values: [], latest: 0 };
          draft.values.push(kg);
          draft.latest = Math.max(draft.latest, start);
          map.set(key, draft);
          weightDrafts.set(src, map);
          count++;
          continue;
        }
        const field = ids[attrs.type];
        if (!field) continue;
        if (field === "sleep") {
          if (
            !/^HKCategoryValueSleepAnalysis(?:Asleep(?:Unspecified|Core|Deep|REM)?|Awake)$/.test(
              attrs.value,
            ) ||
            end === start ||
            end - start > 24 * hour
          )
            continue;
          if (!nights.has(src)) nights.set(src, []);
          nights.get(src)!.push([start, end, attrs.value.endsWith("Awake") ? 0 : 1]);
          count++;
          continue;
        }
        if (!Object.hasOwn(units, field)) continue;
        const unitList = units[field];
        const n = Number(attrs.value);
        if (!unitList.includes(attrs.unit) || !attrs.value || !Number.isFinite(n) || n < 0)
          continue;
        if(field==="steps"){
          if(end-start>48*hour)continue;
          if(!steps.has(src))steps.set(src,[]);
          steps.get(src)!.push([start,end,n]);count++;
          continue;
        }
        const map = parsed.daily.get(field) ?? new Map<string, Map<string, Bucket>>();
        const days = map.get(src) ?? new Map<string, Bucket>();
        const day = date(start);
        const bucket = days.get(day) ?? { sum: 0, count: 0 };
        if(duplicate){
          bucket.extra=(bucket.extra??0)+n;
          bucket.duplicates=(bucket.duplicates??0)+1;
          continue;
        }
        bucket.sum += n;
        bucket.count++;
        days.set(day, bucket);
        map.set(src, days);
        parsed.daily.set(field, map);
        count++;
      }
      for (const match of slice.matchAll(/<Workout\s+([^<>]*)>/g)) {
        const raw = match[1];
        if (seen.has("w:" + raw)) continue;
        seen.add("w:" + raw);
        const attrs = Object.fromEntries(
          Array.from(raw.matchAll(/(\w+)="([^"]*)"/g), (a) => [a[1], a[2]]),
        );
        const src = attrs.sourceName;
        const type = attrs.workoutActivityType;
        if (!src || !type) continue;
        const start = timestamp(attrs.startDate),
          end = timestamp(attrs.endDate);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end > Date.now())
          continue;
        const minutes = workoutMinutes(attrs, start, end);
        if (!Number.isFinite(minutes) || minutes <= 0) continue;
        const rounded = Math.max(1, Math.round(minutes));
        if (rounded > 1440) continue;
        const kind = workoutKind(type);
        if (!Object.hasOwn(activities, kind.kind)) continue;
        const item: WorkoutItem = {
          at: new Date(start).toISOString(),
          day: date(start),
          start,
          kind: kind.kind,
          label: kind.label,
          minutes: rounded,
          source: src,
          note: "Apple Salud · " + kind.label,
        };
        const list = parsed.workouts.get(src) ?? [];
        list.push(item);
        parsed.workouts.set(src, list);
        count++;
      }
      progress(`Leyendo en este equipo · ${count.toLocaleString("es-CO")} registros compatibles`);
    }
  } finally {
    await stream.cancel();
  }
  if (!root || !closed || !count)
    throw Error(
      "Selecciona el ZIP de Salud o su XML completo, con registros compatibles.",
    );
  for(const [field,group] of [["steps",steps],["sleep",nights]] as const){
    for(const [src,ranges] of group){
      const stats={overlaps:0};
      const days=intervals(ranges,field==="sleep",local,stats);
      if(field==="steps")parsed.overlaps.set(src,stats.overlaps);
      if(field==="sleep")for(const day of days.keys())if(day>date(Date.now()))days.delete(day);
      if(!days.size)continue;
      if(!parsed.daily.has(field))parsed.daily.set(field,new Map());
      parsed.daily.get(field)!.set(src,new Map([...days].map(([day,sum])=>[day,{sum,count:1}])));
    }
  }
  for (const [src, days] of weightDrafts) {
    const out = new Map<string, WeightDay>();
    for (const [day, draft] of days)
      out.set(day, {
        day,
        kg: Math.round(median(draft.values) * 100) / 100,
        at: draft.latest,
        count: draft.values.length,
      });
    parsed.weights.set(src, out);
  }
  return parsed;
}

type PendingEntry = { at: string; kind: string; value: number; note: string };
type Pending = { daily: Totals; entries: PendingEntry[] };
const pending = new WeakMap<HTMLFormElement, Pending>();
type DailyStat = { field: Field; days: string[]; min: number; max: number; avg: number };
type Built = {
  rows: Totals;
  weights: WeightDay[];
  workouts: WorkoutItem[];
  stats: DailyStat[];
  skipped: number;
  total: number;
  days: string[];
};
const fmt = (value: number, digits = 1) =>
  value.toLocaleString("es-CO", { maximumFractionDigits: digits });
const unit = (field: Field) =>
  field === "sleep" ? "h" : field === "steps" ? "pasos" : field === "protein" ? "g" : field === "kcal" ? "kcal" : field === "restingHeartRate" ? "lpm" : "ms";
const valueText = (field: Field, value: number) =>
  fmt(value, field === "steps" ? 0 : field === "sleep" ? 2 : 1);
function rangeText(stat: DailyStat) {
  const u = unit(stat.field);
  if (stat.min === stat.max) return valueText(stat.field, stat.avg) + " " + u;
  return (
    valueText(stat.field, stat.min) + "–" + valueText(stat.field, stat.max) + " " + u +
    " · promedio " + valueText(stat.field, stat.avg) + " " + u
  );
}
function previewHtml(built: Built) {
  const head = `<div class="health-preview-head"><b>Vista previa antes de guardar</b><span>${
    built.total
  } ${built.total === 1 ? "dato nuevo" : "datos nuevos"} · ${built.days.length} ${
    built.days.length === 1 ? "día" : "días"
  }</span></div>`;
  if (!built.total) {
    return (
      head +
      `<p>${built.skipped ? "No hay datos nuevos. " + built.skipped + " valores existentes o fuera de rango se omitirán." : "Sin datos nuevos con las fuentes elegidas."}</p>`
    );
  }
  const sortedWeights = [...built.weights].sort((a, b) => a.day.localeCompare(b.day));
  const shownWeights = sortedWeights.slice(-6);
  const weightSection = sortedWeights.length
    ? `<section data-preview="weight"><h4>Peso</h4><p>${sortedWeights.length} ${
        sortedWeights.length === 1 ? "día" : "días"
      } · mediana diaria</p><ul>${shownWeights
        .map((item) => `<li><span>${item.day}</span><b>${fmt(item.kg, 2)} kg</b></li>`)
        .join("")}</ul>${sortedWeights.length > shownWeights.length ? `<small>Y ${sortedWeights.length - shownWeights.length} días más.</small>` : ""}<small>Si ya tienes peso ese día, se conserva el tuyo.</small></section>`
    : "";
  const heart = built.stats.filter(
    (stat) => stat.field === "restingHeartRate" || stat.field === "hrv",
  );
  const heartSection = heart.length
    ? `<section data-preview="heart"><h4>Corazón</h4>${heart
        .map(
          (stat) =>
            `<p><b>${esc(fields[stat.field])}</b> · ${stat.days.length} ${
              stat.days.length === 1 ? "día" : "días"
            } · ${rangeText(stat)}</p>`,
        )
        .join("")}<small>Promedio diario de la fuente elegida. No se suman lecturas de varios dispositivos.</small></section>`
    : "";
  const sortedWorkouts = [...built.workouts].sort((a, b) => b.start - a.start);
  const shownWorkouts = sortedWorkouts.slice(0, 8);
  const workoutSection = sortedWorkouts.length
    ? `<section data-preview="workouts"><h4>Entrenamientos</h4><p>${sortedWorkouts.length} ${
        sortedWorkouts.length === 1 ? "entrenamiento" : "entrenamientos"
      } · ${sortedWorkouts.reduce((sum, item) => sum + item.minutes, 0)} min</p><ul>${shownWorkouts
        .map(
          (item) =>
            `<li><span>${item.day}</span><b>${esc(item.label)} · ${item.minutes} min</b></li>`,
        )
        .join("")}</ul>${
        sortedWorkouts.length > shownWorkouts.length
          ? `<small>Y ${sortedWorkouts.length - shownWorkouts.length} entrenamientos más.</small>`
          : ""
      }<small>Se guardan como actividad en tu historial; no crean series detalladas.</small></section>`
    : "";
  const other = built.stats.filter(
    (stat) => stat.field !== "restingHeartRate" && stat.field !== "hrv",
  );
  const dailySection = other.length
    ? `<section data-preview="daily"><h4>Totales diarios</h4><ul>${other
        .map(
          (stat) =>
            `<li><span>${esc(fields[stat.field])}</span><b>${stat.days.length} ${
              stat.days.length === 1 ? "día" : "días"
            } · ${rangeText(stat)}</b></li>`,
        )
        .join("")}</ul><small>Los días existentes no se reemplazan.</small></section>`
    : "";
  return (
    head +
    `<p class="micro">Revisa los datos nuevos. Todavía no se guardó nada: pulsa «Añadir al diario» para confirmar.</p>` +
    `<div class="health-preview-grid">${weightSection}${heartSection}${workoutSection}${dailySection}</div>` +
    `<p class="micro">${
      built.skipped ? built.skipped + " existentes o fuera de rango omitidos. " : ""
    }No se modifica nada hasta guardar. Los datos existentes se conservan.</p>`
  );
}

export function healthForm() {
  return `<p>En tu iPhone, abre Salud → perfil → Exportar todos los datos de salud. Elige el ZIP descargado o, si lo descomprimiste, export.xml o exportar.xml.</p>
 <button type="button" class="link" data-watch hidden>Vigilar un archivo de Salud</button><small data-watch-status aria-live="polite"></small>
 <label>Archivo local de Salud · ZIP o XML<input type="file" accept=".xml,.zip,application/zip,text/xml" required></label>
 <label>Zona horaria<select id="health-zone"><option value="co">Colombia</option><option value="local">Hora local del dispositivo</option></select></label>
 <p class="micro">Lectura local del ZIP o XML: pasos, sueño, energía, proteína, peso, frecuencia cardiaca en reposo, variabilidad del ritmo cardiaco (HRV) y entrenamientos. El sueño va de mediodía a mediodía. Peso y corazón se resumen por día usando la fuente elegida. Los entrenamientos se guardan como actividad, sin series detalladas. Elige una fuente por indicador para evitar duplicados. Verás una vista previa antes de guardar y se conservan los datos existentes.</p>
 <p class="micro">Los pasos superpuestos se prorratean por tiempo. El sueño descuenta intervalos de vigilia de la misma fuente.</p><div class="sources"></div><div class="health-preview" aria-live="polite"></div><div class="estimate" aria-live="polite"></div>`;
}
export function bindHealth(form: HTMLFormElement) {
  const zone=form.querySelector<HTMLSelectElement>("#health-zone")!;
  const field = form.querySelector<HTMLInputElement>('input[type="file"]')!,
    panel = form.querySelector<HTMLElement>(".sources")!,
    previewBox = form.querySelector<HTMLElement>(".health-preview")!,
    message = form.querySelector<HTMLElement>(".estimate")!,
    submit = form.querySelector<HTMLButtonElement>("button.primary")!;
  submit.disabled = true;
  watchHealth(form,field,submit,()=>{
    pending.delete(form);panel.replaceChildren();panel.onchange=null;
    previewBox.replaceChildren();message.textContent="";
  });
  zone.onchange=()=>{if(field.files?.length&&!field.disabled)field.dispatchEvent(new Event("change"))};
  field.onchange = async () => {
    pending.delete(form);
    submit.disabled = true;
    panel.innerHTML = "";
    previewBox.innerHTML = "";
    panel.onchange = null;
    const file = field.files?.[0];
    if (!file) return;
    field.disabled = true;
    try {
      zone.disabled=true;
      const local=zone.value==="local";
      const date=(ms:number)=>civilDate(ms,local);
      const parsed=await readHealth(file,local,()=>form.isConnected&&!!form.closest("dialog[open]"),text=>{message.textContent=text});
      if(!form.isConnected||!form.closest("dialog[open]"))return;
      for (const key of order) {
        const options = parsed.daily.get(key);
        if (!options?.size) continue;
        panel.insertAdjacentHTML(
          "beforeend",
          `<label>${esc(fields[key])}<select name="${key}"><option value="">Omitir</option>${[...options]
            .map(
              ([src, days], i) =>
                `<option value="${i}" ${options.size === 1 ? "selected" : ""}>${esc(src)} · ${days.size} días</option>`,
            )
            .join("")}</select></label>`,
        );
      }
      for(const key of ["kcal","protein"] as const){
        const sources=parsed.daily.get(key);
        if(sources&&[...sources.values()].some(days=>[...days.values()].some(b=>b.duplicates)))
          panel.insertAdjacentHTML("beforeend",`<label data-repeat="${key}" hidden><input type="checkbox"> Contar también porciones idénticas de ${esc(fields[key])}</label>`);
      }
      if (parsed.weights.size) {
        panel.insertAdjacentHTML(
          "beforeend",
          `<label>Peso<select name="weight"><option value="">Omitir</option>${[...parsed.weights]
            .map(
              ([src, days], i) =>
                `<option value="${i}" ${parsed.weights.size === 1 ? "selected" : ""}>${esc(src)} · ${days.size} días</option>`,
            )
            .join("")}</select></label>`,
        );
      }
      if (parsed.workouts.size) {
        panel.insertAdjacentHTML(
          "beforeend",
          `<label>Entrenamientos<select name="workouts"><option value="">Omitir</option>${[...parsed.workouts]
            .map(
              ([src, list], i) =>
                `<option value="${i}" ${parsed.workouts.size === 1 ? "selected" : ""}>${esc(src)} · ${list.length} ${
                  list.length === 1 ? "entrenamiento" : "entrenamientos"
                }</option>`,
            )
            .join("")}</select></label>`,
        );
      }
      const refresh = () => {
        const choice = (name: string) => {
          const select = panel.querySelector<HTMLSelectElement>(`select[name="${name}"]`);
          return select ? select.value : "";
        };
        const rows: Totals = {};
        const hints:string[]=[];
        let skipped = 0,
          total = 0;
        for (const key of order) {
          const selected = choice(key);
          const repeat=panel.querySelector<HTMLElement>(`[data-repeat="${key}"]`);
          const box=repeat?.querySelector<HTMLInputElement>("input");
          if(repeat)repeat.hidden=true;
          if (selected === "") {
            if((parsed.daily.get(key)?.size??0)>1)hints.push(fields[key]+" con varias fuentes. Elige una para incluirlo.");
            if(box){box.checked=false;delete box.dataset.choice}
            continue;
          }
          const options = parsed.daily.get(key);
          if (!options) continue;
          const sourceDays = [...options.values()][Number(selected)];
          if (!sourceDays) continue;
          if(key==="steps"){
            const n=parsed.overlaps.get([...options.keys()][Number(selected)]);
            if(n)hints.push(n+" registros de pasos superpuestos o repetidos ajustados.");
          }
          if(repeat&&box){
            if(box.dataset.choice!==selected)box.checked=false;
            box.dataset.choice=selected;
            const extra=[...sourceDays.values()].reduce((sum,b)=>sum+(b.extra??0),0);
            if(extra>0){
              repeat.hidden=false;
              hints.push("Porciones idénticas "+(box.checked?"incluidas":"omitidas")+" · "+valueText(key,extra)+" "+unit(key)+".");
            }
          }
          for (const [day, bucket] of sourceDays) {
            const raw = averages.includes(key) ? bucket.sum / bucket.count : bucket.sum+(box?.checked?(bucket.extra??0):0);
            const n = key === "steps" ? Math.round(raw) : Math.round(raw * 100) / 100;
            if (
              db.daily?.[day]?.[key] != null ||
              !validDaily({ [day]: { [key]: n } })
            ) {
              skipped++;
              continue;
            }
            (rows[day] ??= {})[key] = n;
            total++;
          }
        }
        const newWeights: WeightDay[] = [];
        const weightChoice = choice("weight");
        if (weightChoice !== "") {
          const selected = [...parsed.weights.values()][Number(weightChoice)];
          const existingDays = new Set(
            db.entries
              .filter((e) => e.kind === "weight" && Number.isFinite(Date.parse(e.at)))
              .map((e) => date(Date.parse(e.at))),
          );
          for (const item of selected?.values() ?? []) {
            if (
              existingDays.has(item.day) ||
              !Number.isFinite(item.kg) ||
              !(item.kg > 0) ||
              item.kg > 1000
            ) {
              skipped++;
              continue;
            }
            newWeights.push(item);
            total++;
          }
        }
        const newWorkouts: WorkoutItem[] = [];
        const workoutChoice = choice("workouts");
        if (workoutChoice !== "") {
          const selected = [...parsed.workouts.values()][Number(workoutChoice)];
          const chosen = new Set<string>();
          for (const item of selected ?? []) {
            const key = item.at + "|" + item.kind + "|" + item.minutes;
            const exists = db.entries.some(
              (e) => e.at === item.at && e.kind === item.kind && e.value === item.minutes,
            );
            if (
              exists ||
              chosen.has(key) ||
              !Object.hasOwn(activities, item.kind) ||
              !Number.isInteger(item.minutes) ||
              item.minutes < 1 ||
              item.minutes > 1440
            ) {
              skipped++;
              continue;
            }
            chosen.add(key);
            newWorkouts.push(item);
            total++;
          }
        }
        const stats: DailyStat[] = order.flatMap((fieldKey) => {
          const entries = Object.entries(rows)
            .filter(([, row]) => row[fieldKey] != null)
            .sort(([a], [b]) => a.localeCompare(b));
          if (!entries.length) return [];
          const values = entries.map(([, row]) => row[fieldKey]!);
          return [
            {
              field: fieldKey,
              days: entries.map(([day]) => day),
              min: Math.min(...values),
              max: Math.max(...values),
              avg: values.reduce((sum, value) => sum + value, 0) / values.length,
            },
          ];
        });
        const days = [
          ...new Set([
            ...Object.keys(rows),
            ...newWeights.map((item) => item.day),
            ...newWorkouts.map((item) => item.day),
          ]),
        ].sort();
        message.textContent = `${total} ${total === 1 ? "dato nuevo" : "datos nuevos"} en ${days.length} ${
          days.length === 1 ? "día" : "días"
        }. ${skipped} existentes o fuera de rango omitidos.${
          days.length ? ` Desde ${days[0]} hasta ${days.at(-1)}.` : ""
        }`;
        if(hints.length)message.textContent+=" "+hints.join(" ");
        const built: Built = { rows, weights: newWeights, workouts: newWorkouts, stats, skipped, total, days };
        previewBox.innerHTML = previewHtml(built);
        pending.set(form, {
          daily: rows,
          entries: [
            ...newWeights.map((item) => ({
              at: new Date(item.at).toISOString(),
              kind: "weight",
              value: item.kg,
              note: "Apple Salud · peso",
            })),
            ...newWorkouts.map((item) => ({
              at: item.at,
              kind: item.kind,
              value: item.minutes,
              note: item.note,
            })),
          ],
        });
        submit.disabled = !total;
      };
      panel.onchange = refresh;
      refresh();
    } catch (e) {
      message.textContent =
        e instanceof Error ? e.message : "No se pudo leer el archivo.";
    } finally {
      zone.disabled=false;
      field.disabled = false;
    }
  };
}
export function importHealth(form: HTMLFormElement) {
  const data = pending.get(form);
  if (!data || !validDaily(data.daily))
    throw Error("Revisa los datos antes de importar.");
  const entries = data.entries.filter(
    (entry) =>
      Number.isFinite(Date.parse(entry.at)) &&
      typeof entry.note === "string" &&
      entry.note.length <= 140 &&
      (entry.kind === "weight"
        ? Number.isFinite(entry.value) && entry.value > 0 && entry.value <= 1000
        : Object.hasOwn(activities, entry.kind) &&
          Number.isInteger(entry.value) &&
          entry.value >= 1 &&
          entry.value <= 1440),
  );
  const hasDaily = Object.keys(data.daily).length > 0;
  if ((!hasDaily && !entries.length) || (hasDaily && !validDaily(data.daily)))
    throw Error("Revisa los datos antes de importar.");
  const patch: { daily?: Totals; entries?: typeof db.entries } = {};
  if (hasDaily) {
    const daily = { ...db.daily };
    for (const [day, row] of Object.entries(data.daily))
      daily[day] = { ...row, ...daily[day] };
    patch.daily = daily;
  }
  if (entries.length)
    patch.entries = [
      ...entries.map((entry) => ({ id: crypto.randomUUID(), ...entry })),
      ...db.entries,
    ];
  save(patch);
  pending.delete(form);
}

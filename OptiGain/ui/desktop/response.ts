import {forecast,usableReference} from "./forecast.js";
import {limiterPattern} from "./coachStudy.js";
import { recoveryCue } from "./personal-recovery.js";
import { db, days, fmt, names, esc, places, type Slot } from "../model.js";
import { muscle, roles } from "./muscles.js";
const zones = (id: string) => (roles[id]?.[0] || "").split(" ").filter(Boolean);
const grades = ["", "Fatigado", "Normal", "Recuperado"];
export function checkIn(id: string) {
  return zones(id)
    .map(
      (k) =>
        `<label>${muscle[k]}<select title="Estado antes del ejercicio" name="feel-${k}">${grades.map((v, i) => `<option value="${i || ""}">${v || "Sin valorar"}</option>`).join("")}</select></label>`,
    )
    .join("");
}
export function answers(id: string, d: FormData) {
  const pairs = zones(id)
    .filter((k) => d.get("feel-" + k))
    .map((k) => [k, Number(d.get("feel-" + k))]);
  return pairs.length ? Object.fromEntries(pairs) : undefined;
}
function median(v: number[]) {
  const a = [...v].sort((a, b) => a - b);
  return (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2;
}
function key(at: string) {
  return new Date(at).toDateString();
}
function records() {
  const sessions = db.history
    .filter(
      (s) =>
        s.location === db.location &&
        days(s.at) < 84 &&
        Date.parse(s.at) <= Date.now(),
    )
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return sessions.flatMap((s) => {
    const rows = s.sets.filter((r) => !r.warm && r.reps > 0);
    return [...new Set(rows.map((r) => r.id))].map((id) => {
      const sets = rows.filter((r) => r.id === id);
      return { day: key(s.at), at: s.at, first: sets[0], sets };
    });
  });
}
type Observation = ReturnType<typeof records>[number];
export function estimateLabel(s: Slot) {
  const cue=recoveryCue(s);
  if (cue || s.grams == null) return cue;
  const f = forecast(records(), s.id, s.grams, db.live!.session.at);
  if (!f) return "";
  const method=f.useLast?"Última serie comparable":"Mediana reciente";
  const evidence=f.tests>=4 && f.lastError!==null && f.medianError!==null
    ? `<details class="readiness"><summary>¿Por qué esta referencia?</summary><p class="micro">En ${f.tests} días anteriores, el error medio fue de ${fmt(f.lastError)} rep. usando el último registro y ${fmt(f.medianError)} usando la mediana. Solo cambio al último registro si gana en dos de cada tres fechas o más y reduce el error medio al menos media repetición.</p></details>`
    : "";
  return `<p class="micro">${method} a ${fmt(s.grams / 1000)} kg ${s.id === "assisted" ? "de asistencia" : "externos"} · ${fmt(f.mid)} rep. · rango observado ${f.min}–${f.max} en ${f.n} días. El objetivo del plan puede ser distinto.</p>`+evidence;
}
export function planReview(history:typeof db.history,location:string,now=Date.now()){
 const latest = history.filter(s=>s.location===location && Date.parse(s.at)<=now && s.sets.some(r=>!r.warm&&r.reps>0))
   .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0];
 if(!latest) return "";
 const work=latest.sets.filter(r=>!r.warm&&r.reps>0);
 const rows=[...new Set(work.map(r=>r.id))].map(id=>{
   const sets=work.filter(r=>r.id===id);
   const first=sets[0];
   const measured=sets.filter(r=>r.plannedReps!=null && r.plannedGrams===r.grams);
   const reached=measured.filter(r=>r.reps>=r.plannedReps!).length;
   const mode=first.unloading?"Descarga":first.trialBase?"Prueba de volumen":"";
   const target=first.plannedReps!=null? " · "+first.target+" previstas":"";
   const note=measured.length?reached+" de "+measured.length+" series comparables alcanzaron las repeticiones previstas":sets.some(r=>r.plannedGrams!=null)?"Carga diferente · sin comparación":"Sin carga objetivo comparable";
   const pattern=limiterPattern({history},id,location,first.grams,now);
   const comparable=measured.reduce((sum,r)=>sum+r.reps,0);
   const expected=measured.reduce((sum,r)=>sum+r.plannedReps!,0);
   const comparison=measured.length?comparable+" repeticiones de "+expected+" previstas a la carga objetivo. ":"";
   const missing=sets.filter(r=>r.rir==null).length;
   return '<div class="old-reference"><b>'+esc(names[id]??id)+(mode?" · "+mode:"")+'</b><span>'+sets.length+' series registradas'+target+'</span><small>'+comparison+note+(missing?" · Sin RIR en "+missing:"")+'</small>'+(pattern?'<small>'+esc(pattern)+'</small>':'')+'</div>';
 });
 return '<section class="baseline" id="plan-review"><h2>Tu última sesión frente al plan</h2><p>'+new Date(latest.at).toLocaleDateString("es-CO")+' · '+work.length+' series de trabajo</p>'+rows.join("")+'<p class="micro">Solo se comparan las series realizadas con la carga prevista. Un objetivo alcanzado por sí solo no justifica subir el peso.</p></section>';
}

export function responsePanel() {
  const all = records(),
    past: Observation[] = [],
    errors: number[] = [],
    plan: number[] = [],
    notes: string[] = [];
  const recovery = new Map<string, { gap: number[]; changes: number[] }>(),
    last = new Map<string, number>();
  for (const o of all) {
    const r = o.first;
    const f = usableReference(r) ? forecast(past, r.id, r.grams, o.at) : null;
    if (f) errors.push(Math.abs(f.mid - r.reps));
    if (r.plannedReps != null && r.plannedGrams === r.grams)
      plan.push(r.reps - r.plannedReps);
    const stamp = Date.parse(o.at);
    const kg = db.entries.find(
      (e) => e.kind === "weight" && key(e.at) === o.day,
    )?.value;
    const pauses = o.sets.flatMap((s) =>
      s.restSeconds == null ? [] : [s.restSeconds],
    );
    const feelings: string[] = [];
    for (const k of zones(r.id)) {
      const grade = r.readiness?.[k],
        prev = last.get(k);
      if (grade && grades[grade]) {
        feelings.push(muscle[k] + " · " + grades[grade]);
        if (prev !== undefined && prev < stamp) {
          const label = muscle[k] + " · " + grades[grade];
          const rec = recovery.get(label) ?? {
            gap: [] as number[],
            changes: [] as number[],
          };
          rec.gap.push((stamp - prev) / 3600000);
          if (f) rec.changes.push(r.reps - f.mid);
          recovery.set(label, rec);
        }
      }
      if (prev !== stamp) last.set(k, stamp);
    }
    notes.push(
      `<p>${new Date(o.at).toLocaleDateString("es-CO")} · ${esc(names[r.id] || r.id)} · ${r.reps} rep. ${r.plannedGrams === r.grams && r.plannedReps != null ? " / objetivo " + r.plannedReps : ""}${f ? " · referencia " + fmt(f.mid) : ""}<br><small>${[kg ? fmt(kg) + " kg corporales" : "", pauses.length ? "Pausa mediana " + fmt(median(pauses)) + " s (" + pauses.length + ")" : "", ...feelings].filter(Boolean).join(" · ")}</small></p>`,
    );
    past.push(o);
  }
  const mae = (v: number[]) =>
    v.length
      ? fmt(v.reduce((n, x) => n + Math.abs(x), 0) / v.length) +
        " rep. · " +
        v.length +
        (v.length === 1 ? " caso" : " casos")
      : "Sin comparaciones";
  return planReview(db.history,db.location)+`<section class="baseline" id="response"><h2>¿Cómo respondió tu cuerpo?</h2><p>Desvío absoluto medio frente al objetivo · ${mae(plan)}</p><p>Error medio absoluto de la referencia · ${mae(errors)}</p><p class="micro">Primera serie efectiva · lugar actual · 12 semanas. Solo se evalúan objetivos guardados a la carga prevista. La referencia usa entre 3 y 8 días anteriores con el mismo ejercicio y carga. Compara la mediana con tu último registro y excluye descargas y límites externos. El esfuerzo puede variar.</p>
${[...recovery].map(([label, v]) => `<div class="old-reference"><b>${label}</b> · ${fmt(Math.round(median(v.gap)))} h entre inicios de sesión · ${v.gap.length} registros${v.changes.length ? " · diferencia mediana frente a referencia " + fmt(median(v.changes)) + " rep. (" + v.changes.length + ")" : ""}</div>`).join("") || "<p>Valora cada zona al registrar la primera serie. Tras repetirla en otra sesión podrás comparar los intervalos.</p>"}
<p class="micro">Intervalos observados para músculos principales en este lugar. No estiman el descanso necesario ni incluyen trabajo fuera de OptiGain.</p>
${notes.length ? `<details class="technique"><summary>Ver sesiones, peso y descansos</summary>${notes.reverse().join("")}</details>` : ""}</section>`;
}

export function gainPanel(){
  const past:Observation[]=[], trends:string[]=[], audit:string[]=[];
  const seen=new Set<string>();
  const all=records();
  const deltas:number[]=[];
  let below=0,above=0;
  for(const o of all){
    const r=o.first, f=usableReference(r)?forecast(past,r.id,r.grams,o.at):null;
    past.push(o);
    if(r.plannedReps==null&& !f)continue;
    const comparable=r.plannedGrams===r.grams&&r.plannedReps!=null;
    const difference=comparable?r.reps-r.plannedReps!:null;
    if(difference!==null){
      deltas.push(difference);
      if(difference<0)below++;
      if(difference>0)above++;
    }
    const target=difference==null?(r.plannedGrams!=null?"Otra carga":"Sin objetivo comparable"):
      r.plannedReps+" previstas · "+(difference===0?"exacto":Math.abs(difference)+(difference>0?" más":" menos"));
    const ref=f?"Referencia previa "+fmt(f.mid)+" · error "+fmt(Math.abs(r.reps-f.mid))+" rep.":"";
    audit.unshift('<div class="gain-row"><div><b>'+esc(names[r.id]||r.id)+'</b><p>'+new Date(o.at).toLocaleDateString("es-CO")+' · '+fmt(r.grams/1000)+' kg '+(r.id==="assisted"?"de asistencia":"externos")+'</p></div><div><b>'+r.reps+' reales · '+target+'</b><p>'+ref+'</p></div></div>');
  }
  for(const o of [...all].reverse()){
    const r=o.first;
    if(seen.has(r.id))continue;
    seen.add(r.id);
    if(r.rir==null||!usableReference(r))continue;
    const prev=[...all].reverse().find(x=>x.day!==o.day&&Date.parse(x.at)<Date.parse(o.at)&&x.first.id===r.id&&x.first.grams===r.grams&&x.first.rir===r.rir&&usableReference(x.first));
    if(!prev)continue;
    const old=prev.first.reps, diff=r.reps-old, peak=Math.max(old,r.reps);
    const date=(x:Observation)=>new Date(x.at).toLocaleDateString("es-CO",{day:"numeric",month:"short"});
    trends.push('<div class="gain-row"><div><b>'+esc(names[r.id]||r.id)+'</b><p>'+fmt(r.grams/1000)+' kg '+(r.id==="assisted"?"de asistencia":"externos")+' · RIR '+r.rir+(r.rir===5?"+":"")+'</p></div><div><b>'+old+' → '+r.reps+' rep. · '+(diff>0?"+":"")+diff+'</b><div class="gain-track"><i style="width:'+100*old/peak+'%"></i></div><div class="gain-track"><i style="width:'+100*r.reps/peak+'%"></i></div><p>'+date(prev)+' → '+date(o)+'</p></div></div>');
  }
  const more=(items:string[])=>items.slice(0,3).join("")+(items.length>3?'<details><summary>Ver '+(items.length-3)+' más</summary>'+items.slice(3).join("")+'</details>':"");
  return '<section class="gain-panel"><small>'+esc(places[db.location])+' · Últimas 12 semanas · Primera serie efectiva</small><h2>Rendimiento para hipertrofia</h2>'+
    (trends.length?more(trends):'<p>Repite un ejercicio en otro día a igual carga y registra las repeticiones en reserva para comparar.</p>')+
    '<p class="micro">Violeta · anterior. Verde · última. Última sesión frente a otra con igual ejercicio, carga externa y reserva declarada. La tendencia excluye descargas y series limitadas por agarre, estabilidad o fatiga general. El rendimiento por sí solo no demuestra crecimiento muscular.</p>'+
    '<h2>¿Acertó el entrenador?</h2>'+
    (deltas.length?'<p>'+below+' por debajo · '+(deltas.length-below-above)+' en el objetivo · '+above+' por encima</p><p>Desvío medio absoluto · '+fmt(deltas.reduce((sum,x)=>sum+Math.abs(x),0)/deltas.length)+' rep.</p>':'<p>Faltan series con la carga prevista para medir el desvío.</p>')+
    more(audit)+'<p class="micro">Solo se puntúan objetivos guardados a la carga propuesta. La referencia usa solo fechas anteriores a esa carga. El error del plan incluye las series con límites externos para que puedas ver cuándo falló. El esfuerzo puede variar.</p></section>';
}

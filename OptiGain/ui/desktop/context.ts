import {muscle,roles} from "./muscles.js";
import {activities,db,esc,names,places,metrics,unit,recordedLoad,type State,type Slot} from "../model.js";
import {localDate,offset,noon} from "./schedule.js";

type Field="kcal"|"protein"|"sleep";
const fmt=(n:number)=>n.toLocaleString("es-CO",{maximumFractionDigits:1});
const stamp=(key:string)=>noon(key).toLocaleDateString("es-CO",{day:"numeric",month:"short"});
const signed=(n:number)=>(n>0?"+":"")+fmt(n);
const labels={sleep:"Sueño",kcal:"Energía",protein:"Proteína"};
const units={sleep:"h",kcal:"kcal",protein:"g"};
const fields:Field[]=["sleep","kcal","protein"];
const measures=["weight","waist","abdomen","shoulder","chest","armL","armR","thighL","thighR","hip"];

export function meanBefore(state:State,day:string,field:Field,span:number){
 const values:number[]=[];
 for(let i=0;i<span;i++){
   const v=state.daily?.[offset(day,-i-(field==="sleep"?0:1))]?.[field];
   if(typeof v==="number"&&Number.isFinite(v))values.push(v);
 }
 return {n:values.length,mean:values.length?values.reduce((a,b)=>a+b,0)/values.length:null};
}
function marker(state:State,day:string,kind:string){
 // Day-only tape entries have no reliable ordering within a session day.
 const from=offset(day,-28);
 return state.entries.filter(x=>x.kind===kind&&x.value>0&&Number.isFinite(x.value)&&
    localDate(new Date(x.at))>=from&&localDate(new Date(x.at))<day)
   .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0];
}
export function context(state:State,day:string){
 return {sleep:meanBefore(state,day,"sleep",1),kcal:meanBefore(state,day,"kcal",3),
   protein:meanBefore(state,day,"protein",3),weight:marker(state,day,"weight"),waist:marker(state,day,"waist")};
}
type Exposure={id:string;location:string;day:string;load:number;sets:number;rir:string;reps:number;valid:boolean};
type Pair={before:Exposure;after:Exposure};
export function compare(state:State,now=Date.now()){
 const from=offset(localDate(new Date(now)),-83);
 const all:Exposure[]=[];
 const counts=new Map<string,number>();
 for(const h of state.history){
   if(!(Date.parse(h.at)<=now))continue;
   const day=localDate(new Date(h.at));
   if(day<from||!Object.hasOwn(places,h.location))continue;
   const work=h.sets.filter(s=>!s.warm&&s.reps>0&&Object.hasOwn(names,s.id));
   for(const id of new Set(work.map(s=>s.id))){
     const rows=work.filter(r=>r.id===id),load=rows[0].grams;
     const valid=rows.every(r=>r.grams===load&&r.target===rows.length&&r.rir!=null&&Number.isInteger(r.rir)&&r.rir>=0&&r.rir<=5&&!r.unloading);
     const key=day+"|"+h.location+"|"+id;
     counts.set(key,(counts.get(key)??0)+1);
     all.push({id,location:h.location,day,load,sets:rows.length,valid,rir:rows.map(r=>r.rir).join("/"),reps:rows.reduce((n,r)=>n+r.reps,0)});
   }
 }
 const seen=new Map<string,Exposure>(),pairs:Pair[]=[];
 for(const a of all.sort((a,b)=>a.day.localeCompare(b.day))){
   const k=a.location+"|"+a.id;
   if(counts.get(a.day+"|"+k)!==1||!a.valid){seen.delete(k);continue}
   const b=seen.get(k);
   if(b&&b.load===a.load&&b.sets===a.sets&&b.rir===a.rir&&b.day>=offset(a.day,-28))pairs.push({before:b,after:a});
   seen.set(k,a);
 }
 return {pairs:pairs.reverse(),days:new Set(all.map(r=>r.day)).size,missing:all.filter(r=>r.rir.split("/").some(n=>n==="")).length};
}
function readings(c:ReturnType<typeof context>,k:Field){
 const r=c[k],expected=k==="sleep"?1:3;
 return r.mean==null?"Sin registro":fmt(r.mean)+" "+units[k]+(expected===3?" · "+r.n+"/3":"");
}
function contrasts(state:State,pair:Pair){
 const a=context(state,pair.before.day),b=context(state,pair.after.day);
 const rows=fields.map(k=>{
    const x=a[k],y=b[k],n=k==="sleep"?1:3;
    const diff=x.mean!=null&&y.mean!=null&&x.n===n&&y.n===n?signed(y.mean-x.mean)+" "+units[k]:"—";
    return [labels[k],readings(a,k),readings(b,k),diff];
 });
 for(const k of ["weight","waist"] as const){
   const x=a[k],y=b[k],label=(e:typeof x)=>e?fmt(e.value)+" "+unit(k)+" · "+stamp(localDate(new Date(e.at))):"Sin medida";
   rows.push([metrics[k],label(x),label(y),x&&y&&x.id!==y.id&&x.sample?.method===y.sample?.method?signed(y.value-x.value)+" "+unit(k):"—"]);
 }
 return rows;
}
function line(row:string[]){return '<div class="ctx-row">'+row.map(x=>'<span>'+esc(x)+'</span>').join("")+'</div>'}
function explain(state:State,pair:Pair){
 const {before:a,after:b}=pair;
 const delta=b.reps-a.reps;
 const rows=contrasts(state,pair);
 const observed=rows.filter(r=>r[3]!=="—"&&!r[3].startsWith("0 ")).map(r=>r[0].toLowerCase()+" "+r[3]);
 const result=delta>0?"Más repeticiones":delta<0?"Menos repeticiones":"Mismas repeticiones";
 return '<h3>'+result+' · '+a.reps+' → '+b.reps+'</h3><p>'+esc(places[a.location])+' · '+
 (a.load?esc(recordedLoad(a.id,a.load)):"Sin carga externa")+' · '+a.sets+' series · RIR '+esc(a.rir)+'</p>'+
 line(["Indicador",stamp(a.day),stamp(b.day),"Cambio"])+rows.map(line).join("")+
 '<p class="ctx-hint">'+(observed.length?"Coincidieron estos cambios respecto a la sesión anterior · "+observed.join(" · ")+".":"Sin diferencias medibles en los indicadores disponibles. El guion señala datos insuficientes.")+
 (delta===0?" Dos resultados iguales son insuficientes para confirmar estancamiento.":" Una coincidencia no explica por sí sola el cambio.")+'</p>';
}
// Count one non-overlapping comparison per pair of dates for this exercise and venue.
export function associations(state:State,pairs:Pair[],k:Field){
 const seen=new Set<string>();
 let higher=0,lower=0,same=0;
 for(const p of pairs){
   if(seen.has(p.before.day)||seen.has(p.after.day))continue;
   const n=k==="sleep"?1:3;
   const x=meanBefore(state,p.before.day,k,n),y=meanBefore(state,p.after.day,k,n);
   if(x.mean==null||y.mean==null||x.n!==n||y.n!==n||x.mean===y.mean||offset(p.before.day,n)>p.after.day)continue;
   if(p.before.day===p.after.day)continue;
   seen.add(p.before.day);seen.add(p.after.day);
   const change=(p.after.reps-p.before.reps)*Math.sign(y.mean-x.mean);
   if(change>0)higher++;else if(change<0)lower++;else same++;
 }
 return {higher,lower,same,total:higher+lower+same};
}
// Group the preceding seven days of direct work by the main muscle of the lift.
// Keep distinct training dates and exclude the outcome session itself.
export function doseHistory(state:State,cohort:Pair[],zone:string){
 const counts=new Map<string,number>();
 for(const h of state.history){
   const key=localDate(new Date(h.at));
   const n=h.sets.filter(r=>!r.warm&&r.reps>0&&roles[r.id]?.[0].split(" ").includes(zone)).length;
   counts.set(key,(counts.get(key)??0)+n);
 }
 const data=new Map<number,{up:number;flat:number;down:number}>();
 const used=new Set<string>();
 for(const {before,after} of cohort){
   if(used.has(before.day)||used.has(after.day)||before.day<offset(after.day,-7))continue;
   used.add(before.day);used.add(after.day);
   let n=0;
   for(let i=1;i<=7;i++)n+=counts.get(offset(after.day,-i))??0;
   const row=data.get(n)??{up:0,flat:0,down:0};
   row[after.reps>before.reps?"up":after.reps<before.reps?"down":"flat"]++;
   data.set(n,row);
 }
 return [...data].sort(([a],[b])=>a-b);
}
function doseReport(cohort:Pair[]){
 return roles[cohort[0].after.id][0].split(" ").filter(Boolean).map(zone=>{
   const data=doseHistory(db,cohort,zone);
   const n=data.reduce((s,[,r])=>s+r.up+r.flat+r.down,0);
   return '<h3>'+esc(muscle[zone])+' · volumen previo</h3>'+(n<3?'<p>'+n+' de 3 pares distintos en un intervalo máximo de una semana. Faltan observaciones para mostrar tus resultados.</p>':
    line(["Series previas","Mejoraste","Igual","Bajaste"])+data.map(([sets,r])=>line([sets+" series",String(r.up),String(r.flat),String(r.down)])).join("")+
    '<p class="micro">Series directas registradas durante los siete días anteriores, en todas las sedes. El resultado compara repeticiones en el ejercicio seleccionado. Una semana con más series no demuestra que ese volumen sea óptimo.</p>');
 }).join("");
}
function comparisons(pairs:Pair[],index:number){
 const pair=pairs[index];if(!pair)return "";
 const cohort=pairs.filter(p=>p.after.id===pair.after.id&&p.after.location===pair.after.location);
 const previous=cohort.find(p=>p.after.day===pair.before.day);
 const flat=previous&&previous.before.reps===pair.before.reps&&pair.before.reps===pair.after.reps;
 return explain(db,pair)+(flat?"<p><b>Tres resultados iguales.</b> Revisa la propuesta de volumen del ejercicio. El registro por sí solo no identifica una causa.</p>":"")+'<details><summary>¿Se repite en este ejercicio?</summary>'+
 fields.map(k=>{
   const r=associations(db,cohort,k);
   return '<p><b>'+labels[k]+'</b> · '+(r.total<3?r.total+' de 3 comparaciones con datos distintos para mostrar el recuento.':'Con mayor '+(k==="sleep"?"duración del sueño":k==="kcal"?"ingesta energética":"ingesta de proteína")+', hubo más repeticiones en '+r.higher+' de '+r.total+' pares, menos en '+r.lower+' y las mismas en '+r.same+'.')+'</p>';
 }).join("")+'<p class="micro">Mismo ejercicio y sede en las últimas 12 semanas. Cada par compara condiciones equivalentes sin repetir fechas de entrenamiento. Es un recuento descriptivo.</p>'+doseReport(cohort)+'</details>';
}
function bodyRows(){
 return measures.map(k=>{
   const map=new Map<string,State["entries"][number]>();
   const values=db.entries.filter(e=>e.kind===k&&e.value>0&&Date.parse(e.at)<=Date.now()).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
   for(const e of values){const day=localDate(new Date(e.at));if(!map.has(day))map.set(day,e)}
   const [last,prior]=[...map.values()];if(!last)return "";
   const label=(e:typeof last)=>fmt(e.value)+" "+unit(k)+" · "+localDate(new Date(e.at));
   return line([metrics[k],prior?label(prior):"—",label(last),prior&&prior.sample?.method===last.sample?.method?signed(last.value-prior.value)+" "+unit(k):"—"]);
 }).join("");
}
export function linkPanel(){
 const {days,pairs,missing}=compare(db);
 const today=localDate();
 return '<section class="baseline ctx"><div class="spread"><div><small>ENTRENAMIENTO · ÚLTIMAS 12 SEMANAS</small><h2>Qué cambió entre sesiones</h2></div><button data-action="daily">Registrar sueño</button></div>'+
 '<div class="ctx-grid">'+fields.map(k=>{
   const v=meanBefore(db,today,k,7);
   return '<article><small>'+labels[k]+' · '+v.n+'/7</small><strong>'+(v.mean==null?"Sin datos":fmt(v.mean)+" "+units[k])+'</strong></article>';
 }).join("")+'</div><p class="micro">Media de los días registrados. Sueño hasta hoy y alimentación hasta ayer.</p>'+
 (pairs.length?'<label>Ejercicio y fechas<select id="ctx-select">'+pairs.map(({before:a,after:b},i)=>'<option value="'+i+'">'+esc(names[b.id])+' · '+esc(places[b.location])+' · '+stamp(a.day)+' → '+stamp(b.day)+'</option>').join("")+'</select></label><div id="ctx-result" aria-live="polite">'+comparisons(pairs,0)+'</div>':
 '<h3>'+days+' días con series efectivas</h3><p>Aún no hay dos sesiones consecutivas comparables. Repite el ejercicio en la misma sede, con la misma carga, series completas y el mismo RIR por serie. Se excluyen calentamientos y descargas.</p>'+(missing?'<p class="micro">En '+missing+' registros de ejercicio falta el esfuerzo de alguna serie.</p>':""))+
 '<p class="micro">Para cada sesión usamos la noche anotada al despertar, la media de los tres días anteriores de alimentación y la medición previa más cercana en 28 días. Sin diferencias para datos incompletos. El contexto describe coincidencias y no modifica la carga.</p>'+
 '<details class="ctx-body"><summary>Últimas medidas corporales</summary>'+line(["Medida","Anterior","Última","Cambio"])+(bodyRows()||"<p>Sin medidas registradas.</p>")+'<p class="micro">Las fechas pueden quedar fuera del periodo de entrenamiento. Una medida aislada no distingue grasa y músculo.</p><button data-action="measure">Tomar medida</button></details></section>';
}
export function bindContext(){
 const el=document.querySelector<HTMLSelectElement>("#ctx-select");
 if(!el)return;
 const pairs=compare(db).pairs;
 el.onchange=()=>{document.querySelector("#ctx-result")!.innerHTML=comparisons(pairs,el.selectedIndex)};
}
export function sessionContext(){
 const day=localDate(),c=context(db,day);
 const extra=db.entries.filter(e=>Object.hasOwn(activities,e.kind)&&localDate(new Date(e.at))===day).reduce((total,e)=>total+e.value,0);
 return '<section class="ctx-today"><div class="spread"><h2>Antes de entrenar</h2><button class="link" data-action="daily">Anotar</button></div><p>Sueño al despertar · <b>'+readings(c,"sleep")+'</b></p><p>Energía previa · <b>'+readings(c,"kcal")+'</b></p><p>Proteína previa · <b>'+readings(c,"protein")+'</b></p><p class="micro">Alimentación de los tres días anteriores.</p>'+(extra?'<p>Otra actividad hoy · <b>'+fmt(extra)+' min</b></p><p class="micro">Cuenta como actividad. Revisa tu energía antes de entrenar. Las series de fuerza se registran aparte.</p>':'')+'<button class="link" data-action="graph">Ver rendimiento</button></section>';
}
export function recoveryContext(s:Slot,day:string){
 const sample=s.dose?.samples[0];
 if(!sample)return "";
 const when=offset(day,-sample.days);
 if(when>localDate())return "";
 const c=context(db,when);
 return '<p class="micro">Contexto del '+stamp(when)+' · Sueño al despertar · '+readings(c,"sleep")+' · Energía previa · '+readings(c,"kcal")+' · Proteína previa · '+readings(c,"protein")+'.</p>';
}

import {db,places,save,parseNumberInput,names,recordedLoad,type Plan,type State} from "../model.js";
import {calendarFacts,localDate,monday,offset,validDay,type Workout} from "./schedule.js";
import {generate} from "./automatic.js";

type Modal=(title:string,id:string,body:string,confirm:string)=>void;
export function blockDialog(first:string,modal:Modal){
 if(!validDay(first))throw Error("Fecha no válida");
 const start=first<localDate()?localDate():first;
 if(db.goal!=="muscle")throw Error("Elige Hipertrofia en el objetivo de entrenamiento para iniciar el bloque.");
 modal("Espalda y hombros","torso",'<label>Inicio<input type="date" name="from" min="'+localDate()+'" value="'+start+'" required></label><label>Lugar para días nuevos<select name="venue">'+Object.entries(places).map(([k,v])=>'<option value="'+k+'" '+(k===db.location?'selected':'')+'>'+v+'</option>').join("")+'</select></label><label>Minutos por sesión nueva<input required inputmode="numeric" name="minutes" value="'+db.minutes+'"></label><p>Cuatro semanas de calendario desde la semana elegida. Hasta cuatro días de fuerza por semana. Alternamos torso A y B con piernas y abdomen.</p><p>Se mantienen tus días reservados, planes manuales y entrenamientos registrados. Adaptamos los días automáticos de torso. Puedes desactivar la especialización sin quitar las fechas.</p>',"Programar cuatro semanas");
}
export function commitBlock(data:FormData){
 const from=String(data.get("from"));
 if(!validDay(from)||from<localDate()||db.goal!=="muscle")throw Error("Revisa el objetivo y la fecha del bloque.");
 const start=monday(from),end=offset(start,27);
 const agenda=generate(db,from,4,4,String(data.get("venue")),parseNumberInput(String(data.get("minutes")),5,180,true));
 const facts=calendarFacts(db);
 let n=0;
 for(const day of Object.keys(agenda).sort()){
   const b=agenda[day];
   if(day<from||day>end||facts.has(day)||db.live&&localDate(new Date(db.live.session.at))===day)continue;
   if(b.kind!=="strength"||b.split!=="upper"||!b.automatic)continue;
   if(b.block&&b.block!==from)throw Error("Ya hay otro bloque en esas fechas. Desactívalo o elige otra semana.");
   agenda[day]={...b,block:from,torso:n++%2===0?"A":"B"};
 }
 if(!n)throw Error("No hay días automáticos de torso disponibles. Revisa las reservas o selecciona otras semanas.");
 save({agenda});
 return n+" sesiones de torso programadas";
}
export function stopBlock(first:string){
 if(!validDay(first))throw Error("Fecha no válida");
 const agenda={...db.agenda};
 for(const [day,b] of Object.entries(agenda)){
   if(b.kind!=="strength"||b.block!==first||day<localDate()||db.live?.session.scheduledFor===day)continue;
   const copy={...b};delete copy.block;delete copy.torso;agenda[day]=copy;
 }
 save({agenda});
}
export function rationale(w:Workout,p:Plan){
 if(!w.torso)return "";
 if(db.goal!=="muscle")return "Especialización en pausa por cambio de objetivo.";
 const target=w.torso==="A"?"tirón vertical":"remo";
 const want=w.torso==="A"?["pullup","pulldown","assisted","neutral","chinup"]:["row","machinerow","rowpair","parkrow","inverted","bandrow"];
 const lead=p.slots.find(s=>s.group==="pull");
 const extra=p.slots.filter((s,i,a)=>a.findIndex(x=>x.group===s.group)!==i);
 return "Prioridad de "+target+". "+(!lead?"No hay tirón disponible. Revisa el equipo, las exclusiones y los límites. ":!want.includes(lead.id)?"Se usó otra opción por preferencias o disponibilidad. ":"")+
 (extra.length?"Complemento con margen de tiempo y recuperación · "+extra.map(s=>names[s.id]).join(" y ")+".":"Sin complemento. Requiere dos días previos del patrón en 28 días, 48 h de pausa, energía habitual y margen de volumen, nivel, equipo y tiempo.");
}
export function results(state:State,first:string){
 const history=state.history.filter(h=>h.block===first&&Date.parse(h.at)<=Date.now()&&h.sets.some(s=>!s.warm&&s.reps>0)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 const days=new Set(history.map(h=>localDate(new Date(h.at))));
 const total=history.reduce((n,h)=>n+h.sets.filter(s=>!s.warm&&s.reps>0).length,0);
 const comparisons:string[]=[];
 const used=new Set<string>();
 for(const h of history)for(const row of h.sets){
   const key=row.id+"-"+h.location;
   if(row.warm||used.has(key)||!Object.hasOwn(names,row.id))continue;
   used.add(key);
   const rows=(s:typeof h)=>s.sets.filter(x=>!x.warm&&x.id===row.id);
   const now=rows(h);
   if(!now.every(s=>s.grams===row.grams&&s.rir!=null))continue;
   const prior=history.find(s=>{
     if(s.location!==h.location||localDate(new Date(s.at))>=localDate(new Date(h.at)))return false;
     const old=rows(s);
     return old.length===now.length&&old.every((x,i)=>x.grams===row.grams&&x.rir===now[i].rir);
   });
   if(!prior)continue;
   const sum=(s:typeof h)=>rows(s).reduce((n,x)=>n+x.reps,0);
   comparisons.push(names[row.id]+" · "+places[h.location]+" · "+(row.grams?recordedLoad(row.id,row.grams):"sin carga externa")+" · "+now.length+" series · "+sum(prior)+" → "+sum(h)+" rep.");
 }
 return {days:days.size,total,comparisons};
}
export function blockPanel(first:string){
 const days=Object.entries(db.agenda??{}).filter(([d])=>d>=first&&d<=offset(first,6));
 const b=days.map(([,w])=>w).find((w):w is Workout=>w.kind==="strength"&&!!w.block);
 const from=b?.block??db.history.find(h=>h.block&&validDay(h.block)&&monday(h.block)<=first&&offset(monday(h.block),27)>=first)?.block;
 if(!from||!validDay(from))return "";
 const stats=results(db,from);
 const active=Object.entries(db.agenda??{}).some(([d,w])=>w.kind==="strength"&&w.block===from&&d>=localDate());
 return '<section class="torso-summary"><div class="spread"><div><small>ESPALDA Y HOMBROS · '+from+' — '+offset(monday(from),27)+'</small><h2>'+stats.days+' días de torso · '+stats.total+' series efectivas</h2></div>'+(active?'<button class="link" data-action="stopblock-'+from+'">Desactivar bloque</button>':'')+'</div><p>A prioriza tirón vertical y B prioriza remo. Se conservan las preferencias de cada lugar.</p><details><summary>Comparar repeticiones del bloque</summary><p>Mismo ejercicio, lugar, carga externa, número de series y RIR por serie. Sin ajuste por cambios de peso corporal.</p>'+(stats.comparisons.map(x=>'<p>'+x+'</p>').join("")||'<p>Aún faltan dos días comparables. Registra el esfuerzo de cada serie.</p>')+'</details></section>';
}

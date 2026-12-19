import {db,save,names,esc,recordedLoad,type State} from "../model.js";
import {localDate,validDay} from "./schedule.js";

type Session=State["history"][number];
type Incoming={version:1;day:string;location:string;seconds:number;sets:{id:string;grams:number;reps:number}[]};
let pending:Incoming|undefined;
function valid(r:Incoming){
  return r?.version===1 && validDay(r.day)&&r.day<=localDate(new Date())&&r.location==="home" &&
    Number.isInteger(r.seconds)&&r.seconds>0&&r.seconds<=86400&&Array.isArray(r.sets)&&
    r.sets.length>0&&r.sets.length<=100&&r.sets.every(s=>s&&Object.hasOwn(names,s.id)&&
      Number.isInteger(s.grams)&&s.grams>=0&&s.grams<=1000000&&Number.isInteger(s.reps)&&s.reps>0&&s.reps<=999);
}
function sessions(r:Incoming){
 return db.history.filter(h=>localDate(new Date(h.at))===r.day&&h.location===r.location);
}

function fitted(row:Incoming["sets"][number]){
 const key=row.id==="goblet"?"single":row.id==="hinge"||row.id==="curl"?"dumbbells":null;
 const options=key?db.gear.home?.[key]?.filter(g=>Math.abs(g-row.grams)<=100):[];
 return options?.length===1?options[0]:row.grams;
}
function commit(r:Incoming,h?:Session){
 const history=[...db.history];
 const sets=r.sets.map((row,i)=>{
   const prior=h?.sets[i];
   if(prior&&prior.id===row.id&&prior.reps===row.reps&&Math.abs(prior.grams-row.grams)<=100)
     return {...prior,warm:false};
   return {...row,grams:fitted(row),warm:false,rir:null,target:Math.min(5,r.sets.filter(x=>x.id===row.id).length)};
 });
 if(h){
   const updated={...h,sets,symmetryReviewed:r.day};
   if(h.sets.some((s,i)=>!sets[i]||s.warm||s.grams!==sets[i].grams||s.id!==sets[i].id||s.reps!==sets[i].reps)||h.sets.length!==sets.length)
     updated.revisions=[{changed:new Date().toISOString(),sets:h.sets},...(h.revisions||[])];
   history[history.indexOf(h)]=updated;
 }else{
   history.push({id:crypto.randomUUID(),at:r.day+"T12:00:00",seconds:r.seconds,location:r.location,sets,symmetryReviewed:r.day});
   history.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 }
 save({history});
}
export function loadReview(value:unknown){
 const r=value as Incoming;
 if(!valid(r))return;
 pending=r; // Require explicit confirmation before changing any set.
}
export function compareSymmetry(){
 const r=pending;
 const archive=db.archive?.ledger??[];
 const source='<p class="micro">Archivo de Symmetry · '+archive.length+' filas originales. Solo se usan equivalencias directas como referencia inicial. El volumen semanal usa las sesiones de la app.</p>';
 if(!r)return archive.length?source:"";
 const matches=sessions(r),h=matches[0];
 const native=h?.sets.filter(s=>!s.warm)??[];
 const summary=(rows:{id:string;reps:number;grams:number}[],id:string)=>rows.filter(s=>s.id===id)
   .map(s=>(s.grams?recordedLoad(s.id,s.grams)+" × ":"")+s.reps).join(" · ")||"—";
 const reviewed=h?.symmetryReviewed===r.day;
 const cols=[...new Set([...r.sets,...(h?.sets??[])].map(s=>s.id))].map(id=>
  '<p><b>'+esc(names[id]??id)+'</b><br>Symmetry · '+summary(r.sets,id)+'<br>App · '+summary(native,id)+'</p>').join("");
 const totals=(rows:{reps:number}[])=>rows.length+" series · "+rows.reduce((n,s)=>n+s.reps,0)+" rep.";
 return '<section class="baseline"><h2>Symmetry · '+r.day+'</h2>'+source+
 '<p>Referencia · '+totals(r.sets)+'<br>App · '+totals(native)+' · '+((h?.sets.length??0)-native.length)+' de calentamiento</p>'+
 '<details><summary>Comparar por ejercicio</summary>'+cols+'</details>'+
 (matches.length>1?"Hay varias sesiones en casa. Revisa cada una antes de editar.":reviewed?"Revisión aplicada. Puedes consultar las versiones en Editar.":db.live?"Finaliza la sesión antes de conciliar.":'<button type="button" data-action="sync-symmetry">'+(h?"Revisar diferencias":"Importar sesión")+'</button>')+'</section>';
}
export function reviewText(){
 const r=pending!;
 return (sessions(r).length?
 "Se reemplazarán las series de esta sesión por las de Symmetry, todas efectivas. Se conservará la versión anterior. Las filas sin equivalencia quedarán sin RIR.":"Se añadirá la sesión como trabajo efectivo con las cargas de Symmetry. La hora será mediodía como referencia, sin inventar esfuerzo.") + " Si una carga nueva coincide con una única configuración de tus mancuernas a 100 g o menos, se usará esa configuración. Se conserva el peso de las series coincidentes.";
}
export function confirmReview(){
 const r=pending;
 if(!r||db.live||sessions(r).length>1||sessions(r)[0]?.symmetryReviewed)throw Error("Revisa el historial.");
 commit(r,sessions(r)[0]);
}

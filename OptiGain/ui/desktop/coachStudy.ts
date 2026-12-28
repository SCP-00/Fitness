import type {Slot, State} from "../model.js";

// Technique advice belongs to the prescribed slot. A variation has no
// interchangeable load, record or volume with its parent.
export function coachStudy(s:Slot,state:State,place:string,energy:string,blocked:string[],now=Date.now()){
  if(energy!=="ready"||blocked.includes(s.group)||s.rest_days||s.recovery?.hold||
    ["light","resume","deload"].includes(s.dose?.action??""))return;
  if(!["pullup","singlecalf","dbcalf","calf"].includes(s.id))return;
  const recent=state.history.filter(x=>x.location===place&&Date.parse(x.at)<=now&&
    now-Date.parse(x.at)<=28*86400000).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
    .map(x=>x.sets.filter(r=>r.id===s.id&&!r.warm)).filter(rows=>rows.length).slice(0,2);
  if(!recent.length)return;
  const first=recent[0];
  if(first.some(r=>r.unloading))return;
  const load=first[0].grams;
  const consistent=recent.length===2&&recent.every(rows=>rows.length>=Math.max(2,s.sets)&&
    rows.every(r=>!r.unloading&&r.grams===load&&r.reps>=s.high&&r.rir!=null&&r.rir>=2));
  if(s.id==="pullup"){
    if(first[0].reps<s.low)return {id:"scapular",label:"Ver tirón escapular",
      why:"La primera serie de la última sesión quedó por debajo del rango. Revisa el inicio de la dominada y el control de los hombros."};
    if(consistent&&s.grams===load)return {id:"holdpull",label:"Ver dominada con pausa",
      why:"En dos sesiones alcanzaste el extremo alto con al menos 2 RIR. Compara el control arriba con una pausa."};
    return;
  }
  if(s.id==="singlecalf"&&consistent&&state.technique>=2&&
    ["single","dumbbells"].some(key=>state.gear[place]?.[key]?.some(g=>g>0)))
    return {id:"supportedcalf",label:"Ver unilateral con apoyo",
      why:"Dos sesiones en el extremo alto con margen y una mancuerna disponible. Compara la posición de la mano libre y el apoyo."};
  if(s.id==="dbcalf"&&consistent&&load>0&&s.options.length&&load>=Math.max(...s.options))
    return {id:"singlecalf",label:"Ver unilateral sin carga",
      why:"Llegaste al límite del equipo en dos sesiones con margen. Si te limita el agarre, puedes priorizar esta opción desde Hoy."};
  if(s.id==="calf"&&consistent)return {id:"soleusraise",label:"Ver talones con rodillas flexionadas",
    why:"Alcanzaste el extremo alto con margen en dos sesiones. Compara la posición de las rodillas durante la elevación."};
}

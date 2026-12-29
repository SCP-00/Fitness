import {localDate} from "./schedule.js";
import {recoveryContext} from "./context.js";
import {db,esc, names, recordedLoad, type Slot, type Plan} from "../model.js";
const titles={light:"Seguir con menos trabajo",resume:"Retomar el plan",add:"Probar una serie más",retain:"Conservar la serie extra",keep:"Mantener el plan base",deload:"Descarga local"};
const why:Record<string,string>={
 limiter:"En las sesiones comparadas registraste un límite de agarre, estabilidad o cansancio general. Cuento las series realizadas, pero no deduzco un estancamiento del músculo objetivo.",
 week:"Reducción temporal por señales en varios patrones. Se conserva el calendario y se vuelve a evaluar al terminar la semana.",
 resume:"Completaste la descarga con margen. Recupera como máximo una serie sin subir el peso.",
 light:"Tras la descarga aún falta confirmar margen y recuperación. Mantén el volumen reducido y vuelve a valorar el esfuerzo.",
 few:"Faltan tres días comparables. Sigue registrando series y esfuerzo.",
 duplicate:"Hay más de una sesión del ejercicio el mismo día. No cuentan como días independientes.",
 break:"La pausa supera 14 días. Reúne referencias recientes antes de cambiar las series.",
 load:"Cambió la carga, hay pesos mezclados o toca progresar en peso. No aumento a la vez las series.",
 rir:"Falta el RIR de alguna serie. No supongo cuánto esfuerzo te costó.",
 incomplete:"Las series realizadas no coinciden con el objetivo registrado.",
 different:"Cambió el peso o el número de series. Faltan días consecutivos comparables.",
 decline:"Las repeticiones bajaron dos veces seguidas con esfuerzo igual o mayor. En la última sesión hubo como máximo una repetición en reserva en alguna serie. Prueba una sesión más ligera y vuelve a evaluar.",
 readiness:"Dos caídas seguidas y una valoración baja de recuperación. Reduce la exigencia en este ejercicio por una sesión.",
 energy:"Hoy marcaste energía baja. Se conserva la propuesta suave.",
 recovery:"La recuperación declarada o el trabajo acumulado desaconsejan añadir series.",
 recent:"Este patrón tiene trabajo en las últimas 48 h.",
 effort:"El esfuerzo o la caída de rendimiento aconsejan repetir antes de aumentar.",
 range:"La última referencia no permite confirmar el rango de repeticiones con esta carga.",
 trial_unknown:"No puedo comprobar la serie extra con una sesión previa equivalente. Vuelve al plan base para reunir una referencia.",
 trial_drop:"Con la serie extra bajó el rendimiento en las series de siempre. Vuelve al volumen base y observa la próxima sesión.",
 tolerated:"Completaste la serie adicional con margen. Conserva ese volumen sin añadir otra serie.",
 baseline:"La última sesión no cumple las condiciones para ampliar o conservar la prueba de volumen.",
 effort_change:"Cambió el esfuerzo entre sesiones. El total de repeticiones no es directamente comparable.",
 progress:"Estás haciendo más repeticiones con el mismo esfuerzo. No hace falta otra serie.",
 variable:"Los resultados varían. Aún no hay una tendencia que justifique cambiar las series.",
 plateau:"Tres sesiones con el mismo total de repeticiones, igual carga y entre dos y tres repeticiones en reserva por serie. Prueba una serie más sin subir el peso.",
 other_drop:"Hay una descarga en otro ejercicio. No añado volumen en esta sesión.",
 one:"La sesión admite una única serie extra en un ejercicio principal.",
 cap:"El volumen reciente y las series previstas dejan poco margen según el límite del patrón o el trabajo muscular acumulado.",
 time:"La serie y su descanso no caben en el tiempo disponible."
};
export function volumeTitle(s:Slot){
 const d=s.dose;
 if(!d)return "";
 return (d.why==="week"?"Descarga semanal":titles[d.action])+" · "+(s.sets!==d.base?d.base+" → ":"")+s.sets+(s.sets===1?" serie":" series");
}
export function detail(s:Slot,open=false){
 const d=s.dose;
 if(!d||!Array.isArray(d.samples)||!Object.hasOwn(titles,d.action))return "";
 const rows=d.samples.slice().reverse().map(r=>'<li>Hace '+Number(r.days)+' d · '+(r.load?esc(recordedLoad(s.id,Number(r.load))):"sin carga externa")+' · '+Number(r.sets)+' series · <b>'+Number(r.reps)+' rep.</b> · RIR '+r.reserve.map(Number).join(" / ")+'</li>').join("");
 return '<details class="dose-card '+d.action+'" '+(open?'open':'')+'><summary>'+esc(volumeTitle(s))+'</summary><p>'+esc(why[d.why]??"Revisa el historial.")+'</p>'+
 (d.comparison?'<p>Primeras '+Number(d.base)+' series a igual carga y RIR · '+Number(d.comparison[1])+' rep. hace '+Number(d.comparison[0])+' días → '+Number(d.comparison[2])+' rep. en la última sesión. La serie adicional queda fuera de esta comparación.</p>':'')+(rows?'<ul>'+rows+'</ul>':'')+recoveryContext(s,db.live?localDate(new Date(db.live.session.at)):localDate())+'<p class="micro">Últimos 28 días · misma sede y ejercicio. '+Number(d.weekly)+' series del patrón en 7 días. No se cuentan calentamientos. Estimación orientativa.</p></details>';
}
export function weekNotice(p:Plan){
 const w=p.recovery_week;
 if(!w||!Array.isArray(w.triggers))return "";
 const ids=w.triggers.filter(id=>Object.hasOwn(names,id)).map(id=>esc(names[id])).join(" y ");
 return '<div class="dose-card deload"><b>Semana de descarga · '+Number(w.remaining)+' días contando hoy</b><p>Dos caídas sucesivas con esfuerzo alto o recuperación baja en patrones distintos · '+ids+'. '+(w.start?"Comienza al completar y guardar el entrenamiento.":"La fecha final se mantiene aunque vuelvas a entrenar.")+' Puedes desactivar el ajuste en Progreso → Límites y rotación.</p></div>';
}
export function volumePanel(p:Plan){
 const slots=p.slots.filter(s=>s.dose);
 if(!slots.length)return "";
 return '<section class="baseline dose-panel"><small>HIPERTROFIA · VOLUMEN</small><h2>Por qué cambia tu sesión</h2>'+weekNotice(p)+'<p>Compara el plan base con las series propuestas para hoy. Cada ejercicio se revisa al registrar una nueva sesión.</p>'+
 slots.map(s=>'<div><b>'+esc(names[s.id])+'</b>'+detail(s,s.dose?.action!=="keep"&&s.dose?.why!=="week")+'</div>').join("")+'</section>';
}

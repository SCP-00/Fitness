import {rationale} from "./torso.js";
import {db,save,places,names,parseNumberInput,computePlan,type State} from "../model.js";
import {calendarFacts,localDate,monday,noon,offset,status,validDay,type Agenda} from "./schedule.js";

export function generate(state:State,start:string,weeks:number,target:number,location:string,minutes:number){
 const today=localDate(), agenda:Agenda={...state.agenda},facts=calendarFacts(state);
 if(!validDay(start)||!Object.hasOwn(places,location)||![1,4].includes(weeks)||![2,3,4].includes(target)||!Number.isInteger(minutes)||minutes<5||minutes>180)throw Error("Revisa el plan.");
 const patterns:Record<number,number[]>={2:[0,3],3:[0,2,4],4:[0,1,3,4]};
 for(let w=0;w<weeks;w++){
   const days=Array.from({length:7},(_,i)=>offset(monday(start),7*w+i));
   const taken=days.filter(d=>facts.get(d)?.sets||(d>=today&&agenda[d]?.kind==="strength")||status(state,d,facts).live);
   const free=days.filter(d=>d>=start&&d>=today&&!agenda[d]&&!facts.has(d)&&!status(state,d,facts).live);
   // At most 128 subsets. A locally convenient date can block a better week.
   let add:string[]=[],best=Infinity;
   const limit=target-taken.length;
   const fixed=(d:string)=>!!facts.get(d)?.sets||(d>=today&&agenda[d]?.kind==="strength")||status(state,d,facts).live;
   for(let mask=1;mask<(1<<free.length);mask++){
     const choice=free.filter((_,i)=>mask&(1<<i));
     if(choice.length>limit||choice.length<add.length)continue;
     const dates=[...taken,...choice].sort();
     const split=(d:string)=>{
       const existing=agenda[d];
       return choice.includes(d)?target<4?"full":dates.indexOf(d)%2?"lower":"upper":
         existing?.kind==="strength"?existing.split:undefined;
     };
     const valid=choice.every(d=>{
       const at=(n:number)=>choice.includes(offset(d,n))||fixed(offset(d,n));
       if(target<4)return !at(-1)&&!at(1);
       if(at(-1)&&at(1)||at(-1)&&at(-2)||at(1)&&at(2))return false;
       return [-1,1].every(n=>{
         const other=split(offset(d,n));
         return !at(n)||!other||other!=="full"&&other!==split(d);
       });
     });
     if(!valid)continue;
     const score=dates.reduce((sum,d,i)=>sum+Math.abs(days.indexOf(d)-patterns[target][i]),0);
     if(choice.length>add.length||score<best){add=choice;best=score}
   }
   for(const d of add.sort()){
     const index=[...taken,...add].filter(day=>day<d).length;
     const split=target<4?"full":index%2===0?"upper":"lower";
     agenda[d]={kind:"strength",location,minutes,automatic:true,split,focus:split==="lower"?"legs":split==="upper"?"pull":state.focus};
   }
 }
 return agenda;
}

// Reassign only the latest missed session. Never turn a rest reservation into strength.
export function carry(state:State,now=Date.now()){
 if(state.live)return;
 const today=localDate(new Date(now)),facts=calendarFacts(state),agenda:Agenda={...state.agenda};
 const past=Object.keys(agenda).filter(d=>d<today&&d>=offset(today,-7)&&agenda[d].kind==="strength").sort().reverse();
 const last=past[0],b=agenda[last];
 if(!last||b?.kind!=="strength"||b.handled||b.movedFrom||facts.get(last)?.sets)return;
 for(let d=offset(last,1);d<=today;d=offset(d,1))if(facts.get(d)?.sets)return;
 // Shift the remaining automatic days together if tomorrow would repeat the same work.
 const next=agenda[offset(today,1)];
 if(!agenda[today]&&!facts.has(today)&&next?.kind==="strength"&&next.automatic&&
    (!b.split||b.split==="full"||next.split===b.split)&&!agenda[offset(today,2)]&&!facts.has(offset(today,2))&&!agenda[offset(today,3)]){
   agenda[offset(today,2)]=next;
   delete agenda[offset(today,1)];
 }
 const free=Array.from({length:7},(_,i)=>offset(today,i)).find(d=>{
   if(agenda[d]||facts.has(d))return false;
   const compatible=(n:number)=>{
     const adjacent=agenda[offset(d,n)];
     return offset(d,n)<today||adjacent?.kind!=="strength"||!!(b.split&&adjacent.split&&b.split!=="full"&&adjacent.split!=="full"&&b.split!==adjacent.split);
   };
   return compatible(-1)&&compatible(1);
 });
 if(!free)return;
 agenda[last]={...b,handled:true};
 agenda[free]={...b,movedFrom:last};
 return agenda;
}
export function reconcile(){
 const agenda=carry(db);
 if(agenda)save({agenda});
}
export function controls(first:string){
 const range=first<monday(localDate())?monday(localDate()):first;
 return '<div class="auto-controls"><button class="primary" data-action="auto-'+range+'">Sugerir días y ejercicios</button>'+ (db.goal==="muscle"?'<button data-action="torso-'+range+'">Espalda y hombros</button>':'') +'<button data-action="away-'+range+'">Bloquear fechas</button><button data-action="alarm">Avisos'+(db.reminderTime?' · '+db.reminderTime:'')+'</button><button data-action="events">Exportar calendario</button><button data-action="receive">Recibir sesión</button></div>';
}
type Modal=(title:string,id:string,body:string,confirm:string)=>void;
export function configure(id:string,modal:Modal){
 const first=id.slice(5),start=first<localDate()?localDate():first;
 if(id==="alarm")return modal("Recordatorio de entrenamiento","alarm",'<label>Hora local<input type="time" name="time" value="'+(db.reminderTime??"")+'"></label><label><input type="checkbox" name="startup" '+(db.reminderStartup!==false?"checked":"")+'> Iniciar OptiGain con Windows en la bandeja</label><p>OptiGain te avisa aunque cierres la ventana: sigue en la bandeja de Windows y sale con «Salir». Si activas el inicio automático, arranca oculto al iniciar sesión. Solo avisa en días con entrenamiento previsto y sin series registradas. Deja la hora vacía para desactivar.</p>',"Guardar");
 if(!validDay(first))throw Error("Fecha no válida");
 if(id.startsWith("away-"))return modal("Reservar descanso","away",'<label>Desde<input type="date" required min="'+localDate()+'" name="from" value="'+start+'"></label><label>Hasta, inclusive<input type="date" required min="'+start+'" name="to" value="'+start+'"></label><p>Reemplaza solo las sugerencias automáticas de esas fechas. Conservamos tus sesiones registradas y los planes manuales. No acumulamos series extra antes de una pausa.</p>',"Bloquear fechas");
 modal("Organizar mi entrenamiento","auto",'<input type="hidden" name="from" value="'+first+'"><label>Desde la semana del '+first+'<select name="weeks"><option value="1">Esta semana</option><option value="4">Cuatro semanas</option></select></label><label>Fuerza por semana<select name="target"><option value="4">4 días · Torso y piernas</option><option value="3">3 días · Cuerpo completo</option><option value="2">2 días · Cuerpo completo</option></select></label><label>Equipo de<select name="venue">'+Object.entries(places).map(([k,v])=>'<option value="'+k+'" '+(db.location===k?'selected':'')+'>'+v+'</option>').join("")+'</select></label><label>Minutos por sesión<input name="minutes" inputmode="numeric" required value="'+db.minutes+'"></label><p>Completa huecos sin reemplazar planes. Un día libre es flexible. Si faltas, buscamos un hueco compatible. Bloquea los días que necesites reservar.</p>',"Añadir al calendario");
}
export function submit(id:string,data:FormData){
 const v=(key:string)=>String(data.get(key)??"");
 if(id==="alarm"){
   const time=v("time");
   if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error("Revisa la hora");
   save({reminderTime:time||undefined,reminderStartup:time?v("startup")==="on":false});
   if(time&&!nativeInvoke()&&"Notification" in window&&Notification.permission==="default")void Notification.requestPermission().catch(()=>{});
   void syncReminder(true);
   return "Avisos actualizados";
 }
 const from=v("from");
 if(id==="auto"){
   const agenda=generate(db,from,Number(v("weeks")),Number(v("target")),v("venue"),parseNumberInput(v("minutes"),5,180,true));
   const n=Object.keys(agenda).length-Object.keys(db.agenda??{}).length;
   save({agenda});
   const facts=calendarFacts(db);
   let missing=0;
   for(let w=0;w<Number(v("weeks"));w++){
     const days=Array.from({length:7},(_,i)=>offset(monday(from),7*w+i));
     missing+=Math.max(0,Number(v("target"))-days.filter(d=>facts.get(d)?.sets||status(db,d,facts).live||d>=localDate()&&agenda[d]?.kind==="strength").length);
   }
   return missing ? "Faltan "+missing+" con los huecos y descansos disponibles" : n ? n+(n===1?" sesión añadida":" sesiones añadidas") : "Ya tienes los días de fuerza previstos";
 }
 const to=v("to");
 if(!validDay(from)||!validDay(to)||from<localDate()||from>to||to>offset(from,365))throw Error("Elige un intervalo de hasta un año.");
 const agenda:Agenda={...db.agenda},facts=calendarFacts(db);
 for(let d=from;d<=to;d=offset(d,1)){
   const {b,locked,f}=status(db,d,facts);
   if(locked||f||b&&b.kind!=="rest"&&!(b.kind==="strength"&&b.automatic))throw Error("Ya hay un registro o plan manual el "+d+". Mueve el plan o cambia las fechas.");
   agenda[d]={kind:"rest"};
 }
 save({agenda});
 return "Descanso reservado";
}
export async function preview(root:HTMLElement,portrait:(id:string)=>string){
 for(const node of root.querySelectorAll<HTMLElement>("[data-forecast]")){
   const key=node.dataset.forecast!,b=db.agenda?.[key];
   if(b?.kind!=="strength")continue;
   const ahead=Math.round((+noon(key)-+noon(localDate()))/86400000);
   try{
     const p=await computePlan(db.preferred?.[b.location]??{},b,Math.max(0,ahead));
     if(!node.isConnected)return;
     const img=node.closest(".calendar-feature")?.querySelector(".athlete");
     if(img)img.outerHTML=p.slots.length?portrait(p.slots[0].id):"";
     node.textContent=(p.recovery_week?"Descarga · ":"")+(p.slots.map(s=>names[s.id]+" "+s.sets+" × "+s.reps+(s.dose?.action==="add"?" (+1 serie)":s.dose?.action==="deload"&&!p.recovery_week?" (descarga)":"")).join("   ·   ")||"Sin opciones. Revisa equipo, energía y límites.");
     if(p.slots.length && node.closest(".calendar-feature")){
       node.textContent=p.recovery_week?"Semana de descarga":"";
       for(const s of p.slots){
         const line=document.createElement("span"),label=document.createElement("span"),dose=document.createElement("b");
         label.textContent=names[s.id]+(s.dose?.action==="add"?" (+1 serie)":s.dose?.action==="deload"&&!p.recovery_week?" (descarga)":"");
         dose.textContent=s.sets+" × "+s.reps;
         line.append(label,dose);
         node.append(line);
       }
     }
     if(b.torso&&node.closest(".calendar-feature")){
       const reason=document.createElement("p");reason.className="micro";reason.textContent=rationale(b,p);node.after(reason);
     }
   }catch{node.textContent="No se pudo calcular. Revisa el equipo del lugar."}
 }
}
type ReminderDay={title:string;body:string};
function nativeInvoke(){
 return (window as Window & {__TAURI__?:{core?:{invoke:(name:string,args?:unknown)=>Promise<unknown>}}}).__TAURI__?.core?.invoke;
}
// Next two weeks of strength sessions that have not been logged yet.
export function reminderDays(state:State,now=new Date()){
 const days:Record<string,ReminderDay>={},facts=calendarFacts(state),today=localDate(now);
 for(let i=0;i<14;i++){
   const key=offset(today,i),b=state.agenda?.[key];
   if(b?.kind!=="strength")continue;
   if(i===0&&(state.live||facts.get(key)?.sets))continue;
   days[key]={
     title:"OptiGain · "+(b.movedFrom?"Sesión reprogramada":"Entrenamiento de hoy"),
     body:places[b.location]+" · "+b.minutes+" min. Toca para abrir tu sesión.",
   };
 }
 return days;
}
let syncedSchedule="";
// In the desktop app the native scheduler owns the notification, so it can
// fire from the tray and after a hidden Windows auto-start.
export async function syncReminder(force=false){
 const invoke=nativeInvoke();
 if(!invoke)return;
 const time=db.reminderTime??"";
 const request={time,startup:Boolean(time)&&db.reminderStartup!==false,days:time?reminderDays(db):{}};
 const key=JSON.stringify(request);
 if(!force&&key===syncedSchedule)return;
 syncedSchedule=key;
 try{await invoke("reminder_sync",{request});}
 catch{syncedSchedule="";}
}
export function notify(info:(message:string)=>void){
 if(nativeInvoke()){void syncReminder();return;}
 const now=new Date(),key=localDate(now),b=db.agenda?.[key];
 if(!db.reminderTime||db.lastReminder===key||now.toTimeString().slice(0,5)<db.reminderTime||db.live||b?.kind!=="strength"||calendarFacts(db).get(key)?.sets)return;
 const message=(b.movedFrom?"Sesión reprogramada":"Entrenamiento de hoy")+" · "+places[b.location]+" · "+b.minutes+" min";
 save({lastReminder:key});
 info(message);
 try{if("Notification" in window&&Notification.permission==="granted")new Notification("OptiGain",{body:message});}catch{}
}

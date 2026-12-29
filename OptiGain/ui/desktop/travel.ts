import {db,save,names,places,computePlan,kg,esc,recordedLoad,type State} from "../model.js";
import {localDate,noon,offset,validDay,calendarFacts,validBooking} from "./schedule.js";
import {pack,unpack,portableRuntime} from "./portable.js";
import {studioCue} from "./technique.js";
import {beforeTransfer} from "./persistence.js";

type Session=State["history"][number];
type TravelSlot={id:string;name:string;sets:number;reps:number;rest:number;grams:number|null;choices:[number,string][];cue:string;trialBase?:number;unloading:boolean};
type Ticket={weekTrigger?:string[];day:string;location:string;slots:TravelSlot[];id:string};

function download(data:BlobPart,name:string,type:string){
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}

// This function runs in the standalone file. Only encrypted data is embedded.
function phone(encoded:string){
 const bridge=(globalThis as unknown as {optigain?:{draft:string|null;send:(kind:string,value:string)=>Promise<void>}}).optigain;
 const base64=(bytes:Uint8Array)=>btoa(Array.from(bytes,n=>String.fromCharCode(n)).join(""));
 const form=document.querySelector("form")!,main=document.querySelector("main")!,note=document.querySelector("output")!;
 const el=(tag:string,text:string,parent:HTMLElement=main)=>{
   const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;
 };
 const btn=(text:string,fn:()=>void,parent:HTMLElement)=>{
   const b=el("button",text,parent) as HTMLButtonElement;b.onclick=fn;return b;
 };
 const date=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
 form.onsubmit=async e=>{
   e.preventDefault();
   const pass=form.querySelector("input")!,password=pass.value;
   if(pass.disabled)return;pass.disabled=true;
   pass.value="";
   try{
     const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
     const ticket:Ticket=await unpack(bytes.buffer,password);
     const past=ticket.day<date();
     const id="rb-"+ticket.id;
     let rows:Session["sets"]=[],started="",timer=0;
     let cached:string|null=null;
     if(bridge)cached=bridge.draft;else try{cached=localStorage.getItem(id)}catch{}
     if(ticket.day>date()||(past&&!cached))throw Error("date");
     if(cached){
       const draft=await unpack(Uint8Array.from(atob(cached),c=>c.charCodeAt(0)).buffer,password);
       if(draft.id && draft.id!==ticket.id)throw Error("draft");
       rows=draft.rows;started=draft.started;timer=draft.timer??0;
     }
     form.hidden=true;note.textContent=past?"Sesión pasada. Descarga el registro guardado.":"";
     el("small","OPTIGAIN  /  "+ticket.day);
     el("h1","Mi entrenamiento");
     el("p","Previsión al exportar. Registra solo lo que haces. Si hay dolor, detente.");
     const count=el("strong",""),rest=el("span",""),log=el("section","");
     let writes=Promise.resolve(),revision=0;
     const progress=el("progress","") as HTMLProgressElement;progress.max=ticket.slots.reduce((n,s)=>n+s.sets,0);
     const jump=btn("Ir al siguiente ejercicio",()=>{
       const next=document.querySelector<HTMLButtonElement>("button[data-slot]:not(:disabled)");
       (next?.closest("article")??document.querySelector("main>button.primary"))?.scrollIntoView({block:"start"});
     },main);
     let measured:number|undefined;
     const mark=btn("Empiezo la siguiente serie",()=>{
       const previous=rows.at(-1);
       if(!previous?.at||previous.warm)return;
       const seconds=Math.round((Date.now()-Date.parse(previous.at))/1000);
       if(seconds<1||seconds>3600){note.textContent="Pausa fuera del intervalo de registro.";return}
       measured=seconds;
       mark.textContent="Pausa marcada · "+seconds+" s";
       mark.disabled=true;
       timer=0;rest.textContent="";
     },main);
     const refresh=()=>{
       measured=undefined;
       mark.textContent="Empiezo la siguiente serie";
       mark.disabled=false;
       const previous=rows.at(-1);
       mark.hidden=past||!previous||!!previous.warm||rows.filter(r=>!r.warm&&r.id===previous.id).length>=previous.target;
       mark.style.display=mark.hidden?"none":"block";
       const n=rows.filter(r=>!r.warm).length;count.textContent=n+(n===1?" serie efectiva · ":" series efectivas · ")+rows.filter(r=>r.warm).length+" de calentamiento";
       progress.value=n;jump.textContent=n>=progress.max?"Ir al cierre":"Ir al siguiente ejercicio";
       log.replaceChildren();
       for(const r of rows){
         const s=ticket.slots.find(s=>s.id===r.id)!;
         el("p",(r.warm?"Calentamiento · ":"")+s.name+" · "+s.choices.find(c=>c[0]===r.grams)?.[1]+" × "+r.reps+" · RIR "+(r.rir??"—"),log);
       }
       log.scrollTop=log.scrollHeight;
       for(const b of document.querySelectorAll<HTMLButtonElement>("button[data-slot]")){
         const n=rows.filter(r=>r.id===b.dataset.slot&&!r.warm).length;
         b.textContent=n>=Number(b.dataset.max)?"Completado":"Registrar serie "+(n+1);
         b.disabled=n>=Number(b.dataset.max);b.closest("article")!.classList.toggle("done",b.disabled);
       }
     };
     const persist=()=>{
       refresh();const state={id:ticket.id,started,timer,rows:rows.slice()},current=++revision;note.textContent="Guardando…";
       writes=writes.then(async()=>{
         const bytes=await pack(state,password);
         if(bridge)await bridge.send("draft",base64(bytes));else localStorage.setItem(id,base64(bytes));
         if(current!==revision)return;
         note.textContent=bridge?"Borrador cifrado en el iPhone.":"Borrador cifrado en este navegador.";
       }).catch(()=>{note.textContent="No se pudo guardar el borrador. Mantén abierta la página y descarga al terminar."});
     };
     if(!past)btn("Deshacer última serie",()=>{if(!rows.length)return;rows.pop();if(!rows.length)started="";timer=0;persist()},main);
     setInterval(()=>{rest.textContent=timer>Date.now()?"Descanso · "+Math.ceil((timer-Date.now())/1000)+" s":""},500);
     if(!past)for(const s of ticket.slots){
       const card=el("article","");
       el("h2",s.name,card);
       el("b",s.sets+" × "+s.reps+" · "+s.rest+" s de descanso",card);
       if(s.cue){const details=el("details","",card);el("summary","Cómo hacerlo",details);el("p",s.cue,details);}
       const field=(tag:string,title:string)=>el(tag,"",el("label",title,card));
       const weight=field("select","Carga") as HTMLSelectElement;
       if(s.grams===null&&s.choices[0][0]!==0)weight.add(new Option("Elige la carga",""));
       for(const [n,label] of s.choices)weight.add(new Option(label,String(n),false,n===s.grams));
       const last=rows.slice().reverse().find(r=>!r.warm&&r.id===s.id);
       if(last)weight.value=String(last.grams);
       const reps=field("input","Repeticiones") as HTMLInputElement;
       reps.type="number";reps.min="1";reps.max="999";reps.value=String(last?.reps??s.reps);
       const rir=field("select","Repeticiones en reserva") as HTMLSelectElement;
       rir.add(new Option("Sin valorar",""));
       for(let i=0;i<=5;i++)rir.add(new Option(i===5?"5 o más":String(i),String(i)));
       const limiter=field("select","¿Qué te limitó?") as HTMLSelectElement;
       for(const [value,text] of Object.entries({"":"Sin indicar",grip:"Agarre o antebrazos",target:"Músculo objetivo",core:"Estabilidad del torso",general:"Cansancio general"}))limiter.add(new Option(text,value));
       reps.inputMode="numeric";
       let lastTap=-Infinity;
       const add=(warm:boolean)=>{
         if(performance.now()-lastTap<650)return;
         if(!warm&&rows.filter(r=>r.id===s.id&&!r.warm).length>=s.sets)return;
         if(date()!==ticket.day||!weight.value||!reps.value||!reps.checkValidity()||rows.length>=100){note.textContent="Revisa la fecha, carga y repeticiones.";return}
         const at=new Date().toISOString();if(!started)started=at;
         const prev=rows.at(-1);
         const gap=prev?.id===s.id&&!prev.warm?measured:undefined;
         lastTap=performance.now();
         rows.push({id:s.id,limiter:warm?undefined:limiter.value||undefined,grams:Number(weight.value),reps:Number(reps.value),rir:rir.value===""?null:Number(rir.value),warm,target:s.sets,at,
           weekTrigger:warm?undefined:ticket.weekTrigger,restSeconds:warm?undefined:gap,
           trialBase:warm?undefined:s.trialBase,unloading:!warm&&s.unloading,plannedReps:s.reps,plannedGrams:s.grams});
         limiter.value="";rir.value="";timer=warm?0:Date.now()+s.rest*1000;persist();
       };
       const b=btn("Registrar",()=>add(false),card);b.dataset.slot=s.id;b.dataset.max=String(s.sets);b.className="primary";
       btn("Solo calentamiento",()=>add(true),card);
     }
     refresh();
     let exporting=false;
     btn(bridge?"Preparar archivo para Windows":"Descargar sesión para el PC",async()=>{
       if(exporting)return;
       if(!rows.some(r=>!r.warm)){note.textContent="Registra una serie efectiva primero.";return}
       try{
         exporting=true;const version=revision;await writes;if(version!==revision){note.textContent="El registro cambió. Vuelve a exportar.";return}
         const session={id:ticket.id,location:ticket.location,at:started,sets:rows.slice(),seconds:Math.max(0,Math.round((Date.parse(rows.at(-1)!.at!)-Date.parse(started))/1000))};
         const bytes=await pack({kind:"RB-session-1",session},password);
         if(version!==revision){note.textContent="El registro cambió. Vuelve a exportar.";return}
         if(bridge){
           await bridge.send("result",base64(bytes));
           note.textContent="Archivo listo. Cierra esta vista con Listo para guardarlo en Archivos.";
           return;
         }
         const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([bytes]));a.download="OptiGain-"+ticket.day+".rbs";a.click();
         setTimeout(()=>URL.revokeObjectURL(a.href),60000);
         note.textContent="Comprueba la descarga .rbs y ábrela en Agenda → Recibir sesión.";
       }catch{note.textContent="No se pudo descargar. Conserva esta página abierta."}finally{exporting=false}
     },main).className="primary";
     if(!bridge)btn("Borrar borrador local",async()=>{
       if(!confirm("¿Ya guardaste el archivo .rbs? Se borrará el borrador de esta sesión."))return;
       await writes;localStorage.removeItem(id);location.reload();
     },main);
   }catch(e){pass.disabled=false;note.textContent=e instanceof Error&&e.message==="date"?"Esta sesión solo se habilita el día programado.":"Revisa tu clave y abre el archivo en un navegador compatible."}
 };
}

async function buildTicket(day:string){
 const b=db.agenda?.[day];
 if(!validDay(day)||day<localDate()||b?.kind!=="strength"||!validBooking(b)||db.live||calendarFacts(db).get(day)?.sets)throw Error("Elige un día de fuerza pendiente y sin sesión activa.");
 const plan=await computePlan(db.preferred?.[b.location]??{},b,Math.round((+noon(day)-+noon(localDate()))/86400000));
 if(!plan.slots.length)throw Error("Sin ejercicios disponibles.");
 const ticket:Ticket={weekTrigger:plan.recovery_week?.start?plan.recovery_week.triggers:undefined,id:crypto.randomUUID(),day,location:b.location,slots:plan.slots.map(s=>({
   id:s.id,name:names[s.id],sets:s.sets,reps:s.reps,rest:s.rest,grams:s.grams,choices:s.options.map(n=>[n,kg(s,n)]),
   cue:studioCue(s.id)?.join(" ")??"",trialBase:s.dose&&["add","retain"].includes(s.dose.action)?s.dose.base:undefined,
   unloading:!!s.dose&&(["deload","light"].includes(s.dose.action)||s.sets<s.dose.base)
 }))};
 return ticket;
}

export function notesFor(ticket:Ticket){
 return ["OPTIGAIN · "+ticket.day+" · "+places[ticket.location],
 "Apunta el peso real y las repeticiones de cada serie. RIR = repeticiones en reserva.",
 "Deja el RIR en blanco si no lo sabes. Separa los calentamientos.",
 ...ticket.slots.map(s=>["",s.name,s.sets+" × "+s.reps+" · "+(s.choices.find(c=>c[0]===s.grams)?.[1]??"Carga por elegir")+" · "+s.rest+" s",
 ...Array.from({length:s.sets},(_,i)=>"□ "+(i+1)+"   Carga ____   Reps ____   RIR ____"),"Calentamiento aparte ____"].join("\n"))].join("\n");
}

export async function travelFile(day:string,password:string){
 const ticket=await buildTicket(day);
 const bytes=await pack(ticket,password);
 const encoded=btoa(Array.from(bytes,n=>String.fromCharCode(n)).join(""));
 return portablePage(encoded);
}
export function portablePage(encoded:string){
 if(!/^[A-Za-z0-9+/]+=*$/.test(encoded))throw Error('ticket');
 return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; form-action \'none\'"><title>OptiGain · Sesión</title><style>body{margin:auto;max-width:500px;padding:20px;background:#101216;color:#f8f9f6;font:16px/1.45 system-ui}article,form,section{background:#1e2229;border-radius:20px;padding:16px;margin:16px 0}section{max-height:155px;overflow:auto}section:empty{display:none}article{border:1px solid #343943}article h2{margin-top:0}section p{margin:6px 0;font-size:14px}small,strong,b{color:#baff67}label,button,input,select{display:block;width:100%;box-sizing:border-box}button,input,select{border:0;border-radius:12px;padding:13px;font:inherit;background:#303641;color:white;margin:6px 0 14px}.primary,form button{background:#bdff70;color:#151b1f;font-weight:700}button:disabled{opacity:.5}output,span:not(:empty){display:block;background:#303641;padding:8px;position:sticky;top:0;border-radius:10px}output:empty{display:none}span:not(:empty){top:68px}h1,h2{margin:8px 0}p{color:#c7cdd6}progress{display:block;width:100%;height:10px;accent-color:#bdff70;margin-top:10px}article{scroll-margin-top:120px}article.done{border-color:#8fc75a}summary{padding:12px 0;color:#b6dcff}button{touch-action:manipulation}output{z-index:2}span{z-index:1}body{padding:calc(env(safe-area-inset-top) + 16px) 16px calc(env(safe-area-inset-bottom) + 40px)}select,input{min-height:48px}button:disabled{opacity:.65}</style><form><small>OPTIGAIN</small><h1>Sesión portátil</h1><label>Contraseña<input type="password" required minlength="12" maxlength="512"></label><button>Abrir sesión</button></form><output role="status"></output><main></main><script>'+portableRuntime()+'\n('+phone.toString()+')("'+encoded+'");</script></html>';
}

function fold(line:string){
 let text="",n=0;
 for(const c of line){
   const size=new TextEncoder().encode(c).length;
   if(n+size>75){text+="\r\n ";n=1}
   text+=c;n+=size;
 }
 return text;
}
export async function calendarFile(hour:string,details:boolean){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(hour))throw Error("Elige una hora válida.");
 const facts=calendarFacts(db),today=localDate(),now=new Date();
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//OptiGain//Agenda//ES","CALSCALE:GREGORIAN"];
 const stamp=now.toISOString().replace(/[-:]/g,"").slice(0,15)+"Z";
 let count=0;
 for(let i=0;i<28;i++){
   const day=offset(today,i),b=db.agenda?.[day];
   if(b?.kind!=="strength"||!validBooking(b)||facts.get(day)?.sets||db.live?.session.at&&localDate(new Date(db.live.session.at))===day||new Date(day+"T"+hour)<=now)continue;
   const start=day.replaceAll("-","")+"T"+hour.replace(":","")+"00";
   lines.push("BEGIN:VEVENT","UID:strength-"+day+"@ritmobase.local","DTSTAMP:"+stamp,"DTSTART:"+start,"DURATION:PT"+b.minutes+"M","CLASS:PRIVATE","SUMMARY:OptiGain · Entrenamiento");
   if(details){
     const p=await computePlan(db.preferred?.[b.location]??{},b,i);
     lines.push("DESCRIPTION:Previsión · "+(p.slots.map(s=>names[s.id]+" "+s.sets+" × "+s.reps).join(" · ")||"Revisa tu equipo en la app").replace(/([\\,;])/g,"\\$1"));
   }
   lines.push("BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:Entrenamiento","TRIGGER:-PT10M","END:VALARM","END:VEVENT");count++;
 }
 if(!count)throw Error("No hay sesiones de fuerza futuras en los próximos 28 días a esa hora.");
 lines.push("END:VCALENDAR");
 return {count,text:lines.map(fold).join("\r\n")+"\r\n"};
}
function validate(s:Session){
 const num=(x:number,lo:number,hi:number)=>Number.isInteger(x)&&x>=lo&&x<=hi;
 const instant=(at:string)=>typeof at==="string"&&Number.isFinite(Date.parse(at))&&new Date(at).toISOString()===at&&Date.parse(at)<=Date.now();
 if(!s||!instant(s.at)||typeof s.id!=="string"||!/^[0-9a-f-]{36}$/.test(s.id)||typeof s.location!=="string"||!Object.hasOwn(places,s.location)||!num(s.seconds,0,86400)||!Array.isArray(s.sets)||!s.sets.length||s.sets.length>100)throw Error("Datos de sesión no válidos.");
 const day=localDate(new Date(s.at));
 let prev=s.at;
 const sets=s.sets.map(r=>{
   if(!r||typeof r.id!=="string"||!Object.hasOwn(names,r.id)||!num(r.grams,0,1000000)||!num(r.reps,1,999)||!num(r.target,1,5)||typeof r.warm!=="boolean"||r.rir!==null&&!num(r.rir,0,5)||!r.at||!instant(r.at)||r.at<prev||localDate(new Date(r.at))!==day||typeof r.unloading!=="boolean"||r.trialBase!==undefined&&(!num(r.trialBase,1,4)||r.trialBase+1!==r.target)||!num(r.plannedReps!,1,999)||r.plannedGrams!==null&&!num(r.plannedGrams!,0,1000000))throw Error("Serie incompatible. Revisa el registro de origen.");
   if(r.limiter!==undefined&&(r.warm||!["grip","target","core","general"].includes(r.limiter)))throw Error("Limitación de serie no válida.");
   prev=r.at;
   if(r.restSeconds!==undefined&&!num(r.restSeconds,0,3600)||r.weekTrigger!==undefined&&(!Array.isArray(r.weekTrigger)||!num(r.weekTrigger.length,2,7)||!r.weekTrigger.every(x=>typeof x==="string"&&Object.hasOwn(names,x))))throw Error("Descanso o descarga incompatible.");
   const {id,grams,reps,rir,target,warm,at,unloading,trialBase,plannedReps,plannedGrams,weekTrigger,restSeconds}=r;
   return {id,limiter:r.limiter,grams,reps,rir,target,warm,at,unloading,trialBase,plannedReps,plannedGrams,weekTrigger:warm?undefined:weekTrigger,restSeconds:warm?undefined:restSeconds};
 });
 if(!sets.some(r=>!r.warm))throw Error("No hay series efectivas.");
 if(db.live||db.history.some(h=>h.id===s.id||localDate(new Date(h.at))===day))throw Error("Ya existe una sesión de esa fecha o hay una sesión abierta. No se sobrescribió nada.");
 const b=db.agenda?.[day];
 const linked=b?.kind==="strength"&&b.location===s.location;
 return {id:s.id,at:s.at,location:s.location,seconds:Math.round((Date.parse(prev)-Date.parse(s.at))/1000),sets,scheduledFor:linked?day:undefined,block:linked?b.block:undefined};
}
let pending:Session|undefined;
type Modal=(title:string,id:string,body:string,label:string)=>void;
const pass='<label>Contraseña de la sesión<input type="password" name="pass" minlength="12" maxlength="512" autocomplete="off" required></label>';
export function openTrip(action:string,modal:Modal){
 pending=undefined;
 if(action==="events")return modal("Avisos en mi calendario","events",'<p>Próximos 28 días de fuerza. Elige la hora de inicio, en hora local. Se solicita un aviso 10 minutos antes.</p><label>Hora<input type="time" name="hour" required value="'+(db.reminderTime||"08:15")+'"></label><label><input type="checkbox" name="details"> Incluir ejercicios y series</label><p class="micro">Importa el archivo .ics en tu calendario. Es una copia sin cifrar. Si cambias la agenda, reemplaza los eventos anteriores. Los avisos dependen del calendario.</p>',"Descargar agenda");
 if(action==="receive")return modal("Recibir sesión","receive",'<label>Registro del teléfono<input type="file" name="file" accept=".rbs" required></label>'+pass+"<p>Revisa las series antes de incorporarlas. Se rechazan días ya registrados.</p>","Revisar");
 modal("Entrenar sin conexión","trip",'<input type="hidden" name="day" value="'+esc(action.slice(5))+'"><p>Para la app experimental de iPhone elige .ogplan. Para Scriptable, guarda el HTML en Archivos y selecciónalo desde OptiGain en Scriptable. También puedes abrirlo en un navegador compatible. Se incluye solo la sesión.</p>'+pass+'<label>Formato cifrado<select name="format"><option value="html">Navegador o Scriptable (.html)</option><option value="ios">OptiGain para iPhone (.ogplan)</option></select></label><label>Repite la contraseña<input type="password" name="again" minlength="12" required></label><p class="micro">Usa la misma clave al traer el archivo .rbs. Si eliges la hoja de Notas, contiene el plan en texto sin cifrar y el registro será manual.</p><label class="inline"><input type="checkbox" name="notes"> Solo hoja de Notas sin cifrar (.txt)</label>',"Descargar sesión");
 const f=document.querySelector<HTMLFormElement>("#trip");
 const notes=f?.querySelector<HTMLInputElement>("[name=notes]");
 if(f&&notes)notes.onchange=()=>{for(const field of f.querySelectorAll<HTMLInputElement>("input[type=password]"))field.disabled=notes.checked;};
}
export async function transfer(form:HTMLFormElement,d:FormData,modal:Modal){
 const password=String(d.get("pass"));
 if(form.id==="events"){
   const result=await calendarFile(String(d.get("hour")),d.has("details"));
   if(form.isConnected)download(result.text,"OptiGain.ics","text/calendar;charset=utf-8");
 }else if(form.id==="trip"){
   if(d.has("notes")){const day=String(d.get("day"));const txt=notesFor(await buildTicket(day));if(form.isConnected)download(txt,"OptiGain-"+day+".txt","text/plain;charset=utf-8");return true;}
   if(password!==d.get("again"))throw Error("Las contraseñas no coinciden.");
   if(d.get("format")==="ios"){
     const ticket=await buildTicket(String(d.get("day")));
     const bytes=await pack(ticket,password);
     if(form.isConnected)download(bytes,"OptiGain-"+ticket.day+".ogplan","application/octet-stream");
     return true;
   }
   const day=String(d.get("day")),html=await travelFile(day,password);

   if(form.isConnected)download(html,"OptiGain-"+day+".html","text/html;charset=utf-8");
 }else if(form.id==="receive"){
   const file=d.get("file");
   if(!(file instanceof File)||file.size>1000000)throw Error("Revisa el archivo.");
   const data=await unpack(await file.arrayBuffer(),password).catch(()=>null);
   if(data?.kind!=="RB-session-1")throw Error("Revisa el archivo .rbs y su contraseña.");
   if(!form.isConnected)return false;
   pending=validate(data.session);
   const s=pending;
   modal("Revisar sesión","approve-trip","<p>"+localDate(new Date(s.at))+" · "+esc(places[s.location])+" · "+s.sets.filter(r=>!r.warm).length+" series efectivas</p>"+s.sets.map(r=>"<p>"+(r.warm?"Calentamiento · ":"")+esc(names[r.id])+" · "+esc(recordedLoad(r.id,r.grams))+" × "+r.reps+" · RIR "+(r.rir??"—")+"</p>").join(""),"Incorporar al historial");
   return false;
 }else{
   if(!pending)throw Error("Vuelve a abrir el registro.");
   const s=validate(pending);
   await beforeTransfer();
   if(!form.isConnected)return false;
   save({history:[validate(s),...db.history].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))});
   pending=undefined;
 }
 return true;
}

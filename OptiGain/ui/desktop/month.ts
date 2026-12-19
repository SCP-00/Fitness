import { db, computePlan, esc } from "../model.js";
import { calendarFacts, localDate, monday, noon, offset, status } from "./schedule.js";
import { muscle, roles } from "./muscles.js";

function move(first:string,n:number){
  const d=noon(first);
  d.setMonth(d.getMonth()+n);
  return localDate(d);
}
const label=(date:string)=>noon(date).toLocaleDateString("es-CO",{month:"long",year:"numeric"});
const primary=(id:string)=>(roles[id]?.[0]||"").split(" ").filter(Boolean);
export function monthView(day:string){
  const first=day.slice(0,8)+"01", end=move(first,1), today=localDate(), facts=calendarFacts(db);
  const cells:string[]=[];
  for(let d=monday(first);d<end;d=offset(d,1)){
    if(d<first){cells.push("<div></div>");continue}
    const {b,live,f}=status(db,d,facts);
    const work=b?.kind==="strength";
    const caption=live?"En curso":f?.sets?"Registrado":work?
      b.handled?"Movida":d<today?"Sin registro":b.split==="upper"?"Torso":b.split==="lower"?"Piernas":b.split==="full"?"Completo":"Fuerza":
      f?"Actividad":b?.kind==="rest"?"Descanso":b?"Actividad":d<today?"—":"Libre";
    const tone=live||f?.sets?"actual":work&&d>=today?"planned":b?.kind==="rest"?"reserved":"";
    cells.push('<button class="'+tone+'" data-action="pick-'+d+'" '+(today===d?'aria-current="date"':'')+' aria-label="'+d+' · '+caption+'"><b>'+noon(d).getDate()+'</b><span>'+caption+'</span></button>');
  }
  return '<section class="month-view" data-month="'+first+'"><div class="spread"><h2>'+label(day)+'</h2><div class="month-nav"><button data-action="month-'+move(first,-1)+'" aria-label="Mes anterior">‹</button><button data-action="month-'+today+'">Hoy</button><button data-action="month-'+move(first,1)+'" aria-label="Mes siguiente">›</button><button data-action="pick-'+day+'">Semana</button></div></div>'+
    '<p>Elige una fecha para abrir su semana. El verde indica fuerza registrada y el violeta, prevista.</p><div class="month-grid">'+
    ["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"].map(x=>'<strong>'+x+'</strong>').join("")+cells.join("")+
    '</div><div id="month-load" aria-live="polite">Calculando distribución muscular…</div></section>';
}
export async function monthLoad(el:HTMLElement){
  const first=el.dataset.month!,end=move(first,1),today=localDate(), facts=calendarFacts(db);
  const totals=new Map<string,{done:number;planned:number;last:string;gap:number;next:string}>();
  const days=new Map<string,string[]>();
  let missing=0,holds=0;
  for(const session of db.history){
    if(Date.parse(session.at)>Date.now())continue;
    const d=localDate(new Date(session.at));
    if(d>=end)continue;
    const ids=days.get(d)??[];
    for(const r of session.sets)if(!r.warm&&r.reps>0)ids.push(r.id);
    days.set(d,ids);
  }
  function add(d:string,id:string,n:number,planned:boolean){
    for(const k of primary(id)){
      const t=totals.get(k)??{done:0,planned:0,last:"",gap:Infinity,next:""};
      if(d>=first){
        if(planned)t.planned+=n;
        else t.done+=n;
        if(planned&&t.last&&t.last!==d){
          const gap=Math.round((+noon(d)-+noon(t.last))/86400000);
          if(gap<t.gap){t.gap=gap;t.next=d}
        }
      }
      t.last=d;
      totals.set(k,t);
    }
  }
  for(const d of [...days.keys()].sort())for(const id of days.get(d)!)add(d,id,1,false);
  for(const d of Object.keys(db.agenda??{}).filter(x=>x>=today&&x<end).sort()){
    if(!el.isConnected)return;
    const {b,f,live}=status(db,d,facts);
    if(b?.kind!=="strength"||b.handled||f?.sets||live)continue;
    try{
      const plan=await computePlan(db.preferred?.[b.location]??{},b,Math.round((+noon(d)-+noon(today))/86400000));
      if(d>=first&&!plan.slots.length)missing++;
      if(d>=first&&plan.slots.some(s=>s.recovery?.hold))holds++;
      for(const s of plan.slots)add(d,s.id,s.sets,true);
    }catch{if(d>=first)missing++}
  }
  if(!el.isConnected)return;
  const rows=[...totals.entries()].filter(([,x])=>x.done+x.planned).sort((a,b)=>b[1].planned+b[1].done-a[1].planned-a[1].done);
  const max=Math.max(1,...rows.map(([,r])=>r.done+r.planned));
  el.querySelector("#month-load")!.innerHTML='<h2>Series y recuperación prevista</h2><p>Series por músculo principal. La pausa más corta cuenta días intermedios sin trabajo principal registrado o previsto para esa zona. Es una estimación de agenda, no una medida de recuperación física.</p>'+
    (missing?'<p>Sesiones sin cálculo disponible · '+missing+'</p>':'')+(holds?'<p>El motor pide revisar la recuperación en '+holds+' sesiones.</p>':'')+
    (rows.length?'<div class="zone-line"><b>Músculo</b><b>Hechas</b><b>Previstas</b><b>Pausa mínima</b></div>'+rows.map(([k,t])=>'<div class="zone-line"><div>'+esc(muscle[k]||k)+'<div class="gain-track"><i style="width:'+100*t.done/max+'%"></i><i style="width:'+100*t.planned/max+'%"></i></div></div><b>'+t.done+'</b><b>'+t.planned+'</b><span>'+(t.next?(t.gap===1?'Días seguidos':(t.gap-1)+(t.gap===2?' día':' días'))+' · '+noon(t.next).getDate()+' '+noon(t.next).toLocaleDateString("es-CO",{month:"short"}):'Sin intervalo')+'</span></div>').join(""):'<p>Sin series para este mes. Abre una semana y pulsa Sugerir días y ejercicios.</p>')+
    '<p class="micro">Una serie puede contar en varias zonas. Se excluyen calentamientos y sesiones abiertas. Las previsiones cambian al entrenar.</p>';
}

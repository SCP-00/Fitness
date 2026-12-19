import {db, count} from "../model.js";
import {marks, isRecord} from "./milestones.js";

const notes = {
  work:[554], warm:[370], exercise:[523,784], record:[523,659,784,1047],
  ready:[880,660,880], finish:[392,523,659,784,1047],
};
type Cue = keyof typeof notes;
const key="optigain-signal-level";
let level=Number(localStorage.getItem(key)??2);
if(![0,1,2,3].includes(level))level=2;
let audio:AudioContext|undefined, deadline=0, scheduled:OscillatorNode[]=[];
const active=new Set<OscillatorNode>();
let notify=(s:string)=>{};
const warn=()=>notify("Audio no disponible. Revisa la salida de sonido y pulsa Probar.");
function play(kind:Cue,delay=0){
  const ctx=audio, nodes:OscillatorNode[]=[];
  if(!ctx||!level||ctx.state!=="running")return nodes;
  const step=kind==="ready"?0.21:0.135;
  try{
    notes[kind].forEach((hz,i)=>{
      const start=ctx.currentTime+delay+step*i, end=start+step*1.45;
      const osc=ctx.createOscillator(), gain=ctx.createGain();
      osc.frequency.value=hz;
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime([0,.05,.12,.22][level],start+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,end);
      osc.connect(gain).connect(ctx.destination);
      osc.onended=()=>{active.delete(osc);gain.disconnect();osc.disconnect()};
      osc.start(start);osc.stop(end+.01);
      active.add(osc);nodes.push(osc);
    });
  }catch{warn()}
  return nodes;
}
function sync(){
  const l=db.live;
  const next=l&&l.measured==null&&l.session.sets.filter(r=>!r.warm).length<count(l.plan)?l.restUntil:0;
  if(next===deadline)return;
  scheduled.forEach(x=>{if(active.has(x))x.stop()});
  scheduled=[];deadline=0;
  if(next>Date.now()){
    scheduled=play("ready",(next-Date.now())/1000);
    if(scheduled.length)deadline=next;
  }
}
async function unlock(){
  if(!level)return;
  try{
    audio??=new AudioContext();
    if(audio.state!=="running")await audio.resume();
    sync();
  }catch{warn()}
}
export function installSignals(info:(s:string)=>void){
  notify=info;
  for(const event of ["pointerdown","keydown"])document.addEventListener(event,()=>{if(db.live)void unlock()},true);
  window.addEventListener("freebody-save",sync);
}
export function soundPanel(){
  return '<div class="signal-tools"><label>Sonido<select aria-label="Volumen de avisos" id="signal-level">'+["Silencio","Bajo","Medio","Alto"].map((s,i)=>'<option value="'+i+'" '+(level===i?"selected":"")+'>'+s+'</option>').join("")+'</select></label><button type="button" data-action="sound-test">Probar</button><button type="button" data-action="extend-rest" hidden>+30 s</button></div>';
}
export function setLevel(value:string){
  if(!["0","1","2","3"].includes(value))return;
  level=Number(value);
  localStorage.setItem(key,value);
  active.forEach(x=>x.stop());deadline=0;
  if(level)void unlock().then(()=>play("work"));
}
export async function testSound(){
  if(!level)return notify("Elige un volumen para oír los avisos.");
  await unlock();
  if(play("ready").length)notify("Fin del descanso · tres tonos. Récord · cuatro tonos ascendentes.");
}
export function afterSet(warm:boolean,complete:boolean){
  const l=db.live;
  if(!l)return false;
  const last=l.session.sets.at(-1)!;
  const prior=marks(db.history,l.session.location).find(m=>m.id===last.id&&m.grams===last.grams);
  const current=marks([...db.history,l.session],l.session.location).find(m=>m.id===last.id&&m.grams===last.grams);
  const record=!warm&&!!current&&isRecord(current)&&last.reps===current.best.reps&&
    last.reps>(prior?.best.reps??0)&&!l.session.sets.slice(0,-1).some(r=>!r.warm&&r.id===last.id&&r.grams===last.grams&&r.reps>=last.reps);
  play(warm?"warm":record?"record":complete?"exercise":"work");
  return record;
}
export function finished(){play("finish")}

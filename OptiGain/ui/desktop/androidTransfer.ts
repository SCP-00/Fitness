import {names,places,type State} from "../model.js";
import {validDaily,type Daily} from "./daily.js";
import {validDay,localDate} from "./schedule.js";

type Entry={trialBase?:number|null;plannedReps?:number|null;plannedGrams?:number|null;unloading?:boolean;weekTrigger?:string[]|null;readiness?:Record<string,number>|null;exerciseId:string;weightKg:number;reps:number;rir?:number|null;isWarmup:boolean;plannedSets?:number|null;restSeconds?:number|null;timestampIso:string};
type Mobile={version:number;liveSession?:unknown;sessions:{id:string;dateIso:string;finished:boolean;place:string;sets:Entry[]}[];nutrition:{dateIso:string;kcal:number;proteinG:number;steps?:number|null;sleepHours?:number|null}[]};
function check(ok:boolean){if(!ok)throw Error("android");}
function int(n:number,max:number,min=0){return Number.isInteger(n)&&n>=min&&n<=max}

export function combineMobile(base:State,raw:unknown){
 const data=raw as Mobile;
 check(!base.live&&!data.liveSession&&data.version===1&&Array.isArray(data.sessions)&&Array.isArray(data.nutrition));
 const known=new Map(base.history.map(s=>[s.id,s]));
 const daily={...base.daily};
 let added=0, fields=0, preserved=0;
 for(const s of data.sessions){
   check(s.finished===true&&typeof s.id==="string"&&/^[\w:.+\-]{1,128}$/.test(s.id)&&validDay(s.dateIso)&&s.dateIso<=localDate()&&Object.hasOwn(places,s.place)&&Array.isArray(s.sets)&&s.sets.length>0);
   const sets=s.sets.map(r=>{
     const grams=Math.round(r.weightKg*1000);
     check(typeof r.exerciseId==="string"&&Object.hasOwn(names,r.exerciseId)&&typeof r.isWarmup==="boolean"&&typeof r.weightKg==="number"&&int(grams,1000000)&&int(r.reps,999,1)&&(r.rir==null||int(r.rir,5))&&(r.restSeconds==null||int(r.restSeconds,7200))&&typeof r.timestampIso==="string"&&Number.isFinite(Date.parse(r.timestampIso)));
     const target=r.plannedSets??Math.min(5,Math.max(1,s.sets.filter(x=>x.exerciseId===r.exerciseId&&!x.isWarmup).length));
     check(int(target,5,1));
     check((r.trialBase==null||int(r.trialBase,4,1))&&(r.plannedReps==null||int(r.plannedReps,999,1))&&
        (r.plannedGrams==null||int(r.plannedGrams,1000000))&&(r.unloading==null||typeof r.unloading==="boolean")&&
        (r.weekTrigger==null||Array.isArray(r.weekTrigger)&&r.weekTrigger.length>=2&&r.weekTrigger.length<=7&&r.weekTrigger.every(id=>typeof id==="string"&&Object.hasOwn(names,id)))&&
        (r.readiness==null||typeof r.readiness==="object"&&!Array.isArray(r.readiness)&&Object.values(r.readiness).every(x=>int(x,3,1))));
     const plan=r.isWarmup?{}:{trialBase:r.trialBase??undefined,plannedReps:r.plannedReps??undefined,plannedGrams:r.plannedGrams??undefined,unloading:r.unloading||undefined,weekTrigger:r.weekTrigger??undefined,readiness:r.readiness??undefined};
     return {...plan,id:r.exerciseId,grams,reps:r.reps,rir:r.rir??null,warm:r.isWarmup,target,restSeconds:r.restSeconds??undefined,at:new Date(r.timestampIso).toISOString()};
   });
   const prev=known.get(s.id);
   if(prev){
     const same=prev.location===s.place&&localDate(new Date(prev.at))===s.dateIso&&prev.sets.length===sets.length&&prev.sets.every((x,i)=>{
       const r=sets[i];return x.id===r.id&&x.grams===r.grams&&x.reps===r.reps&&x.rir===r.rir&&!!x.warm===r.warm&&x.target===r.target&&x.restSeconds===r.restSeconds && (r.plannedReps==null || (x.plannedReps===r.plannedReps && (x.plannedGrams??null)===(r.plannedGrams??null))) && (r.trialBase==null || x.trialBase===r.trialBase) && (!r.unloading || x.unloading) && (!r.weekTrigger || JSON.stringify(x.weekTrigger)===JSON.stringify(r.weekTrigger));
     });
     if(!same)throw Error("conflict");
     continue;
   }
   const at=localDate(new Date(sets[0].at))===s.dateIso?sets[0].at:new Date(s.dateIso+"T00:00:00").toISOString();
   check(Date.parse(at)<=Date.now());
   known.set(s.id,{id:s.id,location:s.place,sets,at,seconds:0});
   added++;
 }
 for(const row of data.nutrition){
   const day=row.dateIso;
   check(validDay(day)&&day<=localDate());
   const dest:Daily={...daily[day]};
   const input:Daily={kcal:row.kcal,protein:row.proteinG,sleep:row.sleepHours??undefined,steps:row.steps??undefined};
   for(const key of Object.keys(input) as (keyof Daily)[]){
     const value=input[key];
     if(value==null||value===0&&(key==="protein"||key==="kcal"))continue;
     check(validDaily({[day]:{[key]:value}}));
     if(dest[key]==null){dest[key]=value;fields++}
     else if(dest[key]!==value)preserved++;
   }
   if(Object.keys(dest).length)daily[day]=dest;
 }
 const state:State={...base,daily,history:Array.from(known.values()).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))};
 return {state,added,fields,preserved};
}

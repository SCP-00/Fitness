import {readFileSync} from "node:fs";
import {athlete} from "./studio-fixture.mjs";
import {exercise} from "../ui/studio/exercise.js";
import {studies} from "../ui/studio/studies.js";
import {probes,sweep} from "./body-sweep.mjs";
const ids=Object.keys({...JSON.parse(readFileSync("engine/src/roles.json")),...studies});
let intervals=0,checks=0;
const warnings=[];
for(const sex of "mf"){
 const spawn=await athlete(sex);
 for(const id of process.argv.length>2?process.argv.slice(2):ids){
   const a=spawn();
   let level=0;
   const player=exercise(a,id,()=>level);
   player.setTime(0);
   const {pairs,capture}=probes(a.scene);
   let worst=0,detail;
   for(level=0;level<3;level++){
     let prev;
     const n=Math.ceil(player.duration*12);
     for(let i=0;i<=n;i++){
       player.setTime(player.duration*i/n);
       const next=capture();
       if(prev){
         intervals++;checks+=pairs.length;
         for(const [j,k,r,key] of pairs){
           const {gap,t}=sweep(prev[j],next[j],prev[k],next[k],r);
           if(!Number.isFinite(gap))throw Error(id);
           if(gap<worst){
             worst=gap;
             detail={sex,id,level,key,phase:+((i-1+t)/n).toFixed(4),mm:+(-gap*1000).toFixed(2)};
           }
         }
       }
       prev=next;
     }
   }
   if(detail)warnings.push(detail);
 }
}
console.log(JSON.stringify({movements:process.argv.length>2?process.argv.length-2:ids.length,intervals,checks,warnings},null,2));
if(process.env.STRICT_BODY==="1"&&warnings.length)process.exitCode=1;

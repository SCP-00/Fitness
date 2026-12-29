import {athlete} from "./studio-fixture.mjs";
import {skinPairs} from "./skin-pairs.mjs";
import {exercise} from "../ui/studio/exercise.js";
import {studies} from "../ui/studio/studies.js";
import {readFileSync} from "node:fs";
const ids=process.argv.length>2?process.argv.slice(2):Object.keys({...JSON.parse(readFileSync("engine/src/roles.json")),...studies});
const n=Number(process.env.SAMPLES||9),level=Number(process.env.EFFORT??1);
if(!Number.isInteger(n)||n<3||![0,1,2].includes(level))throw Error("sampling");
for(const sex of process.env.SEX||"mf"){
 const spawn=await athlete(sex);
 let probe;
 for(const id of ids){
   const a=spawn(),player=exercise(a,id,()=>level),mesh=a.scene.getObjectByName(sex==="m"?"Tripo_Man":"Tripo_Woman");
   probe??=skinPairs(mesh);
   const peak={};
   for(let i=0;i<n;i++){
     player.setTime(player.duration*i/(n-1));mesh.skeleton.update();
     for(const [pair,count] of Object.entries(probe(mesh)))if(count>(peak[pair]?.count??0))peak[pair]={count,frame:i};
   }
   console.log(JSON.stringify({sex,id,n,level,peak}));
 }
}

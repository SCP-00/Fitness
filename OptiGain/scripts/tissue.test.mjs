import assert from "node:assert/strict";
import {athlete} from "./studio-fixture.mjs";
import {exercise} from "../ui/studio/exercise.js";
for(const sex of "mf"){
 const spawn=await athlete(sex);
 for(const [id,part] of Object.entries({hammer:"ElbowFold",squat:"KneeFold",curl:"Biceps",singlecalf:"Calf",pullup:"Lat",bench:"Pec",pushup:"Triceps",legcurl:"Hamstring"})){
  const a=spawn(),player=exercise(a,id,()=>1),m=a.scene.getObjectByName(sex==="m"?"Tripo_Man":"Tripo_Woman");
  for(const side of "LR"){
   const key=part+side,i=m.morphTargetDictionary[key],shape=m.geometry.morphAttributes.position[i];
   const {skinIndex,skinWeight}=m.geometry.attributes;
   let count=0,max=0;
   for(let v=0;v<shape.count;v++){
     const d=Math.hypot(shape.getX(v),shape.getY(v),shape.getZ(v));
     assert.ok(Number.isFinite(d)&&d<.00501);
     if(d<.0001)continue;
     for(let k=0;k<4;k++)if(skinWeight.getComponent(v,k)>.5)
       assert.doesNotMatch(m.skeleton.bones[skinIndex.getComponent(v,k)].name,/Hand|Index|Thumb|Ring|Little|Middle|Toe|Shoe/);
     count++;max=Math.max(max,d);
   }
   assert.ok(m.geometry.morphAttributes.normal[i].array.some(n=>Math.abs(n)>.0001));
   const values=[];
   for(let j=0;j<=24;j++){
     player.setTime(player.duration*j/24);
     const w=m.morphTargetInfluences[i];
     assert.ok(w>=0&&w<=1);values.push(w);
   }
   assert.ok(Math.abs(values[0]-values.at(-1))<1e-5);
   const delta=Math.max(...values)-Math.min(...values);
   console.log(sex,key,count,(max*1000).toFixed(2),delta.toFixed(3));
   assert.ok(count>50&&max>.001);
   if(id==="singlecalf"&&side==="R")assert.equal(delta,0);
   else assert.ok(delta>.2);
  }
 }
}

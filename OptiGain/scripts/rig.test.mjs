import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {athlete,at} from "./studio-fixture.mjs";
import {exercise} from "../ui/studio/exercise.js";
import {studies} from "../ui/studio/studies.js";
import * as T from "../ui/studio/three.module.js";

const base=Object.keys(JSON.parse(readFileSync(new URL("../engine/src/roles.json",import.meta.url))));
const ids=[...base,...Object.keys(studies)];
const dense=new Set(["pullup","scapular","holdpull","lateral","singlecalf","supportedcalf","soleusraise","wall","crunch","bridge","singlebridge","loadedbridge"]);
const report={exercises:ids.length, combinations:0,poses:0,maxGripMm:0,maxPalmMm:0,maxToeSlideMm:0,
  maxWeightError:0,maxRotationDeg:0, minHeadBarMm:Infinity, minFreeFootMm:Infinity, skinRollVertices:{}};
const results={};
const rad=180/Math.PI;
for(const sex of "mf"){
  const spawn=await athlete(sex);
  for(const id of ids){
    const asset=spawn(),scene=asset.scene;
    let effort=0;
    const player=exercise(asset,id,()=>effort);
    const pos=k=>at(scene,k);
    const bones=[];
    scene.traverse(o=>{if(o.isBone)bones.push(o)});
    const mesh=scene.getObjectByName(sex==="m"?"Tripo_Man":"Tripo_Woman");
    const {skinWeight:w,skinIndex:idx,position:p}=mesh.geometry.attributes;
    const labels=mesh.skeleton.bones.map(b=>b.name);
    const hand=[],foot=[],head=[],free=[];
    if(dense.has(id)){
      let roll=0;
      for(let j=0;j<p.count;j++){
        let sum=0,best=-1,name;
        for(let k=0;k<4;k++){
          const value=w.getComponent(j,k), bone=labels[idx.getComponent(j,k)];
          assert.ok(value>=0 && (!value||bone));
          if(value>best){best=value;name=bone}
          if(value>0&&bone.startsWith("Roll"))roll++;
          sum+=value;
        }
        report.maxWeightError=Math.max(report.maxWeightError,Math.abs(sum-1));
        if(/^(Thumb|Middle|Index|Ring|Little|Hand).*R$/.test(name))hand.push(j);
        if(/^(Shoe|Toe)L$/.test(name))foot.push(j);
        if(/^(Shoe|Toe)R$/.test(name))free.push(j);
        if(/^(Head|Chest|Neck)/.test(name))head.push(j);
      }
      if(labels.includes("RollR")){report.skinRollVertices[sex]=roll;assert.ok(roll>300)}
    }
    const bar=["pullup","scapular","holdpull"].includes(id);
    const supported=["singlecalf","supportedcalf","soleusraise","wall"].includes(id);
    const unilateral=["singlecalf","supportedcalf"].includes(id);
    const fixed=["LoadL","LoadR","ToeL","HandR"].map(pos);
    const wall=scene.getObjectByName("Prop_wall");
    const v=new T.Vector3();
    function sample(list,fn){
      let min=Infinity;
      for(const j of list){
        mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld);
        min=Math.min(min,fn(v));
      }
      return min;
    }
    const stats={max:0,joint:"",minElbow:180,maxElbow:0,travel:0};
    for(effort=0;effort<3;effort++){
      const steps=(dense.has(id)?120:32)*player.duration/4;
      const prev=bones.map(()=>new T.Quaternion());
      player.setTime(0);
      const initial=bones.map(b=>b.quaternion.clone().normalize());
      if(id==="sideleg"){
        const lower=pos("ShoeL"),upper=pos("ShoeR");
        player.setTime(player.duration/2);
        assert.ok(pos("ShoeL").distanceTo(lower)<.001);
        assert.ok(upper.y>lower.y && pos("ShoeR").y-upper.y>.20);
        player.setTime(0);
      }
      const start=pos("Pelvis"), headStart=pos("Head");
      const bridge=["bridge","singlebridge","loadedbridge"].includes(id);
      for(let k=0;k<=steps;k++){
        const time=player.duration*k/steps;
        player.setTime(time);
        if(bridge)assert.ok(pos("Head").distanceTo(headStart)<.0001,"sliding head "+sex+id);
        report.poses++;
        for(const [i,b] of bones.entries()){
          assert.ok(b.matrixWorld.elements.every(Number.isFinite),sex+id+b.name);
          assert.ok(Math.abs(1-b.quaternion.length())<.00001);
          if(k>0){
            const step=rad*b.quaternion.clone().normalize().angleTo(prev[i]);
            if(step>stats.max){stats.max=step;stats.joint=b.name}
          }
          prev[i].copy(b.quaternion).normalize();
          if(k===steps)assert.ok(b.quaternion.clone().normalize().angleTo(initial[i])<.001,"loop "+sex+id+b.name)
        }
        if(!dense.has(id))continue;
        const elbow=pos("ForearmL");
        const a=rad*pos("UpperArmL").sub(elbow).angleTo(pos("HandL").sub(elbow));
        stats.minElbow=Math.min(stats.minElbow,a);
        stats.maxElbow=Math.max(stats.maxElbow,a);
        stats.travel=Math.max(stats.travel,pos("Pelvis").distanceTo(start));
        if(bar)for(const [i,s] of ["L","R"].entries())
          report.maxGripMm=Math.max(report.maxGripMm,1000*pos("Load"+s).distanceTo(fixed[i]));
        if(supported)report.maxToeSlideMm=Math.max(report.maxToeSlideMm,1000*pos("ToeL").sub(fixed[2]).setY(0).length());
        if(k%10===0){
          mesh.skeleton.update();
          if(bar){
            const shaft=pos("LoadL");
            report.minHeadBarMm=Math.min(report.minHeadBarMm,
              1000*sample(head,v=>Math.hypot(v.y-shaft.y,v.z-shaft.z)-.014));
          }
          if(supported){
            const gap=sample(hand,v=>wall.position.z-.020-v.z);
            report.maxPalmMm=Math.max(report.maxPalmMm,1000*Math.abs(gap));
            const bottom=sample(foot,v=>v.y);
            assert.ok(Math.abs(bottom)<.001,"shoe "+sex+id+" "+bottom);
            if(unilateral)report.minFreeFootMm=Math.min(report.minFreeFootMm,1000*sample(free,v=>v.y))
          }
        }
      }
      assert.ok(pos("Pelvis").distanceTo(start)<.0001);
      report.combinations++;
    }
    if(dense.has(id))report.maxRotationDeg=Math.max(report.maxRotationDeg,stats.max);
    results[sex+"-"+id]=stats;
    if(["bridge","singlebridge","loadedbridge"].includes(id))assert.ok(stats.travel>.14);
    if(id==="scapular")assert.ok(stats.maxElbow-stats.minElbow<1&&stats.travel>.015&&stats.travel<.045);
    if(id==="lateral")assert.ok(stats.maxElbow-stats.minElbow<1&&stats.minElbow>155&&stats.maxElbow<170);
  }
}
console.log(JSON.stringify(report,null,2));
console.log("Dense peak rotations",Object.entries(results).filter(([k])=>dense.has(k.slice(2))).map(([k,s])=>[k,+s.max.toFixed(2),s.joint]));
assert.ok(report.maxGripMm<.1 && report.maxPalmMm<1 && report.maxToeSlideMm<.1);
assert.ok(report.minFreeFootMm>20&&report.minHeadBarMm>0&&report.maxWeightError<1e-5);
assert.ok(report.maxRotationDeg<12);

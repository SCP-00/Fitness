import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {studies} from "../OptiGain/ui/studio/studies.js";
import {athlete} from "../OptiGain/scripts/studio-fixture.mjs";
import {exercise} from "../OptiGain/ui/studio/exercise.js";
import {Vector3} from "../OptiGain/ui/studio/three.module.js";
import {crossing,tracker} from "./continuous.mjs";
const path=(start,end=start)=>({start:new Vector3(...start),end:new Vector3(...end)});
const flat=[path([0,0,0]),path([1,0,0]),path([0,1,0])];
assert.ok(Math.abs(crossing(path([.1,.1,1],[.1,.1,-1]),flat)-.5)<1e-8);
assert.equal(crossing(path([.8,.8,1],[.8,.8,-1]),flat),null);
assert.equal(crossing(path([.2,.2,0],[.2,.3,0]),flat),null);
// z = tx, x = t, z(point) = t - 3/16. Inside the face at t=1/4 and 3/4.
const tilt=[flat[0],path([1,0,0],[1,0,1]),flat[2]];
assert.ok(Math.abs(crossing(path([0,.1,-.1875],[1,.1,.8125]),tilt)-.25)<1e-8);
const catalog=Object.keys({...JSON.parse(readFileSync(new URL("../OptiGain/engine/src/roles.json",import.meta.url),"utf8")),...studies});
const args=process.argv.slice(2);
const ids=args.length===1&&args[0]==="--all"?catalog:args.length?args:["row","goblet","concentration","chinup","loadedbridge","sideleg"];
assert.ok(ids.length>0);
for(const id of ids)assert.ok(catalog.includes(id),"Unknown motion: "+id);
const n=Number(process.env.INTERVALS??32);
assert.ok(Number.isInteger(n)&&n>=8);
for(const sex of "mf"){
  const spawn=await athlete(sex);
  let probe;
  for(const id of ids){
    const a=spawn();let level=0;
    const player=exercise(a,id,()=>level);
    const m=a.scene.getObjectByName(sex==="m"?"Tripo_Man":"Tripo_Woman");
    probe??=tracker(m);
    const hits=[];
    for(level=0;level<3;level++)for(let i=0;i<=n;i++){
      player.setTime(i*player.duration/n);m.skeleton.update();
      const hit=probe(m,i===0);
      if(hit)hits.push({level,i,...hit});
    }
    console.log(JSON.stringify({sex,id,intervals:n*3,flagged:hits.length,first:hits[0]}));
    if(hits.length)process.exitCode=1;
  }
}

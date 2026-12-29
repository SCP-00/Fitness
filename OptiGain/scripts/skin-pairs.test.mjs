import test from "node:test";
import assert from "node:assert/strict";
import {Vector3} from "../ui/studio/three.module.js";
import {athlete} from "./studio-fixture.mjs";
import {exercise} from "../ui/studio/exercise.js";
import {crosses,skinPairs} from "./skin-pairs.mjs";

test("edge passes through face even when both endpoints are outside",()=>{
 const point=(...coords)=>new Vector3(...coords);
 const base=[point(0,0,0),point(1,0,0),point(0,1,0)];
 const spike=[point(.2,.2,-1),point(.2,.2,1),point(2,2,1)];
 assert.ok(crosses(base,spike)&&crosses(spike,base));
 assert.ok(!crosses(base,base));
 assert.ok(!crosses(base,spike.map(p=>p.clone().addScalar(5))));
});
for(const sex of "mf")test("deformed surfaces "+sex,async()=>{
 const spawn=await athlete(sex);
 let probe;
 for(const id of ["goblet","row","bridge","sideleg","concentration","squat","chinup","singlebridge"]){
    const a=spawn(),player=exercise(a,id,()=>1);
    const m=a.scene.getObjectByName(sex==="m"?"Tripo_Man":"Tripo_Woman");
    const {skinWeight:w}=m.geometry.attributes;
    const changed=Object.keys(m.geometry.userData.inseamRegion);
    assert.ok(changed.length>10);
    for(const n of changed.map(Number)){
      assert.ok(Math.abs(w.getX(n)+w.getY(n)+w.getZ(n)+w.getW(n)-1)<1e-5);
    }
    probe??=skinPairs(m);
    for(const t of [0,.25,.5,17/32,.75]){
      player.setTime(player.duration*t);
      m.skeleton.update();
      assert.deepEqual(probe(m),{},sex+" "+id+" "+t);
    }
 }
});

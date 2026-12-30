import test from "node:test";
import assert from "node:assert/strict";
import {Triangle,Vector3} from "../ui/studio/three.module.js";
import {athlete,at} from "./studio-fixture.mjs";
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
      if(id==="row"){
        assert.ok(at(a.scene,"ShoeR").z-at(a.scene,"ShoeL").z>.20);
        assert.ok(palmGap(m)<.001,"The support palm must stay within 1 mm of the lead thigh");
      }
    }
 }
});

// Check support independently of non-penetration.
function palmGap(mesh){
 const {skinIndex,skinWeight}=mesh.geometry.attributes;
 const labels=mesh.skeleton.bones.map(b=>b.name);
 const names=[],v=[],palm=[];
 for(let n=0;n<skinIndex.count;n++){
   let k=0;
   for(let i=1;i<4;i++)if(skinWeight.getComponent(n,i)>skinWeight.getComponent(n,k))k=i;
   names[n]=labels[skinIndex.getComponent(n,k)];
   if(!/^(Hand|Thigh|Shin|Knee)R$/.test(names[n]))continue;
   v[n]=mesh.getVertexPosition(n,new Vector3()).applyMatrix4(mesh.matrixWorld);
   if(names[n]==="HandR")palm.push(v[n]);
 }
 const ids=mesh.geometry.index.array,t=new Triangle(),p=new Vector3();
 let min=Infinity;
 for(let i=0;i<ids.length;i+=3){
   const a=ids[i],b=ids[i+1],c=ids[i+2];
   if(!v[a]||!v[b]||!v[c]||[a,b,c].some(j=>names[j]==="HandR"))continue;
   t.set(v[a],v[b],v[c]);
   for(const point of palm){
     if(t.a.distanceToSquared(point)>.01)continue;
     min=Math.min(min,t.closestPointToPoint(point,p).distanceTo(point));
   }
 }
 return min;
}

test("opening crunch first cannot mark other geometry as already prepared",async()=>{
  const spawn=await athlete("f");
  for(const [id,fullRig] of [["crunch",false],["pullup",true],["press",false],["crunch",true]]){
    const a=spawn(),pl=exercise(a,id,()=>1,fullRig);
    const mesh=a.scene.getObjectByName("Tripo_Woman");
    pl.setTime(0);
    const shapes=mesh.geometry.morphAttributes.position;
    assert.equal(shapes.length,mesh.morphTargetInfluences.length);
    assert.equal(shapes[mesh.morphTargetDictionary.Breath].name,"Breath");
    if(id==="crunch"){
      assert.equal(mesh.morphTargetInfluences[mesh.morphTargetDictionary.CurlSupport],1);
      assert.notEqual(mesh.morphTargetDictionary.CurlSupport,mesh.morphTargetDictionary.Breath);
    }
  }
});

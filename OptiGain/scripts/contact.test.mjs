import {skinCrosses} from "./faces.mjs";
// Sample the rendered skin (morphs + skinning) against finite cylinders and
// oriented boxes. Millimetres. This is not continuous triangle collision.
import assert from 'node:assert/strict';
import * as T from '../ui/studio/three.module.js';
import {exercise} from '../ui/studio/exercise.js';
import {athlete} from './studio-fixture.mjs';
const ids='press pushup knee closepush chinup inverted bridge singlebridge deadbug birddog kneeraise crunch tibraise sideleg cablecurl overhead row rowpair curl hammer split hinge dbcalf lateral shrug reversecurl pullup holdpull scapular goblet sumo extension loadedbridge pullover wall bench dips neutral pulldown assisted legcurl legextension machinerow chest parkpress parkrow legpress parklegs concentration supportedcalf soleusraise singlecalf bandcurl bandrow'.split(' ');
const samples=Number(process.env.SAMPLES||9), effort=Number(process.env.EFFORT??1);
assert.ok(Number.isInteger(samples)&&samples>=3&&[0,1,2].includes(effort));
const v=new T.Vector3(), failures=[],report={};
for(const sex of 'mf'){
 const spawn=await athlete(sex);
 for(const id of process.argv.slice(2).length?process.argv.slice(2):ids){
  const a=spawn(),s=a.scene,m=s.getObjectByName(sex==='m'?'Tripo_Man':'Tripo_Woman'),player=exercise(a,id,()=>effort);
  const props=[];
  s.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh&&['CylinderGeometry','BoxGeometry'].includes(o.geometry.type))props.push(o)});
  // Enclose each distinct ring on the skinned, built-in dumbbell in its
  // own finite cylinder. Never treat the gap between disks as a solid plate.
  for(const side of player.loads){
    const load=s.getObjectByName("Load"+side);
    for(const [start,end,r] of [[-195,195,14],[75,91,34],[93.5,136.5,86],[138,162,68],[162,174,48],[176,192,26]]){
      for(const sign of start<0?[1]:[-1,1]){
        const ring=new T.Mesh(new T.CylinderGeometry(r/1000,r/1000,(end-start)/1000));
        ring.position.y=sign*(start+end)/2000;
        ring.name="Load"+side+"_"+start*sign;
        load.add(ring);props.push(ring);
      }
    }
  }
  assert.ok(props.length,id);
  const vertices=new Float32Array(3*m.geometry.attributes.position.count);
  const worst={};
  const support=id==="birddog"?[[/^(Hand|Index|Middle|Thumb|Ring|Little)/,12],[/^(Shin|Knee)/,12]]:
    ["bridge","singlebridge","loadedbridge"].includes(id)?[[/^Head/,12],[/^Chest/,20],[/^(Toe|Shoe)/,6]]:[];
  const {skinIndex,skinWeight}=m.geometry.attributes;
  const contacts=support.map(([pattern,limit])=>({pattern,limit,offsets:[]}));
  if(contacts.length)for(let i=0;i<skinIndex.count;i++){
    let primary=0;
    for(let k=1;k<4;k++)if(skinWeight.getComponent(i,k)>skinWeight.getComponent(i,primary))primary=k;
    const name=m.skeleton.bones[skinIndex.getComponent(i,primary)].name;
    for(const region of contacts)if(region.pattern.test(name))region.offsets.push(3*i+1);
  }
  for(let j=0;j<samples;j++){
   player.setTime(player.duration*j/(samples-1));s.updateMatrixWorld(true);m.skeleton.update();
   for(let n=0;n<vertices.length;n+=3)m.getVertexPosition(n/3,v).applyMatrix4(m.matrixWorld).toArray(vertices,n);
   for(const o of props){
    const box=o.geometry.type==='BoxGeometry',b=o.geometry.parameters,inv=o.matrixWorld.clone().invert();
    const bounds=new T.Box3().setFromObject(o),{min,max}=bounds;
    let depth=0;
    if(o.name==="Prop_mat"){
      // The mat is only 8 mm thick. A vertex can pass entirely through it
      // or land outside its footprint and still be below the supporting floor.
      for(let n=1;n<vertices.length;n+=3){
        assert.ok(Number.isFinite(vertices[n]));
        depth=Math.max(depth,1000*(max.y-vertices[n]));
      }
      for(const {pattern,limit,offsets} of contacts){
        let gap=Infinity;
        for(const y of offsets)gap=Math.min(gap,1000*(vertices[y]-max.y));
        if(!(gap<=limit))failures.push([sex,id,"missing support",pattern.source,j,gap]);
      }
      worst[o.name]=Math.max(worst[o.name]||0,depth);
      continue;
    }
    for(let n=0;n<vertices.length;n+=3){
      if(vertices[n]<min.x||vertices[n]>max.x||vertices[n+1]<min.y||vertices[n+1]>max.y||vertices[n+2]<min.z||vertices[n+2]>max.z)continue;
      v.fromArray(vertices,n).applyMatrix4(inv);
      const d=box?Math.min(b.width/2-Math.abs(v.x),b.height/2-Math.abs(v.y),b.depth/2-Math.abs(v.z)):
        Math.min((b.height/2-Math.abs(v.y))*o.scale.y,b.radiusTop-Math.hypot(v.x,v.z));
      depth=Math.max(depth,1000*d);
    }
    const key=o.name;
    if(process.env.FACES==="1"){
      const tri=skinCrosses(vertices,m.geometry.index.array,min,max,inv,b,o.scale.y,.0002,v);
      if(tri>=0)failures.push([sex,id,key,"face",tri,j]);
    }
    worst[key]=Math.max(worst[key]||0,depth);
   }
  }
  for(const [key,mm] of Object.entries(worst)){
    const compliant=key==='Prop_mat';
    if(mm>(compliant?8:.2))failures.push([sex,id,key,+mm.toFixed(3)]);
    if(mm>.01)report[sex+' '+id+' '+key]=+mm.toFixed(3);
  }
  console.log(sex,id,Object.keys(worst).length,JSON.stringify(failures.filter(f=>f[0]===sex&&f[1]===id)));
 }
}
console.log(report);
assert.deepEqual(failures,[]);

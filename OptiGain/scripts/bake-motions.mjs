// node scripts/bake-motions.mjs output-dir
// Standalone, editable GLBs. Source textures and original 60 joints stay intact.
// Bake the procedural solver at 30 Hz, including helpers and shape keys.
import "./restore-rigs.mjs";
import { readFileSync,writeFileSync,mkdirSync } from "node:fs";
import { join } from "node:path";
import * as T from "../ui/studio/three.module.js";
import { athlete } from "./studio-fixture.mjs";
import { exercise } from "../ui/studio/exercise.js";

const out=process.argv[2]||"motion-build";
mkdirSync(out,{recursive:true});
const clips=["pullup","scapular","holdpull","singlecalf","supportedcalf","soleusraise","lateral","crunch","wall","curl","bench","goblet","row","press","pullover","bridge","singlebridge","loadedbridge","sideleg","birddog","deadbug"];
const fps=30;
for(const sex of "mf"){
  const src=readFileSync(new URL("../ui/studio/"+sex+"-detail.glb",import.meta.url));
  const start=20+src.readUInt32LE(12);
  const doc=JSON.parse(src.subarray(20,start));
  const chunks=[src.subarray(start+8)];
  let count=chunks[0].length;
  const nodeByName=name=>doc.nodes.findIndex(n=>n.name.replaceAll(".","")===name);
  const root=doc.nodes[nodeByName("Rig")], skin=doc.skins[0];
  const extra=(name,parent,fields={})=>{
    const id=doc.nodes.push({name,...fields})-1;
    (parent.children??=[]).push(id);
    return id;
  };
  function accessor(data,type,range=false){
    const size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
    const bytes=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
    const idx=doc.bufferViews.push({buffer:0,byteOffset:count,byteLength:bytes.length})-1;
    chunks.push(bytes);count+=bytes.length;
    if(count%4){chunks.push(Buffer.alloc(4-count%4));count+=4-count%4}
    const acc={bufferView:idx,componentType:data instanceof Float32Array?5126:
      data instanceof Uint8Array?5121:data instanceof Uint16Array?5123:5125,count:data.length/size,type};
    if(range){
      acc.min=Array(size).fill(Infinity);acc.max=Array(size).fill(-Infinity);
      for(let j=0;j<data.length;j++){const k=j%size;acc.min[k]=Math.min(acc.min[k],data[j]);acc.max[k]=Math.max(acc.max[k],data[j])}
    }
    return doc.accessors.push(acc)-1;
  }
  const spawn=await athlete(sex);
  const base=spawn();exercise(base,"pullup",()=>1,true);
  const body=base.scene.getObjectByName(sex==="m"?"Tripo_Man":"Tripo_Woman");
  const target=nodeByName(body.name), mesh=doc.meshes[doc.nodes[target].mesh], prim=mesh.primitives[0];
  // Collapse the compensating group into Chest's neutral translation.
  const spine=doc.nodes[nodeByName("Spine")], chest=nodeByName("Chest");
  spine.children=spine.children.filter(n=>n!==chest);
  let parent=spine;
  for(const name of ["SpineLumbar","SpineTransition","SpineThoracic"]){
    const id=extra(name,parent,{translation:base.scene.getObjectByName(name).position.toArray()});
    parent=doc.nodes[id];
  }
  parent.children=[chest];
  doc.nodes[chest].translation=base.scene.getObjectByName("SpineLumbar").position.toArray();
  for(const s of "LR")extra("Roll"+s,doc.nodes[nodeByName("Forearm"+s)]);
  const joints=body.skeleton.bones.map(b=>nodeByName(b.name));
  if(joints.includes(-1)||skin.joints.some((n,i)=>joints[i]!==n))throw Error("Joint remap");
  skin.joints=joints;
  skin.inverseBindMatrices=accessor(Float32Array.from(body.skeleton.boneInverses.flatMap(m=>m.toArray())),"MAT4");
  const attrs=body.geometry.attributes;
  prim.attributes.JOINTS_0=accessor(attrs.skinIndex.array,"VEC4");
  prim.attributes.WEIGHTS_0=accessor(attrs.skinWeight.array,"VEC4");
  const shapes=body.geometry.morphAttributes.position;
  for(let i=prim.targets.length;i<shapes.length;i++){
    const normal=body.geometry.morphAttributes.normal?.[i];
    prim.targets.push({POSITION:accessor(shapes[i].array,"VEC3",true),...(normal?.array.some(x=>x!==0)?{NORMAL:accessor(normal.array,"VEC3")}:{})});
  }
  mesh.extras.targetNames=Object.keys(body.morphTargetDictionary);
  mesh.weights=shapes.map(()=>0);
  // Movable bar, wall and mat share geometry across clips.
  const props={};
  const setups=clips.map(id=>{
    const asset=spawn(),mix=exercise(asset,id,()=>1,true);
    const exported=asset.scene.getObjectByName(body.name);
    if(exported.geometry.morphAttributes.position.length!==shapes.length ||
       Object.entries(body.morphTargetDictionary).some(([key,i])=>exported.morphTargetDictionary[key]!==i))
      throw Error("Inconsistent shape channels "+sex+" "+id);
    asset.scene.traverse(o=>{
      if(id==="sideleg"&&o.name==="Prop_mat")o.name="Prop_sideMat";
      if(!o.name.startsWith("Prop_")||props[o.name]!=null)return;
      const g=o.geometry;
      const material=doc.materials.push({name:o.name,doubleSided:true,alphaMode:o.material.transparent?"BLEND":"OPAQUE",
        pbrMetallicRoughness:{baseColorFactor:[...o.material.color.toArray(),o.material.opacity],metallicFactor:.1,roughnessFactor:.63}})-1;
      const mesh=doc.meshes.push({name:o.name,primitives:[{material,indices:accessor(g.index.array,"SCALAR"),
        attributes:{POSITION:accessor(g.attributes.position.array,"VEC3",true),NORMAL:accessor(g.attributes.normal.array,"VEC3")}}]})-1;
      props[o.name]=extra(o.name,root,{mesh,scale:[.00001,.00001,.00001]});
    });
    return {id,asset,mix};
  });
  doc.animations=[];
  for(const {id,asset,mix} of setups){
    const frames=mix.duration*fps+1;
    const time=accessor(Float32Array.from({length:frames},(_,i)=>i/fps),"SCALAR",true);
    const clip={name:id,samplers:[],channels:[]};
    const tracks=[];
    function channel(node,path,type,read){tracks.push({node,path,type,read,values:[]})}
    for(const node of joints){
      const key=doc.nodes[node].name.replaceAll(".",""), b=asset.scene.getObjectByName(key);
      channel(node,"rotation","VEC4",()=>b.quaternion.clone().normalize().toArray());
      if(key==="Root")channel(node,"translation","VEC3",()=>b.position.toArray());
      if(key.startsWith("Flexor"))channel(node,"scale","VEC3",()=>b.scale.toArray());
      if(key.startsWith("Load"))channel(node,"scale","VEC3",()=>Array(3).fill(mix.loads.includes(key.slice(-1))?1:.00001));
    }
    channel(target,"weights","SCALAR",()=>asset.scene.getObjectByName(body.name).morphTargetInfluences);
    for(const [name,node] of Object.entries(props)){
      const o=asset.scene.getObjectByName(name);
      channel(node,"scale","VEC3",()=>o?o.scale.toArray():[.00001,.00001,.00001]);
      if(o){
        channel(node,"translation","VEC3",()=>o.position.toArray());
        channel(node,"rotation","VEC4",()=>o.quaternion.toArray());
      }
    }
    for(let frame=0;frame<frames;frame++){
      mix.setTime(frame/fps);
      for(const track of tracks){
        let value=track.read();
        if(track.path==="rotation"&&frame&&value.reduce((sum,v,i)=>sum+v*track.values[track.values.length-4+i],0)<0)value=value.map(x=>-x);
        if(!value.every(Number.isFinite))throw Error("Invalid sample");
        track.values.push(...value);
      }
    }
    for(const {node,path,type,values} of tracks){
      const sampler=clip.samplers.push({input:time,output:accessor(Float32Array.from(values),type),interpolation:"LINEAR"})-1;
      clip.channels.push({sampler,target:{node,path}});
    }
    doc.animations.push(clip);
  }
  doc.buffers[0].byteLength=count;
  doc.asset.generator="OptiGain • Studio • "+fps+" fps";
  const json=Buffer.from(JSON.stringify(doc));
  const pad=Buffer.alloc((4-json.length%4)%4,32);
  const size=json.length+pad.length;
  const u32=x=>{const b=Buffer.alloc(4);b.writeUInt32LE(x);return b};
  const glb=Buffer.concat([Buffer.from("glTF"),u32(2),u32(28+size+count),u32(size),Buffer.from("JSON"),json,pad,u32(count),Buffer.from("BIN\0"),...chunks]);
  writeFileSync(join(out,"OptiGain-"+sex+".glb"),glb);
  console.log(sex,glb.length,joints.length,doc.animations.length,mesh.extras.targetNames.length);
}

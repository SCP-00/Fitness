import "./restore-rigs.mjs";
// Parse the production skin and animation without decoding images in Node.
// Only the in-memory material descriptors are replaced. No GLB is re-written.
import { readFileSync } from "node:fs";
import { GLTFLoader } from "../ui/studio/GLTFLoader.js";
import * as T from "../ui/studio/three.module.js";
export async function athlete(sex){
  const data=readFileSync(new URL('../ui/studio/'+sex+'-detail.glb',import.meta.url));
  const length=data.readUInt32LE(12), doc=JSON.parse(data.subarray(20,20+length));
  doc.materials=doc.materials.map(()=>({}));
  doc.images=[];doc.textures=[];doc.samplers=[];
  data.fill(32,20,20+length);data.write(JSON.stringify(doc),20);
  const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"");
  return ()=>{
    const scene=gltf.scene.clone(true);
    scene.traverse(o=>{
      if(o.isSkinnedMesh){
        const sk=o.skeleton;
        o.bind(new T.Skeleton(sk.bones.map(b=>scene.getObjectByName(b.name)),sk.boneInverses),o.bindMatrix.clone());
      }
    });
    return {scene,animations:gltf.animations}
  }
}
export const at=(scene,key)=>scene.getObjectByName(key).getWorldPosition(new T.Vector3());

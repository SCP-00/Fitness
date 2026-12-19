import { BufferAttribute, MathUtils } from "./three.module.js";

// Bind-space displacements in metres. Keep bone transforms, hand targets and
// segment lengths independent of the cosmetic pose correctives.
export function prepareTissue(mesh) {
  const g = mesh.geometry, {position:p,skinIndex,skinWeight}=g.attributes;
  const names=["Breath","BenchSupport","DeltoidL","DeltoidR","QuadL","QuadR"];
  const start=g.userData.tissueStart ?? g.morphAttributes.position.length;
  names.forEach((name,i)=>{
    mesh.morphTargetDictionary[name]=start+i;
    mesh.morphTargetInfluences[start+i]=0;
  });
  if(g.userData.tissueStart!==undefined)return;
  if(!g.morphTargetsRelative)throw Error("Relative targets required");
  const maps=names.map(name=>{
    const attr=new BufferAttribute(new Float32Array(p.count*3),3);
    attr.name=name;
    g.morphAttributes.position.push(attr);
    if(g.morphAttributes.normal)g.morphAttributes.normal.push(new BufferAttribute(new Float32Array(p.count*3),3));
    return attr;
  });
  const smooth=MathUtils.smoothstep;
  for(let n=0;n<p.count;n++){
    const x=p.getX(n),y=p.getY(n),z=p.getZ(n), side=x>0?0:1;
    let rib=0,head=0,shoulder=0,leg=0;
    for(let j=0;j<4;j++){
      const w=skinWeight.getComponent(n,j);
      if(!w)continue;
      const bone=mesh.skeleton.bones[skinIndex.getComponent(n,j)].name;
      if(/^(Spine|Chest|Clavicle)/.test(bone))rib+=w;
      if(bone==="Head")head+=w;
      if(/^(Clavicle|UpperArm)/.test(bone))shoulder+=w;
      if(bone.startsWith("Thigh"))leg+=w;
    }
    const chest=rib*smooth(y,1.01,1.16)*(1-smooth(y,1.27,1.39));
    maps[0].setXYZ(n,.017*x*chest,0,.005*chest*smooth(z,-.10,.08));
    // Ease the rear hair silhouette onto the cushion without moving the skull.
    maps[1].setZ(n,head*Math.max(0,-.143-z));
    const cap=shoulder*smooth(y,1.17,1.31)*(1-smooth(Math.abs(x),.21,.31));
    maps[2+side].setXYZ(n,.003*Math.sign(x)*cap,.003*cap,0);
    const thigh=leg*smooth(y,.53,.65)*(1-smooth(y,.72,.86));
    maps[4+side].setZ(n,.004*thigh*smooth(z,-.035,.05));
  }
  g.userData.tissueStart=start;
}

export function poseTissue(mesh,side,bench,breath,arm,knee){
  const set=(key,v)=>mesh.morphTargetInfluences[mesh.morphTargetDictionary[key]]=v;
  set("Breath",breath);
  set("BenchSupport",bench && mesh.name==="Tripo_Woman"?1:0);
  set("Deltoid"+side,MathUtils.smoothstep(arm,.25,1.7));
  set("Quad"+side,MathUtils.smoothstep(knee,.25,1.9));
}

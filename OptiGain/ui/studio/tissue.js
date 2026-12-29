import {gripOffsets} from "./gripOffsets.js";
import { BufferAttribute, MathUtils, Vector3 } from "./three.module.js";

// Bind-space displacements in metres. Keep bone transforms, hand targets and
// segment lengths independent of the cosmetic pose correctives.
export function prepareTissue(mesh) {
  const g = mesh.geometry, {position:p,skinIndex,skinWeight}=g.attributes;
  const names=["Breath","BenchSupport","DeltoidL","DeltoidR","QuadL","QuadR","BicepsL","BicepsR","CalfL","CalfR","LatL","LatR","PecL","PecR","TricepsL","TricepsR","HamstringL","HamstringR","GripFitL","GripFitR","ElbowFoldL","ElbowFoldR","KneeFoldL","KneeFoldR","AdductorL","AdductorR"];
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
  // The source ContactR also contains left-hand deltas. Split the
  // combined grip by anatomical side before applying either hand alone.
  const contacts=["ContactL","ContactR"].map(key=>g.morphAttributes.position[mesh.morphTargetDictionary[key]]);
  for(let n=0;n<p.count;n++){
    const map=maps[p.getX(n)>0?18:19];
    const [a,b]=contacts;
    map.setXYZ(n,a.getX(n)+b.getX(n),a.getY(n)+b.getY(n),a.getZ(n)+b.getZ(n));
  }
  for(const [side,offsets] of Object.entries(gripOffsets[mesh.name])){
    const map=maps[side==="L"?18:19];
    for(let i=0;i<offsets.length;i+=4){
      const [k,x,y,z]=offsets.slice(i,i+4);
      map.setXYZ(k,map.getX(k)+x/1e6,map.getY(k)+y/1e6,map.getZ(k)+z/1e6);
    }
  }
  const smooth=MathUtils.smoothstep;
  // Derive the profile in each skin's rest frame. One model binds in an
  // A-pose, the other in a T-pose. World height is not a muscle coordinate.
  const joint=name=>new Vector3().setFromMatrixPosition(
    mesh.skeleton.boneInverses[mesh.skeleton.bones.findIndex(b=>b.name===name)].clone().invert());
  // Blend the proximal inseam across both hips to avoid a discontinuity
  // where the imported weights jumped from one thigh to the other.
  // Keep the original dominant region for independent regression checks.
  const bones=mesh.skeleton.bones;
  g.userData.inseamRegion={};
  for(let n=0;n<p.count;n++){
    const x=Math.abs(p.getX(n)), y=p.getY(n);
    if(x>=.05||y<.73||y>.94)continue;
    const name=bones[skinIndex.getX(n)].name;
    if(!/^Thigh[LR]$/.test(name)||skinWeight.getW(n)>0||skinWeight.getX(n)<.5)continue;
    const other=bones.findIndex(b=>b.name===(name==="ThighL"?"ThighR":"ThighL"));
    if([1,2].some(i=>skinIndex.getComponent(n,i)===other))continue;
    const alpha=.5*(1-smooth(x,0,.05))*smooth(y,.73,.80)*(1-smooth(y,.88,.94));
    const w=skinWeight.getX(n);
    g.userData.inseamRegion[n]=name;
    skinWeight.setX(n,w*(1-alpha));
    skinIndex.setW(n,other);
    skinWeight.setW(n,w*alpha);
  }
  skinIndex.needsUpdate=skinWeight.needsUpdate=true;
  const zones=["L","R"].map(side=>{
    function span(start,end){
      const origin=joint(start+side), axis=joint(end+side).sub(origin);
      return {origin,axis,inv:1/axis.lengthSq()};
    }
    return {arm:span("UpperArm","Forearm"),calf:span("Shin","Shoe"),thigh:span("Thigh","Shin"),width:joint("UpperArm"+side).x};
  });
  const radial=new Vector3();
  function belly(n,map,span,weight,front,amplitude){
    if(weight<.001)return;
    radial.fromBufferAttribute(p,n).sub(span.origin);
    const t=radial.dot(span.axis)*span.inv;
    if(t<=.10||t>=.90)return;
    radial.addScaledVector(span.axis,-t).normalize();
    const envelope=smooth(t,.10,.43)*(1-smooth(t,.49,.90));
    // Fade before the tendons and gently taper the flanks.
    const d=weight*envelope*amplitude*smooth(front*radial.z,-.28,.79);
    map.setXYZ(n,d*radial.x,d*radial.y,d*radial.z);
  }
  // Flexion displaces the inner distal belly into the flanks. Use the
  // bind-axis projection to leave the elbow/knee and insertion untouched.
  function fold(n,map,span,weight,front,amplitude){
    if(weight<.001)return;
    radial.fromBufferAttribute(p,n).sub(span.origin);
    const t=radial.dot(span.axis)*span.inv;
    if(t<=.52||t>=.98)return;
    radial.addScaledVector(span.axis,-t).normalize();
    const envelope=smooth(t,.52,.79)*(1-smooth(t,.80,.98));
    const facing=front*radial.z;
    const shift=amplitude*weight*envelope*
      (.45*(1-smooth(Math.abs(facing),.1,.7))-smooth(facing,.2,.88));
    map.setXYZ(n,radial.x*shift,radial.y*shift,radial.z*shift);
  }
  for(let n=0;n<p.count;n++){
    const x=p.getX(n),y=p.getY(n),z=p.getZ(n), side=x>0?0:1;
    let rib=0,head=0,shoulder=0,medial=0,leg=0,arm=0,calf=0;
    for(let j=0;j<4;j++){
      const w=skinWeight.getComponent(n,j);
      if(!w)continue;
      const bone=mesh.skeleton.bones[skinIndex.getComponent(n,j)].name;
      if(/^(Spine|Chest|Clavicle)/.test(bone))rib+=w;
      if(bone==="Head")head+=w;
      if(/^(Clavicle|UpperArm)/.test(bone))shoulder+=w;
      if(/^(UpperArm|Flexor)/.test(bone))arm+=w;
      if(bone.startsWith("Shin"))calf+=w;
      if(bone.startsWith("Thigh")){
        leg+=w;
        medial+=bone.endsWith("L")?w:-w;
      }
    }
    const zone=zones[side];
    // Blend across the inseam with the same weights as the skin.
    const inner=medial*(1-smooth(Math.abs(x),.025,.093))*smooth(y,.48,.72);
    maps[inner>0?24:25].setX(n,.012*inner);
    fold(n,maps[20+side],zone.arm,arm,1,.003);
    fold(n,maps[22+side],zone.thigh,leg,-1,.004);
    belly(n,maps[6+side],zone.arm,arm,1,.005);
    belly(n,maps[8+side],zone.calf,calf,-1,.004);
    belly(n,maps[14+side],zone.arm,arm,-1,.003);
    belly(n,maps[16+side],zone.thigh,leg,-1,.003);
    const lateral=Math.abs(x/zone.width), shell=rib*smooth(y,.99,1.13)*(1-smooth(y,1.22,1.315));
    const lat=shell*smooth(lateral,.27,.75)*(1-smooth(lateral,.95,1.3))*(1-smooth(z,-.055,.04));
    maps[10+side].setXYZ(n,.003*Math.sign(x)*lat,0,-.0015*lat);
    const pec=shell*smooth(y,1.11,1.19)*smooth(lateral,.05,.34)*(1-smooth(lateral,.68,1))*smooth(z,.03,.105);
    maps[12+side].setXYZ(n,-.001*Math.sign(x)*pec,0,.003*pec);
    const chest=rib*smooth(y,1.01,1.16)*(1-smooth(y,1.27,1.39));
    maps[0].setXYZ(n,.017*x*chest,0,.005*chest*smooth(z,-.10,.08));
    // Ease the rear hair silhouette onto the cushion without moving the skull.
    maps[1].setZ(n,head*Math.max(0,-.143-z));
    const cap=shoulder*smooth(y,1.17,1.31)*(1-smooth(Math.abs(x),.21,.31));
    maps[2+side].setXYZ(n,.003*Math.sign(x)*cap,.003*cap,0);
    const thigh=leg*smooth(y,.53,.65)*(1-smooth(y,.72,.86));
    maps[4+side].setZ(n,.004*thigh*smooth(z,-.035,.05));
  }
  // Update lighting with each corrective. Accumulate area-weighted face
  // normals in rest and displaced position, preserving authored split normals.
  if(g.morphAttributes.normal){
    const temp=new Float32Array(3*p.count),tri=g.index.array;
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),d=new Vector3();
    function field(map){
      temp.fill(0);
      for(let t=0;t<tri.length;t+=3){
        const i=tri[t],j=tri[t+1],k=tri[t+2];
        a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,j);c.fromBufferAttribute(p,k);
        if(map){a.add(d.fromBufferAttribute(map,i));b.add(d.fromBufferAttribute(map,j));c.add(d.fromBufferAttribute(map,k))}
        b.sub(a).cross(c.sub(a));
        for(let o=t;o<t+3;o++){
          const x=3*tri[o];temp[x]+=b.x;temp[x+1]+=b.y;temp[x+2]+=b.z;
        }
      }
    }
    field(null);const base=temp.slice();
    maps.forEach((map,index)=>{
      field(map);const out=g.morphAttributes.normal[start+index];
      for(let i=0;i<p.count;i++){
        a.fromArray(base,3*i).normalize();b.fromArray(temp,3*i).normalize();
        if(a.dot(b)<.6)continue;
        b.sub(a);out.setXYZ(i,b.x,b.y,b.z);
      }
    });
  }
  g.userData.tissueStart=start;
}

export function poseTissue(mesh,side,bench,breath,arm,knee,elbow,plantar,pull,press,grip,legCurl){
  const set=(key,v)=>mesh.morphTargetInfluences[mesh.morphTargetDictionary[key]]=v;
  const flex=MathUtils.smoothstep(elbow,.10,2.2);
  set("ElbowFold"+side,MathUtils.smoothstep(elbow,1.18,2.4));
  set("KneeFold"+side,MathUtils.smoothstep(Math.max(knee,legCurl),.85,2.05));
  set("Biceps"+side,flex);
  set("Triceps"+side,press?1-flex:0);
  set("Hamstring"+side,MathUtils.smoothstep(legCurl,.12,1.5));
  set("GripFit"+side,grip?1:0);
  set("Calf"+side,MathUtils.smoothstep(plantar,.01,.38));
  set("Lat"+side,pull?flex:0);
  set("Pec"+side,press?1-flex:0);
  set("Breath",breath);
  set("BenchSupport",bench && mesh.name==="Tripo_Woman"?1:0);
  set("Deltoid"+side,MathUtils.smoothstep(arm,.25,1.7));
  set("Quad"+side,MathUtils.smoothstep(knee,.25,1.9));
}

import * as T from "./three.module.js";

// Secondary skin only. Never reparent a hand, a finger, or a joint used by IK.
// A helper at the elbow opposes some of the wrist roll near the elbow and
// fades to zero at the wrist. Share the derived buffer, never its skeleton.
const variants=new WeakMap();
export function addForearmRoll(scene,meshes){
  const drivers=[];
  for(const mesh of meshes){
    const original=mesh.geometry, skin=mesh.skeleton;
    if(skin.bones.some(b=>b.name==="RollL"))continue;
    const bones=[...skin.bones], inverses=[...skin.boneInverses];
    let geo=variants.get(original);
    const create=!geo;
    if(create)geo=original.clone();
    for(const side of ["L","R"]){
      const source=skin.bones.findIndex(b=>b.name==="Forearm"+side);
      const wrist=skin.bones.findIndex(b=>b.name==="Hand"+side);
      if(source<0||wrist<0)throw Error("Incomplete forearm");
      const parent=bones[source], helper=new T.Bone();
      helper.name="Roll"+side;
      parent.add(helper);
      const index=bones.push(helper)-1;
      inverses.push(inverses[source].clone());
      const axis=bones[wrist].position.clone().normalize();
      const neutral=parent.quaternion.clone();
      // Extract only local axial twist. sin(theta) is continuous at +/- pi,
      // unlike an unwrapped Euler angle on the overhead branch.
      drivers.push(()=>{
        const diff=neutral.clone().invert().multiply(parent.quaternion);
        const q=diff.x*axis.x+diff.y*axis.y+diff.z*axis.z;
        const roll=2*q*diff.w/Math.max(.15,q*q+diff.w*diff.w);
        helper.quaternion.setFromAxisAngle(axis,-.72*roll);
      });
      if(!create)continue;
      const {position,skinIndex:idx,skinWeight:w}=geo.attributes;
      const origin=new T.Vector3().setFromMatrixPosition(inverses[source].clone().invert());
      const arm=new T.Vector3().setFromMatrixPosition(inverses[wrist].clone().invert()).sub(origin);
      const v=new T.Vector3();
      for(let n=0;n<position.count;n++){
        let slot=-1, empty=-1;
        for(let j=0;j<4;j++){
          if(!w.getComponent(n,j))empty=j;
          else if(idx.getComponent(n,j)===source)slot=j;
        }
        if(slot<0||empty<0)continue;
        const along=v.fromBufferAttribute(position,n).applyMatrix4(mesh.bindMatrix).sub(origin).dot(arm)/arm.lengthSq();
        const fraction=.82*(1-T.MathUtils.smoothstep(along,.05,.94));
        if(!fraction)continue;
        const weight=w.getComponent(n,slot);
        idx.setComponent(n,empty,index);
        w.setComponent(n,empty,weight*fraction);
        w.setComponent(n,slot,weight*(1-fraction));
      }
    }
    if(create)variants.set(original,geo);
    mesh.geometry=geo;
    mesh.skeleton=new T.Skeleton(bones,inverses);
  }
  return ()=>drivers.forEach(fn=>fn());
}

// A fixed shaft is a world-space constraint. Solve for the highest reachable
// starting grip for this athlete. Account for the palm offset and the projected
// length of the upper arm in the plane through the grip.
export function barSetup(dims,rest,scapular=false){
  const delta=rest.UpperArmL.p.clone().sub(rest.ClavicleL.p);
  const origin=rest.ClavicleL.p.clone().sub(rest.Pelvis.p);
  const shoulderAt=a=>delta.clone().applyAxisAngle(new T.Vector3(0,0,1),a).add(origin);
  const raised=.25, low=shoulderAt(raised);
  const x=low.x+(scapular?.003:.026), z=.146, palm=Math.hypot(dims.c+dims.reach,dims.pad);
  function drop(a){
    const p=shoulderAt(a);
    const projected=Math.sqrt(dims.a**2-(x-p.x)**2);
    const reach=projected+palm-.0016;
    return p.y+Math.sqrt(reach**2-(z-p.z)**2);
  }
  const y=1.04+drop(raised);
  const rise=y-1.04-origin.y-.026;
  return {x,y,z,rise,raised,drop};
}

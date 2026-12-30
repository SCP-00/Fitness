// Continuous vertex/face crossings for two linearly interpolated triangle soups.
// Ignore tangency, surfaces that stay coplanar and shared feature boundaries.
import {Box3,Triangle,Vector3} from "../OptiGain/ui/studio/three.module.js";
const a=new Vector3(),b=new Vector3(),c=new Vector3(),p=new Vector3(),tri=new Triangle();
const bary=new Vector3();
function volume(t,point,face){
  p.lerpVectors(point.start,point.end,t);
  tri.a.lerpVectors(face[0].start,face[0].end,t);
  tri.b.lerpVectors(face[1].start,face[1].end,t);
  tri.c.lerpVectors(face[2].start,face[2].end,t);
  return a.subVectors(tri.b,tri.a).cross(b.subVectors(tri.c,tri.a)).dot(c.subVectors(p,tri.a));
}
export function crossing(point,face){
  // The signed tetrahedron volume is cubic in time. Split at the derivative
  // roots to catch an exit and re-entry even when the endpoint signs agree.
  const start=volume(0,point,face),end=volume(1,point,face);
  const x=volume(1/3,point,face),y=volume(2/3,point,face);
  const u=4.5*(end-3*y+3*x-start),v=4.5*(y-2*x+start)-u,w=end-start-u-v;
  if(![start,end,u,v,w].every(Number.isFinite))throw Error("Non-finite orientation");
  const cuts=[0,1], add=t=>{if(t>0&&t<1)cuts.push(t)};
  const disc=v*v-3*u*w;
  if(Math.abs(u)<1e-18){
    if(Math.abs(v)>1e-18)add(-w/(2*v));
  } else if(disc>0){
    const q=-v-Math.sign(v||1)*Math.sqrt(disc);
    add(q/(3*u));add(w/q);
  }
  cuts.sort((l,r)=>l-r);
  for(let i=1;i<cuts.length;i++){
    let l=cuts[i-1],r=cuts[i];
    const vl=volume(l,point,face),vr=volume(r,point,face);
    if(vl*vr>=0)continue;
    for(let k=0;k<34;k++){
      const mid=(l+r)/2;
      if(volume(mid,point,face)*vl>0)l=mid;else r=mid;
    }
    const t=(l+r)/2;
    volume(t,point,face);
    if(tri.getBarycoord(p,bary)&&Math.min(bary.x,bary.y,bary.z)>1e-6)return t;
  }
  return null;
}

function hierarchy(faces){
  const box=new Box3();
  if(faces.length<=8)return {box,faces};
  for(const f of faces)for(const pt of f)box.expandByPoint(pt.start);
  const span=box.getSize(new Vector3());
  const axis=span.x>span.y&&span.x>span.z?"x":span.y>span.z?"y":"z";
  faces.sort((x,y)=>x[0].start[axis]-y[0].start[axis]);
  const n=faces.length>>1;
  return {box,left:hierarchy(faces.slice(0,n)),right:hierarchy(faces.slice(n))};
}
function refit(node){
  node.box.makeEmpty();
  if(node.faces){
    for(const f of node.faces){
      f.box.makeEmpty();
      for(const v of f)f.box.union(v.box);
      node.box.union(f.box);
    }
  }else node.box.union(refit(node.left)).union(refit(node.right));
  return node.box;
}
function query(v,node){
  if(!v.box.intersectsBox(node.box))return null;
  if(!node.faces)return query(v,node.left)??query(v,node.right);
  for(const f of node.faces){
    if(!v.box.intersectsBox(f.box))continue;
    const t=crossing(v,f);
    if(t!==null)return {vertex:v.index,face:f.index,t};
  }
  return null;
}
export function tracker(mesh){
  const {skinWeight:w,skinIndex:idx,position}=mesh.geometry.attributes;
  const verts=[[],[]],faces=[[],[]],points=[];
  for(let i=0;i<position.count;i++){
    let k=0;
    for(let j=1;j<4;j++)if(w.getComponent(i,j)>w.getComponent(i,k))k=j;
    const name=mesh.geometry.userData.inseamRegion?.[i]??mesh.skeleton.bones[idx.getComponent(i,k)].name;
    const g=/^(Hand|Thumb|Index|Middle|Ring|Little|Roll|Forearm)/.test(name)?0:
      /^(Chest|Spine|Pelvis|Thigh|Shin|Knee)/.test(name)?1:-1;
    if(g<0)continue;
    const start=new Vector3().fromBufferAttribute(position,i);
    points[i]={start,end:start.clone(),index:i,g,box:new Box3()};
    verts[g].push(points[i]);
  }
  const indices=mesh.geometry.index.array;
  for(let j=0;j<indices.length;j+=3){
    const f=[points[indices[j]],points[indices[j+1]],points[indices[j+2]]];
    if(!f[0]||f[1]?.g!==f[0].g||f[2]?.g!==f[0].g)continue;
    f.box=new Box3();f.index=j/3;faces[f[0].g].push(f);
  }
  if(faces.some(list=>!list.length))throw Error("Empty region");
  const trees=faces.map(hierarchy);
  return (m,first)=>{
    for(const list of verts)for(const v of list){
      v.start.copy(v.end);
      m.getVertexPosition(v.index,v.end);
      v.box.makeEmpty().expandByPoint(v.start).expandByPoint(v.end);
    }
    if(first)return null;
    for(const t of trees)refit(t);
    for(const list of verts)for(const v of list){
      const result=query(v,trees[1-v.g]);
      if(result)return result;
    }
    return null;
  };
}

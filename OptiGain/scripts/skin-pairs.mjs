// Narrow phase: proper edge/triangle crossings on the deformed indexed mesh.
// Coplanar contact and shared boundaries do not count as penetration.
import {Ray,Vector3,Box3} from "../ui/studio/three.module.js";
const ray=new Ray(),hit=new Vector3();
function cuts(a,b,c,d,e){
  ray.origin.copy(a);ray.direction.subVectors(b,a);
  if(!ray.intersectTriangle(c,d,e,false,hit))return false;
  const t=hit.sub(a).dot(ray.direction)/ray.direction.lengthSq();
  return t>1e-6&&t<1-1e-6;
}
export function crosses([a,b,c],[d,e,f]){
 return cuts(a,b,d,e,f)||cuts(b,c,d,e,f)||cuts(c,a,d,e,f)||
        cuts(d,e,a,b,c)||cuts(e,f,a,b,c)||cuts(f,d,a,b,c);
}
function tree(list){
 const box=new Box3();
 for(const face of list)for(const p of face)box.expandByPoint(p);
 if(list.length<=6)return {list,box};
 const span=box.getSize(new Vector3());
 const axis=span.x>span.y&&span.x>span.z?"x":span.y>span.z?"y":"z";
 list.sort((a,b)=>a[0][axis]-b[0][axis]);
 const i=list.length>>1;
 return {box,left:tree(list.slice(0,i)),right:tree(list.slice(i))};
}
function refit(node){
 node.box.makeEmpty();
 if(node.list){
   for(const face of node.list)for(const p of face)node.box.expandByPoint(p);
 }else node.box.union(refit(node.left)).union(refit(node.right));
 return node.box;
}
function count(a,b){
 if(!a.box.intersectsBox(b.box))return 0;
 if(!a.list)return count(a.left,b)+count(a.right,b);
 if(!b.list)return count(a,b.left)+count(a,b.right);
 let n=0;
 for(const x of a.list)for(const y of b.list)if(crosses(x,y))n++;
 return n;
}
export function skinPairs(mesh){
 const {skinWeight:w,skinIndex:idx,position:p}=mesh.geometry.attributes;
 const labels=mesh.skeleton.bones.map(b=>b.name);
 const points=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i));
 const regions=points.map((_,i)=>{
   let slot=0;
   for(let k=1;k<4;k++)if(w.getComponent(i,k)>w.getComponent(i,slot))slot=k;
   const bone=mesh.geometry.userData.inseamRegion?.[i]??labels[idx.getComponent(i,slot)],s=bone.slice(-1);
   if(/^(Thumb|Hand|Index|Middle|Little|Ring)/.test(bone))return "hand"+s;
   if(/^(Forearm|Roll)/.test(bone))return "fore"+s;
   if(/^(UpperArm|Flexor|Elbow)/.test(bone))return "arm"+s;
   if(/^(Thigh|Shin|Knee)/.test(bone))return "leg"+s;
   if(/^(Pelvis|Spine|Chest)/.test(bone))return "trunk";
 });
 const groups={},tri=mesh.geometry.index.array;
 for(let j=0;j<tri.length;j+=3){
   const a=tri[j],b=tri[j+1],c=tri[j+2],r=regions[a];
   if(r&&regions[b]===r&&regions[c]===r)(groups[r]??=[]).push([points[a],points[b],points[c]]);
 }
 const nodes=Object.fromEntries(Object.entries(groups).map(([k,g])=>[k,tree(g)]));
 const pairs=[];
 for(const a of Object.keys(nodes))for(const b of Object.keys(nodes)){
   if(a>=b)continue;
   if(b==="trunk"&&/^(arm|leg)/.test(a))continue;
   if(a.at(-1)===b.at(-1)&&!a.startsWith("leg")&&!b.startsWith("leg"))continue;
   pairs.push([a,b]);
 }
 return m=>{
   for(let j=0;j<points.length;j++)if(regions[j])m.getVertexPosition(j,points[j]);
   for(const t of Object.values(nodes))refit(t);
   const counts={};
   for(const [a,b] of pairs){
     const n=count(nodes[a],nodes[b]);
     if(n)counts[a+"-"+b]=n;
   }
   return counts;
 };
}

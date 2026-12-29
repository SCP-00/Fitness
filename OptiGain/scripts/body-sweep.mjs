// Minimum clearance between two spheres moving linearly over one frame.
export function sweep(a,b,c,d,r){
 const x=a.x-c.x,y=a.y-c.y,z=a.z-c.z;
 const u=b.x-d.x-x,v=b.y-d.y-y,w=b.z-d.z-z;
 const speed=u*u+v*v+w*w;
 const t=speed?Math.max(0,Math.min(1,-(x*u+y*v+z*w)/speed)):0;
 return {t,gap:Math.sqrt((x+u*t)**2+(y+v*t)**2+(z+w*t)**2)-r};
}

// Interior probes in metres, scaled to each rig. Exclude adjacent joints.
export function probes(scene){
 const bones={};
 scene.traverse(o=>{if(o.isBone)bones[o.name]=o});
 const pos=k=>bones[k].position.clone().setFromMatrixPosition(bones[k].matrixWorld);
 const scale=pos("ThighL").distanceTo(pos("ShinL"))/.43;
 const fields=[];
 function line(group,from,to,radius,steps){
   for(const t of steps)fields.push({group,r:radius*scale,point:()=>pos(from).lerp(pos(to),t)});
 }
 for(const side of "LR"){
   line("palm"+side,"Hand"+side,"Middle1"+side,.023,[.25,.65]);
   line("fore"+side,"Forearm"+side,"Hand"+side,.026,[.12,.31,.50,.69,.86]);
   line("arm"+side,"UpperArm"+side,"Forearm"+side,.032,[.32,.51,.70,.89]);
   line("thigh"+side,"Thigh"+side,"Shin"+side,.047,[.17,.36,.55,.74,.90]);
   line("shin"+side,"Shin"+side,"Shoe"+side,.029,[.12,.27,.42,.57,.72,.87]);
 }
 line("torso","Pelvis","Chest",.083,[.04,.32,.6,.88]);
 line("torso","Chest","Neck",.082,[.15,.45]);
 const pairs=[];
 const region=g=>g==="torso"?"torso":(/thigh|shin/.test(g)?"leg":"arm")+g.slice(-1);
 for(let i=0;i<fields.length;i++)for(let j=0;j<i;j++){
   const a=fields[i],b=fields[j];
   if(region(a.group)===region(b.group))continue;
   if(a.group==="torso"&&/^thigh/.test(b.group))continue;
   pairs.push([i,j,a.r+b.r,a.group+"-"+b.group]);
 }
 return {pairs,capture:()=>fields.map(f=>f.point())};
}

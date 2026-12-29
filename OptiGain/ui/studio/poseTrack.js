const indices={elbow:[11,13,15],knee:[23,25,27],hip:[11,23,25],ankle:[25,27,31],shoulder:[23,11,13]};
export function validatePose(track,hash,video){
  if(track?.format!=="OptiGainPose1"||track.sha256!==hash)throw Error("La trayectoria no corresponde a este vídeo.");
  const {width,height,frames}=track;
  if(![width,height].every(v=>Number.isInteger(v)&&v>0&&v<=16384)||
    Math.abs(width/height-video.videoWidth/video.videoHeight)>.01||
    !Array.isArray(frames)||frames.length<3||frames.length>6400)throw Error("Dimensiones o duración incompatibles.");
  let last=-1;
  for(const row of frames){
    if(!Array.isArray(row)||row.length!==2)throw Error("Fotograma no válido.");
    const [ms,p]=row;
    if(!Number.isInteger(ms)||ms<=last||ms>video.duration*1000+100)throw Error("Tiempos incompatibles.");
    last=ms;
    if(p!==null&&(!Array.isArray(p)||p.length!==33||!p.every(q=>Array.isArray(q)&&q.length===3&&q.every(Number.isFinite)&&q[2]>=0&&q[2]<=1)))
      throw Error("Coordenadas no válidas.");
  }
  return frames;
}
export async function importTrack(file,source,video){
  if(file.size>12*1024**2||source.size>256*1024**2)throw Error("Usa un vídeo de hasta 256 MiB y una trayectoria de hasta 12 MiB.");
  const bytes=await crypto.subtle.digest("SHA-256",await source.arrayBuffer());
  const hash=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,"0")).join("");
  return validatePose(JSON.parse(await file.text()),hash,video);
}
export function poseAt(frames,seconds,joint,side,w,h){
  const t=seconds*1000;
  let lo=0,hi=frames.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(frames[mid][0]<t)lo=mid+1;else hi=mid}
  if(lo>0&&(lo===frames.length||t-frames[lo-1][0]<frames[lo][0]-t))lo--;
  const [stamp,p]=frames[lo];
  if(!p||Math.abs(t-stamp)>65)return [];
  const trio=indices[joint].map(i=>p[i+(side==="R"?1:0)]);
  if(trio.some(([x,y,c])=>x<0||x>1||y<0||y>1||c<.7))return [];
  return trio.map(([x,y])=>[x*w,y*h]);
}

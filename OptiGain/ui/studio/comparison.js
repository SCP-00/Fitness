// Local reference only. Three manually identified landmarks can follow a
// textured patch in nearby frames. Reject flat, ambiguous or large jumps.
export function follow(before,after,w,h,point){
  const [x,y]=point.map(Math.round),r=5;
  const inside=(u,v)=>u>=r&&v>=r&&u<w-r&&v<h-r;
  if(!inside(x,y))return null;
  let sum=0,sq=0;
  for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
    const value=before[(y+j)*w+x+i];sum+=value;sq+=value*value;
  }
  if(sq/121-(sum/121)**2<100)return null;
  const scores=[];
  for(let b=-9;b<=9;b++)for(let a=-9;a<=9;a++){
    if(!inside(x+a,y+b))continue;
    let d=0;
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      const k=(y+j)*w+x+i;
      d+=Math.abs(before[k]-after[k+b*w+a]);
    }
    scores.push([d/121,x+a,y+b]);
  }
  scores.sort((a,b)=>a[0]-b[0]);
  const [error,u,v]=scores[0];
  if(error>19||Math.max(Math.abs(x-u),Math.abs(y-v))>=9||
    scores.some(([e,i,j])=>e<error+3&&Math.hypot(i-u,j-v)>3))return null;
  return [u,v];
}
export function angle([a,b,c]){
  const u=a[0]-b[0],v=a[1]-b[1],x=c[0]-b[0],y=c[1]-b[1];
  if(Math.min(Math.hypot(u,v),Math.hypot(x,y))<6)return null;
  return Math.atan2(Math.abs(u*y-v*x),u*x+v*y)*180/Math.PI;
}
export function comparison(host,pause){
  host.innerHTML=`<summary>Comparar mi vídeo</summary>
  <p>Elige un vídeo local. Marca el inicio y el final de una repetición. Usa el control de posición 3D para revisar ambas imágenes.</p>
  <input aria-label="Vídeo local" type="file" accept="video/*" style="max-width:100%">
  <video muted playsinline preload="auto" hidden></video>
  <div hidden><canvas style="width:100%;max-height:none;display:block;cursor:crosshair" aria-label="Marca tres puntos"></canvas>
  <input type="range" style="width:100%" min="0" step=".001" value="0" aria-label="Tiempo del vídeo">
  <div class="studio-line"><button type="button">Inicio aquí</button><button type="button">Fin aquí</button><button type="button">Borrar puntos</button></div>
  <small>Marca tres puntos en orden, por ejemplo hombro, codo y muñeca. El ángulo plano depende de la cámara. Comprueba las marcas al avanzar.</small>
  </div><output style="display:block" aria-live="polite"></output><button type="button" hidden>Quitar vídeo</button>`;
  const [file,slider]=host.querySelectorAll("input"),[start,end,clear,remove]=host.querySelectorAll("button");
  const video=host.querySelector("video"),canvas=host.querySelector("canvas"),status=host.querySelector("output");
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  let url,lo=0,hi=0,points=[],previous,stamp=0,requested=null,manual=false;
  function reset(){
    if(url)URL.revokeObjectURL(url);
    url=null;video.removeAttribute("src");video.load();file.value="";
    points=[];previous=null;requested=null;lo=hi=0;manual=false;
    canvas.parentNode.hidden=remove.hidden=true;status.textContent="";
    ctx.clearRect(0,0,canvas.width,canvas.height);
  }
  function draw(){
    const {width:w,height:h}=canvas;
    ctx.drawImage(video,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h).data;
    const gray=new Uint8Array(w*h);
    for(let i=0;i<gray.length;i++)gray[i]=data[4*i+1];
    let lost=false;
    if(points.length&&previous&&stamp!==video.currentTime){
      const moved=points.map(p=>follow(previous,gray,w,h,p));
      if(Math.abs(video.currentTime-stamp)>.16||moved.includes(null)){points=[];lost=true}
      else points=moved;
    }
    stamp=video.currentTime;previous=gray;slider.value=String(stamp);
    ctx.strokeStyle="#caff52";ctx.lineWidth=2;ctx.beginPath();
    for(const [x,y] of points)ctx.lineTo(x,y);
    ctx.stroke();
    for(const [x,y] of points){ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.fillStyle="#caff52";ctx.fill();ctx.strokeStyle="#172420";ctx.stroke()}
    const a=points.length===3?angle(points):null;
    status.textContent=stamp.toFixed(2)+" s · "+lo.toFixed(2)+" – "+hi.toFixed(2)+" s · "+
      (lost?"Seguimiento incierto. Marca de nuevo.":a===null?points.length+"/3 puntos":Math.round(a)+"° en 2D");
  }
  function seek(t){
    if(video.seeking){requested=t;return}
    requested=null;
    if(Math.abs(video.currentTime-t)>.001)video.currentTime=t;
  }
  video.onseeked=()=>{
    if(!url)return;
    draw();
    if(requested!==null)seek(requested);
  };
  video.onloadeddata=()=>{
    if(!url||!isFinite(video.duration)||video.duration<=0)return;
    hi=video.duration;slider.max=String(hi);
    const scale=480/Math.max(video.videoWidth,video.videoHeight);
    canvas.width=Math.max(1,Math.round(video.videoWidth*scale));canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
    canvas.parentNode.hidden=false;draw();
  };
  video.onerror=()=>{if(url)status.textContent="Formato no compatible. Prueba otro vídeo."};
  file.onchange=()=>{
    const f=file.files[0];if(!f)return;
    pause();reset();manual=true;remove.hidden=false;
    url=URL.createObjectURL(f);video.src=url;video.load();
  };
  slider.oninput=()=>{pause();manual=true;seek(+slider.value)};
  start.onclick=()=>{if(stamp+.2<=hi){lo=stamp;draw()}else status.textContent="Marca primero un final posterior."};
  end.onclick=()=>{if(stamp>=lo+.2){hi=stamp;draw()}else status.textContent="Elige un intervalo de al menos 0,2 s."};
  clear.onclick=()=>{points=[];draw()};
  remove.onclick=reset;
  canvas.onclick=e=>{
    if(video.seeking)return;
    pause();const b=canvas.getBoundingClientRect();
    if(points.length===3)points=[];
    points.push([(e.clientX-b.left)*canvas.width/b.width,(e.clientY-b.top)*canvas.height/b.height]);draw();
  };
  return {reset, sync:f=>{if(url&&hi&&!manual&&host.open)seek(lo+(hi-lo)*f)},link:()=>{manual=false}};
}

import {describeCycles,footPitch} from "./cycles.js";
import {importTrack,poseAt} from "./poseTrack.js";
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
export const joints={
 elbow:["UpperArm","Forearm","Hand"],
 knee:["Thigh","Shin","Shoe"],
 hip:["UpperArm","Thigh","Shin"],
 ankle:["Shin","Shoe","Toe"],
 shoulder:["Thigh","UpperArm","Forearm"]
};
// Use the same camera as the viewer, not the unprojected 3D joint angle.
export function compareAngles(user,rig){
  if(user.length!==3||!rig||rig.length!==3)return null;
  const lengths=p=>[0,2].map(i=>Math.hypot(p[i][0]-p[1][0],p[i][1]-p[1][1]));
  const [a,b]=lengths(user),[c,d]=lengths(rig);
  if(![a,b,c,d].every(Number.isFinite)||Math.min(a,b,c,d)<18)return null;
  const measured=angle(user),reference=angle(rig);
  return {measured,reference,diff:measured-reference,ratio:(a/b)/(c/d)};
}
export function phaseAt(value,turn,modelTurn){
  if(!(turn>0&&turn<1))return value;
  return value<=turn?value*modelTurn/turn:modelTurn+(value-turn)*(1-modelTurn)/(1-turn);
}
export function comparison(host,pause,move){

  host.innerHTML=`<summary>Comparar mi vídeo</summary>
  <p data-help>Elige un vídeo local. Marca el inicio y el final de una repetición. Usa el control de posición 3D para revisar ambas imágenes.</p>
  <div class="studio-line"><select aria-label="Articulación">
    <option value="elbow">Codo</option><option value="knee">Rodilla</option><option value="hip">Cadera</option>
    <option value="ankle">Tobillo</option><option value="shoulder">Hombro</option></select>
    <select aria-label="Lado del modelo"><option value="R">Derecho</option><option value="L">Izquierdo</option></select></div>
  <p data-order></p>
  <label class="local-clip"><span>Elegir vídeo local</span><input aria-label="Vídeo local" type="file" accept="video/*"></label>
  <video muted playsinline preload="auto" hidden></video>
  <div hidden><canvas style="width:100%;max-height:none;display:block;cursor:crosshair" aria-label="Marca tres puntos"></canvas>
  <input type="range" style="width:100%" min="0" step=".001" value="0" aria-label="Tiempo del vídeo">
  <div class="studio-line"><button type="button">Inicio aquí</button><button type="button">Fin aquí</button><button type="button">Borrar puntos</button></div>
  <details data-auto><summary>Detección de postura · MediaPipe</summary>
  <small>Procesa el mismo vídeo con Analizar.cmd y abre el archivo .pose.json. Los puntos se estiman en tu equipo. Si hay dudas, usa el modo manual.</small>
  <label class="local-clip">Cargar trayectoria<input type="file" accept=".json" data-track></label>
  <button type="button" data-disable hidden>Volver a marcar a mano</button>
  <div data-foot hidden><label><input type="checkbox" data-pitch> Buscar ciclos por inclinación del pie</label>
  <p>Para gemelos, graba de perfil con cámara fija y el pie entero visible. La lista usa el pie respecto a la horizontal. El dibujo sigue mostrando el ángulo de la rodilla al antepié con centro en el tobillo.</p></div>
  <small data-info role="status"></small><div data-cycles></div></details>
  <button type="button" data-turn>Marcar cambio de dirección</button>
  <small>Iguala la perspectiva girando el modelo. Marca tres puntos sobre el vídeo y revisa su posición. El contorno celeste representa al modelo a escala, alineado con el primer segmento.</small>
  <div data-result style="margin:10px 0;line-height:1.5;font-variant-numeric:tabular-nums"></div>
  <button type="button" data-save disabled>Confirmar muestra</button>
  <div data-log style="margin-block:8px"></div>
  <button type="button" data-clear hidden>Vaciar comparación</button>
  </div><output style="display:block" aria-live="polite"></output><button type="button" hidden>Quitar vídeo</button>`;
  host.addEventListener("toggle",()=>{
    if(host.open){host.closest("dialog").scrollTop=0;if(hi)align()}
  });
  const [file,slider]=host.querySelectorAll("input"),[start,end,clear]=host.querySelectorAll("button"),remove=host.lastElementChild;
  const fileLabel=host.querySelector(".local-clip span");
  const video=host.querySelector("video"),canvas=host.querySelector("canvas"),status=host.querySelector("output");
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  let url,lo=0,hi=0,points=[],previous,stamp=0,requested=null,manual=false;
  const [joint,side]=host.querySelectorAll("select");
  const part=key=>host.querySelector("[data-"+key+"]");
  const names={elbow:"hombro → codo → muñeca",knee:"cadera → rodilla → tobillo",hip:"hombro → cadera → rodilla",ankle:"rodilla → tobillo → base de los dedos",shoulder:"cadera → hombro → codo"};
  slider.before(part("result"));
  let source=null,track=null,revision=0;
  function disable(){
    revision++;track=null;part("track").value="";part("disable").hidden=true;
    part("info").textContent="";part("cycles").replaceChildren();part("pitch").checked=false;part("foot").hidden=true;empty();
  }
  part("disable").onclick=()=>{pause();disable();if(previous)draw()};
  part("track").onchange=async event=>{
    const data=event.target.files?.[0];if(!data||!source)return;
    pause();disable();const current=revision;
    part("info").textContent="Comprobando la grabación…";
    try{
      const frames=await importTrack(data,source,video);
      if(current!==revision)return;
      track=frames;scan();part("disable").hidden=false;
      part("info").textContent=frames.length+" fotogramas · comprueba la posición de las marcas.";
      draw();
    }catch(error){if(current===revision){draw();part("info").textContent=error instanceof SyntaxError?"Archivo no válido.":error.message}}
  };
  let rig=null,turn=null,modelTurn=.5,modelF=0,identity="",result=null,log=[],tracked=false;
  function history(){
    part("clear").hidden=!log.length;
    const out=part("log");out.replaceChildren();
    if(!log.length)return;
    const span=k=>Math.round(Math.max(...log.map(x=>x[k]))-Math.min(...log.map(x=>x[k])));
    const title=document.createElement("strong");
    title.textContent=log.length>=3?"Arco observado · tú "+span("measured")+"° · modelo "+span("reference")+"°":"Muestras revisadas";
    out.append(title);
    for(const row of log){
      const line=document.createElement("div");
      line.textContent=Math.round(row.f*100)+" % · "+Math.round(row.measured)+"° / "+Math.round(row.reference)+"° · Δ "+signed(row.diff);
      out.append(line);
    }
  }
  const signed=x=>(Math.round(x)>0?"+":"")+Math.round(x)+"°";
  function invalidate(){
    result=null;part("save").disabled=true;part("result").textContent="";
  }
  function empty(){
    points=[];tracked=false;log=[];invalidate();history();
    part("order").textContent="En tu vídeo · "+names[joint.value]+". Usa el mismo lado del cuerpo.";
  }
  function align(){
    const f=(stamp-lo)/(hi-lo);
    if(f>=0&&f<=1){manual=false;move(phaseAt(f,turn===null?null:(turn-lo)/(hi-lo),modelTurn))}
    else {manual=true;invalidate()}
  }
  function evaluate(){
    invalidate();
    if(points.length!==3)return;
    const label=part("result");
    const f=phaseAt(modelF,modelTurn,turn===null?modelTurn:(turn-lo)/(hi-lo));
    if(manual||video.seeking||Math.abs(stamp-(lo+f*(hi-lo)))>.055){
      label.textContent="Sin sincronizar. Pausa y ajusta el deslizador 3D.";return;
    }
    const metric=compareAngles(points,rig);
    if(!metric){label.textContent="Puntos demasiado juntos o modelo fuera de plano. Ajusta la vista.";return}
    if(metric.ratio<.5||metric.ratio>2){
      label.textContent="Las proporciones proyectadas difieren mucho. Revisa la cámara y las marcas.";return;
    }
    const bearing=p=>Math.atan2(p[0][1]-p[1][1],p[0][0]-p[1][0]);
    const rotation=bearing(points)-bearing(rig);
    const scale=Math.hypot(points[0][0]-points[1][0],points[0][1]-points[1][1])/Math.hypot(rig[0][0]-rig[1][0],rig[0][1]-rig[1][1]);
    ctx.save();ctx.translate(...points[1]);ctx.rotate(rotation);ctx.beginPath();
    for(const [x,y] of rig)ctx.lineTo((x-rig[1][0])*scale,(y-rig[1][1])*scale);
    ctx.setLineDash([6,4]);ctx.strokeStyle="#58e6ff";ctx.lineWidth=3;ctx.stroke();ctx.restore();
    result={...metric,f:modelF};
    label.textContent="Tú "+Math.round(metric.measured)+"° · Modelo "+Math.round(metric.reference)+"° · Δ "+signed(metric.diff)+" · "+
      (track?"MediaPipe · revisa cada punto.":tracked?"Seguimiento estimado. Verifica los puntos.":"Marcas manuales.")+" Diferencia en 2D, sin calificación técnica.";
    part("save").disabled=false;
  }
  part("save").onclick=()=>{
    if(!result||video.seeking)return;
    log=log.filter(x=>Math.abs(x.f-result.f)>.005);log.push(result);
    log.sort((a,b)=>a.f-b.f);history();
  };
  part("clear").onclick=()=>{log=[];history()};
  function scan(){
    const panel=part("cycles");panel.replaceChildren();
    if(!track)return;
    part("foot").hidden=joint.value!=="ankle";
    const pitch=joint.value==="ankle"&&part("pitch").checked;
    const signal=pitch?footPitch:angle;
    const reps=describeCycles(track.map(([ms])=>{
      const p=poseAt(track,ms/1000,joint.value,side.value,canvas.width,canvas.height);
      const q=poseAt(track,ms/1000,joint.value,side.value==="R"?"L":"R",canvas.width,canvas.height);
      return [ms,p.length===3?signal(p):null,q.length===3?signal(q):null];
    }),pitch?14:30);
    const note=document.createElement("p");
    note.textContent=reps.length?reps.length+" ciclos posibles en el vídeo completo. Elige uno para revisar el giro. El arco es una estimación en 2D.":"Sin ciclos claros. Comienza el vídeo en la posición inicial o selecciona otra articulación.";
    if(track.length>1 && (track.at(-1)[0]-track[0][0])/(track.length-1)>150)
      note.textContent+=" Hay pocos fotogramas por segundo. Revisa cada ciclo antes de contarlo.";
    if(pitch)note.textContent="Inclinación del pie · "+note.textContent;
    panel.append(note);
    if(reps.length){
      const explain=document.createElement("p");
      explain.textContent="Velocidad angular media hasta el giro. La diferencia entre lados es la mediana en la imagen y depende de la cámara. Desde el tercer ciclo se compara con los dos primeros si el arco es similar. Sin efecto en el plan.";
      panel.append(explain);
    }
    for(const [i,r] of reps.entries()){
      const b=document.createElement("button");b.type="button";
      b.textContent="#"+(i+1)+" · "+((r.end-r.start)/1000).toFixed(2)+" s · "+r.arc+"°";
      b.onclick=()=>{
        pause();lo=r.start/1000;hi=Math.min(video.duration,r.end/1000);turn=r.turn/1000;
        empty();manual=true;seek(turn);if(!video.seeking)align();
      };
      const stats=document.createElement("p");
      const values=[r.speed===null?"Pocas muestras":r.speed+"°/s hasta el giro",
        r.delta===null?"Sin comparación bilateral":"Diferencia entre lados "+r.delta+"°",
        "Ambos lados visibles "+Math.round(100*r.pairedRatio)+" %"];
      if(r.rangePct!==undefined)values.push("Arco "+r.rangePct+" % del inicial",
        r.speedPct===undefined?"Velocidad no comparable":"Velocidad "+(r.speedPct>0?"+":"")+r.speedPct+" %");
      stats.textContent=values.join(" · ");
      panel.append(b,stats);
    }
  }
  part("pitch").onchange=()=>{pause();scan()};
  joint.onchange=side.onchange=()=>{pause();empty();scan();if(previous)draw();if(hi)align()};
  part("turn").onclick=()=>{
    if(stamp<=lo+.05||stamp>=hi-.05){status.textContent="El cambio debe estar entre inicio y fin.";return}
    turn=stamp;log=[];history();align();draw();
  };
  empty();
  function reset(){
    source=null;disable();
    if(url)URL.revokeObjectURL(url);
    fileLabel.textContent="Elegir vídeo local";part("help").hidden=false;turn=null;empty();url=null;video.removeAttribute("src");video.load();file.value="";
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
    if(track){
      points=poseAt(track,video.currentTime,joint.value,side.value,w,h);
      lost=!points.length;
    }else if(points.length&&previous&&stamp!==video.currentTime){
      const moved=points.map(p=>follow(previous,gray,w,h,p));
      if(Math.abs(video.currentTime-stamp)>.16||moved.includes(null)){points=[];lost=true}
      else {points=moved;tracked=true;}
    }
    stamp=video.currentTime;previous=gray;slider.value=String(stamp);
    ctx.strokeStyle="#caff52";ctx.lineWidth=2;ctx.beginPath();
    for(const [x,y] of points)ctx.lineTo(x,y);
    ctx.stroke();
    for(const [x,y] of points){ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.fillStyle="#caff52";ctx.fill();ctx.strokeStyle="#172420";ctx.stroke()}
    evaluate();
    const a=points.length===3?angle(points):null;
    status.textContent=stamp.toFixed(2)+" s · "+(turn===null?"":"Giro "+turn.toFixed(2)+" s · ")+lo.toFixed(2)+" – "+hi.toFixed(2)+" s · "+
      (lost?(track?"Sin puntos fiables en este instante.":"Seguimiento incierto. Marca de nuevo."):a===null?points.length+"/3 puntos":Math.round(a)+"° en 2D");
  }
  function seek(t){
    if(video.seeking){requested=t;return}
    requested=null;
    if(Math.abs(video.currentTime-t)>.001)video.currentTime=t;
  }
  video.onseeked=()=>{
    if(!url)return;
    draw();
    if(requested!==null)seek(requested);else if(manual)align();
  };
  video.onloadeddata=()=>{
    if(!url||!isFinite(video.duration)||video.duration<=0)return;
    fileLabel.textContent="Cambiar vídeo";part("help").hidden=true;
    hi=video.duration;slider.max=String(hi);
    const scale=480/Math.max(video.videoWidth,video.videoHeight);
    canvas.style.width="min(100%, "+(48*video.videoWidth/video.videoHeight)+"dvh)";
    canvas.width=Math.max(1,Math.round(video.videoWidth*scale));canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
    canvas.parentNode.hidden=false;draw();align();
    host.parentElement.scrollTop=0;
  };
  video.onerror=()=>{if(url)status.textContent="Formato no compatible. Prueba otro vídeo."};
  file.onchange=()=>{
    const f=file.files[0];if(!f)return;
    pause();reset();source=f;manual=true;remove.hidden=false;
    url=URL.createObjectURL(f);video.src=url;video.load();
  };
  slider.oninput=()=>{pause();manual=true;invalidate();seek(+slider.value);if(!video.seeking)align()};
  start.onclick=()=>{if(stamp+.2<=hi){lo=stamp;turn=null;empty();align();draw()}else status.textContent="Marca primero un final posterior."};
  end.onclick=()=>{if(stamp>=lo+.2){hi=stamp;turn=null;empty();align();draw()}else status.textContent="Elige un intervalo de al menos 0,2 s."};
  clear.onclick=()=>{pause();if(track)disable();points=[];draw()};
  remove.onclick=reset;
  canvas.onclick=e=>{
    if(video.seeking)return;
    pause();if(track)disable();const b=canvas.getBoundingClientRect();
    if(points.length===3)points=[];if(!points.length)tracked=false;
    points.push([(e.clientX-b.left)*canvas.width/b.width,(e.clientY-b.top)*canvas.height/b.height]);draw();
  };
  return {reset,link:()=>{manual=false},sync(f,pivot,key,project){
    modelF=f;modelTurn=pivot;
    if(key!==identity){
      if(identity){empty()}
      identity=key;
    }
    if(!url||!hi||!host.open)return;
    rig=project(joints[joint.value].map(k=>k+side.value));
    if(!manual)seek(lo+(hi-lo)*phaseAt(f,pivot,turn===null?pivot:(turn-lo)/(hi-lo)));
    if(video.seeking)invalidate();else if(previous)draw();
  }};
}

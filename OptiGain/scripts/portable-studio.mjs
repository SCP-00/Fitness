// Build a standalone, single-file WebGL viewer with no local server or data store.
// Node >=22.13. No assets or health data are fetched at runtime.
import "./restore-rigs.mjs";
import {readFileSync,writeFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const read=f=>readFileSync(resolve(root,f),"utf8");
const studio=name=>read("ui/studio/"+name);
const ts=f=>stripTypeScriptTypes(read("ui/"+f+".ts"));
const decl=(file,id)=>ts(file).match(new RegExp("export const "+id+"\\s*=\\s*\\{[\\s\\S]*?\\n\\};"))[0];
const dict={};
const modules=["three.core","three.module","GLTFLoader","BufferGeometryUtils","exercise","new-machine","machines","gripOffsets","tissue","articulation","references","poseTrack","cycles","comparison","studies","viewer"];
for(const name of modules){
  const key=name+".js";
  let code=studio(key);
  if(name==="viewer"){
    code=code.replace(/new URL\(\s*"\.\/" \+ \(rack[^]*?\)\.href/,'globalThis.optigainAsset(rack?"rack":avatar.value+"-detail")');
    if(code.includes("import.meta.url"))throw Error("Update asset resolver");
  }
  dict[key]=code.replace(/(from\s*|import\(\s*)["'](?:\.\.\/desktop\/|\.\.\/|\.\/)([\w.-]+\.js)["']/g,'$1"studio/$2"');
}
dict["model.js"]=decl("model","names")+'\nexport const requestEngine=async()=>null,fmt=n=>n.toLocaleString("es-CO");';
dict["kit.js"]="export const currentKit=()=>null;";
dict["muscles.js"]=decl("desktop/muscles","muscle")+'\nexport const roles='+read("engine/src/roles.json")+";";
const guide=ts("desktop/technique");
dict["technique.js"]=guide.slice(guide.indexOf("const guide"),guide.indexOf("export function technique("));
const bundle=JSON.stringify(dict).replaceAll("<","\\u003c");
const assets=["m-detail","f-detail","rack"].map(name=>'<script type="application/octet-stream" id="'+name+'">'+readFileSync(resolve(root,"ui/studio/"+name+".glb")).toString("base64")+"</script>").join("\n");
const styles=["style","appearance","settings"].map(n=>read("ui/desktop/"+n+".css")).join("\n");
const html=`<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src blob: 'unsafe-inline'; connect-src blob:; style-src 'unsafe-inline'; img-src blob: data:; media-src blob:; base-uri 'none'; form-action 'none'">
<title>OptiGain · Estudio 3D</title>
<style>${styles}
body{min-height:100dvh;display:grid;place-items:center;margin:0;padding:14px;background:radial-gradient(ellipse at top left,#213436,transparent 60%),#0c1014}
#home{width:min(830px,100%);padding:clamp(12px,4vw,54px)}
#home h1{font-size:clamp(34px,7vw,70px);line-height:1.05;letter-spacing:-.045em;margin:18px 0 14px}
#home h1 em{font-style:normal;color:var(--lime)}
#home small{color:var(--lime);font-weight:700;letter-spacing:.09em}
#home p{color:#bcc5cf;max-width:62ch;line-height:1.6}
#home section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(225px,100%),1fr));gap:10px;margin:26px 0}
#home button{justify-content:space-between;text-align:left;min-height:65px;border-radius:16px;background:#232d34;color:#fff;padding:16px;gap:12px}
#home section{padding:0;background:transparent;border:0}#home button:first-child{background:var(--lime);color:var(--on)}
#home button:hover{filter:brightness(1.14)}
#home button:after{content:'';display:block;flex:0 0 8px;height:8px;border-top:2px solid currentColor;border-right:2px solid currentColor;transform:rotate(45deg)}
#home pre{white-space:pre-wrap;overflow-wrap:anywhere}
#studio::backdrop{background:rgba(3,7,10,.89)}
#home summary{font-size:13px;color:var(--muted)}
</style></head><body><div id="home">
<small>OPTIGAIN · ESTUDIO 3D</small><h1>Aprende el <em>movimiento.</em></h1>
<p>Gira el modelo, reduce la velocidad y compara variantes desde el mismo ángulo. El selector incluye 54 movimientos y 4 variantes de estudio.</p>
<section><button class="watch" data-studio="pullup">Dominada estricta</button>
<button class="watch" data-studio="scapular">Tirón escapular</button>
<button class="watch" data-studio="holdpull">Dominada con pausa</button>
<button class="watch" data-studio="supportedcalf">Gemelo unilateral con carga</button>
<button class="watch" data-studio="soleusraise">Talones con rodillas flexionadas</button>
<button class="watch" data-studio="lateral">Elevaciones laterales</button>
<button class="watch" data-studio="crunch">Crunch abdominal</button>
<button class="watch" data-studio="wall">Flexiones en pared</button></section>
<p id="ready" aria-live="polite">Preparando el visor…</p>
<details><summary>Créditos · Three.js</summary><pre>${studio("THREE-LICENSE.txt")}</pre></details></div>
${assets}
<script>
const assetCache=new Map();
globalThis.optigainAsset=key=>{
 if(!assetCache.has(key)){
   const tag=document.getElementById(key);
   const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(tag.textContent):Uint8Array.from(atob(tag.textContent),c=>c.charCodeAt(0));
   assetCache.set(key,URL.createObjectURL(new Blob([bytes],{type:"model/gltf-binary"})));tag.remove();
 }
 return assetCache.get(key)
};
const sources=${bundle};
const imports={};
for(const [key,value] of Object.entries(sources)){
 imports["studio/"+key]=URL.createObjectURL(new Blob([value],{type:"text/javascript"}));
}
const map=document.createElement("script");
map.type="importmap";map.textContent=JSON.stringify({imports});document.head.append(map);
const msg=document.getElementById("ready");
import("studio/viewer.js").then(()=>msg.textContent="Disponible sin conexión · No lee ni guarda tu historial. Solo los enlaces de referencia usan internet. Guía experimental.").catch(err=>{msg.textContent="Abre este archivo en una versión reciente de Chrome o Edge con WebGL 2.";console.error(err)});
</script></body></html>`;
writeFileSync(process.argv[2]||"OptiGain-Estudio.html",html);

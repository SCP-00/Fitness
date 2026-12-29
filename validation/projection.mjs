// Run from repository root after restoring the source rigs with Node 24.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {athlete,at} from "../OptiGain/scripts/studio-fixture.mjs";
import {exercise} from "../OptiGain/ui/studio/exercise.js";
import {studies} from "../OptiGain/ui/studio/studies.js";
import {joints,angle} from "../OptiGain/ui/studio/comparison.js";
import {describeCycles,footPitch} from "../OptiGain/ui/studio/cycles.js";
const names=Object.fromEntries([...readFileSync(new URL("../OptiGain/ui/model.ts",import.meta.url),"utf8")
 .split("export const names:")[1].split("};")[0].matchAll(/^  (\w+): "([^"]+)"/gm)].map(m=>[m[1],m[2]]));
for(const [id,study] of Object.entries(studies))names[id]=study.title;
assert.equal(Object.keys(names).length,58);
const groups={
 shoulder:"lateral pullover",
 knee:"pausesquat lunge split sumo parklegs legpress legextension legcurl goblet squat",
 ankle:"singlecalf supportedcalf soleusraise calf dbcalf tibraise",
 hip:"sideleg singlebridge loadedbridge crunch birddog kneeraise hinge bridge deadbug"
};
const terms={shoulder:"Hombro",knee:"Rodilla",ankle:"Tobillo",hip:"Cadera",elbow:"Codo"};
const manual=new Set("scapular shrug crunch lunge birddog deadbug".split(" "));
const report={};
for(const sex of "mf"){
 const spawn=await athlete(sex);
 for(const id of Object.keys(names)){
   const joint=Object.keys(groups).find(k=>groups[k].split(" ").includes(id))??"elbow";
   let level=0;
   const asset=spawn(),player=exercise(asset,id,()=>level);
   const results=report[id]??={joint,front:[],side:[],foot:[]};
   for(level=0;level<3;level++){
     const views={front:[],side:[]};
     const foot=[];
     for(let ms=0;ms<=player.duration*1000;ms+=50){
       player.setTime(ms/1000);
       const [a,b,c]=joints[joint].map(k=>at(asset.scene,k+"L"));
       if(joint==="ankle")foot.push([ms,footPitch([a,b,c].map(p=>[240*p.z,-240*p.y]))]);
       const actual=a.clone().sub(b).angleTo(c.clone().sub(b))*180/Math.PI;
       for(const view of ["side","front"]){
         const points=[a,b,c].map(p=>[240*(view==="side"?p.z:p.x),240*p.y]);
         const ok=[0,2].every(i=>Math.hypot(points[i][0]-points[1][0],points[i][1]-points[1][1])>=18);
         views[view].push([ms,ok?angle(points):null,actual]);
       }
     }
     if(foot.length)results.foot.push(foot.every(x=>x[1]!=null)&&describeCycles(foot,14).length===1);
     for(const [view,rows] of Object.entries(views)){
       const cycles=describeCycles(rows.map(([t,a])=>[t,a]));
       const errors=rows.filter(r=>r[1]!==null).map(([,a,b])=>Math.abs(a-b)).sort((a,b)=>a-b);
       const p90=errors[Math.floor(errors.length*.90)]??Infinity;
       results[view].push({p90,pass:cycles.length===1&&errors.length===rows.length&&p90<=15});
     }
   }
 }
}
let passed=0;
const table=[];
for(const [id,{joint,front,side}] of Object.entries(report)){
 const count=a=>a.filter(x=>x.pass).length;
 const worst=a=>Math.max(...a.map(x=>x.p90));
 const choice=manual.has(id)||Math.max(count(front),count(side))<6?"Manual":
  count(side)===6&&(count(front)<6||worst(side)<=worst(front))?"Perfil":"Frente";
 if(choice!=="Manual")passed++;
 table.push("| "+[names[id],terms[joint],count(front),count(side),choice].join(" | ")+" |");
}
console.log("# Comparación de ciclos con proyecciones de los rigs\n");
console.log("En "+passed+" de 58 movimientos hay una vista candidata para la prueba de vídeo. Los demás requieren revisión manual. La simulación no incluye ropa, oclusiones, perspectiva ni errores del detector. No se usaron vídeos de usuarios.\n");
console.log("Cada columna numérica cuenta aciertos entre seis combinaciones de figura y esfuerzo. Se proyecta el lado izquierdo del rig a 20 Hz y 240 píxeles por metro. Para pasar se exige un ciclo, segmentos de al menos 18 píxeles y un percentil 90 de error angular de hasta 15° respecto al propio rig 3D. Son umbrales internos para seleccionar casos de prueba. El ángulo medido en grados no es un objetivo de técnica.\n");
console.log("La última columna exige seis de seis y prioriza la vista con menor error máximo entre los percentiles. Los movimientos alternos, el crunch, los encogimientos y el tirón escapular quedan en revisión manual porque un ángulo aislado no describe el gesto completo. La columna de articulación indica la señal ensayada.\n");
console.log("| Movimiento | Señal | Frente | Perfil | Vista candidata |\n|---|---|---:|---:|---|");
console.log(table.join("\n"));

console.log("\n## Prueba específica del pie\n");
console.log("Un segundo ensayo busca el giro del segmento tobillo–antepié respecto a la horizontal de perfil. Exige 18 píxeles de separación horizontal, un cambio mínimo de 14° y un ciclo por animación. Solo comprueba el conteo. No mide la movilidad real ni sustituye la comparación angular anterior.\n");
for(const [id,r] of Object.entries(report))if(r.foot.length)console.log("- "+names[id]+" · "+r.foot.filter(Boolean).length+" de 6");

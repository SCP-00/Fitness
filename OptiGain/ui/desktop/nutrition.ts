import {db,save} from "../model.js";
import {type Daily,validDaily} from "./daily.js";
import {offset,localDate} from "./schedule.js";
import {goalsPanel} from "./goals.js";

const format=(n:number)=>n.toLocaleString("es-CO",{maximumFractionDigits:1});
type Entry={day:string;row:Daily;review:boolean;notes:string[]};

// Only read the first parenthesized total per meal. Ingredient subtotals
// following a colon are already included in the displayed total.
function checkMeals(detail:string, kcal?:number) {
 const notes:string[]=[];
 const meals=detail.split(";").map(item=>item.trim()).filter(Boolean);
 let review=false;
 if(kcal==null){
   notes.push("Sin kcal registradas");
   review=true;
 }
 const totals=meals.map(meal=>{
   const n=meal.match(/\(\s*(\d{1,3}(?:,\d{3})+|\d+)\s*kcal\b/i)?.[1];
   if(!n)return null;
   const value=Number(n.replaceAll(",",""));
   return Number.isSafeInteger(value)?value:null;
 });
 const known=totals.filter((v):v is number=>v!==null);
 if(kcal!=null&&known.length){
   const sum=known.reduce((total,n)=>total+n,0);
   const complete=known.length===meals.length;
   // Allow per-meal rounding. Incomplete details can still exceed the day.
   if((complete?Math.abs(sum-kcal):sum-kcal)>known.length){
     notes.push("El detalle suma "+format(sum)+" kcal. Verifica el total diario.");
     review=true;
   }else if(!complete)notes.push("Detalle parcial");

 }
 return {review,notes};
}
function csv(text:string){
 const rows:string[][]=[];
 let row:string[]=[], value="",quoted=false;
 const source=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n")+"\n";
 for(let i=0;i<source.length;i++){
   const c=source[i];
   if(c==='"'){
     if(quoted&&source[i+1]==='"'){value+='"';i++;}
     else quoted=!quoted;
   }else if(!quoted&&(c===","||c==="\n")){
     row.push(value.trim());value="";
     if(c==="\n"){if(row.some(Boolean))rows.push(row);row=[];}
   }else value+=c;
 }
 if(quoted)throw Error("Hay una comilla sin cerrar.");
 return rows;
}
export function parseBite(text:string){
 const [head,...rows]=csv(text);
 if(!head||!head.includes("Fecha")||!head.includes("Calorias_Consumidas")||new Set(head).size!==head.length||!rows.length||rows.length>5000)
  throw Error("Usa el CSV de BitePal con Fecha y Calorias_Consumidas.");
 const seen=new Set<string>();
 const entries:Entry[]=[];
 for(const cells of rows){
   const get=(key:string)=>cells[head.indexOf(key)]||"";
   const day=get("Fecha"),row:Daily={};
   if(cells.length!==head.length||seen.has(day)||!validDaily({[day]:{kcal:1}})||day>localDate(new Date()))
     throw Error("Revisa las fechas, las filas duplicadas y las columnas del archivo.");
   seen.add(day);
   for(const [name,key] of [["Calorias_Consumidas","kcal"],["Pasos","steps"],["Proteina_g","protein"]] as const){
     const raw=get(name);
     if(!raw)continue;
     if(!/^\d+(?:[.,]\d+)?$/.test(raw))throw Error("Valor inválido en "+day);
     const n=Number(raw.replace(",","."));
     if(n>0)row[key]=n;
   }
   if(!Object.keys(row).length)continue;
   if(!validDaily({[day]:row}))throw Error("Fuera de rango en "+day);
   const detail=get("Comidas_Detalle");
   entries.push({day,row,...checkMeals(detail,row.kcal)});
 }
 return {entries,skipped:rows.length-entries.length};
}
function median(a:number[]){
 const v=[...a].sort((a,b)=>a-b);
 return (v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2;
}
const stamp=(d:string)=>new Date(d+"T12:00").toLocaleDateString("es-CO",{day:"numeric",month:"short"});
// Closed days only. Repeated readings on one day contribute once.
export function fortnight(day:string){
 const windows=[-14,-7].map(i=>{
   const start=offset(day,i),end=offset(start,7);
   const inside=(d:string)=>d>=start&&d<end;
   const days=Object.entries(db.daily??{}).filter(([d])=>inside(d));
   function daily(field:"kcal"|"protein"|"sleep"){
     return days.flatMap(([,r])=>r[field]==null?[]:[r[field]!]);
   }
   const weight=new Map<string,number[]>();
   for(const e of db.entries){
     const d=localDate(new Date(e.at));
     if(e.kind==="weight"&&e.value>0&&inside(d))weight.set(d,[...(weight.get(d)??[]),e.value]);
   }
   const sessions=db.history.filter(h=>inside(localDate(new Date(h.at))));
   return {start,end:offset(end,-1),kcal:daily("kcal"),protein:daily("protein"),sleep:daily("sleep"),
     weight:[...weight.values()].map(median),sets:sessions.reduce((n,h)=>n+h.sets.filter(r=>!r.warm&&r.reps>0).length,0)};
 });
 return windows;
}
function balance(){
 const [a,b]=fortnight(localDate());
 const fields=["kcal","protein","sleep","weight"] as const;
 const labels=["Energía","Proteína","Sueño","Peso"],units=[" kcal"," g"," h"," kg"];
 const average=(n:number[])=>n.reduce((s,v)=>s+v,0)/n.length;
 const row=(...cells:string[])=>'<div class="ctx-row">'+cells.map(s=>'<span>'+s+'</span>').join("")+'</div>';
 const period=(w:typeof a)=>stamp(w.start)+" – "+stamp(w.end);
 const lines=fields.map((k,i)=>{
   const show=(v:number[])=>v.length?format(average(v))+units[i]+" · "+v.length+"/7":"Sin datos";
   const n=k==="weight"?3:5,diff=average(b[k])-average(a[k]);
   return row(labels[i],show(a[k]),show(b[k]),a[k].length>=n&&b[k].length>=n?(diff>0?"+":"")+format(diff)+units[i]:"—");
 }).join("");
 const missing=fields.map((k,i)=>({name:labels[i].toLowerCase(),left:(k==="weight"?3:5)-b[k].length})).filter(x=>x.left>0);
 return '<section id="fortnight"><small>DOS SEMANAS · HASTA AYER</small><h2>Alimentación y carga de entrenamiento</h2>'+
 row("Indicador",period(a),period(b),"Cambio")+lines+row("Series efectivas",String(a.sets),String(b.sets),String(b.sets-a.sets))+
 '<p>'+(missing.length?"Para completar la referencia de la última semana faltan días con "+missing.map(x=>x.name+" ("+x.left+")").join(", ")+". Añade solo lecturas que tengas.":"Ya puedes contrastar la semana con tus sesiones. Revisa si la tendencia se repite antes de cambiar tu alimentación.")+'</p>'+
 '<p class="micro">Promedios de días registrados. Para mostrar un cambio se requieren cinco días por semana o tres para el peso. Si hay varios pesajes en un día se usa su mediana. Las series se cuentan sin calentamientos. Estas referencias no determinan tu gasto energético ni tu composición corporal.</p></section>';
}
export function foodPage(){
 const rows=Object.entries(db.daily??{}).filter(([d])=>d<=localDate(new Date())).sort(([a],[b])=>b.localeCompare(a));
 const calories=rows.filter(([,r])=>r.kcal!=null).slice(0,14).reverse();
 const max=Math.max(1,...calories.map(([,r])=>r.kcal!));
 const card=(key:keyof Daily,label:string,unit:string)=>{
   const a=rows.filter(([,r])=>r[key]!=null).slice(0,14);
   return `<article><small>${label}</small><strong>${a.length?format(median(a.map(([,r])=>r[key]!)))+" "+unit:"—"}</strong><small>${a.length? a.length+(a.length===1?" día · hasta ":" días · hasta ")+stamp(a[0][0]):"Sin registros"}</small></article>`;
 };
 return `<div id="food"><section><div class="spread"><div><small>MEDIANAS · HASTA 14 REGISTROS POR INDICADOR</small><h1>Tu ritmo diario</h1></div><button class="primary" data-action="daily">Registrar día</button></div>
 <div class="food-cards">${card("kcal","Energía","kcal")}${card("protein","Proteína","g")}${card("sleep","Sueño","h")}${card("steps","Pasos","")}</div>
 ${goalsPanel()}
 ${calories.length?`<div class="spread" style="margin-top:20px"><h2>Energía registrada</h2><b>Media · ${format(Math.round(calories.reduce((sum,[,r])=>sum+r.kcal!,0)/calories.length))} kcal</b></div><div class="food-chart">${calories.map(([d,r])=>`<div title="${d} · ${r.kcal} kcal"><small>${Math.round(r.kcal!)}</small><i style="height:${Math.max(2,92*r.kcal!/max)}px"></i><small>${d.slice(8)}/${d.slice(5,7)}</small></div>`).join("")}</div><p class="micro">Los días sin registro se omiten. Se conservan las cantidades que registraste.</p>`:"<p>Empieza con tus totales de BitePal o registra el día a mano. Puedes añadir proteína y sueño cuando los conozcas.</p>"}</section>
 <section><div class="spread"><h2>Traer datos de BitePal</h2><button id="choose-food" type="button">Elegir CSV</button></div><input id="food-file" hidden type="file" accept=".csv,text/csv"><p class="micro">Lectura local de kcal, pasos y proteína si existe. Se omiten ceros y se conservan los datos anteriores. El detalle de comidas queda fuera del diario.</p>${db.biteImported===undefined?"":"<p class=\"micro\">Importación inicial de BitePal · "+Number(db.biteImported)+" fechas completadas. Se conservaron las lecturas existentes.</p>"}<button data-action="graph">Comparar con mis entrenamientos</button> <button data-action="health">Importar Apple Salud</button><div id="food-result" role="status"></div></section>
 ${balance()}<section><h2>¿Cuánto cuesta la proteína?</h2><p>Compara dos alimentos con los precios de tu tienda y la etiqueta del paquete. Usa el mismo estado del alimento para peso y proteína.</p>
 <div class="food-prices">${["Lentejas secas","Huevos"].map((label,i)=>`<div>${["Alimento","Precio total (COP)","Porciones por paquete","Proteína por porción (g)"].map((x,j)=>`<label>${x}<input inputmode="${j?"decimal":"text"}" value="${j?"":label}" placeholder="${["","Pesos","Cantidad","Gramos"][j]}"></label>`).join("")}<b id="price-${i}"></b></div>`).join("")}</div><p class="micro" id="comparison" aria-live="polite">Costo equivalente por 20 g de proteína. Los precios no se guardan.</p></section>
 <section><h2>Últimos días</h2>${rows.slice(0,14).map(([d,r])=>`<div class="spread food-day"><b>${stamp(d)}</b><span>${r.kcal??"—"} kcal</span><span>${r.protein??"—"} g</span><span>${r.sleep??"—"} h</span><button class="link" data-action="journal-${d}">Editar</button></div>`).join("")||"Aún sin registros"}</section></div>`;
}
export function bindFood(redraw:()=>void){
 const root=document.querySelector<HTMLElement>("#food")!;
 const file=root.querySelector<HTMLInputElement>("#food-file")!, out=root.querySelector<HTMLElement>("#food-result")!;
 root.querySelector<HTMLButtonElement>("#choose-food")!.onclick=()=>file.click();
 file.onchange=async()=>{
   const f=file.files?.[0];if(!f)return;
   file.value="";out.replaceChildren();
   try{
     if(f.size>3000000)throw Error("El archivo supera 3 MB.");
     const {entries,skipped}=parseBite(await f.text());
     const fresh=entries.filter(({day,row})=>Object.keys(row).some(k=>db.daily?.[day]?.[k as keyof Daily]==null));
     if(!fresh.length){out.textContent="Sin datos nuevos para importar.";return;}
     const coverage=(k:keyof Daily)=>entries.filter(({row})=>row[k]!=null).length;
     const total=entries.length+skipped;
     out.innerHTML=`<div class="bite-summary">
       <b>${total} fechas en el archivo</b>
       <span>Energía · ${coverage("kcal")}/${total}</span>
       <span>Proteína · ${coverage("protein")}/${total}</span>
       <span>Pasos · ${coverage("steps")}/${total}</span>
     </div>
     <p class="micro">${skipped} sin lecturas · ${entries.length-fresh.length} ya guardadas. Los ceros se tratan como datos ausentes. ${coverage("protein")<total?"No se estima proteína a partir del nombre de los platos.":""}</p>
     <p>Una comida o una porción grande cuentan igual que las demás. Revisa las diferencias entre el detalle y el total. Solo se guardarán los valores nuevos que ves aquí.</p>
     <div class="food-list">${fresh.map(({day,row,review,notes},i)=>{
       const missing=(k:keyof Daily)=>row[k]!=null&&db.daily?.[day]?.[k]==null;
       const values=[missing("kcal")?format(row.kcal!)+" kcal":"",missing("protein")?format(row.protein!)+" g de proteína":"",missing("steps")?format(row.steps!)+" pasos":""].filter(Boolean);
       return `<label><input type="checkbox" value="${i}" ${review?"":"checked"}><span><b>${day}</b> · ${values.join(" · ")}${notes.length?`<small>${notes.join(" · ")}</small>`:""}</span></label>`;
     }).join("")}</div>
     <div class="spread"><output class="bite-count" aria-live="polite"></output>
       <div><button id="cancel-food">Cancelar</button> <button class="primary" id="apply-food">Importar selección</button></div>
     </div>`;
     const refresh=()=>{
       const chosen=Array.from(out.querySelectorAll<HTMLInputElement>("input:checked"),el=>fresh[Number(el.value)]);
       const kcal=chosen.filter(e=>db.daily?.[e.day]?.kcal==null&&e.row.kcal!=null).map(e=>e.row.kcal!);
       out.querySelector(".bite-count")!.textContent=chosen.length+" de "+fresh.length+" fechas"+(kcal.length?" · Mediana de energía nueva "+format(median(kcal))+" kcal":"");
       out.querySelector<HTMLButtonElement>("#apply-food")!.disabled=!chosen.length;
     };
     out.querySelector(".food-list")!.addEventListener("change",refresh);
     refresh();
     out.querySelector<HTMLButtonElement>("#cancel-food")!.onclick=()=>out.replaceChildren();
     out.querySelector<HTMLButtonElement>("#apply-food")!.onclick=()=>{
       const daily={...db.daily};
       let count=0;
       out.querySelectorAll<HTMLInputElement>("input:checked").forEach(el=>{
         const {day,row}=fresh[Number(el.value)];
         daily[day]={...row,...daily[day]};count++;
       });
       if(!count){out.querySelector("p")!.textContent="Selecciona al menos una fecha nueva.";return;}
       save({daily});redraw();
     };
   }catch(e){out.textContent=e instanceof Error?e.message:"No se pudo leer el CSV."}
 };
 const prices=root.querySelector<HTMLElement>(".food-prices")!;
 prices.oninput=()=>{
   const costs=Array.from(prices.children).map((box,i)=>{
     const [name,...values]=Array.from(box.querySelectorAll("input"),x=>x.value.trim());
     const [price,qty,grams]=values.map(x=>/^\d+([.,]\d+)?$/.test(x)?Number(x.replace(",",".")):NaN);
     const cost=20*price/(qty*grams);
     const ok=Number.isFinite(cost)&&cost>0&&Number.isSafeInteger(Math.round(cost))&&!!name;
     root.querySelector("#price-"+i)!.textContent=ok?format(Math.round(cost))+" COP / 20 g":"";
     return {name,cost:ok?cost:NaN};
   });
   const [a,b]=costs.sort((a,b)=>a.cost-b.cost);
   root.querySelector("#comparison")!.textContent=Number.isFinite(a.cost+b.cost)?Math.round(a.cost)===Math.round(b.cost)?"Costo equivalente.":a.name+" cuesta "+format(Math.round(b.cost-a.cost))+" COP menos por 20 g de proteína.":"Completa los dos alimentos para comparar.";
 };
}

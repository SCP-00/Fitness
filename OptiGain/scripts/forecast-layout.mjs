// Browser-only layout fixture. Isolate the set form from the Rust planner.
import {run} from "./browser.mjs";
import assert from "node:assert/strict";
await run(async (browser,url)=>{
const p=await browser.newPage({viewport:{width:1366,height:768},timezoneId:"America/Bogota",reducedMotion:"reduce"});
p.setDefaultTimeout(20000);
const errors=[];
p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
const slot={id:"pullup",group:"pull",gear:"bar",level:2,sets:3,low:5,high:10,grams:0,reps:8,reason:"confirm",rest:195,rest_days:3,rest_review:{days:5,maintained:3,typical:195,comparable:3,stable:3,decision:"extend"},options:[0],alternatives:[]};
await p.route('**/plan',r=>r.fulfill({json:{seconds:750,slots:[slot],volume:{pull:9},adjusted:[],deferred:[]}}));
await p.goto(url);
await p.waitForSelector(".hero");
await p.evaluate(async()=>{
 const m=await import("/model.js");
 const history=Array.from({length:9},(_,i)=>{
   const at=new Date(Date.now()-(3+i*3)*86400000).toISOString();
   return {at,location:"home",seconds:500,id:crypto.randomUUID(),sets:[{id:"pullup",at,grams:0,reps:i===0?2:12-i,target:3,rir:2,plannedReps:7,plannedGrams:0,limiter:i===0?"grip":"target"}]};
 });
 m.save({history,goal:"muscle",condition:3,technique:3,minutes:60,focus:"pull",preferred:{home:{pull:"pullup"}},gear:{...m.db.gear,home:{bar:[0]}}});
});
await p.reload();
await p.waitForSelector(".hero");
await p.locator('[data-action=bolt]').first().click();
await p.waitForSelector("#reps");
const label=p.getByText("¿Por qué esta referencia?").first();
assert.ok(await label.isVisible());
await label.click();
assert.match(await p.locator('#set').innerText(),/11 rep.*8 días/);
for(const mode of ["normal","focus"]){
if(mode==="focus")await p.locator('[data-action=mode-focus]').first().click();
for(const width of [1366,1024,800,720,480,390,360,320]){
 await p.setViewportSize({width,height:850});
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 const bounds=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth,document.querySelector('#set').scrollWidth,document.querySelector('#set').clientWidth]);
 console.log(mode,width,bounds);
 assert.ok(bounds[0]-bounds[1]<2 && bounds[2]-bounds[3]<2);
}
}
assert.deepEqual(errors,[]);
console.log("PASS");
});

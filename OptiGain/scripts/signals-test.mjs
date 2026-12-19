import assert from "node:assert/strict";
import {run} from "./browser.mjs";
await run(async(browser,url)=>{
 const p=await browser.newPage({viewport:{width:1280,height:860},timezoneId:"America/Bogota"});
 const errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(12000);
 await p.addInitScript(()=>{
   window.notes=[];window.peak=0;
   const connect=GainNode.prototype.connect;
   GainNode.prototype.connect=function(output,...args){
     if(output!==this.context.destination)return connect.call(this,output,...args);
     const a=this.context.createAnalyser();
     connect.call(this,a);a.connect(output);
     const data=new Float32Array(a.fftSize);
     const timer=setInterval(()=>{
       a.getFloatTimeDomainData(data);
       window.peak=Math.max(window.peak,...data);
     },15);
     setTimeout(()=>clearInterval(timer),1800);
     return output;
   };
   const create=AudioContext.prototype.createOscillator;
   AudioContext.prototype.createOscillator=function(){
     window.audioCtx=this;const o=create.call(this), start=o.start;
     o.start=function(t){
       const entry={hz:o.frequency.value,t,delay:t-o.context.currentTime};
       window.notes.push(entry);
       const stop=o.stop;
       o.stop=function(when){if(!when)entry.cancel=true;return stop.call(this,when)};
       return start.call(this,t);
     };
     return o;
   };
 });
 await p.goto(url);await p.waitForSelector(".hero");
 const click=k=>p.locator('[data-action="'+k+'"]').first().click();
 const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("freebody-v1")));
 const shot=async name=>{await p.waitForTimeout(320);await p.screenshot({path:"qa/"+name+".png"})};
 const pauses=await p.evaluate(async()=>{
   const m=await import("/model.js");
   const set={id:"pullup",grams:0,target:3,rir:2,reps:5};
   const history=[{id:crypto.randomUUID(),at:new Date(Date.now()-72*3600000).toISOString(),location:"home",seconds:300,sets:[set,{...set,id:"dbcalf",grams:10000,reps:24},{...set,id:"dbcalf",grams:10000,warm:true},{...set,id:"goblet",grams:12000}]}];
   m.save({history,goal:"muscle",condition:3,technique:3,minutes:60,focus:"pull",preferred:{home:{pull:"pullup"}},gear:{...m.db.gear,home:{bar:[0],dumbbells:[5000,10000],single:[12000]}}});
   const plan=await m.suggest();
   const slot=plan.slots.find(s=>s.id==="pullup");
   return [slot.rest,plan.seconds<=3600];
 });
 assert.deepEqual(pauses,[180,true]);
 await p.reload();await p.waitForSelector(".hero");
 await click("calves-single");await p.waitForSelector("[data-action=calves-auto]");
 assert.equal((await state()).preferred.home.calves,"singlecalf");
 await click("graph");await p.waitForSelector('[data-support="fore"]');
 const fore=p.locator('[data-support="fore"]');
 assert.match(await fore.innerText(),/1 secundaria · 2 de estabilización/);
 await fore.evaluate(el=>el.scrollIntoView({block:"center"}));await shot("grip076");
 await click("home");await p.waitForSelector(".hero");await click("bolt");
 await p.waitForSelector("#reps");await click("sound-test");
 await p.waitForTimeout(900);
 console.log(await p.evaluate(()=>[window.notes,window.peak,window.audioCtx?.state,window.audioCtx?.currentTime,document.querySelector("[role=status]")?.textContent]),errors);
 assert.equal(await p.evaluate(()=>notes.length),3);assert.ok(await p.evaluate(()=>window.peak>.01));
 await p.evaluate(()=>window.notes=[]);
 await p.fill("#reps","6");await p.click("#set .primary");await p.waitForSelector("#elapsed");
 assert.equal((await state()).live.session.sets[0].id,"pullup");
 assert.deepEqual(await p.evaluate(()=>notes.filter(n=>n.delay<2).map(n=>n.hz)),[523,659,784,1047]);
 assert.equal(await p.locator(".training .notice").count(),0);
 const before=(await state()).live.restUntil;
 await p.fill("#reps","4");await click("extend-rest");
 assert.equal((await state()).live.restUntil,before+30000);
 assert.equal(await p.inputValue("#reps"),"4");
 await p.waitForFunction(()=>notes.filter(n=>n.cancel).length>=3);
 await p.waitForTimeout(3600);await shot("signals076");
 await click("mark-rest");assert.equal(await p.evaluate(()=>notes.filter(n=>n.delay>100&&!n.cancel).length),0);
 await click("mark-rest");
 await p.evaluate(async()=>{const m=await import("/model.js");window.notes=[];m.save({live:{...m.db.live,restUntil:Date.now()+600}})});
 await p.waitForTimeout(1300);
 assert.deepEqual(await p.evaluate(()=>notes.map(n=>n.hz)),[880,660,880]);
 await p.selectOption("#signal-level","0");
 await p.evaluate(()=>window.notes=[]);await click("sound-test");await p.click("#set [name=warm]");
 assert.deepEqual(await p.evaluate(()=>notes),[]);
 assert.equal((await state()).live.session.sets.at(-1).warm,true);
 for(const width of [860,1024,1280]){
    await p.setViewportSize({width,height:720});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 assert.deepEqual(errors,[]);
 console.log("PASS 180s, grip, PR, audio signal, cancel, extend, mute, warm-up, widths");
});

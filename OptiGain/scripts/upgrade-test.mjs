import {run} from "./browser.mjs";
import assert from "node:assert/strict";
await run(async(browser,url)=>{
 const p=await browser.newPage({viewport:{width:1280,height:780},timezoneId:"America/Bogota"});
 const errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(15000);
 await p.clock.setFixedTime(new Date("2026-12-16T15:00:00Z"));
 await p.goto(url);await p.waitForSelector(".hero");
 const click=id=>p.locator('[data-action="'+id+'"]').first().click();
 const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("freebody-v1")));
 await p.evaluate(async()=>{const m=await import("/model.js");m.save({goal:"muscle",condition:3,technique:3,minutes:60,gear:{...m.db.gear,home:{bar:[0],single:[10000,12000],dumbbells:[5000,7500]}}})});


 const shot=async name=>{await p.waitForTimeout(420);await p.screenshot({path:'qa/'+name+'.png'})};
 await p.reload();await p.waitForSelector('.hero');await shot("first");
 await click('calendar');await shot('empty');
 await click('auto-2026-12-14');await shot('form');await p.click('#auto .primary');
 await p.waitForSelector('#auto',{state:'hidden'});
 await p.waitForSelector(".calendar-feature .forecast>span");
 await p.waitForFunction(()=>!document.querySelector("[role=status]")?.textContent);
 const check=async name=>{
   for(const width of [860,1024,1280,1440]){
     await p.setViewportSize({width,height:720});
     const clips=await p.evaluate(()=>[...document.querySelectorAll("html,button,h1,h2,h3,.calendar-feature,.calendar-days strong,.forecast,.agenda summary,.hero .front,.scheduled-preview")].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.tagName,e.className,e.textContent.slice(0,40),e.scrollWidth-e.clientWidth]));
     if(clips.length)errors.push([name,width,clips]);
   }
   await p.setViewportSize({width:1280,height:780});await shot(name);
 };
 await click("month-2026-12-16");
 await p.waitForSelector(".zone-line");
 assert.equal(await p.locator(".month-grid .planned").count(),4);
 await check("month");
 await p.locator("#month-load").scrollIntoViewIfNeeded();await shot("month-load");
 await click("month-2027-01-01");await p.waitForSelector('[data-month="2027-01-01"]');
 await click("month-2026-12-01");await p.click(".month-grid [aria-current]");
 await p.waitForSelector(".calendar-feature .forecast>span");
 await click("home");await p.waitForSelector(".hero [data-action=preview-booking]");await check("start075");
 await click("preview-booking");await p.click("#start-booking button.primary");await p.waitForSelector("#reps");
 await p.selectOption("#set [name=grams]","10000");
 await p.fill("#reps","9");await p.click('[data-rir="2"]');
 await click("mode-focus");await p.click('[data-load="1"]');
 assert.equal(await p.inputValue("#set [name=grams]"),"12000");
 assert.equal(await p.inputValue("#reps"),"9");assert.equal(await p.inputValue("#set [name=rir]"),"2");
 await check("focus075");
 await p.setViewportSize({width:860,height:640});await shot("focus-small");
 await click("mode-focus");await click("mode-focus");
 assert.equal(await p.inputValue("#set [name=grams]"),"12000");
 assert.equal(await p.inputValue("#reps"),"9");assert.equal(await p.inputValue("#set [name=rir]"),"2");
 await p.setViewportSize({width:1280,height:780});
 await p.click("#set .primary");
 await p.waitForFunction(()=>document.querySelector("#set [name=rir]")?.value==="");
 const data=await state();assert.equal(data.live.session.sets.length,1);assert.equal(data.live.session.sets[0].warm,false);
 await p.reload();await p.waitForSelector(".hero");await click("bolt");await p.waitForSelector(".focus-mode");await check("focus-rest");
 await p.evaluate(async()=>{
   const m=await import("/model.js");
   const sample=m.db.live.session;
   m.save({live:null,history:[8,9,10,11,21].map((reps,i)=>({...sample,id:crypto.randomUUID(),at:"2026-12-"+(10+i)+"T14:00:00Z",scheduledFor:undefined,sets:[{...sample.sets[0],reps,at:undefined,grams:12000,plannedGrams:i===2?10000:12000,plannedReps:9,warm:i===4}]}))});
 });
 await p.reload();await p.waitForSelector(".hero");await click("graph");await p.waitForSelector(".gain-panel");await check("gain075");
 const panel=await p.innerText(".gain-panel");
 assert.match(panel,/10 → 11/);assert.match(panel,/1 por debajo · 1 en el objetivo · 1 por encima/);
 assert.match(panel,/Referencia previa 9 · error 2/);assert.ok(!panel.includes("21 reales"));
 const unchanged=await state();
 await click("calendar");await click("month-2026-12-16");
 await p.waitForSelector(".zone-line");
 assert.equal(await p.locator(".month-grid .actual").count(),4);
 const lat=await p.locator(".zone-line").filter({hasText:"Dorsales"}).locator("b").allTextContents();
 assert.equal(lat[0],"4");
 assert.deepEqual((await state()).history,unchanged.history);
 assert.deepEqual((await state()).agenda,unchanged.agenda);
 await p.evaluate(async()=>{const m=await import("/model.js");m.save({history:[],agenda:{}})});
 await p.reload();await p.waitForSelector(".hero");await click("graph");await p.waitForSelector(".gain-panel");
 assert.match(await p.innerText(".gain-panel"),/Faltan series/);
 await click("calendar");await click("month-2026-12-16");
 await p.getByText(/Sin series para este mes/).waitFor();
 assert.deepEqual(errors,[]);
 console.log("PASS month, focus, persistence, first sets, load mismatch, warmups, history, four widths");
});

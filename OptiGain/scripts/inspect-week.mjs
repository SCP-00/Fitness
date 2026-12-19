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
 await check("week");
 const cases=await p.evaluate(async()=>{
   const {generate}=await import("/desktop/automatic.js");
   const {db}=await import("/model.js");
   const {calendarFacts,status}=await import("/desktop/schedule.js");
   const first="2026-12-21", dates=Array.from({length:7},(_,i)=>"2026-12-"+(21+i));
   const subsets=Array.from({length:128},(_,mask)=>dates.filter((d,i)=>mask&(1<<i)));
   let count=0;
   for(const target of [2,3,4])for(const blocked of subsets){
     const agenda=Object.fromEntries(blocked.map(d=>[d,{kind:"rest"}]));
     const result=generate({...db,agenda},first,1,target,"home",60);
     const fits=days=>days.length<=target&&days.every((d,i)=>!blocked.includes(d)&&
       (target===4?i<2||dates.indexOf(d)-dates.indexOf(days[i-2])>2:!i||dates.indexOf(d)-dates.indexOf(days[i-1])>1));
     const selected=dates.filter(d=>result[d]?.kind==="strength");
     if(!fits(selected)||subsets.some(x=>x.length>selected.length&&fits(x))||blocked.some(d=>result[d]?.kind!=="rest"))throw Error(JSON.stringify({target,blocked,selected}));
     count++;
   }
   for(const warm of [true,false]){
     const state={...db,history:[{at:"2026-12-16T14:10:00Z",sets:[{warm,reps:8}]}]};
     const item=status(state,"2026-12-16",calendarFacts(state));
     if(item.logged||item.locked!==!warm)throw Error("Unexpected external workout link");
   }
   return count;
 });
 assert.equal(cases,384);
 const agenda=(await state()).agenda;
 assert.deepEqual(Object.values(agenda).map(b=>b.split),["upper","lower","upper","lower"]);
 const list=await p.locator(".calendar-feature .forecast>span>span").allTextContents();
 assert.ok(list.length);
 await click("home");await p.waitForSelector(".hero [data-action=preview-booking]");
 assert.deepEqual(await p.locator(".agenda summary h3").allTextContents(),list);
 await check("planned-home");
 await click("preview-booking");await p.waitForSelector(".scheduled-preview");await check("planned-review");
 await p.click("#start-booking button.primary");await p.waitForSelector("#reps");await check("planned-session");
 assert.equal((await state()).live.session.scheduledFor,"2026-12-16");
 assert.deepEqual(await p.evaluate(async()=>{const m=await import("/model.js");return m.db.live.plan.slots.map(s=>m.names[s.id])}),list);
 assert.deepEqual(errors,[]);
 console.log("PASS week, home, preview, start, four widths");
});

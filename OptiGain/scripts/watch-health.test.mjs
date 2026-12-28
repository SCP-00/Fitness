import {run} from "./browser.mjs";
import assert from "node:assert/strict";
await run(async(browser,url)=>{
 const p=await browser.newPage({timezoneId:"America/Bogota"});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route(url+'/',r=>r.fulfill({contentType:"text/html",body:"<body></body>"}));
 await p.goto(url);
 await p.evaluate(async()=>{
   const {bindHealth,healthForm}=await import('/desktop/health.js');
   document.body.innerHTML='<dialog open><form>'+healthForm()+'<button class="primary">Guardar</button></form></dialog>';
   window.revision=1;window.reads=0;
   window.showOpenFilePicker=async()=>[{getFile:async()=>{
     window.reads++;
     if(window.revision<0)throw Error();
     const xml='<HealthData><Record type="HKQuantityTypeIdentifierStepCount" sourceName="Watch" value="'+window.revision+'000" unit="count" startDate="2026-12-15 10:00:00 -0500" endDate="2026-12-15 10:04:00 -0500"/></HealthData>';
     return new File([xml],"export.xml",{lastModified:window.revision});
   }}];
   bindHealth(document.querySelector('form'));
 });
 await p.click("[data-watch]");
 await p.waitForSelector(".primary:enabled",{timeout:4000});
 const first=await p.innerText(".health-preview");
 const focus=async n=>p.evaluate(v=>{window.revision=v;window.dispatchEvent(new Event("focus"))},n);
 await focus(2);
 await p.waitForFunction(old=>document.querySelector(".health-preview").innerText!==old&&
    !document.querySelector(".primary").disabled,first,{timeout:4000});
 assert.equal(await p.evaluate(()=>localStorage.length),0);
 await focus(-1);
 await p.waitForSelector(".primary:disabled",{timeout:3000});
 assert.equal(await p.innerText(".health-preview"),"");
 await p.evaluate(()=>document.querySelector('dialog').close());
 await focus(3);
 assert.equal(await p.evaluate(()=>window.reads),3);
 assert.deepEqual(errors,[]);
 console.log("PASS simulated file changes, explicit confirmation, revocation and close");
});

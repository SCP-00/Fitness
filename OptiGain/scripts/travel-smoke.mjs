import {run} from "./browser.mjs";
import {pack,unpack} from "../dist/desktop/portable.js";
import assert from "node:assert/strict";
globalThis.document=new EventTarget();
globalThis.window=new EventTarget();
Object.defineProperty(globalThis,"localStorage",{value:{getItem:()=>null},configurable:true});
const {portablePage}=await import("../dist/desktop/travel.js");
const password="Synthetic 123456";
const ticket={id:crypto.randomUUID(),day:"2026-12-22",location:"home",slots:[
 {id:"pullup",name:"Dominadas",sets:3,reps:5,rest:120,grams:0,choices:[[0,"Peso corporal"]],cue:"",unloading:false}
]};
const html=portablePage(Buffer.from(await pack(ticket,password)).toString("base64"));
await run(async(browser,url)=>{
 const p=await browser.newPage({timezoneId:"America/Bogota",viewport:{width:360,height:800}});
 const start=Date.parse("2026-12-22T15:00:00Z");
 await p.clock.setFixedTime(new Date(start));
 await p.route(url+"/",route=>route.fulfill({contentType:"text/html",body:html}));
 await p.goto(url);
 await p.fill("input[type=password]",password);
 await p.click("form button");
 const add=p.locator("[data-slot]");
 await add.click();
 await p.clock.setFixedTime(new Date(start+120000));
 await p.getByText("Empiezo la siguiente serie",{exact:true}).click();
 await p.clock.setFixedTime(new Date(start+141000));
 await p.waitForTimeout(700);
 await add.click();
 await p.clock.setFixedTime(new Date(start+300000));
 await p.waitForTimeout(700);
 await add.click();
 await p.waitForFunction(()=>document.querySelector("output").textContent.includes("Borrador cifrado"));
 const blob=await p.evaluate(key=>localStorage.getItem(key),"rb-"+ticket.id);
 const draft=await unpack(Uint8Array.from(Buffer.from(blob,"base64")).buffer,password);
 assert.deepEqual(draft.rows.map(x=>x.restSeconds),[undefined,120,undefined]);
 assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
 console.log("PASS measured 120 seconds, exclude set duration and unmarked intervals");
});

import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const p=await browser.newPage({reducedMotion:"reduce"});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push("network")});
 await p.goto(pathToFileURL(process.argv[2]).href);
 await p.click('[data-studio=pullup]');
 await p.waitForSelector('[data-ready=m-pullup]');
 await p.click('#compare-video summary');
 await p.setInputFiles('#compare-video input[accept="video/*"]',process.argv[3]);
 await p.waitForSelector('#compare-video canvas',{timeout:10000});
 await p.locator('#phase').evaluate(s=>{s.value=500;s.dispatchEvent(new Event("input"))});
 await p.waitForFunction(()=>{let v=document.querySelector('video');return !v.seeking&&Math.abs(v.currentTime/v.duration-.5)<.01});
 const canvas=p.locator('#compare-video canvas');
 for(let [x,y] of [[10,10],[10,45],[45,45]])await canvas.click({position:{x,y}});
 assert.match(await p.innerText('#compare-video output'),/90°/);
 console.log(await p.innerText("[data-result]"));
 await p.click("[data-save]",{timeout:2000});
 assert.match(await p.innerText("[data-log]"),/50 %/);
 await p.selectOption("#compare-video select:first-of-type","knee");
 assert.equal(await p.innerText("[data-log]"),"");
 const video=await p.locator("#compare-video video").evaluate(v=>({width:v.videoWidth,height:v.videoHeight,ms:Math.round(v.currentTime*1000)}));
 const pts=Array.from({length:33},()=>[.5,.5,.95]);
 const d=.3*Math.min(video.width,video.height);pts[12]=[.5,.5-d/video.height,.95];pts[16]=[.5+d/video.width,.5,.95];
 const hash=createHash("sha256").update(readFileSync(process.argv[3])).digest("hex");
 const track={format:"OptiGainPose1",sha256:hash,width:video.width,height:video.height,frames:[[0,null],[100,null],[video.ms,pts]]};
 await p.selectOption("#compare-video select:first-of-type","elbow");
 await p.click("[data-auto] summary");
 await p.setInputFiles("[data-track]",{name:"sample.pose.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(track))});
 await p.waitForFunction(()=>document.querySelector("[data-result]").textContent.includes("MediaPipe"),null,{timeout:5000});
 assert.match(await p.innerText("[data-result]"),/90°/);
 // Two projected elbow cycles over the same four-second sample.
 const frames=Array.from({length:81},(_,i)=>{
   const a=(100+45*Math.cos(i*Math.PI/20))*Math.PI/180;
   const q=pts.slice();
   q[16]=[.5+d*Math.sin(a)/video.width,.5-d*Math.cos(a)/video.height,.95];
   const pitch=(18+11*(1-Math.cos(i*Math.PI/20)))*Math.PI/180;
   q[26]=[.5,.25,.95];q[28]=[.5,.5,.95];
   q[32]=[.5+d*Math.cos(pitch)/video.width,.5+d*Math.sin(pitch)/video.height,.95];
   return [i*50,q];
 });
 if(video.ms>=2000){
   await p.setInputFiles("[data-track]",{name:"cycles.pose.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({...track,frames}))});
   await p.waitForFunction(()=>document.querySelectorAll("[data-cycles] button").length===2,null,{timeout:5000});
   assert.match(await p.innerText("[data-cycles]"),/°\/s hasta el giro/);
   assert.match(await p.innerText("[data-cycles]"),/Sin comparación bilateral/);
   await p.locator("[data-cycles] button").last().click();
   await p.waitForFunction(()=>Math.abs(document.querySelector("#compare-video video").currentTime-3)<.15);
   await p.selectOption("#compare-video select:first-of-type","ankle");
   assert.equal(await p.locator("[data-cycles] button").count(),0);
   await p.check("[data-pitch]");
   assert.equal(await p.locator("[data-cycles] button").count(),2);
   assert.match(await p.innerText("[data-cycles]"),/Inclinación del pie/);
   console.log("PASS two cycles, second turn and foot pitch");

 }
 await p.click("[data-disable]");
 await p.click('#compare-video > button:last-child');
 assert.equal(await canvas.isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log('PASS offline clip, phase sync, 3 landmarks, release');
}finally{await browser.close()}

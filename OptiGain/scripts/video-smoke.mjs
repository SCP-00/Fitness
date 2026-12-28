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
 await p.setInputFiles('#compare-video input[type=file]',process.argv[3]);
 await p.waitForSelector('#compare-video canvas',{timeout:10000});
 await p.locator('#phase').evaluate(s=>{s.value=500;s.dispatchEvent(new Event("input"))});
 await p.waitForFunction(()=>{let v=document.querySelector('video');return !v.seeking&&Math.abs(v.currentTime/v.duration-.5)<.01});
 const canvas=p.locator('#compare-video canvas');
 for(let [x,y] of [[10,10],[10,45],[45,45]])await canvas.click({position:{x,y}});
 assert.match(await p.innerText('#compare-video output'),/90°/);
 await p.click('#compare-video > button:last-child');
 assert.equal(await canvas.isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log('PASS offline clip, phase sync, 3 landmarks, release');
}finally{await browser.close()}

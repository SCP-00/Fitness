// CHROME_PATH=/path/to/chrome node scripts/studio-smoke.mjs /path/to/OptiGain-Estudio.html
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const browser=await chromium.launch({
  ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:"chrome"}),
  headless:true,args:["--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader"]
});
const issues=[];
try{
  const page=await browser.newPage({viewport:{width:1280,height:820},reducedMotion:"reduce"});
  page.on("pageerror",e=>issues.push(e.message));
  page.on("console",m=>{if(m.type()==="error")issues.push(m.text().slice(0,200))});
  page.on("request",r=>{if(/^https?:/.test(r.url()))issues.push("external request")});
  await page.goto(pathToFileURL(resolve(process.argv[2]||"OptiGain-Estudio.html")).href);
  await page.waitForSelector("#ready:text('Disponible sin conexión')");
  await page.click('[data-studio=pullup]');
  const ready=async key=>page.waitForSelector('[data-ready="'+key+'"]');
  await ready("m-pullup");
  await page.click("#turn");
  const held=await page.inputValue("#phase");
  assert.ok(Number(held)>500);
  await page.click("#alternatives button:first-of-type");
  await ready("m-scapular");
  assert.equal(await page.inputValue("#phase"),held);
  await page.click("#inspect");
  assert.equal(await page.inputValue("#detail"),"ClavicleL");
  await page.click("#inspect");
  assert.equal(await page.inputValue("#detail"),"");
  await page.setViewportSize({width:390,height:844});
  const keys=await page.locator("#clip option").evaluateAll(items=>items.map(n=>n.value));
  assert.equal(keys.length,59);
  for(const sex of ["f","m"]){
    if(await page.inputValue("#clip")==="rack")await page.selectOption("#clip","pullup");
    await page.selectOption("#avatar",sex);
    await ready(sex+"-"+await page.inputValue("#clip"));
    for(const id of keys){
      if(id==="rack"&&sex==="f")continue;
      await page.selectOption("#clip",id);
      await ready(id==="rack"?"rack":sex+"-"+id);
      if(id!=="rack"){
        await page.click("#turn");
        const overflow=await page.locator("#studio").evaluate(d=>d.scrollWidth-d.clientWidth);
        assert.ok(overflow<=1,id+" overflows by "+overflow);
        const cue=await page.textContent("#cue");
        assert.ok(cue.trim().length>8,"missing cue "+id);
        const dims=await page.locator("#viewport canvas").evaluate(c=>[c.width,c.height]);
        assert.ok(dims[0]>220&&dims[1]>220);
      }
      console.log(sex,id);
      assert.deepEqual(issues,[]);
    }
    await page.setViewportSize({width:1366,height:768});
  }
  await page.click("#dismiss");
  console.log("PASS all studio scenes");
}finally{await browser.close()}

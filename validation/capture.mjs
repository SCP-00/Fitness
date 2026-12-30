// Capture the actual offline viewer in an empty browser profile.
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const {chromium}=createRequire(new URL("../OptiGain/package.json",import.meta.url))("playwright-core");
const [file,folder,sex]=process.argv.slice(2);
assert.ok(file&&folder&&["m","f"].includes(sex),"Expected viewer.html, destination and m or f");
mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:["--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader"]});
try {
  const page=await browser.newPage({viewport:{width:1152,height:855},reducedMotion:"reduce"});
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.click("[data-studio=pullup]");
  await page.selectOption("#avatar",sex);
  await page.waitForSelector('[data-ready="'+sex+'-pullup"]');
  const clips=await page.locator("#clip option").evaluateAll(os=>os.filter(o=>o.value&&o.value!=="rack").map(o=>[o.value,o.textContent.trim()]));
  assert.ok(clips.length>=58);
  const canvas=page.locator("#viewport canvas").first();
  for(const [id,title] of clips){
    assert.match(id,/^[a-z0-9_-]+$/i);
    await page.selectOption("#clip",id);
    await page.waitForSelector('[data-ready="'+sex+'-'+id+'"]');
    let previous;
    for(const phase of ["prepare","turn"]){
      await page.click("#"+phase);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))));
      const image=await canvas.screenshot({path:resolve(folder,sex+"-"+id+"-"+phase+".jpg"),type:"jpeg",quality:88});
      assert.ok(image.length>3000 && !image.equals(previous??Buffer.alloc(0)),id+" "+phase);
      previous=image;
    }
    console.log(sex,id,title);
  }
  writeFileSync(resolve(folder,sex+".json"),JSON.stringify(clips));
} finally {await browser.close()}

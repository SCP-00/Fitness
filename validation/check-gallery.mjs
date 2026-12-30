import {createRequire} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const {chromium}=createRequire(new URL("../OptiGain/package.json",import.meta.url))("playwright-core");
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
try{
  const page=await browser.newPage({acceptDownloads:true});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  await page.goto(pathToFileURL(resolve(process.argv[2])).href);
  const size=await page.locator("#pick option").count();
  assert.ok(size>=58);
  const name=await page.innerText("h1");
  await page.fill("#memo","Control de apoyo");
  await page.click("#start");
  assert.equal(await page.inputValue("#memo"),"");
  await page.fill("#memo","Segunda nota");
  await page.click("#next");
  assert.equal(await page.inputValue("#memo"),"");
  await page.click("#back");
  assert.equal(await page.inputValue("#memo"),"Segunda nota");
  await page.click("#turn");
  assert.equal(await page.inputValue("#memo"),"Control de apoyo");
  const [download]=await Promise.all([page.waitForEvent("download"),page.click("#save")]);
  const notes=JSON.parse(readFileSync(await download.path(),"utf8")).observations;
  assert.deepEqual(notes.map(n=>[n.name,n.phase,n.note]),[[name,"Punto de giro","Control de apoyo"],[name,"Inicio","Segunda nota"]]);
  const decoded=await page.evaluate(async()=>{
    const images=clips.flatMap(c=>c.photos);
    const seen=new Map();
    for(const {id,photos} of clips)for(const [i,photo] of photos.entries()){
      const prev=seen.get(photo);
      if(prev){
        const pair=[id,prev.id].sort().join("/");
        if(prev.i!==i || !(["chest/parkpress","legpress/parklegs"].includes(pair) ||
            (pair==="pausesquat/squat" && i<2)))throw Error("Unexpected duplicate: "+pair);
      }
      seen.set(photo,{id,i});
    }
    for(const uri of images){
      const img=new Image();
      img.src=uri;
      await img.decode();
      if(img.naturalWidth<600)throw Error("Capture too small");
    }
    return images.length;
  });
  assert.equal(decoded,4*size);
  for(const width of [320,390,720,768,1280]){
    await page.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    if(process.env.REVIEW_CAPTURE)await page.screenshot({path:process.env.REVIEW_CAPTURE+width+".png",fullPage:true});
  }
  assert.deepEqual(errors,[]);
  console.log("PASS",decoded,"images, 5 widths, offline navigation and note export");
}finally{await browser.close()}

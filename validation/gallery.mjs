import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const [folder,out,revision]=process.argv.slice(2);
assert.match(revision,/^[a-f0-9]{7,40}$/);
const read=name=>readFileSync(resolve(folder,name));
const list=JSON.parse(read("m.json"));
assert.deepEqual(list,JSON.parse(read("f.json")));
assert.equal(new Set(list.map(r=>r[0])).size,list.length);
const entries=list.map(([id,name])=>{
  const photos=[];
  for(const phase of ["prepare","turn"])for(const sex of ["m","f"]){
    photos.push("data:image/jpeg;base64,"+read(sex+"-"+id+"-"+phase+".jpg").toString("base64"));
  }
  return {id,name,photos};
}).sort((a,b)=>a.name.localeCompare(b.name,"es"));
const html=readFileSync(new URL("review.html",import.meta.url),"utf8")
 .replaceAll("REVISION",revision)
 .replace("/*DATA*/",()=>JSON.stringify(entries).replaceAll("<","\\u003c"));
writeFileSync(out,html);
console.log(entries.length,"movements",entries.length*4,"pictures");

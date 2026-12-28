// Test the single-file build with the real ES module graph, before GPU display.
// node --experimental-vm-modules scripts/verify-portable.mjs output.html
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";
import {createHash} from "node:crypto";
const src=readFileSync(process.argv[2]||"OptiGain-Estudio.html","utf8");
const imports=JSON.parse(src.split("\nconst sources=").at(-1).split(";\nconst imports={}")[0]);
const hash=b=>createHash('sha256').update(b).digest("hex");
const assets={};
for(const key of ["m-detail","f-detail","rack"]){
  const b64=src.split('id="'+key+'">')[1].split('</script>')[0];
  const bytes=Buffer.from(b64,"base64");
  assert.equal(hash(bytes),hash(readFileSync("ui/studio/"+key+".glb")));
  assets[key]=bytes;
}
let click;
globalThis.document={addEventListener:(name,fn)=>{if(name==="click")click=fn}};
const graph=new Map();
for(const [name,code] of Object.entries(imports))
  graph.set("studio/"+name,new vm.SourceTextModule(code,{identifier:name}));
const loader=id=>{assert.ok(graph.has(id),id);return graph.get(id)};
for(const mod of graph.values())if(mod.status==="unlinked")await mod.link(loader);
for(const mod of graph.values())if(mod.status!=="evaluated")await mod.evaluate();
assert.equal(typeof click,"function");
assert.ok(imports["viewer.js"].includes("globalThis.optigainAsset("));
const {names}=loader("studio/model.js").namespace;
const {studioCue}=loader("studio/technique.js").namespace;
const {roles}=loader("studio/muscles.js").namespace;
const {studies}=loader("studio/studies.js").namespace;
const {references}=loader("studio/references.js").namespace;
for(const id in names){assert.ok(roles[id],id); assert.ok(studioCue(id),id)}
for(const id in studies){assert.ok(roles[studies[id].family]);assert.equal(studies[id].cues.length,2)}
for(const item of Object.values(references))assert.ok(item.watchUrl.startsWith("https://www.youtube.com/watch?v="));
console.log(graph.size,"modules",Object.keys(names).length,"movements",Object.keys(studies).length,"studies",Object.keys(references).length,"references",Object.keys(assets).length,"matching models");

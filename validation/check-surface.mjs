// A successful process alone does not guarantee that the audit covered every
// requested motion. Reject missing/duplicate rows and non-empty peak reports.
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {readFileSync} from "node:fs";
import {promisify} from "node:util";
import {studies} from "../OptiGain/ui/studio/studies.js";

const root=new URL("../OptiGain/",import.meta.url);
const ids=Object.keys({...JSON.parse(readFileSync(new URL("engine/src/roles.json",root),"utf8")),...studies});
const cases=new Set(ids.flatMap(id=>["m/"+id,"f/"+id]));
const n=33;
const run=promisify(execFile);
await run(process.execPath,["scripts/restore-rigs.mjs"],{cwd:root});
assert.ok(ids.length>=58);
const reports=await Promise.all([0,1,2].map(async level=>{
  const {stdout}=await run(process.execPath,["scripts/skin-audit.mjs"],{
    cwd:root,env:{...process.env,SEX:"mf",EFFORT:String(level),SAMPLES:String(n)}
  });
  const remaining=new Set(cases), flagged=[];
  for(const line of stdout.trim().split(/\r?\n/)){
    const r=JSON.parse(line);
    assert.equal(r.level,level);
    assert.equal(r.n,n);
    assert.ok(remaining.delete(r.sex+"/"+r.id),"Duplicate or unexpected case: "+line);
    if(Object.keys(r.peak).length)flagged.push(r);
  }
  assert.deepEqual([...remaining],[],"Missing avatar or movement at effort "+level);
  return flagged;
}));
console.log(JSON.stringify({motions:ids.length,combinations:cases.size*reports.length,poses:n*cases.size*reports.length,flagged:reports.flat()}));
if(reports.some(r=>r.length))process.exitCode=1;

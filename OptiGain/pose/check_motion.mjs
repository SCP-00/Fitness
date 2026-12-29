import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {angle} from "../ui/studio/comparison.js";
import {poseAt,validatePose} from "../ui/studio/poseTrack.js";
import {describeCycles} from "../ui/studio/cycles.js";
const [clip,labels]=process.argv.slice(2);
const reference=JSON.parse(readFileSync(labels));
const track=JSON.parse(readFileSync(clip+".pose.json"));
const {width,height}=track;
const frames=validatePose(track,createHash("sha256").update(readFileSync(clip)).digest("hex"),
  {videoWidth:width,videoHeight:height,duration:reference.at(-1)[0]/1000});
const expected=new Map(reference.map(([ms,row])=>[ms,angle([row[23],row[25],row[27]])]));
const samples=frames.map(([ms])=>{
  const p=poseAt(frames,ms/1000,"knee","L",width,height);
  return [ms,p.length===3?angle(p):null];
});
const errors=samples.filter(([,v])=>v!==null).map(([t,v])=>Math.abs(v-expected.get(t))).sort((a,b)=>a-b);
const referenceReps=describeCycles([...expected]);
const observed=describeCycles(samples);
const median=errors[Math.floor(errors.length/2)];
console.log(JSON.stringify({width,height,tracked:errors.length,total:samples.length,median,referenceReps,observed}));
assert.equal(referenceReps.length,2,"Reference contains two returns and an unfinished third descent");
assert.ok(errors.length>=samples.length*.85 && median<12,"Projected left knee tracking regression");
assert.equal(observed.length,referenceReps.length);
for(let i=0;i<observed.length;i++)assert.ok(Math.abs(observed[i].turn-referenceReps[i].turn)<=250);

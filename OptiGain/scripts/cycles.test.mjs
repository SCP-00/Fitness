import {test} from "node:test";
import assert from "node:assert/strict";
import {cycles} from "../ui/studio/cycles.js";
const clip=Array.from({length:65},(_,i)=>[50*i,150-45*(1-Math.cos(i*Math.PI/16))]);
test("two cycles in either direction, preserve timings",()=>{
 for(const sign of [-1,1]){
 const result=cycles(clip.map(([t,a])=>[t,sign*a]));
 assert.equal(result.length,2);
 assert.ok(result.every(x=>x.start<x.turn&&x.turn<x.end&&x.arc>=85));
 }
});
test("no invented returns across gaps, noise or a partial",()=>{
 assert.deepEqual(cycles(clip.slice(0,19)),[]);
 assert.deepEqual(cycles(clip.map(([t,a])=>[t,a/10])),[]);
 assert.deepEqual(cycles(clip.map(([t,a],i)=>[t,i%32===16?null:a])),[]);
});
import {describeCycles} from "../ui/studio/cycles.js";
test("slower return to turn, hidden opposite side and reduced range",()=>{
 function variant(amplitude){
   const series=clip.map(([t,a])=>[t,a,a+7]);
   for(let i=1;i<=64;i++)series.push([3200+50*i,150-amplitude*(1-Math.cos(i*Math.PI/32)),null]);
   return describeCycles(series);
 }
 const reps=variant(45);
 assert.equal(reps.length,3);
 assert.equal(reps[0].delta,7);
 assert.equal(reps[0].speedPct,undefined);
 assert.equal(reps[2].delta,null);
 assert.ok(reps[2].speedPct<=-40&&reps[2].speedPct>=-60);
 const partial=variant(30)[2];
 assert.ok(partial.rangePct<80);
 assert.equal(partial.speedPct,undefined);
});
import {footPitch} from "../ui/studio/cycles.js";
test("foot pitch counts small rises in profile and rejects foreshortening",()=>{
 const sample=(sign)=>clip.map(([ms,a])=>{
   const rad=(150-a)*.25*Math.PI/180;
   return [ms,footPitch([[50,0],[50,50],[50+sign*45*Math.cos(rad),50+45*Math.sin(rad)]])];
 });
 for(const sign of [-1,1]){
   const seq=sample(sign);
   assert.equal(describeCycles(seq).length,0);
   assert.equal(describeCycles(seq,14).length,2);
 }
 assert.equal(footPitch([[50,0],[50,50],[52,90]]),null);
});
test("steady five fps can show cycles but not reliable speed or laterality",()=>{
 const sparse=clip.map(([t,a])=>[t*4,a,a]);
 const reps=describeCycles(sparse);
 assert.equal(reps.length,2);
 assert.ok(reps.every(r=>r.speed===null&&r.delta===null));
 assert.equal(cycles(sparse.filter((_,i)=>i!==16)).length,1);
 assert.equal(cycles(sparse.map(([t,a])=>[t*2,a])).length,0);
 assert.equal(cycles(clip.map(([t,a],i)=>[t+(i>=16?150:0),a])).length,1);
});

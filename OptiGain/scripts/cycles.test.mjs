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

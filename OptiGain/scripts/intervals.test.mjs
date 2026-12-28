import test from "node:test";
import assert from "node:assert/strict";
import {intervals} from "../ui/desktop/intervals.ts";
const t=Date.parse("2026-01-02T00:00:00-05:00"),h=3600000;
test("sleep merges stages and subtracts awake intervals once",()=>{
 assert.deepEqual([...intervals([[t-h,t+7*h,1],[t,t+h,1],[t,t+h,0],[t,t+h,0]],true)],[["2026-01-02",7]]);
 assert.equal(intervals([[t,t+h,0]],true).size,0)
});
test("prorates overlapping steps across midnight without double-counting",()=>{
 const rows=[[t,t+2*h,100],[t-h,t+h,101],[t-h,t+h,101]];
 assert.deepEqual([...intervals(rows,false)],[["2026-01-01",51],["2026-01-02",100]]);
 assert.deepEqual([...intervals([[t,t,20],[t,t,20]],false)],[["2026-01-02",20]]);
});

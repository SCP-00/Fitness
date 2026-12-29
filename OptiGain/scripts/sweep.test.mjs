import {test} from "node:test";
import assert from "node:assert/strict";
import {sweep} from "./body-sweep.mjs";
const p=(x,y=0)=>({x,y,z:0});
test("detect a crossing entirely between disjoint frames",()=>{
 const hit=sweep(p(-1),p(1),p(1),p(-1),.12);
 assert.equal(hit.t,.5);assert.equal(hit.gap,-.12);
});
test("parallel motion, grazing and closest point outside the interval",()=>{
 assert.equal(sweep(p(0),p(1),p(0,1),p(1,1),1).gap,0);
 assert.equal(sweep(p(1),p(2),p(-1),p(-2),1).gap,1);
 assert.equal(sweep(p(-1),p(1),p(0,1),p(0,1),.25).gap,.75);
});

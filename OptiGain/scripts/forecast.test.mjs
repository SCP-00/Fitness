import test from "node:test";
import assert from "node:assert/strict";
import {forecast,usableReference} from "../ui/desktop/forecast.ts";
const date=d=>new Date(Date.UTC(2026,4,d,12)).toISOString();
function row(d,reps,fields={}) {
 const at=date(d);
 return {day:new Date(at).toDateString(),at,first:{id:"pullup",grams:0,reps,...fields}};
}
const predict=(h,d=25)=>forecast(h,"pullup",0,date(d));
const ramp=Array.from({length:8},(_,i)=>row(i+1,4+i));
test("latest value must beat rolling medians repeatedly on strictly later dates",()=>{
 assert.equal(predict(ramp.slice(0,2)),null);
 assert.equal(predict(ramp.slice(0,6)).useLast,false);
 const r=predict(ramp);
 assert.equal(r.tests,5);
 assert.equal(r.lastError,1);
 assert.ok(r.medianError>2&&r.useLast);
 assert.equal(r.mid,11);
 assert.deepEqual(predict(ramp.slice().reverse()),r);
});
test("one spike, missing days and repeated visits do not amplify confidence",()=>{
 const steady=[5,5,5,5,5,5,5,19].map((n,i)=>row(i+1,n));
 assert.equal(predict(steady).mid,5);
 assert.equal(predict(steady).useLast,false);
 assert.equal(predict(Array(10).fill(steady[1])),null);
 assert.equal(predict(ramp.slice(0,4)).mid,5.5);
});
test("exclude today's session, future results, warmups, external limits, unloads and different loads",()=>{
 const h=ramp.concat([row(9,100,{grams:5000}),row(10,100,{warm:true}),row(11,100,{unloading:true}),
   row(12,100,{limiter:"grip"}),row(13,100,{limiter:"core"}),row(14,100,{limiter:"general"}),
   row(15,100,{id:"chinup"}),row(25,100),row(27,100)]);
 assert.deepEqual(predict(h),predict(ramp));
 assert.ok(usableReference(row(1,4,{limiter:"target"}).first));
 assert.equal(predict(h,3),null);
});

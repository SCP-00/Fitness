import assert from 'node:assert/strict';
import {test} from 'node:test';
import {angle,follow} from '../ui/studio/comparison.js';
test("projected angle and degeneracy",()=>{
 assert.equal(angle([[0,10],[0,0],[10,0]]),90);
 assert.equal(angle([[1,1],[1,1],[20,0]]),null);
});
test("track translated texture and reject missing evidence",()=>{
 const frame=new Uint8Array(4096), shifted=frame.slice(),blank=frame.slice();
 for(let i=0;i<frame.length;i++)frame[i]=((i*71)^(i*i>>4))&255;
 shifted.set(frame.subarray(0,3900),131);
 assert.deepEqual(follow(frame,shifted,64,64,[30,30]),[33,32]);
 assert.equal(follow(blank,blank,64,64,[30,30]),null);
 assert.equal(follow(frame,blank,64,64,[30,30]),null);
 assert.equal(follow(frame,frame,64,64,[0,0]),null);
});
import {compareAngles,phaseAt} from "../ui/studio/comparison.js";
test("joint angle is invariant to scale and translation, not camera perspective",()=>{
 const sample=[[0,40],[0,0],[40,0]];
 const result=compareAngles(sample,[[30,90],[30,30],[90,30]]);
 assert.equal(result.diff,0);
 assert.equal(compareAngles(sample,[[0,4],[0,0],[40,0]]),null);
 assert.equal(compareAngles(sample,null),null);
 assert.equal(compareAngles(sample,[[0,-30],[0,0],[0,30]]).diff,-90);
});
test("bidirectional time mapping anchors the reversal",()=>{
 for(const v of [0,.01,.3,.5,.75,.99,1]){
   const u=phaseAt(v,.3,.56);
   assert.ok(Math.abs(phaseAt(u,.56,.3)-v)<1e-8);
 }
});

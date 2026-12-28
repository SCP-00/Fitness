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

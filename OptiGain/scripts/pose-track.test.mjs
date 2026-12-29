import {test} from "node:test";
import assert from "node:assert/strict";
import {validatePose,poseAt} from "../ui/studio/poseTrack.js";
const video={videoWidth:640,videoHeight:480,duration:4};
const points=Array.from({length:33},(_,i)=>[i/40,.6,.9]);
const demo={format:"OptiGainPose1",sha256:"a",width:640,height:480,frames:[[0,points],[60,points],[120,null]]};
test("reject mismatched sources, dimensions and timestamps",()=>{
 assert.throws(()=>validatePose(demo,"b",video));
 assert.throws(()=>validatePose({...demo,width:720},"a",video));
 assert.throws(()=>validatePose({...demo,frames:[...demo.frames,[110,points]]},"a",video));
});
test("follow selected side, hide gaps and low visibility",()=>{
 const q=validatePose(demo,"a",video);
 assert.deepEqual(poseAt(q,.05,"elbow","R",400,300),[[120,180],[140,180],[160,180]]);
 assert.deepEqual(poseAt(q,.12,"elbow","R",400,300),[]);
 assert.deepEqual(poseAt(q,2,"elbow","L",400,300),[]);
 const bad=structuredClone(q);bad[0][1][13][2]=.2;
 assert.deepEqual(poseAt(bad,0,"elbow","L",400,300),[]);
});

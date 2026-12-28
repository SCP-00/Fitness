import {test} from "node:test";
import assert from "node:assert/strict";
import {coachStudy} from "../ui/desktop/coachStudy.ts";
const state={technique:3,gear:{home:{single:[5000]}},history:[]};
const now=Date.UTC(2026,11,28);
const decide=(id,opts={},energy="ready",blocked=[])=>coachStudy({id,group:"pull",low:5,high:10,sets:2,grams:0,options:[5000],...opts},state,"home",energy,blocked,now)?.id;
function setup(id,grams=0){
  state.history=[1,4].map(d=>({at:new Date(now-d*86400000).toISOString(),location:"home",
    sets:[{id,warm:true,reps:1},...Array.from({length:2},()=>({id,grams,reps:10,rir:2}))]}));
}
test("two comparable sessions, warmups excluded",()=>{
  for(const [id,expected] of Object.entries({pullup:"holdpull",singlecalf:"supportedcalf",calf:"soleusraise",dbcalf:"singlecalf"})){
    setup(id,id==="dbcalf"?5000:0);
    assert.equal(decide(id),expected);
    assert.equal(decide(id,{dose:{action:"deload"}}),undefined);
    assert.equal(decide(id,{},"low"),undefined);
    assert.equal(decide(id,{},"ready",["pull"]),undefined);
    state.history[1].sets[1].rir=null;assert.equal(decide(id),undefined);
  }
});
test("low first set, equipment and recent history",()=>{
  setup("pullup");state.history[0].sets[1].reps=3;assert.equal(decide("pullup"),"scapular");
  setup("singlecalf");state.gear.home.single=[];assert.equal(decide("singlecalf"),undefined);
  setup("pullup");state.history[1].location="gym";assert.equal(decide("pullup"),undefined);
});

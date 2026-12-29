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
import {adaptCalves} from "../ui/desktop/coachStudy.ts";
test("engine replan uses an independent bodyweight prescription and respects overrides",async()=>{
 setup("dbcalf",5000);state.goal="muscle";
 const slot={id:"dbcalf",group:"calves",gear:"dumbbells",sets:2,low:5,high:10,grams:5000,reason:"limit",options:[5000],alternatives:[{id:"singlecalf"}]};
 const plan={slots:[slot]},trial={slots:[{id:"singlecalf",group:"calves",gear:"body",grams:0,sets:2}]};
 const choose=(preferred={},p=trial)=>adaptCalves(plan,state,"home","ready",[],preferred,async()=>p,now);
 assert.equal((await choose()).slots[0].coachSwitch,"dbcalf");
 assert.equal((await choose({},{slots:[{...trial.slots[0],grams:null,options:[0]}]})).slots[0].coachSwitch,"dbcalf");
 assert.equal(await choose({calves:"dbcalf"}),plan);
 assert.equal(await choose({},{slots:[{...trial.slots[0],grams:5000}]}),plan);
 assert.equal(await choose({},{slots:[{...trial.slots[0],sets:3}]}),plan);
 assert.equal(plan.slots[0].grams,5000);
 state.history[1].at=state.history[0].at;
 assert.equal(await choose(),plan);
});
test("grip feedback is a manual suggestion even on an easy set",()=>{
 setup("dbcalf",5000);
 state.history[0].sets[1].limiter="grip";
 const advice=coachStudy({id:"dbcalf",group:"calves",sets:2,high:10,options:[5000]},state,"home","ready",[],now);
 assert.equal(advice.manual,true);
 assert.equal(advice.id,"singlecalf");
});
import {limiterPattern} from "../ui/desktop/coachStudy.ts";
test("feedback counts days at same load, ignores warmup, missing data and deload",()=>{
 const row={id:"dbcalf",grams:5000,limiter:"grip"};
 const history=[1,1,2,3,4,5,6,7,8,60].map((d,i)=>({at:new Date(now-d*86400000).toISOString(),location:i===8?"gym":"home",
 sets:[{...row,warm:i===4,unloading:i===5,grams:i===6?6000:5000,limiter:i===7?undefined:"grip"}]}));
 assert.match(limiterPattern({history},"dbcalf","home",5000,now),/agarre en 3 de 3.*Se repite/);
 assert.equal(limiterPattern({history},"dbcalf","home",7000,now),"");
});
test("a previous grip limit cannot confirm a new high-rep day",()=>{
  setup("dbcalf",5000);
  state.history[1].sets[1].limiter="grip";
  assert.equal(decide("dbcalf",{grams:5000}),undefined);
  state.history[1].sets[1].limiter="target";
  assert.equal(decide("dbcalf",{grams:5000}),"singlecalf");
});

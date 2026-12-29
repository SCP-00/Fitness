// Public synthetic data only. The actual app never ships this fixture.
import {pack,unpack} from "../ui/desktop/portable.ts";
import {writeFileSync,readFileSync} from "node:fs";
import assert from "node:assert/strict";
const pass="Prueba pública 🏋️";
const day=new Date().toISOString().slice(0,10);
const ticket={id:crypto.randomUUID(),day,location:"home",slots:[
  {id:"pullup",name:"Dominadas",sets:3,reps:5,rest:150,grams:null,choices:[[0,"Peso corporal"]],cue:"Ejemplo",unloading:false}
]};
const dir=process.argv[3];
if(process.argv[2]==="create"){
  writeFileSync(dir+"/sample.ogplan",await pack(ticket,pass));
}else{
  const read=name=>unpack(Uint8Array.from(readFileSync(dir+"/"+name)).buffer,pass);
  const original=await read("sample.ogplan");
  const {kind,session}=await read("sample.rbs");
  assert.equal(kind,"RB-session-1");
  assert.equal(session.id,original.id);
  assert.equal(session.location,original.location);
  assert.equal(session.sets.length,2);
  assert.equal(session.sets[0].warm,true);
  assert.equal(session.sets[0].limiter,undefined);
  assert.equal(session.sets[1].limiter,"grip");
  assert.equal(session.sets[1].warm,false);
  for(const row of session.sets){
    assert.equal(row.rir,null);
    assert.equal(row.plannedGrams,null);
    assert.equal(row.at,new Date(row.at).toISOString());
    assert.equal(row.grams,0);
    assert.equal(row.reps,5);
  }
}

import {test} from "node:test";
import assert from "node:assert/strict";
import {crc32,deflateRawSync} from "node:zlib";
import {healthInput} from "../ui/desktop/healthArchive.ts";

const xml='<HealthData locale="es_CO"><Record sourceName="Reloj"/></HealthData>';
function zip(entries,flags=0){
  const parts=[],dir=[];
  let offset=0;
  for(const [filename,text,method=8] of entries){
    const name=Buffer.from(filename),bytes=Buffer.from(text),payload=method===8?deflateRawSync(bytes):bytes;
    const head=Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50);head.writeUInt16LE(20,4);head.writeUInt16LE(flags,6);head.writeUInt16LE(method,8);
    head.writeUInt32LE(crc32(bytes),14);head.writeUInt32LE(payload.length,18);
    head.writeUInt32LE(bytes.length,22);head.writeUInt16LE(name.length,26);
    const central=Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);head.copy(central,6,4,30);central.writeUInt32LE(offset,42);
    dir.push(central,name);parts.push(head,name,payload);
    offset+=30+name.length+payload.length;
  }
  const end=Buffer.alloc(22),cd=Buffer.concat(dir);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...parts,cd,end]);
}
async function decode(bytes){
  const src=await healthInput(new File([bytes],"Salud.ZIP"));
  return new Response(src.stream()).text();
}
test("Reads one deflated export without including routes or clinical files",async()=>{
  const data=zip([["apple_health_export/workout-routes/w.gpx","unrelated"],["apple_health_export/export.xml",xml],["apple_health_export/export_cda.xml","ignore"]]);
  assert.equal(await decode(data),xml);
});
test("Supports stored Spanish XML plus uncompressed original",async()=>{
  assert.equal(await decode(zip([["Salud/exportar.xml",xml,0]])),xml);
  const f=new File([xml],"export.xml"); assert.equal(await healthInput(f),f);
});
test("Rejects ambiguous, encrypted, missing, unsafe and unsupported entries",async()=>{
  for(const data of [zip([["export.xml",xml],["exportar.xml",xml]]),zip([["../export.xml",xml]]),
    zip([["export.xml",xml]],1),zip([["export.xml",xml,9]]),zip([["record.xml",xml]]),Buffer.alloc(5)])
    await assert.rejects(decode(data));
});
test("Checks local names, CRC, declared lengths, and decompression limit",async()=>{
  const original=zip([["export.xml",xml,0]]);
  for(const pos of [30,41,original.length-22-56+24,original.length-22-56+16]){
    const altered=Buffer.from(original);altered[pos]^=1;
    await assert.rejects(decode(altered));
  }
  const oversized=zip([["export.xml",xml]]);
  oversized.writeUInt32LE(512*1024*1024+1,oversized.length-22-56+24);
  await assert.rejects(decode(oversized),/512/);
});

// node --experimental-strip-types --test scripts/backup-zip.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {wrapBackup,readBackup} from '../ui/desktop/backupZip.ts';

test('ZIP round trip, known CRC and corruption checks',()=>{
  const original=new TextEncoder().encode('123456789');
  const data=wrapBackup(original);
  assert.equal(new DataView(data.buffer).getUint32(14,true),0xcbf43926);
  assert.deepEqual(new Uint8Array(readBackup(data.buffer)),original);
  assert.equal(readBackup(original.buffer),original.buffer);
  for(const i of [8,30,42,data.length-1]){
    const bad=data.slice();
    bad[i]^=1;
    assert.throws(()=>readBackup(bad.buffer));
  }
  assert.throws(()=>readBackup(data.slice(0,-1).buffer));
});

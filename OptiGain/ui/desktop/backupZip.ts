// ZIP32 STORE. One fixed entry containing the already encrypted FBB1 file.
const entry = "OptiGain.fbb";
function crc32(bytes: Uint8Array) {
  let c=0xffffffff;
  for(const b of bytes){
    c ^= b;
    for(let j=0;j<8;j++) c=(c>>>1)^((c&1)?0xedb88320:0);
  }
  return (c^0xffffffff)>>>0;
}
export function wrapBackup(bytes: Uint8Array){
  const n=entry.length, size=bytes.length, cd=30+n+size, end=cd+46+n;
  const out=new Uint8Array(end+22), v=new DataView(out.buffer);
  const u16=(i:number,x:number)=>v.setUint16(i,x,true);
  const u32=(i:number,x:number)=>v.setUint32(i,x,true);
  const crc=crc32(bytes);
  u32(0,0x04034b50);u32(cd,0x02014b50);u16(cd+4,20);
  for(const i of [4,cd+6]){
    u16(i,20);u16(i+8,33);
    u32(i+10,crc);u32(i+14,size);u32(i+18,size);u16(i+22,n);
  }
  for(let i=0;i<n;i++)out[30+i]=out[cd+46+i]=entry.charCodeAt(i);
  out.set(bytes,30+n);
  u32(end,0x06054b50);u16(end+8,1);u16(end+10,1);
  u32(end+12,46+n);u32(end+16,cd);
  return out;
}
export function readBackup(buffer:ArrayBuffer){
  const bytes=new Uint8Array(buffer);
  if(bytes[0]!==80||bytes[1]!==75)return buffer;
  const content=bytes.slice(30+entry.length,bytes.length-68-entry.length);
  const expected=wrapBackup(content);
  if(expected.length!==bytes.length||!expected.every((x,i)=>bytes[i]===x))throw Error("zip");
  return content.buffer;
}

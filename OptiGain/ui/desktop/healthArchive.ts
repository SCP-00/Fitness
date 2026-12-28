// Apple Health ZIP32 reader. Only the designated XML stream is decompressed.
// Never unpack user-controlled paths, ECG files, photos, or location tracks.
const limit = 512 * 1024 * 1024;
const fallback = "Elige el XML principal de Salud ya descomprimido (export.xml o exportar.xml).";
const bad = () => new Error("ZIP incompleto o no compatible. " + fallback);
const table = Uint32Array.from({length:256},(_,i)=>{
  let x=i;
  for(let n=0;n<8;n++) x=(x>>>1)^((x&1)?0xedb88320:0);
  return x>>>0;
});
type Entry = {offset:number; packed:number; length:number; method:number; crc:number; name:string};
async function readZip(file:Blob) {
  const tail = new DataView(await file.slice(-65557).arrayBuffer());
  let end=tail.byteLength-22;
  while(end>=0 && (tail.getUint32(end,true)!==0x06054b50 ||
    end+22+tail.getUint16(end+20,true)!==tail.byteLength))end--;
  if(end<0||tail.getUint32(end+4,true)!==0)throw bad();
  const count=tail.getUint16(end+10,true), size=tail.getUint32(end+12,true), start=tail.getUint32(end+16,true);
  if(!count||count>=65535||tail.getUint16(end+8,true)!==count||size>16*1024*1024||
    start+size!==file.size-tail.byteLength+end)throw bad();
  const dir=new DataView(await file.slice(start,start+size).arrayBuffer());
  const decoder=new TextDecoder();
  let pos=0, item:Entry|undefined;
  for(let i=0;i<count;i++){
    if(pos+46>size||dir.getUint32(pos,true)!==0x02014b50)throw bad();
    const nameLen=dir.getUint16(pos+28,true);
    const next=pos+46+nameLen+dir.getUint16(pos+30,true)+dir.getUint16(pos+32,true);
    if(next>size)throw bad();
    const name=decoder.decode(new Uint8Array(dir.buffer,pos+46,nameLen));
    if(/^(?:[^/\\]+\/)?export(?:ar)?\.xml$/i.test(name)&&!name.startsWith("..")&&!name.includes("\0")){
      if(item)throw Error("Hay más de un XML principal. "+fallback);
      if((dir.getUint16(pos+8,true)&1)||dir.getUint16(pos+34,true))throw bad();
      item={name,method:dir.getUint16(pos+10,true),crc:dir.getUint32(pos+16,true),packed:dir.getUint32(pos+20,true),
        length:dir.getUint32(pos+24,true),offset:dir.getUint32(pos+42,true)};
    }
    pos=next;
  }
  if(!item||pos!==size||![0,8].includes(item.method)||!item.packed||item.offset+30>start)throw bad();
  const {offset,method,crc,packed,length,name}=item;
  if(length>limit)throw Error("El XML del ZIP supera los 512 MiB. "+fallback);
  const local=new DataView(await file.slice(offset,offset+30).arrayBuffer());
  if(local.getUint32(0,true)!==0x04034b50||(local.getUint16(6,true)&1)||local.getUint16(8,true)!==method)throw bad();
  const nameLen=local.getUint16(26,true), data=offset+30+nameLen+local.getUint16(28,true);
  if(data+packed>start||(method===0&&packed!==length)||
     decoder.decode(await file.slice(offset+30,offset+30+nameLen).arrayBuffer())!==name)throw bad();
  const payload=file.slice(data,data+packed);
  return {stream(){
    let total=0, sum=0xffffffff;
    const raw=payload.stream();
    let chunks:ReadableStream<Uint8Array>=raw;
    if(method===8){
      try{chunks=raw.pipeThrough(new DecompressionStream("deflate-raw"))}
      catch{throw Error(fallback)}
    }
    return chunks.pipeThrough(new TransformStream<Uint8Array,Uint8Array<ArrayBuffer>>({
      transform(chunk,controller){
        total+=chunk.length;
        if(total>length)throw bad();
        for(const byte of chunk)sum=(sum>>>8)^table[(sum^byte)&255];
        controller.enqueue(new Uint8Array(chunk));
      },
      flush(){if(total!==length||((sum^0xffffffff)>>>0)!==crc)throw bad()}
    }));
  }};
}

export async function healthInput(file: File): Promise<Pick<File,"stream">> {
  if(!/\.zip$/i.test(file.name))return file;
  return readZip(file);
}

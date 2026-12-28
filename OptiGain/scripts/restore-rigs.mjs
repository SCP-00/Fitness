// Original Blender GLBs are stored in ordered chunks. Verify before publishing
// a file and never silently replace a locally edited athlete.
import { existsSync, readFileSync, writeFileSync, readdirSync, linkSync, unlinkSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root=fileURLToPath(new URL("../",import.meta.url));
const dir=join(root,"assets/rig");
const hash=b=>createHash("sha256").update(b).digest("hex");
const expected={
  m:"a956487063dd48af37478c2242b3a115060ceca96dc1729bc4623cba26cfa824",
  f:"e401987c3757a7e389c1ab535b8a976737ffbf696e1caf03764eeb633b1ce422"
};
for(const [sex,sha] of Object.entries(expected)){
  const file="athlete-"+sex+".glb", target=join(root,"ui/studio",sex+"-detail.glb");
  if(existsSync(target)){
    if(hash(readFileSync(target))!==sha)throw Error("Modelo local diferente. Conserva tus cambios y revisa "+target);
    continue;
  }
  const parts=readdirSync(dir).filter(f=>f.startsWith(file+".part-")).sort();
  const bytes=Buffer.concat(parts.map(p=>readFileSync(join(dir,p))));
  if(hash(bytes)!==sha)throw Error("Faltan partes o hay un error de integridad en "+file);
  const stage=target+"."+randomUUID()+".tmp";
  writeFileSync(stage,bytes,{flag:"wx"});
  try{linkSync(stage,target)}finally{unlinkSync(stage)}
  console.log("GLB verificado",file,bytes.length);
}

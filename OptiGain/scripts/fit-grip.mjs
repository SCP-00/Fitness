import { athlete } from "./studio-fixture.mjs";
import * as T from "../ui/studio/three.module.js";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const output = fs.mkdtempSync(join(tmpdir(), "optigain-fit-"));
try {
  for (const bare of [false, true])
    for (const sex of "mf") {
      const a = (await athlete(sex))(),
        s = a.scene,
        m = s.getObjectByName(sex === "m" ? "Tripo_Man" : "Tripo_Woman");
      const mix = new T.AnimationMixer(s);
      mix.clipAction(a.animations.find((c) => c.name === "Grip")).play();
      mix.setTime(2);
      if (bare) m.morphTargetInfluences.fill(0);
      for (const side of "LR")
        s.getObjectByName("Load" + side).scale.setScalar(1);
      s.updateMatrixWorld(true);
      m.skeleton.update();
      const { position, skinIndex, skinWeight } = m.geometry.attributes,
        idx = m.geometry.index.array;
      for (const side of "LR") {
        const frame = s
          .getObjectByName("Load" + side)
          .matrixWorld.clone()
          .invert()
          .multiply(m.matrixWorld);
        const pts = {},
          v = new T.Vector3(),
          faces = [];
        for (let i = 0; i < position.count; i++) {
          const p = m.getVertexPosition(i, v).applyMatrix4(frame);
          if (Math.abs(p.y) > 0.085 || Math.hypot(p.x, p.z) > 0.098) continue;
          const sk = m.skeleton,
            blend = new T.Matrix4().multiplyScalar(0);
          let name = "",
            bw = 0;
          for (let k = 0; k < 4; k++) {
            const w = skinWeight.getComponent(i, k);
            if (!w) continue;
            const b = skinIndex.getComponent(i, k);
            if (w > bw) {
              name = sk.bones[b].name;
              bw = w;
            }
            const mat = new T.Matrix4().multiplyMatrices(
              sk.bones[b].matrixWorld,
              sk.boneInverses[b],
            );
            for (let j = 0; j < 16; j++)
              blend.elements[j] += w * mat.elements[j];
          }
          const mat = frame
            .clone()
            .multiply(m.bindMatrixInverse)
            .multiply(blend)
            .multiply(m.bindMatrix);
          pts[i] = [
            p.toArray(),
            name,
            new T.Matrix3().setFromMatrix4(mat).elements,
            new T.Vector3().fromBufferAttribute(position, i).toArray(),
          ];
        }
        for (let i = 0; i < idx.length; i += 3) {
          let f = [idx[i], idx[i + 1], idx[i + 2]];
          if (f.every((n) => pts[n])) faces.push(f);
        }
        fs.writeFileSync(
          join(output, (bare ? "rest-" : "") + sex + side + ".json"),
          JSON.stringify([pts, faces]),
        );
      }
    }

  const solver = fileURLToPath(new URL("./fit-grip.py", import.meta.url));
  const run = spawnSync(process.env.PYTHON || "python", [solver, output], {
    stdio: "inherit",
    env: { ...process.env, OPENBLAS_NUM_THREADS: "1" },
  });
  if (run.error || run.status !== 0)
    throw run.error || Error("Grip fit failed");
} finally {
  fs.rmSync(output, { recursive: true, force: true });
}

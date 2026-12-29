// Compare the two closed poses within a 71 mm axial by 50 mm radial window.
// Count crossing faces once per hand, not per sampled frame.
import { athlete } from "./studio-fixture.mjs";
import { exercise } from "../ui/studio/exercise.js";
import * as T from "../ui/studio/three.module.js";
for (const sex of "mf") {
  const spawn = await athlete(sex);
  for (const mode of ["Grip", "pullup"]) {
    let a = spawn(),
      s = a.scene,
      m = s.getObjectByName(sex === "m" ? "Tripo_Man" : "Tripo_Woman");
    if (mode === "Grip") {
      const mix = new T.AnimationMixer(s);
      mix.clipAction(a.animations.find((c) => c.name === "Grip")).play();
      mix.setTime(2);
      for (const side of "LR")
        s.getObjectByName("Load" + side).scale.setScalar(1);
    } else exercise(a, "pullup", () => 1);
    s.updateMatrixWorld(true);
    m.skeleton.update();
    for (const side of "LR") {
      let inv = s
          .getObjectByName("Load" + side)
          .matrixWorld.clone()
          .invert()
          .multiply(m.matrixWorld),
        v = new T.Vector3(),
        pts = [],
        idx = m.geometry.index.array;
      for (let i = 0; i < m.geometry.attributes.position.count; i++)
        pts.push(m.getVertexPosition(i, v).applyMatrix4(inv).clone());
      let radial = 1,
        near = 1,
        total = 0,
        worst;
      for (let i = 0; i < idx.length; i += 3) {
        let tri = [pts[idx[i]], pts[idx[i + 1]], pts[idx[i + 2]]];
        if (
          !tri.every(
            (v) => Math.abs(v.y) < 0.071 && Math.hypot(v.x, v.z) < 0.05,
          )
        )
          continue;
        const p = tri.map((v) => new T.Vector3(v.x, 0, v.z));
        let d = new T.Triangle(...p)
          .closestPointToPoint(new T.Vector3(), v)
          .length();
        near = Math.min(near, ...p.map((x) => x.length()));
        if (d < 0.014) total++;
        if (d < radial) {
          radial = d;
          worst = [
            i / 3,
            ...tri.map((o) =>
              o
                .toArray()
                .map((x) => Math.round(x * 1000))
                .join(","),
            ),
          ];
        }
      }
      console.log(
        sex,
        mode,
        side,
        near.toFixed(5),
        radial.toFixed(5),
        total,
        worst,
      );
    }
  }
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { crosses } from "./faces.mjs";
import { Vector3 } from "../ui/studio/three.module.js";
const tri = (y) => [
  new Vector3(-2, y, -2),
  new Vector3(2, y, -2),
  new Vector3(0, y, 2),
];
test("triangle interior can cross a finite shaft or a seat even if all corners clear", () => {
  for (const shape of [
    { radiusTop: 0.25, height: 2 },
    { width: 0.5, height: 2, depth: 0.5 },
  ]) {
    assert.ok(crosses(tri(0), shape, 1, 0.01));
    assert.ok(!crosses(tri(1.2), shape, 1, 0.01));
    assert.ok(!crosses(tri(0.995), shape, 1, 0.01));
    assert.ok(
      !crosses(
        tri(0).map((p) => p.addScalar(4)),
        shape,
        1,
        0.01,
      ),
    );
  }
});

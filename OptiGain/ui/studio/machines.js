import { Vector3 } from "./three.module.js";
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const X = V(1),
  steel = 0x8596aa,
  frame = 0x42556c,
  pad = 0x23394c,
  accent = 0xb5e550,
  trim = 0x459a99;

export const isKneeMachine = (id) => id === "legextension" || id === "legcurl";

// The rest axes are not vertical. The regression measures the resulting joint
// angles from the loaded skeletons, not just the rotation parameters here.
export function kneePose(id, t) {
  const shin = 1.449 * (id === "legextension" ? t : 1 - t);
  return { lean: -0.105, thigh: 1.535, shin, foot: -shin };
}

export function machineProps({ id, t, pos, part, block, stick }) {
  const curl = id === "legcurl";
  const knee = pos("ShinL").setX(0),
    ankle = pos("ShoeL").setX(0);
  // Match the calibrated pads to the knee spacing of each shipped rig.
  const narrow = pos("ShinL").distanceTo(pos("ShinR")) < 0.2;
  const offset = curl ? (narrow ? -.0885 : -0.121) : narrow ? 0.099 : 0.089;
  const h = narrow ? .001 : (curl ? -.023 : -.020),
    retainerY = narrow ? 0.718 : 0.702;
  const d = ankle.clone().sub(knee).normalize();
  // A fixed-radius lever about the knee. The contact normal reverses on
  // changing station. Recompute from the rig to allow different tibia lengths.
  const roller = knee
    .clone()
    .lerp(ankle, curl || !narrow ? 0.79 : 0.64)
    .addScaledVector(V(0, d.z, -d.y), offset);
  const side = (p, x) => p.clone().setX(x);
  block("seat", V(0, 0.437 + h, -0.155), [0.415, 0.082, 0.368], pad).name =
    "MachineSeat";
  block("seatTrim", V(0, 0.394 + h, -0.155), [0.402, 0.014, 0.352], trim);
  block("back", V(0, 0.837, narrow ? -.437 : -.409), [0.367, 0.65, 0.083], pad).rotation.x =
    -0.105;
  part("spine", V(0, 0.08, -.39), V(0, 1.11, -.51), 0.038, frame);
  block("post", V(0, 0.217, -0.147), [0.096, 0.353, 0.104], steel);
  block("beam", V(0, 0.058, -0.19), [0.074, 0.082, 0.52], frame);
  for (const z of [-0.49, 0.123]) {
    block("rail" + z, V(0, 0.045, z), [0.693, 0.062, 0.073], frame);
    for (const i of [-1, 1])
      block(
        "rubber" + z + i,
        V(0.321 * i, 0.016, z),
        [0.085, 0.032, 0.102],
        pad,
      );
  }
  for (const i of [-1, 1]) {
    const handle = V(0.267 * i, 0.663, -0.083);
    stick("grip" + i, handle, X, 0.164, 0.014, pad).name = "MachineGrip" + i;
    stick("tip" + i, side(handle, 0.195 * i), X, 0.008, 0.016, trim);
    part(
      "support" + i,
      side(handle, 0.349 * i),
      V(0.32 * i, 0.047, 0.123),
      0.021,
      frame,
    );
    const pivot = side(knee, 0.251 * i);
    part("brace" + i, V(0.319 * i, 0.045, 0.123), pivot, 0.025, steel);
    part("arm" + i, pivot, side(roller, 0.251 * i), 0.022, frame);
    stick("joint" + i, pivot, X, 0.064, 0.06, frame).name = "Pivot" + i;
    stick("cap" + i, side(knee, 0.286 * i), X, 0.011, 0.03, accent);
    if (curl)
      part(
        "restSupport" + i,
        pivot,
        V(0.234 * i, retainerY, 0.046),
        0.016,
        steel,
      );
  }
  stick("shaft", roller, X, 0.533, 0.018, steel);
  stick("cushion", roller, X, 0.426, 0.055, pad).name = "KneeRoller";
  for (const i of [-1, 1])
    stick("trim" + i, side(roller, i * 0.216), X, 0.008, 0.055, trim);
  if (curl) {
    stick("retainer", V(0, retainerY, 0.046), X, 0.468, 0.019, steel);
    stick("thighPad", V(0, retainerY, 0.046), X, 0.423, 0.048, pad).name =
      "ThighPad";
  }
  // The selector pin travels with the selected plates only.
  block("rack", V(-0.317, 0.052, -0.49), [0.224, 0.081, 0.153], frame);
  block("rackTop", V(-0.317, 0.975, -0.49), [0.224, 0.062, 0.153], frame);
  for (const i of [-1, 1])
    part(
      "guide" + i,
      V(-0.317 + i * 0.071, 0.09, -0.49),
      V(-0.317 + i * 0.071, 0.97, -0.49),
      0.009,
      steel,
    );
  for (let j = 0; j < 12; j++)
    block(
      "plate" + j,
      V(-0.317, 0.116 + 0.047 * j + (j >= 7 ? 0.25 * t : 0), -0.49),
      [0.195, 0.043, 0.126],
      j === 7 ? trim : pad,
    );
  part(
    "pin",
    V(-0.414, 0.445 + 0.25 * t, -0.49),
    V(-0.443, 0.445 + 0.25 * t, -0.49),
    0.015,
    accent,
  );
}

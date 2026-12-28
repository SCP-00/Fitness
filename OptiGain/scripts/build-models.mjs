// Generates the local 3D substitutes used by ui/studio/viewer.js:
//   ui/studio/athlete-m.glb, athlete-f.glb (rigged low-poly figures)
//   ui/studio/rack.glb (bench, barbell, rope and band)
// The figures are original work for this project (no third-party model
// license applies). Three.js and GLTFLoader are bundled from the official MIT
// builds stored next to them; see ui/studio/THREE-LICENSE.txt.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../ui/studio/", import.meta.url));
const PI = Math.PI;
const pad4 = (length) => (4 - (length % 4)) % 4;

class Glb {
  constructor(name) {
    this.parts = [];
    this.length = 0;
    this.views = [];
    this.accessors = [];
    this.json = {
      asset: { version: "2.0", generator: "OptiGain build-models.mjs" },
      scene: 0,
      scenes: [{ nodes: [] }],
      nodes: [],
      meshes: [],
      materials: [],
      skins: [],
      animations: [],
      bufferViews: this.views,
      accessors: this.accessors,
      buffers: [{ byteLength: 0 }],
    };
    this.name = name;
  }
  view(typed, target) {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = pad4(this.length);
    if (pad) {
      this.parts.push(Buffer.alloc(pad));
      this.length += pad;
    }
    const index = this.views.length;
    const view = { buffer: 0, byteOffset: this.length, byteLength: bytes.length };
    if (target) view.target = target;
    this.views.push(view);
    this.parts.push(bytes);
    this.length += bytes.length;
    return index;
  }
  accessor(typed, componentType, type, { target, bounds = false } = {}) {
    const view = this.view(typed, target);
    const comps = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type];
    const accessor = { bufferView: view, componentType, count: typed.length / comps, type };
    if (bounds) {
      const min = Array(comps).fill(Infinity);
      const max = Array(comps).fill(-Infinity);
      for (let i = 0; i < typed.length; i++) {
        const c = i % comps;
        if (typed[i] < min[c]) min[c] = typed[i];
        if (typed[i] > max[c]) max[c] = typed[i];
      }
      accessor.min = min;
      accessor.max = max;
    }
    this.accessors.push(accessor);
    return this.accessors.length - 1;
  }
  binary() {
    this.json.buffers[0].byteLength = this.length;
    const bin = Buffer.concat(this.parts);
    const binChunk = Buffer.concat([bin, Buffer.alloc(pad4(bin.length))]);
    let jsonBuf = Buffer.from(JSON.stringify(this.json));
    jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(pad4(jsonBuf.length), 0x20)]);
    const total = 12 + 8 + jsonBuf.length + 8 + binChunk.length;
    const out = Buffer.alloc(total);
    out.writeUInt32LE(0x46546c67, 0); // glTF
    out.writeUInt32LE(2, 4);
    out.writeUInt32LE(total, 8);
    out.writeUInt32LE(jsonBuf.length, 12);
    out.writeUInt32LE(0x4e4f534a, 16); // JSON
    jsonBuf.copy(out, 20);
    const binOffset = 20 + jsonBuf.length;
    out.writeUInt32LE(binChunk.length, binOffset);
    out.writeUInt32LE(0x004e4942, binOffset + 4); // BIN
    binChunk.copy(out, binOffset + 8);
    return out;
  }
  save() {
    const data = this.binary();
    writeFileSync(OUT + this.name, data);
    console.log(`built ${this.name} (${(data.length / 1024).toFixed(1)} KiB)`);
  }
}

function linear(hex) {
  const c = hex / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function color(hex) {
  return [linear((hex >> 16) & 255), linear((hex >> 8) & 255), linear(hex & 255), 1];
}
function material(name, hex, { roughness = 0.58, metallic = 0.12 } = {}) {
  return {
    name,
    doubleSided: true,
    pbrMetallicRoughness: {
      baseColorFactor: color(hex),
      metallicFactor: metallic,
      roughnessFactor: roughness,
    },
  };
}

class Geo {
  constructor(skinned = false) {
    this.pos = [];
    this.norm = [];
    this.idx = [];
    this.joints = skinned ? [] : null;
    this.weights = skinned ? [] : null;
  }
  vertex(x, y, z, nx, ny, nz, bone) {
    const i = this.pos.length / 3;
    this.pos.push(x, y, z);
    const l = Math.hypot(nx, ny, nz) || 1;
    this.norm.push(nx / l, ny / l, nz / l);
    if (this.joints) {
      this.joints.push(bone, 0, 0, 0);
      this.weights.push(1, 0, 0, 0);
    }
    return i;
  }
  ellipsoid(cx, cy, cz, rx, ry, rz, bone = 0, lat = 9, lon = 18) {
    const start = this.pos.length / 3;
    for (let iv = 0; iv <= lat; iv++) {
      const theta = (PI * iv) / lat;
      const st = Math.sin(theta),
        ct = Math.cos(theta);
      for (let iu = 0; iu <= lon; iu++) {
        const phi = (2 * PI * iu) / lon;
        const nx = st * Math.cos(phi),
          ny = ct,
          nz = st * Math.sin(phi);
        this.vertex(
          cx + nx * rx,
          cy + ny * ry,
          cz + nz * rz,
          nx / rx,
          ny / ry,
          nz / rz,
          bone,
        );
      }
    }
    for (let iv = 0; iv < lat; iv++)
      for (let iu = 0; iu < lon; iu++) {
        const a = start + iv * (lon + 1) + iu;
        const b = a + 1;
        const c = a + lon + 1;
        const d = c + 1;
        this.idx.push(a, b, c, b, d, c);
      }
  }
  box(cx, cy, cz, sx, sy, sz, bone = 0) {
    const hx = sx / 2,
      hy = sy / 2,
      hz = sz / 2;
    const faces = [
      [[1, 0, 0], [[hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], [hx, -hy, hz]]],
      [[-1, 0, 0], [[-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz], [-hx, -hy, -hz]]],
      [[0, 1, 0], [[-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz]]],
      [[0, -1, 0], [[-hx, -hy, hz], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz]]],
      [[0, 0, 1], [[hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz], [-hx, -hy, hz]]],
      [[0, 0, -1], [[-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz], [hx, -hy, -hz]]],
    ];
    for (const [n, corners] of faces) {
      const base = this.pos.length / 3;
      for (const [x, y, z] of corners)
        this.vertex(cx + x, cy + y, cz + z, n[0], n[1], n[2], bone);
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  torusY(cx, cy, cz, major, tube, bone = 0, ring = 30, section = 9) {
    const start = this.pos.length / 3;
    for (let i = 0; i <= ring; i++) {
      const u = (2 * PI * i) / ring,
        cu = Math.cos(u),
        su = Math.sin(u);
      for (let j = 0; j <= section; j++) {
        const v = (2 * PI * j) / section,
          cv = Math.cos(v),
          sv = Math.sin(v);
        const r = major + tube * cv;
        this.vertex(
          cx + r * cu,
          cy + tube * sv,
          cz + r * su,
          cv * cu,
          sv,
          cv * su,
          bone,
        );
      }
    }
    for (let i = 0; i < ring; i++)
      for (let j = 0; j < section; j++) {
        const a = start + i * (section + 1) + j;
        const b = a + section + 1;
        const c = a + 1;
        const d = b + 1;
        this.idx.push(a, c, b, c, d, b);
      }
  }
}

function addGeometry(glb, geo, materialIndex) {
  const pos = new Float32Array(geo.pos);
  const norm = new Float32Array(geo.norm);
  const attributes = {
    POSITION: glb.accessor(pos, 5126, "VEC3", { target: 34962, bounds: true }),
    NORMAL: glb.accessor(norm, 5126, "VEC3", { target: 34962 }),
  };
  if (geo.joints) {
    attributes.JOINTS_0 = glb.accessor(new Uint8Array(geo.joints), 5121, "VEC4", { target: 34962 });
    attributes.WEIGHTS_0 = glb.accessor(new Float32Array(geo.weights), 5126, "VEC4", { target: 34962 });
  }
  const indexData = pos.length / 3 > 65535 ? new Uint32Array(geo.idx) : new Uint16Array(geo.idx);
  const indices = glb.accessor(indexData, indexData instanceof Uint32Array ? 5125 : 5123, "SCALAR", {
    target: 34963,
  });
  return { attributes, indices, material: materialIndex };
}

function buildAthlete(female) {
  const glb = new Glb(female ? "athlete-f.glb" : "athlete-m.glb");
  const sh = female ? 0.185 : 0.205;
  const armX = sh + 0.015;
  const hipX = female ? 0.095 : 0.09;
  const bones = [];
  const add = (name, parent, x, y, z) => bones.push({ name, parent, x, y, z });
  add("Root", null, 0, 0, 0);
  add("Pelvis", "Root", 0, 0.86, 0);
  add("Spine", "Pelvis", 0, 0.94, 0);
  add("SpineLumbar", "Spine", 0, 0.98, 0);
  add("SpineTransition", "SpineLumbar", 0, 1.06, 0);
  add("SpineThoracic", "SpineTransition", 0, 1.14, 0);
  add("Chest", "SpineThoracic", 0, 1.24, 0);
  add("Neck", "Chest", 0, 1.45, 0);
  add("Head", "Neck", 0, 1.54, 0);
  const fingers = ["Thumb", "Index", "Middle", "Ring", "Little"];
  const fingerX = { Thumb: -0.045, Index: -0.025, Middle: 0, Ring: 0.025, Little: 0.047 };
  for (const [side, i] of [["L", 1], ["R", -1]]) {
    add("Clavicle" + side, "Chest", i * (female ? 0.04 : 0.045), 1.39, 0);
    add("UpperArm" + side, "Clavicle" + side, i * sh, 1.37, 0);
    add("Elbow" + side, "UpperArm" + side, i * (sh + 0.006), 1.235, 0);
    add("Forearm" + side, "UpperArm" + side, i * (sh + 0.012), 1.1, 0);
    add("Flexor" + side, "Forearm" + side, i * (sh + 0.0135), 0.975, 0);
    add("Hand" + side, "Forearm" + side, i * armX, 0.85, 0);
    add("Load" + side, "Hand" + side, i * armX, 0.77, 0);
    const ys = {
      Thumb: [0.825, 0.795, 0.765],
      Index: [0.825, 0.775, 0.73],
      Middle: [0.825, 0.775, 0.725],
      Ring: [0.825, 0.778, 0.73],
      Little: [0.83, 0.787, 0.745],
    };
    for (const key of fingers) {
      const x = i * (armX + fingerX[key]);
      const zs = key === "Thumb" ? [0.015, 0.035, 0.055] : [0.004, 0.004, 0.004];
      for (let k = 1; k <= 3; k++) {
        const name = key + k + side;
        const parent = k === 1 ? "Hand" + side : key + (k - 1) + side;
        add(name, parent, x, ys[key][k - 1], zs[k - 1]);
      }
    }
    add("Thigh" + side, "Pelvis", i * hipX, 0.86, 0);
    add("Knee" + side, "Thigh" + side, i * hipX, 0.672, 0);
    add("Shin" + side, "Thigh" + side, i * hipX, 0.484, 0);
    add("Shoe" + side, "Shin" + side, i * hipX, 0.092, 0);
    add("Toe" + side, "Shoe" + side, i * hipX, 0.032, 0.13);
  }
  const boneIndex = new Map(bones.map((b, i) => [b.name, i]));
  const index = (name) => boneIndex.get(name);

  glb.json.materials.push(
    material("Skin", female ? 0x9fb6cc : 0x8ca4bd, { roughness: 0.62, metallic: 0.08 }),
    material("Handle", 0x27384c, { roughness: 0.42, metallic: 0.35 }),
  );

  // One skinned mesh built from overlapping ellipsoids. Each part is rigidly
  // weighted to its bone, which is enough for the guide poses.
  const body = new Geo(true);
  const torso = female
    ? { pelvis: [0.17, 0.125, 0.115], waist: [0.12, 0.115, 0.085], chest: [0.165, 0.155, 0.11] }
    : { pelvis: [0.16, 0.12, 0.105], waist: [0.14, 0.12, 0.09], chest: [0.19, 0.175, 0.12] };
  body.ellipsoid(0, 0.88, 0, ...torso.pelvis, index("Pelvis"));
  body.ellipsoid(0, 1.0, 0, ...torso.waist, index("Spine"));
  body.ellipsoid(0, 1.27, 0, ...torso.chest, index("Chest"));
  body.ellipsoid(0, 1.37, 0, female ? 0.19 : 0.215, 0.075, 0.1, index("Chest"));
  body.ellipsoid(0, 1.47, 0, 0.055, 0.085, 0.055, index("Neck"));
  body.ellipsoid(0, 1.615, 0, 0.095, 0.12, 0.105, index("Head"));
  for (const [side, i] of [["L", 1], ["R", -1]]) {
    body.ellipsoid(i * 0.155, 1.37, 0, 0.07, 0.07, 0.078, index("Clavicle" + side));
    body.ellipsoid(i * (sh + 0.003), 1.235, 0, female ? 0.048 : 0.058, 0.17, female ? 0.05 : 0.062, index("UpperArm" + side));
    body.ellipsoid(i * (sh + 0.014), 0.975, 0, female ? 0.04 : 0.047, 0.155, female ? 0.042 : 0.048, index("Forearm" + side));
    body.ellipsoid(i * armX, 0.795, 0.005, 0.04, 0.068, 0.035, index("Hand" + side));
    body.ellipsoid(i * hipX, 0.672, 0, female ? 0.082 : 0.085, 0.21, female ? 0.088 : 0.09, index("Thigh" + side));
    body.ellipsoid(i * hipX, 0.288, 0, female ? 0.052 : 0.057, 0.21, female ? 0.055 : 0.06, index("Shin" + side));
    body.ellipsoid(i * hipX, 0.048, 0.05, 0.052, 0.045, 0.135, index("Shoe" + side));
    body.ellipsoid(i * hipX, 0.04, 0.135, 0.048, 0.034, 0.06, index("Toe" + side));
  }
  const bodyPrimitive = addGeometry(glb, body, 0);

  const dumbbell = new Geo(false);
  dumbbell.ellipsoid(0, 0, 0, 0.085, 0.017, 0.017, 0, 6, 12);
  for (const x of [-0.075, 0.075]) dumbbell.ellipsoid(x, 0, 0, 0.035, 0.058, 0.058, 0, 6, 14);
  const dumbbellPrimitive = addGeometry(glb, dumbbell, 1);

  glb.json.meshes.push(
    { name: female ? "Tripo_Woman" : "Tripo_Man", primitives: [bodyPrimitive] },
    { name: "Dumbbell", primitives: [dumbbellPrimitive] },
  );

  // Nodes: armature root, bones, skinned mesh, then tools mounted on Load bones.
  glb.json.nodes.push({ name: "Armature", children: [] });
  const arm = 0;
  const boneNode = new Map();
  for (const b of bones) {
    const nodeIndex = glb.json.nodes.length;
    boneNode.set(b.name, nodeIndex);
    const parent = b.parent ? bones.find((x) => x.name === b.parent) : null;
    const node = {
      name: b.name,
      translation: [b.x - (parent?.x || 0), b.y - (parent?.y || 0), b.z - (parent?.z || 0)],
    };
    glb.json.nodes.push(node);
    if (b.parent) {
      const p = glb.json.nodes[boneNode.get(b.parent)];
      (p.children ||= []).push(nodeIndex);
    } else {
      glb.json.nodes[arm].children.push(nodeIndex);
    }
  }
  const meshNode = glb.json.nodes.length;
  glb.json.nodes.push({ name: female ? "Tripo_Woman" : "Tripo_Man", mesh: 0, skin: 0 });
  glb.json.nodes[arm].children.push(meshNode);
  for (const side of ["L", "R"]) {
    const n = glb.json.nodes.length;
    glb.json.nodes.push({ name: "Dumbbell" + side, mesh: 1 });
    (glb.json.nodes[boneNode.get("Load" + side)].children ||= []).push(n);
  }
  glb.json.scenes[0].nodes = [arm];

  // Inverse bind matrices: all bind rotations are identity.
  const ibm = new Float32Array(bones.length * 16);
  bones.forEach((b, i) => {
    const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.x, -b.y, -b.z, 1];
    ibm.set(m, i * 16);
  });
  const ibmAccessor = glb.accessor(ibm, 5126, "MAT4");
  glb.json.skins.push({
    joints: bones.map((b) => boneNode.get(b.name)),
    inverseBindMatrices: ibmAccessor,
    skeleton: boneNode.get("Root"),
  });

  // Grip clip: all finger chains close together. exercise.js samples it at
  // t=2 for the closed-hand pose and at t=0 for the open rest pose.
  const times = glb.accessor(new Float32Array([0, 2]), 5126, "SCALAR", { bounds: true });
  const grip = glb.accessor(
    new Float32Array([0, 0, 0, 1, Math.sin(0.35), 0, 0, Math.cos(0.35)]),
    5126,
    "VEC4",
  );
  const animation = {
    name: "Grip",
    samplers: [{ input: times, output: grip, interpolation: "LINEAR" }],
    channels: [],
  };
  for (const b of bones) {
    if (!/^(Thumb|Index|Middle|Ring|Little)[123][LR]$/.test(b.name)) continue;
    animation.channels.push({
      sampler: 0,
      target: { node: boneNode.get(b.name), path: "rotation" },
    });
  }
  glb.json.animations.push(animation);
  glb.save();
}

function buildRack() {
  const glb = new Glb("rack.glb");
  glb.json.materials.push(
    material("Frame", 0x40566f, { roughness: 0.45, metallic: 0.45 }),
    material("Steel", 0x9aa8b8, { roughness: 0.32, metallic: 0.72 }),
    material("Pad", 0x1e3248, { roughness: 0.72, metallic: 0.05 }),
    material("Plate", 0x2b3a4d, { roughness: 0.48, metallic: 0.5 }),
    material("Rope", 0xdec27d, { roughness: 0.78, metallic: 0.02 }),
    material("Band", 0xa487ea, { roughness: 0.55, metallic: 0.02 }),
    material("Mat", 0x2f4155, { roughness: 0.9, metallic: 0.02 }),
  );
  const parts = [];
  const mesh = (name, materialIndex, draw) => {
    const g = new Geo();
    draw(g);
    parts.push({ name, ...addGeometry(glb, g, materialIndex) });
  };
  mesh("RackMat", 6, (g) => g.box(0, 0.015, 0.05, 2.35, 0.03, 1.55));
  mesh("RackFrame", 0, (g) => {
    for (const x of [-0.52, 0.52]) {
      g.box(x, 0.86, -0.22, 0.075, 1.67, 0.075);
      g.box(x, 0.055, -0.05, 0.11, 0.06, 1.05);
      g.box(x, 1.42, -0.22, 0.11, 0.06, 0.16);
      g.box(x, 0.42, -0.5, 0.085, 0.73, 0.075);
    }
    g.box(0, 1.7, -0.22, 1.12, 0.07, 0.07);
    g.box(0, 0.055, -0.55, 1.12, 0.06, 0.075);
  });
  mesh("RackBench", 2, (g) => {
    g.box(0, 0.47, 0.25, 0.34, 0.095, 1.22);
    g.box(0, 0.4, 0.25, 0.29, 0.055, 1.12);
  });
  mesh("RackBenchFrame", 0, (g) => {
    for (const z of [-0.18, 0.68]) {
      g.box(-0.14, 0.22, z, 0.07, 0.44, 0.07);
      g.box(0.14, 0.22, z, 0.07, 0.44, 0.07);
      g.box(0, 0.05, z, 0.44, 0.07, 0.09);
    }
    g.box(0, 0.12, 0.25, 0.11, 0.08, 0.95);
  });
  mesh("RackBarbell", 1, (g) => {
    g.ellipsoid(0, 1.42, -0.22, 0.98, 0.022, 0.022, 0, 8, 18);
    for (const x of [-0.78, 0.78]) g.ellipsoid(x, 1.42, -0.22, 0.055, 0.032, 0.032, 0, 7, 14);
  });
  mesh("RackPlates", 3, (g) => {
    for (const x of [-0.7, 0.7]) {
      g.ellipsoid(x, 1.42, -0.22, 0.035, 0.215, 0.215, 0, 8, 22);
      g.ellipsoid(x * 1.14, 1.42, -0.22, 0.03, 0.165, 0.165, 0, 8, 20);
    }
  });
  mesh("RackRope", 4, (g) => {
    g.torusY(0.83, 0.07, 0.34, 0.17, 0.022);
    g.torusY(0.83, 0.11, 0.34, 0.155, 0.02);
    for (const x of [0.63, 1.03]) g.ellipsoid(x, 0.075, 0.53, 0.065, 0.025, 0.025, 0, 6, 12);
  });
  mesh("RackBand", 5, (g) => {
    g.torusY(-0.83, 0.07, 0.34, 0.19, 0.018, 0, 28, 8);
    g.torusY(-0.83, 0.072, 0.34, 0.115, 0.013, 0, 24, 8);
  });
  glb.json.meshes = parts.map((p) => ({
    name: p.name,
    primitives: [{ attributes: p.attributes, indices: p.indices, material: p.material }],
  }));
  glb.json.nodes = parts.map((p, i) => ({ name: p.name, mesh: i }));
  glb.json.scenes[0].nodes = parts.map((_, i) => i);
  glb.save();
}

buildAthlete(false);
buildAthlete(true);
buildRack();

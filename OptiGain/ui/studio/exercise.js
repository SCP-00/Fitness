import {addForearmRoll,barSetup} from "./articulation.js";
import {prepareTissue, poseTissue} from "./tissue.js";
import { isKneeMachine, machineProps, kneePose } from './machines.js';
import * as T from "./three.module.js";
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  X = V(1),
  Y = V(0, 1),
  Z = V(0, 0, 1),
  Q = () => new T.Quaternion();
const rot = (ax, a) => Q().setFromAxisAngle(ax, a),
  rx = (a) => rot(X, a),
  rz = (a) => rot(Z, a);
const { sin, cos, PI } = Math,
  half = PI / 2;
const down = (a) => V(0, -cos(a), sin(a));
const unit = (v) => v.clone().normalize();
function basis(d, u) {
  const y = unit(d),
    z = unit(u.clone().cross(y)),
    x = y.clone().cross(z);
  return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
}
// Return the middle joint on the circle formed by the two limb segments.
function bend(a, c, l, r, pole) {
  const diff = c.clone().sub(a),
    n = unit(diff),
    dist = T.MathUtils.clamp(
      diff.length(),
      Math.abs(l - r) + 0.0001,
      l + r - 0.0001,
    );
  const h = (l * l + dist * dist - r * r) / (2 * dist);
  return a
    .clone()
    .addScaledVector(n, h)
    .addScaledVector(
      unit(pole.clone().addScaledVector(n, -pole.dot(n))),
      Math.sqrt(Math.max(0, l * l - h * h)),
    );
}
// Periodic response of a damped pendulum linearized at the hanging pose.
// Sample offline per tempo so scrubbing and playback have identical dynamics.
function pelvicResponse(split, length) {
  const n = 240, dt = 4 / n, omega = Math.sqrt(9.81 / length);
  const trajectory = new Float64Array(n);
  let x = 0, speed = 0;
  for (let j = 0; j < n * 4; j++) {
    const phase = (j % n) / n;
    const progress = phase < split ? phase / split : (1 - phase) / (1 - split);
    const target = .014 * (1 - cos(PI * progress));
    trajectory[j % n] = x;
    speed += dt * (omega ** 2 * (target - x) - 2 * .86 * omega * speed);
    x += dt * speed;
  }
  return phase => {
    const sample = phase * n, k = Math.floor(sample);
    return T.MathUtils.lerp(trajectory[k % n],trajectory[(k+1)%n],sample-k);
  };
}
// Keep the original Chest translation intact for the Grip clip and reused assets.
// The neutral offset below the last pivot cancels the three inserted sections.
function addSpinalSegments(scene, meshes) {
  const spine=scene.getObjectByName("Spine"), chest=scene.getObjectByName("Chest");
  if (scene.getObjectByName("SpineLumbar")) return;
  const step=chest.position.clone().multiplyScalar(.25);
  let parent=spine;
  const pivots=["SpineLumbar","SpineTransition","SpineThoracic"].map(name=>{
    const bone=new T.Bone();
    bone.name=name;
    bone.position.copy(step);
    parent.add(bone);
    parent=bone;
    return bone;
  });
  const offset=new T.Group();
  offset.position.copy(step).multiplyScalar(-3);
  parent.add(offset);
  offset.add(chest);
  scene.updateMatrixWorld(true);
  for(const mesh of meshes){
    const old=mesh.skeleton;
    const {position,skinWeight,skinIndex}=mesh.geometry.attributes;
    const low=old.bones.indexOf(spine), high=old.bones.indexOf(chest);
    if(low<0||high<0)continue;
    const joints=[low,...pivots.map((_,i)=>old.bones.length+i),high];
    const bind=old.boneInverses[low].clone().invert();
    const origin=V().setFromMatrixPosition(bind).y;
    const inverses=pivots.map((_,i)=>bind.clone().multiply(
      new T.Matrix4().makeTranslation(0,step.y*(i+1),0)).invert());
    mesh.skeleton=new T.Skeleton([...old.bones,...pivots],[...old.boneInverses,...inverses]);
    // Replace only trunk influences. Never drop other influences to fit four slots.
    for(let n=0;n<position.count;n++){
      const y=(position.getY(n)-origin)/step.y;
      if(y<=0||y>=4)continue;
      const slots=[];
      let total=0;
      for(let j=0;j<4;j++){
        const k=skinIndex.getComponent(n,j), weight=skinWeight.getComponent(n,j);
        if(k===low||k===high||!weight){slots.push(j);total+=weight;}
      }
      if(!total||slots.length<2)continue;
      const a=Math.floor(y), blend=y-a;
      for(const j of slots)skinWeight.setComponent(n,j,0);
      skinIndex.setComponent(n,slots[0],joints[a]);
      skinIndex.setComponent(n,slots[1],joints[a+1]);
      skinWeight.setComponent(n,slots[0],total*(1-blend));
      skinWeight.setComponent(n,slots[1],total*blend);
    }
    skinWeight.needsUpdate=skinIndex.needsUpdate=true;
    // Long hair and soft tissue compress against the mat. In bind space
    // posterior depth is -Z. Smooth the contact over a 20 mm transition.
    if(scene.getObjectByName("Tripo_Woman")){
      const g=mesh.geometry;
      const support=new T.BufferAttribute(new Float32Array(position.count*3),3);
      for(let n=0;n<position.count;n++){
        const z=position.getZ(n);
        if(position.getY(n)<.92||z>-.105)continue;
        const d=-z-.105;
        support.setZ(n,d-.020*(1-Math.exp(-d/.020)));
      }
      mesh.morphTargetDictionary.CurlSupport=g.morphAttributes.position.length;
      mesh.morphTargetInfluences.push(0);
      g.morphAttributes.position.push(support);
      if(g.morphAttributes.normal)g.morphAttributes.normal.push(new T.BufferAttribute(new Float32Array(position.count*3),3));
    }
  }
}
import {cableMachine,cablePose} from "./new-machine.js";
export function exercise(asset, id, effort, fullRig=false) {
  // Study variants are deliberately separate from logged exercise identifiers.
  const scapular=id==="scapular", paused=id==="holdpull", bent=id==="soleusraise";
  const loadedCalf=id==="supportedcalf", singleCalf=loadedCalf||id==="singlecalf";
  if(scapular||paused)id="pullup";
  if(bent)id="calf";
  if(loadedCalf)id="singlecalf";
  const cableCurl=id==="cablecurl";
  if(cableCurl)id="bandcurl";
  const scene = asset.scene,
    has = (ids) => ids.split(" ").includes(id);
  const b = {},
    rest = {},
    local = {},
    closed = {};
  scene.traverse((o) => {
    if (o.isBone) b[o.name] = o;
    if (o.isMesh) o.frustumCulled = false;
  });
  const contactMeshes = [];
  scene.traverse(o => { if (o.morphTargetDictionary?.ContactL !== undefined) contactMeshes.push(o); });
  // Cloned scenes share geometry. Keep the extra skin indices local to this skeleton.
  if((id==="crunch"||fullRig)&&!scene.getObjectByName("SpineLumbar"))for(const mesh of contactMeshes){
    // BufferGeometry.copy shares userData. Keep the cache marker local
    // to the geometry that actually owns the additional shape buffers.
    mesh.geometry=mesh.geometry.clone();
    mesh.geometry.userData={...mesh.geometry.userData};
  }
  contactMeshes.forEach(prepareTissue);
  if(id==="crunch"||fullRig)addSpinalSegments(scene,contactMeshes);
  const driveRoll=fullRig || has("pullup neutral assisted chinup kneeraise lateral singlecalf calf dbcalf curl hammer reversecurl overhead row rowpair")
    ? addForearmRoll(scene,contactMeshes) : null;
  const segments=["SpineLumbar","SpineTransition","SpineThoracic"];
  for(const key of segments){
    const bone=scene.getObjectByName(key);
    if(bone){bone.quaternion.identity();b[key]=bone;}
  }
  const pos = (k) => b[k].getWorldPosition(V()),
    quat = (k) => b[k].getWorldQuaternion(Q());
  const mix = new T.AnimationMixer(scene);
  mix.clipAction(asset.animations.find((a) => a.name === "Grip")).play();
  mix.setTime(2);
  for (const k in b) closed[k] = b[k].quaternion.clone();
  mix.setTime(0);
  for (const k in b) {
    rest[k] = { p: pos(k), q: quat(k) };
    local[k] = b[k].quaternion.clone();
  }
  mix.stopAllAction();
  const vec = (a, c) => rest[c].p.clone().sub(rest[a].p);
  const apply = (k, q) =>
    b[k].quaternion.copy(
      b[k].parent
        .getWorldQuaternion(Q())
        .invert()
        .multiply(q)
        .multiply(rest[k].q),
    );
  const direct = (k, next, v) =>
    apply(k, Q().setFromUnitVectors(unit(vec(k, next)), unit(v)));
  const pair = has(
      "press curl hammer reversecurl hinge rowpair lateral split dbcalf shrug overhead",
    ),
    single = loadedCalf || has("row concentration");
  const loads = pair ? ["L", "R"] : single ? ["L"] : [];
  const floor = has(
      "press bench pullover crunch bridge singlebridge loadedbridge deadbug",
    ),
    prone = has("pushup knee closepush"),
    hang = has("pullup chinup neutral assisted kneeraise"),
    seat = has(
      "pulldown chest parkpress parkrow machinerow concentration legpress parklegs legextension legcurl",
    );
  const legs = has(
    "squat pausesquat goblet sumo split lunge hinge calf singlecalf dbcalf tibraise legpress parklegs legextension legcurl bridge loadedbridge singlebridge sideleg",
  );
  const low = prone || floor || has("birddog sideleg"),
    tall = hang || has("overhead extension pulldown");
  const center = V(
    0,
    tall
      ? 1.17
      : low
        ? id === "bench"
          ? 0.58
          : 0.39
        : seat || id === "inverted"
          ? 0.72
          : 0.9,
    0,
  );
  const props = new T.Group();
  scene.add(props);
  const items = {};
  function part(key, a, c, r = 0.014, color = 0x8794ab, box) {
    if (!items[key]) {
      const o = new T.Mesh(
        box ? new T.BoxGeometry(...box) : new T.CylinderGeometry(r, r, 1, 24),
        new T.MeshStandardMaterial({ color, roughness: 0.54, metalness: 0.24 }),
      );
      o.name = "Prop_" + key;
      items[key] = o;
      props.add(o);
    }
    const o = items[key];
    o.position.lerpVectors(a, c, 0.5);
    if (!box) {
      o.scale.y = a.distanceTo(c);
      o.quaternion.setFromUnitVectors(Y, unit(c.clone().sub(a)));
    }
    return o;
  }
  const block = (key, p, size, color = 0x354259) =>
    part(key, p, p, 0, color, size);
  const stick = (key, p, axis, length, r, color) =>
    part(
      key,
      p.clone().addScaledVector(axis, -length / 2),
      p.clone().addScaledVector(axis, length / 2),
      r,
      color,
    );
  const steel = 0x8894a7,
    lime = 0xb5e550;
  const tools = [];
  for (const s of ["L", "R"]) tools.push(scene.getObjectByName("Dumbbell" + s));
  const showWeights = (custom) => {
    for (const o of tools)
      o.visible = !custom && loads.includes(o.name.slice(-1));
  };
  showWeights(false);
  const dims = {};
  for (const s of ["L", "R"]) {
    const u = "UpperArm" + s,
      f = "Forearm" + s,
      h = "Hand" + s,
      l = "Load" + s;
    const axis = Y.clone().applyQuaternion(rest[l].q);
    dims[s] = {
      a: vec(u, f).length(),
      c: vec(f, h).length(),
      reach: vec(h, l).dot(Y.clone().applyQuaternion(rest[h].q)),
      pad: vec(h, l)
        .clone()
        .cross(Y.clone().applyQuaternion(rest[h].q))
        .length(),
      F: basis(vec(f, h), axis).invert(),
      H: basis(Y.clone().applyQuaternion(rest[h].q), axis).invert(),
    };
  }
  const bar=id==="pullup"?barSetup(dims.L,rest,scapular):null;
  const alternating = has("deadbug birddog lunge");
  const duration = alternating ? 8 : 4;
  const swing = !scapular && has("pullup chinup neutral assisted") ?
    [0,.055,.115].map(delay => pelvicResponse(.5+delay,vec("Pelvis","UpperArmL").length()+dims.L.a+dims.L.c)) : null;
  // Use the deformed support shoe, including the toe joint, instead of a
  // fixed leg length. Sample the lower envelope once in bind space.
  const planted=has("calf dbcalf singlecalf tibraise wall squat pausesquat sumo goblet hinge row rowpair");
  const forefoot=has("calf dbcalf singlecalf");
  const soles=[];
  if(planted||has("legpress parklegs"))scene.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||!mesh.name.startsWith("Tripo_"))return;
    const a=mesh.geometry.attributes.position, bins=new Map();
    for(let i=0;i<a.count;i++){
      if(a.getY(i)>.13||a.getX(i)<=0)continue;
      const key=Math.floor(a.getZ(i)*150)+":"+Math.floor(a.getX(i)*40);
      if(!bins.has(key)||a.getY(i)<a.getY(bins.get(key)))bins.set(key,i);
    }
    if(bins.size)soles.push([mesh,[...bins.values()]]);
  });
  let fixedZ, supportPlane;
  // Use the actual open fingers of this skin to place the support once.
  // This computation is independent of frame rate, effort and scrubbing order.
  function palmPlane(){
    if(supportPlane!==undefined)return supportPlane;
    scene.updateMatrixWorld(true);
    const v=V();let furthest=-Infinity;
    for(const mesh of contactMeshes){
      const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
      mesh.skeleton.update();
      const include=mesh.skeleton.bones.map(b=>/^(Hand|Thumb|Index|Middle|Ring|Little)/.test(b.name) &&
        (!singleCalf || b.name.endsWith("R")));
      for(let n=0;n<position.count;n++){
        let hand=false;
        for(let j=0;j<4;j++)if(skinWeight.getComponent(n,j)>.15&&include[skinIndex.getComponent(n,j)])hand=true;
        if(!hand)continue;
        mesh.getVertexPosition(n,v).applyMatrix4(mesh.matrixWorld);
        furthest=Math.max(furthest,v.z);
      }
    }
    if(!Number.isFinite(furthest))throw Error("Hand support missing");
    supportPlane=furthest+.020;
    return supportPlane;
  }
  // Translate only the sled. Sample the actual rotated shoe sole, including
  // the toe rocker, instead of assuming a fixed ankle-to-platform distance.
  function sledDepth(){
    scene.updateMatrixWorld(true);
    const v=V();let depth=-Infinity;
    for(const [mesh,indices] of soles){
      mesh.skeleton.update();
      for(const n of indices){
        mesh.getVertexPosition(n,v).applyMatrix4(mesh.matrixWorld);
        depth=Math.max(depth,v.z);
      }
    }
    return depth+.0245;
  }
  function groundShoe(){
    scene.updateMatrixWorld(true);
    const point=V();
    let bottom=Infinity;
    for(const [mesh,indices] of soles){
      mesh.skeleton.update();
      for(const index of indices){
        mesh.getVertexPosition(index,point).applyMatrix4(mesh.matrixWorld);
        bottom=Math.min(bottom,point.y);
      }
    }
    if(!Number.isFinite(bottom))return;
    const z=pos(forefoot?"ToeL":"ShoeL").z;
    fixedZ??=z;
    b.Root.position.y-=bottom;
    b.Root.position.z+=fixedZ-z;
    b.Root.updateMatrixWorld(true);
  }
  function reversal() {
    // Illustrative tempo only. A slower concentric phase leaves end points intact.
    const eccentricFirst = has(
      "squat pausesquat goblet split sumo lunge hinge dips pushup wall knee closepush pullover extension legpress parklegs",
    );
    return 0.5 + (eccentricFirst ? -1 : 1) * [0, 0.055, 0.115][effort()];
  }
  function setTime(time) {
    const cycle = (time / 4) % 1,
      side = Math.floor(time / 4) % 2 ? -1 : 1;
    const split = reversal();
    const f = cycle < split ? cycle / split : (1 - cycle) / (1 - split);
    const u=Math.min(1, id==="pausesquat"? f*1.38 : paused ? f*1.28 : f);
    const t=(1-cos(PI*u))/2;
    const elevation=bar ? bar.raised-(scapular ? .175 : .29)*t : id==="lateral"?.24*t : 0;
    const female = !!scene.getObjectByName("Tripo_Woman");
    const arm = dims.L.a + dims.L.c;
    const supportZ = arm + vec("Pelvis", "UpperArmL").z - (bent?.055:singleCalf ? .036 : .015);
    let root = V(0, 0.86, 0),
      lean = 0,
      roll = 0,
      thigh = 0,
      shin = 0,
      foot = 0,
      spread = 0;
    const hip = 0.86,
      seatY = 0.49;
    if (has("squat pausesquat goblet sumo hinge row rowpair")) {
      const hinge = has("hinge row rowpair"),
        v = has("row rowpair") ? 1 : t;
      thigh = (hinge ? 0.49 : 1.36) * v;
      shin = -(hinge ? 0.19 : 0.52) * v;
      lean = (hinge ? 1.02 : 0.57) * v;
      if(id==="row"){thigh=.78;shin=-.28;lean=1.08;}
      spread = id === "sumo" ? 0.46 : 0.14;
      root.y = 0.092 + 0.376 * cos(thigh) + 0.392 * cos(shin);
      root.z = -0.376 * sin(thigh) - 0.392 * sin(shin);
    }
    if (has("split lunge")) {
      root.y = 0.81 - 0.25 * t + (id === "lunge" ? 0.05 * (1 - t) : 0);
      lean = 0.15 * t;
    }
    if (seat) {
      thigh = 1.53;
      root.y = seatY + 0.075;
      root.z = -0.18;
      lean = id === "concentration" ? 0.61 : 0;
      spread = id === "concentration" ? 0.43 : 0;
    }
    if(isKneeMachine(id)){ ({lean,thigh,shin,foot}=kneePose(id,t)); }
    if (has("legpress parklegs")) {
      lean = -0.32;
      thigh = 1.62 + 0.55 * t;
      shin = 1.28 - .76 * t;
      foot = -1.42;
    }
    if (has("calf dbcalf singlecalf")) {
      foot = (bent ? .35 : .46) * t;
      if(bent){thigh=.275;shin=-.24;lean=.08;}
      root.y += 0.16 * sin(foot);
      root.z += 0.09 * sin(foot);
    }
    if (id === "tibraise") {
      foot = -0.4 * t;
      root.y += 0.022 * t;
      lean = -0.09;
      thigh = 0.21;
      shin = 0.17;
    }
    if (hang) {
      root.y =
        1.04 +
        (id === "kneeraise" ? 0 : arm * (id === "neutral" ? 0.7 : 0.81) * t);
      if(bar)root.y=scapular?bar.y-bar.drop(elevation):1.04+bar.rise*t;
      if (swing) {
        root.z = swing[effort()](cycle)*(paused?0:1);
        lean = -Math.asin(root.z / vec("Pelvis","UpperArmL").y);
        if(bar){
          // Leave room for the face at the top without flexing the neck.
          lean-=.105*t;
        }
        thigh = bar ? .095 + .9 * root.z : -.035 - 1.8 * root.z;
        shin = thigh - (bar ? .06 : .15);
        foot = -shin + .24;
      }
      if(id==="assisted"){thigh=shin=foot=0;}
      if(scapular){thigh=.095;shin=.035;foot=.205;}
      if (id === "kneeraise") {
        thigh = 1.85 * t;
        shin = 0.22 * t;
      }
    }
    if (id === "dips") {
      root.y = 1.17 - 0.185 * t;
      lean = 0.12 + 0.22 * t;
      shin = -0.69;
    }
    if (floor) {
      lean = -half;
      root.set(0, id === "bench" ? (female ? .555 : .567) : (female ? .145 : .157), .05);
      thigh = 2.35;
      shin = -0.49;
      if(id==="crunch")root.y=female ? .132 : .163;
      if (id === "bench") {
        thigh = 1.43;
        shin = 0.07;
      }
      if (id === "deadbug") {
        thigh = PI;
        shin = half;
      }
      if (has("bridge loadedbridge singlebridge")) {
        lean -= .65 * t;
        thigh = 2.38 - 0.51 * t;
        shin = -0.61 + 0.52 * t;
      }
    }
    if (prone || id === "inverted") {
      const inv = id === "inverted",
        knee = id === "knee",
        length = knee ? 0.87 : 1.28;
      const height = inv ? 0.41 + 0.29 * t : arm + 0.016 - 0.214 * t;
      const a = Math.asin((height - (knee ? 0.064 : 0.11)) / length);
      lean = inv ? -half + a : half - a;
      thigh = -lean;
      shin = knee ? -2.2 : thigh;
      foot = inv ? -shin-.14 : -shin;
      root.set(
        0,
        height - vec("Pelvis", "UpperArmL").y * sin(a),
        inv ? 0.1 : -0.06,
      );
    }
    if (has("pushup closepush")) {
      // Solve trunk pitch about the toe box. The metatarsal joint takes
      // part of the extension, keeping the ankle close to its bind angle.
      const toe = female ? V(0,.027,.175) : V(0,.007,.155);
      const shoe = vec("ShoeL","ToeL").applyQuaternion(rx(-.245));
      const tip = toe.sub(rest.ToeL.p).applyQuaternion(rx(-.68));
      const anchor = vec("Pelvis","ShoeL").add(shoe).add(tip);
      const height = arm + .016 - .20*t;
      const delta = vec("Pelvis","UpperArmL").sub(anchor);
      lean = Math.acos((height-.006) / Math.hypot(delta.y,delta.z)) - Math.atan2(delta.z,delta.y);
      thigh = shin = -lean;
      foot = lean-.245;
      anchor.applyQuaternion(rx(lean));
      root.set(0,.0066-anchor.y,-.86-anchor.z);
    }
    if (id === "wall") {
      lean = 0.22 + (female ? .102 : .145) * t;
      thigh = shin = -lean;
      root.set(0, 0.86 - 0.065 * t, 0.77 * sin(lean));
    }
    if (id === "birddog") {
      lean = half+(female ? .02 : -.18);
      root.set(0, female ? .410 : .384, 0);
      shin = female ? -1.83 : -1.827;
      foot = 1.95;
    }
    if (id === "sideleg") {
      roll = -half;
      root.set(0, female ? .197 : .222, 0);
    }
    if (id === "shrug") lean = 0;
    b.Root.position.copy(root).sub(V(0, hip, 0));
    const body = rz(roll).multiply(rx(lean));
    apply("Pelvis", body);
    // Upper trunk initiates the curl. Distal sections unwind last on descent.
    const bridge=has("bridge loadedbridge singlebridge");
    const curl=id==="crunch"?t:0;
    const lower=curl*curl, rib=bridge?(female ? .60 : .43)*t:.575*curl;
    apply("Spine",body.clone().multiply(rx(bridge ? .08*t : .055*lower)));
    if(b.SpineLumbar){
      const angles=bridge?[.08*t,.08*t,.08*t]:[.155*lower,.14*(lower+curl),.428*curl];
      segments.forEach((key,j)=>apply(key,body.clone().multiply(rx(angles[j]))));
    }
    const thorax=body.clone().multiply(rx(rib));
    apply("Chest",thorax);
    apply("Neck",bridge ? rx(-half):body.clone().multiply(rx(.67*curl)));
    if(bridge){
      // Pivot around the neck base, keeping the head at its supine rest pose.
      // Move the pelvis before the leg and arm IK solve, not the floor.
      const anchor=rest.Neck.p.clone().sub(rest.Pelvis.p).applyQuaternion(rx(-half))
        .add(rest.Pelvis.p).add(V(0,(female ? .145 : .157)-hip,.05));
      const delta=anchor.sub(pos("Neck"));
      root.add(delta);
      b.Root.position.add(delta);
      b.Root.updateMatrixWorld(true);
    }
    for (const i of [1, -1]) {
      const s = i === 1 ? "L" : "R",
        leg = "Thigh" + s,
        knee = "Shin" + s,
        ankle = "Shoe" + s;
      let a = thigh,
        c = shin,
        g = foot,
        r = spread;
      if (id === "deadbug" && side === -i) {
        a -= 1.25 * t;
        c -= 0.1 * t;
      }
      if (id === "singlebridge" && i === 1) {
        a = 2.31;
        c = 2.3;
        g = -0.2;
      }
      if (id === "singlecalf" && i === -1) {
        a = 0.32;
        c = -0.94;
        g = 0.4;
      }
      if (id === "birddog" && i === -side) {
        a = -half * t;
        c = shin + (-half-shin)*t*t;
        g = foot + (1.71-foot)*t;
      }
      if (id === "sideleg") {
        r = i === -1 ? 0.59 * t : (female ? .115 : -.017);
        a = i === 1 ? 0.25 : 0;
        c = i === 1 ? -0.65 : 0;
      }
      if (has("bench press pullover crunch bridge loadedbridge singlebridge") && !(id === "singlebridge" && i === 1)) {
        const p = pos(leg);
        const target = id === "bench" ? V(i * .205, .092, .46) : V(i * .191, id==="crunch" ? .098 : .092, .45);
        const k = bend(p, target, vec(leg,knee).length(), vec(knee,ankle).length(), V(i*.34,1,0));
        direct(leg,knee,k.clone().sub(p));
        direct(knee,ankle,target.sub(k));
      } else if(id==="row"&&i<0){
        const p=pos(leg),target=pos("ShoeL");
        target.x=-target.x;
        target.z+=.225;
        const k=bend(p,target,vec(leg,knee).length(),vec(knee,ankle).length(),V(-.16,0,1));
        direct(leg,knee,k.clone().sub(p));
        direct(knee,ankle,target.sub(k));
      } else if (has("split lunge")) {
        const front = id === "split" ? i === 1 : i === side;
        const target = V(
          i * 0.145,
          front ? 0.092 : 0.092 + 0.12 * t,
          front
            ? id === "split"
              ? 0.29
              : 0.08
            : -(id === "split" ? 0.32 : 0.45 * sin(t * half)),
        );
        const p = pos(leg),
          k = bend(
            p,
            target,
            vec(leg, knee).length(),
            vec(knee, ankle).length(),
            V(i*(id==="split"?.26:.18),0,1),
          );
        direct(leg, knee, k.clone().sub(p));
        direct(knee, ankle, target.sub(k));
        g = front ? 0 : 0.79 * t;
      } else {
        if(singleCalf&&i<0)r=.205;
        if(planted){
          // Keep stance width independent of hip flexion.
          // Place the supporting forefoot underneath the hip, not out to the side.
          const shift=singleCalf&&i===1 ? -Math.atan2(rest.ShoeL.p.x-(loadedCalf ? .035 : .012),rest.ThighL.p.y-rest.ShoeL.p.y) : 0;
          apply(leg,rx(-a).multiply(rz(i*r+shift)));
          apply(knee,rx(-c).multiply(rz(i*r*.32+shift)));
        }else{
          apply(leg,id==="concentration"?rx(-a).multiply(rz(i*r)):rz(roll + i * r).multiply(rx(-a)));
          apply(knee, rz(roll + i * r * 0.32).multiply(rx(-c)));
        }
      }
      // Keep the foot close to its tibia. Interpolate only the excess
      // relative rotation, including non-sagittal motion from inverse IK.
      const shinFrame = quat(knee).multiply(rest[knee].q.clone().invert());
      const desired = rz(roll).multiply(rx(g));
      const excursion = shinFrame.angleTo(desired);
      const dorsiflex = shinFrame.clone().invert().multiply(desired);
      const limit = dorsiflex.x*dorsiflex.w < 0 ? .53 : .71;
      const footFrame = excursion > limit ? shinFrame.slerp(desired,limit/excursion) : desired;
      apply(ankle, footFrame);
      apply("Toe"+s,has("pushup closepush") ? rx(lean-.68) : forefoot && !(id==="singlecalf"&&i<0) ? rx(0) : footFrame);
      if(planted&&i===1)groundShoe();
      const u = "UpperArm" + s,
        j = "Forearm" + s,
        h = "Hand" + s,
        l = "Load" + s;
      apply(
        "Clavicle" + s,
        thorax.clone().multiply(rz(i * (id === "shrug" ? 0.34 * t : elevation))),
      );
      const p = pos(u),
        { a: A, c: C, F, H } = dims[s];
      let upper = V(i * 0.32, -1, 0),
        fore = V(i * 0.12, -1, 0.06),
        axis = V(0, 0, -1),
        hand,
        goal,
        pole = V(i, -1, -0.5);
      let fixedGrip = false,
        elbowSign = 1;
      let grip =
        loads.includes(s) ||
        has(
          "bench chinup neutral pullup kneeraise assisted inverted pulldown bandrow bandcurl dips parkpress parkrow chest goblet sumo extension pullover loadedbridge",
        );
      if (has("curl hammer bandcurl reversecurl concentration")) {
        // Clear the plates from the pelvis without shortening the lever.
        const offset = id === "reversecurl" ? .55 : id === "curl" ? .34 : 0;
        const angle = .12 + offset + (2.05-offset) * t;
        if(offset)upper.z=id==="reversecurl" ? .51 : .32;
        if(id==="hammer")upper.x=i*(female ? .49 : .38);
        fore = down(angle);
        fore.x = cableCurl ? 0 : i*(id==="hammer" ? .29 : .08);
        if(id==="bandcurl" && !cableCurl)upper.x=.55*i;
        if(cableCurl)({upper,fore}=cablePose(i,t));
        if (id === "hammer") axis = V(0, -sin(angle), -cos(angle));
        else axis = V((id === "reversecurl" ? 1 : -1) * i);
        if (id === "concentration") {
          upper = V(-i * 0.26, -1, 0.54);
          fore = down(0.23 + 1.75 * t);
          if(female){fore=down(.46+1.44*t);fore.x=.165;}
          if (i < 0) {
            fore = V(-0.22, -1, 0.54);
            upper = V(-0.36, -1, 0.46);
            grip = false;
            axis = V(0, 0, -1);
          }
        }
      } else if (id === "lateral") {
        const start=female ? .435 : .278, lift=start+(1.49-start)*t;
        upper = V(i*sin(lift)*cos(.26), -cos(lift), sin(.26)*sin(lift));
        const forward = unit(Z.clone().projectOnPlane(unit(upper)));
        fore = unit(upper).multiplyScalar(cos(.333)).addScaledVector(forward,sin(.333));
      } else if (has("row rowpair")) {
        upper = V(i * (id==="row" ? (female ? .62 : .49) : (female ? .54 : .42)), -cos(1.54 * t), -sin(1.54 * t));
        fore = V(i * (female ? .34 : .31), -1, -0.18 * t);
        if (id === "row" && i < 0) {
          goal = pos(knee).add(V(0,.124,female ? .0308 : .0256));
          axis=V(-1);
          hand=unit(V(0,-.79,.61));
          pole = V(-.38, 0, -1);
        }
      } else if (has("squat pausesquat")) {
        upper = fore = down(0.48 + 1.07 * t).add(V(.09*i,0,0));
        axis = V(i, 0, 0);
      } else if (has("goblet sumo extension pullover loadedbridge")) {
        axis = V(i);
        fixedGrip = true;
        const width = id==="sumo" ? .128 : id==="pullover" ? .075 : .055;
        if (id === "goblet") {
          // Keep the elbow in front of the chest even at the bottom of the squat.
          goal = V(
            i * .147,
            p.y + 0.022,
            p.z + (female ? 0.346 : 0.39) - 0.04 * t,
          );
          elbowSign = 1;
        } else if (id === "sumo") {
          goal = V(i * width, p.y - arm + 0.058, p.z + 0.223);
          elbowSign = -1;
        } else if (id === "loadedbridge") {
          goal = root.clone().add(V(i * .165, 0.187, -0.12));
          elbowSign = -1;
        } else {
          const angle = id === "extension" ? 0.12 + 1.78 * t : 0.11 + 1.39 * t;
          const a = id === "extension" ? 0.2 : angle - 0.09;
          const length = Math.sqrt(A * A - (p.x - i * width) ** 2);
          goal = V(
            i * width,
            p.y + length * cos(a) + (C + 0.048) * cos(angle),
            p.z - length * sin(a) - (C + 0.048) * sin(angle),
          );
          elbowSign = 1;
        }
      } else if (has("overhead press bench chest parkpress")) {
        const vertical = !has("chest parkpress"),
          oh = id === "overhead";
        if (id === "bench") {
          fixedGrip = true;
          goal = p.clone().add(V(i * 0.107, (female ? .206 : .19) * (1-t) + (arm + .01) * t, 0.122));
          axis = V(i);
        } else {
          // Lift in the scapular plane. The hand continues the forearm.
          const a = (oh ? 1.98 : 1.46) * (1 - t) + 0.105;
          upper = V(
            i * 0.89 * sin(a),
            vertical ? cos(a) : -0.48 * sin(a),
            vertical ? 0.46 * sin(a) : cos(a),
          );
          fore = V(
            -i * 0.12 * sin(a),
            vertical ? 1 : -0.04,
            vertical ? 0.065 : 1,
          );
          axis = vertical ? V(i) : V(0, -1, 0);
        }
      } else if (hang || id === "pulldown") {
        fixedGrip = true;
        const parallel = id === "neutral";
        const width = parallel
          ? Math.abs(p.x) + 0.065
          : id === "chinup"
            ? .209
            : bar?.x ?? 0.265;
        goal = V(
          i * width,
          bar?.y ?? (id === "pulldown" ? seatY + 0.075 : 1.04) +
            vec("Pelvis", u).y +
            arm -
            (parallel ? 0.003 : 0.024) -
            (id === "pulldown" ? arm * 0.75 * t : 0),
          parallel ? 0.061 : id === "pulldown" ? 0.107 : bar?.z ?? 0.15,
        );
        axis = parallel ? V(0, 0, 1) : V(id === "chinup" ? -i : i);
        elbowSign = parallel ? -i : scapular ? -1 : 1;
      } else if (id === "dips") {
        fixedGrip = true;
        goal = V(
          i * (female ? 0.218 : 0.252),
          1.17 + vec("Pelvis", u).y - arm + 0.02,
          female ? 0.012 : -0.032,
        );
        axis = V(0, 0, -1);
        elbowSign = i;
      } else if (prone || id === "birddog") {
        const bird = id === "birddog";
        goal = V(
          i * (bird ? Math.abs(p.x) : id === "closepush" ? 0.155 : 0.225),
          female ? (i===1 ? .042 : .0465) : (i===1 ? .0845 : .083),
          bird ? vec("Pelvis", u).y : female ? .355 : .39,
        );
        pole = V(i * (id === "closepush" ? 0.32 : 0.6), 0, -1);
        hand = Z.clone().applyAxisAngle(X,female ? .18 : .335);
        axis = V(i);
        if (bird && i === side) {
          const raised = p.clone().addScaledVector(down(half * t), arm - 0.007);
          goal.lerp(raised, t);
        }
      } else if (id === "wall" || bent || (singleCalf && i < 0)) {
        goal = V(
          i * (bent||singleCalf?Math.abs(rest.UpperArmL.p.x):.19),
          id === "wall" ? 1.36 : bent ? 1.26 : 1.39,
          id === "wall" ? (female ? .596 : .634) : supportZ,
        );
        pole = V(i * 0.64, -1, 0);
        axis = V(i);
        hand = Y;
      } else if (id === "inverted") {
        fixedGrip = true;
        goal = V(i * 0.235, 0.806, -0.246);
        axis = V(i);
        elbowSign = -1;
      } else if (has("bandrow parkrow")) {
        goal = p
          .clone()
          .add(V(i * 0.036, -0.08 - 0.12 * t, arm - 0.024 - (arm - 0.11) * t));
        pole = V(i * 0.55, -1, -1);
        axis = V(0, -1, 0);
      } else if (id === "deadbug") {
        const angle = i === side ? 1.36 * t : 0;
        upper = fore = V(0, cos(angle), -sin(angle));
        axis = V(0, sin(angle), cos(angle));
      } else if (id === "crunch") {
        // Reach alongside the thighs. Keep the hands clear of the knees,
        // with a small elbow bend, independent of thoracic rotation.
        upper = V(i * .51, -.09 + .04*t, 1);
        fore = V(i * .23, .11 + .045*t, 1);
        axis = V(0,-1,0);
      } else if (floor) {
        upper = fore = V(i * 0.28, bridge ? (female ? -.172 : -.067) : -.04, 1);
        axis = V(0, -1, 0);
      } else if (id === "sideleg") {
        upper = fore = i === 1 ? V(1, female ? .03 : .23, .17) : V(-1, .05, .37);
        axis = Z;
      }
      if(loads.includes(s)&&has("dbcalf singlecalf shrug split hinge")){
        // Keep the weights on the outside of the legs. The offset includes
        // plate radius and the different shoulder widths of the two rigs.
        const extra=id==="split"?.12:id==="hinge"?.09:0;
        upper.x=i*((female ? .51 : .35)+extra);
        fore.x=i*((female ? .32 : .15)+extra);
      }
      if (id === "bandcurl") axis = V(-i);
      if(id==="machinerow"){
        const angle=(female ? .13 : .235)*(1-t)-.13*t;
        goal=V(i*.245,.295+.68*cos(angle),.14+.68*sin(angle));
        axis=V(i); grip=true; fixedGrip=true;
      }
      if(isKneeMachine(id)){ axis=V(i); goal=V(i*0.267,0.663,-0.083); elbowSign=1; grip=true; fixedGrip=true; }
      if (fixedGrip) {
        // Solve to the shaft centre. Keep the elbow-to-grip vector in the
        // plane normal to the bar, including the finite length of the palm.
        const { reach, pad } = dims[s];
        const normal = Math.abs(axis.x) > 0.5 ? X : Z;
        const depth = goal.clone().sub(p).dot(normal);
        const origin = p.clone().addScaledVector(normal, depth);
        const projected = Math.sqrt(Math.max(0.0001, A * A - depth * depth));
        const lever = Math.hypot(C + reach, pad);
        const pole = normal
          .clone()
          .cross(goal.clone().sub(origin))
          .multiplyScalar(elbowSign);
        const elbow = bend(origin, goal, projected, lever, pole);
        upper = elbow.clone().sub(p);
        fore = goal
          .clone()
          .sub(elbow)
          .applyAxisAngle(axis, -i * Math.atan2(pad, C + reach));
      } else if (goal) {
        const elbow = bend(p, goal, A, C, pole);
        upper = elbow.clone().sub(p);
        fore = goal.clone().sub(elbow);
      }
      // Avoid an antipodal rotation as the upper arm crosses the overhead pose.
      if (hang || has("pulldown pullover extension overhead deadbug")) {
        const fromRest = Q().setFromUnitVectors(unit(vec(u, j)), Z);
        apply(u, Q().setFromUnitVectors(Z, unit(upper)).multiply(fromRest));
      } else direct(u, j, upper);
      // Transport the palm frame by the shortest arc to avoid wrist roll.
      // Only an open palm braced on a surface needs independent extension.
      const d = unit(fore),
        palm = hand || d;
      const palmFrame = basis(palm, axis);
      const foreFrame = Q().setFromUnitVectors(palm, d).multiply(palmFrame);
      apply(j, foreFrame.multiply(F));
      apply(h, palmFrame.multiply(H));
      for (const [helper, source] of [["Elbow", "Forearm"], ["Knee", "Shin"]]) {
        const joint = b[helper + s];
        if (joint) joint.quaternion.copy(local[helper + s]).slerp(b[source + s].quaternion, .5);
      }
      const bulge = 1 + .09 * Math.min(1, upper.angleTo(fore) / 2.1);
      b["Flexor" + s]?.scale.set(bulge, 1, bulge);
      for (const key of ["Thumb", "Index", "Middle", "Ring", "Little"])
        for (let k = 1; k <= 3; k++) {
          const name = key + k + s;
          b[name].quaternion.copy(grip ? closed[name] : local[name]);
          if (id==="birddog" || prone || ((bent || id==="wall" || (singleCalf&&i<0)) && hand)) {
            // Uncurl the source hand in the support plane.
            const thumb = key === "Thumb";
            const adjustments = !prone && id!=="birddog" ?
              (female ? thumb ? [-.16,-.03,0] : [.045,0,0]
                      : thumb ? [-.40,-.12,0] : [key==="Index"?-.28:-.16,-.13,-.04])
              : female
              ? thumb ? [-.34,0,0] : [-.16,-.06,0]
              : thumb ? [-.49,-.11,0] : [key==="Index" ? -.55 : -.42,-.29,-.1];
            const parent = b[name].parent.getWorldQuaternion(Q());
            b[name].quaternion.premultiply(parent.clone().invert()
              .multiply(rx(adjustments[k-1])).multiply(parent));
          }
        }
      for (const mesh of contactMeshes) {
        const thighAxis = unit(pos("Shin"+s).sub(pos("Thigh"+s)));
        const shinAxis = unit(pos("Shoe"+s).sub(pos("Shin"+s)));
        // Compress the inner thigh instead of widening the stance further.
        const folded = has("press bench pullover crunch bridge loadedbridge singlebridge split lunge");
        mesh.morphTargetInfluences[mesh.morphTargetDictionary["Adductor"+s]]=folded?T.MathUtils.smoothstep(thighAxis.angleTo(Y.clone().negate().applyQuaternion(body)),.10,1.05):0;
        poseTissue(mesh,s,floor&&id!=="crunch",(id==="machinerow" ? .1 : .5)*(1-cos(2*PI*cycle)),
          upper.angleTo(Y.clone().negate().applyQuaternion(body)),id === "legcurl" ? 0 : thighAxis.angleTo(shinAxis),
          upper.angleTo(fore),forefoot && !(singleCalf && i<0) ? foot : 0,
          has("pullup chinup neutral assisted pulldown row rowpair machinerow inverted bandrow parkrow"),
          has("press chest bench pushup closepush knee wall parkpress"),grip,id==="legcurl"?thighAxis.angleTo(shinAxis):0);
        mesh.morphTargetInfluences[mesh.morphTargetDictionary["Contact"+s]] = 0;
      }
      b[l].scale.setScalar(1);
    }
    driveRoll?.();
    const L = pos("LoadL"),
      R = pos("LoadR"),
      mid = L.clone().lerp(R, 0.5);
    if (hang || has("pulldown inverted bench")) {
      if (id === "neutral") {
        for (const [s, v] of [
          ["L", L],
          ["R", R],
        ])
          stick(s, v, Z, 0.37);
      } else stick("bar", mid, X, id === "bench" ? 1.58 : 1.04);
      if (id === "bench")
        for (const i of [-1, 1])
          stick(
            "plate" + i,
            mid.clone().addScaledVector(X, i * 0.59),
            X,
            0.078,
            0.17,
            0x323e50,
          );
      if (id === "assisted")
        block(
          "support",
          pos("ShoeL")
            .setX(0)
            .add(V(0, -.113, .035)),
          [0.54, 0.042, 0.38],
        );
      if (id === "pulldown") part("cable", mid, V(0, 2.19, 0.17), 0.006);
    }
    if (id === "dips")
      for (const [s, v] of [
        ["L", L],
        ["R", R],
      ]) {
        stick(s, v, Z, 0.73);
        part("post" + s, V(v.x, 0, -0.24), V(v.x, v.y, -0.24), 0.027);
      }
    if (has("sumo goblet loadedbridge pullover extension")) {
      // A collar must clear the entire closed hand, including the little finger.
      const collar = Math.abs(L.x-R.x)/2 + (female ? .048 : .061) + .028;
      stick("grip", mid, X, 2*(collar+.028));
      for (const i of [-1, 1])
        stick(
          "disc" + i,
          mid.clone().addScaledVector(X, i * collar),
          X,
          0.056,
          0.082,
          0x323e50,
        );
    }
    if(cableCurl)cableMachine({props,L,R});
    else if (has("bandrow bandcurl chest parkpress parkrow")) {
      for (const [s, v] of [
        ["L", L],
        ["R", R],
      ]) {
        const anchor =
          id === "bandcurl" ? V(Math.sign(v.x)*(female ? .147 : .235), 0.016, .06) : V(v.x, 0.33, 0.93);
        const handleAxis = Y.clone().applyQuaternion(quat("Load" + s));
        // Route links into the lower end of the handle, outside the hand.
        const socket=v.clone().addScaledVector(handleAxis,id==="bandcurl" ? -.085 : handleAxis.y>0?-.085:.085);
        part(
          "link" + s,
          anchor,
          socket,
          has("bandrow bandcurl") ? 0.006 : 0.018,
          has("bandrow bandcurl") ? lime : steel,
        );
        stick(
          "handle" + s,
          v,
          Y.clone().applyQuaternion(quat("Load" + s)),
          0.17,
        );
      }
    }
    if(id==="machinerow"){
      const seatH = female ? .442 : .418;
      block("seat",V(0,seatH,-.16),[.39,.082,.34]);
      block("post",V(0,seatH/2,-.16),[.09,seatH,.09],steel);
      block("base",V(0,.035,.04),[.115,.07,.82]);
      block("chestPad",V(0,.938,female ? -.0008 : -.0446),[.199,.205,.063]);
      part("padSupport",V(0,.938,female ? .04 : -.005),V(0,.05,.1),.012);
      for(const i of [-1,1]){
        const pivot=V(i*.342,.295,.14);
        const hand= i===1?L:R;
        const end=hand.clone().setX(pivot.x);
        part("arm"+i,pivot,end,.022);
        stick("grip"+i,hand,X,.20,.014,0x273e51);
        stick("pivot"+i,pivot,X,.08,.05,lime);
        part("brace"+i,pivot,V(i*.34,.045,.36),.029);
        block("foot"+i,V(i*.34,.036,.36),[.11,.072,.24]);
      }
      block("platform",V(0,.056,.225),[.54,.042,.34],0x263848);
      block("rail",V(0,.035,.36),[.74,.07,.09]);
    }
    else if(isKneeMachine(id)) machineProps({id,t,pos,part,block,stick});
    else if (seat || id === "bench") {
      block(
        "seat",
        id === "bench" ? V(0, 0.364, -0.30) : V(0, (female ? .446 : .424) - (has("parklegs legpress") ? .007 : 0), -.155),
        id === "bench" ? [0.31, 0.09, 1.0] : [.39, .07, .368],
      );
      block("base", V(0, 0.2, -0.15), [0.21, 0.4, 0.19]);
      if (has("chest parkpress legpress parklegs"))
        block(
          "back",
          V(0, 0.82, id === "chest" || id === "parkpress" ? (female ? -.398 : -.376) : (female ? -.493 : -.472)),
          [.305, .77, .078],
        ).rotation.x = lean;
      if (has("legpress parklegs"))
        block(
          "platform",
          pos("ShoeL")
            .setX(0)
            .add(V(0, .02, 0)).setZ(sledDepth()),
          [0.69, 0.46, 0.045],
        );
    }
    if (bent || has("wall singlecalf tibraise")) {
      const wall = block(
        "wall",
        V(
          0,
          0.87,
          id === "tibraise" ? -0.26 : palmPlane(),
        ),
        [0.98, 1.74, 0.04],
      );
      wall.material.transparent = true;
      wall.material.opacity = 0.19;
      wall.material.depthWrite = false;
    }
    if (low && id !== "bench")
      block("mat", V(0, -0.004, 0), id==="sideleg"?[2.25,.008,.82]:[0.82, 0.008, 2.25], 0x45526a);
    for(const mesh of contactMeshes){
      const k=mesh.morphTargetDictionary.CurlSupport;
      if(k!==undefined)mesh.morphTargetInfluences[k]=id==="crunch"?1-T.MathUtils.smoothstep(t,.5,1):0;
    }
    scene.updateMatrixWorld(true);
  }
  setTime(0);
  return { setTime, reversal, duration, center, loads, showWeights, legs, low, tall };
}

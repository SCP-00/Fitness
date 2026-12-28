import {studioCue} from "../desktop/technique.js";
import { names } from "../model.js";
import { currentKit } from "../desktop/kit.js";
import { requestEngine, fmt } from "../model.js";
import { roles, muscle } from "../desktop/muscles.js";
const catalog = { ...names, rack: "Banco, barra, cuerda y banda" };
document.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-studio]");
  if (!button || document.querySelector("#studio")) return;
  const box = document.createElement("dialog");
  box.id = "studio";
  box.innerHTML = `<div class="spread"><h2>Estudio 3D</h2><button type="button" aria-label="Cerrar estudio" id="dismiss">Cerrar ×</button></div>
 <div class="studio-line"><select id="clip" aria-label="Escena">${Object.entries(
   catalog,
 )
   .map(([id, name]) => `<option value="${id}">${name}</option>`)
   .join(
     "",
   )}</select><select id="avatar" aria-label="Figura"><option value="m">Hombre</option><option value="f">Mujer</option></select></div>
 <div id="layers" class="studio-line"><button type="button" id="trace" aria-pressed="false">Trayectoria</button><button type="button" id="zones" aria-pressed="false">Zonas</button><select id="effort" aria-label="Esfuerzo simulado"><option value="0">Suave · RIR 4+</option><option value="1">Medio · RIR 2–3</option><option value="2">Alto · RIR 0–1</option></select><select id="discs" aria-label="Montaje por mancuerna"></select></div><div id="readout" class="micro"></div><div id="viewport"><small>Preparando el modelo…</small></div>
 <div class="studio-line"><button id="play">Reproducir</button><input aria-label="Posición" id="phase" type="range" min="0" max="1000" value="0"><select aria-label="Velocidad" id="speed"><option value=".25">¼ ×</option><option value=".5">½ ×</option><option value="1" selected>1 ×</option></select></div>
 <div id="rehearsal"><div class="studio-line"><button id="prepare">Inicio</button><button id="turn">Punto de giro</button><button id="other">Otro lado</button><button id="inspect">Ver detalle</button></div><p id="cue"></p><small id="review"></small></div>
 <div class="studio-line"><select id="detail" aria-label="Enfoque"><option value="">Cuerpo</option><option value="LoadL">Mano izquierda</option><option value="LoadR">Mano derecha</option><option value="ShoeL">Tobillo izquierdo</option><option value="ShoeR">Tobillo derecho</option><option value="ForearmL">Codo izquierdo</option><option value="ClavicleL">Hombro</option><option value="Chest">Tronco</option><option value="Pelvis">Cadera</option><option value="ShinL">Rodilla izquierda</option><option value="ShinR">Rodilla derecha</option></select><button data-angle="0">Frente</button><button data-angle="90">Lateral</button><button data-angle="180">Espalda</button><button data-angle="38">Restablecer</button></div>
 <p class="micro">Arrastra para girar · rueda para acercar. El esfuerzo simulado ralentiza la fase de fuerza. RIR indica repeticiones en reserva. Las zonas muestran funciones musculares estimadas, sin medir activación. El peso indicado es nominal. Guía experimental. Los apoyos y los ángulos pueden diferir de tu ejecución.</p>`;
  document.body.append(box);
  box.showModal();
  const get = (id) => box.querySelector("#" + id),
    area = get("viewport"),
    avatar = get("avatar"),
    clip = get("clip"),
    phase = get("phase"),
    play = get("play");
  clip.value = button.dataset.studio;
  avatar.value = localStorage.getItem("fb-figure") === "woman" ? "f" : "m";
  const effort = get("effort"),
    rir = button.closest(".training")
      ? document.querySelector("#set [name=rir]")?.value
      : null;
  effort.value = rir
    ? Number(rir) < 2
      ? "2"
      : Number(rir) < 4
        ? "1"
        : "0"
    : "1";
  let renderer,
    frame,
    model,
    tag = 0;
  const cache = new Map();
  const dispose = (o, keepSkin = false) =>
    o?.traverse((c) => {
      if (c.isMesh || c.isLine) {
        if (keepSkin && c.isSkinnedMesh) {
          c.skeleton.dispose();
          return;
        }
        c.geometry.dispose();
        for (const v of Object.values(c.material))
          if (v?.isTexture) v.dispose();
        c.material.dispose();
        c.skeleton?.dispose();
      }
    });
  get("dismiss").onclick = () => box.close();
  box.onclose = () => {
    tag++;
    cancelAnimationFrame(frame);
    dispose(model, true);
    for (const source of cache.values()) dispose(source.scene);
    cache.clear();
    renderer?.dispose();
    renderer?.forceContextLoss();
    box.remove();
  };
  try {
    const [T, { GLTFLoader }, { exercise }] = await Promise.all([
      import("./three.module.js"),
      import("./GLTFLoader.js"),
      import("./exercise.js"),
    ]);
    if (!box.open) return;
    renderer = new T.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const canvas = renderer.domElement,
      world = new T.Scene(),
      camera = new T.PerspectiveCamera(32, 1, 0.02, 60);
    const key = new T.DirectionalLight(0xfff5ee, 2.25);
    key.position.set(-3, 6, -4);
    const rim = new T.DirectionalLight(0xaecbff, 2.1);
    rim.position.set(3, 3, 3);
    const grid = new T.GridHelper(5, 20, 0x566673, 0x364456);
    grid.position.y = -0.005;
    world.add(key, rim, new T.HemisphereLight(0xffffff, 0xabb8de, 1.65), grid);
    const note = area.querySelector("small");
    area.append(canvas);
    let yaw = 0.66,
      pitch = 0.17,
      zoom = 1,
      playing = false,
      mixer,
      time = 0,
      duration = 4,
      previous = 0,
      dirty = true;
    const trace = get("trace"),
      zones = get("zones"),
      select = get("discs"),
      readout = get("readout");
    const selected = button.closest(".training")
      ? Number(document.querySelector("#set [name=grams]")?.value)
      : 0;
    const kit = currentKit();
    const recipes = kit
      ? await requestEngine({ operation: "plates", ...kit }).catch(() => null)
      : null;
    if (!box.open) return;
    const saved = {};
    let refresh = () => {};
    for (const b of [trace, zones])
      b.onclick = () => {
        b.setAttribute(
          "aria-pressed",
          String(b.getAttribute("aria-pressed") !== "true"),
        );
        dirty = true;
      };
    function layers(id) {
      refresh = () => {};
      readout.textContent = "";
      get("layers").hidden = id === "rack";
      select.hidden = true;
      if (id === "rack") return;
      const bones = {},
        meshes = [];
      model.traverse((o) => {
        if (o.isBone) bones[o.name.replaceAll(".", "")] = o;
        if (o.isSkinnedMesh && o.name.startsWith("Tripo_")) meshes.push(o);
      });
      const position = (b) => b.getWorldPosition(new T.Vector3());
      const lower = mixer.legs;
      const joints = (
        lower
          ? ["ThighL", "ShinL", "ShoeL"]
          : ["UpperArmL", "ForearmL", "HandL"]
      ).map((k) => bones[k]);
      const loads = mixer.loads.map((s) => bones["Load" + s]);
      const tracked = loads[0] || bones[lower ? "Pelvis" : "UpperArmL"];
      const points = [];
      for (let j = 0; j <= 48; j++) {
        mixer.setTime((duration * j) / 96);
        points.push(position(tracked));
      }
      mixer.setTime(0);
      const path = new T.Line(
        new T.BufferGeometry().setFromPoints(points),
        new T.LineBasicMaterial({ color: 0xffdb66, depthTest: false }),
      );
      path.renderOrder = 9;
      model.add(path);
      const lists = roles[id].map((l) => l.split(" ").filter(Boolean));
      const mode = loads.length === 1 ? "single" : "dumbbells";
      const choices = loads.length ? recipes?.[mode] : null;
      const initial =
        saved[id] ?? (id === button.dataset.studio ? selected : 0);
      const palette = [0xbdfa58, 0xbe9dff, 0x5ed6d4];
      for (const mesh of meshes) {
        const geo = mesh.geometry,
          idx = geo.attributes.skinIndex;
        const keys = mesh.skeleton.bones.map((b) => b.name.replaceAll(".", ""));
        const key = (i) => keys[idx.getX(i)].replace(/^Spine(Lumbar|Transition|Thoracic)$/, "Spine");
        const xyz = geo.attributes.position;
        function region(i) {
          const x = Math.abs(xyz.getX(i)),
            y = xyz.getY(i),
            z = xyz.getZ(i),
            bone = key(i).replace(/[LR]$/, "");
          const front = z > -0.015;
          if (bone === "Forearm") return "fore";
          if (bone === "UpperArm")
            return (avatar.value === "f" ? x < 0.222 : y > 1.285)
              ? "shoulder"
              : (avatar.value === "f" ? z > -0.015 : z > -0.05)
                ? "biceps"
                : "triceps";
          if (bone === "Clavicle") return "shoulder";
          if (bone === "Thigh" || bone === "Pelvis") {
            if (y > 0.755 && !front) return "glute";
            if (y > 0.88) return "abs";
            return x < 0.072 ? "adductor" : front ? "quad" : "ham";
          }
          if (bone === "Shin")
            return front ? "shin" : y < 0.27 ? "soleus" : "calf";
          if (bone === "Chest" || bone === "Spine" || bone === "Neck") {
            if (front)
              return y > 1.185
                ? x > 0.128
                  ? "serratus"
                  : "chest"
                : x > 0.085
                  ? "side"
                  : "abs";
            return y > 1.29
              ? x < 0.084
                ? "trap"
                : "scapula"
              : x > 0.065
                ? "lat"
                : "back";
          }
        }
        const color = [];
        for (let i = 0; i < idx.count; i++) {
          const part = [region(i)];
          const role = lists.findIndex((list) =>
            list.some((k) => part?.includes(k)),
          );
          const c = new T.Color(role < 0 ? 0x677489 : palette[role]);
          color.push(c.r, c.g, c.b);
        }
        geo.setAttribute("color", new T.Float32BufferAttribute(color, 3));
        mesh.userData.base = mesh.material.color.clone();
        if (!("baseMap" in mesh.material.userData))
          mesh.material.userData.baseMap = mesh.material.map;
        mesh.userData.map = mesh.material.userData.baseMap;
        mesh.material.map = mesh.userData.map;
        mesh.material.needsUpdate = true;
      }
      const handles = loads.map(() => new T.Group());
      for (const group of handles) model.add(group);
      const gravity = new T.ArrowHelper(
        new T.Vector3(0, -1, 0),
        new T.Vector3(),
        0.28,
        0xffdb66,
        0.06,
        0.04,
      );
      gravity.traverse((o) => {
        if (o.material) {
          o.material.depthTest = false;
          o.renderOrder = 10;
        }
      });
      model.add(gravity);
      let grams = 0;
      let caption = loads.length ? "Montaje ilustrativo" : "";
      if (choices?.length) {
        select.hidden = false;
        select.innerHTML =
          '<option value="">Ejemplo visual</option>' +
          choices
            .map(
              (r) =>
                `<option value="${r.grams}">${fmt(r.grams / 1000)} kg por mano</option>`,
            )
            .join("");
        select.value = choices.some((r) => r.grams === initial)
          ? String(initial)
          : "";
        select.onchange = () => {
          const recipe = choices.find((r) => r.grams === Number(select.value));
          saved[id] = Number(select.value);
          mixer.showWeights(!!recipe);
          const labels = ["0,5 kg", "1,25 kg", "2,5 kg", "10 lb"];
          grams = recipe?.grams || 0;
          caption = recipe
            ? "Por extremo · " +
              (recipe.side
                .map((n, i) => (n ? n + " × " + labels[i] : ""))
                .filter(Boolean)
                .join(" + ") || "Solo mango y cierres")
            : "Montaje ilustrativo";
          for (const group of handles) {
            dispose(group);
            group.clear();
            if (!recipe) continue;
            const add = (x, r, w, col) => {
              const piece = new T.Mesh(
                new T.CylinderGeometry(r, r, w, 28),
                new T.MeshStandardMaterial({
                  color: col,
                  metalness: 0.32,
                  roughness: 0.43,
                }),
              );
              piece.rotation.z = Math.PI / 2;
              piece.position.x = x;
              group.add(piece);
            };
            add(0, 0.014, 0.41, 0xced9e3);
            for (const sign of [-1, 1]) {
              let x = 0.076;
              for (let i = 3; i >= 0; i--)
                for (let j = 0; j < recipe.side[i]; j++) {
                  add(
                    (x + 0.009) * sign,
                    [0.046, 0.062, 0.078, 0.096][i],
                    0.017,
                    [0x5ed6d4, 0xbe9dff, 0xbdfa58, 0xff9269][i],
                  );
                  x += 0.019;
                }
              add((x + 0.006) * sign, 0.028, 0.012, 0x909da7);
            }
            group.rotation.y = [
              "row",
              "hinge",
              "hammer",
              "rowpair",
              "lateral",
              "shrug",
            ].includes(id)
              ? Math.PI / 2
              : 0;
          }
          dirty = true;
        };
        select.onchange();
      }
      let colored = false;
      refresh = () => {
        const tint = zones.getAttribute("aria-pressed") === "true";
        if (tint !== colored) {
          for (const mesh of meshes) {
            mesh.material.map = tint ? null : mesh.userData.map;
            mesh.material.vertexColors = tint;
            mesh.material.color.copy(
              tint ? new T.Color(0xffffff) : mesh.userData.base,
            );
            mesh.material.needsUpdate = true;
          }
          colored = tint;
        }
        handles.forEach((g, i) => {
          g.position.copy(position(loads[i]));
          g.quaternion
            .copy(loads[i].getWorldQuaternion(new T.Quaternion()))
            .multiply(
              new T.Quaternion().setFromAxisAngle(
                new T.Vector3(0, 0, 1),
                Math.PI / 2,
              ),
            );
        });
        path.visible = trace.getAttribute("aria-pressed") === "true";
        const [a, b, c] = joints.map(position);
        const angle = Math.round((180 / Math.PI) * a.sub(b).angleTo(c.sub(b)));
        gravity.visible = Boolean(path.visible && grams);
        const info = [
          [
            "Suave · 4 o más en reserva",
            "Medio · 2–3 en reserva",
            "Alto · 0–1 en reserva",
          ][Number(effort.value)],
        ];
        if (path.visible && lower) {
          const hip = position(bones.ThighL);
          const trunk = position(bones.UpperArmL)
            .add(position(bones.UpperArmR))
            .multiplyScalar(0.5);
          info.push(
            "Cadera · " +
              Math.round(
                (trunk.sub(hip).angleTo(position(bones.ShinL).sub(hip)) * 180) /
                  Math.PI,
              ) +
              "° internos",
          );
        }
        if (gravity.visible) {
          gravity.position.copy(position(loads[0]));
          const weight = (grams * 9.80665) / 1000;
          const center = position(lower ? bones.ThighL : bones.ForearmL);
          const d = Math.hypot(
            gravity.position.x - center.x,
            gravity.position.z - center.z,
          );
          info.push(
            "↓ " +
              fmt(Math.round(weight * 10) / 10) +
              " N por mancuerna · momento externo sobre " +
              (lower ? "cadera" : "codo") +
              " del lado mostrado " +
              fmt(Math.round(weight * d * 10) / 10) +
              " N·m",
          );
        }
        readout.textContent = [
          ...info,
          caption,
          path.visible
            ? `${lower ? "Rodilla" : "Codo"} · ${angle}° internos · trazo de ${loads.length ? "mancuerna" : lower ? "cadera" : "hombro"}`
            : "",
          tint
            ? "Regiones aproximadas · verde principal, violeta secundario, turquesa estabilizador. Principales · " +
              lists
                .map(
                  (l, j) =>
                    (j ? ["", "Secundarios · ", "Estabilizadores · "][j] : "") +
                    (l.map((k) => muscle[k]).join(", ") || "—"),
                )
                .join(" / ")
            : "",
        ]
          .filter(Boolean)
          .join("  /  ");
      };
    }
    function draw() {
      if (!model) return;
      const ground = mixer?.low || !mixer,
        tall = mixer?.tall,
        center = mixer?.center.y ?? 0.64;
      const w = area.clientWidth,
        h = area.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      mixer?.setTime(time);
      const focus = mixer && get("detail").value && model.getObjectByName(get("detail").value);
      const r =
        (focus ? (["LoadL","LoadR"].includes(get("detail").value)?.62:1.52) : tall ? 4.75 : clip.value === "rack" ? 4.65 : ground ? 4 : 4.05) *
        zoom *
        Math.max(1, 1.25 / camera.aspect);
      camera.position.set(
        -r * Math.sin(yaw) * Math.cos(pitch),
        center + r * Math.sin(pitch),
        (mixer ? 1 : -1) * r * Math.cos(yaw) * Math.cos(pitch),
      );
      const target = new T.Vector3(0, center, 0);
      if (focus) {
        camera.position.sub(target);
        focus.getWorldPosition(target);
        camera.position.add(target);
      }
      camera.lookAt(target);
      refresh();
      renderer.render(world, camera);
    }
    function loop(now) {
      if (!box.open) return;
      if (
        canvas.width !==
          Math.floor(area.clientWidth * renderer.getPixelRatio()) ||
        canvas.height !==
          Math.floor(area.clientHeight * renderer.getPixelRatio())
      ) {
        renderer.setSize(area.clientWidth, area.clientHeight, false);
        dirty = true;
      }
      if (playing) {
        time =
          (time +
            (Math.min(100, now - previous) * Number(get("speed").value)) /
              1000) %
          duration;
        phase.value = String((time / duration) * 1000);
        dirty = true;
      }
      previous = now;
      if (dirty) {
        draw();
        dirty = false;
      }
      frame = requestAnimationFrame(loop);
    }
    const pause = () => {
      playing = false;
      play.textContent = "Reproducir";
    };
    // Share geometry and texture uploads across all movements of one athlete.
    function instance(source) {
      const scene = source.scene.clone(true),
        nodes = new Map();
      scene.traverse((o) => {
        if (o.isBone) nodes.set(o.name, o);
      });
      const skins = new Map();
      scene.traverse((o) => {
        if (!o.isSkinnedMesh) return;
        const skin = o.skeleton;
        if (!skins.has(skin))
          skins.set(
            skin,
            new T.Skeleton(
              skin.bones.map((b) => nodes.get(b.name)),
              skin.boneInverses,
            ),
          );
        o.bind(skins.get(skin), o.bindMatrix.clone());
        if (o.name.startsWith("Tripo_")) {
          o.material.vertexColors = false;
          if (o.material.userData.baseMap)
            o.material.map = o.material.userData.baseMap;
        }
      });
      return { scene, animations: source.animations };
    }
    async function load() {
      const version = ++tag,
        id = clip.value,
        rack = id === "rack";
      pause();
      area.removeAttribute("data-ready");
      refresh = () => {};
      note.hidden = false;
      note.textContent = "Preparando el modelo…";
      get("detail").disabled = rack;
      get("detail").value="";
      get("rehearsal").hidden=true;
      avatar.disabled = rack;
      play.disabled = phase.disabled = get("speed").disabled = true;
      const file = rack ? id : avatar.value + "-" + id;
      try {
        const key = rack ? "rack" : avatar.value;
        const source =
          cache.get(key) ??
          (await new GLTFLoader().loadAsync(
            new URL(
              "./" + (rack ? "rack" : "athlete-" + avatar.value) + ".glb",
              import.meta.url,
            ).href,
          ));
        if (version !== tag) {
          if (!cache.has(key)) dispose(source.scene);
          return;
        }
        if (!rack) cache.set(key, source);
        const asset = rack ? source : instance(source);
        if (model) {
          world.remove(model);
          dispose(model, Boolean(mixer));
        }
        model = asset.scene;
        world.add(model);
        mixer = null;
        time = 0;
        phase.value = "0";
        if (!rack) {
          mixer = exercise(asset, id, () => Number(effort.value));
          duration = mixer.duration;
          const tips=studioCue(id);
          get("rehearsal").hidden=false;
          get("other").hidden=duration===4;
          get("cue").textContent=tips?.join(" ")??"";
          const reviewed=["crunch","pullup","kneeraise","bench","wall","knee","pushup","chest","legpress","pulldown"].includes(id);
          get("review").textContent=(reviewed?"Guía escrita revisada":"Sin guía específica revisada")+" · Sin comparación en vídeo · Validación profesional pendiente";
          const checkpoint=(start,side=0)=>{
            pause();
            time=4*(side+(start?0:mixer.reversal()));
            phase.value=String(1000*time/duration);
            get("cue").textContent=tips?.[start?0:1]??"";
            dirty=true;
          };
          get("prepare").onclick=()=>checkpoint(true);
          get("turn").onclick=()=>checkpoint(false);
          get("other").onclick=()=>checkpoint(false,1);
          get("inspect").onclick=()=>{
            const key=["calf","dbcalf","singlecalf","tibraise"].includes(id)?"ShoeL":
             id==="shrug"?"ClavicleL":id==="crunch"?"Chest":
             ["hinge","bridge","singlebridge","loadedbridge"].includes(id)?"Pelvis":
             mixer.legs?"ShinL":"ForearmL";
            get("detail").value=key;
            yaw=key==="ClavicleL"?.45:key==="ForearmL"?-1.22:-Math.PI/2;
            pitch=.06;zoom=key==="ShoeL"?.72:1.08;dirty=true;
          };
          play.disabled = phase.disabled = get("speed").disabled = false;
        }
        layers(id);
        yaw = ["row", "concentration"].includes(id)
          ? -1.06
          : mixer?.low || mixer?.legs || id === "wall"
            ? 1.21
            : 0.66;
        pitch = ["press", "pushup", "rack"].includes(id) ? 0.42 : 0.14;
        zoom = 1;
        note.hidden = true;
        dirty = true;
        draw();
        area.dataset.ready = file;
      } catch (err) {
        if (version === tag) {
          note.textContent =
            "No se pudo abrir la escena. Prueba otra variante.";
          console.error(err);
        }
      }
    }
    effort.onchange = () => {
      dirty = true;
    };
    clip.onchange = avatar.onchange = load;
    play.onclick = () => {
      if (playing) pause();
      else {
        playing = true;
        play.textContent = "Pausar";
        get("cue").textContent=studioCue(clip.value)?.join(" ")??"";
      }
    };
    get("detail").onchange = () => draw();
    phase.oninput = () => {
      pause();
      time = (Number(phase.value) / 1000) * duration;
      dirty = true;
    };
    for (const b of box.querySelectorAll("[data-angle]"))
      b.onclick = () => {
        yaw = (Number(b.dataset.angle) * Math.PI) / 180;
        if(b.dataset.angle==='38')get('detail').value='';
        pitch = Number(b.dataset.angle) === 38 ? 0.32 : 0.08;
        zoom = 1;
        dirty = true;
      };
    canvas.onpointerdown = (ev) => canvas.setPointerCapture(ev.pointerId);
    canvas.onpointermove = (ev) => {
      if (canvas.hasPointerCapture(ev.pointerId)) {
        yaw -= ev.movementX * 0.012;
        pitch = Math.min(1.4, Math.max(-0.25, pitch + ev.movementY * 0.01));
        dirty = true;
      }
    };
    canvas.onwheel = (ev) => {
      ev.preventDefault();
      zoom = Math.min(1.6, Math.max(0.5, zoom * Math.exp(ev.deltaY * 0.001)));
      dirty = true;
    };
    frame = requestAnimationFrame(loop);
    await load();
    if (
      button.classList.contains("watch") &&
      mixer &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      play.click();
  } catch (err) {
    area.textContent =
      "El visor requiere WebGL 2. Las guías y los mapas SVG siguen disponibles.";
    console.error(err);
  }
});

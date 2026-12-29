import {wrapBackup,readBackup} from "./backupZip.js";
import {combineMobile} from "./androidTransfer.js";
import {loadReview} from "./symmetry.js";
import { validAgenda, validBooking, validDay, localDate } from "./schedule.js";
import { pack, unpack, maxBytes } from "./portable.js";
import { validDaily, type Daily } from "./daily.js";
import {
  db,
  save,
  replaceState,
  syncToday,
  unreadable,
  places,
  goals,
  groups,
  gearNames,
  metrics,
  activities,
  names,
  type State,
} from "../model.js";
type Snapshot = { version: number; state: State };
type Local = {
  bite?:{version:number;rows:{day:string;row:Daily}[]};
  review?: unknown;
  recovered?: boolean;
  seed:
    | (NonNullable<State["archive"]> & {
        entries: State["entries"];
        version: number;
      })
    | null;
  snapshot: Snapshot | null;
};
const invoke = (
  window as Window & {
    __TAURI__?: {
      core: { invoke: <T>(name: string, args?: unknown) => Promise<T> };
    };
  }
).__TAURI__?.core.invoke;
let writes = Promise.resolve();
export let storage = "En este navegador";
if (invoke)
  window.addEventListener("freebody-close", async () => {
    let draining;
    do {
      draining = writes;
      await draining;
    } while (draining !== writes);
    if (storage === "Error de copia local") {
      document.querySelector("[role=status]")!.textContent =
        "Hay cambios sin guardar. Exporta una copia ahora. Cerrar otra vez descartará esos cambios.";
      return;
    }
    await invoke("finish_close");
  });
export async function initialize() {
  if (!invoke) {
    if (unreadable) throw Error("No se puede leer el almacenamiento local.");
    return;
  }
  const { seed, snapshot, recovered, review, bite } = await invoke<Local>("local_data");
  const invalidCache =
    unreadable ||
    (!!localStorage.getItem("freebody-v1") &&
      !validSnapshot({ version: 1, state: db }));
  if (invalidCache && !snapshot)
    throw Error("No hay una copia válida del registro.");
  if (snapshot) {
    if (!validSnapshot(snapshot)) throw Error("Copia no compatible.");
    if (
      !invalidCache &&
      localStorage.getItem("freebody-v1") &&
      JSON.stringify(db) !== JSON.stringify(snapshot.state)
    ) {
      await invoke("create_point", { snapshot: { version: 1, state: db } });
    }
    replaceState(snapshot.state);
  }
  syncToday();
  if (seed && !db.archive) {
    if (
      seed.version !== 1 ||
      !Array.isArray(seed.entries) ||
      !Array.isArray(seed.ledger)
    )
      throw Error("Archivo personal no compatible");
    const { entries, ...archive } = seed;
    const { goal, location, gear, preferred, focus, condition, technique } =
      seed.profile;

    const config = db.live || snapshot
      ? {}
      : {
          goal,
          location,
          focus,
          condition,
          technique,
          preferred,
          gear: { ...db.gear, home: { ...db.gear.home, ...gear } },
        };
    const ids = new Set(db.entries.map((e) => e.id));
    save({
      ...config,
      archive,
      entries: [...db.entries, ...entries.filter((e) => !ids.has(e.id))].sort(
        (a, b) => Date.parse(b.at) - Date.parse(a.at),
      ),
    });
  }
  if (!recovered && !db.live && db.biteImported===undefined && bite?.version===1 &&
      Array.isArray(bite.rows) && bite.rows.length>0 && bite.rows.length<=365 &&
      bite.rows.every(x=>x && validDay(x.day) && x.day<=localDate() && validDaily({[x.day]:x.row}) &&
        Object.keys(x.row).every(k=>k==="kcal"||k==="steps"||k==="protein")) &&
      new Set(bite.rows.map(x=>x.day)).size===bite.rows.length) {
    const daily={...db.daily};
    let added=0;
    for(const {day,row} of bite.rows){
      if((Object.keys(row) as (keyof Daily)[]).some(k=>daily[day]?.[k]==null)){
        daily[day]={...row,...daily[day]};added++;
      }
    }
    try {
      if(added)await invoke("create_point",{snapshot:{version:1,state:db}});
      save({daily,biteImported:added});
    } catch {console.warn("BitePal pendiente. No se pudo preparar la copia local.")}
  }
  if (!recovered) loadReview(review);
  function backup() {
    const state = db;
    storage = "Guardando copia…";
    writes = writes
      .then(async () => {
        await invoke!("checkpoint", { snapshot: { version: 1, state } });
        storage = "Copia local guardada";
      })
      .catch(() => {
        storage = "Error de copia local";
        document.querySelector("[role=status]")!.textContent =
          "No se escribió la copia. Revisa el espacio disponible. Exporta una copia antes de cerrar.";
      })
      .finally(() => {
        document
          .querySelectorAll("[data-storage]")
          .forEach((el) => (el.textContent = storage));
      });
  }
  window.addEventListener("freebody-save", backup);
  if (
    recovered ||
    !snapshot ||
    JSON.stringify(snapshot.state) !== JSON.stringify(db)
  )
    backup();
  else storage = "Copia local disponible";
  await writes;
  if (storage !== "Error de copia local") {
    if (!invalidCache) localStorage.removeItem("freebody-v1");
    localStorage.removeItem("freebody-day-v1");
  }
  if (recovered || invalidCache)
    document.querySelector("[role=status]")!.textContent =
      "Se detectó una copia dañada. Revisa el historial recuperado y las copias locales.";
}

export function backupBar() {
  if (!invoke) return "";
  return `<section class="spread vault-bar"><div><h2>Copias de seguridad</h2><p data-storage>${storage}</p></div><button type="button" data-action="backups">Exportar o recuperar</button></section>`;
}
function stats(state: State) {
  return `<div class="snapshot-count"><span><b>${state.history.length}</b> sesiones</span><span><b>${state.entries.length}</b> medidas y actividades</span><span><b>${state.archive?.ledger.length ?? 0}</b> de Symmetry</span></div><p class="micro">${state.live ? "Sesión abierta · " + state.live.session.sets.length + " series" : "Sin sesión abierta"}</p>`;
}
export function backupPanel() {
  return `<div class="copy-count"><small>En este equipo</small>${stats(db)}</div>
  <div class="copy-tabs" role="group" aria-label="Acción de copia">
    <button type="button" data-mode="export" aria-pressed="true">Exportar</button>
    <button type="button" data-mode="verify" aria-pressed="false">Verificar</button>
    <button type="button" data-mode="local" aria-pressed="false">Puntos locales</button>
  </div>
  <div data-portable>
    <div data-page="export">
      <h3>Crear una copia portátil</h3>
      <p>Incluye tu perfil, equipo, historial y registros. Envía el archivo fuera del PC antes de formatear. Conserva la contraseña por separado.</p>
      <label>Formato<select id="copy-format"><option value="zip">ZIP para WhatsApp · copia cifrada dentro</option><option value="fbb">Archivo cifrado de OptiGain (.fbb)</option></select></label>
    </div>
    <div data-page="verify" hidden>
      <h3>Comprobar una copia</h3>
      <p>Revisa el contenido sin modificar tus datos.</p>
      <input hidden type="file" id="portable-file" accept=".zip,.fbb,.ogb">
      <button type="button" data-browse>Elegir archivo</button>
      <span data-filename>ZIP de OptiGain, FBB u OGB</span>
    </div>
    <label>Contraseña de la copia<input id="secret" type="password" maxlength="512" autocomplete="new-password" placeholder="Mínimo 12 caracteres"></label>
    <div data-page="export">
      <label>Repite la contraseña<input type="password" id="repeat" maxlength="512" autocomplete="new-password"></label>
      <button type="button" data-export class="copy-save">Exportar a Descargas</button>
      <button type="button" data-export data-choose>Guardar como…</button>
      <p>Descargas mostrará la ruta exacta tras guardar. Con «Guardar como» eliges la carpeta.</p>
    </div>
    <button type="button" data-page="verify" hidden data-import class="copy-save">Verificar y previsualizar</button>
    <p aria-live="polite" data-feedback></p>
    <div data-result hidden>
      <label>Archivo guardado<textarea rows="3" readonly data-path></textarea></label>
      <button type="button" data-check-saved>Verificar una copia del disco</button>
    </div>
  </div>
  <div data-page="local" hidden>
    <h3>Recuperar en este Windows</h3>
    <p>Los puntos locales dependen de tu cuenta de Windows. Antes de formatear, usa Exportar.</p>
    <button type="button" data-preserve>Crear punto local</button>
    <label>Puntos de recuperación<select id="points"><option value="">Cargando…</option></select></label>
  </div>
  <div id="copy-preview"></div>
  <details data-page="local" hidden><summary>Eliminar perfil local</summary><p>Se borrarán las sesiones, medidas, importaciones y puntos de este equipo. Los archivos exportados se conservan. Esta acción es irreversible.</p>
  <label>Escribe BORRAR para confirmar<input id="erase-word" autocomplete="off"></label>
  <button type="button" data-erase>Eliminar mis datos de esta versión</button></details>`;
}
function validSnapshot(s: Snapshot) {
  try {
    return check(s);
  } catch {
    return false;
  }
}
function check(s: Snapshot) {
  const b = s?.state;
  if (
    b.checkIn &&
    (!Number.isInteger(b.checkIn.date) ||
      !["low", "ready", "rest"].includes(b.checkIn.energy) ||
      !Array.isArray(b.checkIn.blocked) ||
      !b.checkIn.blocked.every(
        (k) => typeof k === "string" && Object.hasOwn(groups, k),
      ))
  )
    return false;
  const date = (s: string) =>
    typeof s === "string" && Number.isFinite(Date.parse(s));
  const num = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) && v >= 0;
  const own = (obj: object, key: string) => Object.hasOwn(obj, key);
  const validRows = (rows: State["history"][number]["sets"]) =>
    Array.isArray(rows) &&
    rows.every(
      (r) =>
        own(names, r.id) &&
        num(r.reps) &&
        num(r.grams) &&
        (r.rir === null || num(r.rir)) &&
        (r.limiter === undefined || ["grip","target","core","general"].includes(r.limiter)) &&
        (r.restSeconds === undefined || integer(r.restSeconds, 0, 7200)) &&
        (r.weekTrigger===undefined||(Array.isArray(r.weekTrigger)&&r.weekTrigger.length>=2&&r.weekTrigger.length<=7&&r.weekTrigger.every((id:string)=>own(names,id)))) &&
        (r.unloading===undefined||typeof r.unloading==="boolean") &&
        (r.trialBase===undefined||integer(r.trialBase,1,4)) &&
        (r.plannedReps === undefined || integer(r.plannedReps, 1, 999)) &&
        (r.plannedGrams == null || integer(r.plannedGrams, 0, 1000000)) &&
        (r.readiness === undefined ||
          (!!r.readiness &&
            typeof r.readiness === "object" &&
            !Array.isArray(r.readiness) &&
            Object.values(r.readiness).every((v) => integer(v, 1, 3)))) &&
        num(r.target),
    );
  const validSession = (h: State["history"][number]) =>
    date(h.at) &&
    (h.block===undefined || validDay(h.block)) &&
    (h.scheduledFor === undefined || validDay(h.scheduledFor)) &&
    own(places, h.location) &&
    validRows(h.sets) &&
    (h.revisions === undefined ||
      (Array.isArray(h.revisions) &&
        h.revisions.every((rev) => date(rev.changed) && validRows(rev.sets))));
  const integer = (v: number, lo: number, hi: number) =>
    Number.isInteger(v) && v >= lo && v <= hi;
  const sample = (x: NonNullable<State["entries"][number]["sample"]>) =>
    typeof x.method === "string" &&
    x.protocol === 1 &&
    Array.isArray(x.readings) &&
    integer(x.readings.length, 1, 3) &&
    x.readings.every(num);
  if (
    b.week &&
    (!Object.entries(b.week.limits).every(
      ([g, n]) => own(groups, g) && integer(n, 1, 99),
    ) ||
      typeof b.week.rotate !== "boolean" ||
      (b.week.adaptive!==undefined&&typeof b.week.adaptive!=="boolean") ||
      (b.week.balance !== undefined && typeof b.week.balance !== "boolean"))
  )
    return false;
  if (
    b.kits &&
    !Object.values(b.kits).every(
      (k) =>
        integer(k.capacity, 1, 6) &&
        integer(k.handle, 100, 10000) &&
        k.stock.length === 4 &&
        k.stock.every((x) => integer(x, 0, 24)),
    )
  )
    return false;
  if(b.biteImported!==undefined&&!integer(b.biteImported,0,365))return false;
  if (b.daily !== undefined && !validDaily(b.daily)) return false;
  if (
    b.baselines &&
    !b.baselines.every(
      (r) =>
        date(r.at) &&
        Object.entries(r).every(
          ([key, n]) =>
            key === "at" || (typeof n === "number" && integer(n, 0, 999)),
        ),
    )
  )
    return false;
  if (
    b.archive?.pending &&
    (!date(b.archive.pending.day) || !num(b.archive.pending.sets))
  )
    return false;
  if (
    b.live &&
    (!Object.values(b.live.plan.volume).every(num) ||
      !num(b.live.plan.seconds) ||
      !b.live.plan.slots.every(
        (x) =>
          (x.grams === null || num(x.grams)) &&
          (!x.evidence ||
            (num(x.evidence.days) &&
              x.evidence.reps.every(num) &&
              x.evidence.grams.every(num) &&
              x.evidence.rir.every((n) => n === null || num(n)) &&
              (x.evidence.change === null ||
                Number.isFinite(x.evidence.change)))),
      ))
  )
    return false;
  return (
    s?.version === 1 &&
    !!b &&
    (b.reminderTime===undefined || (typeof b.reminderTime==="string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.reminderTime))) &&
    (b.reminderStartup===undefined || typeof b.reminderStartup==="boolean") &&
    (b.lastReminder===undefined || validDay(b.lastReminder)) &&
    (b.agenda === undefined || validAgenda(b.agenda)) &&
    (b.activeDaysGoal === undefined || integer(b.activeDaysGoal, 1, 7)) &&
    (b.live?.workout === undefined ||
      (b.live.workout?.kind === "strength" &&
        validBooking(b.live.workout) &&
        b.live.workout.location === b.location)) &&
    own(places, b.location) &&
    own(goals, b.goal) &&
    (b.focus === "all" || own(groups, b.focus)) &&
    [1, 2, 3].includes(b.technique) &&
    [1, 2, 3].includes(b.condition) &&
    num(b.minutes) &&
    Object.keys(places).every(
      (k) =>
        b.gear?.[k] &&
        Object.entries(b.gear[k]).every(
          ([key, loads]) =>
            own(gearNames, key) &&
            Array.isArray(loads) &&
            loads.length > 0 &&
            loads.every(num),
        ),
    ) &&
    Array.isArray(b.history) &&
    b.history.every(validSession) &&
    (b.live?.measured === undefined || integer(b.live.measured, 0, 7200)) &&
    Array.isArray(b.entries) &&
    b.entries.every(
      (e) =>
        date(e.at) &&
        num(e.value) &&
        typeof e.note === "string" &&
        (own(metrics, e.kind) || own(activities, e.kind)) &&
        (!e.sample || sample(e.sample)) &&
        (!e.revisions ||
          e.revisions.every(
            (r) =>
              date(r.edited) &&
              num(r.value) &&
              typeof r.note === "string" &&
              sample(r.sample),
          )),
    ) &&
    (!b.archive ||
      (Array.isArray(b.archive.ledger) &&
        b.archive.ledger.every(
          (r) =>
            date(r.day) &&
            (!r.kg || num(r.kg)) &&
            (!r.total ||
              num(r.total) ||
              (typeof r.total === "string" &&
                /^(?:\d+(?:[.,]\d+)?\+)?\?$/.test(r.total))) &&
            (!r.seconds || num(r.seconds)) &&
            (!r.reps || num(r.reps)),
        ) &&
        date(b.archive.profile.birthDate) &&
        b.archive.profile.weightRange.every(num) &&
        Object.values(b.archive.profile.reference).every(num) &&
        num(b.archive.profile.maxPullups))) &&
    (!b.live ||
      (validSession(b.live.session) &&
        num(b.live.restUntil) &&
        b.live.plan.slots.length > 0 &&
        b.live.plan.slots.every(
          (r) =>
            own(names, r.id) &&
            own(groups, r.group) &&
            r.options.every(num) &&
            num(r.reps) &&
            num(r.sets) &&
            num(r.low) &&
            num(r.high) &&
            num(r.rest),
        )))
  );
}
const warning =
  "Esta copia no es compatible o está dañada. Se conserva el registro actual.";
function setMessage(form: HTMLFormElement, msg: string) {
  form.querySelector("output")!.textContent = msg;
}
let preview: Snapshot | undefined;
let previewBase: State | undefined;
export async function readPoints(form: HTMLFormElement) {
  if (!invoke) return;
  preview = undefined;
  portableControls(form);
  const select = form.querySelector<HTMLSelectElement>("#points")!;
  const submit = form.querySelector<HTMLButtonElement>("button.primary")!;
  submit.disabled = true;
  submit.hidden = true;
  form.querySelector("#copy-preview")!.innerHTML = "";
  try {
    const dates = await invoke<number[]>("points");
    select.replaceChildren(
      new Option(
        dates.length ? "Selecciona una fecha" : "Aún no hay copias manuales",
        "",
      ),
    );
    for (const stamp of dates)
      select.add(
        new Option(new Date(stamp).toLocaleString("es-CO"), String(stamp)),
      );
  } catch {
    setMessage(form, "No se pudieron leer las copias manuales.");
  }
}
export async function previewPoint(form: HTMLFormElement, stamp: number) {
  preview = undefined;
  const submit = form.querySelector<HTMLButtonElement>("button.primary")!;
  const box = form.querySelector("#copy-preview")!;
  submit.disabled = true;
  submit.hidden = true;
  box.innerHTML = "";
  setMessage(form, "");
  if (!invoke || !stamp) return;
  try {
    const snap = await invoke<Snapshot>("preview_point", { stamp });
    if (
      !form.isConnected ||
      form.querySelector<HTMLSelectElement>("#points")?.value !== String(stamp)
    )
      return;
    if (!validSnapshot(snap)) throw Error(warning);
    showPreview(form, snap);
  } catch {
    setMessage(form, warning);
  }
}
async function preserve() {
  if (!invoke) throw Error();
  await writes;
  await invoke("create_point", { snapshot: { version: 1, state: db } });
}
export async function keepPoint(form: HTMLFormElement) {
  try {
    await preserve();
    await readPoints(form);
    setMessage(form, "Punto local creado. Para otro PC utiliza Exportar.");
  } catch {
    setMessage(form, "No se pudo crear una copia. Revisa el espacio en disco.");
  }
}
export async function restorePoint(form: HTMLFormElement) {
  const snapshot = preview;
  if (!snapshot || !invoke || !new FormData(form).has("confirm")) return;
  if(previewBase!==db){setMessage(form,"El historial cambió. Vuelve a abrir la copia.");return;}
  const before = db;
  const controls = form.querySelectorAll<HTMLInputElement>(
    "button,input,select",
  );
  controls.forEach((c) => (c.disabled = true));
  try {
    await preserve();
    if (db !== before || !form.isConnected || !form.closest("dialog")?.open)
      throw Error();
    replaceState(snapshot.state);
    await writes;
    if (storage === "Error de copia local") throw Error();
    location.reload();
  } catch {
    controls.forEach((c) => (c.disabled = false));
    if (db === snapshot.state) {
      replaceState(before);
      await writes;
    }
    setMessage(
      form,
      "No se pudo completar la recuperación. Se mantiene el registro anterior.",
    );
  }
}
function portableControls(form: HTMLFormElement) {
  const panel = form.querySelector<HTMLElement>("[data-portable]");
  if (!panel || panel.dataset.ready) return;
  panel.dataset.ready = "true";
  form.querySelector<HTMLButtonElement>("[data-erase]")!.onclick = async () => {
    const confirmation =
      form.querySelector<HTMLInputElement>("#erase-word")!.value;
    if (confirmation !== "BORRAR") {
      setMessage(form, "Escribe BORRAR para confirmar.");
      return;
    }
    const locked = form.querySelectorAll<HTMLInputElement>(
      "input,button,select",
    );
    locked.forEach((c) => (c.disabled = true));
    try {
      await writes;
      if (!form.isConnected || !form.closest("dialog")?.open) throw Error();
      await invoke!("erase_profile", { confirmation });
      for (const k of [
        "freebody-v1",
        "freebody-pre-import",
        "freebody-day-v1",
        "freebody-damaged",
      ])
        localStorage.removeItem(k);
      location.reload();
    } catch {
      setMessage(form, "No se completó el borrado. Revisa los datos locales.");
      locked.forEach((c) => (c.disabled = false));
    }
  };
  const pass = panel.querySelector<HTMLInputElement>("#secret")!;
  const repeat = panel.querySelector<HTMLInputElement>("#repeat")!;
  const file = panel.querySelector<HTMLInputElement>("#portable-file")!;
  const status = panel.querySelector<HTMLElement>("[data-feedback]")!;
  const select = form.querySelector<HTMLSelectElement>("#points")!;
  const submit = form.querySelector<HTMLButtonElement>("button.primary")!;
  const box = form.querySelector<HTMLElement>("#copy-preview")!;
  const clear = () => {
    preview = undefined;
    submit.disabled = true;
    submit.hidden = true;
    box.replaceChildren();
  };
  const buttons = panel.querySelectorAll<HTMLButtonElement>("button");
  const format = panel.querySelector<HTMLSelectElement>("#copy-format")!;
  const result = panel.querySelector<HTMLElement>("[data-result]")!;
  const output = panel.querySelector<HTMLTextAreaElement>("[data-path]")!;
  const filename = panel.querySelector<HTMLElement>("[data-filename]")!;
  const tabs = form.querySelectorAll<HTMLButtonElement>("[data-mode]");
  const picker = (window as Window & {showSaveFilePicker?: (options:{suggestedName:string})=>Promise<{
    name:string;getFile():Promise<File>;createWritable():Promise<{write(data:Uint8Array):Promise<void>;close():Promise<void>;abort():Promise<void>}>
  }>}).showSaveFilePicker;
  panel.querySelector<HTMLButtonElement>("[data-choose]")!.hidden=!picker;
  if(!picker)panel.querySelector<HTMLElement>("[data-choose] + p")!.textContent="Te mostraremos la ruta exacta del archivo tras comprobarlo en Descargas.";
  const mode=(key:string)=>{
    clear();
    setMessage(form,"");
    status.textContent="";
    select.value="";
    file.value="";
    pass.value=repeat.value="";
    form.querySelector<HTMLInputElement>("#erase-word")!.value="";
    filename.textContent="ZIP de OptiGain, FBB u OGB";
    result.hidden=true;
    panel.hidden=key==="local";
    tabs.forEach(t=>t.setAttribute("aria-pressed",String(t.dataset.mode===key)));
    form.querySelectorAll<HTMLElement>("[data-page]").forEach(node=>{
      node.hidden=node.dataset.page!==key;
      if(node instanceof HTMLDetailsElement)node.open=false;
    });
    pass.autocomplete=key==="verify"?"current-password":"new-password";
  };
  tabs.forEach(t=>t.onclick=()=>mode(t.dataset.mode!));
  mode("export");
  file.onchange = () => {
    clear();
    select.value = "";
    filename.textContent=file.files?.[0]?.name??"Elige un archivo";
    status.textContent = "";
  };
  panel.onclick = async (e) => {
    const button = (e.target as Element).closest("button");
    if (!button || button.disabled) return;
    if(button.hasAttribute("data-check-saved")){mode("verify");file.click();return}
    if(button.hasAttribute("data-browse")){file.click();return}
    if(!button.hasAttribute("data-export")&&!button.hasAttribute("data-import"))return;
    const saveFile = button.hasAttribute("data-export");
    if (pass.value.length < 12) {
      status.textContent = "Usa al menos 12 caracteres.";
      return;
    }
    if (saveFile && pass.value !== repeat.value) {
      status.textContent = "Las contraseñas no coinciden.";
      return;
    }
    const source = file.files?.[0];
    if (!saveFile && (!source || source.size > maxBytes + 122)) {
      status.textContent = "Elige un ZIP de OptiGain, .fbb u .ogb de hasta 64 MB.";
      return;
    }
    clear();
    select.value = "";
    select.disabled = true;
    result.hidden=true;
    tabs.forEach(t=>t.disabled=true);
    pass.disabled=repeat.disabled=format.disabled=true;
    buttons.forEach((b) => (b.disabled = true));
    file.disabled = true;
    status.textContent = "Procesando en este equipo…";
    const password = pass.value;
    pass.value = repeat.value = "";
    try {
      if (saveFile) {
        const snap = { version: 1 as const, state: db };
        if (!validSnapshot(snap)) throw Error("invalid");
        const zipped=format.value==="zip";
        const suffix=zipped?".zip":".fbb";
        const handle = button.hasAttribute("data-choose") && picker
          ? await picker.call(window,{suggestedName:"OptiGain-"+localDate()+suffix}) : undefined;
        if(handle&&!handle.name.toLowerCase().endsWith(suffix))throw Error("extension");
        if(handle&&(await handle.getFile()).size>0)throw Error("existing");
        const bytes = await pack(snap, password);
        const data=zipped?wrapBackup(bytes):bytes;
        if(JSON.stringify(await unpack(readBackup(data.buffer),password))!==JSON.stringify(snap))throw Error("verify");
        if(!form.isConnected||!form.closest("dialog")?.open||snap.state!==db)throw Error("changed");
        if(handle){
          const stream=await handle.createWritable();
          try{await stream.write(data);await stream.close()}
          catch(error){await stream.abort().catch(()=>{});throw error}
          const saved=new Uint8Array(await (await handle.getFile()).arrayBuffer());
          if(saved.length!==data.length||!data.every((v,i)=>saved[i]===v))throw Error("incomplete");
          output.value=handle.name+" · carpeta elegida";
        }else{
          output.value=await invoke!<string>("save_portable",data);
        }
        if(!form.isConnected)return;
        result.hidden=false;
        status.textContent=zipped?"ZIP guardado y verificado. Envíalo como documento y conserva la contraseña aparte.":"Copia cifrada guardada y verificada. Guárdala fuera del PC.";
        result.scrollIntoView({block:"nearest"});
      } else {
        const raw = await unpack(readBackup(await source!.arrayBuffer()), password);
        if(!form.isConnected||!form.closest("dialog")?.open)return;
        if(raw?.sessions && !raw.state){
          const merged=combineMobile(db,raw);
          const next={version:1,state:merged.state};
          if(!validSnapshot(next)||!form.isConnected) throw Error("invalid");
          showPreview(form,next);
          box.innerHTML = '<small>Desde Android</small>'+stats(next.state)+'<p>Se añaden '+merged.added+' sesiones y '+merged.fields+' datos diarios. Se conservan '+merged.preserved+' valores locales diferentes. Perfil, equipo, medidas y actividades permanecen en el PC.</p><label class="inline"><input required type="checkbox" name="confirm"> Combinar con mi historial</label>';
          submit.textContent="Combinar con Android";
          status.textContent="Se guardará una copia antes de combinar.";
          return;
        }
        const snap=raw;
        if (!validSnapshot(snap) || !form.isConnected) throw Error("invalid");
        showPreview(form, snap);
        status.textContent =
          "Copia verificada. Revisa los datos antes de confirmar.";
      }
    } catch (error) {
      if(error instanceof Error && error.message==="conflict"){status.textContent="Hay versiones distintas de una sesión. Se conserva el historial local.";return;}
      if(error instanceof DOMException && error.name==="AbortError"){status.textContent="Exportación cancelada.";return}
      if(saveFile){status.textContent=error instanceof Error&&error.message==="existing"?"Ese archivo ya existe. Elige un nombre nuevo.":error instanceof Error&&error.message==="extension"?"Conserva la extensión del formato elegido.":"No se pudo verificar el archivo. Revisa permisos y espacio o prueba otra ubicación. No uses una copia incompleta.";return}
      status.textContent = "Contraseña incorrecta, copia dañada o versión incompatible. El registro sigue intacto.";
    } finally {
      buttons.forEach((b) => (b.disabled = false));
      file.disabled = false;
      select.disabled = false;
      tabs.forEach(t=>t.disabled=false);
      pass.disabled=repeat.disabled=format.disabled=false;
    }
  };
}
function showPreview(form: HTMLFormElement, snap: Snapshot) {
  preview = snap;
  previewBase = db;
  form.querySelector<HTMLElement>("#copy-preview")!.innerHTML =
    `<small>Después de restaurar</small>${stats(snap.state)}<p>Se reemplazarán perfil, equipo, sesión e historial. Antes se guardará el estado actual.</p><label class="inline"><input required type="checkbox" name="confirm"> Quiero recuperar esta versión</label>`;
  const restore=form.querySelector<HTMLButtonElement>("button.primary")!;
  restore.hidden=false;
  restore.disabled=true;
  restore.textContent="Restaurar esta copia";
  form.querySelector<HTMLElement>("#copy-preview")!.onchange=()=>{
    restore.disabled=!form.querySelector<HTMLInputElement>('[name="confirm"]')?.checked;
  };
}

export async function beforeTransfer(){
 if(invoke)await invoke("create_point",{snapshot:{version:1,state:db}});
}

import {
  db,
  fmt,
  parseNumberInput,
  requestEngine,
  type Kit,
  type Slot,
} from "../model.js";
type Assembly = { grams: number; side: number[] };
type Recipes = { dumbbells: Assembly[]; single: Assembly[] };
type Mode = keyof Recipes;
const labels = ["0,5 kg", "1,25 kg", "2,5 kg", "10 lb"];
const colors = ["#5ed6d4", "#be9dff", "#bdfa58", "#ff9269"];
export function currentKit(location = db.location): Kit | undefined {
  const inventory = db.archive?.profile.inventory;
  if (db.kits?.[location]) return db.kits[location];
  if (location !== "home" || !inventory) return;
  return {
    handle: Math.round(inventory.handleWithCollarsKg * 1000),
    capacity: 4,
    stock: ["0.5kg", "1.25kg", "2.5kg", "10lb"].map((k) => inventory.plates[k]),
  };
}
const compute = (kit: Kit) =>
  requestEngine<Recipes>({ operation: "plates", ...kit });
function graphic(assembly: Assembly, kit: Kit, mode: Mode) {
  const pieces = assembly.side
    .flatMap((n, i) => Array(n).fill(i) as number[])
    .reverse();
  const sides = [1, -1]
    .map(
      (sign) =>
        `<g transform="translate(190 65) scale(${sign} 1)">${pieces
          .map((i, j) => {
            const height = 50 + i * 21;
            return `<g transform="translate(${60 + j * 17} ${-height / 2})"><rect width="15" height="${height}" rx="4" fill="${colors[i]}"/><rect width="15" height="${height}" rx="4" fill="url(#edge)"/></g>`;
          })
          .join(
            "",
          )}<rect x="${62 + pieces.length * 17}" y="-15" height="30" width="10" rx="3" fill="url(#metal)"/></g>`,
    )
    .join("");
  const summary = assembly.side
    .map((count, i) =>
      count
        ? `<span><i style="background:${colors[i]}"></i>${count} × ${labels[i]}</span>`
        : "",
    )
    .filter(Boolean)
    .reverse()
    .join("");
  return `<div class="assembly"><div class="spread"><small>${mode === "single" ? "Una mancuerna" : "Dos iguales · por mano"}</small><strong>${fmt(assembly.grams / 1000)} kg</strong></div>
 <svg viewBox="0 0 380 130" role="img" aria-label="Montaje simétrico de la mancuerna"><defs>
 <linearGradient id="metal" x2="0" y2="1"><stop stop-color="#67697a"/><stop offset=".29" stop-color="#e7efff"/><stop offset=".68" stop-color="#747589"/><stop offset="1" stop-color="#434256"/></linearGradient>
 <linearGradient id="edge" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".24" stop-color="white" stop-opacity="0"/><stop offset=".88" stop-color="#191722" stop-opacity=".36"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient>
 </defs><rect x="8" y="58" width="364" height="14" rx="4" fill="url(#metal)"/><rect x="134" y="54" width="112" height="22" rx="5" fill="url(#metal)"/>${sides}</svg>
 <b>${pieces.length ? "En cada extremo" : "Sin discos"}</b><div class="chips">${summary}</div><p class="micro">Mango y cierres · ${fmt(kit.handle / 1000)} kg${mode === "dumbbells" ? " por mancuerna" : ""}</p></div>`;
}
export function calculator(location = db.location) {
  const kit = currentKit(location);
  return `<details id="kit"><summary><b>Calcular pesos con discos</b><span>Opcional</span></summary>
 <p>Para mancuernas ajustables, indica cuánto pesa un mango con sus cierres. Cuenta todos tus discos, incluidos los que ya están montados. El cálculo reparte los discos entre ambos extremos.</p>
 <div class="pair"><label>Mango con cierres · kg<input name="handle" inputmode="decimal" value="${kit ? fmt(kit.handle / 1000) : ""}"></label><label>Máximo por extremo<input name="capacity" inputmode="numeric" value="${kit?.capacity || 4}"></label></div>
 <b>Cantidad total de discos de cada peso</b><div class="stocks">${labels.map((s, i) => `<label>${s}<input inputmode="numeric" name="stock${i}" value="${kit?.stock[i] ?? 0}"></label>`).join("")}</div>
 <button type="button" id="calculate">Ver montajes</button>
 <div id="mounts"></div><p class="micro">Hasta seis discos por extremo en el simulador. Comprueba el espacio real, los cierres y la carga admitida por tu equipo antes de aplicar la lista. Pesos nominales redondeados al gramo.</p></details>`;
}
type KitDraft = {
  generation: number;
  pending?: Kit;
  recipes?: Recipes;
  kitPreview?: Kit;
};
const drafts = new WeakMap<HTMLElement, KitDraft>();
function draft(el: HTMLElement) {
  const key = el.closest<HTMLElement>("#kit")!;
  let state = drafts.get(key);
  if (!state) {
    state = { generation: 0 };
    drafts.set(key, state);
  }
  return state;
}
export function appliedKit(pane: HTMLElement) {
  return draft(pane.querySelector<HTMLElement>("#kit")!).pending;
}
function renderChoice(el: HTMLElement) {
  const { recipes, kitPreview } = draft(el);
  if (!recipes || !kitPreview) return;
  const mode = (el.querySelector("#mode") as HTMLSelectElement).value as Mode;
  const select = el.querySelector<HTMLSelectElement>("#mounted")!;
  const levels = recipes[mode];
  select.innerHTML = levels
    .map((x) => `<option value="${x.grams}">${fmt(x.grams / 1000)} kg</option>`)
    .join("");
  select.selectedIndex = levels.length - 1;
  el.querySelector("#example")!.innerHTML = graphic(
    levels.at(-1)!,
    kitPreview,
    mode,
  );
}
async function calculate(form: HTMLFormElement) {
  const state = draft(form.querySelector<HTMLElement>("#kit")!);
  const tag = ++state.generation;
  const data = new FormData(form);
  const get = (key: string) => String(data.get(key) || "");
  const panel = form.querySelector<HTMLElement>("#mounts")!;
  try {
    const kit = {
      handle: Math.round(parseNumberInput(get("handle"), 0.1, 10) * 1000),
      capacity: parseNumberInput(get("capacity"), 1, 6, true),
      stock: labels.map((_, i) =>
        parseNumberInput(get("stock" + i), 0, 24, true),
      ),
    };
    const result = await compute(kit);
    if (tag !== state.generation || !form.isConnected) return;
    state.kitPreview = kit;
    state.recipes = result;
    panel.innerHTML = `<div class="pair"><label>Configuración<select id="mode"><option value="dumbbells">Dos · ${result.dumbbells.length} cargas</option><option value="single">Una · ${result.single.length} cargas</option></select></label><label>Peso por mano<select id="mounted"></select></label></div><div id="example"></div><p class="micro">Reemplazarás los pesos de una mancuerna y de dos iguales en este lugar. Para confirmar, pulsa Guardar equipo.</p><button type="button" id="use-kit">Usar las dos listas de pesos</button>`;
    renderChoice(panel);
    panel.scrollIntoView({ block: "nearest" });
  } catch {
    if (tag === state.generation)
      panel.textContent =
        "Revisa los datos. Usa de 0,1 a 10 kg por mango, de 1 a 6 discos por extremo y de 0 a 24 por tamaño.";
  }
}
document.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (!t.closest("#kit") || !t.name) return;
  const state = draft(t);
  state.generation++;
  state.recipes = state.kitPreview = undefined;
  document.querySelector("#mounts")!.innerHTML = "";
});
document.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLButtonElement>("#kit button");
  const form = t?.form;
  if (!t || !form) return;
  if (t.id === "calculate") void calculate(form);
  const state = draft(t);
  const { recipes, kitPreview } = state;
  if (t.id === "use-kit" && recipes && kitPreview) {
    for (const k of ["dumbbells", "single"] as const) {
      const input = form.querySelector<HTMLInputElement>("[name=" + k + "]")!;
      form.querySelector<HTMLInputElement>(
        "[name=tools][value=" + k + "]",
      )!.checked = true;
      input.hidden = false;
      input.value = recipes[k].map((x) => fmt(x.grams / 1000)).join("; ");
    }
    state.pending = kitPreview;
    form.dispatchEvent(new Event("weights-applied"));
    t.textContent = "Listas aplicadas · falta guardar";
  }
});
document.addEventListener("change", (e) => {
  const t = e.target as HTMLSelectElement;
  if (t.id === "mode") renderChoice(t.closest("#mounts")!);
  if (t.id === "mounted") {
    const { recipes, kitPreview } = draft(t);
    if (!recipes || !kitPreview) return;
    const mode = document.querySelector<HTMLSelectElement>("#mode")!
      .value as Mode;
    document.querySelector("#example")!.innerHTML = graphic(
      recipes[mode][t.selectedIndex],
      kitPreview,
      mode,
    );
  }
  if (t.name === "grams") void showAssembly();
});
export async function showAssembly() {
  const box = document.getElementById("assembly");
  const kit = currentKit(),
    weight =
      document.querySelector<HTMLSelectElement>("#set [name=grams]")?.value;
  if (!box || !kit) return;
  box.innerHTML = "";
  if (!weight) return;
  const mode = box.dataset.gear as Mode;
  try {
    const data = await compute(kit);
    if (
      !box.isConnected ||
      document.querySelector<HTMLSelectElement>("#set [name=grams]")?.value !==
        weight
    )
      return;
    const recipe = data[mode].find((x) => x.grams === Number(weight));
    box.innerHTML = recipe
      ? graphic(recipe, kit, mode)
      : "<p>La carga manual no coincide con el kit de discos guardado.</p>";
  } catch {
    box.textContent = "Revisa el kit en Equipo.";
  }
}
export function mounting(slot: Slot) {
  return currentKit() && ["dumbbells", "single"].includes(slot.gear)
    ? `<div id="assembly" data-gear="${slot.gear}"></div>`
    : "";
}

import { db, fmt, names, requestEngine } from "../model.js";
export function lever() {
  const arm = db.entries.find((e) => e.kind === "forearm_length");
  const grip = db.entries.find(
    (e) => e.kind === "grip_radius" && e.value >= 10 && e.value <= 60,
  );
  const weights = [
    ...new Set([
      ...(db.gear[db.location].single || []),
      ...(db.gear[db.location].dumbbells || []),
    ]),
  ]
    .filter((g) => g > 0 && g <= 50000)
    .sort((a, b) => a - b);
  const recent = db.history
    .filter((s) => s.location === db.location)
    .flatMap((s) => [...s.sets].reverse())
    .find(
      (row) =>
        !row.warm &&
        ["curl", "hammer", "concentration"].includes(row.id) &&
        row.grams > 0 &&
        row.grams <= 50000,
    );
  const comparison = `<label>Comparar a igual ángulo<select id="compare"><option value="">Sin comparación</option>${recent ? `<option value="${recent.grams}">Última serie · ${names[recent.id]} · ${fmt(recent.grams / 1000)} kg</option>` : ""}${[
    ...new Set([5000, ...weights]),
  ]
    .sort((a, b) => a - b)
    .map(
      (n) =>
        `<option value="${n}">${fmt(n / 1000)} kg${n === 5000 ? " · ejemplo" : " · equipo"}</option>`,
    )
    .join("")}</select></label>`;
  return `<section class="baseline"><details id="lever"><summary><h2>Palanca del codo</h2><b><span class="closed-label">Explorar +</span><span class="opened-label">Contraer −</span></b></summary><div class="duo"><div><p>Modelo estático de una mancuerna en una mano. Introduce la distancia del codo al centro de la empuñadura. ${arm ? "Tu longitud de antebrazo archivada es " + fmt(arm.value) + " cm. " : ""}La distancia al agarre incluye parte de la mano. ${grip ? "Se inicia con tu lectura de " + fmt(grip.value) + " cm." : "Se usan 35 cm de ejemplo."}</p><button type="button" data-action="measure-grip_radius" class="link">Medir el agarre</button><label>Peso de ejemplo · kg<input id="mass" type="range" min="0" max="50" step=".001" value="5"></label><label>Distancia al agarre · cm<input id="radius" type="range" min="10" max="60" step="0.1" value="${grip ? Math.round(grip.value * 10) / 10 : 35}"></label><label>Ángulo desde la vertical inferior<input id="angle" type="range" min="0" max="160" value="90"></label>${weights.length ? `<label>Probar una carga de tu equipo<select id="load-demo"><option value="">Elegir carga</option>${weights.map((n) => `<option value="${n}">${fmt(n / 1000)} kg</option>`).join("")}</select></label>` : ""}${comparison}<details class="technique" id="chain"><summary>Hombro y codo · dos articulaciones</summary><label>Hombro al codo · cm (ejemplo)<input id="upper" type="range" min="10" max="60" value="30" step=".1"></label><label>Brazo desde la vertical inferior<input id="tilt" type="range" min="0" max="90" value="20"></label><div id="joints"></div><p class="micro">Ambos ángulos se miden desde la vertical, en el mismo plano. El control superior de ángulo corresponde al antebrazo. El esquema permite posiciones geométricas fuera del rango natural. Los momentos se leen por separado.</p></details><details class="technique" id="arc"><summary>Analizar el recorrido</summary><label>Ángulo inicial<input id="arc-start" type="range" min="0" max="160" value="0"></label><div id="arc-data" aria-live="polite"></div></details></div><div id="torque" aria-live="polite"></div></div><p class="micro">Se modela la carga externa de una mancuerna. No incluye el peso del miembro, aceleración o fuerzas musculares internas. El ejemplo no prescribe kilos ni estima un límite.</p></details></section>`;
}
type Demand = {
  chain: {
    elbowX: number;
    elbowY: number;
    gripX: number;
    gripY: number;
    shoulder: number;
  };
  arc: { rise: number; energy: number; peakAngle: number; peak: number };
  force: number;
  horizontal: number;
  moment: number;
  peak: number;
  curve: number[];
  sensitivity: number;
  comparison: null | { peak: number; moment: number; difference: number };
};
let revision = 0;
export async function redraw() {
  const result = document.getElementById("torque");
  if (!result || !result.closest("details[open]")) return;
  const rev = ++revision;
  const get = (key: string) =>
    Number((document.getElementById(key) as HTMLInputElement).value);
  const a = get("angle"),
    start = get("arc-start"),
    r = get("radius"),
    m = get("mass");
  result.setAttribute("aria-busy", "true");
  try {
    const data = await requestEngine<Demand>({
      operation: "lever",
      upper_mm: Math.round(get("upper") * 10),
      upper_angle: get("tilt"),
      angle: a,
      start_angle: start,
      grams: Math.round(m * 1000),
      radius_mm: Math.round(r * 10),
      compare_grams: get("compare") || null,
    });
    if (rev !== revision || !result.isConnected) return;
    const c = data.chain,
      ex = 30 + 150 * c.elbowX,
      ey = 105 + 150 * c.elbowY,
      gx = 30 + 150 * c.gripX,
      gy = 105 + 150 * c.gripY;
    document.getElementById("joints")!.innerHTML =
      `<p>${get("upper")} cm · brazo ${get("tilt")}° · antebrazo ${a}°</p>
    <svg viewBox="0 0 240 220" height="185" width="100%" role="img" aria-label="Hombro, codo y agarre con línea vertical de gravedad"><path d="M30 105H${gx}M${gx} 8V215" stroke="var(--muted)" stroke-dasharray="4 4" fill="none"/><path d="M30 105L${ex} ${ey}L${gx} ${gy}" fill="none" stroke="var(--second)" stroke-width="8" stroke-linejoin="round"/><circle cx="30" cy="105" r="7" fill="var(--purple)"/><circle cx="${ex}" cy="${ey}" r="6" fill="var(--spot)"/><circle cx="${gx}" cy="${gy}" r="8" fill="var(--txt)"/></svg>
    <p>Hombro · <b>${fmt(c.shoulder)} N·m</b><br>Codo · <b>${fmt(data.moment)} N·m</b></p>`;
    const { rise, energy, peakAngle, peak } = data.arc;
    const arc = document.getElementById("arc-data")!;
    arc.innerHTML = `<p>${start}° → ${a}° · ${fmt(rise * 100)} cm de altura relativa</p><p>Pico del tramo · ${fmt(peak)} N·m a ${peakAngle}°</p><p>Cambio de energía potencial · ${fmt(energy)} J</p><p class="micro">Solo cuenta la mancuerna con el codo fijo. Una bajada da un valor negativo. Esta cifra no indica calorías gastadas.</p>`;
    const trace = document.querySelector("#arc[open]")
      ? `<rect x="${1.6 * Math.min(start, a)}" width="${1.6 * Math.abs(start - a)}" height="84" y="5" fill="var(--third)" opacity=".18"/>`
      : "";
    const x = 36 + data.horizontal * 205,
      y = 145 + 2.05 * r * Math.cos((a * Math.PI) / 180);
    const cy = (n: number) => 88 - (76 * n) / (data.peak || 1);
    const curve = data.curve.map((v, i) => `${i * 1.6},${cy(v)}`).join(" ");
    result.innerHTML = `<div class="lever-read"><svg role="img" aria-label="Posición de la carga a ${a} grados" viewBox="0 0 200 290" width="140"><path d="M36 10V280M36 145H${x}V${y}" stroke="var(--muted)" stroke-dasharray="5 4" fill="none"/><path d="M36 145L${x} ${y}" stroke="var(--second)" stroke-width="12" stroke-linecap="round"/><circle cx="36" cy="145" r="10" fill="var(--spot)"/><circle cx="${x}" cy="${y}" r="12" fill="var(--txt)"/><path d="M${x + 18} ${y}v20m-6 -6l6 6 6 -6" fill="none" stroke="var(--lime)" stroke-width="3"/></svg>
 <div><small>${fmt(m)} kg · ${fmt(r)} cm · ${a}°</small><strong>${fmt(data.moment)} N·m</strong><p>${fmt(data.force)} N de fuerza<br>${fmt(data.horizontal * 100)} cm de brazo horizontal</p></div></div>
 <svg role="img" aria-label="Momento externo de 0 a 160 grados. Pico a 90 grados de ${fmt(data.peak)} newton metro." viewBox="-16 0 292 116" width="100%" height="145">${trace}<path d="M0 88h256M144 12V88" fill="none" stroke="var(--muted)" stroke-dasharray="3 3"/><polyline points="${curve}" fill="none" stroke="var(--purple)" stroke-width="2.5"/><circle cx="${a * 1.6}" cy="${cy(data.moment)}" r="5" fill="var(--lime)"/><g text-anchor="middle" fill="var(--muted)" font-size="11"><text y="106">0°</text><text x="144" y="106">90°</text><text x="256" y="106">160°</text></g></svg>
 <p>Pico a 90° · ${fmt(data.peak)} N·m<br>Un centímetro más al mismo ángulo añade ${fmt(data.sensitivity)} N·m.</p>
 ${data.comparison ? `<p class="comparison">Con ${fmt(get("compare") / 1000)} kg · ${fmt(data.comparison.moment)} N·m<br>Diferencia de la carga elegida · ${data.comparison.difference > 0 ? "+" : ""}${fmt(data.comparison.difference)} N·m</p>` : ""}`;
  } catch {
    if (rev === revision)
      result.textContent =
        "No se pudo calcular el momento. Revisa los valores.";
  } finally {
    if (rev === revision) result.removeAttribute("aria-busy");
  }
}
document.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (!t.closest("#lever")) return;
  if (t.id === "mass" && document.getElementById("load-demo"))
    (document.getElementById("load-demo") as HTMLSelectElement).value = "";
  if (t.id === "load-demo" && t.value)
    (document.getElementById("mass") as HTMLInputElement).value = String(
      Number(t.value) / 1000,
    );
  redraw();
});

document.addEventListener(
  "toggle",
  (event) => {
    const panel = event.target;
    if (
      panel instanceof HTMLDetailsElement &&
      ((panel.id === "lever" && panel.open) || panel.id === "arc")
    )
      redraw();
  },
  true,
);

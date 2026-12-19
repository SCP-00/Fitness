import {
  db,
  esc,
  fmt,
  metrics,
  unit,
  parseNumberInput,
  type Sample,
} from "../model.js";
import { drawFigure, bodyChoice } from "./muscles.js";

type Marker = [number, number, number, number];
type Guide = { type: string; where: string; tip: string; line?: Marker };
const catalog: Record<string, Guide> = {};
const female = () => bodyChoice() === "woman";
function build() {
  const f = female();
  function add(
    keys: string,
    type: string,
    where: string,
    tip: string,
    line?: Marker,
  ) {
    for (const id of keys.split(" ")) catalog[id] = { type, where, tip, line };
  }
  const band = (
    ids: string,
    where: string,
    tip: string,
    y: number,
    x: number,
    w: number,
  ) => add(ids, "Contorno", where, tip, [x - w, y, x + w, y]);
  band(
    "waist",
    "Localiza a cada lado el punto medio entre la última costilla palpable y el borde superior de la cadera.",
    "Rodea el torso en horizontal. Lee al terminar de soltar el aire con normalidad, sin meter el abdomen.",
    f ? 387 : 398,
    0,
    f ? 57 : 78,
  );
  band(
    "abdomen",
    "Pasa la cinta por el centro del ombligo y mantén la misma altura en la espalda.",
    "Respira con normalidad. Guarda esta serie aparte de la cintura.",
    421,
    0,
    f ? 62 : 74,
  );
  band(
    "hip",
    "De pie y con los pies juntos, busca el contorno más ancho de los glúteos.",
    "Comprueba de perfil en un espejo que la cinta quede horizontal.",
    510,
    0,
    f ? 88 : 84,
  );
  band(
    "hip_upper",
    "Busca los bordes superiores de los huesos de la cadera y pasa la cinta a esa altura.",
    "Registra la referencia en la nota. Esta altura difiere del contorno máximo.",
    462,
    0,
    78,
  );
  band(
    "chest",
    "Rodea el pecho a la altura de mayor contorno, con brazos relajados.",
    "Usa prendas similares y lee al final de una exhalación normal. Anota la altura elegida.",
    f ? 277 : 254,
    0,
    f ? 82 : 100,
  );
  band(
    "shoulder",
    "Pide ayuda para pasar la cinta alrededor de ambos deltoides por su parte más ancha.",
    "Deja caer los brazos y relaja los hombros. Mide la vuelta completa.",
    f ? 246 : 230,
    0,
    f ? 113 : 152,
  );
  band(
    "neck",
    "Mira al frente y rodea suavemente la base del cuello, bajo la prominencia de la laringe.",
    "Usa solo cinta flexible y suelta, sin apretar ni hacer nudos. Omite la medida si incomoda.",
    f ? 190 : 174,
    0,
    34,
  );
  band(
    "wrist wristL wristR",
    "Con la mano relajada, rodea la parte más estrecha justo por encima de los huesos de la muñeca.",
    "Quita el reloj. Registra la vuelta completa en centímetros.",
    f ? 501 : 492,
    f ? 166 : 195,
    16,
  );
  band(
    "biceps armL armR triceps",
    "Dobla el codo para marcar el punto medio entre la punta del hombro y la del codo. Suelta el brazo y mide ahí.",
    "Rodea el brazo relajado, sin flexionar. La cinta incluye todos los tejidos del brazo, también en la categoría histórica de tríceps.",
    f ? 324 : 318,
    f ? 103 : 134,
    f ? 22 : 32,
  );
  band(
    "forearm foreL foreR",
    "Relaja el puño, gira la palma al frente y mide la parte más ancha bajo el codo.",
    "Anota a qué distancia del codo pasaste la cinta para repetir el nivel.",
    f ? 411 : 413,
    f ? 134 : 168,
    23,
  );
  band(
    "thigh thighL thighR",
    "Marca el punto medio entre el pliegue inguinal y el borde superior de la rótula.",
    "De pie, reparte el peso en ambos pies. Pasa la cinta perpendicular al muslo.",
    596,
    f ? 57 : 68,
    43,
  );
  band(
    "calf calfL calfR",
    "De pie, busca el contorno máximo de la pantorrilla desplazando la cinta por varias alturas.",
    "Apoya los dos talones sin ponerte de puntillas. Anota la altura desde el suelo.",
    792,
    f ? 55 : 72,
    38,
  );
  add(
    "height",
    "Pared",
    "Sin zapatos, apoya los talones junto a una pared lisa y mira al frente.",
    "Apoya un libro horizontal sobre la cabeza. Marca el borde inferior y mide hasta el suelo.",
    [-223, 29, -223, 999],
  );
  add(
    "stature_sitting",
    "Pared",
    "Siéntate erguido sobre un asiento firme y plano contra la pared. Mira al frente.",
    "Marca la coronilla con un libro y mide desde el asiento, sin contar su altura.",
    [-217, 29, -217, 536],
  );
  add(
    "arm_span",
    "Pared",
    "Extiende los brazos en cruz a la altura de los hombros, con los codos rectos y sin forzar.",
    "Pide que marquen las puntas de los dedos medios en la pared. Mide en línea recta entre las marcas.",
  );
  add(
    "subischial_leg_length",
    "Diferencia",
    "Mide tu estatura de pie y sentado en la misma sesión. Resta la estatura sentado de la estatura de pie.",
    "Registra la diferencia y anota ambas lecturas originales. Es una aproximación.",
    [-218, 536, -218, 999],
  );
  const x = f ? 103 : 135,
    elbow = f ? 119 : 154,
    wrist = f ? 166 : 195,
    leg = f ? 55 : 72;
  add(
    "upper_arm_length",
    "Longitud",
    "Con el codo a 90°, pide ayuda para medir desde la punta ósea del hombro hasta la punta posterior del codo.",
    "Toma la distancia recta, sin seguir el relieve del brazo.",
    [x, 222, elbow, 378],
  );
  add(
    "forearm_length",
    "Longitud",
    "Con el codo doblado, mide desde la punta del codo hasta el hueso de la muñeca del lado del meñique.",
    "Deja la muñeca recta y excluye la mano.",
    [elbow, 378, wrist, 499],
  );
  add(
    "grip_radius",
    "Longitud",
    "Flexiona el codo a 90° y sujeta un lápiz como si fuera una mancuerna. Alinea la muñeca y el antebrazo.",
    "De lado, mide en línea recta desde el eje aproximado del codo hasta el centro del lápiz. Anota el lado. Se usa en la palanca del codo.",
    [elbow, 378, wrist + 12, 549],
  );
  add(
    "hand_length",
    "Longitud",
    "Apoya la palma y extiende los dedos juntos. Marca el centro del pliegue de la muñeca y la punta del dedo medio.",
    "Mide sobre el papel entre las dos marcas.",
    [wrist, 499, wrist + 16, 601],
  );
  add(
    "thigh_length",
    "Longitud",
    "De pie, localiza la prominencia lateral de la cadera y la línea articular externa de la rodilla.",
    "Pide ayuda y usa el mismo lado. Si no distingues los puntos, deja el campo vacío.",
    [leg + 25, 505, leg + 10, 713],
  );
  add(
    "lower_leg_length",
    "Longitud",
    "Mide por el lado externo desde la línea articular de la rodilla hasta la protuberancia lateral del tobillo.",
    "Excluye la distancia hasta el suelo y anota el lado.",
    [leg + 10, 713, leg + 9, 941],
  );
  add(
    "foot_length",
    "Longitud",
    "De pie sobre papel, apoya el talón contra la pared y marca el dedo más largo.",
    "Mide desde la pared hasta la marca, con el lápiz vertical y el peso repartido.",
  );
  add(
    "biacromial",
    "Anchura",
    "Pide ayuda para proyectar las dos puntas óseas de los hombros sobre la pared, con los brazos relajados.",
    "Mide en recta entre marcas. Evita incluir los extremos carnosos de los deltoides.",
    [-x, 221, x, 221],
  );
  add(
    "wrist_breadth",
    "Anchura",
    "Alinea dos libros planos con las prominencias óseas a ambos lados de la muñeca.",
    "Mide el espacio interior, sin comprimir la piel ni rodear la muñeca.",
    [wrist - 15, 495, wrist + 15, 495],
  );
  add(
    "malleolar_breadth",
    "Anchura",
    "Apoya el pie y acerca dos libros paralelos a los huesos a ambos lados del tobillo.",
    "Mide el espacio interior entre libros y mantén ambos verticales.",
    [leg - 19, 935, leg + 19, 935],
  );
  add(
    "hand_width",
    "Anchura",
    "Con la mano plana y los dedos juntos, marca los bordes a la altura de los nudillos del índice y el meñique.",
    "Excluye el pulgar y mide la distancia entre las marcas.",
    [wrist - 5, 546, wrist + 29, 546],
  );
  add(
    "weight",
    "Peso",
    "Coloca la báscula sobre suelo firme y plano. Espera a que indique cero y sube sin zapatos.",
    "Repite a una hora similar y con ropa parecida. Si no tienes báscula, deja el dato pendiente.",
  );
  add(
    "body_fat_percentage body_fat_measured",
    "Informe",
    "Copia únicamente un porcentaje de una fuente identificable. Usa “declarada” para un dato previo y “registrada” para una lectura externa.",
    "Anota la fecha y el dispositivo o método. Una cuerda o una cinta por sí solas no dan el porcentaje de grasa.",
  );
}
const tools: Record<string, string[]> = {
  Contorno: ["Cinta flexible", "Cordón sin elasticidad y regla"],
  Longitud: ["Regla o metro", "Papel, lápiz y regla"],
  Anchura: ["Libros y regla", "Marcas y metro"],
  Pared: ["Pared, libro y metro"],
  Diferencia: ["Dos estaturas y resta"],
  Peso: ["Báscula"],
  Informe: ["Informe externo", "Dispositivo doméstico"],
};
export function guide(id: string) {
  build();
  const { type, where, tip, line } = catalog[id];
  const methods = tools[type].slice(0, id === "neck" ? 1 : undefined);
  const left = id.endsWith("L"),
    right = id.endsWith("R");
  const side = left
    ? "Tu lado izquierdo"
    : right
      ? "Tu lado derecho"
      : "Zona orientativa";
  const alt = type === "Informe" || type === "Peso" || !line;
  const mark = line
    ? `<path transform="scale(${right ? -1 : 1} 1)" d="M${line[0]} ${line[1]}L${line[2]} ${line[3]}" stroke="var(--lime)" stroke-width="13" stroke-linecap="round"/>`
    : "";
  const recent = db.entries.find((e) => e.kind === id);
  return `<div class="instruction">
 ${alt ? "" : `<div class="protocol-body"><svg role="img" aria-label="${metrics[id]} · ${side}" viewBox="-250 0 500 1024">${drawFigure(false, () => -1)}${mark}</svg><span>${side}</span></div>`}
 <div><small>${type} · ${unit(id)}</small><h3>${metrics[id]}</h3><p>${where}</p><p>${tip}</p>
 <label>Instrumento<select name="method">${methods.map((m) => `<option ${recent?.sample?.method === m ? "selected" : ""}>${m}</option>`).join("")}</select></label>
 <p id="tool-hint" class="micro"></p></div></div>
 <div class="readings">${["amount", "repeat", "third"].map((n, i) => `<label>${i ? i + 1 + ".ª · opcional" : "Lectura (" + unit(id) + ")"}<input name="${n}" inputmode="decimal" ${!i ? "required" : ""} autocomplete="off"></label>`).join("")}</div>
 <p id="preview" aria-live="polite"></p>
 <label>Nota opcional<input name="note" maxlength="140" placeholder="Lado, postura o condiciones"></label>`;
}
function sample(form: HTMLFormElement) {
  const values = new FormData(form);
  const get = (k: string) => String(values.get(k) || "").trim();
  const kind = (form.elements.namedItem("kind") as HTMLSelectElement).value;
  const readings = ["amount", "repeat", "third"]
    .map(get)
    .filter((r, i) => i === 0 || r)
    .map((r) =>
      kind === "grip_radius"
        ? parseNumberInput(r, 10, 60)
        : unit(kind) === "%"
          ? parseNumberInput(r, 0, 100)
          : parseNumberInput(r),
    );
  const sorted = [...readings].sort((a, b) => a - b);
  const value =
    sorted.length === 3 ? sorted[1] : (sorted[0] + sorted.at(-1)!) / 2;
  const data: Sample = { method: get("method"), readings, protocol: 1 };
  return {
    data,
    value: Number(value.toFixed(3)),
    spread: sorted.at(-1)! - sorted[0],
    kind,
  };
}
export function updateGuide(form: HTMLFormElement) {
  const method = (form.elements.namedItem("method") as HTMLSelectElement).value;
  form.querySelector("#tool-hint")!.textContent = method.startsWith("Cordón")
    ? "Marca el cruce sin tensar, extiende el cordón y mide desde el cero de la regla por tramos."
    : method.startsWith("Cinta")
      ? "Comprueba el cero. Apoya la cinta sin hundir la piel y retírala entre lecturas."
      : "Vuelve a colocar el instrumento antes de repetir. Usa el mismo método en futuras sesiones.";
  const preview = form.querySelector("#preview")!;
  try {
    const { data, value, spread, kind } = sample(form);
    const u = unit(kind),
      n = data.readings.length;
    preview.textContent = `${["", "Lectura", "Media", "Mediana"][n]} · ${fmt(value)} ${u}${n > 1 ? "   /   Diferencia máxima · " + fmt(spread) + " " + u : "   /   Puedes repetir para comparar."}`;
  } catch {
    preview.textContent =
      "Una lectura basta. Con dos se guarda la media y con tres, la mediana.";
  }
}
export function submitMeasure(form: HTMLFormElement) {
  const { data, value, kind } = sample(form);
  return { kind, raw: String(value), data };
}
export function describe(sample?: Sample) {
  return sample
    ? `<p class="micro">${esc(sample.method)} · ${sample.readings.map(fmt).join(" / ")} · ${["", "Lectura", "Media", "Mediana"][sample.readings.length]}</p>`
    : "";
}

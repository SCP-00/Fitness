import { db, save, esc } from "../model.js";
import { validDaily, type Daily } from "./daily.js";

const fields = {
  sleep: "Sueño",
  steps: "Pasos",
  protein: "Proteína",
  kcal: "Energía ingerida",
};
type Field = keyof Daily;
type Totals = Record<string, Daily>;
const ids: Record<string, Field> = {
  HKCategoryTypeIdentifierSleepAnalysis: "sleep",
  HKQuantityTypeIdentifierStepCount: "steps",
  HKQuantityTypeIdentifierDietaryProtein: "protein",
  HKQuantityTypeIdentifierDietaryEnergyConsumed: "kcal",
};
const hour = 3600000;
// Read export.xml straight from the original Apple Health ZIP without saving
// a decompressed copy. Only the ZIP central directory is inspected.
async function healthXml(file: File): Promise<ReadableStream<Uint8Array>> {
  const magic = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (magic[0] !== 0x50 || magic[1] !== 0x4b) return file.stream();
  if (file.size < 22) throw Error("El ZIP está incompleto.");
  const tailSize = Math.min(file.size, 65557);
  const tail = new DataView(
    await file.slice(file.size - tailSize).arrayBuffer(),
  );
  let end = -1;
  for (let i = tailSize - 22; i >= 0; i--)
    if (tail.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) throw Error("El archivo no es un ZIP válido.");
  const entries = tail.getUint16(end + 10, true),
    cdSize = tail.getUint32(end + 12, true),
    cdStart = tail.getUint32(end + 16, true);
  if (!entries || cdStart + cdSize > file.size || cdSize > 33554432)
    throw Error("El ZIP no es compatible. Extrae export.xml y elige el XML.");
  const cd = new DataView(
    await file.slice(cdStart, cdStart + cdSize).arrayBuffer(),
  );
  let found:
    | { method: number; compressed: number; size: number; offset: number }
    | null = null;
  let at = 0;
  for (let n = 0; n < entries && at + 46 <= cdSize; n++) {
    if (cd.getUint32(at, true) !== 0x02014b50) break;
    const flags = cd.getUint16(at + 8, true),
      method = cd.getUint16(at + 10, true),
      compressed = cd.getUint32(at + 20, true),
      size = cd.getUint32(at + 24, true),
      nameLen = cd.getUint16(at + 28, true),
      extraLen = cd.getUint16(at + 30, true),
      commentLen = cd.getUint16(at + 32, true),
      offset = cd.getUint32(at + 42, true);
    const name = new TextDecoder().decode(
      new Uint8Array(cd.buffer, cd.byteOffset + at + 46, nameLen),
    );
    if (/(?:^|\/)(?:export|exportar)\.xml$/i.test(name) && !(flags & 1))
      if (!found || /(?:^|\/)export\.xml$/i.test(name))
        found = { method, compressed, size, offset };
    at += 46 + nameLen + extraLen + commentLen;
  }
  if (!found)
    throw Error(
      "El ZIP no contiene export.xml ni exportar.xml. Elige el XML de Salud.",
    );
  if (found.method !== 0 && found.method !== 8)
    throw Error(
      "Compresión del ZIP no compatible. Extrae export.xml y elige el XML.",
    );
  if (
    found.size > 4 * 1024 * 1024 * 1024 ||
    found.compressed > file.size ||
    (found.method === 0 && found.compressed !== found.size)
  )
    throw Error("Tamaño del ZIP no compatible.");
  const local = new DataView(
    await file.slice(found.offset, found.offset + 30).arrayBuffer(),
  );
  if (local.byteLength < 30 || local.getUint32(0, true) !== 0x04034b50)
    throw Error("El ZIP está dañado.");
  const start =
    found.offset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  if (start + found.compressed > file.size)
    throw Error("El ZIP está incompleto.");
  const data = file.slice(start, start + found.compressed).stream();
  return found.method === 0
    ? data
    : data.pipeThrough(new DecompressionStream("deflate-raw"));
}
function timestamp(s: string) {
  const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d)$/.exec(s);
  return m ? Date.parse(m[1] + "T" + m[2] + m[3] + ":" + m[4]) : NaN;
}
function date(ms: number) {
  return new Date(ms - 5 * hour).toISOString().slice(0, 10);
}
// Streaming projection of Apple Health Record start tags. Never render raw markup.
async function read(file: File, form: HTMLFormElement, progress: HTMLElement) {
  const sources = new Map<Field, Map<string, Map<string, number>>>();
  const nights = new Map<string, Array<[number, number]>>();
  const stream = (
    (await healthXml(file)) as unknown as ReadableStream<BufferSource>
  )
    .pipeThrough(new TextDecoderStream("utf-8", { fatal: true }))
    .getReader();
  let rest = "",
    count = 0,
    root = false,
    closed = false;
  const seen = new Set<string>();
  try {
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      if (!form.isConnected || !form.closest("dialog[open]"))
        throw Error("Cancelado");
      const chunk = rest + value;
      if (chunk.includes("<HealthData")) root = true;
      if (chunk.includes("</HealthData>")) closed = true;
      const cut = chunk.lastIndexOf(">");
      rest = chunk.slice(cut + 1);
      if (rest.length > 1048576) throw Error("Registro demasiado largo");
      for (const match of chunk
        .slice(0, cut + 1)
        .matchAll(/<Record\s+([^<>]*)>/g)) {
        const raw = match[1];
        if (
          !/Identifier(?:SleepAnalysis|StepCount|DietaryProtein|DietaryEnergyConsumed)"/.test(
            raw,
          )
        )
          continue;
        const attrs = Object.fromEntries(
          Array.from(raw.matchAll(/(\w+)="([^"]*)"/g), (a) => [a[1], a[2]]),
        );
        const field = ids[attrs.type],
          src = attrs.sourceName;
        if (!Object.hasOwn(ids, attrs.type) || !src) continue;
        // Repeated exports can repeat the same record. Count it once.
        if (seen.has(raw)) continue;
        seen.add(raw);
        const start = timestamp(attrs.startDate),
          end = timestamp(attrs.endDate);
        if (!Number.isFinite(start) || !(end >= start) || end > Date.now())
          continue;
        if (field === "sleep") {
          if (
            !/^HKCategoryValueSleepAnalysisAsleep(?:Unspecified|Core|Deep|REM)?$/.test(
              attrs.value,
            ) ||
            end === start ||
            end - start > 24 * hour
          )
            continue;
          if (!nights.has(src)) nights.set(src, []);
          nights.get(src)!.push([start, end]);
        } else {
          const unit = { steps: "count", protein: "g", kcal: "kcal" }[field],
            n = Number(attrs.value);
          if (
            attrs.unit !== unit ||
            !attrs.value ||
            !Number.isFinite(n) ||
            n < 0
          )
            continue;
          const map =
            sources.get(field) ?? new Map<string, Map<string, number>>();
          const days = map.get(src) ?? new Map<string, number>(),
            key = date(start);
          days.set(key, (days.get(key) ?? 0) + n);
          map.set(src, days);
          sources.set(field, map);
        }
        count++;
      }
      progress.textContent = `Leyendo en este equipo · ${count.toLocaleString("es-CO")} registros compatibles`;
    }
  } finally {
    await stream.cancel();
  }
  if (!root || !closed || !count)
    throw Error(
      "Selecciona el ZIP de Salud o su export.xml completo, con registros compatibles.",
    );
  for (const [src, ranges] of nights) {
    const days = new Map<string, number>();
    let last = 0;
    for (const [a, b] of ranges.sort((x, y) => x[0] - y[0])) {
      let t = Math.max(a, last);
      while (t < b) {
        const key = date(t + 12 * hour),
          stop = Math.min(b, Date.parse(key + "T12:00:00-05:00"));
        days.set(key, (days.get(key) ?? 0) + (stop - t) / hour);
        t = stop;
      }
      last = Math.max(last, b);
    }
    if (!sources.has("sleep")) sources.set("sleep", new Map());
    sources.get("sleep")!.set(src, days);
  }
  return sources;
}

const pending = new WeakMap<HTMLFormElement, Totals>();
export function healthForm() {
  return `<p>En tu iPhone, abre Salud → perfil → Exportar todos los datos de salud. Elige el ZIP descargado o, si ya lo descomprimiste, export.xml o exportar.xml.</p>
 <label>Archivo local de Salud<input type="file" accept=".xml,.zip,application/zip,text/xml" required></label>
 <p class="micro">Solo se guardan totales diarios. Hora de Colombia, sueño de mediodía a mediodía y otras lecturas por fecha de inicio. Elige una fuente por indicador para evitar sumar dispositivos. Se conservan los valores existentes.</p>
 <div class="sources"></div><div class="estimate" aria-live="polite"></div>`;
}
export function bindHealth(form: HTMLFormElement) {
  const field = form.querySelector("input")!,
    panel = form.querySelector<HTMLElement>(".sources")!,
    message = form.querySelector<HTMLElement>(".estimate")!,
    submit = form.querySelector<HTMLButtonElement>("button.primary")!;
  submit.disabled = true;
  field.onchange = async () => {
    pending.delete(form);
    submit.disabled = true;
    panel.innerHTML = "";
    panel.onchange = null;
    const file = field.files?.[0];
    if (!file) return;
    field.disabled = true;
    try {
      const sources = await read(file, form, message);
      for (const [k, options] of sources) {
        panel.insertAdjacentHTML(
          "beforeend",
          `<label>${fields[k]}<select name="${k}"><option value="">Omitir</option>${[...options].map(([src, d], i) => `<option value="${i}" ${options.size === 1 ? "selected" : ""}>${esc(src)} · ${d.size} días</option>`).join("")}</select></label>`,
        );
      }
      const preview = () => {
        const rows: Totals = {};
        let total = 0,
          skipped = 0;
        for (const [key, opts] of sources) {
          const choice = panel.querySelector<HTMLSelectElement>(
            `select[name="${key}"]`,
          )!.value;
          if (choice === "") continue;
          for (const [day, value] of [...opts.values()][Number(choice)]) {
            const n =
              key === "steps"
                ? Math.round(value)
                : Math.round(value * 100) / 100;
            if (
              db.daily?.[day]?.[key] != null ||
              !validDaily({ [day]: { [key]: n } })
            ) {
              skipped++;
              continue;
            }
            (rows[day] ??= {})[key] = n;
            total++;
          }
        }
        const days = Object.keys(rows).sort();
        message.textContent = `${total} valores nuevos en ${days.length} días. ${skipped} existentes o fuera de rango omitidos.`;
        if (days.length)
          message.textContent += ` Desde ${days[0]} hasta ${days.at(-1)}.`;
        pending.set(form, rows);
        submit.disabled = !total;
      };
      panel.onchange = preview;
      preview();
    } catch (e) {
      message.textContent =
        e instanceof Error ? e.message : "No se pudo leer el archivo.";
    } finally {
      field.disabled = false;
    }
  };
}
export function importHealth(form: HTMLFormElement) {
  const rows = pending.get(form);
  if (!rows || !Object.keys(rows).length || !validDaily(rows))
    throw Error("Revisa los datos antes de importar.");
  const daily = { ...db.daily };
  for (const [day, row] of Object.entries(rows))
    daily[day] = { ...row, ...daily[day] };
  save({ daily });
  pending.delete(form);
}

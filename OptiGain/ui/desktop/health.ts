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
  const stream = file
    .stream()
    .pipeThrough(new TextDecoderStream("utf-8", { fatal: true }))
    .getReader();
  let rest = "",
    count = 0,
    root = false,
    closed = false;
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
      "Selecciona el XML completo de Salud con registros compatibles.",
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
  return `<p>En tu iPhone, abre Salud → perfil → Exportar todos los datos de salud. Descomprime el ZIP en el PC y elige export.xml o exportar.xml.</p>
 <label>Archivo local de Salud<input type="file" accept=".xml" required></label>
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

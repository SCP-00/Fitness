import { kg, type Slot } from "../model.js";
import { icon } from "./art.js";

// Only offer shortcuts for the planner's current reference. Never override a deload.
function canCopy(s: Slot, i: number) {
  const ev = s.evidence;
  return (
    !!ev &&
    ev.days <= 28 &&
    !["ease", "reset", "decline", "residual", "rebuild"].includes(s.reason) &&
    s.options.includes(ev.grams[i]) &&
    Number.isInteger(ev.reps[i]) &&
    ev.reps[i] > 0 &&
    ev.reps[i] <= 999
  );
}
export function evidence(s: Slot, editable = false) {
  const ev = s.evidence;
  if (!ev) return "";
  const copy = editable && ev.reps.some((_, i) => canCopy(s, i));
  const when =
    ev.days === 0
      ? "Hoy"
      : ev.days === 1
        ? "Ayer"
        : "Hace " + ev.days + " días";
  const delta = ev.change;
  return `<div class="evidence"><small>${when} · ${ev.reps.length} ${ev.reps.length === 1 ? "serie" : "series"}${copy ? " · Toca para copiar carga y repeticiones" : ""}</small>
    <div class="history-sets">${ev.reps
      .map((n, i) => {
        const rir = ev.rir[i] === 5 ? "5+" : (ev.rir[i] ?? "—");
        const label = `${kg(s, ev.grams[i])} × <b>${n}</b> · RIR ${rir}`;
        return copy && canCopy(s, i)
          ? `<button type="button" data-copy-set="${i}" aria-label="Copiar serie ${i + 1}, ${kg(s, ev.grams[i])}, ${n} repeticiones">${label}${icon("go")}</button>`
          : `<span>${label}</span>`;
      })
      .join("")}</div>
    ${delta !== null ? `<p><b class="trend">${delta > 0 ? "+" : ""}${delta} rep.</b> en la serie más corta frente a la sesión anterior con igual carga y número de series.</p>` : ""}</div>`;
}

export function reserveButtons() {
  return `<div class="reserve-options" role="group" aria-label="Repeticiones en reserva">${[
    "",
    "0",
    "1",
    "2",
    "3",
    "4",
    "5",
  ]
    .map((v, i) => {
      const label = ["No sé", "0 · Al límite", "1", "2", "3", "4", "5 o más"][
        i
      ];
      return `<button type="button" data-rir="${v}" aria-pressed="${i === 0}" title="${label}" aria-label="${label}">${v === "5" ? "5+" : v || "?"}</button>`;
    })
    .join("")}</div>`;
}
export function bindShortcuts(
  root: HTMLElement,
  s: Slot,
  notify: (text: string) => void,
) {
  const form = root.querySelector<HTMLFormElement>("#set");
  if (!form) return;
  const rir = form.querySelector<HTMLSelectElement>("[name=rir]")!;
  const buttons = form.querySelectorAll<HTMLButtonElement>("[data-rir]");
  const sync = () => {
    for (const b of buttons)
      b.setAttribute("aria-pressed", String(b.dataset.rir === rir.value));
  };
  rir.onchange = sync;
  for (const b of buttons)
    b.onclick = () => {
      rir.value = b.dataset.rir!;
      sync();
    };
  for (const b of root.querySelectorAll<HTMLButtonElement>("[data-copy-set]")) {
    b.onclick = () => {
      const i = Number(b.dataset.copySet);
      if (!canCopy(s, i)) return;
      const field = form.querySelector<HTMLSelectElement>("[name=grams]")!;
      const reps = form.querySelector<HTMLInputElement>("#reps")!;
      const ev = s.evidence!;
      field.value = String(ev.grams[i]);
      reps.value = String(ev.reps[i]);
      field.dispatchEvent(new Event("change", { bubbles: true }));
      reps.focus();
      reps.select();
      notify(
        "Carga y repeticiones copiadas. Revisa la serie antes de registrarla.",
      );
    };
  }
}

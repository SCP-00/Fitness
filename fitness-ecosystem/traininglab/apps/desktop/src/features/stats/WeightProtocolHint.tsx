import { STANDARD_CONDITIONS } from "@fitness/bodylab-measurements";

/**
 * The reviewed weighing protocol, as a native disclosure.
 *
 * BodyLab's protocol catalogue has no `weight` diagram, so this guide does not
 * invent one: it quotes §4.1 of `docs/ANTHROPOMETRY_MEASUREMENT_PROTOCOL.md`
 * (F2, Whyte & Gallagher 2022) and reuses the shared standard conditions. It is
 * closed by default and needs no state that could contradict a reload.
 *
 * @module features/stats/WeightProtocolHint
 */
export function WeightProtocolHint({ es }: { es: boolean }) {
  const common = STANDARD_CONDITIONS.slice(0, 1);
  return (
    <details className="flex flex-col gap-3" data-testid="weight-protocol">
      <summary className="cursor-pointer">
        {es ? "Cómo se mide" : "How to measure"}
      </summary>
      <div className="flex flex-col gap-3 text-sm">
        <p>
          <strong>{es ? "Momento" : "Timing"}:</strong>{" "}
          {es
            ? "Por la mañana, en ayunas, antes de entrenar y a la misma hora que la última vez."
            : "In the morning, fasted, before training and at the same time as last time."}
        </p>
        <p>
          <strong>{es ? "Instrumento" : "Instrument"}:</strong>{" "}
          {es
            ? "Báscula, sin ropa ni mojada. Anota el tipo de báscula: cambiar de báscula cambia el peso 0,3–1 kg."
            : "Scale, bare and dry. Record the scale type: changing scales shifts weight by 0.3–1 kg."}
        </p>
        <div>
          <strong>
            {es ? "Condiciones de medición" : "Measurement conditions"}
          </strong>
          <ul>
            {common.map((entry) => (
              <li key={entry.en}>{es ? entry.es : entry.en}</li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-[var(--tl-text-muted)]">
          {es
            ? "Fuente: F2 · Whyte & Gallagher 2022 · ANTHROPOMETRY_MEASUREMENT_PROTOCOL.md §4.1"
            : "Source: F2 · Whyte & Gallagher 2022 · ANTHROPOMETRY_MEASUREMENT_PROTOCOL.md §4.1"}
        </p>
      </div>
    </details>
  );
}

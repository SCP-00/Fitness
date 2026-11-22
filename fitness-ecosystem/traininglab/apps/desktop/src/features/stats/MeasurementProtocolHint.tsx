import { protocolFor, STANDARD_CONDITIONS } from "@fitness/bodylab-measurements";

/**
 * The protocol behind a tape measurement, as BodyLab states it.
 *
 * The text is not written here: `protocolFor` resolves the shared catalogue in
 * `bodylab/core/measurements/src/protocols.ts`, so TrainingLab and BodyLab can
 * never disagree about where the tape goes or which error moves the number.
 *
 * A native `<details>` on purpose: keyboard-operable and touch-friendly for
 * free, closed by default, and closed again after a reload without state to
 * persist. It sits above the number field so the guidance is reachable both when
 * logging a measurement and when reviewing an archived one.
 */
export function MeasurementProtocolHint({
  id,
  es,
}: {
  id: string;
  es: boolean;
}) {
  const protocol = protocolFor(id);
  if (!protocol) return null;
  const lang = es ? "es" : "en";
  // The final catalogue entry only applies to paired left/right measurements.
  const conditions = STANDARD_CONDITIONS.slice(0, -1);
  return (
    <details className="flex flex-col gap-3">
      <summary className="cursor-pointer">
        {es ? "Cómo se mide" : "How to measure"}
      </summary>
      <div className="flex flex-col gap-3 text-sm">
        <p>
          <strong>{es ? "Punto" : "Landmark"}:</strong>{" "}
          {protocol.landmark[lang]}
        </p>
        <p>
          <strong>{es ? "Cinta" : "Tape"}:</strong> {protocol.orientation[lang]}
        </p>
        <p>
          <strong>{es ? "Postura" : "Posture"}:</strong>{" "}
          {protocol.posture[lang]}
          {protocol.breathing ? ` ${protocol.breathing[lang]}` : ""}
        </p>
        <div>
          <strong>
            {es ? "Errores que mueven la cifra" : "Errors that move the number"}
          </strong>
          <ul>
            {protocol.errors.map((entry) => (
              <li key={entry.en}>{entry[lang]}</li>
            ))}
          </ul>
        </div>
        <div>
          <strong>
            {es ? "Condiciones de medición" : "Measurement conditions"}
          </strong>
          <ul>
            {conditions.map((entry) => (
              <li key={entry.en}>{entry[lang]}</li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-[var(--tl-text-muted)]">{protocol.source}</p>
      </div>
    </details>
  );
}

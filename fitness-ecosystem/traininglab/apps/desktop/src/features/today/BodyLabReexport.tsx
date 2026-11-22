import { useState, type FormEvent } from "react";
import {
  BodyLabReexportError,
  buildBodyLabReexport,
  type ReexportInput,
  type ReexportReceipt,
} from "../../lib/bodylab-reexport";
import { readPrivateArchiveForExport } from "../../lib/private-autobackup";
import { Button } from "../../ui/primitives";

function localDateTime(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 19);
}

export function BodyLabReexport({ language }: { language: "en" | "es" }) {
  const es = language === "es";
  const [preview, setPreview] = useState<{
    input: ReexportInput;
    receipt: ReexportReceipt;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [editedDates, setEditedDates] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [downloaded, setDownloaded] = useState(false);

  function showError(cause: unknown) {
    if (cause instanceof BodyLabReexportError) {
      switch (cause.code) {
        case "no_profile":
        case "invalid_archive":
          return setError(
            es
              ? "Importa primero una copia de BodyLab con perfil."
              : "Import a BodyLab archive with a profile first.",
          );
        case "multiple_profiles":
          return setError(
            es
              ? "La copia contiene varios perfiles. BodyLab solo admite uno."
              : "The archive contains several profiles. BodyLab accepts only one.",
          );
        case "invalid_profile":
          return setError(
            es
              ? `Campo de perfil inválido (${cause.field}).`
              : `Invalid profile field (${cause.field}).`,
          );
        case "invalid_timestamp":
          return setError(
            es
              ? `Revisa la fecha y hora del registro ${cause.field}.`
              : `Check the date and time for record ${cause.field}.`,
          );
      }
    }
    setError(
      es
        ? "No se pudo preparar el archivo de BodyLab."
        : "Could not prepare the BodyLab file.",
    );
  }

  async function prepare() {
    setBusy(true);
    setError("");
    setDownloaded(false);
    try {
      const data = await readPrivateArchiveForExport();
      const input = {
        archive: data.bodyLabArchive,
        waist: data.waistMeasurements,
        weight: data.weightMeasurements ?? [],
        now: new Date(),
      };
      const { receipt } = buildBodyLabReexport(input);
      setEditedDates({});
      setPreview({ input, receipt });
    } catch (cause) {
      showError(cause);
    } finally {
      setBusy(false);
    }
  }

  function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview) return;
    setError("");
    try {
      const timestamps = Object.fromEntries(
        Object.entries(editedDates).map(([id, value]) => {
          const date = new Date(value);
          if (
            !Number.isFinite(date.getTime()) ||
            !localDateTime(date).startsWith(value)
          ) {
            throw new BodyLabReexportError("invalid_timestamp", id);
          }
          return [id, date.toISOString()];
        }),
      );
      const { bytes, filename } = buildBodyLabReexport({
        ...preview.input,
        timestamps,
      });
      const url = URL.createObjectURL(
        new Blob([Uint8Array.from(bytes)], { type: "application/zip" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setPreview(null);
      setDownloaded(true);
    } catch (cause) {
      showError(cause);
    }
  }

  return (
    <div
      className="mt-4 pt-4 border-t border-[var(--tl-border)] space-y-3"
      data-testid="export-bodylab"
    >
      {preview ? (
        <form className="space-y-3" onSubmit={download}>
          <p>
            {es
              ? `1 perfil, ${preview.receipt.included.measurements} medidas y ${preview.receipt.included.snapshots} instantáneas.`
              : `1 profile, ${preview.receipt.included.measurements} measurements and ${preview.receipt.included.snapshots} snapshots.`}
          </p>
          <p className="text-sm">
            {es
              ? `${preview.receipt.replaced.length} correcciones, ${preview.receipt.conversions} conversiones y ${preview.receipt.skipped.length} filas omitidas.`
              : `${preview.receipt.replaced.length} corrections, ${preview.receipt.conversions} conversions and ${preview.receipt.skipped.length} skipped rows.`}
          </p>
          <p className="text-sm">
            {es
              ? "Para recuperar esta copia, impórtala en un BodyLab sin datos. Si ya tiene datos, BodyLab conserva los registros con otros identificadores, sobrescribe los que coinciden y puede volver a abrir con el perfil anterior."
              : "To restore this copy, import it into an empty BodyLab. If it already has data, BodyLab keeps records with different IDs, overwrites matching IDs, and may reopen with the previous profile."}
          </p>
          {preview.receipt.editableDates.length > 0 && (
            <p className="text-sm">
              {es
                ? "Los registros nuevos sin hora usan la fecha y hora de preparación. Puedes editar cada una."
                : "New records without a time use the time the file was prepared. You can edit each one."}
            </p>
          )}
          {preview.receipt.editableDates.map((row) => (
            <label className="field" key={row.id}>
              {row.type === "waist"
                ? es
                  ? "Cintura"
                  : "Waist"
                : es
                  ? "Peso"
                  : "Weight"}{" "}
              · {row.day}
              <input
                type="datetime-local"
                step={1}
                required
                value={
                  Object.hasOwn(editedDates, row.id)
                    ? editedDates[row.id]
                    : localDateTime(preview.input.now)
                }
                onChange={(event) =>
                  setEditedDates({
                    ...editedDates,
                    [row.id]: event.target.value,
                  })
                }
              />
            </label>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" type="submit">
              {es ? "Descargar .bodylab" : "Download .bodylab"}
            </Button>
            <Button
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => {
                setPreview(null);
                setError("");
              }}
            >
              {es ? "Cancelar" : "Cancel"}
            </Button>
          </div>
        </form>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => void prepare()}
        >
          {es
            ? "Exportar para BodyLab (.bodylab)"
            : "Export for BodyLab (.bodylab)"}
        </Button>
      )}
      <p className="text-sm">
        {es
          ? "Series y máximos quedan fuera del archivo .bodylab."
          : "Sets and bests are omitted from the .bodylab file."}
      </p>
      {error && <p role="alert">{error}</p>}
      {downloaded && (
        <p role="status">
          {es ? "Descarga de BodyLab iniciada." : "BodyLab download started."}
        </p>
      )}
    </div>
  );
}

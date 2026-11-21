import { useEffect, useState } from "react";
import { archivedMeasurementLabel } from "../../lib/archived-measurement-label";
import {
  compareArchivedSnapshots,
  readArchivedSnapshots,
  type ArchivedSnapshot,
  type SnapshotComparisonValue,
} from "../../lib/archived-snapshots";
import { loadBodyLabArchive } from "../../lib/bodylab-migration-db";
import { getLanguage, t } from "../../lib/i18n";

export function ArchivedSnapshotsCard() {
  const [snapshots, setSnapshots] = useState<ArchivedSnapshot[]>([]);
  const [profileId, setProfileId] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void loadBodyLabArchive()
      .then((archive) => {
        if (!active) return;
        const rows = readArchivedSnapshots(archive?.data.snapshots ?? []);
        setSnapshots(rows);
        setProfileId(rows[0]?.profileId ?? "");
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!snapshots.length && !error) return null;
  const profiles = [
    ...new Set(snapshots.map((snapshot) => snapshot.profileId)),
  ];
  return (
    <section className="card" aria-labelledby="archived-snapshots-title">
      <div className="card-head">
        <h2 id="archived-snapshots-title">{t("progress.snapshots.title")}</h2>
      </div>
      <div className="card-body flex flex-col gap-3">
        {error ? (
          <p role="alert">{t("progress.snapshots.error")}</p>
        ) : (
          <>
            <p className="small muted">{t("progress.snapshots.archive")}</p>
            {profiles.length > 1 && (
              <label className="field">
                {t("progress.snapshots.profile")}
                <select
                  value={profileId}
                  onChange={(event) => setProfileId(event.target.value)}
                >
                  {profiles.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <SnapshotComparison
              key={profileId}
              snapshots={snapshots.filter(
                (snapshot) => snapshot.profileId === profileId,
              )}
            />
          </>
        )}
      </div>
    </section>
  );
}

function SnapshotComparison({ snapshots }: { snapshots: ArchivedSnapshot[] }) {
  const [pair, setPair] = useState(() => ({
    from: snapshots[1]?.id,
    to: snapshots[0]?.id,
  }));
  const from = snapshots.find((snapshot) => snapshot.id === pair.from);
  const to = snapshots.find((snapshot) => snapshot.id === pair.to);
  if (!from || !to) return <p>{t("progress.snapshots.needTwo")}</p>;

  const language = getLanguage();
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 12 });
  const delta = new Intl.NumberFormat(language, {
    maximumFractionDigits: 12,
    signDisplay: "exceptZero",
  });
  const comparison = compareArchivedSnapshots(from, to);

  function valueCell(value: SnapshotComparisonValue | null) {
    if (!value) return "—";
    return (
      <>
        <div>
          {number.format(value.value)} {value.unit}
        </div>
        <time className="small muted" dateTime={value.measuredAt}>
          {date.format(new Date(value.measuredAt))}
        </time>
        {value.method && <div className="small muted">{value.method}</div>}
      </>
    );
  }

  return (
    <>
      <div className="row-wrap gap-3">
        {(["from", "to"] as const).map((side) => (
          <label className="field min-w-0" key={side}>
            {t(`progress.snapshots.${side}`)}
            <select
              value={pair[side]}
              onChange={(event) => {
                const id = event.target.value;
                const other = side === "from" ? "to" : "from";
                setPair((previous) =>
                  id === previous[other]
                    ? { from: previous.to, to: previous.from }
                    : { ...previous, [side]: id },
                );
              }}
            >
              {snapshots.map((snapshot) => (
                <option key={snapshot.id} value={snapshot.id}>
                  {date.format(new Date(snapshot.timestamp))}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {from.notes && (
        <p className="small">
          {t("progress.snapshots.from")} · {from.notes}
        </p>
      )}
      {to.notes && (
        <p className="small">
          {t("progress.snapshots.to")} · {to.notes}
        </p>
      )}
      <p className="small muted">{t("progress.snapshots.comparability")}</p>
      {comparison.rows.length ? (
        <div className="min-w-0">
          <table
            className="table table-fixed break-words"
            aria-label={t("progress.snapshots.title")}
          >
            <thead>
              <tr>
                <th scope="col">{t("progress.snapshots.measurement")}</th>
                <th scope="col">{t("progress.snapshots.columnFrom")}</th>
                <th scope="col">{t("progress.snapshots.columnTo")}</th>
                <th scope="col">{t("progress.snapshots.delta")}</th>
              </tr>
            </thead>
            <tbody>
              {comparison.rows.map((row) => (
                <tr key={row.type}>
                  <th scope="row">
                    {archivedMeasurementLabel(row.type, language === "es")}
                  </th>
                  <td>{valueCell(row.from)}</td>
                  <td>{valueCell(row.to)}</td>
                  <td>
                    {row.delta === null
                      ? t(`progress.snapshots.${row.reason}`)
                      : `${delta.format(row.delta)} ${row.unit}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>{t("progress.snapshots.noMeasurements")}</p>
      )}
    </>
  );
}

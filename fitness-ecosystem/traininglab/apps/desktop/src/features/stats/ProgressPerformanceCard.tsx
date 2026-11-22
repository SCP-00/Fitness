/**
 * U3 — comparable performance, with every point tied back to the log.
 *
 * This is presentation only. It consumes `exerciseHistory` from `derive.ts`
 * (which already refuses cross-exercise guessing and excludes warm-ups) and
 * groups its result by the exact `exerciseId` plus the exact repetition count.
 * No new comparability formula lives here: "same exercise, same reps" is the
 * narrowest contract the stored data supports today, and anything else is
 * labelled as not comparable instead of being averaged into a trend.
 *
 * @module features/stats/ProgressPerformanceCard
 */

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { getLanguage } from "../../lib/i18n";
import { exerciseName } from "../../lib/plan";
import type { TLSet, TLSession } from "../../lib/types";
import { formatWeight, type WeightUnit } from "../../lib/units";
import { Badge } from "../../ui/primitives";
import { exerciseHistory, type HistoryDay } from "./derive";

interface ProgressPerformanceCardProps {
  sets: TLSet[];
  sessions: TLSession[];
  /** First calendar day of the selected period, `YYYY-MM-DD`. */
  fromDay: string;
  unit: WeightUnit;
}

interface SourceRef {
  setId: string;
  sessionId: string | null;
}

/** The set that produced a day's `bestWeightKg`/`bestReps`, and its session. */
function sourceOf(
  day: HistoryDay,
  sessionBySetId: Map<string, TLSession>,
): SourceRef {
  const best = day.sets.find(
    (row) =>
      !row.warmup &&
      row.weight === day.bestWeightKg &&
      row.reps === day.bestReps,
  );
  const setId = best?.id ?? day.sets[0]?.id ?? "";
  return {
    setId,
    sessionId: setId ? (sessionBySetId.get(setId)?.id ?? null) : null,
  };
}

export function ProgressPerformanceCard({
  sets,
  sessions,
  fromDay,
  unit,
}: ProgressPerformanceCardProps) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const originDay = useRef<string>(null);
  const cardRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const sessionBySetId = useMemo(() => {
    const index = new Map<string, TLSession>();
    for (const session of sessions) {
      for (const id of session.setIds ?? []) index.set(id, session);
    }
    return index;
  }, [sessions]);

  // `exerciseHistory` is the only reader of the log here. The 90-day cap is
  // the largest period the screen offers, so the selector cannot silently
  // truncate a series the period controls says is in view.
  const histories = useMemo(() => {
    const ids = [...new Set(sets.map((set) => set.exerciseId))].sort();
    return ids.map((id) => ({ id, history: exerciseHistory(sets, id, 90) }));
  }, [sets]);

  const candidates = useMemo(
    () =>
      histories
        .filter(({ history }) =>
          history.days.some((day) => day.date >= fromDay && day.workingSets > 0),
        )
        .sort(
          (a, b) =>
            b.history.totalWorkingSets - a.history.totalWorkingSets ||
            a.id.localeCompare(b.id),
        ),
    [histories, fromDay],
  );

  // Keep the selection across period changes when it is still available;
  // fall back to the most logged exercise only when it has left the window.
  const activeId =
    chosenId && candidates.some((item) => item.id === chosenId)
      ? chosenId
      : (candidates[0]?.id ?? null);
  const active = activeId
    ? (histories.find((item) => item.id === activeId) ?? null)
    : null;

  const repsGroups = useMemo(() => {
    const groups = new Map<number, HistoryDay[]>();
    for (const day of active?.history.days ?? []) {
      if (
        day.date < fromDay ||
        day.workingSets === 0 ||
        day.bestWeightKg === null ||
        day.bestReps === null
      ) {
        continue;
      }
      groups.set(day.bestReps, [...(groups.get(day.bestReps) ?? []), day]);
    }
    return groups;
  }, [active, fromDay]);

  const comparable = useMemo(
    () =>
      [...repsGroups.values()]
        .sort(
          (a, b) =>
            b.length - a.length || (a[0]?.bestReps ?? 0) - (b[0]?.bestReps ?? 0),
        )[0]
        ?.slice()
        .sort((a, b) => a.date.localeCompare(b.date)) ?? [],
    [repsGroups],
  );

  const comparableDays = useMemo(
    () => new Set(comparable),
    [comparable],
  );

  const otherDays = useMemo(
    () =>
      (active?.history.days ?? [])
        .filter(
          (day) =>
            day.date >= fromDay &&
            day.workingSets > 0 &&
            !comparableDays.has(day),
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [active, fromDay, comparableDays],
  );

  const variants = candidates.filter((item) => item.id !== activeId);
  const openSession = sessions.find((session) => session.id === openSessionId);
  const visibleSessionId = candidates.length > 0 ? openSession?.id : undefined;
  useLayoutEffect(() => {
    if (visibleSessionId) {
      detailRef.current?.focus({ preventScroll: true });
      detailRef.current?.scrollIntoView({ block: "start" });
      return;
    }

    if (!originDay.current) return;
    const card = cardRef.current;
    const origin = card?.querySelector<HTMLButtonElement>(
      `[data-origin-day="${CSS.escape(originDay.current)}"]`,
    );
    originDay.current = null;
    (origin ?? card?.querySelector("select") ?? card)?.focus();
  }, [visibleSessionId]);
  const openSets = openSession
    ? sets.filter((set) => (openSession.setIds ?? []).includes(set.id))
    : [];

  const first = comparable[0];
  const last = comparable[comparable.length - 1];
  const deltaKg =
    first?.bestWeightKg != null && last?.bestWeightKg != null
      ? last.bestWeightKg - first.bestWeightKg
      : null;

  // One sentence above the table: load, reps and the dates that produced it.
  // A single reading is a first observation, not a verdict; equal loads are
  // "Sin cambio", never the warmer word "estable".
  const conclusionText =
    first && last && activeId
      ? [
          exerciseName(activeId),
          comparable.length === 1
            ? `${formatWeight(first.bestWeightKg!, unit)} × ${first.bestReps} repeticiones`
            : `${formatWeight(first.bestWeightKg!, unit)} → ${formatWeight(last.bestWeightKg!, unit)} × ${last.bestReps} repeticiones`,
          comparable.length === 1 ? first.date : `${first.date} → ${last.date}`,
          comparable.length === 1
            ? "Primera lectura"
            : deltaKg === 0
              ? "Sin cambio"
              : deltaKg !== null
                ? `${deltaKg > 0 ? "+" : "−"}${formatWeight(Math.abs(deltaKg), unit)}`
                : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : null;

  return (
    <section ref={cardRef} tabIndex={-1} className="card" aria-labelledby="u3-performance-title">
      <div className="card-head">
        <div className="min-w-0">
          <h2 id="u3-performance-title">Rendimiento</h2>
          <span className="truncate">
            {activeId ? exerciseName(activeId) : "Sin ejercicios en el periodo"}
          </span>
        </div>
        <Badge tone="neutral">
          {comparable.length} {comparable.length === 1 ? "sesión" : "sesiones"} comparables
        </Badge>
      </div>
      <div className="card-body">
        {candidates.length > 1 && (
          <label className="field mb-3">
            <span>
              {getLanguage() === "es" ? "Ejercicio mostrado" : "Exercise shown"}
            </span>
            <select
              data-testid="u3-exercise-select"
              value={activeId ?? ""}
              onChange={(event) => {
                originDay.current = null;
                setChosenId(event.target.value);
                setOpenSessionId(null);
              }}
            >
              {candidates.map((item) => (
                <option key={item.id} value={item.id}>
                  {exerciseName(item.id)}
                </option>
              ))}
            </select>
          </label>
        )}

        {conclusionText && (
          <p
            data-testid="u3-performance-conclusion"
            className="text-sm text-[var(--tl-text-secondary)] mb-3"
          >
            {conclusionText}
          </p>
        )}

        {candidates.length === 0 ? (
          <p
            data-testid="u3-performance-empty"
            className="text-sm text-[var(--tl-text-muted)]"
          >
            Sin registros de carga en este periodo. No se dibuja una línea vacía.
          </p>
        ) : openSession ? (
          <div
            ref={detailRef}
            tabIndex={-1}
            className="scroll-mt-24"
            data-testid="u3-session-detail"
          >
            <button
              type="button"
              onClick={() => setOpenSessionId(null)}
              className="mb-2 min-h-11 text-sm text-[var(--tl-accent)] underline"
            >
              Volver al resumen
            </button>
            <p className="text-xs text-[var(--tl-text-secondary)] mb-3">
              Sesión <code>{openSession.id}</code> · inicio {openSession.startedAt.slice(0, 10)} · carga en {unit}.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">
                  Series registradas en la sesión de origen
                </caption>
                <thead className="text-left text-[11px] uppercase text-[var(--tl-text-muted)]">
                  <tr>
                    <th scope="col" className="py-1.5">Serie</th>
                    <th scope="col" className="py-1.5">Ejercicio</th>
                    <th scope="col" className="py-1.5">Carga</th>
                    <th scope="col" className="py-1.5">Reps</th>
                  </tr>
                </thead>
                <tbody>
                  {openSets.map((set) => (
                    <tr
                      key={set.id}
                      data-testid="u3-detail-set"
                      className="border-t border-[var(--tl-border)]"
                    >
                      <td className="py-2 pr-2 break-all text-[11px]">{set.id}</td>
                      <td className="py-2 pr-2">
                        {set.warmup ? "Calentamiento · " : ""}
                        {set.exerciseId}
                      </td>
                      <td className="py-2 pr-2 tabular-nums">
                        {set.weight === null ? "Sin carga" : formatWeight(set.weight, unit)}
                      </td>
                      <td className="py-2 tabular-nums">{set.reps ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <>
            <p className="text-xs text-[var(--tl-text-secondary)] mb-3">
              {getLanguage() === "es"
                ? "Comparamos solo el mismo ejercicio con el mismo número de repeticiones."
                : "We only compare the same exercise with the same number of reps."}
            </p>
            {comparable.length === 0 ? (
              <p className="text-sm text-[var(--tl-text-muted)]">
                Hay registros, pero ninguno con carga y repeticiones suficientes para
                formar un par comparable.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" data-testid="u3-performance-table">
                    <caption className="sr-only">
                      Series comparables · cada fecha abre su sesión
                    </caption>
                    <thead className="text-left text-[11px] uppercase text-[var(--tl-text-muted)]">
                      <tr>
                        <th scope="col" className="py-1.5">Fecha</th>
                        <th scope="col" className="py-1.5">Anterior</th>
                        <th scope="col" className="py-1.5">Esta sesión</th>
                        <th scope="col" className="py-1.5">Origen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparable.map((day, index) => {
                        const previous = comparable[index - 1];
                        const source = sourceOf(day, sessionBySetId);
                        return (
                          <tr
                            key={`${day.date}-${source.setId}`}
                            data-testid="u3-performance-row"
                            className="border-t border-[var(--tl-border)] align-top"
                          >
                            <td className="py-2 pr-2 tabular-nums font-medium">
                              {day.date}
                            </td>
                            <td className="py-2 pr-2 tabular-nums text-[var(--tl-text-secondary)]">
                              {previous
                                ? `${formatWeight(previous.bestWeightKg!, unit)} × ${previous.bestReps}`
                                : "Primera lectura"}
                            </td>
                            <td className="py-2 pr-2 tabular-nums font-medium">
                              {formatWeight(day.bestWeightKg!, unit)} × {day.bestReps} repeticiones
                            </td>
                            <td className="py-2">
                              <span
                                data-testid="u3-performance-source"
                                data-set-id={source.setId}
                                data-session-id={source.sessionId ?? ""}
                                className="sr-only"
                              >
                                {getLanguage() === "es"
                                  ? "Origen registrado en el historial"
                                  : "Source recorded in the log"}
                              </span>
                              {source.sessionId && (
                                <button
                                  type="button"
                                  data-origin-day={day.date}
                                  onClick={() => {
                                    originDay.current = day.date;
                                    setOpenSessionId(source.sessionId);
                                  }}
                                  className="text-xs text-[var(--tl-accent)] underline whitespace-nowrap"
                                >
                                  Ver origen
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {otherDays.length > 0 && (
              <div
                data-testid="u3-performance-other"
                className="mt-4 text-xs text-[var(--tl-text-secondary)]"
              >
                <p className="font-medium">Sin par · no comparable</p>
                <ul className="mt-1 flex flex-col gap-1">
                  {otherDays.map((day) => {
                    const source = sourceOf(day, sessionBySetId);
                    return (
                      <li
                        key={`${day.date}-${source.setId}`}
                        data-set-id={source.setId}
                        data-session-id={source.sessionId ?? ""}
                      >
                        {day.date} ·{" "}
                        {day.bestWeightKg !== null
                          ? `${formatWeight(day.bestWeightKg, unit)} × ${day.bestReps ?? "—"}`
                          : "sin carga (serie cronometrada)"}{" "}
                        · sin par comparable
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {variants.length > 0 && (
              <div
                data-testid="u3-performance-incompatible"
                className="mt-4 text-xs text-[var(--tl-text-secondary)]"
              >
                <p className="font-medium">Otras variantes · no comparables</p>
                <ul className="mt-1 flex flex-col gap-1">
                  {variants.map((item) => {
                    const day = item.history.days.find(
                      (row) => row.date >= fromDay && row.workingSets > 0,
                    );
                    const source = day ? sourceOf(day, sessionBySetId) : null;
                    return (
                      <li
                        key={item.id}
                        data-exercise-id={item.id}
                        data-set-id={source?.setId ?? ""}
                        data-session-id={source?.sessionId ?? ""}
                        className="break-all"
                      >
                        <strong>No comparable</strong> · {exerciseName(item.id)}
                        {day
                          ? ` · ${day.date} · ${
                              day.bestWeightKg !== null
                                ? formatWeight(day.bestWeightKg, unit)
                                : "sin carga"
                            }`
                          : ""}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

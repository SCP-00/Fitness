/**
 * Día ↔ rutina ↔ ejercicios, in one honest selection surface.
 *
 * The approved sketch puts a week strip above the routine shelf and a detail
 * panel beside it. This component keeps the three levels tied together without
 * inventing a data contract the app does not have: `weekPlan.rows` supplies the
 * day, the user's saved `routines` supply the session, and each exercise prints
 * its own prescription and gear chips. The selection is a *preview* — the app
 * has no persisted routine-per-day field, so nothing here pretends to assign a
 * routine to a day. `Usar hoy` is the one real write, and only on today.
 *
 * @module features/routines/RoutineWeekPicker
 */

import { getTraits } from "@fitness/bodylab-exercises";
import { exerciseName, type WeekPlan } from "../../lib/plan";
import { familyLabel } from "../../lib/format";
import { getLanguage, t, tInterp } from "../../lib/i18n";
import {
  routineTotals,
  type Routine,
  type RoutineItem,
} from "../../lib/routines";
import { capabilityLabel } from "../gear/gear-view";
import { Badge } from "../../ui/primitives";
import { MIcons } from "../../ui/mockup-icons";

type DayRow = WeekPlan["rows"][number];

function prescription(item: RoutineItem): string {
  return `${item.sets} × ${item.repsMin}–${item.repsMax} · ${tInterp(
    "ent.restSec",
    { s: item.restSec },
  )}`;
}

function meta(item: Routine): string {
  const totals = routineTotals(item);
  return tInterp(totals.exercises === 1 ? "ru.metaOne" : "ru.meta", {
    exercises: totals.exercises,
    sets: totals.sets,
    minutes: totals.minutes,
  });
}

export function RoutineWeekPicker({
  rows,
  routines,
  selectedDay,
  selectedRoutineId,
  usableIds,
  onSelectDay,
  onSelectRoutine,
  onUseToday,
}: {
  rows: DayRow[];
  routines: Routine[];
  selectedDay: number;
  selectedRoutineId: string | null;
  /** The planner's own gear-filtered ids; never a hand-made equipment list. */
  usableIds: Set<string>;
  onSelectDay: (index: number) => void;
  onSelectRoutine: (day: number, id: string) => void;
  onUseToday: (routine: Routine) => void;
}) {
  const lang = getLanguage();
  const day = rows[selectedDay];
  if (!day) return null;
  const isToday = day.isToday;
  const routine =
    routines.find((entry) => entry.id === selectedRoutineId) ?? null;

  return (
    <section className="tl-card" data-testid="routine-week-picker">
      <div className="tl-card-head">
        <span className="card-title">
          <MIcons.calendar />
          {t("week.title")} · {t("ru.title")}
        </span>
        <Badge tone={isToday ? "accent" : "neutral"}>
          {isToday ? t("week.today") : day.label}
        </Badge>
      </div>
      <div className="tl-card-body">
        <div className="tl-week" data-testid="routine-week-strip">
          {rows.map((row, index) => (
            <button
              key={`${row.label}-${index}`}
              type="button"
              data-testid={`routine-day-${index}`}
              aria-pressed={index === selectedDay}
              onClick={() => onSelectDay(index)}
              className={`tl-day ${row.isToday ? "is-today" : ""} ${
                row.isRest ? "is-rest" : ""
              } tl-focusable`}
              style={
                index === selectedDay
                  ? { outline: "2px solid var(--tl-accent)", outlineOffset: 2 }
                  : undefined
              }
              title={
                row.isRest
                  ? t("week.rest")
                  : `${row.preview.join(" · ")} — ${tInterp("week.sets", {
                      n: row.sets,
                    })}`
              }
            >
              <span className="tl-day-icon" aria-hidden>
                {row.isToday ? "▶" : row.isRest ? "·" : "○"}
              </span>
              <span className="tl-day-name">{row.label}</span>
              <span className="tl-day-status">
                {row.isRest
                  ? t("week.rest")
                  : tInterp("week.sets", { n: row.sets })}
              </span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-4">
          <div>
            <p className="small bold secondary" style={{ marginBottom: 8 }}>
              {day.label} · {t("ru.title")}
            </p>
            {day.isRest ? (
              <p className="small muted" style={{ margin: 0 }}>
                {t("week.rest")} — {t("ru.empty.title")}.
              </p>
            ) : routines.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>
                {t("ru.empty.title")}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {routines.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    data-testid={`routine-select-${entry.id}`}
                    aria-pressed={entry.id === selectedRoutineId}
                    onClick={() => onSelectRoutine(selectedDay, entry.id)}
                    className="tl-btn w-full text-left flex flex-col gap-1 p-3 tl-focusable"
                    style={
                      entry.id === selectedRoutineId
                        ? { borderColor: "var(--tl-accent)" }
                        : undefined
                    }
                  >
                    <strong>{entry.name}</strong>
                    <span className="text-[12px] text-[var(--tl-text-secondary)]">
                      {entry.items.slice(0, 2).map(prescription).join(" · ")}
                      {entry.items.length > 2
                        ? ` · +${entry.items.length - 2}`
                        : ""}
                    </span>
                    <span className="tiny muted">{meta(entry)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div data-testid="routine-selection-detail">
            <p className="small bold secondary" style={{ marginBottom: 8 }}>
              {day.label} · {routine?.name ?? t("ru.empty.title")}
            </p>
            {day.isRest || !routine ? (
              <p className="small muted" style={{ margin: 0 }}>
                {day.isRest
                  ? `${t("week.rest")} — sin rutina asignada en la vista previa.`
                  : t("ru.empty.body")}
              </p>
            ) : (
              <>
                <p className="tiny muted" style={{ margin: "0 0 8px" }}>
                  {routineTotals(routine).families.map(familyLabel).join(" · ")}
                </p>
                <ol
                  className="flex flex-col gap-2"
                  style={{ margin: 0, padding: 0 }}
                >
                  {routine.items.map((item, index) => {
                    const capabilities = Array.from(
                      new Set(getTraits(item.exerciseId).requires.flat()),
                    );
                    const available = usableIds.has(item.exerciseId);
                    return (
                      <li
                        key={item.exerciseId}
                        data-testid={`routine-exercise-${item.exerciseId}`}
                        className="detail-row"
                      >
                        <span className="bold muted">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span>
                          <span className="detail-name">
                            {exerciseName(item.exerciseId, lang)}
                          </span>
                          <span className="detail-rx">
                            {prescription(item)} · RIR {item.rir ?? 2}
                          </span>
                          <span
                            className={`tiny ${available ? "muted" : ""}`}
                            style={
                              available
                                ? undefined
                                : { color: "var(--tl-warning)" }
                            }
                          >
                            {available
                              ? "Disponible con tu equipo"
                              : "No disponible con tu equipo"}
                          </span>
                          <span
                            className="row-wrap"
                            style={{ gap: 4, marginTop: 4 }}
                          >
                            {capabilities.length === 0 ? (
                              <span className="tag">Sin equipo</span>
                            ) : (
                              capabilities.map((capability) => (
                                <span key={capability} className="tag">
                                  {capabilityLabel(capability)}
                                </span>
                              ))
                            )}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {isToday && (
                  <button
                    type="button"
                    className="tl-btn tl-btn-primary mt-3 tl-focusable"
                    onClick={() => onUseToday(routine)}
                    data-testid="routine-use-today"
                  >
                    {t("ru.card.use")} · {routine.name}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <p className="tiny muted" style={{ margin: "12px 0 0" }}>
          La selección es una vista previa: no guarda una rutina por día. Para
          cambiar el plan semanal, abre{" "}
          <a href="#/semana" className="tl-focusable">
            Semana
          </a>
          . Para cambiar el equipo que ve el planificador, abre{" "}
          <a href="#/ajustes" className="tl-focusable">
            Inventario
          </a>
          .
        </p>
      </div>
    </section>
  );
}

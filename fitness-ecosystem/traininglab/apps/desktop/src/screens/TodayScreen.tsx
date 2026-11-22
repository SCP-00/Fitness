/**
 * Hoy — the approved mockup's first screen (`mockup/01-hoy.html`), in React.
 *
 * **2026-10-14 (linear replacement).** The owner promoted the mockup to the
 * production front and asked for a *linear* swap: the backend stays (store,
 * planner, records, MCP) and each screen is rebuilt from its approved page,
 * deleting the old one as its replacement lands. This file is that swap for
 * screen 01, so the arrangement below is the mockup's, block for block:
 *
 *   ┌ topbar: date · Empezar ─────────────────────────────────────────────┐
 *   │ the day ────────────────────────────────────────────────────────────┐
 *   │ resume row (yesterday / in flight)                                  │
 *   │ "Hoy toca" + gear + exercise rows                                   │
 *   │ focus · add exercise · plan notes · recovery note · today's shape    │
 *   └─────────────────────────────────────────────────────────────────────┘
 *
 * **2026-10-16 (owner order).** The rail is gone. The owner asked for this
 * screen to be *only* Hoy — "no hace falta el resumen, progreso, coach" — so the
 * four cards that lived to its right were deleted with their helpers: the quick
 * summary, the progress rings, the week strip (Semana has its own destination)
 * and the coach. The two pieces that are about today rather than about
 * history stayed: the **recovery note** (it explains why today's plan repeats or
 * avoids a family) and **Estado de hoy** (readiness is an input to today's
 * session, not a readout). Everything else the old Inicio derived is still
 * here, because it is the *backend* this migration preserves: the session title
 * from primary families, the gear list built from the catalogue's own
 * `requires`, the log-grounded load suggestions in the rows.
 *
 * Two deliberate departures from the page, both additions the app cannot lose:
 *
 *   1. **`Enfoque de hoy` survives**, under the session card. It is how the user
 *      asks for a focused day ("hoy toca abdomen") and it is an input to the
 *      planner, not a readout. The page has no equivalent control.
 *   2. **`Terminar sesión` stays** in the card head while a session is open. The
 *      page would leave it to the session screen; losing the button would mean
 *      walking into ZEN to close a session that is already over.
 *
 * `Estado de hoy` uses the mockup's own stepper control (`.field` / `.stepper`,
 * taken from `03-sesion.html`) and closes the column: it is the other input that
 * shapes today's session and the page has nowhere else for it.
 *
 * What it deliberately dropped: the **inline logger**. The old rows expanded
 * into `SlotCard`, so typing a set happened here *and* in ZEN. The mockup's rows
 * are a plan preview that opens the session, and one logger is what keeps the
 * two from drifting; rows now link to `#/sesion`.
 *
 * Two pieces of the page are *not* built yet, and neither is faked:
 *
 *   * the date pill is a plain label — there is no day picker, and a pill with a
 *     chevron that opened nothing would be a lie;
 *   * the `Casa · Gym · Parque` selector is absent. Nothing in the data model
 *     says which gear belongs to which place, and inventing that mapping would
 *     silently change every plan. It is an owner decision, listed in the
 *     handoff.
 *
 * @module screens/TodayScreen
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getTraits, type Capability } from "@fitness/bodylab-exercises";
import type { MuscleFamily } from "@fitness/bodylab-training";
import { SORE_FAMILIES, useStore } from "../app/store";
import { HASH, navigate } from "../app/router";
import { localDayKey } from "../lib/day";
import { DAY_FOCUS_PRESETS, focusKeyOf } from "../lib/day-focus";
import { familyLabel, formatAdvisory } from "../lib/format";
import { getLanguage, t, tInterp } from "../lib/i18n";
import { exerciseName, type PlannedRow, type TodayPlan } from "../lib/plan";
import { marksByExercise } from "../lib/records";
import { fromKg, type WeightUnit } from "../lib/units";
import { parseNumberInput } from "../lib/parse-num";
import type { TLSet } from "../lib/types";
import { summariseSession } from "../lib/session-summary";
import { exerciseHistory, workingSets, type HistoryDay } from "../features/stats/derive";
import { ExerciseThumb } from "../features/exercises/ExerciseThumb";
import { ExercisePicker } from "../features/exercises/ExercisePicker";
import { MIcons } from "../ui/mockup-icons";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Below this many minutes between the day's first and last set, the span says
 * nothing about how long the session took (an imported date-only sheet gives
 * ~0), so the resume row does not print a duration at all.
 */
const MINUTES_TRUSTWORTHY = 5;

export default function TodayScreen() {
  const {
    settings,
    loading,
    rows,
    plan,
    readiness,
    soreFamilies,
    toggleSoreFamily,
    dayFocus,
    setDayFocus,
    setReadinessAndPersist,
    sets,
    todaySets,
    plannedMinutes,
    totalSetsToday,
    finished,
    payload,
    finishSession,
    addExerciseToToday,
  } = useStore();

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const closeAdjust = useCallback(() => setAdjustOpen(false), []);

  const plannedSets = rows.reduce((acc, row) => acc + row.sets, 0);

  /** Working sets already logged per exercise — the row's own progress. */
  const doneByExercise = useMemo(() => {
    const map = new Map<string, number>();
    for (const set of todaySets) {
      if (set.warmup) continue;
      map.set(set.exerciseId, (map.get(set.exerciseId) ?? 0) + 1);
    }
    return map;
  }, [todaySets]);

  /**
   * The close of today's session, for the compact card under the plan. Derived
   * here — not in the card — so these numbers come from the same helper the
   * summary page uses and the two can never disagree.
   */
  const completed = useMemo(
    () => (finished ? summariseSession(finished, sets) : null),
    [finished, sets],
  );

  /* The three small cards below are read-only views of the same log; no demo
     numbers and no second source of truth for a record or a training day. */
  const records = useMemo(() => homeRecords(sets), [sets]);
  const weightUnit = settings?.unit ?? "kg";
  const evolutions = useMemo(() => homeEvolutions(sets, weightUnit), [sets, weightUnit]);
  const activity = useMemo(() => monthActivity(sets), [sets]);

  if (loading || !settings || !plan) {
    return <div className="tl-loading">{t("common.loading")}</div>;
  }

  const isRestDay = rows.length === 0;
  const gear = gearFor(rows, settings.inventory);
  const title = sessionTitle(rows);
  /* Nine families on one line is a wall of words, not information. The first
     four name the session; the rest are one tap away in the title/tooltip. */
  const families = uniqueFamilies(rows);
  const shownFamilies = families.slice(0, 4);
  const hiddenFamilies = families.length - shownFamilies.length;
  const inProgress = totalSetsToday > 0 && finished === null;
  const currentId =
    rows.find((row) => (doneByExercise.get(row.exerciseId) ?? 0) < row.sets)
      ?.exerciseId ?? null;

  return (
    <>
      {/* ── Top bar: the date, and the one action that starts the day.
          The mockup's topbar is a *sibling* of the content box — it is sticky,
          with its own background and bottom rule — not a card inside it. ─── */}
      <header className="topbar today-topbar">
        <span className="pill">
          <MIcons.calendar />
          {todayLabel()}
        </span>
        <div className="spacer" />
        <button
          type="button"
          className="btn btn-sm today-adjust-top tl-focusable"
          onClick={() => setAdjustOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={adjustOpen}
          aria-label={t("hoy.adjust")}
          data-testid="adjust-today-top"
        >
          <MIcons.settings />
          {t("hoy.adjust")}
        </button>
      </header>

      <div className="content">
        <div className="stack">
          {/* The approved greeting: a real day, a real plan, no invented streak. */}
          <header
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              gap: 16,
              flexWrap: "wrap",
            }}
          >
            <div>
              <p
                className="tiny bold"
                style={{
                  margin: 0,
                  color: "var(--tl-accent)",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                }}
              >
                {t("home.eyebrow")}
              </p>
              <h1
                style={{ margin: "4px 0", fontSize: 30, letterSpacing: -0.8 }}
              >
                {t("home.greeting")}
              </h1>
              <p className="small secondary" style={{ margin: 0 }}>
                {isRestDay ? t("home.restDay") : t("home.ready")}
              </p>
            </div>
            <div style={{ display: "grid", justifyItems: "end", gap: 4 }}>
              <span className="pill pill-accent">
                <MIcons.dumbbell />
                {isRestDay
                  ? t("week.rest")
                  : tInterp("hoy.sets", { n: plannedSets })}
              </span>
              <a className="card-link" href={HASH.history}>
                {t("home.seeHistory")} <MIcons.arrowRight />
              </a>
            </div>
          </header>

          {/* ══ The day: the session, and how far into it you are ══════════ */}
          <ResumeRow
            plannedSets={plannedSets}
            doneSets={totalSetsToday}
            plannedMinutes={plannedMinutes}
            exerciseCount={rows.length}
            finished={finished !== null}
          />

          <div className="cols">
            <section className="card" data-testid="home-session">
              <div className="card-head">
                <span className="card-title" style={{ fontSize: 16 }}>
                  <MIcons.dumbbell />
                  {isRestDay ? t("week.rest") : t("hoy.today")}
                </span>
                {finished !== null ? (
                  <span className="badge badge-success">
                    <MIcons.circleCheck />
                    {t("hoy.complete")}
                  </span>
                ) : inProgress ? (
                  <span className="badge badge-accent">
                    {t("hoy.inProgress")}
                  </span>
                ) : null}
                <div className="spacer" />
                {inProgress && (
                  <button
                    type="button"
                    className="btn btn-sm tl-focusable"
                    onClick={() => {
                      if (finishSession()) navigate("summary");
                    }}
                  >
                    {t("session.finish")}
                  </button>
                )}
              </div>

              <div className="card-body" style={{ paddingTop: 0 }}>
                <p
                  className="tiny bold"
                  style={{
                    margin: "0 0 4px",
                    color: "var(--tl-accent)",
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                  }}
                >
                  {t("home.session.eyebrow")}
                </p>
                <h1
                  style={{ margin: 0, fontSize: 31, letterSpacing: "-0.9px" }}
                >
                  {title}
                </h1>

                {/*
                 * The two doors to today's work sit above the plan, not after
                 * it: the first useful action must be reachable without
                 * scrolling past six exercises (the owner's measured gate at
                 * 1440×900, 1280×720 and 390×844). Both open the same store's
                 * session — the quick view is the queue, ZEN is the logger.
                 */}
                {!isRestDay && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8,
                      marginTop: 12,
                    }}
                  >
                    <a
                      className="btn btn-primary btn-lg tl-focusable"
                      href={HASH.training}
                      data-testid="home-start"
                    >
                      <MIcons.play />
                      {inProgress ? t("home.hero.continue") : t("home.hero.cta")}
                    </a>
                    <a
                      className="btn btn-lg tl-focusable"
                      href={HASH.session}
                      data-testid="home-zen"
                    >
                      <MIcons.target />
                      {t("home.zen.open")}
                    </a>
                  </div>
                )}

                {!isRestDay && (
                  <div
                    className="row-wrap"
                    style={{
                      margin: "12px 0 10px",
                      color: "var(--tl-text-secondary)",
                      fontSize: 13,
                    }}
                  >
                    <span className="row" style={{ gap: 6 }}>
                      <MIcons.clock style={{ width: 16, height: 16 }} />
                      {tInterp("session.minutes", { n: plannedMinutes })}
                    </span>
                    <span className="muted">·</span>
                    <span className="row" style={{ gap: 6 }}>
                      <MIcons.bars style={{ width: 16, height: 16 }} />
                      {tInterp("stats.exercises", { n: rows.length })}
                    </span>
                    <span className="muted">·</span>
                    <span
                      className="row"
                      style={{ gap: 6 }}
                      title={families.map(familyLabel).join(" · ")}
                    >
                      <MIcons.target style={{ width: 16, height: 16 }} />
                      {shownFamilies.map(familyLabel).join(" · ")}
                      {hiddenFamilies > 0 && (
                        <span
                          className="muted"
                          style={{ whiteSpace: "nowrap", fontSize: 12 }}
                        >
                          {tInterp("hoy.familiesMore", { n: hiddenFamilies })}
                        </span>
                      )}
                    </span>
                  </div>
                )}

                {!isRestDay && plannedSets > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <div
                      className="tiny secondary"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 8,
                        marginBottom: 6,
                      }}
                    >
                      <span>
                        {tInterp("hoy.setsProgress", {
                          done: totalSetsToday,
                          total: plannedSets,
                        })}
                      </span>
                      <span className="mono">
                        {Math.round((totalSetsToday / plannedSets) * 100)}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={plannedSets}
                      aria-valuenow={Math.min(totalSetsToday, plannedSets)}
                      aria-label={t("home.progress.label")}
                      style={{
                        height: 8,
                        borderRadius: 999,
                        background: "var(--tl-surface-3)",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.min(100, (totalSetsToday / plannedSets) * 100)}%`,
                          height: "100%",
                          borderRadius: 999,
                          background: "var(--tl-accent)",
                        }}
                      />
                    </div>
                  </div>
                )}

                {gear.length > 0 && !isRestDay && (
                  <div style={{ marginTop: 18 }}>
                    <div
                      className="small bold secondary"
                      style={{ marginBottom: 8 }}
                    >
                      {t("hoy.gear")}
                    </div>
                    <div className="row-wrap">
                      {gear.map((item) => (
                        <span
                          key={item.capability}
                          className={`chip ${item.uses === 0 ? "chip-optional" : ""}`}
                        >
                          {capabilityIcon(item.capability)}
                          {item.label}
                          {item.uses === 0 && (
                            <small>{t("hoy.gearOptional")}</small>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {plan.fatigue && plan.fatigue.entries.length > 0 && (
                  <p className="tiny muted" style={{ margin: "12px 0 0" }}>
                    <strong>{t("recovery.title")}</strong>{" "}
                    {tInterp("recovery.line", {
                      families: plan.fatigue.entries
                        .map((entry) => familyLabel(entry.family))
                        .join(", "),
                      hours: Math.round(
                        Math.min(
                          ...plan.fatigue.entries.map(
                            (entry) => entry.hoursSince,
                          ),
                        ),
                      ),
                      window: plan.fatigue.windowHours,
                    })}{" "}
                    {t("recovery.hint")}
                  </p>
                )}

                {!isRestDay && (
                  <div
                    style={{
                      marginTop: 20,
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <h2 style={{ margin: 0, fontSize: 15 }}>
                      {t("hoy.sessionExercises")}
                    </h2>
                    <div className="spacer" />
                    <a className="card-link" href="#/sesion">
                      {t("hoy.logNew")} <MIcons.arrowRight />
                    </a>
                  </div>
                )}
              </div>

              {!isRestDay && (
                <div className="exlist">
                  {rows.map((row, index) => (
                    <SessionRow
                      key={row.exerciseId}
                      row={row}
                      index={index + 1}
                      done={doneByExercise.get(row.exerciseId) ?? 0}
                      isCurrent={row.exerciseId === currentId}
                    />
                  ))}
                </div>
              )}

              {isRestDay && plan.advisories.length > 0 && (
                <div className="card-pad" style={{ paddingTop: 0 }}>
                  <div className="warn-strip">
                    <MIcons.info />
                    <span>{formatAdvisory(plan.advisories[0]!)}</span>
                  </div>
                </div>
              )}
            </section>

            <GearCard inventory={settings.inventory} needed={gear} />
          </div>

          {/*
           * The three small surfaces of the approved Inicio. Every figure below
           * is derived from the log; an empty log draws an empty state, never a
           * demo number.
           */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
              gap: 14,
              alignItems: "start",
            }}
          >
            <RecordsCard records={records} />
            <EvolutionCard evolutions={evolutions} />
            <ActivityCard activity={activity} />
          </div>

          {/*
           * The close of the loop (2026-11-06): finishing from anywhere — ZEN,
           * Hoy or an agent — leaves a card with the numbers and a way into the
           * summary. It is a link, not a second set of readings.
           */}
          {finished !== null && (
            <a
              className="card card-pad row tl-focusable"
              href={HASH.summary}
              data-testid="summary-view"
              style={{ gap: 14 }}
            >
              <span
                className="rail-logo"
                style={{ width: 36, height: 36, borderRadius: 10 }}
                aria-hidden
              >
                <MIcons.circleCheck />
              </span>
              <span className="grow">
                <span className="bold" style={{ display: "block" }}>
                  {t("summary.title")}
                </span>
                <span className="small muted">
                  {completed
                    ? (() => {
                        const lang = getLanguage();
                        const sets = completed.workingSets;
                        const ex = completed.exercises.length;
                        const kg = Math.round(completed.volumeKg);
                        if (lang === "en") {
                          return `${sets} ${sets === 1 ? "set" : "sets"} · ${ex} ${ex === 1 ? "exercise" : "exercises"} · ${kg} kg`;
                        }
                        return `${sets} ${sets === 1 ? "serie" : "series"} · ${ex} ${ex === 1 ? "ejercicio" : "ejercicios"} · ${kg} kg`;
                      })()
                    : t("summary.view")}
                </span>
              </span>
              <MIcons.chevronRight style={{ color: "var(--tl-text-muted)" }} />
            </a>
          )}

          <ReadinessCard
            readiness={readiness}
            soreFamilies={soreFamilies}
            onReadiness={setReadinessAndPersist}
            onToggleSore={toggleSoreFamily}
          />

          <button
            type="button"
            className="btn btn-lg tl-focusable today-adjust"
            onClick={() => setAdjustOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={adjustOpen}
            data-testid="adjust-today"
          >
            <MIcons.settings />
            {t("hoy.adjust")}
            <span className="spacer" />
            <MIcons.chevronRight />
          </button>

          {adjustOpen && (
            <AdjustTodaySheet
              plan={plan}
              dayFocus={dayFocus}
              setDayFocus={setDayFocus}
              isRestDay={isRestDay}
              showLinkedNote={payload === null}
              onClose={closeAdjust}
              onAddExercise={() => {
                setAdjustOpen(false);
                setPickerOpen(true);
              }}
            />
          )}

          {pickerOpen && (
            <ExercisePicker
              title={t("hoy.addExercise")}
              inUse={rows.map((row) => row.exerciseId)}
              defaultOnlyGear={false}
              onClose={() => setPickerOpen(false)}
              onConfirm={(ids) => {
                const [id] = ids;
                if (id) addExerciseToToday(id);
                setPickerOpen(false);
              }}
            />
          )}
        </div>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   The approved Inicio's supporting surfaces — all read from the real log
   ══════════════════════════════════════════════════════════════════════════ */

/** Gear the owner declared, beside the subset this particular plan needs. */
function GearCard({
  inventory,
  needed,
}: {
  inventory: { label: string; capabilities: Capability[] }[];
  needed: GearItem[];
}) {
  return (
    <section className="card" data-testid="home-gear">
      <div className="card-head">
        <div>
          <p
            className="tiny bold"
            style={{
              margin: "0 0 4px",
              color: "var(--tl-accent)",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            {t("home.gear.eyebrow")}
          </p>
          <h2 className="card-title" style={{ fontSize: 16 }}>
            <MIcons.layers />
            {t("home.gear.title")}
          </h2>
        </div>
        <div className="spacer" />
        <span className="badge badge-success">
          {tInterp("home.gear.declared", { n: inventory.length })}
        </span>
      </div>
      <div className="card-body" style={{ paddingTop: 0 }}>
        {inventory.length === 0 ? (
          <p className="tiny muted" style={{ margin: 0 }}>
            {t("home.gear.none")}
          </p>
        ) : (
          <div className="row-wrap">
            {inventory.map((item) => (
              <span key={item.label} className="chip">
                <MIcons.dumbbell />
                {item.label}
              </span>
            ))}
          </div>
        )}
        {needed.length > 0 && (
          <p className="small secondary" style={{ margin: "12px 0 0" }}>
            {t("home.gear.needed")}:{" "}
            {needed.map((item) => item.label).join(", ")}
          </p>
        )}
        <p className="tiny muted" style={{ margin: "12px 0 6px" }}>
          {t("home.gear.dailyOpen")}
        </p>
        <a className="card-link" href={HASH.settings}>
          {t("home.manageGear")} <MIcons.arrowRight />
        </a>
      </div>
    </section>
  );
}

interface HomeRecord {
  id: string;
  name: string;
  value: number;
  unit: string;
}

function RecordsCard({ records }: { records: HomeRecord[] }) {
  return (
    <section className="card" data-testid="home-records">
      <div className="card-head">
        <h2 className="card-title" style={{ fontSize: 15 }}>
          <MIcons.chart />
          {t("home.records.title")}
        </h2>
      </div>
      <div className="card-body" style={{ paddingTop: 0 }}>
        {records.length === 0 ? (
          <p className="tiny muted" style={{ margin: "0 0 10px" }}>
            {t("home.records.empty")}
          </p>
        ) : (
          <div style={{ display: "grid", gap: 8, marginBottom: 10 }}>
            {records.map((record) => (
              <div className="row" key={record.id}>
                <span className="grow small ellipsis">{record.name}</span>
                <strong className="small mono">
                  {fmtNum(record.value)} {record.unit}
                </strong>
              </div>
            ))}
          </div>
        )}
        <a className="card-link" href={HASH.history}>
          {t("home.records.all")} <MIcons.arrowRight />
        </a>
      </div>
    </section>
  );
}

interface HomeEvolution {
  id: string;
  name: string;
  from: number;
  to: number;
  unit: WeightUnit;
  reps: number;
}

function EvolutionCard({ evolutions }: { evolutions: HomeEvolution[] }) {
  return (
    <section className="card" data-testid="home-evolution">
      <div className="card-head">
        <h2 className="card-title" style={{ fontSize: 15 }}>
          <MIcons.bars />
          {t("home.evolution.title")}
        </h2>
      </div>
      <div className="card-body" style={{ paddingTop: 0 }}>
        {evolutions.length === 0 ? (
          <p className="tiny muted" style={{ margin: "0 0 10px" }}>
            {t("home.evolution.empty")}
          </p>
        ) : (
          <div style={{ display: "grid", gap: 8, marginBottom: 10 }}>
            {evolutions.map((item) => (
              <p className="tiny secondary" key={item.id} style={{ margin: 0 }}>
                {tInterp("home.evolution.line", {
                  name: item.name,
                  from: fmtNum(item.from),
                  to: fmtNum(item.to),
                  unit: item.unit,
                  reps: item.reps,
                })}
              </p>
            ))}
          </div>
        )}
        <a className="card-link" href={HASH.progress}>
          {t("home.evolution.detail")} <MIcons.arrowRight />
        </a>
      </div>
    </section>
  );
}

interface ActivityDay {
  day: number;
  logged: boolean;
  today: boolean;
}

interface MonthActivity {
  label: string;
  total: number;
  days: (ActivityDay | null)[];
}

function ActivityCard({ activity }: { activity: MonthActivity }) {
  return (
    <section className="card" data-testid="home-activity">
      <div className="card-head">
        <h2 className="card-title" style={{ fontSize: 15 }}>
          <MIcons.calendar />
          {t("home.calendar.title")}
        </h2>
        <div className="spacer" />
        <span className="badge">{activity.label}</span>
      </div>
      <div className="card-body" style={{ paddingTop: 0 }}>
        {activity.total === 0 ? (
          <p className="tiny muted" style={{ margin: "0 0 10px" }}>
            {t("home.calendar.empty")}
          </p>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
              gap: 4,
              marginBottom: 10,
            }}
          >
            {activity.days.map((entry, index) =>
              entry === null ? (
                <span key={`blank-${index}`} aria-hidden />
              ) : (
                <span
                  key={entry.day}
                  title={entry.logged ? t("home.calendar.legend") : undefined}
                  aria-label={`${entry.day} · ${activity.label}${entry.logged ? ` · ${t("home.calendar.legend")}` : ""}`}
                  style={{
                    display: "grid",
                    placeItems: "center",
                    minHeight: 28,
                    borderRadius: 8,
                    border: entry.today
                      ? "1px solid var(--tl-accent)"
                      : entry.logged
                        ? "1px solid var(--tl-accent-border)"
                        : "1px solid transparent",
                    background: entry.logged
                      ? "var(--tl-accent-wash)"
                      : "var(--tl-surface-2)",
                    color: entry.logged
                      ? "var(--tl-accent-strong)"
                      : "var(--tl-text-muted)",
                    fontSize: 12,
                    fontWeight: entry.logged ? 700 : 500,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {entry.day}
                </span>
              ),
            )}
          </div>
        )}
        <a className="card-link" href={HASH.history}>
          {t("home.seeHistory")} <MIcons.arrowRight />
        </a>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   Session — the resume row and the plan's rows
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * One line that answers "where was I?".
 *
 * It prefers today's own session (the one open right now) and, when today has
 * nothing logged, falls back to the last day that had sets — the question a
 * logger exists to answer before you start. With no history at all it renders
 * nothing, because the row would have nothing true to say.
 */
function ResumeRow({
  plannedSets,
  doneSets,
  plannedMinutes,
  exerciseCount,
  finished,
}: {
  plannedSets: number;
  doneSets: number;
  plannedMinutes: number;
  exerciseCount: number;
  finished: boolean;
}) {
  const { sets } = useStore();
  const lang = getLanguage();

  const previous = useMemo(() => {
    if (doneSets > 0) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const working = workingSets(sets).filter(
      (set) =>
        new Date(`${localDayKey(set.timestamp)}T00:00:00`).getTime() <
        today.getTime(),
    );
    const day = working
      .map((set) => localDayKey(set.timestamp))
      .sort()
      .at(-1);
    if (!day) return null;
    const ofDay = working.filter((set) => localDayKey(set.timestamp) === day);
    // The span between the day's first and last set. A log imported from a
    // date-only sheet collapses to ~0, and printing "1 min" there would be a
    // made-up duration: below `MINUTES_TRUSTWORTHY` the row simply says how
    // many sets there were.
    const spanMin = Math.round(
      (new Date(ofDay[ofDay.length - 1]!.timestamp).getTime() -
        new Date(ofDay[0]!.timestamp).getTime()) /
        60000,
    );
    return {
      day,
      sets: ofDay.length,
      minutes: spanMin >= MINUTES_TRUSTWORTHY ? spanMin : null,
      names: [...new Set(ofDay.map((set) => set.exerciseId))]
        .slice(0, 2)
        .map((id) => exerciseName(id, lang)),
    };
  }, [sets, doneSets, lang]);

  if (doneSets === 0 && !previous) return null;

  const inProgress = doneSets > 0 && !finished;
  const headline = inProgress
    ? t("hoy.stripResume")
    : finished
      ? t("hoy.stripDone")
      : tInterp("hoy.stripPrevious", { n: daysAgo(previous!.day) });
  const detail =
    doneSets > 0
      ? tInterp("hoy.stripToday", {
          done: doneSets,
          total: Math.max(plannedSets, doneSets),
          exercises: exerciseCount,
          min: plannedMinutes,
        })
      : tInterp(
          previous!.minutes === null ? "hoy.stripLastShort" : "hoy.stripLast",
          {
            names: previous!.names.join(" · "),
            sets: previous!.sets,
            min: previous!.minutes ?? 0,
          },
        );

  return (
    <a
      className="card card-pad row tl-focusable"
      style={{ gap: 14 }}
      href={inProgress || finished ? "#/sesion" : "#/progreso"}
    >
      <span
        className="rail-logo"
        style={{ width: 36, height: 36, borderRadius: 10 }}
        aria-hidden
      >
        {inProgress ? <MIcons.refresh /> : <MIcons.clock />}
      </span>
      <span className="grow">
        <span className="bold" style={{ display: "block" }}>
          {headline}
        </span>
        <span className="small muted">{detail}</span>
      </span>
      <MIcons.chevronRight style={{ color: "var(--tl-text-muted)" }} />
    </a>
  );
}

/** One line of the session: what it is, what it costs, and whether it is done. */
function SessionRow({
  row,
  index,
  done,
  isCurrent,
}: {
  row: PlannedRow;
  index: number;
  done: number;
  isCurrent: boolean;
}) {
  const complete = done >= row.sets;
  return (
    <a
      className={`exrow tl-focusable ${isCurrent ? "is-current" : ""}`}
      href="#/sesion"
      title={t("hoy.logNew")}
    >
      <div className={`exrow-idx ${complete ? "exrow-done" : ""}`}>
        {complete ? <MIcons.check /> : index}
      </div>
      <div className="exrow-thumb">
        <ExerciseThumb exerciseId={row.exerciseId} size={40} />
      </div>
      <div className="grow">
        <div className="exrow-name">
          {exerciseName(row.exerciseId, getLanguage())}
        </div>
        <div className="exrow-sub">
          {row.families.map(familyLabel).join(" · ")}
        </div>
      </div>
      <div className="exrow-cell">
        <b>{tInterp("hoy.sets", { n: row.sets })}</b>
        <span>
          {done}/{row.sets}
        </span>
      </div>
      <div className="exrow-cell">
        <b>
          {row.repsMin}–{row.repsMax} {t("hoy.reps")}
        </b>
        <span>RIR {row.rir}</span>
      </div>
      <div className="exrow-cell is-rest">
        <b>{t("hoy.rest")}</b>
        <span>{row.restSec} s</span>
      </div>
      <div className="exrow-go">
        <MIcons.chevronRight />
      </div>
    </a>
  );
}

/**
 * "Enfoque de hoy": the user asking for a focused day.
 *
 * The automatic plan balances the whole body across the week, which is right
 * most days — but a plan of abdominal work needs days that say "hoy toca
 * abdomen", and there was no way to ask for one. The engine already supports it
 * (`focusFamilies` in `buildSession`); the presets live in `lib/day-focus.ts`
 * because the MCP action `set_day_focus` validates against the same table, so
 * the chips and the agents share one vocabulary.
 */
function DayFocusBar({
  value,
  onChange,
}: {
  value: MuscleFamily[];
  onChange: (families: MuscleFamily[]) => void;
}) {
  // Compared by set, not by reference: the store may hand back a new array.
  // `null` means a bespoke combination (an agent's `set_day_focus` can send any
  // families), which is neither `auto` nor one of our five presets.
  const activeKey = focusKeyOf(value);
  const bespoke = activeKey === null && value.length > 0;
  const activeStyle = {
    borderColor: "var(--tl-accent-border)",
    background: "var(--tl-accent-wash)",
    color: "var(--tl-accent-strong)",
  } as const;
  return (
    <div className="row-wrap" style={{ gap: 8 }}>
      <span
        className="tiny"
        style={{ textTransform: "uppercase", letterSpacing: "0.04em" }}
      >
        {t("home.focus.label")}
      </span>
      <div className="row-wrap" style={{ gap: 6 }}>
        {DAY_FOCUS_PRESETS.map((option) => (
          <button
            key={option.key}
            type="button"
            className="chip tl-focusable"
            style={activeKey === option.key ? activeStyle : undefined}
            aria-pressed={activeKey === option.key}
            onClick={() => onChange(option.families)}
          >
            {t(option.label)}
          </button>
        ))}
        {/*
         * A focus the five chips cannot name. It is shown, not hidden: the plan
         * is genuinely focused, and *Automático* pressing itself over it was a
         * lie about what the planner was doing. One tap clears it back to auto.
         */}
        {bespoke && (
          <button
            type="button"
            className="chip tl-focusable"
            style={activeStyle}
            aria-pressed
            title={`${t("home.focus.customHint")}: ${value
              .map(familyLabel)
              .join(" · ")}`}
            onClick={() => onChange([])}
          >
            {tInterp("home.focus.custom", { n: value.length })}
            <MIcons.x />
          </button>
        )}
      </div>
    </div>
  );
}

/** The plan's own notes: advisories, collapsible so a quiet day stays quiet. */
function PlanNotes({ plan }: { plan: TodayPlan }) {
  const [open, setOpen] = useState(false);
  if (plan.advisories.length === 0) return null;
  const shown = open ? plan.advisories : plan.advisories.slice(0, 1);
  return (
    <div className="stack" style={{ gap: 8 }}>
      {shown.map((advisory, i) => (
        <div key={i} className="warn-strip">
          <MIcons.alert />
          <span>{formatAdvisory(advisory)}</span>
        </div>
      ))}
      {plan.advisories.length > 1 && (
        <button
          type="button"
          className="tl-focusable tiny"
          style={{
            alignSelf: "flex-start",
            fontWeight: 600,
            color: "var(--tl-text-muted)",
          }}
          onClick={() => setOpen((value) => !value)}
        >
          {open
            ? t("hoy.hideNotes")
            : tInterp("hoy.moreNotes", { n: plan.advisories.length - 1 })}
        </button>
      )}
    </div>
  );
}

/**
 * "Estado de hoy" — the self-report that steers today's volume, rest and
 * exercise choice (and never the plan).
 *
 * The control is the mockup's own stepper (`.field` / `.stepper` /
 * `.stepper-btn`, from `03-sesion.html`) rather than the old primitive: the
 * approved design already has a way to enter a small number with a thumb, and
 * reusing it is what keeps this screen free of a second visual language.
 */
function ReadinessCard({
  readiness,
  soreFamilies,
  onReadiness,
  onToggleSore,
}: {
  readiness: { energy: number; motivation: number; soreness: number };
  soreFamilies: MuscleFamily[];
  onReadiness: (next: {
    energy: number;
    motivation: number;
    soreness: number;
  }) => void;
  onToggleSore: (family: MuscleFamily) => void;
}) {
  const step = (key: "energy" | "motivation" | "soreness", delta: number) => {
    const next = clamp(readiness[key] + delta, 1, 5);
    if (next !== readiness[key]) onReadiness({ ...readiness, [key]: next });
  };
  const set = (key: "energy" | "motivation" | "soreness", raw: string) => {
    const parsed = parseNumberInput(raw);
    if (parsed === null) return;
    const next = clamp(Math.round(parsed), 1, 5);
    if (next !== readiness[key]) onReadiness({ ...readiness, [key]: next });
  };

  return (
    <details className="card" open data-testid="readiness-card">
      <summary className="card-head" style={{ cursor: "pointer" }}>
        <MIcons.activity
          style={{ color: "var(--tl-accent)", width: 16, height: 16 }}
        />
        <h2 className="card-title">{t("readiness.titleShort")}</h2>
        <div className="spacer" />
        <span
          className="badge badge-plain"
          title={tInterp("readiness.badge", {
            e: readiness.energy,
            m: readiness.motivation,
            s: readiness.soreness,
          })}
        >
          {readiness.energy}/{readiness.motivation}/{readiness.soreness}
        </span>
      </summary>
      <div className="card-body" style={{ paddingTop: 0 }}>
        <p className="tiny muted" style={{ margin: "0 0 10px" }}>
          {t("readiness.hint")}
        </p>
        <div className="stepper-row">
          <ReadinessStepper
            label={t("readiness.energy")}
            value={readiness.energy}
            onStep={(delta) => step("energy", delta)}
            onInput={(raw) => set("energy", raw)}
          />
          <ReadinessStepper
            label={t("readiness.motivation")}
            value={readiness.motivation}
            onStep={(delta) => step("motivation", delta)}
            onInput={(raw) => set("motivation", raw)}
          />
          <ReadinessStepper
            label={t("readiness.soreness")}
            value={readiness.soreness}
            onStep={(delta) => step("soreness", delta)}
            onInput={(raw) => set("soreness", raw)}
          />
        </div>
        <p className="small bold secondary" style={{ margin: "14px 0 8px" }}>
          {t("readiness.soreFamilies")}
        </p>
        <div className="row-wrap" style={{ gap: 6 }}>
          {SORE_FAMILIES.map((family) => {
            const on = soreFamilies.includes(family);
            return (
              <button
                key={family}
                type="button"
                className="chip tl-focusable"
                aria-pressed={on}
                onClick={() => onToggleSore(family)}
              >
                <span className={`checkbox ${on ? "is-on" : ""}`} aria-hidden>
                  <MIcons.check />
                </span>
                {familyLabel(family)}
              </button>
            );
          })}
        </div>
      </div>
    </details>
  );
}

/**
 * The one secondary door on Hoy: adjust today's plan without turning the
 * screen into a menu. It is a real bottom sheet (Escape, focus trap, backdrop),
 * and it deliberately owns every action that used to sit loose under the plan.
 */
function AdjustTodaySheet({
  plan,
  dayFocus,
  setDayFocus,
  isRestDay,
  showLinkedNote,
  onClose,
  onAddExercise,
}: {
  plan: TodayPlan;
  dayFocus: MuscleFamily[];
  setDayFocus: (families: MuscleFamily[]) => void;
  isRestDay: boolean;
  showLinkedNote: boolean;
  onClose: () => void;
  onAddExercise: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panel.current) return;
      const focusable = Array.from(
        panel.current.querySelectorAll<HTMLElement>("a[href], button"),
      ).filter((element) => !element.hasAttribute("disabled"));
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus();
    };
  }, [onClose]);

  return (
    <div
      className="mobile-sheet-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        className="mobile-sheet today-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t("hoy.adjust")}
        data-testid="adjust-today-sheet"
      >
        <div className="mobile-sheet-head">
          <span className="card-title" style={{ fontSize: 16 }}>
            <MIcons.settings />
            {t("hoy.adjust")}
          </span>
          <button
            ref={closeButton}
            type="button"
            className="icon-btn tl-focusable"
            aria-label={t("common.close")}
            onClick={onClose}
          >
            <MIcons.x />
          </button>
        </div>

        <div className="today-sheet-body">
          {!isRestDay && (
            <DayFocusBar value={dayFocus} onChange={setDayFocus} />
          )}

          {!isRestDay && (
            <div className="today-sheet-actions">
              <button
                type="button"
                className="btn tl-focusable"
                data-testid="adjust-add"
                onClick={onAddExercise}
              >
                <MIcons.plus />
                {t("hoy.addExercise")}
                <span className="spacer" />
                <MIcons.chevronRight />
              </button>
              <button
                type="button"
                className="btn tl-focusable"
                data-testid="adjust-routine"
                onClick={() => {
                  onClose();
                  navigate("week");
                }}
              >
                <MIcons.list />
                {t("hoy.fromRoutine")}
                <span className="spacer" />
                <MIcons.chevronRight />
              </button>
              <a
                className="btn tl-focusable"
                href="#/coach"
                data-testid="adjust-coach"
                onClick={onClose}
              >
                <MIcons.bot />
                {t("hoy.coachOpen")}
                <span className="spacer" />
                <MIcons.chevronRight />
              </a>
            </div>
          )}

          <PlanNotes plan={plan} />

          {showLinkedNote && (
            <p className="tiny muted" style={{ margin: 0 }}>
              {t("home.hero.linked")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** One value of the day's self-report, in the mockup's stepper markup. */
function ReadinessStepper({
  label,
  value,
  onStep,
  onInput,
}: {
  label: string;
  value: number;
  onStep: (delta: number) => void;
  onInput: (raw: string) => void;
}) {
  return (
    <div className="field">
      <div className="field-label">{label}</div>
      <div className="stepper">
        <button
          type="button"
          className="stepper-btn tl-focusable"
          aria-label={`${label} −1`}
          onClick={() => onStep(-1)}
        >
          <MIcons.minus />
        </button>
        <input
          className="stepper-input"
          inputMode="numeric"
          value={String(value)}
          aria-label={label}
          onChange={(event) => onInput(event.target.value)}
        />
        <button
          type="button"
          className="stepper-btn tl-focusable"
          aria-label={`${label} +1`}
          onClick={() => onStep(1)}
        >
          <MIcons.plus />
        </button>
      </div>
      <div className="stepper-unit">1 – 5</div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   Derivation
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * The session's title: the families that carry the day ("Piernas + Trapecios"),
 * never more than three — a title that lists six muscles is a paragraph.
 *
 * Counted by the *primary* family of each row, so a squat that also loads the
 * core still titles the day "Piernas".
 */
function sessionTitle(rows: PlannedRow[]): string {
  const counts = new Map<MuscleFamily, number>();
  for (const row of rows) {
    const primary = row.families[0];
    if (!primary) continue;
    counts.set(primary, (counts.get(primary) ?? 0) + 1);
  }
  const ranked = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    // Family labels are written lowercase for use mid-sentence ("isquios ·
    // glúteos"); a title is not a sentence.
    .map(([family]) => capitalise(familyLabel(family)));
  if (ranked.length === 0) return t("home.restDay");
  return ranked.join(" + ");
}

/** Every family today's rows touch, first appearance first. */
function uniqueFamilies(rows: PlannedRow[]): MuscleFamily[] {
  const seen: MuscleFamily[] = [];
  for (const row of rows) {
    for (const family of row.families) {
      if (!seen.includes(family)) seen.push(family);
    }
  }
  return seen;
}

/** First letter up, rest untouched — "isquios" → "Isquios". */
function capitalise(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

interface GearItem {
  capability: Capability;
  label: string;
  /** How many of today's exercises actually need it (0 = nice to have). */
  uses: number;
}

/**
 * What today's session needs the user to own.
 *
 * Derived from the catalogue's own `requires` (a list of capability groups: one
 * of each group is enough) intersected with the declared inventory, so the list
 * can never drift from what the planner actually checked. Anything the session
 * does not strictly need stays in the list with a count of zero and reads as
 * optional, because "you own it and it would help" is worth knowing at the rack.
 */
function gearFor(
  rows: PlannedRow[],
  inventory: { capabilities: Capability[]; label: string }[],
): GearItem[] {
  const uses = new Map<Capability, number>();
  for (const row of rows) {
    for (const group of getTraits(row.exerciseId).requires) {
      // The group is satisfied by any of its capabilities; credit the first one
      // the user owns, which is the one they would actually reach for.
      const owned = group.find((cap) =>
        inventory.some((item) => item.capabilities.includes(cap)),
      );
      if (owned) uses.set(owned, (uses.get(owned) ?? 0) + 1);
    }
  }
  return [...uses.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([capability, count]) => ({
      capability,
      label:
        inventory.find((item) => item.capabilities.includes(capability))
          ?.label ?? capabilityLabel(capability),
      uses: count,
    }));
}

/** Fallback label for a capability no inventory row carries. */
function capabilityLabel(capability: Capability): string {
  const KEY: Record<string, { en: string; es: string }> = {
    barbell: { en: "Barbell", es: "Barra" },
    dumbbell: { en: "Dumbbells", es: "Mancuernas" },
    bench: { en: "Bench", es: "Banco" },
    rack: { en: "Rack", es: "Rack" },
    pullup_bar: { en: "Pull-up bar", es: "Barra de dominadas" },
    dip_bars: { en: "Dip bars", es: "Paralelas" },
    cable: { en: "Cable", es: "Polea" },
    machines: { en: "Machine", es: "Máquina" },
    bands: { en: "Bands", es: "Bandas" },
    kettlebell: { en: "Kettlebell", es: "Pesa rusa" },
    mat: { en: "Mat", es: "Esterilla" },
    box: { en: "Box", es: "Cajón" },
    ab_wheel: { en: "Ab wheel", es: "Rueda abdominal" },
    rings: { en: "Rings", es: "Anillas" },
    strap: { en: "Straps", es: "Correas" },
  };
  const entry = KEY[capability];
  if (!entry) return capability;
  return getLanguage() === "es" ? entry.es : entry.en;
}

/**
 * The mockup's gear chips carry a glyph, and the page groups them by kind: the
 * loose weights get the dumbbell, the things you set up get the layers, and the
 * soft kit gets the wind. Kept as the page draws it so a rack does not read like
 * a pair of dumbbells.
 */
function capabilityIcon(capability: Capability): ReactNode {
  if (capability === "bands" || capability === "mat") {
    return <MIcons.wind />;
  }
  if (
    capability === "machines" ||
    capability === "rack" ||
    capability === "bench" ||
    capability === "box"
  ) {
    return <MIcons.layers />;
  }
  return <MIcons.dumbbell />;
}

/* ── Real-data views for the three small cards ────────────────────────── */

function fmtNum(value: number): string {
  return value.toLocaleString(getLanguage() === "es" ? "es-ES" : "en-GB", {
    maximumFractionDigits: 1,
  });
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Best mark per exercise, from working sets only — never from a demo payload. */
function homeRecords(sets: TLSet[]): HomeRecord[] {
  const marks = marksByExercise(workingSets(sets));
  const lang = getLanguage();
  const out: HomeRecord[] = [];
  for (const [id, mark] of marks) {
    let value = mark.bestWeightKg;
    let unit = t("hoy.kg");
    if (value === null) {
      value = mark.bestReps;
      unit = t("hoy.reps");
    }
    if (value === null) {
      value = mark.bestHoldSec;
      unit = "s";
    }
    if (value !== null) {
      out.push({
        id,
        name: exerciseName(id, lang),
        value: round1(value),
        unit,
      });
    }
  }
  return out.sort((a, b) => b.value - a.value).slice(0, 3);
}

/** Recent load changes at equal reps; matches the comparison in Progress. */
function homeEvolutions(sets: TLSet[], unit: WeightUnit): HomeEvolution[] {
  const byExercise = new Map<string, TLSet[]>();
  const now = new Date();
  const fromDay = new Date(now);
  fromDay.setDate(fromDay.getDate() - 29);
  const lower = localDayKey(fromDay);
  const upper = localDayKey(now);
  for (const set of workingSets(sets)) {
    const day = localDayKey(set.timestamp);
    if (day < lower || day > upper) continue;
    const list = byExercise.get(set.exerciseId) ?? [];
    list.push(set);
    byExercise.set(set.exerciseId, list);
  }

  const candidates: (HomeEvolution & { date: string })[] = [];
  for (const [id, list] of byExercise) {
    const groups = new Map<number, HistoryDay[]>();
    for (const day of exerciseHistory(list, id).days) {
      if (day.bestWeightKg === null || day.bestReps === null) continue;
      const group = groups.get(day.bestReps) ?? [];
      group.push(day);
      groups.set(day.bestReps, group);
    }
    const best = [...groups].sort(([repsA, a], [repsB, b]) =>
      b.length - a.length || repsA - repsB,
    )[0];
    if (!best || best[1].length < 2) continue;
    const [reps, days] = best;
    days.sort((a, b) => a.date.localeCompare(b.date));
    const first = days[0]!;
    const last = days[days.length - 1]!;
    const from = round1(fromKg(first.bestWeightKg!, unit));
    const to = round1(fromKg(last.bestWeightKg!, unit));
    if (from === to) continue;
    candidates.push({ id, name: exerciseName(id, getLanguage()), from, to, unit, reps, date: last.date });
  }

  return candidates
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .slice(0, 2);
}

/** The current month, with a mark on every day that has working sets. */
function monthActivity(sets: TLSet[]): MonthActivity {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const logged = new Set(
    workingSets(sets)
      .map((set) => localDayKey(set.timestamp))
      .filter((day) => day.startsWith(prefix)),
  );
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const days: (ActivityDay | null)[] = Array.from(
    { length: offset },
    () => null,
  );
  for (let day = 1; day <= count; day += 1) {
    days.push({
      day,
      logged: logged.has(`${prefix}-${String(day).padStart(2, "0")}`),
      today: day === now.getDate(),
    });
  }
  return {
    label: now.toLocaleDateString(getLanguage() === "es" ? "es-ES" : "en-GB", {
      month: "long",
      year: "numeric",
    }),
    total: logged.size,
    days,
  };
}

function daysAgo(day: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round(
    (today.getTime() - new Date(`${day}T00:00:00`).getTime()) / DAY_MS,
  );
}

/** `mié, 14 oct` — the date pill's label, in the user's language. */
function todayLabel(): string {
  return new Date().toLocaleDateString(
    getLanguage() === "es" ? "es-ES" : "en-GB",
    { weekday: "short", day: "numeric", month: "short" },
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

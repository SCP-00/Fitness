/**
 * U3 — activity with three explicit states.
 *
 * A day with working sets is trained; a day the owner marked as rest in his
 * own week is planned rest; every other day is simply a day without a record.
 * The distinction matters: an empty day is not automatically a rest day, and
 * a planned rest day with a logged set is still a trained day.
 *
 * @module features/stats/ProgressActivityCard
 */

import type { WeekDayOverride } from "../../lib/types";
import type { DayBucket } from "./derive";

type ActivityState = "trained" | "rest" | "missing";

const STATE_LABEL: Record<ActivityState, string> = {
  trained: "Entrenado",
  rest: "Descanso previsto",
  missing: "Sin registro",
};

const STATE_TONE: Record<ActivityState, string> = {
  trained: "var(--tl-accent)",
  rest: "var(--tl-warning)",
  missing: "var(--tl-border)",
};

function stateOf(
  bucket: DayBucket,
  weekOverrides: Record<number, WeekDayOverride> | undefined,
): ActivityState {
  if (bucket.sets > 0) return "trained";
  if (weekOverrides?.[bucket.weekIndex]?.kind === "rest") return "rest";
  return "missing";
}

export function ProgressActivityCard({
  buckets,
  weekOverrides,
}: {
  buckets: DayBucket[];
  weekOverrides?: Record<number, WeekDayOverride>;
}) {
  const peak = Math.max(1, ...buckets.map((bucket) => bucket.sets));
  const states = buckets.map((bucket) => stateOf(bucket, weekOverrides));
  const hasRecords = buckets.some((bucket) => bucket.sets > 0);

  return (
    <section className="card" aria-labelledby="u3-activity-title">
      <div className="card-head">
        <div className="min-w-0">
          <h2 id="u3-activity-title">Actividad</h2>
          <span className="tabular-nums">
            {buckets[0]?.date} → {buckets[buckets.length - 1]?.date}
          </span>
        </div>
      </div>
      <div className="card-body">
        {!hasRecords && (
          <p
            data-testid="u3-activity-empty"
            className="text-sm text-[var(--tl-text-muted)] mb-3"
          >
            Sin registros de series en este periodo.
          </p>
        )}
        <div className="tl-chart tl-activity-chart" aria-hidden>
          {buckets.map((bucket, index) => {
            const state = states[index];
            return (
              <span
                key={bucket.date}
                className={bucket.sets > 0 ? "is-live" : "is-empty"}
                style={{
                  height: `${Math.max(4, (bucket.sets / peak) * 100)}%`,
                  ...(state === "rest"
                    ? { background: STATE_TONE.rest }
                    : {}),
                }}
              />
            );
          })}
        </div>
        <ul className="sr-only" data-testid="u3-activity-list">
          {buckets.map((bucket, index) => (
            <li key={bucket.date}>
              {bucket.date}: {STATE_LABEL[states[index]!]} · {bucket.sets} series
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3 mt-3 text-[12px] text-[var(--tl-text-secondary)]">
          {(Object.keys(STATE_LABEL) as ActivityState[]).map((state) => (
            <span key={state} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ background: STATE_TONE[state] }}
                aria-hidden
              />
              {STATE_LABEL[state]}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

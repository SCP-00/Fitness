import type { State } from "../model.js";

type Session = State["history"][number];
type Row = Session["sets"][number];
type Visit = { day: number; rows: Row[] };
type Point = { day: number; reps: number; session: Session };
export type Mark = {
  id: string;
  grams: number;
  points: Point[];
  best: Point;
  previous: number;
  flat: boolean;
};

function localDay(ms: number) {
  const d = new Date(ms);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
}

// A descriptive flag only. Never skip an inconvenient visit to complete a run.
function steady(visits: Visit[], today: number) {
  const recent = visits.slice(-4);
  if (
    recent.length !== 4 ||
    today - recent[3].day > 14 ||
    recent[3].day - recent[0].day < 14
  )
    return false;
  const first = recent[0].rows;
  if (first.length < 2) return false;
  return recent.every(({ day, rows }, i) => {
    const gap = i ? day - recent[i - 1].day : 1;
    return (
      gap > 0 &&
      gap <= 14 &&
      rows.length === first.length &&
      rows.every((r, j) => {
        if (
          r.target !== rows.length ||
          r.grams !== first[0].grams ||
          r.reps !== first[j].reps ||
          r.rir == null ||
          !Number.isInteger(r.rir) ||
          r.rir < 0 ||
          r.rir > 5 ||
          r.rir !== first[j].rir
        )
          return false;
        if (!j) return true;
        const pause = r.restSeconds;
        return (
          pause != null &&
          Number.isInteger(pause) &&
          pause > 0 &&
          pause <= 7200 &&
          recent.every(
            (v) => Math.abs((v.rows[j]?.restSeconds ?? NaN) - pause) <= 15,
          )
        );
      })
    );
  });
}

export function marks(history: Session[], location: string, now = Date.now()) {
  const groups = new Map<string, Mark>();
  const visits = new Map<string, Visit[]>();
  const sorted = history
    .filter((s) => s.location === location && Date.parse(s.at) <= now)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const session of sorted) {
    const day = localDay(Date.parse(session.at));
    const byId = new Map<string, Row[]>();
    for (const row of session.sets) {
      if (row.warm) continue;
      const { id, grams, reps } = row;
      if (!byId.has(id)) byId.set(id, []);
      byId.get(id)!.push(row);
      if (
        !Number.isInteger(grams) ||
        grams < 0 ||
        grams > 1000000 ||
        !Number.isInteger(reps) ||
        reps < 1 ||
        reps > 999
      )
        continue;
      const key = JSON.stringify([id, grams]);
      const point = { day, reps, session };
      const group: Mark = groups.get(key) ?? {
        id,
        grams,
        points: [],
        best: point,
        previous: 0,
        flat: false,
      };
      const last = group.points.at(-1);
      if (last?.day !== day) {
        group.previous = last ? group.best.reps : 0;
        group.points.push(point);
      } else if (reps > last.reps)
        group.points[group.points.length - 1] = point;
      if (reps > group.best.reps) group.best = point;
      groups.set(key, group);
    }
    for (const [id, rows] of byId) {
      if (!visits.has(id)) visits.set(id, []);
      visits.get(id)!.push({ day, rows });
    }
  }
  for (const group of groups.values()) {
    const series = visits.get(group.id)!;
    group.flat =
      series.at(-1)!.rows[0].grams === group.grams &&
      steady(series, localDay(now));
  }
  return [...groups.values()].sort(
    (a, b) => b.points.at(-1)!.day - a.points.at(-1)!.day,
  );
}

export function isRecord(mark: Mark) {
  return mark.previous > 0 && mark.points.at(-1)!.reps > mark.previous;
}

// Compare each candidate only with days that had not yet happened at its cutoff.
// Inputs are first work sets for one location, already limited to 12 weeks.
type Work = {
  id: string;
  grams: number;
  reps: number;
  warm?: boolean;
  unloading?: boolean;
  limiter?: string;
};
type Observation = { day: string; at: string; first: Work };

export function usableReference(row: Work) {
  return !row.warm && !row.unloading && Number.isInteger(row.reps) && row.reps > 0 &&
    row.reps <= 999 && (!row.limiter || row.limiter === "target");
}

function median(values: number[]) {
  const sorted = values.slice().sort((a,b)=>a-b);
  const n = sorted.length;
  return (sorted[(n-1)>>1] + sorted[n>>1]) / 2;
}

export function forecast(history: Observation[], id: string, grams: number, at: string) {
  const before = Date.parse(at);
  const today = new Date(before).toDateString();
  const latest = new Map<string, Observation>();
  for (const o of history) {
    if (o.first.id !== id || o.first.grams !== grams || o.day === today ||
        !(Date.parse(o.at) < before)) continue;
    const previous = latest.get(o.day);
    if (!previous || Date.parse(previous.at) < Date.parse(o.at)) latest.set(o.day,o);
  }
  const reps = [...latest.values()].filter(o=>usableReference(o.first))
    .sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).slice(-16).map(o=>o.first.reps);
  if (reps.length < 3) return null;
  // Up to eight rolling tests. Never use the session being predicted.
  let medianError=0, lastError=0, wins=0, tests=0;
  for (let i=Math.max(3,reps.length-8);i<reps.length;i++) {
    const err=Math.abs(median(reps.slice(Math.max(0,i-8),i))-reps[i]);
    const other=Math.abs(reps[i-1]-reps[i]);
    medianError+=err;
    lastError+=other;
    wins+=Number(other<err);
    tests++;
  }
  // Conservative product rule. One outlier cannot switch the reference.
  const useLast=tests>=4 && wins*3>=tests*2 && medianError-lastError>=tests*.5;
  const sample=reps.slice(-8);
  return {
    mid:useLast ? sample[sample.length-1] : median(sample),
    n:sample.length, min:Math.min(...sample), max:Math.max(...sample),
    useLast, tests, medianError:tests ? medianError/tests : null,
    lastError:tests ? lastError/tests : null,
  };
}

//! Local longitudinal controller. Thresholds are product heuristics, not a diagnosis.
use super::{CATALOG, Energy, Goal, Plan, Request, Set, Slot, roles};
use serde::Serialize;
use std::collections::BTreeSet;

#[derive(Debug, Serialize)]
pub(super) struct Decision {
    action: &'static str,
    why: &'static str,
    base: u8,
    weekly: u32,
    cap: u32,
    samples: Vec<Observation>,
    comparison: Option<[u32; 3]>,
}
#[derive(Debug, Serialize)]
struct Observation {
    days: u32,
    reps: u32,
    sets: u8,
    reserve: Vec<u8>,
    load: u32,
}
fn window(req: &Request, s: &Slot) -> (Vec<Observation>, &'static str, Option<u8>, bool) {
    let mut samples = Vec::<Observation>::new();
    let mut reason = "few";
    let mut previous = None;
    let mut low_readiness = false;
    let mut seen = BTreeSet::new();
    let mut trial = None;
    for day in req
        .history
        .iter()
        .filter(|h| h.days <= 28 && h.location == req.location)
    {
        let rows: Vec<&Set> = day
            .sets
            .iter()
            .filter(|r| r.id == s.exercise.id && !r.warm)
            .collect();
        if rows.is_empty() {
            continue;
        }
        if !seen.insert(day.days) {
            samples.clear();
            reason = "duplicate";
            break;
        }
        if samples.len() == 3 {
            break;
        }
        if previous.is_some_and(|d| day.days > d + 14) {
            reason = "break";
            break;
        }
        previous = Some(day.days);
        let load = rows[0].grams;
        if rows.iter().any(|r| r.grams != load) || !s.options.contains(&load) {
            reason = "load";
            break;
        }
        let Some(reserve) = rows.iter().map(|r| r.rir).collect::<Option<Vec<_>>>() else {
            reason = "rir";
            break;
        };
        if rows.len() > 5 || rows.iter().any(|r| usize::from(r.target) != rows.len()) {
            reason = "incomplete";
            break;
        }
        if samples.is_empty() {
            trial = rows[0].trial_base.filter(|&base| {
                base > 0
                    && usize::from(base) + 1 == rows.len()
                    && rows.iter().all(|r| r.trial_base == Some(base))
            });
            low_readiness = rows.iter().any(|r| {
                r.readiness.as_ref().is_some_and(|ratings| {
                    roles()[s.exercise.id][0]
                        .split_whitespace()
                        .any(|z| ratings.get(z) == Some(&1))
                })
            });
        }
        if samples
            .first()
            .is_some_and(|x| x.load != load || x.sets as usize != rows.len())
        {
            reason = "different";
            break;
        }
        samples.push(Observation {
            days: day.days,
            reps: rows.iter().map(|r| u32::from(r.reps)).sum(),
            sets: rows.len() as u8,
            reserve,
            load,
        });
    }
    (samples, reason, trial, low_readiness)
}
fn assess(req: &Request, s: &Slot, weekly: u32) -> Decision {
    let (samples, reason, trial, low) = window(req, s);
    let cap = u32::from(req.limits.get(s.exercise.group).copied().unwrap_or(10)).min(10);
    let mut d = Decision {
        action: "keep",
        why: reason,
        base: s.sets,
        weekly,
        cap,
        samples,
        comparison: None,
    };
    let Some(last) = d.samples.first() else {
        return d;
    };
    if last.days > 14 {
        d.why = "break";
        return d;
    }
    let pending = req
        .history
        .iter()
        .filter(|h| h.days == last.days && h.location == req.location)
        .flat_map(|h| &h.sets)
        .any(|r| r.id == s.exercise.id && r.unloading);
    if pending {
        let recovered = !low
            && !req.history.iter().any(|h| h.days == last.days && h.location == req.location
                && h.sets.iter().any(|r| r.id == s.exercise.id && !r.warm && r.constrained()))
            && last.reserve.iter().all(|&r| r >= 2)
            && req.energy == Energy::Ready
            && last.days >= 2
            && !s.recovery.as_ref().is_some_and(|r| r.hold);
        d.action = if recovered { "resume" } else { "light" };
        d.why = if recovered { "resume" } else { "light" };
        return d;
    }
    // A grip, trunk or general limit confounds a plateau. Do not use
    // the affected observations to infer either more volume or a local drop.
    if req.history.iter().any(|h| {
        h.location == req.location && d.samples.iter().any(|obs| obs.days == h.days)
            && h.sets.iter().any(|r| !r.warm && r.id == s.exercise.id && r.constrained())
    }) {
        d.why = "limiter";
        return d;
    }
    let hard = last.reserve.iter().any(|&r| r <= 1);
    let falling = d.samples.len() == 3
        && d.samples.windows(2).all(|p| {
            p[0].reps < p[1].reps && p[0].reserve.iter().zip(&p[1].reserve).all(|(a, b)| a <= b)
        })
        && d.samples[2].reps - last.reps >= u32::from(last.sets);
    if falling && (hard || low) {
        d.action = "deload";
        d.why = if hard { "decline" } else { "readiness" };
        return d;
    }
    if req.energy != Energy::Ready {
        d.why = "energy";
        return d;
    }
    if low
        || s.recovery
            .as_ref()
            .is_some_and(|r| r.hold || r.profile == "slow")
    {
        d.why = "recovery";
        return d;
    }
    if req.history.iter().any(|h| {
        h.hours.unwrap_or(h.days.saturating_mul(24)) < 48
            && h.sets.iter().any(|r| {
                CATALOG
                    .iter()
                    .any(|e| e.id == r.id && e.group == s.exercise.group)
            })
    }) {
        d.why = "recent";
        return d;
    }
    if hard
        || matches!(
            s.reason,
            "ease" | "recent" | "decline" | "residual" | "rebuild"
        )
    {
        d.why = "effort";
        return d;
    }
    if s.reason == "advance" || s.grams != Some(last.load) {
        d.why = "load";
        return d;
    }
    if s.evidence
        .as_ref()
        .is_none_or(|e| e.days != last.days || e.reps.iter().any(|&n| n < s.low))
    {
        d.why = "range";
        return d;
    }
    if let Some(base) = trial {
        // Match only the common sets. Counting the bonus set would bias
        // the decision in favour of keeping it even after a decline.
        let n = usize::from(base);
        let mut rounds = req
            .history
            .iter()
            .filter(|h| h.location == req.location && h.days <= 28)
            .filter_map(|h| {
                let rows: Vec<_> = h
                    .sets
                    .iter()
                    .filter(|r| !r.warm && r.id == s.exercise.id)
                    .collect();
                (!rows.is_empty()).then_some((h.days, rows))
            });
        let (Some((_, now)), Some((day, prev))) = (rounds.next(), rounds.next()) else {
            d.why = "trial_unknown";
            return d;
        };
        if base != s.sets
            || day <= last.days
            || day > last.days + 14
            || rounds.next().is_some_and(|(older, _)| older == day)
            || !(n..=n + 1).contains(&prev.len())
            || prev.iter().any(|r| {
                r.unloading
                    || r.grams != last.load
                    || r.rir.is_none()
                    || usize::from(r.target) != prev.len()
            })
            || now.iter().take(n).zip(&prev).any(|(a, b)| a.rir != b.rir)
        {
            d.why = "trial_unknown";
            return d;
        }
        let sum = |rows: &[&Set]| rows.iter().take(n).map(|r| u32::from(r.reps)).sum::<u32>();
        let before = sum(&prev);
        let after = sum(&now);
        d.comparison = Some([day, before, after]);
        if after < before {
            d.why = "trial_drop";
        } else if d.samples.get(1).is_none_or(|prev| prev.reps <= last.reps) {
            d.action = "retain";
            d.why = "tolerated";
        } else {
            d.why = "baseline"
        }
        return d;
    }
    if d.samples.len() < 3 {
        return d;
    }
    if d.samples.windows(2).any(|p| p[0].reserve != p[1].reserve) {
        d.why = "effort_change";
        return d;
    }
    if last.reps > d.samples[2].reps {
        d.why = "progress";
        return d;
    }
    if d.samples.iter().any(|x| x.reps != last.reps) {
        d.why = "variable";
        return d;
    }
    if last.sets != s.sets || last.sets < 2 || last.sets >= 4 || last.reserve.iter().any(|&r| r > 3)
    {
        d.why = "baseline";
        return d;
    }
    d.action = "add";
    d.why = "plateau";
    d
}
#[derive(Debug, Serialize)]
pub(super) struct Week {
    triggers: Vec<String>,
    remaining: u32,
    start: bool,
}
fn active_week(req: &Request, p: &Plan, decisions: &[Decision]) -> Option<Week> {
    // Only the first completed exposure records a trigger. Later dates cannot extend it.
    for h in &req.history {
        for r in &h.sets {
            let Some(ids) = &r.week_trigger else { continue };
            let groups: BTreeSet<_> = ids
                .iter()
                .filter_map(|id| CATALOG.iter().find(|e| e.id == id).map(|e| e.group))
                .collect();
            if groups.len() < 2 || ids.len() > 7 || groups.len() != ids.len() {
                continue;
            }
            return (h.days < 7).then(|| Week {
                triggers: ids.clone(),
                remaining: 7 - h.days,
                start: false,
            });
        }
    }
    let mut groups = BTreeSet::new();
    let triggers: Vec<_> = p
        .slots
        .iter()
        .zip(decisions)
        .filter(|(s, d)| {
            d.action == "deload" && d.samples[0].days <= 7 && groups.insert(s.exercise.group)
        })
        .map(|(s, _)| s.exercise.id.to_owned())
        .collect();
    (triggers.len() >= 2).then_some(Week {
        triggers,
        remaining: 7,
        start: true,
    })
}
pub(super) fn apply(req: &Request, p: &mut Plan, budget: u32) {
    if !req.adaptive || req.goal != Goal::Muscle {
        return;
    }
    let mut decisions: Vec<_> = p
        .slots
        .iter()
        .map(|s| assess(req, s, p.volume.get(s.exercise.group).copied().unwrap_or(0)))
        .collect();
    p.recovery_week = active_week(req, p, &decisions);
    if p.recovery_week.is_some() {
        for d in &mut decisions {
            if d.action != "deload" {
                d.action = "deload";
                d.why = "week";
            }
        }
    }
    let unload = decisions
        .iter()
        .any(|d| matches!(d.action, "deload" | "resume" | "light"));
    let mut spent = false;
    let mut visited = BTreeSet::new();
    for (s, d) in p.slots.iter().zip(&mut decisions) {
        let group = s.exercise.group;
        let first = visited.insert(group);
        if matches!(d.action, "add" | "retain") {
            let planned: u32 = p
                .slots
                .iter()
                .filter(|x| x.exercise.group == group)
                .map(|x| u32::from(x.sets))
                .sum();
            let overlap = roles()[s.exercise.id][0].split_whitespace().any(|z| {
                let [a, b] = p.muscle_volume.get(z).copied().unwrap_or_default();
                2 * a + b >= 16
            });
            let veto = if unload {
                Some("other_drop")
            } else if !first || spent {
                Some("one")
            } else if overlap || d.weekly + planned >= d.cap || p.adjusted.contains(&s.exercise.id)
            {
                Some("cap")
            } else if p.seconds + 60 + u32::from(s.rest) > budget {
                Some("time")
            } else {
                None
            };
            if let Some(why) = veto {
                d.action = "keep";
                d.why = why;
            } else {
                spent = true;
            }
        }
    }
    for (s, d) in p.slots.iter_mut().zip(decisions) {
        if matches!(d.action, "add" | "retain") {
            s.sets += 1;
            p.seconds += 60 + u32::from(s.rest);
            if let Some(n) = s.evidence.as_ref().and_then(|x| x.reps.iter().min()) {
                s.reps = s.reps.min(*n);
            }
            s.reason = "volume";
        } else if matches!(d.action, "light" | "resume") {
            let last = &d.samples[0];
            let n = s.sets.min(last.sets + u8::from(d.action == "resume"));
            p.seconds -= u32::from(s.sets - n) * (60 + u32::from(s.rest));
            s.sets = n;
            if s.reason != "ease" {
                s.grams = Some(last.load);
            }
            if let Some(n) = s.evidence.as_ref().and_then(|x| x.reps.iter().min()) {
                s.reps = s.reps.min(*n);
            }
            s.reason = "return_volume";
        } else if d.action == "deload" {
            let n = s.sets.div_ceil(2);
            p.seconds -= u32::from(s.sets - n) * (60 + u32::from(s.rest));
            s.sets = n;
            if let Some(last) = d.samples.first()
                && s.reason != "ease"
            {
                s.grams = Some(last.load);
            }
            if d.why == "week" && d.samples.is_empty() && s.reason == "advance" {
                s.grams = s.evidence.as_ref().and_then(|e| e.grams.first().copied());
            }
            let already_light = req
                .history
                .iter()
                .filter(|h| h.location == req.location)
                .flat_map(|h| &h.sets)
                .find(|r| r.id == s.exercise.id)
                .is_some_and(|r| r.unloading);
            let weakest = s
                .evidence
                .as_ref()
                .and_then(|x| x.reps.iter().min())
                .copied()
                .unwrap_or(s.reps);
            s.reps = s
                .reps
                .min(weakest.saturating_sub(u16::from(!already_light)).max(1));
            s.reason = if d.why == "week" {
                "week_light"
            } else {
                "deload"
            };
        }
        s.dose = Some(d);
    }
}

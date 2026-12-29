//! Deterministic suggestions for one person. All external loads in grams.
pub mod mechanics;
mod plates;
mod recovery;
mod volume;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Copy, Deserialize, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
enum Goal {
    Habit,
    Strength,
    Muscle,
    Endurance,
}

#[derive(Clone, Copy, Deserialize, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
enum Energy {
    Rest,
    Low,
    Ready,
}

#[derive(Deserialize, Debug)]
struct Request {
    #[serde(default)]
    adaptive: bool,
    #[serde(default)]
    torso: Option<String>,
    goal: Goal,
    technique: u8,
    condition: u8,
    energy: Energy,
    minutes: u16,
    location: String,
    focus: String,
    blocked: Vec<String>,
    gear: BTreeMap<String, Vec<u32>>,
    history: Vec<Session>,
    #[serde(default)]
    archive: BTreeMap<String, Prior>,
    #[serde(default)]
    rotate: bool,
    #[serde(default)]
    balance: bool,
    #[serde(default)]
    limits: BTreeMap<String, u8>,
    #[serde(default)]
    preferred: BTreeMap<String, String>,
    #[serde(default)]
    reference: BTreeMap<String, u16>,
}
#[derive(Deserialize, Debug)]
struct Prior {
    days: u32,
    grams: u32,
    reps: u16,
    samples: usize,
}
#[derive(Deserialize, Debug)]
struct Session {
    location: String,
    days: u32,
    #[serde(default)]
    hours: Option<u32>,
    sets: Vec<Set>,
}
#[derive(Deserialize, Debug)]
struct Set {
    #[serde(default)]
    limiter: Option<String>,
    #[serde(rename = "trialBase", default)]
    trial_base: Option<u8>,
    #[serde(default)]
    unloading: bool,
    #[serde(rename = "weekTrigger", default)]
    week_trigger: Option<Vec<String>>,
    readiness: Option<BTreeMap<String, u8>>,
    #[serde(rename = "restSeconds")]
    rest_seconds: Option<u32>,
    #[serde(default)]
    warm: bool,
    id: String,
    grams: u32,
    reps: u16,
    rir: Option<u8>,
    target: u8,
}

impl Set {
    // Keep the actual work in weekly volume. A different bottleneck is not
    // evidence of spare capacity in the trained movement.
    fn constrained(&self) -> bool {
        matches!(self.limiter.as_deref(), Some("grip" | "core" | "general"))
    }
}

#[derive(Clone, Copy, Serialize, Debug)]
struct Exercise {
    id: &'static str,
    group: &'static str,
    gear: &'static str,
    level: u8,
}
macro_rules! catalog { ($(($id:literal,$g:literal,$gear:literal,$level:literal)),*)=>{
const CATALOG:&[Exercise]=&[$(Exercise{id:$id,group:$g,gear:$gear,level:$level}),*];
}}
catalog!(
    ("press", "push", "dumbbells", 1),
    ("parkpress", "push", "parkpress", 1),
    ("parkrow", "pull", "parkrow", 1),
    ("parklegs", "legs", "parklegs", 1),
    ("chest", "push", "chest", 1),
    ("bench", "push", "barbell", 3),
    ("dips", "push", "parallel", 3),
    ("pushup", "push", "body", 2),
    ("wall", "push", "body", 1),
    ("row", "pull", "single", 2),
    ("machinerow", "pull", "machinerow", 1),
    ("pulldown", "pull", "pulley", 1),
    ("assisted", "pull", "assist", 1),
    ("pullup", "pull", "bar", 3),
    ("inverted", "pull", "lowbar", 2),
    ("bandrow", "pull", "band", 1),
    ("legpress", "legs", "legpress", 1),
    ("legextension", "legs", "legextension", 1),
    ("legcurl", "hips", "legcurl", 1),
    ("goblet", "legs", "single", 2),
    ("squat", "legs", "body", 1),
    ("hinge", "hips", "dumbbells", 2),
    ("bridge", "hips", "body", 1),
    ("curl", "arms", "dumbbells", 1),
    ("cablecurl", "arms", "cable", 1),
    ("bandcurl", "arms", "band", 1),
    ("deadbug", "core", "body", 1),
    ("calf", "calves", "body", 1),
    ("chinup", "pull", "bar", 2),
    ("neutral", "pull", "bar", 2),
    ("pullover", "pull", "single", 2),
    ("closepush", "push", "body", 2),
    ("knee", "push", "body", 1),
    ("overhead", "push", "dumbbells", 2),
    ("hammer", "arms", "dumbbells", 1),
    ("extension", "arms", "single", 2),
    ("concentration", "arms", "single", 2),
    ("lunge", "legs", "body", 2),
    ("split", "legs", "dumbbells", 2),
    ("sumo", "legs", "single", 2),
    ("singlebridge", "hips", "body", 2),
    ("loadedbridge", "hips", "single", 2),
    ("crunch", "core", "mat", 1),
    ("birddog", "core", "mat", 1),
    ("kneeraise", "core", "bar", 2),
    ("singlecalf", "calves", "body", 2),
    ("dbcalf", "calves", "dumbbells", 2),
    ("rowpair", "pull", "dumbbells", 2),
    ("lateral", "push", "dumbbells", 2),
    ("shrug", "pull", "dumbbells", 2),
    ("reversecurl", "arms", "dumbbells", 2),
    ("tibraise", "calves", "body", 1),
    ("sideleg", "hips", "mat", 1),
    ("pausesquat", "legs", "body", 2)
);

#[derive(Serialize, Debug)]
struct Evidence {
    days: u32,
    reps: Vec<u16>,
    grams: Vec<u32>,
    rir: Vec<Option<u8>>,
    change: Option<i32>,
}
#[derive(Serialize, Debug)]
struct Slot {
    #[serde(skip_serializing_if = "Option::is_none")]
    dose: Option<volume::Decision>,
    #[serde(skip_serializing_if = "Option::is_none")]
    archive_days: Option<u32>,
    #[serde(flatten)]
    exercise: Exercise,
    sets: u8,
    low: u16,
    high: u16,
    grams: Option<u32>,
    reps: u16,
    reason: &'static str,
    rest: u16,
    rest_days: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    rest_review: Option<RestReview>,
    options: Vec<u32>,
    alternatives: Vec<Exercise>,
    evidence: Option<Evidence>,
    recovery: Option<recovery::Signal>,
}
#[derive(Serialize, Debug, Default)]
struct Plan {
    #[serde(skip_serializing_if = "Option::is_none")]
    recovery_week: Option<volume::Week>,
    muscle_volume: BTreeMap<&'static str, [u32; 2]>,
    adjusted: Vec<&'static str>,
    slots: Vec<Slot>,
    volume: BTreeMap<&'static str, u32>,
    seconds: u32,
    deferred: Vec<&'static str>,
}
type Roles = BTreeMap<&'static str, [&'static str; 3]>;
fn roles() -> &'static Roles {
    static DATA: std::sync::LazyLock<Roles> = std::sync::LazyLock::new(|| {
        serde_json::from_str(include_str!("roles.json")).expect("valid role table")
    });
    &DATA
}
#[test]
fn role_coverage() {
    assert_eq!(roles().len(), CATALOG.len());
    for ex in CATALOG {
        let entry = &roles()[ex.id];
        assert!(!entry[0].is_empty());
        let mut seen = std::collections::BTreeSet::new();
        for key in entry.iter().flat_map(|s| s.split_whitespace()) {
            assert!(seen.insert(key));
        }
    }
}
fn matches<'a>(session: &'a Session, ex: Exercise, place: &str) -> Vec<&'a Set> {
    if ex.gear != "body" && session.location != place {
        return vec![];
    }
    session.sets.iter().filter(|s| s.id == ex.id).collect()
}
fn eligible(req: &Request, e: &Exercise) -> bool {
    if req.reference.get(e.id) == Some(&0)
        || (matches!(e.id, "neutral" | "chinup") && req.reference.get("pullup") == Some(&0))
        || (e.id == "closepush" && req.reference.get("pushup") == Some(&0))
    {
        return false;
    }
    (e.level <= req.technique
        || (req.technique >= 2
            && matches!(e.id, "pullup" | "dips")
            && req.reference.get(e.id).is_some_and(|n| *n > 0)))
        && req.gear.contains_key(e.gear)
}
#[derive(Serialize, Debug)]
struct RestReview {
    days: usize,
    maintained: usize,
    typical: u32,
    comparable: usize,
    stable: usize,
    decision: &'static str,
}
// Use the first eligible pair per calendar day, including performance losses.
// Taking only successful pairs would hide failed repetitions at the same rest.
// Spend spare time only. Keep the original plan and exercise order intact.
fn personalize_rest(req: &Request, slot: &mut Slot, spare: u32) -> u32 {
    let Some(load) = slot.grams else { return 0 };
    if slot.sets < 2 {
        return 0;
    }
    let mut samples: Vec<(u32, bool)> = Vec::new();
    let mut day = None;
    for session in &req.history {
        if session.location != req.location
            || session.days == 0
            || session.days > 28
            || day == Some(session.days)
        {
            continue;
        }
        for pair in session.sets.windows(2) {
            let (a, b) = (&pair[0], &pair[1]);
            if a.warm || b.warm || a.unloading || b.unloading
                || a.constrained() || b.constrained()
                || a.id != slot.exercise.id
                || b.id != a.id
                || a.grams != load
                || b.grams != load
                || a.reps < slot.low
                || !matches!((a.rir,b.rir),(Some(x),Some(y)) if x>0 && y<=5)
            {
                continue;
            }
            if let Some(t @ 15..=600) = b.rest_seconds {
                samples.push((t, b.reps >= a.reps && b.rir >= a.rir));
                day = Some(session.days);
                break;
            }
        }
        if samples.len() == 7 {
            break;
        }
    }
    if samples.len() < 3 {
        return 0;
    }
    let mut good: Vec<u32> = samples.iter().filter(|s| s.1).map(|s| s.0).collect();
    good.sort_unstable();
    let n = good.len();
    let typical = if n == 0 { 0 } else { (good[(n - 1) / 2] + good[n / 2]) / 2 };
    let base = u32::from(slot.rest);
    let extra = typical.saturating_sub(base).min(60) / 5 * 5;
    let cost = extra * u32::from(slot.sets - 1);
    // Evaluate the actual bounded candidate, not an unattainable median.
    let near = |t: u32| t.abs_diff(base + extra) <= 15;
    let comparable = samples.iter().filter(|s| near(s.0)).count();
    let stable = good.iter().filter(|t| near(**t)).count();
    let decision = if n < 3 { "few" }
        else if extra == 0 { "base" }
        else if stable < 3 || stable * 4 < comparable * 3 { "mixed" }
        else if cost > spare { "budget" }
        else { "extend" };
    slot.rest_review = Some(RestReview {
        days: samples.len(), maintained: n, typical, comparable, stable, decision,
    });
    if decision != "extend" { return 0; }
    slot.rest += extra as u16;
    slot.rest_days = stable;
    cost
}
// Budget each pause before choosing the number of sets. Short sets alone
// cannot tell us why performance fell, so never infer failure or raise load.
fn base_pause(req: &Request, ex: Exercise) -> u16 {
    if req.goal == Goal::Strength { return 150; }
    if req.goal != Goal::Muscle { return 90; }
    let vertical = matches!(ex.id, "pullup" | "neutral" | "chinup" | "assisted");
    let compound = matches!(ex.group, "push" | "pull" | "hips" | "legs") && ex.id != "lateral";
    if !compound { return 90; }
    let short = req.reference.get(ex.id).is_some_and(|n| (1..8).contains(n))
        || req.history.iter().filter(|s| s.days <= 28)
            .map(|s| matches(s, ex, &req.location))
            .find(|rows| !rows.is_empty())
            .is_some_and(|rows| rows.iter().any(|r| r.reps < 8));
    match (vertical, short) {
        (true, true) => 180,
        (true, false) | (false, true) => 150,
        _ => 90,
    }
}
fn slot(req: &Request, ex: Exercise, sets: u8, rest: u16) -> Slot {
    let (low, high) = match req.goal {
        Goal::Strength if req.condition > 1 => (5, 8),
        Goal::Endurance => (12, 18),
        Goal::Habit => (5, 10),
        _ => (8, 12),
    };
    let regular_high = high;
    let (low, high) = if matches!(ex.id, "pullup" | "pushup" | "dips")
        && req.reference.get(ex.id).is_some_and(|&n| n > 0 && n <= low)
    {
        (
            req.reference[ex.id].saturating_sub(1).max(1),
            high.min(8.max(req.reference[ex.id])),
        )
    } else {
        (low, high)
    };
    let mut options = req.gear.get(ex.gear).cloned().unwrap_or_default();
    options.sort_unstable();
    options.dedup();
    let mut out = Slot {
        dose: None,
        archive_days: None,
        exercise: ex,
        evidence: None,
        recovery: recovery::estimate(&req.history, ex.id),
        sets,
        low,
        high,
        grams: None,
        reps: low,
        reason: "baseline",
        rest,
        rest_days: 0,
        rest_review: None,
        options,
        alternatives: CATALOG
            .iter()
            .copied()
            .filter(|e| e.group == ex.group && e.id != ex.id && eligible(req, e))
            .collect(),
    };
    let mut history = req
        .history
        .iter()
        .map(|s| (s.days, matches(s, ex, &req.location)))
        .filter(|(_, s)| !s.is_empty());
    let Some((age, last)) = history.next() else {
        if matches!(ex.id, "pullup" | "pushup" | "dips") && req.reference.contains_key(ex.id) {
            out.reason = "returning";
        }
        // Archive rows have no reliable RIR or timestamps. Never feed them into
        // the fatigue, weekly volume, record or progressive overload calculations.
        if let Some(a) = req.archive.get(ex.id).filter(|a| {
            req.energy == Energy::Ready
                && req.goal == Goal::Muscle
                && (1..=120).contains(&a.days)
                && a.samples >= 2
                && (1..=999).contains(&a.reps)
                && a.grams <= 1_000_000
        }) {
            let body = matches!(ex.id, "pushup" | "pullup");
            let free = matches!(ex.id, "row" | "lateral" | "shrug" | "curl" | "hammer");
            if body && a.grams == 0 {
                let cap = req.reference.get(ex.id).copied().unwrap_or(high).min(high);
                if cap > 0 {
                    out.reps = a.reps.saturating_sub(1).max(1).min(cap);
                    out.low = out.low.min(out.reps);
                    out.archive_days = Some(a.days);
                }
            } else if free && a.grams > 0 && a.reps >= low {
                // A provisional option strictly below a stale load, never rounded up.
                if let Some(&load) = out.options.iter().rev().find(|&&n| n > 0 && n < a.grams) {
                    out.grams = Some(load);
                    out.archive_days = Some(a.days);
                }
            }
            if out.archive_days.is_some() {
                out.reason = "historical";
            }
        }
        return out;
    };
    let load = last[0].grams;
    let previous = history.next();
    // Compare the weakest set only when both exposures have the same size,
    // exercise, load and location. Do not treat two sessions today as growth.
    let weakest = last.iter().map(|s| s.reps).min().unwrap_or(low);
    let change = previous
        .as_ref()
        .filter(|(day, rows)| {
            *day > age
                && *day <= 28
                && rows.len() == last.len()
                && rows.iter().chain(&last).all(|r| r.grams == load)
        })
        .and_then(|(_, rows)| rows.iter().map(|r| r.reps).min())
        .map(|prior| i32::from(weakest) - i32::from(prior));
    out.evidence = Some(Evidence {
        days: age,
        reps: last.iter().map(|r| r.reps).collect(),
        grams: last.iter().map(|r| r.grams).collect(),
        rir: last.iter().map(|r| r.rir).collect(),
        change,
    });
    if !out.options.contains(&load) || age > 28 {
        out.reason = "reset";
        return out;
    }
    out.grams = Some(load);
    if regular_high > high && weakest > high {
        out.high = regular_high;
    }
    out.reps = weakest.min(out.high);
    let assisted = ex.gear == "assist";
    let step = |harder: bool| {
        if harder != assisted {
            out.options.iter().copied().find(|&n| n > load)
        } else {
            out.options.iter().rev().copied().find(|&n| n < load)
        }
    };
    if last.iter().any(|s| s.grams != load) {
        out.grams = None;
        out.reason = "mixed";
        return out;
    }
    if req.energy == Energy::Low
        || last.iter().any(|s| s.rir == Some(0))
        || (weakest < low && last.iter().any(|s| s.rir == Some(1)))
    {
        out.reason = "ease";
        out.grams = step(false).or(Some(load));
        out.reps = weakest.saturating_sub(1).clamp(1, low);
        return out;
    }
    let recent = req.history.iter().any(|s| {
        s.hours.is_some_and(|h| h < 24)
            && s.sets
                .iter()
                .any(|r| CATALOG.iter().any(|e| e.id == r.id && e.group == ex.group))
    });
    if age == 0 || recent {
        out.reason = "recent";
        return out;
    }
    if change.is_some_and(|delta| delta <= -2) {
        out.reason = "decline";
        return out;
    }
    if out.recovery.as_ref().is_some_and(|r| r.hold) {
        out.reason = "residual";
        return out;
    }
    if let Some(row) = last.iter().find(|r| r.constrained()) {
        out.reason = match row.limiter.as_deref() {
            Some("grip") => "grip_hold",
            Some("core") => "core_hold",
            _ => "general_hold",
        };
        return out;
    }
    let solid = |rows: &[&Set], floor: u16| {
        rows.len() >= usize::from(sets.max(rows[0].target))
            && rows
                .iter()
                .all(|s| !s.constrained() && !s.unloading && s.grams == load && s.reps >= floor && matches!(s.rir, Some(2..=5)))
    };
    // A deliberate low-rep session must not trigger endless unloading.
    // Restore one rep at unchanged load only after all planned work and clear reserve.
    if weakest < low {
        if solid(&last, 1) {
            out.reason = "rebuild";
            out.reps += 1;
        } else {
            out.reason = "hold";
        }
        return out;
    }
    if !solid(&last, low) {
        out.reason = "hold";
        return out;
    }
    if weakest < out.high {
        out.reason = "rep";
        out.reps += 1;
        return out;
    }
    if !previous.is_some_and(|(days, prev)| days > age && days <= 28 && solid(&prev, high)) {
        out.reason = "confirm";
        return out;
    }
    if out.high < regular_high {
        out.high = regular_high;
        out.reps = (weakest + 1).min(regular_high);
        out.reason = "extend";
        return out;
    }
    match step(true) {
        None => out.reason = "limit",
        Some(next) if load.abs_diff(next) * 10 > load => out.reason = "gap",
        Some(next) => {
            out.grams = Some(next);
            out.reason = "advance";
            out.reps = low
        }
    }
    out
}

fn build(mut req: Request) -> Result<Plan, String> {
    if req
        .limits
        .iter()
        .any(|(k, v)| !(1..=99).contains(v) || !CATALOG.iter().any(|e| e.group == k))
        || !(1..=3).contains(&req.technique)
        || !(1..=3).contains(&req.condition)
        || !(5..=180).contains(&req.minutes)
        || req.gear.iter().any(|(key, levels)| {
            levels.is_empty()
                || levels.iter().any(|&n| {
                    n > 1_000_000
                        || (n == 0)
                            != matches!(
                                key.as_str(),
                                "bar"
                                    | "parallel"
                                    | "lowbar"
                                    | "band"
                                    | "body"
                                    | "parkpress"
                                    | "parkrow"
                                    | "parklegs"
                                    | "rope"
                                    | "mat"
                            )
                })
        })
        || req.history.iter().flat_map(|s| &s.sets).any(|s| {
            s.reps == 0
                || s.reps > 999
                || s.rir.is_some_and(|n| n > 5)
                || s.grams > 1_000_000
                || !(1..=5).contains(&s.target)
        })
    {
        return Err("invalid_input".into());
    }
    for session in &mut req.history {
        let mut interrupted = false;
        for row in &mut session.sets {
            if interrupted { row.rest_seconds = None; }
            interrupted = row.warm;
        }
        session.sets.retain(|r| !r.warm)
    }
    req.history.retain(|s| !s.sets.is_empty());
    req.gear.insert("body".into(), vec![0]);
    req.history
        .sort_by_key(|s| (s.days, s.hours.unwrap_or(u32::MAX)));
    let torso = req.goal == Goal::Muscle && matches!(req.torso.as_deref(), Some("A" | "B"));
    let vertical = ["pullup", "pulldown", "assisted", "neutral", "chinup"];
    let horizontal = [
        "row",
        "machinerow",
        "rowpair",
        "parkrow",
        "inverted",
        "bandrow",
    ];
    let vertical_first = req.torso.as_deref() == Some("A");
    let primary = if vertical_first {
        &vertical[..]
    } else {
        &horizontal[..]
    };
    let mut plan = Plan::default();
    for s in req
        .history
        .iter()
        .filter(|s| s.days < 7)
        .flat_map(|s| &s.sets)
    {
        if let Some(ex) = CATALOG.iter().find(|e| e.id == s.id) {
            *plan.volume.entry(ex.group).or_default() += 1;
            for (i, list) in roles()[ex.id].iter().take(2).enumerate() {
                for key in list.split_whitespace() {
                    plan.muscle_volume.entry(key).or_default()[i] += 1;
                }
            }
        }
    }
    if req.energy == Energy::Rest {
        return Ok(plan);
    }
    let base = if req.energy == Energy::Low || req.condition == 1 {
        1
    } else if req.goal == Goal::Habit {
        2
    } else {
        req.condition
    };
    let mut groups = ["push", "pull", "legs", "hips", "arms", "core", "calves"];
    // Optional rotation changes order only. Calendar windows govern weekly caps,
    // elapsed hours govern whether a muscle group counts as recent.
    let mut elapsed = BTreeMap::new();
    for session in &req.history {
        let hours = session
            .hours
            .unwrap_or_else(|| session.days.saturating_mul(24));
        for row in &session.sets {
            if let Some(ex) = CATALOG.iter().find(|e| e.id == row.id) {
                let entry = elapsed.entry(ex.group).or_insert(u32::MAX);
                *entry = (*entry).min(hours)
            }
        }
    }
    groups.sort_by_key(|&g| {
        let hours = elapsed.get(g).copied().unwrap_or(u32::MAX);
        let volume = plan.volume.get(g).copied().unwrap_or(0);
        (
            req.rotate && hours < 24,
            req.focus != g,
            volume,
            if req.rotate { u32::MAX - hours } else { 0 },
        )
    });
    // Rank only capped peers. Preserve uncapped positions, focus and rotation tiers.
    if req.balance {
        for recent in [false, true] {
            let positions: Vec<usize> = groups
                .iter()
                .enumerate()
                .filter_map(|(i, &g)| {
                    let fresh = req.rotate && elapsed.get(g).is_some_and(|&v| v < 24);
                    (g != req.focus && fresh == recent && req.limits.contains_key(g)).then_some(i)
                })
                .collect();
            let mut ranked: Vec<_> = positions.iter().map(|&i| groups[i]).collect();
            ranked.sort_by_key(|&g| {
                u64::from(plan.volume.get(g).copied().unwrap_or(0)) * 10000
                    / u64::from(req.limits[g])
            });
            for (pos, g) in positions.into_iter().zip(ranked) {
                groups[pos] = g;
            }
        }
    }
    plan.deferred = groups
        .iter()
        .copied()
        .filter(|&g| {
            req.limits
                .get(g)
                .is_some_and(|cap| plan.volume.get(g).copied().unwrap_or(0) >= u32::from(*cap))
        })
        .collect();
    let budget = u32::from(req.minutes) * 60;
    let mut seconds = 120;
    for group in groups {
        if req.blocked.iter().any(|g| g == group) {
            continue;
        }
        let Some(ex) = CATALOG
            .iter()
            .filter(|e| e.group == group && eligible(&req, e))
            .min_by_key(|e| {
                (
                    req.preferred.get(group).is_none_or(|x| x != e.id),
                    torso && group == "pull" && !primary.contains(&e.id),
                    torso && group == "push" && e.id == "lateral",
                    e.gear == "body",
                    req.history
                        .iter()
                        .position(|s| !matches(s, **e, &req.location).is_empty())
                        .unwrap_or(usize::MAX),
                )
            })
        else {
            continue;
        };
        let weekly = plan.volume.get(group).copied().unwrap_or(0);
        let overlap = roles()[ex.id][0].split_whitespace().any(|key| {
            let [direct, indirect] = plan.muscle_volume.get(key).copied().unwrap_or_default();
            direct * 2 + indirect >= 16
        });
        let mut sets = if weekly >= 8 || overlap {
            base.saturating_sub(1).max(1)
        } else {
            base
        };
        if let Some(&limit) = req.limits.get(group) {
            if weekly >= u32::from(limit) {
                continue;
            }
            sets = sets.min(limit - weekly as u8);
        }
        let rest = base_pause(&req, *ex);
        let cost = |n: u8| 60 + u32::from(n) * 60 + u32::from(n - 1) * u32::from(rest);
        while sets > 1 && seconds + cost(sets) > budget {
            sets -= 1
        }
        if seconds + cost(sets) > budget || plan.slots.len() >= usize::from(req.condition) + 2 {
            break;
        }
        if overlap
            && weekly < 8
            && base > sets
            && seconds + cost(sets + 1) <= budget
            && req
                .limits
                .get(group)
                .is_none_or(|n| weekly + u32::from(sets) < u32::from(*n))
        {
            plan.adjusted.push(ex.id);
        }
        seconds += cost(sets);
        plan.slots.push(slot(&req, *ex, sets, rest));
    }
    // Extra slots spend spare time only. Never count a forecast as evidence.
    if torso && req.energy == Energy::Ready && req.condition >= 2 {
        for group in ["pull", "push"] {
            if plan.slots.len() >= usize::from(req.condition) + 2 {
                break;
            }
            let Some(base_slot) = plan.slots.iter().find(|s| s.exercise.group == group) else {
                continue;
            };
            let id = base_slot.exercise.id;
            if matches!(base_slot.reason, "ease" | "recent" | "decline" | "residual")
                || base_slot.recovery.as_ref().is_some_and(|r| r.hold)
            {
                continue;
            }
            let mut days = std::collections::BTreeSet::new();
            let mut recent = false;
            for session in &req.history {
                if session
                    .sets
                    .iter()
                    .any(|r| CATALOG.iter().any(|e| e.id == r.id && e.group == group))
                {
                    if session.hours.unwrap_or(session.days.saturating_mul(24)) < 48 {
                        recent = true;
                    }
                    if session.days <= 28 {
                        days.insert(session.days);
                    }
                }
            }
            if recent || days.len() < 2 {
                continue;
            }
            let extra: &[&str] = if group == "push" && id != "lateral" {
                &["lateral"]
            } else if vertical.contains(&id) {
                &horizontal
            } else if horizontal.contains(&id) {
                &vertical
            } else {
                continue;
            };
            let Some(ex) = CATALOG
                .iter()
                .filter(|e| extra.contains(&e.id) && eligible(&req, e))
                .min_by_key(|e| {
                    req.history
                        .iter()
                        .position(|s| !matches(s, **e, &req.location).is_empty())
                        .unwrap_or(usize::MAX)
                })
            else {
                continue;
            };
            let used =
                plan.volume.get(group).copied().unwrap_or_default() + u32::from(base_slot.sets);
            let cap = u32::from(req.limits.get(group).copied().unwrap_or(10)).min(10);
            let mut n = cap.saturating_sub(used).min(2) as u8;
            if roles()[ex.id][0].split_whitespace().any(|k| {
                let [direct, indirect] = plan.muscle_volume.get(k).copied().unwrap_or_default();
                direct * 2 + indirect >= 16
            }) {
                continue;
            }
            let rest = base_pause(&req, *ex);
            let cost =
                |x: u8| 60 + 60 * u32::from(x) + u32::from(x.saturating_sub(1)) * u32::from(rest);
            while n > 0 && seconds + cost(n) > budget {
                n -= 1;
            }
            if n == 0 {
                continue;
            }
            let mut bonus = slot(&req, *ex, n, rest);
            if matches!(bonus.reason, "ease" | "recent" | "decline" | "residual" | "grip_hold" | "core_hold" | "general_hold")
                || bonus.recovery.as_ref().is_some_and(|r| r.hold)
            {
                continue;
            }
            bonus.alternatives.clear();
            for s in &mut plan.slots {
                s.alternatives.retain(|a| a.id != ex.id);
            }
            seconds += cost(n);
            plan.slots.push(bonus);
        }
        // Keep curls after compound pulling, except when arms are explicitly prioritized.
        if req.focus != "arms" {
            plan.slots.sort_by_key(|s| s.exercise.group == "arms");
        }
    }
    if !plan.slots.is_empty() {
        for item in &mut plan.slots {
            seconds += personalize_rest(&req, item, budget.saturating_sub(seconds));
        }
        plan.seconds = seconds;
        volume::apply(&req, &mut plan, budget);
    }
    Ok(plan)
}
pub fn plan(input: serde_json::Value) -> Result<serde_json::Value, String> {
    let req = serde_json::from_value(input).map_err(|_| "invalid_request")?;
    serde_json::to_value(build(req)?).map_err(|_| "serialization".into())
}

pub fn dispatch(input: serde_json::Value) -> Result<serde_json::Value, String> {
    if input["operation"] == "plates" {
        plates::assemble(input)
    } else if input["operation"] == "lever" {
        mechanics::demand(input)
    } else {
        plan(input)
    }
}

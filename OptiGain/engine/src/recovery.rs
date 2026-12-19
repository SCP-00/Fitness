//! Scenario weights are heuristics in arbitrary units, never measured muscle force.
use super::{Session, roles};
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Debug, Serialize)]
pub(super) struct Signal {
    zone: &'static str,
    pub(super) hold: bool,
    samples: usize,
    pub(super) profile: &'static str,
    votes: usize,
}

fn dose(rir: Option<u8>) -> f64 {
    match rir {
        Some(0) => 1.,
        Some(1) => 0.8,
        Some(2) => 0.55,
        Some(_) => 0.35,
        None => 0.65,
    }
}
fn contribution(id: &str, zone: &str) -> f64 {
    let Some(parts) = roles().get(id) else {
        return 0.;
    };
    if parts[0].split_whitespace().any(|k| k == zone) {
        1.
    } else if parts[1].split_whitespace().any(|k| k == zone) {
        0.5
    } else {
        0.
    }
}
fn decay(hours: u32, half: f64) -> f64 {
    (-f64::from(hours) / half).exp2()
}
fn classify(scores: [f64; 3], ratings: &BTreeMap<u32, u8>, zone: &'static str) -> Signal {
    let samples = ratings.len();
    // One conservative vote per date. A single unusually good day never grants an increase.
    let fast = samples >= 4
        && ratings.values().filter(|&&x| x == 3).count() * 4 >= samples * 3
        && !ratings.values().any(|&x| x == 1);
    let slow = samples >= 4 && ratings.values().filter(|&&x| x == 1).count() * 2 >= samples;
    let votes = scores.iter().filter(|&&n| n >= 1.35).count();
    let (threshold, profile) = if fast {
        (3, "fast")
    } else if slow {
        (1, "slow")
    } else {
        (2, "base")
    };
    Signal {
        zone,
        hold: votes >= threshold,
        samples,
        profile,
        votes,
    }
}
pub(super) fn estimate(history: &[Session], id: &str) -> Option<Signal> {
    roles().get(id)?[0]
        .split_whitespace()
        .filter_map(|zone| {
            let mut ratings = BTreeMap::<u32, u8>::new();
            let mut scores = [0.; 3];
            for session in history.iter().filter(|s| s.days <= 28) {
                let hours = session
                    .hours
                    .unwrap_or_else(|| session.days.saturating_mul(24));
                for row in session.sets.iter().filter(|s| !s.warm) {
                    let weight = contribution(&row.id, zone);
                    if weight == 0. {
                        continue;
                    }
                    if weight == 1.
                        && let Some(&v @ 1..=3) = row.readiness.as_ref().and_then(|r| r.get(zone))
                    {
                        ratings
                            .entry(session.days)
                            .and_modify(|n| *n = (*n).min(v))
                            .or_insert(v);
                    }
                    if hours < 96 {
                        for (s, h) in scores.iter_mut().zip([10., 16., 22.]) {
                            *s += dose(row.rir) * weight * decay(hours, h);
                        }
                    }
                }
            }
            (scores[1] > 0.).then(|| classify(scores, &ratings, zone))
        })
        .max_by_key(|s| (s.hold, s.votes))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn indirect_and_warm() {
        let input = serde_json::json!([{"location":"home","days":1,"hours":25,"sets":[{"id":"pullup","reps":5,"target":2,"grams":0,"rir":0,"warm":true}]}]);
        let mut history: Vec<Session> = serde_json::from_value(input).unwrap();
        assert!(estimate(&history, "curl").is_none());
        history[0].sets[0].warm = false;
        assert_eq!(estimate(&history, "curl").unwrap().zone, "biceps");
        assert!(estimate(&history, "squat").is_none());
        assert_eq!(contribution("pullup", "biceps"), 0.5);
    }
    #[test]
    fn scenario_sweep() {
        let mut seed = 20261213u64;
        let mut next = |n| {
            seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1);
            (seed >> 32) as u32 % n
        };
        let mut counts = [0; 3];
        let profiles = [
            BTreeMap::from([(1, 3), (3, 3), (5, 3), (8, 3)]),
            BTreeMap::new(),
            BTreeMap::from([(1, 1), (4, 1), (6, 2), (8, 2)]),
        ];
        for _ in 0..50000 {
            let mut a = [0.; 3];
            let mut later = a;
            let mut harder = a;
            let age = next(49);
            for _ in 0..=next(3) {
                let elapsed = age + next(48);
                for _ in 0..=next(6) {
                    let weight = if next(2) == 0 { 0.5 } else { 1. };
                    let rir = u8::try_from(next(7)).ok().filter(|v| *v < 6);
                    for (i, h) in [10., 16., 22.].into_iter().enumerate() {
                        a[i] += weight * dose(rir) * decay(elapsed, h);
                        if elapsed + 12 < 96 {
                            later[i] += weight * dose(rir) * decay(elapsed + 12, h);
                        }
                        harder[i] += weight * dose(Some(0)) * decay(elapsed, h);
                    }
                }
            }
            for (i, p) in profiles.iter().enumerate() {
                let hold = classify(a, p, "test").hold;
                assert!(!classify(later, p, "test").hold || hold);
                assert!(!hold || classify(harder, p, "test").hold);
                counts[i] += usize::from(hold);
            }
        }
        assert!(
            counts[0] > 0 && counts[0] < counts[1] && counts[1] < counts[2] && counts[2] < 50000
        );
        println!("Synthetic holds (fast/base/slow): {counts:?} / 50000");
    }
}

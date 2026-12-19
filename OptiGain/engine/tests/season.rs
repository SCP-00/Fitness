//! Longitudinal invariants, not a physiological simulation or efficacy test.
use serde_json::{Value, json};
use training_engine::plan;

fn run(profile: u8) {
    let mut log: Vec<(u32, Value)> = vec![];
    let mut active = 0;
    let mut total = 0;
    let mut swaps = 0;
    let mut progress = 0;
    let mut relief = 0;
    let mut pauses = 0;
    for d in 0_u32..84 {
        let place = match profile {
            1 => "gym",
            2 if d % 2 == 0 => "park",
            _ => "home",
        };
        let gear = match (profile, place) {
            (0, _) => json!({}),
            (1, _) => {
                json!({"barbell":[20000,21000,22000],"chest":[10000,11000,12000],"assist":[9000,9500,10000],"legpress":[50000,55000],"pulley":[15000,16000],"dumbbells":[5000,5500,6000]})
            }
            (2, "park") => json!({"parkrow":[0],"parkpress":[0],"parklegs":[0],"bar":[0]}),
            (2, _) if (35..=49).contains(&d) => json!({"mat":[0]}),
            (2, _) => {
                json!({"single":[1500,2500,5000,10000,10572,19072,29644],"dumbbells":[1500,2500,5000,10000,10572,19072],"bar":[0],"parallel":[0],"mat":[0]})
            }
            _ => {
                json!({"single":[8000,8500,9000],"dumbbells":[5000,5500,6000],"bar":[0],"lowbar":[0],"parallel":[0]})
            }
        };
        let unavailable =
            (19..=24).contains(&d) || (profile == 3 && [1, 5].contains(&(d % 7))) || d % 7 == 6;
        let energy = if unavailable {
            "rest"
        } else if d % 9 == 0 {
            "low"
        } else {
            "ready"
        };
        let minutes = if d % 11 == 0 {
            5
        } else {
            [10, 50, 35, 30][usize::from(profile)]
        };
        let excluded = if (30..45).contains(&d) {
            vec!["push", "arms"]
        } else {
            vec![]
        };
        let mut history = vec![];
        for (day, s) in log.iter().rev().filter(|(day, _)| d - day <= 28) {
            let mut h = s.clone();
            let age = d - day;
            h["days"] = json!(age);
            h["hours"] = json!(age * 24 - if d % 5 == 0 { 7 } else { 0 });
            history.push(h)
        }
        let mut input = json!({"location":place,"gear":gear,"goal":(["habit","strength","muscle","endurance"][usize::from(profile)]),"technique":([1,3,2,3][usize::from(profile)]),"condition":([1,3,1,2][usize::from(profile)]),"minutes":minutes,"focus":if profile==2{"pull"}else{"all"},"energy":energy,"blocked":excluded,"history":history,"reference":{"pullup":5,"dips":15,"pushup":20},"preferred":if profile==2{json!({"pull":"pullup"})}else{json!({})},"limits":{"push":7,"pull":9,"legs":6},"rotate":true});
        let mut result = plan(input.clone()).unwrap();
        assert_eq!(result, plan(input.clone()).unwrap());
        if !unavailable && d % 8 == 0 {
            let option = result["slots"][0]["alternatives"][0].clone();
            if let Some(id) = option["id"].as_str() {
                let g = option["group"].as_str().unwrap();
                input["preferred"][g] = json!(id);
                result = plan(input.clone()).unwrap();
                assert_eq!(result["slots"][0]["id"], id);
                swaps += 1;
            }
        }
        assert!(result["seconds"].as_u64().unwrap() <= minutes * 60);
        let slots = result["slots"].as_array().unwrap();
        if unavailable {
            assert!(slots.is_empty());
            pauses += 1;
            continue;
        }
        let mut rows = vec![];
        for s in slots {
            let group = s["group"].as_str().unwrap();
            assert!(!excluded.contains(&group));
            let target = s["sets"].as_u64().unwrap();
            assert!(target > 0);
            if let Some(cap) = input["limits"][group].as_u64() {
                assert!(result["volume"][group].as_u64().unwrap_or(0) + target <= cap)
            }
            let station = s["gear"].as_str().unwrap();
            let allowed = if station == "body" {
                json!([0])
            } else {
                gear[station].clone()
            };
            assert!(!allowed.is_null());
            let load = s["grams"]
                .as_u64()
                .unwrap_or_else(|| allowed[0].as_u64().unwrap());
            assert!(allowed.as_array().unwrap().contains(&json!(load)));
            if station == "dumbbells" && profile == 2 {
                assert!(load <= 19072)
            }
            if energy == "low" {
                assert_eq!(target, 1);
                assert_ne!(s["reason"], "advance")
            }
            if matches!(
                s["reason"].as_str(),
                Some("advance" | "rep" | "rebuild" | "extend")
            ) {
                progress += 1
            }
            if s["reason"] == "ease" {
                relief += 1
            }
            for i in 0..target {
                if d % 13 == 0 && i > 0 {
                    break;
                }
                rows.push(json!({"id":s["id"],"grams":load,"reps":s["reps"],"rir":if d%10==0{0}else{3},"target":target}))
            }
        }
        if !rows.is_empty() {
            active += 1;
            total += rows.len();
            log.push((d, json!({"location":place,"sets":rows})));
        }
    }
    assert!(active > 30 && pauses > 10 && total >= active);
    assert!(progress > 0);
    if profile == 1 {
        assert!(progress > 0 && relief > 0)
    }
    println!(
        "profile={profile} days=84 active={active} sets={total} pauses={pauses} changes={swaps} progress={progress} ease={relief}"
    );
}
#[test]
fn starting_without_equipment() {
    run(0)
}
#[test]
fn strength_gym() {
    run(1)
}
#[test]
fn return_home_and_park() {
    run(2)
}
#[test]
fn match_days() {
    run(3)
}

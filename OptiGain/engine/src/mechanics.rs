//! External torque due to one mass, not a prediction of tissue tolerance.
use serde::Deserialize;
use serde_json::{Value, json};
#[derive(Deserialize)]
struct Lever {
    grams: u32,
    radius_mm: u32,
    #[serde(default)]
    upper_mm: Option<u16>,
    #[serde(default)]
    upper_angle: u16,
    angle: u16,
    #[serde(default)]
    start_angle: u16,
    compare_grams: Option<u32>,
}
pub fn demand(data: Value) -> Result<Value, String> {
    let Lever {
        upper_mm,
        upper_angle,
        grams,
        radius_mm,
        angle,
        start_angle,
        compare_grams,
    } = serde_json::from_value(data).map_err(|_| "invalid_lever")?;
    if compare_grams.is_some_and(|g| g > 50000)
        || upper_angle > 90
        || upper_mm.is_some_and(|v| !(100..=600).contains(&v))
        || grams > 50000
        || !(100..=600).contains(&radius_mm)
        || angle > 160
        || start_angle > 160
    {
        return Err("invalid_lever".into());
    }
    let force = f64::from(grams) * 9.80665 / 1000.;
    let radius = f64::from(radius_mm) / 1000.;
    let curve: Vec<f64> = (0..=160)
        .map(|a| force * radius * f64::from(a).to_radians().sin())
        .collect();
    let horizontal = radius * f64::from(angle).to_radians().sin();
    // Signed potential-energy change of the load between two positions.
    let rise =
        radius * (f64::from(start_angle).to_radians().cos() - f64::from(angle).to_radians().cos());
    let peak_angle = 90u16.clamp(angle.min(start_angle), angle.max(start_angle));
    let comparison = compare_grams.map(|mass| {
        let other_force = f64::from(mass) * 9.80665 / 1000.;
        let other_moment = other_force * horizontal;
        json!({
            "moment":other_moment,
            "peak":other_force*radius,
            "difference":curve[usize::from(angle)]-other_moment,
        })
    });
    let upper = f64::from(upper_mm.unwrap_or(300)) / 1000.;
    let tilt = f64::from(upper_angle).to_radians();
    let elbow_x = upper * tilt.sin();
    let elbow_y = upper * tilt.cos();
    let grip_x = elbow_x + horizontal;
    let grip_y = elbow_y + radius * f64::from(angle).to_radians().cos();
    Ok(json!({
        "chain":{"elbowX":elbow_x,"elbowY":elbow_y,"gripX":grip_x,"gripY":grip_y,"shoulder":force*grip_x},
        "force":force, "horizontal":horizontal, "moment":curve[usize::from(angle)],
        "arc":{"rise":rise,"energy":force*rise,"peakAngle":peak_angle,"peak":curve[usize::from(peak_angle)]},
        "peak":curve[90], "curve":curve, "comparison":comparison,
        "sensitivity":force*f64::from(angle).to_radians().sin()*0.01
    }))
}
#[cfg(test)]
mod tests {
    use super::*;
    fn calc(g: u32, r: u32, a: u16) -> Value {
        demand(json!({"grams":g,"radius_mm":r,"angle":a})).unwrap()
    }
    #[test]
    fn joint_offsets() {
        for (tilt, expected) in [(0, 0.35), (30, 0.5), (90, 0.65)] {
            let v = demand(
                json!({"grams":5000,"radius_mm":350,"upper_mm":300,"upper_angle":tilt,"angle":90}),
            )
            .unwrap();
            assert!(
                (v["chain"]["shoulder"].as_f64().unwrap() - expected * 5. * 9.80665).abs() < 1e-8
            );
            assert_eq!(v["moment"], calc(5000, 350, 90)["moment"]);
        }
        assert!(demand(json!({"grams":5000,"radius_mm":350,"upper_mm":0,"angle":90})).is_err());
    }
    #[test]
    fn vertical_and_peak() {
        let sample = calc(5000, 350, 90);
        assert_eq!(sample["curve"][0], 0.);
        assert!((sample["moment"].as_f64().unwrap() - 17.1616375).abs() < 1e-10);
        assert_eq!(sample["peak"], sample["moment"]);
    }
    #[test]
    fn monotonic_scaling_and_symmetry() {
        let baseline = calc(10000, 250, 30);
        for (mass, radius, a) in [(20000, 250, 30), (10000, 500, 150)] {
            let scaled = calc(mass, radius, a);
            assert!(
                (scaled["moment"].as_f64().unwrap() - 2. * baseline["moment"].as_f64().unwrap())
                    .abs()
                    < 1e-9
            );
        }
    }
    #[test]
    fn perturbation_is_per_centimetre() {
        let a = calc(17000, 310, 47);
        let b = calc(17000, 320, 47);
        assert!(
            (b["moment"].as_f64().unwrap()
                - a["moment"].as_f64().unwrap()
                - a["sensitivity"].as_f64().unwrap())
            .abs()
                < 1e-10
        );
    }
    #[test]
    fn comparison_uses_identical_geometry() {
        for a in [0, 30, 90, 152] {
            let result=crate::dispatch(json!({"operation":"lever","grams":6000,"compare_grams":4000,"radius_mm":370,"angle":a})).unwrap();
            let delta = result["comparison"]["difference"].as_f64().unwrap();
            assert!((delta - calc(2000, 370, a)["moment"].as_f64().unwrap()).abs() < 1e-10);
        }
    }
    #[test]
    fn energy_is_signed_and_peak_is_bounded_by_the_arc() {
        let arc = |a: u16, b: u16| {
            demand(json!({"grams":5000,"radius_mm":350,"angle":b,"start_angle":a})).unwrap()["arc"]
                .clone()
        };
        let up = arc(0, 90);
        assert!((up["energy"].as_f64().unwrap() - 17.1616375).abs() < 1e-9);
        assert_eq!(arc(20, 60)["peakAngle"], 60);
        assert_eq!(arc(160, 120)["peakAngle"], 120);
        assert_eq!(arc(15, 145)["peakAngle"], 90);
        assert_eq!(arc(30, 30)["energy"], 0.);
        assert_eq!(
            arc(120, 30)["energy"].as_f64().unwrap(),
            -arc(30, 120)["energy"].as_f64().unwrap()
        );
        assert!(demand(json!({"grams":5000,"radius_mm":350,"angle":90,"start_angle":170})).is_err())
    }
    #[test]
    fn invalid_units_rejected() {
        for bad in [
            json!({"grams":5000,"compare_grams":50001,"radius_mm":300,"angle":90}),
            json!({"grams":50001,"radius_mm":300,"angle":90}),
            json!({"grams":5000,"radius_mm":35,"angle":90}),
            json!({"grams":5000,"radius_mm":350,"angle":161}),
            json!({"grams":-1}),
        ] {
            assert!(demand(bad).is_err())
        }
    }
}

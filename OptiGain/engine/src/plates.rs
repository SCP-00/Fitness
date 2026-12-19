//! Symmetric dumbbell assembly with one shared pool of discs.
//! Masses are in grams at the boundary. Round once, after adding both sleeves.
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::BTreeMap;

#[derive(Deserialize)]
struct Kit {
    handle: u32,
    capacity: u8,
    stock: [u8; 4],
}
const DECIMILLIGRAMS: [u64; 4] = [5_000_000, 12_500_000, 25_000_000, 45_359_237];
fn combinations(kit: &Kit, handles: u8) -> Vec<Value> {
    let counts = kit
        .stock
        .map(|count| (count / (2 * handles)).min(kit.capacity));
    let mut valid = BTreeMap::<u32, [u8; 4]>::new();
    for a in 0..=counts[0] {
        for b in 0..=counts[1] {
            for c in 0..=counts[2] {
                for d in 0..=counts[3] {
                    let side = [a, b, c, d];
                    let size = side.iter().sum::<u8>();
                    if size > kit.capacity {
                        continue;
                    }
                    let mass = side
                        .iter()
                        .zip(DECIMILLIGRAMS)
                        .map(|(&n, m)| u64::from(n) * 2 * m)
                        .sum::<u64>();
                    let grams = kit.handle + ((mass + 5000) / 10000) as u32;
                    let best = valid.entry(grams).or_insert(side);
                    if best.iter().sum::<u8>() > size {
                        *best = side
                    }
                }
            }
        }
    }
    valid
        .into_iter()
        .map(|(grams, side)| json!({"grams":grams,"side":side}))
        .collect()
}
pub fn assemble(input: Value) -> Result<Value, String> {
    let kit: Kit = serde_json::from_value(input).map_err(|_| "invalid_kit")?;
    if !(100..=10000).contains(&kit.handle)
        || !(1..=6).contains(&kit.capacity)
        || kit.stock.iter().any(|n| *n > 24)
    {
        return Err("invalid_kit".into());
    }
    Ok(json!({"dumbbells":combinations(&kit,2),"single":combinations(&kit,1)}))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn original_inventory() {
        let levels = assemble(json!({"handle":1500,"capacity":4,"stock":[4,4,4,4]})).unwrap();
        for (k, count, max, recipe) in [
            ("dumbbells", 16, 19072, [1, 1, 1, 1]),
            ("single", 41, 29644, [0, 0, 2, 2]),
        ] {
            let rows = levels[k].as_array().unwrap();
            assert_eq!(rows.len(), count);
            assert_eq!(rows.last().unwrap(), &json!({"grams":max,"side":recipe}));
            assert!(
                rows.windows(2)
                    .all(|pair| pair[0]["grams"].as_u64() < pair[1]["grams"].as_u64())
            );
        }
    }
    #[test]
    fn asymmetric_leftovers_never_spent() {
        for capacity in 1..=6 {
            for stock in [[0, 1, 2, 3], [3, 7, 0, 4], [24, 24, 24, 24], [1, 1, 1, 1]] {
                let levels =
                    assemble(json!({"handle":1100,"capacity":capacity,"stock":stock})).unwrap();
                for (mode, sides) in [("dumbbells", 4), ("single", 2)] {
                    for row in levels[mode].as_array().unwrap() {
                        let counts = row["side"]
                            .as_array()
                            .unwrap()
                            .iter()
                            .map(|n| n.as_u64().unwrap())
                            .collect::<Vec<_>>();
                        assert!(counts.iter().sum::<u64>() <= capacity);
                        assert!(
                            counts
                                .iter()
                                .zip(stock)
                                .all(|(n, total)| n * sides <= total)
                        );
                    }
                }
            }
        }
    }
    #[test]
    fn rejects_invalid_inventory() {
        for stock in [
            json!([25, 0, 0, 0]),
            json!([0, 1, -1, 0]),
            json!([2, 4, 6]),
            json!([4, 4, 4, 1.5]),
        ] {
            assert!(assemble(json!({"handle":1500,"capacity":4,"stock":stock})).is_err())
        }
    }
}

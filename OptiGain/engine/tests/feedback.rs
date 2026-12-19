use serde_json::{json,Value};

fn plan(focus:&str,minutes:u16,history:Vec<Value>,loads:Vec<u32>) -> Value {
    training_engine::plan(json!({
        "goal":"muscle","condition":3,"technique":3,"energy":"ready","minutes":minutes,
        "focus":focus,"location":"home","blocked":[],"gear":{"bar":[0],"dumbbells":loads},
        "preferred":{"pull":"pullup","calves":"dbcalf"},"history":history
    })).unwrap()
}
fn session(days:u32,id:&str,grams:u32,reps:u32,rir:Option<u8>)->Value {
    let row=json!({"id":id,"grams":grams,"reps":reps,"target":3,"rir":rir});
    json!({"location":"home","days":days,"sets":[row,row,row]})
}
#[test]
fn vertical_rest_spends_real_time(){
    for (reps,rest) in [(5,180),(8,150),(15,150)] {
        for m in [5,10,15,30,60]{
            let p=plan("pull",m,vec![session(3,"pullup",0,reps,Some(2))],vec![10000]);
            assert_eq!(p["slots"][0]["rest"],rest);
            let total=120+p["slots"].as_array().unwrap().iter().map(|s|{
                let n=s["sets"].as_u64().unwrap();
                60+n*60+(n-1)*s["rest"].as_u64().unwrap()
            }).sum::<u64>();
            assert_eq!(p["seconds"],total);
            assert!(total<=u64::from(m)*60);
        }
    }
}
#[test]
fn high_reps_need_confirmation_and_available_load(){
    let high=|rir|vec![session(3,"dbcalf",10000,20,rir),session(8,"dbcalf",10000,21,rir)];
    for (rir,loads,reason) in [(Some(3),vec![10000,10500],"advance"),(Some(3),vec![10000],"limit"),(None,vec![10000,10500],"hold"),(Some(3),vec![10000,12500],"gap")]{
        let p=plan("calves",60,high(rir),loads);
        assert_eq!(p["slots"][0]["reason"],reason);
    }
}

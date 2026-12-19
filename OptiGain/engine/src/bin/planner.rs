fn main() {
    let data: serde_json::Value = serde_json::from_reader(std::io::stdin()).expect("JSON input");
    match training_engine::dispatch(data) {
        Ok(p) => println!("{p}"),
        Err(e) => {
            eprintln!("{e}");
            std::process::exit(1)
        }
    }
}

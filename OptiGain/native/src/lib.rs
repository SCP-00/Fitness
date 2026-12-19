mod protection;
mod vault;
#[tauri::command]
fn finish_close(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn plan(input: serde_json::Value) -> Result<serde_json::Value, String> {
    training_engine::dispatch(input)
}
#[tauri::command]
fn studio_ready(app: tauri::AppHandle, code: i32) {
    if std::env::args_os().any(|s| s == "--smoke") && std::env::args_os().any(|s| s == "--studio") {
        app.exit(code);
    }
}
#[tauri::command]
fn rendered(app: tauri::AppHandle) {
    #[cfg(desktop)]
    if std::env::args_os().any(|s| s == "--smoke") {
        if std::env::args_os().any(|s| s == "--studio") {
            use tauri::Manager;
            if let Some(w) = app.get_webview_window("main") {
                let _=w.eval(r##"(()=>{const b=document.createElement("button"); b.dataset.studio="pullup";document.body.append(b);b.click();const started=Date.now();const check=setInterval(()=>{
                const viewport=document.querySelector("#viewport");
                const code=!viewport?3:viewport.dataset.ready?0:viewport.querySelector("canvas")?5:4;
                if(!code||Date.now()-started>15000){clearInterval(check);window.__TAURI__.core.invoke("studio_ready",{code})}
                },150)})()"##);
            }
            return;
        }
        app.exit(0);
    }
    #[cfg(mobile)]
    let _ = app;
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    #[cfg(desktop)]
    let context = {
        let mut context = context;
        // Tauri creates the default data directory before WebView2 reads its
        // environment. Keep smoke runs isolated even at this earlier stage.
        if std::env::args_os().any(|s| s == "--smoke") {
            context.config_mut().app.windows[0].create = false;
        }
        context
    };
    tauri::Builder::default()
        .on_window_event(|window, event| {
            #[cfg(desktop)]
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                use tauri::Manager;
                if let Some(web) = window.get_webview_window("main") {
                    // Only a healthy renderer can drain queued writes. Allow an explicit retry.
                    static CLOSING: std::sync::atomic::AtomicBool =
                        std::sync::atomic::AtomicBool::new(false);
                    if !CLOSING.swap(true, std::sync::atomic::Ordering::SeqCst)
                        && web
                            .eval("window.dispatchEvent(new Event('freebody-close'))")
                            .is_ok()
                    {
                        api.prevent_close();
                    }
                }
            }
        })
        .setup(|app| {
            #[cfg(desktop)]
            if std::env::args_os().any(|s| s == "--smoke") {
                let dir =
                    std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").ok_or("missing_test_profile")?;
                tauri::WebviewWindowBuilder::from_config(
                    app.handle(),
                    &app.config().app.windows[0],
                )?
                .data_directory(dir.into())
                .visible(false)
                .build()?;
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(25));
                    handle.exit(2);
                });
            }
            #[cfg(mobile)]
            let _ = app;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            plan,
            finish_close,
            rendered,
            studio_ready,
            vault::local_data,
            vault::checkpoint,
            vault::erase_profile,
            vault::create_point,
            vault::points,
            save_portable,
            vault::preview_point
        ])
        .run(context)
        .expect("No se pudo iniciar OptiGain");
}

// Accept only the encrypted portable envelope or our single-entry ZIP.
// The WebView never supplies a filesystem path.
#[tauri::command]
fn save_portable(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    use tauri::Manager;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("invalid_body".into());
    };
    let folder = app.path().download_dir().map_err(|_| "downloads")?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH).map_err(|_| "clock")?.as_secs();
    write_portable(&folder, bytes, stamp).map(|p| p.to_string_lossy().into_owned())
}

fn write_portable(folder: &std::path::Path, bytes: &[u8], stamp: u64) -> Result<std::path::PathBuf,String> {
    use std::io::{Read, Seek, Write};
    let ext = if bytes.starts_with(b"FBB1") && (49..=67108864).contains(&bytes.len()) {
        "fbb"
    } else if bytes.starts_with(b"PK\x03\x04") && (171..=67108986).contains(&bytes.len())
        && bytes.get(30..46) == Some(&b"OptiGain.fbbFBB1"[..]) {
        "zip"
    } else {
        return Err("invalid_backup".into());
    };
    for i in 0..100 {
        let path = folder.join(format!("OptiGain-{stamp}-{i:02}.{ext}"));
        let mut f = match std::fs::OpenOptions::new().read(true).write(true).create_new(true).open(&path) {
            Ok(file) => file,
            Err(e) if e.kind()==std::io::ErrorKind::AlreadyExists => continue,
            Err(_) => return Err("downloads".into()),
        };
        f.write_all(bytes).and_then(|_| f.sync_all()).and_then(|_| f.rewind())
            .map_err(|_| "incomplete")?;
        let mut block = [0u8;8192];
        for part in bytes.chunks(block.len()) {
            f.read_exact(&mut block[..part.len()]).map_err(|_| "incomplete")?;
            if &block[..part.len()] != part { return Err("incomplete".into()); }
        }
        return Ok(path);
    }
    Err("busy".into())
}

use serde_json::{json, Value};
use std::{
    fs::{self, File, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    sync::OnceLock,
    time::{SystemTime, UNIX_EPOCH},
};

type Fallible<T> = Result<T, String>;
fn message(e: impl std::fmt::Display) -> String {
    e.to_string()
}
static LEASE: OnceLock<File> = OnceLock::new();

// Version 2 is the storage envelope. The validated payload retains schema 1.
const HEADER: &[u8] = b"FreeBody\x02";
fn seal(bytes: &[u8]) -> Fallible<Vec<u8>> {
    let mut data = HEADER.to_vec();
    data.extend(crate::protection::transform(bytes, true)?);
    Ok(data)
}
fn open_bytes(bytes: &[u8]) -> Fallible<Vec<u8>> {
    let payload = bytes.strip_prefix(HEADER).ok_or("unknown_envelope")?;
    crate::protection::transform(payload, false)
}
fn read(file: &Path) -> Fallible<Value> {
    let bytes = fs::read(file).map_err(message)?;
    serde_json::from_slice(&open_bytes(&bytes)?).map_err(message)
}
fn migrate(old: &Path, dir: &Path) -> Fallible<()> {
    if dir.try_exists().map_err(message)? {
        return Ok(());
    }
    let stage = dir.with_file_name(format!(
        "staging-{}-{}",
        std::process::id(),
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(message)?
            .as_nanos()
    ));
    fs::create_dir(&stage).map_err(message)?;
    let mut paths = vec![
        PathBuf::from("latest.json"),
        PathBuf::from("previous.json"),
        PathBuf::from("import.json"),
    ];
    let points = old.join("points");
    if points.try_exists().map_err(message)? {
        fs::create_dir(stage.join("points")).map_err(message)?;
        for entry in fs::read_dir(points).map_err(message)? {
            let entry = entry.map_err(message)?;
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) == Some("json")
                && path
                    .file_stem()
                    .and_then(|s| s.to_str()?.parse::<u64>().ok())
                    .is_some()
            {
                paths.push(PathBuf::from("points").join(entry.file_name()));
            }
        }
    }
    let mut files = 0;
    for relative in paths {
        let source = old.join(&relative);
        if !source.try_exists().map_err(message)? {
            continue;
        }
        let bytes = fs::read(source).map_err(message)?;
        let target = stage.join(relative);
        atomic(&target, &seal(&bytes)?)?;
        if open_bytes(&fs::read(&target).map_err(message)?)? != bytes {
            return Err("migration_mismatch".into());
        }
        files += 1;
    }
    recover(&stage)?;
    if stage.join("import.json").exists() {
        read(&stage.join("import.json"))?;
    }
    atomic(&stage.join("schema"), format!("2 {files}").as_bytes())?;
    fs::rename(stage, dir).map_err(message)
}
fn root() -> Fallible<PathBuf> {
    let exe = std::env::current_exe().map_err(message)?;
    let old = exe.parent().ok_or("missing_parent")?.join("private");
    let base = if std::env::args_os().any(|s| s == "--smoke") {
        PathBuf::from(std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").ok_or("missing_test_profile")?)
            .join("isolated")
    } else {
        PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("missing_localappdata")?)
            .join("FreeBody")
    };
    fs::create_dir_all(&base).map_err(message)?;
    if LEASE.get().is_none() {
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(base.join("active.lock"))
            .map_err(message)?;
        file.try_lock().map_err(|_| "already_open".to_owned())?;
        LEASE.set(file).map_err(|_| "already_open".to_owned())?;
    }
    let dir = base.join("vault");
    let hint = base.join("legacy-source.txt");
    if !dir.try_exists().map_err(message)? && hint.try_exists().map_err(message)? {
        let src = PathBuf::from(fs::read_to_string(&hint).map_err(message)?);
        if !src.is_absolute()
            || src.file_name() != Some(std::ffi::OsStr::new("private"))
            || !src.is_dir()
        {
            return Err("legacy_source_missing".into());
        }
        migrate(&src, &dir)?;
        let _ = fs::remove_file(hint);
    } else {
        migrate(&old, &dir)?;
    }
    let schema = fs::read_to_string(dir.join("schema")).map_err(message)?;
    if !schema.starts_with("2 ") {
        return Err("newer_version".into());
    }
    Ok(dir)
}

fn validate(value: Value) -> Fallible<Value> {
    let state = &value["state"];
    if value["version"] != 1
        || !state["entries"].is_array()
        || !state["history"].is_array()
        || !state["gear"].is_object()
        || !state["location"].is_string()
        || !state["goal"].is_string()
        || !(state["live"].is_null()
            || (state["live"]["plan"]["slots"].is_array()
                && state["live"]["session"]["sets"].is_array()))
    {
        return Err("incompatible_state".into());
    }
    Ok(value)
}
fn recover(dir: &Path) -> Fallible<(Value, bool)> {
    let latest = dir.join("latest.json");
    let previous = dir.join("previous.json");
    if latest.try_exists().map_err(message)? {
        match read(&latest) {
            Ok(snapshot) if snapshot["version"].as_u64().is_some_and(|v| v > 1) => {
                return Err("newer_version".into())
            }
            Ok(snapshot) if validate(snapshot.clone()).is_ok() => return Ok((snapshot, false)),
            _ => (),
        }
    } else if !previous.try_exists().map_err(message)? {
        return Ok((Value::Null, false));
    }
    Ok((validate(read(&previous)?)?, true))
}
#[tauri::command]
pub fn local_data() -> Fallible<Value> {
    let dir = root()?;
    let import = dir.join("import.json");
    let seed = if import.try_exists().map_err(message)? {
        read(&import)?
    } else {
        Value::Null
    };
    let (snapshot, recovered) = recover(&dir)?;
    // A local, optional reconciliation file stays outside the installer and backups.
    let review = if std::env::args_os().any(|s| s == "--smoke") {
        None
    } else {
        std::env::current_exe().ok().and_then(|exe| {
            let file = exe.parent()?.join("private/session-review.json");
            let meta = fs::symlink_metadata(&file).ok()?;
            if !meta.is_file() || meta.len() > 65536 {
                return None;
            }
            serde_json::from_slice::<Value>(&fs::read(file).ok()?).ok()
        })
    };
    let seed = if seed.is_null() && review.is_some() && snapshot["state"]["archive"].is_null() {
        std::env::current_exe()
            .ok()
            .and_then(|exe| {
                let path = exe.parent()?.join("private/import.json");
                let meta = fs::symlink_metadata(&path).ok()?;
                if !meta.is_file() || meta.len() > 8_388_608 {
                    return None;
                }
                serde_json::from_slice::<Value>(&fs::read(path).ok()?).ok()
            })
            .unwrap_or(Value::Null)
    } else {
        seed
    };
    // Optional, user-bound migration next to the project launcher, never bundled.
    let bite = if recovered
        || dir.join("bitepal-v1.applied").exists()
        || std::env::args_os().any(|s| s == "--smoke")
    {
        None
    } else {
        std::env::current_exe().ok().and_then(|exe| {
            let path = exe.parent()?.join("private/bitepal-seed.bin");
            let meta = fs::symlink_metadata(&path).ok()?;
            if !meta.is_file() || meta.len() > 131072 {
                return None;
            }
            read(&path).ok()
        })
    };
    Ok(json!({"seed":seed,"snapshot":snapshot,"recovered":recovered,"review":review,"bite":bite}))
}
#[cfg(test)]
thread_local! {
    static INJECT_FULL:std::cell::Cell<bool>=const {std::cell::Cell::new(false)};
    static INTERRUPT:std::cell::Cell<bool>=const {std::cell::Cell::new(false)};
}
fn atomic(file: &Path, bytes: &[u8]) -> Fallible<()> {
    let temp = file.with_extension(format!("{}.tmp", std::process::id()));
    let mut out = File::create(&temp).map_err(message)?;
    #[cfg(test)]
    if file.file_name() == Some(std::ffi::OsStr::new("latest.json"))
        && INJECT_FULL.with(|f| f.get())
    {
        out.write_all(&bytes[..bytes.len() / 2]).map_err(message)?;
        return Err(message(std::io::Error::from(
            std::io::ErrorKind::StorageFull,
        )));
    }
    out.write_all(bytes).map_err(message)?;
    out.sync_all().map_err(message)?;
    drop(out);
    #[cfg(test)]
    if file.file_name() == Some(std::ffi::OsStr::new("latest.json")) && INTERRUPT.with(|f| f.get())
    {
        std::process::exit(73)
    }
    fs::rename(temp, file).map_err(message)
}
fn save(dir: &Path, snapshot: Value) -> Fallible<()> {
    let value = validate(snapshot)?;
    let latest = dir.join("latest.json");
    if latest.try_exists().map_err(message)? {
        let bytes = fs::read(&latest).map_err(message)?;
        if let Ok(old) = read(&latest) {
            if old["version"].as_u64().is_some_and(|v| v > 1) {
                return Err("newer_version".into());
            }
            if old == value {
                return Ok(());
            }
            if validate(old).is_ok() {
                atomic(&dir.join("previous.json"), &bytes)?
            } else {
                atomic(&dir.join("damaged.json"), &bytes)?
            }
        } else {
            atomic(&dir.join("damaged.json"), &bytes)?
        }
    }
    atomic(
        &latest,
        &seal(&serde_json::to_vec(&value).map_err(message)?)?,
    )
}
#[tauri::command]
pub fn checkpoint(snapshot: Value) -> Fallible<()> {
    let dir = root()?;
    let applied = snapshot["state"]["biteImported"].is_u64();
    save(&dir, snapshot)?;
    let marker = dir.join("bitepal-v1.applied");
    if applied && !marker.exists() {
        atomic(&marker, b"1")?;
    }
    Ok(())
}
fn preserve(dir: &Path, snapshot: Value) -> Fallible<u64> {
    let value = validate(snapshot)?;
    let bytes = serde_json::to_vec(&value).map_err(message)?;
    let folder = dir.join("points");
    fs::create_dir_all(&folder).map_err(message)?;
    let mut stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(message)?
        .as_millis() as u64;
    while folder
        .join(format!("{stamp}.json"))
        .try_exists()
        .map_err(message)?
    {
        stamp += 1
    }
    let file = folder.join(format!("{stamp}.json"));
    atomic(&file, &seal(&bytes)?)?;
    if read(&file)? != value {
        return Err("verification_failed".into());
    }
    Ok(stamp)
}
#[tauri::command]
pub fn create_point(snapshot: Value) -> Fallible<u64> {
    preserve(&root()?, snapshot)
}
#[tauri::command]
pub fn points() -> Fallible<Vec<u64>> {
    let folder = root()?.join("points");
    if !folder.try_exists().map_err(message)? {
        return Ok(Vec::new());
    }
    let mut dates = Vec::new();
    for entry in fs::read_dir(folder).map_err(message)? {
        let file = entry.map_err(message)?.path();
        if file.extension().and_then(|s| s.to_str()) != Some("json") {
            continue;
        }
        if let Some(stamp) = file
            .file_stem()
            .and_then(|s| s.to_str())
            .and_then(|s| s.parse::<u64>().ok())
        {
            dates.push(stamp);
        }
    }
    dates.sort_unstable_by(|a, b| b.cmp(a));
    Ok(dates)
}
#[tauri::command]
pub fn preview_point(stamp: u64) -> Fallible<Value> {
    validate(read(&root()?.join("points").join(format!("{stamp}.json")))?)
}
fn erase_records(dir: &Path, confirmation: &str) -> Fallible<()> {
    if confirmation != "BORRAR" {
        return Err("confirmation_required".into());
    }
    let points = dir.join("points");
    if points.try_exists().map_err(message)? {
        if points.is_symlink() {
            return Err("invalid_directory".into());
        }
        for entry in fs::read_dir(points).map_err(message)? {
            let path = entry.map_err(message)?.path();
            if path.extension().and_then(|s| s.to_str()) == Some("json")
                && path
                    .file_stem()
                    .and_then(|s| s.to_str()?.parse::<u64>().ok())
                    .is_some()
            {
                fs::remove_file(path).map_err(message)?;
            }
        }
    }
    for file in [
        "import.json",
        "damaged.json",
        "previous.json",
        "latest.json",
    ] {
        let path = dir.join(file);
        if path.try_exists().map_err(message)? {
            fs::remove_file(path).map_err(message)?;
        }
    }
    Ok(())
}
#[tauri::command]
pub fn erase_profile(confirmation: String) -> Fallible<()> {
    erase_records(&root()?, &confirmation)
}
#[cfg(test)]
mod tests {
    use super::*;
    struct Temp(PathBuf);
    impl Temp {
        fn new() -> Self {
            let suffix = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            let dir = std::env::temp_dir().join(format!(
                "OptiGainTemp-{}-{}",
                std::process::id(),
                suffix
            ));
            fs::create_dir(&dir).unwrap();
            Self(dir)
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn snapshot(n: u32) -> Value {
        json!({"version":1,"state":{"location":"home","goal":"muscle","gear":{},"history":[],"entries":[{"value":n}],"live":null}})
    }
    #[test]
    fn migration_is_private_and_idempotent() {
        let t = Temp::new();
        let dest = t.0.join("vault");
        fs::write(t.0.join("latest.json"), snapshot(5).to_string()).unwrap();
        fs::create_dir(t.0.join("points")).unwrap();
        fs::write(t.0.join("points/42.json"), snapshot(4).to_string()).unwrap();
        migrate(&t.0, &dest).unwrap();
        assert_eq!(read(&dest.join("points/42.json")).unwrap(), snapshot(4));
        assert_eq!(recover(&dest).unwrap().0, snapshot(5));
        assert_ne!(
            fs::read(dest.join("latest.json")).unwrap(),
            fs::read(t.0.join("latest.json")).unwrap()
        );
        save(&dest, snapshot(6)).unwrap();
        migrate(&t.0, &dest).unwrap();
        assert_eq!(recover(&dest).unwrap().0, snapshot(6));
        let mut data = fs::read(dest.join("latest.json")).unwrap();
        *data.last_mut().unwrap() ^= 1;
        fs::write(dest.join("latest.json"), data).unwrap();
        assert_eq!(recover(&dest).unwrap(), (snapshot(5), true));
    }
    #[test]
    fn migration_never_commits_bad_input() {
        let t = Temp::new();
        let dest = t.0.join("vault");
        fs::write(t.0.join("latest.json"), "{").unwrap();
        assert!(migrate(&t.0, &dest).is_err());
        assert!(!dest.exists());
        fs::write(t.0.join("previous.json"), snapshot(3).to_string()).unwrap();
        migrate(&t.0, &dest).unwrap();
        assert_eq!(recover(&dest).unwrap(), (snapshot(3), true));
    }
    #[test]
    fn storage_full_preserves_committed_profile() {
        let t = Temp::new();
        save(&t.0, snapshot(41)).unwrap();
        INJECT_FULL.with(|f| f.set(true));
        let failed = save(&t.0, snapshot(42));
        INJECT_FULL.with(|f| f.set(false));
        assert!(failed.is_err());
        assert_eq!(recover(&t.0).unwrap(), (snapshot(41), false));
        save(&t.0, snapshot(43)).unwrap();
        assert_eq!(read(&t.0.join("previous.json")).unwrap(), snapshot(41));
    }
    #[test]
    fn process_exit_before_rename_preserves_committed_profile() {
        const FLAG: &str = "OPTIGAIN_TEST_EXIT_BEFORE_RENAME";
        if std::env::var_os(FLAG).is_some() {
            let dir = std::env::current_dir().unwrap();
            assert!(dir.starts_with(std::env::temp_dir()));
            assert!(dir
                .file_name()
                .unwrap()
                .to_string_lossy()
                .starts_with("OptiGainTemp-"));
            assert_eq!(recover(&dir).unwrap(), (snapshot(51), false));
            INTERRUPT.with(|f| f.set(true));
            save(&dir, snapshot(52)).unwrap();
            panic!("exit point was missed");
        }
        let t = Temp::new();
        save(&t.0, snapshot(51)).unwrap();
        let status = std::process::Command::new(std::env::current_exe().unwrap())
            .current_dir(&t.0)
            .env(FLAG, "1")
            .args([
                "--exact",
                "vault::tests::process_exit_before_rename_preserves_committed_profile",
            ])
            .status()
            .unwrap();
        assert_eq!(status.code(), Some(73));
        assert_eq!(recover(&t.0).unwrap(), (snapshot(51), false));
        save(&t.0, snapshot(53)).unwrap();
        assert_eq!(recover(&t.0).unwrap(), (snapshot(53), false));
    }
    #[test]
    fn broken_latest_keeps_prior_revision() {
        let t = Temp::new();
        let root = &t.0;
        save(root, snapshot(5)).unwrap();
        save(root, snapshot(6)).unwrap();
        fs::write(root.join("latest.json"), b"{").unwrap();
        assert_eq!(recover(root).unwrap(), (snapshot(5), true));
        save(root, snapshot(7)).unwrap();
        assert_eq!(recover(root).unwrap(), (snapshot(7), false));
        assert_eq!(read(&root.join("previous.json")).unwrap(), snapshot(5));
        assert_eq!(fs::read(root.join("damaged.json")).unwrap(), b"{")
    }
    #[test]
    fn incompatible_file_not_replaced() {
        let t = Temp::new();
        let root = &t.0;
        let mut future = snapshot(8);
        future["version"] = json!(2);
        fs::write(
            root.join("latest.json"),
            seal(future.to_string().as_bytes()).unwrap(),
        )
        .unwrap();
        assert!(recover(root).is_err());
        assert!(save(root, snapshot(1)).is_err());
        assert_eq!(read(&root.join("latest.json")).unwrap(), future)
    }
    #[test]
    fn restore_points_are_distinct_and_immutable() {
        let t = Temp::new();
        let root = &t.0;
        let a = preserve(root, snapshot(5)).unwrap();
        let b = preserve(root, snapshot(7)).unwrap();
        assert_ne!(a, b);
        assert!(preserve(root, json!({})).is_err());
        assert_eq!(
            read(&root.join("points").join(format!("{a}.json"))).unwrap(),
            snapshot(5)
        )
    }

    #[test]
    fn erase_requires_confirmation_and_keeps_source() {
        let t = Temp::new();
        let dir = t.0.join("vault");
        fs::write(t.0.join("latest.json"), snapshot(5).to_string()).unwrap();
        migrate(&t.0, &dir).unwrap();
        preserve(&dir, snapshot(5)).unwrap();
        assert!(erase_records(&dir, "").is_err());
        assert!(dir.join("latest.json").exists());
        erase_records(&dir, "BORRAR").unwrap();
        migrate(&t.0, &dir).unwrap();
        assert_eq!(recover(&dir).unwrap().0, Value::Null);
        assert!(t.0.join("latest.json").exists());
        assert_eq!(fs::read_dir(dir.join("points")).unwrap().count(), 0);
    }
    #[test]
    fn writers_require_exclusive_lease() {
        let temp = Temp::new();
        let path = temp.0.join("active.lock");
        let first = File::create(&path).unwrap();
        first.try_lock().unwrap();
        let second = OpenOptions::new().write(true).open(&path).unwrap();
        assert!(second.try_lock().is_err());
        drop(first);
        second.try_lock().unwrap();
    }
}

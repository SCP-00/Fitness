//! Background training reminders: schedule file, Windows startup entry, tray
//! icon and native notification balloons. The schedule lives in its own
//! `reminder.json`; the vault and the user's history are never rewritten here.
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct TrainingDay {
    pub title: String,
    pub body: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ReminderConfig {
    pub time: String,
    pub startup: bool,
    pub days: BTreeMap<String, TrainingDay>,
    pub last_notified: String,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct SyncRequest {
    pub time: String,
    pub startup: bool,
    pub days: BTreeMap<String, TrainingDay>,
}

fn clean(value: &str, max: usize) -> String {
    value.trim().chars().take(max).collect()
}

pub fn parse_time(value: &str) -> Option<(u32, u32)> {
    let bytes = value.as_bytes();
    if bytes.len() != 5
        || bytes[2] != b':'
        || !bytes[0].is_ascii_digit()
        || !bytes[1].is_ascii_digit()
        || !bytes[3].is_ascii_digit()
        || !bytes[4].is_ascii_digit()
    {
        return None;
    }
    let hour = value[0..2].parse::<u32>().ok()?;
    let minute = value[3..5].parse::<u32>().ok()?;
    (hour <= 23 && minute <= 59).then_some((hour, minute))
}

pub fn valid_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() != 10
        || bytes[4] != b'-'
        || bytes[7] != b'-'
        || !bytes
            .iter()
            .enumerate()
            .all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit())
    {
        return false;
    }
    matches!(
        (value[0..4].parse::<u32>(), value[5..7].parse::<u32>(), value[8..10].parse::<u32>()),
        (Ok(2000..=2999), Ok(1..=12), Ok(1..=31))
    )
}

/// Build the validated schedule from a frontend request. Keeps the previous
/// notification mark so one calendar day never triggers twice.
pub fn build_config(
    current: &ReminderConfig,
    request: &SyncRequest,
) -> Result<ReminderConfig, String> {
    let time = request.time.trim().to_string();
    if !time.is_empty() && parse_time(&time).is_none() {
        return Err("invalid_time".into());
    }
    let mut days = BTreeMap::new();
    if !time.is_empty() {
        for (date, day) in request
            .days
            .iter()
            .filter(|(date, _)| valid_date(date))
            .take(14)
        {
            let title = clean(&day.title, 60);
            let body = clean(&day.body, 180);
            if title.is_empty() || body.is_empty() {
                continue;
            }
            days.insert(date.clone(), TrainingDay { title, body });
        }
    }
    Ok(ReminderConfig {
        startup: request.startup && !time.is_empty(),
        last_notified: if time.is_empty() {
            String::new()
        } else {
            current.last_notified.clone()
        },
        time,
        days,
    })
}

pub fn due<'a>(
    config: &'a ReminderConfig,
    date: &str,
    minutes: u32,
) -> Option<&'a TrainingDay> {
    if config.time.is_empty() || config.last_notified == date {
        return None;
    }
    let (hour, minute) = parse_time(&config.time)?;
    if minutes < hour * 60 + minute {
        return None;
    }
    config.days.get(date)
}

pub fn mark_notified(config: &mut ReminderConfig, date: &str) {
    config.last_notified = date.to_string();
}

pub fn load_config(path: &Path) -> ReminderConfig {
    std::fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

pub fn save_config(path: &Path, config: &ReminderConfig) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|_| "reminder_folder".to_string())?;
    }
    let bytes = serde_json::to_vec_pretty(config).map_err(|_| "reminder_encode".to_string())?;
    let temp = path.with_extension(format!("{}.tmp", std::process::id()));
    std::fs::write(&temp, &bytes).map_err(|_| "reminder_write".to_string())?;
    std::fs::rename(&temp, path).map_err(|_| {
        let _ = std::fs::remove_file(&temp);
        "reminder_save".to_string()
    })
}

pub fn autostart_command(exe: &Path) -> String {
    format!("\"{}\" --background", exe.display())
}

#[cfg(windows)]
pub fn set_autostart(enabled: bool) -> Result<(), String> {
    use windows_sys::Win32::Foundation::ERROR_FILE_NOT_FOUND;
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_SET_VALUE, REG_SZ,
    };
    let sub = wide("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
    let mut key: HKEY = std::ptr::null_mut();
    let status =
        unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, sub.as_ptr(), 0, KEY_SET_VALUE, &mut key) };
    if status != 0 {
        return Err(format!("registry_open_{status}"));
    }
    let name = wide("OptiGain");
    let status = if enabled {
        let exe = std::env::current_exe().map_err(|_| "current_exe".to_string())?;
        let command = wide(&autostart_command(&exe));
        unsafe {
            RegSetValueExW(
                key,
                name.as_ptr(),
                0,
                REG_SZ,
                command.as_ptr() as *const u8,
                (command.len() * std::mem::size_of::<u16>()) as u32,
            )
        }
    } else {
        let result = unsafe { RegDeleteValueW(key, name.as_ptr()) };
        if result == ERROR_FILE_NOT_FOUND {
            0
        } else {
            result
        }
    };
    unsafe { RegCloseKey(key) };
    if status == 0 {
        Ok(())
    } else {
        Err(format!("registry_write_{status}"))
    }
}

#[cfg(not(windows))]
pub fn set_autostart(_enabled: bool) -> Result<(), String> {
    Ok(())
}

fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

fn is_smoke() -> bool {
    std::env::args_os().any(|s| s == "--smoke")
}

fn config_path() -> PathBuf {
    if is_smoke() {
        if let Some(dir) = std::env::var_os("WEBVIEW2_USER_DATA_FOLDER") {
            return PathBuf::from(dir).join("isolated").join("reminder.json");
        }
    }
    if let Some(base) = std::env::var_os("LOCALAPPDATA") {
        PathBuf::from(base).join("FreeBody").join("reminder.json")
    } else {
        std::env::temp_dir().join("OptiGain").join("reminder.json")
    }
}

#[cfg(windows)]
fn local_now() -> (String, u32) {
    use windows_sys::Win32::Foundation::SYSTEMTIME;
    use windows_sys::Win32::System::SystemInformation::GetLocalTime;
    let mut st: SYSTEMTIME = unsafe { std::mem::zeroed() };
    unsafe { GetLocalTime(&mut st) };
    (
        format!("{:04}-{:02}-{:02}", st.wYear, st.wMonth, st.wDay),
        u32::from(st.wHour) * 60 + u32::from(st.wMinute),
    )
}

#[cfg(not(windows))]
fn local_now() -> (String, u32) {
    ("1970-01-01".into(), 0)
}

#[derive(Clone)]
pub struct Manager {
    config: Arc<Mutex<ReminderConfig>>,
    path: PathBuf,
    smoke: bool,
}

impl Manager {
    pub fn new(smoke: bool) -> Self {
        let path = config_path();
        Self {
            config: Arc::new(Mutex::new(load_config(&path))),
            path,
            smoke,
        }
    }
    pub fn sync(&self, request: SyncRequest) -> Result<(), String> {
        let mut guard = self.config.lock().map_err(|_| "reminder_busy".to_string())?;
        let next = build_config(&guard, &request)?;
        if !self.smoke {
            set_autostart(next.startup)?;
        }
        save_config(&self.path, &next)?;
        *guard = next;
        Ok(())
    }
    fn check_due(&self, date: &str, minutes: u32) -> Option<TrainingDay> {
        let mut guard = self.config.lock().ok()?;
        let day = due(&guard, date, minutes).cloned()?;
        mark_notified(&mut guard, date);
        let _ = save_config(&self.path, &guard);
        Some(day)
    }
}

#[tauri::command]
pub fn reminder_sync(state: tauri::State<'_, Manager>, request: SyncRequest) -> Result<(), String> {
    state.sync(request)
}

#[cfg(windows)]
pub fn remove_tray() {
    tray::remove();
}

#[cfg(not(windows))]
pub fn remove_tray() {}

#[cfg(windows)]
pub fn tray_ready() -> bool {
    tray::ready()
}

#[cfg(not(windows))]
pub fn tray_ready() -> bool {
    false
}

#[cfg(windows)]
pub fn start_tray(
    app: tauri::AppHandle,
    manager: Manager,
    icon: Option<(Vec<u8>, u32, u32)>,
) -> Result<(), String> {
    tray::start(app, manager, icon)
}

#[cfg(not(windows))]
pub fn start_tray(
    _app: tauri::AppHandle,
    _manager: Manager,
    _icon: Option<(Vec<u8>, u32, u32)>,
) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
mod tray {
    use super::{local_now, wide, Manager};
    use std::ptr::null;
    use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
    use std::sync::OnceLock;
    use tauri::Manager as TauriManager;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
    use windows_sys::Win32::Graphics::Gdi::{CreateBitmap, DeleteObject};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::Shell::{
        ExtractIconW, Shell_NotifyIconW, NIF_ICON, NIF_INFO, NIF_MESSAGE, NIF_TIP, NIIF_INFO,
        NIIF_RESPECT_QUIET_TIME, NIM_ADD, NIM_DELETE, NIM_MODIFY, NIN_BALLOONUSERCLICK,
        NOTIFYICONDATAW,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        AppendMenuW, CreateIconIndirect, CreatePopupMenu, CreateWindowExW, DefWindowProcW,
        DestroyMenu, DestroyWindow, DispatchMessageW, GetCursorPos, GetMessageW,
        LoadIconW, PostMessageW, PostQuitMessage, RegisterClassW, RegisterWindowMessageW,
        SetForegroundWindow, SetTimer, TrackPopupMenu, TranslateMessage,
        ICONINFO, IDI_APPLICATION, MF_SEPARATOR, MF_STRING, MSG, TPM_BOTTOMALIGN,
        TPM_RIGHTBUTTON, WM_APP, WM_COMMAND, WM_DESTROY, WM_LBUTTONDBLCLK, WM_LBUTTONUP,
        WM_NULL, WM_RBUTTONUP, WM_TIMER, WNDCLASSW,
    };

    const TRAY_ID: u32 = 1;
    const WM_TRAY: u32 = WM_APP + 1;
    const TIMER_ID: usize = 1;
    const MENU_OPEN: usize = 1;
    const MENU_QUIT: usize = 2;
    const TRAY_INTERVAL_MS: u32 = 15_000;

    static APP: OnceLock<tauri::AppHandle> = OnceLock::new();
    static MANAGER: OnceLock<Manager> = OnceLock::new();
    static ICON: AtomicIsize = AtomicIsize::new(0);
    static HWND_TRAY: AtomicIsize = AtomicIsize::new(0);
    static READY: AtomicBool = AtomicBool::new(false);

    pub fn ready() -> bool {
        READY.load(Ordering::SeqCst)
    }

    fn copy_wide(dst: &mut [u16], value: &str) {
        dst.fill(0);
        let limit = dst.len().saturating_sub(1);
        for (slot, unit) in dst.iter_mut().take(limit).zip(value.encode_utf16()) {
            *slot = unit;
        }
    }

    fn icon_from_rgba(data: Option<(Vec<u8>, u32, u32)>) -> Option<isize> {
        let (rgba, width, height) = data?;
        if width == 0 || height == 0 || rgba.len() < (width as usize * height as usize * 4) {
            return None;
        }
        let mut bgra = rgba;
        for pixel in bgra.chunks_exact_mut(4) {
            pixel.swap(0, 2);
        }
        let color = unsafe {
            CreateBitmap(
                width as i32,
                height as i32,
                1,
                32,
                bgra.as_ptr() as *const std::ffi::c_void,
            )
        };
        let mask = unsafe { CreateBitmap(width as i32, height as i32, 1, 1, null()) };
        if color.is_null() || mask.is_null() {
            return None;
        }
        let info = ICONINFO {
            fIcon: 1,
            xHotspot: 0,
            yHotspot: 0,
            hbmMask: mask,
            hbmColor: color,
        };
        let icon = unsafe { CreateIconIndirect(&info) };
        unsafe {
            DeleteObject(color as _);
            DeleteObject(mask as _);
        }
        (!icon.is_null()).then_some(icon as isize)
    }

    fn choose_icon(data: Option<(Vec<u8>, u32, u32)>) -> isize {
        let instance = unsafe { GetModuleHandleW(null()) };
        let extracted = unsafe { ExtractIconW(instance, null(), 0) };
        if !extracted.is_null() && extracted as isize != -1 {
            return extracted as isize;
        }
        if let Some(icon) = icon_from_rgba(data) {
            return icon;
        }
        let fallback = unsafe { LoadIconW(std::ptr::null_mut(), IDI_APPLICATION) };
        if fallback.is_null() {
            0
        } else {
            fallback as isize
        }
    }

    fn base_nid(hwnd: HWND) -> NOTIFYICONDATAW {
        let mut nid: NOTIFYICONDATAW = unsafe { std::mem::zeroed() };
        nid.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32;
        nid.hWnd = hwnd;
        nid.uID = TRAY_ID;
        nid
    }

    fn add_icon(hwnd: HWND) -> bool {
        let mut nid = base_nid(hwnd);
        nid.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
        nid.uCallbackMessage = WM_TRAY;
        nid.hIcon = ICON.load(Ordering::SeqCst) as _;
        copy_wide(&mut nid.szTip, "OptiGain · recordatorios de entrenamiento");
        let added = unsafe { Shell_NotifyIconW(NIM_ADD, &nid) } != 0;
        if added {
            READY.store(true, Ordering::SeqCst);
        }
        added
    }

    pub fn remove() {
        let hwnd = HWND_TRAY.load(Ordering::SeqCst) as HWND;
        if !hwnd.is_null() {
            let nid = base_nid(hwnd);
            unsafe {
                Shell_NotifyIconW(NIM_DELETE, &nid);
            }
        }
        READY.store(false, Ordering::SeqCst);
    }

    fn balloon(hwnd: HWND, title: &str, body: &str) {
        let mut nid = base_nid(hwnd);
        nid.uFlags = NIF_INFO;
        copy_wide(&mut nid.szInfoTitle, title);
        copy_wide(&mut nid.szInfo, body);
        nid.Anonymous.uTimeout = 10_000;
        nid.dwInfoFlags = NIIF_INFO | NIIF_RESPECT_QUIET_TIME;
        unsafe {
            Shell_NotifyIconW(NIM_MODIFY, &nid);
        }
    }

    fn show_main() {
        if let Some(app) = APP.get() {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
    }

    fn quit() {
        crate::EXITING.store(true, Ordering::SeqCst);
        remove();
        if let Some(app) = APP.get() {
            app.exit(0);
        }
    }

    fn check_due(hwnd: HWND) {
        let Some(manager) = MANAGER.get() else { return };
        let (date, minutes) = local_now();
        if let Some(day) = manager.check_due(&date, minutes) {
            balloon(hwnd, &day.title, &day.body);
        }
    }

    fn popup_menu(hwnd: HWND) {
        let open = wide("Abrir OptiGain");
        let quit_label = wide("Salir");
        unsafe {
            let menu = CreatePopupMenu();
            if menu.is_null() {
                return;
            }
            AppendMenuW(menu, MF_STRING, MENU_OPEN, open.as_ptr());
            AppendMenuW(menu, MF_SEPARATOR, 0, null());
            AppendMenuW(menu, MF_STRING, MENU_QUIT, quit_label.as_ptr());
            let mut point: POINT = std::mem::zeroed();
            GetCursorPos(&mut point);
            SetForegroundWindow(hwnd);
            TrackPopupMenu(
                menu,
                TPM_RIGHTBUTTON | TPM_BOTTOMALIGN,
                point.x,
                point.y,
                0,
                hwnd,
                null(),
            );
            PostMessageW(hwnd, WM_NULL, 0, 0);
            DestroyMenu(menu);
        }
    }

    unsafe extern "system" fn wndproc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        let taskbar = RegisterWindowMessageW(wide("TaskbarCreated").as_ptr());
        if msg == taskbar && msg != 0 {
            add_icon(hwnd);
            return 0;
        }
        match msg {
            WM_TRAY => {
                match (lparam & 0xffff) as u32 {
                    WM_LBUTTONUP | WM_LBUTTONDBLCLK | NIN_BALLOONUSERCLICK => show_main(),
                    WM_RBUTTONUP => popup_menu(hwnd),
                    _ => {}
                }
                0
            }
            WM_COMMAND => {
                match wparam & 0xffff {
                    MENU_OPEN => show_main(),
                    MENU_QUIT => quit(),
                    _ => {}
                }
                0
            }
            WM_TIMER => {
                check_due(hwnd);
                0
            }
            WM_DESTROY => {
                remove();
                PostQuitMessage(0);
                0
            }
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    pub fn start(
        app: tauri::AppHandle,
        manager: Manager,
        icon: Option<(Vec<u8>, u32, u32)>,
    ) -> Result<(), String> {
        APP.set(app).map_err(|_| "tray_initialized".to_string())?;
        MANAGER
            .set(manager)
            .map_err(|_| "tray_initialized".to_string())?;
        std::thread::Builder::new()
            .name("OptiGainTray".into())
            .spawn(move || unsafe {
                let icon_handle = choose_icon(icon);
                ICON.store(icon_handle, Ordering::SeqCst);
                let instance = GetModuleHandleW(null());
                let class_name = wide("OptiGainTrayWindow");
                let window_name = wide("OptiGain Tray");
                let wc = WNDCLASSW {
                    style: 0,
                    lpfnWndProc: Some(wndproc),
                    cbClsExtra: 0,
                    cbWndExtra: 0,
                    hInstance: instance,
                    hIcon: icon_handle as _,
                    hCursor: std::ptr::null_mut(),
                    hbrBackground: std::ptr::null_mut(),
                    lpszMenuName: null(),
                    lpszClassName: class_name.as_ptr(),
                };
                RegisterClassW(&wc);
                let hwnd = CreateWindowExW(
                    0,
                    class_name.as_ptr(),
                    window_name.as_ptr(),
                    0,
                    0,
                    0,
                    0,
                    0,
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                    instance,
                    null(),
                );
                if hwnd.is_null() {
                    return;
                }
                HWND_TRAY.store(hwnd as isize, Ordering::SeqCst);
                add_icon(hwnd);
                SetTimer(hwnd, TIMER_ID, TRAY_INTERVAL_MS, None);
                check_due(hwnd);
                let mut message: MSG = std::mem::zeroed();
                while GetMessageW(&mut message, std::ptr::null_mut(), 0, 0) > 0 {
                    TranslateMessage(&message);
                    DispatchMessageW(&message);
                }
                DestroyWindow(hwnd);
            })
            .map(|_| ())
            .map_err(|_| "tray_thread".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Temp(PathBuf);
    impl Temp {
        fn new() -> Self {
            let suffix = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let dir = std::env::temp_dir().join(format!(
                "OptiGainReminder-{}-{}",
                std::process::id(),
                suffix
            ));
            std::fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn request() -> SyncRequest {
        SyncRequest {
            time: "07:30".into(),
            startup: true,
            days: BTreeMap::from([
                (
                    "2026-12-28".into(),
                    TrainingDay {
                        title: "OptiGain · Entrenamiento de hoy".into(),
                        body: "Casa · 25 min. Toca para abrir tu sesión.".into(),
                    },
                ),
                (
                    "2026-12-30".into(),
                    TrainingDay {
                        title: "OptiGain · Sesión reprogramada".into(),
                        body: "Gimnasio · 60 min. Toca para abrir tu sesión.".into(),
                    },
                ),
            ]),
        }
    }

    #[test]
    fn only_fires_on_training_days_after_time_and_once_per_day() {
        let mut config = build_config(&ReminderConfig::default(), &request()).unwrap();
        assert!(due(&config, "2026-12-28", 7 * 60 + 29).is_none());
        assert!(due(&config, "2026-12-29", 8 * 60).is_none());
        let day = due(&config, "2026-12-28", 7 * 60 + 30).unwrap();
        assert_eq!(day.title, "OptiGain · Entrenamiento de hoy");
        mark_notified(&mut config, "2026-12-28");
        assert!(due(&config, "2026-12-28", 9 * 60).is_none());
        assert!(due(&config, "2026-12-30", 23 * 60).is_some());
        mark_notified(&mut config, "2026-12-30");
        assert!(due(&config, "2026-12-30", 23 * 60).is_none());
    }

    #[test]
    fn sync_rejects_bad_time_and_keeps_the_notified_mark() {
        let current = ReminderConfig {
            last_notified: "2026-12-28".into(),
            ..Default::default()
        };
        let mut bad = request();
        bad.time = "25:00".into();
        assert_eq!(build_config(&current, &bad).unwrap_err(), "invalid_time");
        bad.time = "7:30".into();
        assert_eq!(build_config(&current, &bad).unwrap_err(), "invalid_time");
        let next = build_config(&current, &request()).unwrap();
        assert_eq!(next.last_notified, "2026-12-28");
        assert!(next.startup);
        assert_eq!(next.days.len(), 2);
    }

    #[test]
    fn clearing_time_clears_schedule_and_notification_mark() {
        let current = build_config(&ReminderConfig::default(), &request()).unwrap();
        let next = build_config(
            &current,
            &SyncRequest {
                time: String::new(),
                startup: true,
                days: current.days.clone(),
            },
        )
        .unwrap();
        assert!(next.time.is_empty());
        assert!(!next.startup);
        assert!(next.days.is_empty());
        assert!(next.last_notified.is_empty());
        assert!(due(&next, "2026-12-28", 23 * 60).is_none());
    }

    #[test]
    fn sync_limits_dates_and_text_lengths() {
        let mut request = request();
        request.days.insert(
            "2026-13-40".into(),
            TrainingDay {
                title: "No válido".into(),
                body: "Tampoco".into(),
            },
        );
        request.days.insert(
            "2026-12-31".into(),
            TrainingDay {
                title: "x".repeat(200),
                body: "y".repeat(400),
            },
        );
        for day in 1..=20 {
            request.days.insert(
                format!("2027-01-{day:02}"),
                TrainingDay {
                    title: "Sesión".into(),
                    body: "Cuerpo completo".into(),
                },
            );
        }
        let config = build_config(&ReminderConfig::default(), &request).unwrap();
        assert_eq!(config.days.len(), 14);
        assert!(!config.days.contains_key("2026-13-40"));
        let long = &config.days["2026-12-31"];
        assert_eq!(long.title.chars().count(), 60);
        assert_eq!(long.body.chars().count(), 180);
    }

    #[test]
    fn corner_cases_for_time_and_date() {
        assert_eq!(parse_time("00:00"), Some((0, 0)));
        assert_eq!(parse_time("23:59"), Some((23, 59)));
        assert_eq!(parse_time("24:00"), None);
        assert_eq!(parse_time("07:60"), None);
        assert_eq!(parse_time("0730"), None);
        assert!(valid_date("2026-12-28"));
        assert!(!valid_date("2026-1-28"));
        assert!(!valid_date("2026-02-31x"));
    }

    #[test]
    fn schedule_file_roundtrip_and_corrupt_file_fallback() {
        let temp = Temp::new();
        let path = temp.0.join("reminder.json");
        let config = build_config(&ReminderConfig::default(), &request()).unwrap();
        save_config(&path, &config).unwrap();
        assert_eq!(load_config(&path), config);
        std::fs::write(&path, b"{not json").unwrap();
        assert_eq!(load_config(&path), ReminderConfig::default());
        assert!(!temp.0.join("vault").exists());
    }

    #[test]
    fn manager_persists_notification_mark_without_touching_vault() {
        let temp = Temp::new();
        let manager = Manager {
            config: Arc::new(Mutex::new(ReminderConfig::default())),
            path: temp.0.join("reminder.json"),
            smoke: true,
        };
        manager.sync(request()).unwrap();
        assert!(manager.check_due("2026-12-28", 7 * 60).is_none());
        let day = manager.check_due("2026-12-28", 7 * 60 + 30).unwrap();
        assert_eq!(day.body, "Casa · 25 min. Toca para abrir tu sesión.");
        assert!(manager.check_due("2026-12-28", 8 * 60).is_none());
        let stored = load_config(&temp.0.join("reminder.json"));
        assert_eq!(stored.last_notified, "2026-12-28");
        assert_eq!(stored.time, "07:30");
        assert!(!temp.0.join("vault").exists());
    }

    #[test]
    fn autostart_command_quotes_executable_and_starts_hidden() {
        let command = autostart_command(Path::new("C:\\Program Files\\OptiGain\\OptiGain.exe"));
        assert_eq!(
            command,
            "\"C:\\Program Files\\OptiGain\\OptiGain.exe\" --background"
        );
    }
}

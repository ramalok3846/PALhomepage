//! 뒤에서 도는 동기화와 화면이 같이 보는 상태
use crate::{api::{self, Api, Fail}, sync::{Act, Engine, Info}, sys};
use std::{path::PathBuf, sync::{atomic::{AtomicBool, AtomicIsize, AtomicU32, Ordering::SeqCst}, Mutex}, time::{Duration, Instant}};
use windows_sys::Win32::{Foundation::*, Storage::FileSystem::*, System::Threading::*, UI::WindowsAndMessaging::PostMessageW};

#[derive(Clone, PartialEq)]
pub enum Phase { Out, Linking(String, String), Starting, Working(String), Idle, Paused, Offline(String) }
pub struct View { pub phase: Phase, pub note: String, pub root: Option<PathBuf>, pub drive: Option<char>, pub info: Option<Info>, pub problems: Vec<(String, String)>, pub checked: Option<Instant>, pub newer: bool }
pub static VIEW: Mutex<View> = Mutex::new(View { phase: Phase::Out, note: String::new(), root: None, drive: None, info: None, problems: Vec::new(), checked: None, newer: false });
pub static WINDOW: AtomicIsize = AtomicIsize::new(0);
pub static FREE: AtomicBool = AtomicBool::new(false); // "PC 공간 확보"를 눌렀어요
pub static PAUSED: AtomicBool = AtomicBool::new(false);
static RUN: AtomicU32 = AtomicU32::new(0); // 로그인할 때마다 커져요. 예전 스레드는 이걸 보고 그만둬요
pub const WM_REDRAW: u32 = 0x8001;

/// `paldrive sync` 가 켜져 있는 앱을 깨우는 신호
pub fn wake_event() -> HANDLE { unsafe { CreateEventW(std::ptr::null(), 0, 0, sys::w("Local\\PALDriveSync").as_ptr()) } }
pub fn wake() { unsafe { let h = wake_event(); SetEvent(h); CloseHandle(h); } }
pub fn update(f: impl FnOnce(&mut View)) {
    { let mut v = VIEW.lock().unwrap(); f(&mut v); write_status(&v); }
    unsafe { PostMessageW(WINDOW.load(SeqCst) as _, WM_REDRAW, 0, 0); }
}
pub fn status_text(v: &View) -> String {
    match &v.phase { Phase::Out => "로그인해 주세요".into(), Phase::Linking(..) => "브라우저에서 로그인을 기다리고 있어요".into(), Phase::Starting => "드라이브를 확인하고 있어요".into(), Phase::Working(f) => f.clone(), Phase::Paused => "잠시 멈췄어요".into(), Phase::Offline(m) => m.clone(),
        Phase::Idle if !v.problems.is_empty() => format!("동기화하지 못한 파일이 {}개 있어요", v.problems.len()), Phase::Idle => "모두 동기화됐어요".into() }
}
/// `paldrive status` 가 읽는 파일
fn write_status(v: &View) {
    let p: String = v.problems.iter().map(|(a, b)| format!("  ! {a} - {b}\n")).collect();
    let u = v.info.as_ref().map(|i| usage(i) + "\n").unwrap_or_default();
    let _ = std::fs::write(sys::data_dir().join("status.txt"), format!("{}\n{u}{p}", status_text(v)));
}
pub fn size(n: u64) -> String { if n < 1 << 20 { format!("{}KB", n.div_ceil(1024)) } else if n < 1 << 30 { format!("{:.1}MB", n as f64 / 1048576.0) } else { format!("{:.2}GB", n as f64 / 1073741824.0) } }
pub fn usage(i: &Info) -> String { match i.limit { Some(l) => format!("{} 중 {} 사용", size(l), size(i.used)), None => format!("{} 사용 · 제한 없음(관리자)", size(i.used)) } }

/// 로그인: 브라우저에서 승인할 때까지 기다려요 (10분). 멈추면 false
pub fn login(open: bool, show: impl Fn(&str, &str), stop: impl Fn() -> bool) -> Result<bool, Fail> {
    let l = api::link_start()?; let code = format!("{}-{}", &l.code[..l.code.len() / 2], &l.code[l.code.len() / 2..]);
    show(&code, &l.url); if open && !(cfg!(feature = "dev") && std::env::var_os("PALDRIVE_YES").is_some()) { sys::open(&l.url, "", None, false); }
    let t = Instant::now(); let mut bad = 0;
    while t.elapsed() < Duration::from_secs(600) {
        std::thread::sleep(Duration::from_millis(2500)); if stop() { return Ok(false); }
        match api::link_poll(&l) {
            Ok(Some(a)) => { if !sys::save_login(&sys::Account { refresh: a.refresh, uid: a.uid }) { return Err(Fail::Login("로그인 정보를 이 PC 에 보관하지 못했어요".into())); } return Ok(true); }
            Ok(None) => { bad = 0; } Err(e @ Fail::Login(_)) => return Err(e), Err(e) => { bad += 1; if bad > 8 { return Err(e); } }
        }
    }
    Err(Fail::Login("시간이 지났어요. 다시 로그인해 주세요".into()))
}
pub fn start_login() {
    let n = RUN.fetch_add(1, SeqCst) + 1;
    std::thread::spawn(move || {
        update(|v| { v.phase = Phase::Starting; v.note.clear(); });
        match login(true, |c, u| update(|v| v.phase = Phase::Linking(c.into(), u.into())), || RUN.load(SeqCst) != n) {
            Ok(true) => { start_sync(); } Ok(false) => {}
            Err(e) => if RUN.load(SeqCst) == n { update(|v| { v.phase = Phase::Out; v.note = e.to_string(); }) },
        }
    });
}
pub fn cancel_login() { RUN.fetch_add(1, SeqCst); update(|v| { v.phase = Phase::Out; v.note.clear(); }); }
pub fn logout(why: &str) {
    RUN.fetch_add(1, SeqCst); wake();
    if let Some(a) = sys::load_login() { sys::unmount(&sys::sync_root(&a.uid)); }
    sys::hide_from_explorer(); sys::clear_login(); let why = why.to_string();
    update(|v| { *v = View { phase: Phase::Out, note: why, root: None, drive: None, info: None, problems: vec![], checked: None, newer: v.newer }; });
}
pub fn prepare(uid: &str) -> Result<(PathBuf, Option<char>), Fail> {
    let root = sys::sync_root(uid); std::fs::create_dir_all(&root).map_err(|e| Fail::Net(format!("동기화 폴더를 만들지 못했어요: {e}")))?;
    let d = sys::mount(&root); sys::show_in_explorer(&root); sys::register_root(&root, uid); Ok((root, d))
}
pub fn engine(a: &sys::Account) -> Result<Engine, Fail> {
    let root = sys::sync_root(&a.uid); let mut e = Engine::new(Api::new(a.refresh.clone()), root.clone(), a.uid.clone())?;
    match crate::cloud::attach(&root, &a.uid, e.api.clone()) { Ok(c) => e.cloud = Some(Box::new(c)), Err(x) => sys::set_setting("cloudError", &x) } Ok(e)
}

/// 저장된 로그인으로 동기화 시작. 로그인이 없으면 false
pub fn start_sync() -> bool {
    let Some(a) = sys::load_login() else { update(|v| v.phase = Phase::Out); return false };
    let n = RUN.fetch_add(1, SeqCst) + 1;
    std::thread::spawn(move || {
        let (root, drive) = match prepare(&a.uid) { Ok(x) => x, Err(e) => return update(|v| v.phase = Phase::Offline(e.to_string())) };
        update(|v| { v.phase = Phase::Starting; v.note.clear(); v.root = Some(root.clone()); v.drive = drive; });
        let mut e = match engine(&a) { Ok(e) => e, Err(x) => return update(|v| v.phase = Phase::Offline(x.to_string())) };
        e.paused = Box::new(move || PAUSED.load(SeqCst) || RUN.load(SeqCst) != n);
        e.on = Box::new(|act, p, done| if !done { let f = p.rsplit('/').next().unwrap_or(p); update(|v| v.phase = Phase::Working(format!("{} 중: {f}", if act == Act::Up { "올리는" } else { "받는" }))); });
        unsafe {
            let bell = wake_event();
            let watch = FindFirstChangeNotificationW(sys::w(&root).as_ptr(), 1, FILE_NOTIFY_CHANGE_FILE_NAME | FILE_NOTIFY_CHANGE_DIR_NAME | FILE_NOTIFY_CHANGE_ATTRIBUTES | FILE_NOTIFY_CHANGE_SIZE | FILE_NOTIFY_CHANGE_LAST_WRITE);
            let hs = [bell, watch]; let cnt = if watch == INVALID_HANDLE_VALUE { 1 } else { 2 };
            let (mut go, mut wait) = (true, 30_000u32);
            while RUN.load(SeqCst) == n {
                if PAUSED.load(SeqCst) { update(|v| v.phase = Phase::Paused); }
                else if go {
                    match e.cycle() {
                        Ok(()) => {
                            let first = e.cloud.is_some() && sys::setting("online").as_deref() != Some(&a.uid); // 모두 받아 두던 예전 버전에서 올라온 뒤 한 번
                            if first { e.mark_all(); sys::set_setting("online", &a.uid); }
                            e.tidy(first || FREE.swap(false, SeqCst), sys::low_disk(&root).then_some(Duration::from_secs(86400))); // PC 공간이 모자라면 하루 넘게 안 연 것부터 비워요
                            let (i, p) = (e.info.clone(), e.problems.clone()); wait = if e.soon { 3000 } else { 30_000 }; update(|v| { v.phase = Phase::Idle; v.info = i; v.problems = p.into_iter().collect(); v.checked = Some(Instant::now()); }); }
                        Err(Fail::Login(m)) => { if RUN.load(SeqCst) == n { logout(&m); } break; }
                        Err(x) => { wait = 30_000; update(|v| v.phase = Phase::Offline(x.to_string())); }
                    }
                }
                if RUN.load(SeqCst) != n { break; }
                let r = WaitForMultipleObjects(cnt, hs.as_ptr(), 0, wait);
                if r == WAIT_OBJECT_0 + 1 { // 이 PC 에서 바뀜: 저장이 끝나길 잠깐 기다려 모아서 봐요
                    std::thread::sleep(Duration::from_millis(1600)); FindNextChangeNotification(watch); e.tidy(false, None); go = e.soon || e.local_dirty();
                } else if r == WAIT_OBJECT_0 { go = true; } else {
                    go = e.soon || e.local_dirty() || match e.remote_dirty() { Ok(x) => x, Err(Fail::Login(m)) => { if RUN.load(SeqCst) == n { logout(&m); } break; } Err(_) => true };
                    if !go { update(|v| v.checked = Some(Instant::now())); }
                }
            }
            if watch != INVALID_HANDLE_VALUE { FindCloseChangeNotification(watch); } CloseHandle(bell);
        }
    });
    true
}
pub fn check_version() {
    std::thread::spawn(|| {
        let Ok((200, b)) = crate::http::request("GET", &format!("{}/paldrive/desktop.json", api::site()), &[], crate::http::Body::None, None) else { return };
        let Ok(v) = serde_json::from_slice::<serde_json::Value>(&b) else { return };
        let n = |s: &str| s.split('.').map(|x| x.parse().unwrap_or(0)).collect::<Vec<u32>>();
        if n(v["version"].as_str().unwrap_or("0")) > n(env!("CARGO_PKG_VERSION")) { update(|v| v.newer = true); }
    });
}

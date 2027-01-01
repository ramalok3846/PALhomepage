//! Windows 기능 모음: 레지스트리 · 비밀 보관(DPAPI) · P: 드라이브 · 설치/제거 · 바로가기
use std::{ffi::c_void, os::windows::ffi::OsStrExt, path::{Path, PathBuf}, ptr::{null, null_mut}};
use windows_sys::Win32::{Foundation::*, Security::Cryptography::*, Storage::FileSystem::*, System::{Com::*, Registry::*, Threading::*}, UI::{Shell::*, WindowsAndMessaging::*}};
use windows_sys::core::GUID;

pub fn w(s: impl AsRef<std::ffi::OsStr>) -> Vec<u16> { s.as_ref().encode_wide().chain([0]).collect() }
pub fn from_w(b: &[u16]) -> String { String::from_utf16_lossy(&b[..b.iter().position(|x| *x == 0).unwrap_or(b.len())]) }
pub fn hide(p: &Path) { unsafe { SetFileAttributesW(w(p).as_ptr(), FILE_ATTRIBUTE_HIDDEN); } }
fn env_dir(k: &str) -> PathBuf { PathBuf::from(std::env::var_os(k).unwrap_or_else(|| ".".into())) }
pub fn data_dir() -> PathBuf { let d = env_dir("LOCALAPPDATA").join("PAL Drive"); let _ = std::fs::create_dir_all(&d); d }
pub fn install_dir() -> PathBuf { env_dir("LOCALAPPDATA").join("Programs").join("PAL Drive") }
pub fn installed_exe() -> PathBuf { install_dir().join("PALDriveApp.exe") }

// ---------- 레지스트리 (현재 사용자만) ----------
const APP: &str = "Software\\PAL Drive";
pub fn reg_get(key: &str, name: &str) -> Option<String> {
    unsafe {
        let (k, n, mut sz) = (w(key), w(name), 0u32);
        let fl = RRF_RT_REG_SZ | RRF_RT_REG_EXPAND_SZ | RRF_NOEXPAND;
        if RegGetValueW(HKEY_CURRENT_USER, k.as_ptr(), n.as_ptr(), fl, null_mut(), null_mut(), &mut sz) != 0 { return None; }
        let mut b = vec![0u16; sz as usize / 2 + 2]; sz = (b.len() * 2) as u32;
        if RegGetValueW(HKEY_CURRENT_USER, k.as_ptr(), n.as_ptr(), fl, null_mut(), b.as_mut_ptr() as _, &mut sz) != 0 { return None; }
        Some(from_w(&b))
    }
}
fn reg_put(key: &str, name: &str, v: &str, kind: u32) -> bool { let b = w(v); unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, w(key).as_ptr(), w(name).as_ptr(), kind, b.as_ptr() as _, (b.len() * 2) as u32) == 0 } }
pub fn reg_set(key: &str, name: &str, v: &str) -> bool { reg_put(key, name, v, REG_SZ) }
pub fn reg_del(key: &str, name: &str) { unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, w(key).as_ptr(), w(name).as_ptr()); } }
fn reg_tree(key: &str) { unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, w(key).as_ptr()); } }
pub fn setting(n: &str) -> Option<String> { reg_get(APP, n) }
pub fn set_setting(n: &str, v: &str) { reg_set(APP, n, v); }

// ---------- 로그인 정보: 이 Windows 계정에서만 풀 수 있게 암호화 (DPAPI) ----------
fn crypt(data: &[u8], lock: bool) -> Option<Vec<u8>> {
    unsafe {
        let i = CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as _ }; let mut o = CRYPT_INTEGER_BLOB { cbData: 0, pbData: null_mut() };
        let ok = if lock { CryptProtectData(&i, null(), null(), null(), null(), CRYPTPROTECT_UI_FORBIDDEN, &mut o) } else { CryptUnprotectData(&i, null_mut(), null(), null(), null(), CRYPTPROTECT_UI_FORBIDDEN, &mut o) };
        if ok == 0 { return None; }
        let v = std::slice::from_raw_parts(o.pbData, o.cbData as usize).to_vec(); LocalFree(o.pbData as _); Some(v)
    }
}
pub struct Account { pub refresh: String, pub uid: String }
pub fn save_login(a: &Account) -> bool { crypt(format!("{}\n{}", a.uid, a.refresh).as_bytes(), true).map(|b| std::fs::write(data_dir().join("login.bin"), b).is_ok()).unwrap_or(false) }
pub fn load_login() -> Option<Account> { let b = crypt(&std::fs::read(data_dir().join("login.bin")).ok()?, false)?; let s = String::from_utf8(b).ok()?; let (u, r) = s.split_once('\n')?; Some(Account { uid: u.into(), refresh: r.into() }) }
pub fn clear_login() { let _ = std::fs::remove_file(data_dir().join("login.bin")); }

// ---------- 동기화 폴더와 P: 드라이브 ----------
/// 계정마다 다른 폴더: 다른 사람이 쓰던 폴더에는 섞지 않아요
pub fn sync_root(uid: &str) -> PathBuf {
    let home = if cfg!(feature = "dev") { std::env::var_os("PALDRIVE_HOME").map(PathBuf::from) } else { None }.unwrap_or_else(|| env_dir("USERPROFILE"));
    (1..).map(|k| home.join(if k == 1 { "PAL Drive".to_string() } else { format!("PAL Drive {k}") }))
        .find(|d| std::fs::read_to_string(d.join(crate::sync::META).join("uid")).map(|u| u.trim() == uid).unwrap_or(true)).unwrap()
}
fn dos_target(letter: char) -> Option<String> { let mut b = vec![0u16; 2048]; unsafe { if QueryDosDeviceW(w(format!("{letter}:")).as_ptr(), b.as_mut_ptr(), b.len() as u32) == 0 { None } else { Some(from_w(&b)) } } }
fn is_ours(letter: char, root: &Path) -> bool { dos_target(letter).map(|t| t.trim_start_matches("\\??\\").trim_end_matches('\\').eq_ignore_ascii_case(&root.to_string_lossy())).unwrap_or(false) }
/// 이미 이어진 글자 (P, 쓰는 중이면 그다음 빈 글자)
pub fn drive_of(root: &Path) -> Option<char> { "PQRSTUVWXYZDEFGHIJKLMNO".chars().find(|c| is_ours(*c, root)) }
pub fn mount(root: &Path) -> Option<char> {
    let _one = Once::new(); // 앱과 터미널 명령이 같은 순간에 서로 다른 글자를 잡지 않게
    if let Some(c) = drive_of(root) { return Some(c); }
    let used = unsafe { GetLogicalDrives() };
    let c = "PQRSTUVWXYZ".chars().find(|c| used & (1 << (*c as u32 - 'A' as u32)) == 0 && dos_target(*c).is_none())?;
    if unsafe { DefineDosDeviceW(0, w(format!("{c}:")).as_ptr(), w(root).as_ptr()) } == 0 { return None; }
    let k = format!("Software\\Classes\\Applications\\Explorer.exe\\Drives\\{c}");
    reg_set(&format!("{k}\\DefaultLabel"), "", "PAL Drive"); reg_set(&format!("{k}\\DefaultIcon"), "", &format!("{},0", installed_exe().display()));
    unsafe { SHChangeNotify(SHCNE_DRIVEADD as _, SHCNF_PATHW, w(format!("{c}:\\")).as_ptr() as _, null()); }
    Some(c)
}
struct Once(HANDLE);
impl Once { fn new() -> Self { unsafe { let h = CreateMutexW(null(), 0, w("Local\\PALDriveMount").as_ptr()); WaitForSingleObject(h, 5000); Once(h) } } }
impl Drop for Once { fn drop(&mut self) { unsafe { ReleaseMutex(self.0); CloseHandle(self.0); } } }
pub fn unmount(root: &Path) {
    if let Some(c) = drive_of(root) {
        unsafe { DefineDosDeviceW(DDD_REMOVE_DEFINITION | DDD_EXACT_MATCH_ON_REMOVE, w(format!("{c}:")).as_ptr(), w(root).as_ptr()); SHChangeNotify(SHCNE_DRIVEREMOVED as _, SHCNF_PATHW, w(format!("{c}:\\")).as_ptr() as _, null()); }
        reg_tree(&format!("Software\\Classes\\Applications\\Explorer.exe\\Drives\\{c}"));
    }
}

// ---------- 파일 탐색기 왼쪽 목록의 "PAL Drive" (OneDrive 처럼) ----------
// 진짜 폴더를 가리켜서, 같은 디스크의 파일을 끌어다 놓으면 복사가 아니라 옮기기가 돼요
const SIDE: &str = "{7E5C4B52-9D0A-4B7B-9A57-50414C445256}";
fn reg_num(key: &str, name: &str, v: u32) { unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, w(key).as_ptr(), w(name).as_ptr(), REG_DWORD, &v as *const _ as _, 4); } }
fn side_keys() -> [String; 2] { [format!("Software\\Classes\\CLSID\\{SIDE}"), format!("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Desktop\\NameSpace\\{SIDE}")] }
pub fn show_in_explorer(root: &Path) {
    let [c, n] = side_keys(); let to = root.to_string_lossy();
    if reg_get(&format!("{c}\\Instance\\InitPropertyBag"), "TargetFolderPath").as_deref() == Some(&*to) && reg_get(&n, "").is_some() { return; }
    reg_set(&c, "", "PAL Drive"); reg_num(&c, "System.IsPinnedToNameSpaceTree", 1); reg_num(&c, "SortOrderIndex", 0x42);
    reg_set(&format!("{c}\\DefaultIcon"), "", &format!("{},0", installed_exe().display()));
    reg_put(&format!("{c}\\InProcServer32"), "", "%SystemRoot%\\system32\\shell32.dll", REG_EXPAND_SZ);
    reg_set(&format!("{c}\\Instance"), "CLSID", "{0E5AAE11-A475-4c5b-AB00-C66DE400274E}"); // Windows 가 주는 "폴더를 보여 주는" 기능
    reg_num(&format!("{c}\\Instance\\InitPropertyBag"), "Attributes", 0x11); reg_set(&format!("{c}\\Instance\\InitPropertyBag"), "TargetFolderPath", &to);
    reg_num(&format!("{c}\\ShellFolder"), "FolderValueFlags", 0x28); reg_num(&format!("{c}\\ShellFolder"), "Attributes", 0xF080_004D);
    reg_set(&n, "", "PAL Drive"); reg_num("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\HideDesktopIcons\\NewStartPanel", SIDE, 1); // 바탕 화면에는 안 보이게
    unsafe { SHChangeNotify(SHCNE_ASSOCCHANGED as _, SHCNF_IDLIST, null(), null()); }
}
const MANAGER: &str = "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\SyncRootManager";
fn sid() -> Option<String> {
    use windows_sys::Win32::{Security::{Authorization::ConvertSidToStringSidW, *}, System::Threading::*};
    unsafe { let mut t = null_mut(); if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut t) == 0 { return None; } let (mut b, mut n) = ([0u64; 32], 0); let r = GetTokenInformation(t, TokenUser, b.as_mut_ptr() as _, 256, &mut n); CloseHandle(t); if r == 0 { return None; }
        let mut s: *mut u16 = null_mut(); if ConvertSidToStringSidW((*(b.as_ptr() as *const TOKEN_USER)).User.Sid, &mut s) == 0 { return None; } let n = (0..).take_while(|i| *s.add(*i) != 0).count(); let o = String::from_utf16_lossy(std::slice::from_raw_parts(s, n)); LocalFree(s as _); Some(o) }
}
/// 탐색기의 구름 · 체크 표시와 "공간 확보" 메뉴. Windows 가 일반 사용자도 쓸 수 있게 열어 둔 자리예요. 안 되면 표시만 안 나와요
pub fn register_root(root: &Path, uid: &str) -> bool {
    let Some(s) = sid() else { return false }; let k = format!("{MANAGER}\\PALDrive!{s}!{uid}"); let put = |key: &str, n: &str, v: &str, t: u32| { let b = w(v); unsafe { RegSetKeyValueW(HKEY_LOCAL_MACHINE, w(key).as_ptr(), w(n).as_ptr(), t, b.as_ptr() as _, (b.len() * 2) as u32) == 0 } };
    let f = 34u32; if unsafe { RegSetKeyValueW(HKEY_LOCAL_MACHINE, w(&k).as_ptr(), w("Flags").as_ptr(), REG_DWORD, &f as *const _ as _, 4) } != 0 { return false; }
    put(&k, "DisplayNameResource", "PAL Drive", REG_EXPAND_SZ) && put(&k, "IconResource", &format!("{},0", installed_exe().display()), REG_EXPAND_SZ) && put(&k, "NamespaceCLSID", SIDE, REG_SZ) && put(&format!("{k}\\UserSyncRoots"), &s, &root.to_string_lossy(), REG_SZ)
}
fn unregister_root() {
    let Some(s) = sid() else { return }; let pre = format!("PALDrive!{s}!");
    unsafe { let mut h = null_mut(); if RegOpenKeyExW(HKEY_LOCAL_MACHINE, w(MANAGER).as_ptr(), 0, KEY_READ, &mut h) != 0 { return; }
        let mut l = vec![]; for i in 0.. { let (mut b, mut n) = ([0u16; 256], 256u32); if RegEnumKeyExW(h, i, b.as_mut_ptr(), &mut n, null(), null_mut(), null_mut(), null_mut()) != 0 { break; } l.push(from_w(&b)); } RegCloseKey(h);
        for k in l.iter().filter(|k| k.starts_with(&pre)) { RegDeleteTreeW(HKEY_LOCAL_MACHINE, w(format!("{MANAGER}\\{k}")).as_ptr()); } }
}
/// 이 디스크에 남은 공간이 5GB 아래인가
pub fn low_disk(p: &Path) -> bool { let mut n = 0u64; unsafe { GetDiskFreeSpaceExW(w(p).as_ptr(), &mut n, null_mut(), null_mut()) != 0 && n < 5 << 30 } }
pub fn hide_from_explorer() {
    for k in side_keys() { reg_tree(&k); } reg_del("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\HideDesktopIcons\\NewStartPanel", SIDE);
    unsafe { SHChangeNotify(SHCNE_ASSOCCHANGED as _, SHCNF_IDLIST, null(), null()); }
}

// ---------- 열기 ----------
/// 탐색기에서 더블클릭한 것처럼 (관리자 권한이 필요한 설치 프로그램이면 Windows 가 물어봐요)
pub fn open(target: &str, args: &str, dir: Option<&Path>, admin: bool) -> bool {
    let d = dir.map(w); unsafe { ShellExecuteW(null_mut(), if admin { w("runas") } else { w("open") }.as_ptr(), w(target).as_ptr(), w(args).as_ptr(), d.as_ref().map(|x| x.as_ptr()).unwrap_or(null()), SW_SHOWNORMAL) as isize > 32 }
}
/// 원래 명령 프롬프트(cmd)를 드라이브 안에서 열어요. dir · copy · 파일이름.bat 을 평소처럼 써요
pub fn terminal(dir: &Path) -> bool { open("cmd.exe", "", Some(dir), false) }
pub fn ask(text: &str, yesno: bool) -> bool { if cfg!(feature = "dev") && std::env::var_os("PALDRIVE_YES").is_some() { println!("{text}"); return true; } unsafe { MessageBoxW(null_mut(), w(text).as_ptr(), w("PAL Drive").as_ptr(), MB_SETFOREGROUND | if yesno { MB_YESNO | MB_ICONQUESTION } else { MB_OK | MB_ICONINFORMATION }) == IDYES } }

// ---------- 설치 · 제거 (관리자 권한 없이 이 사용자에게만) ----------
const RUN: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const UNINST: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\PAL Drive";
pub fn autostart() -> bool { reg_get(RUN, "PAL Drive").is_some() }
pub fn set_autostart(on: bool) { if on { reg_set(RUN, "PAL Drive", &format!("\"{}\" --background", installed_exe().display())); } else { reg_del(RUN, "PAL Drive"); } }
fn start_menu() -> PathBuf { env_dir("APPDATA").join("Microsoft\\Windows\\Start Menu\\Programs\\PAL Drive.lnk") }
fn edit_path(add: bool) {
    let dir = install_dir().to_string_lossy().into_owned(); let cur = reg_get("Environment", "Path");
    let list: Vec<&str> = cur.as_deref().unwrap_or("").split(';').filter(|x| !x.is_empty()).collect();
    let has = list.iter().any(|x| x.trim_end_matches('\\').eq_ignore_ascii_case(&dir));
    if has == add { return; }
    let mut l: Vec<&str> = list.into_iter().filter(|x| !x.trim_end_matches('\\').eq_ignore_ascii_case(&dir)).collect(); if add { l.push(&dir); }
    reg_put("Environment", "Path", &l.join(";"), REG_EXPAND_SZ);
    let mut r = 0; unsafe { SendMessageTimeoutW(HWND_BROADCAST, WM_SETTINGCHANGE, 0, w("Environment").as_ptr() as _, SMTO_ABORTIFHUNG, 2000, &mut r); }
}
/// 터미널 명령 `paldrive`. cmd 에서 `paldrive cd` 는 지금 창을 P: 로 옮겨 줘요
fn shim() -> String { "@echo off\r\nif /i \"%~1\"==\"cd\" goto cd\r\nstart \"\" /b /wait \"%~dp0PALDriveApp.exe\" cli %*\r\nexit /b %errorlevel%\r\n:cd\r\nfor /f \"delims=\" %%d in ('call \"%~dp0PALDriveApp.exe\" cli path') do cd /d \"%%d\"\r\n".into() }
pub fn install() -> Result<(), String> {
    let (me, to) = (std::env::current_exe().map_err(|e| e.to_string())?, installed_exe());
    std::fs::create_dir_all(install_dir()).map_err(|e| e.to_string())?;
    if !same_path(&me, &to) {
        let mut r = Ok(0); for _ in 0..25 { r = std::fs::copy(&me, &to); if r.is_ok() { break; } std::thread::sleep(std::time::Duration::from_millis(200)); } // 켜져 있던 앱이 닫힐 때까지
        r.map_err(|e| format!("설치 폴더에 쓰지 못했어요: {e}"))?;
    }
    std::fs::write(install_dir().join("paldrive.cmd"), shim()).map_err(|e| e.to_string())?;
    let exe = to.display().to_string();
    edit_path(true); if setting("installed").is_none() { set_autostart(true); } set_setting("installed", env!("CARGO_PKG_VERSION"));
    reg_set("Software\\Classes\\paldrive", "", "URL:PAL Drive"); reg_set("Software\\Classes\\paldrive", "URL Protocol", ""); reg_set("Software\\Classes\\paldrive\\shell\\open\\command", "", &format!("\"{exe}\" \"%1\"")); // 로그인 뒤 브라우저 → 앱
    for (k, v) in [("DisplayName", "PAL Drive"), ("DisplayVersion", env!("CARGO_PKG_VERSION")), ("Publisher", "PAL"), ("DisplayIcon", exe.as_str()), ("UninstallString", &format!("\"{exe}\" uninstall"))] { reg_set(UNINST, k, v); }
    shortcut(&start_menu(), &to); Ok(())
}
pub fn same_path(a: &Path, b: &Path) -> bool { match (a.canonicalize(), b.canonicalize()) { (Ok(a), Ok(b)) => a == b, _ => false } }
/// 앱만 지워요. 동기화 폴더의 파일과 드라이브의 파일은 그대로예요
pub fn uninstall() {
    if let Some(r) = reg_get(&format!("{}\\Instance\\InitPropertyBag", side_keys()[0]), "TargetFolderPath").map(PathBuf::from).or(load_login().map(|a| sync_root(&a.uid))) { unmount(&r); crate::sync::forget_online(&r); crate::cloud::unregister(&r); unregister_root(); }
    hide_from_explorer(); clear_login(); set_autostart(false); edit_path(false); reg_tree("Software\\Classes\\paldrive"); reg_tree(UNINST); reg_tree(APP);
    let _ = std::fs::remove_file(start_menu()); let _ = std::fs::remove_dir_all(data_dir()); let _ = std::fs::remove_file(install_dir().join("paldrive.cmd"));
    use std::os::windows::process::CommandExt; // 실행 중인 자기 자신은 못 지워서, 끝난 뒤에 지워요
    let _ = std::process::Command::new("cmd").raw_arg(format!("/c ping -n 3 127.0.0.1 >nul & del /q \"{}\" & rmdir \"{}\"", installed_exe().display(), install_dir().display())).creation_flags(0x0800_0000).spawn();
}
fn shortcut(lnk: &Path, exe: &Path) {
    const CLSID: GUID = GUID::from_u128(0x00021401_0000_0000_c000_000000000046); const LINKW: GUID = GUID::from_u128(0x000214f9_0000_0000_c000_000000000046); const FILE: GUID = GUID::from_u128(0x0000010b_0000_0000_c000_000000000046);
    type This = *mut c_void;
    unsafe {
        CoInitializeEx(null(), COINIT_APARTMENTTHREADED as u32);
        let mut l: This = null_mut(); if CoCreateInstance(&CLSID, null_mut(), CLSCTX_INPROC_SERVER, &LINKW, &mut l) < 0 || l.is_null() { return; }
        let f = |o: This, n: usize| *(*(o as *const *const usize)).add(n); // COM 함수 표의 n 번째
        std::mem::transmute::<usize, extern "system" fn(This, *const u16) -> i32>(f(l, 20))(l, w(exe).as_ptr()); // SetPath
        std::mem::transmute::<usize, extern "system" fn(This, *const u16) -> i32>(f(l, 7))(l, w("내 PAL Drive 파일을 폴더처럼").as_ptr()); // SetDescription
        let mut p: This = null_mut();
        if std::mem::transmute::<usize, extern "system" fn(This, *const GUID, *mut This) -> i32>(f(l, 0))(l, &FILE, &mut p) >= 0 && !p.is_null() {
            std::mem::transmute::<usize, extern "system" fn(This, *const u16, i32) -> i32>(f(p, 6))(p, w(lnk).as_ptr(), 1); // IPersistFile::Save
            std::mem::transmute::<usize, extern "system" fn(This) -> u32>(f(p, 2))(p);
        }
        std::mem::transmute::<usize, extern "system" fn(This) -> u32>(f(l, 2))(l);
    }
}

//! 터미널 명령 `paldrive …` 과 프로그램 시작
use crate::{app, gui, sys};
use std::{path::{Path, PathBuf}, process::Command};
use windows_sys::Win32::{Foundation::*, Storage::FileSystem::*, System::Console::*};

const HELP: &str = "드라이브 안에서는 원래 명령을 그대로 쓰면 돼요 (dir · copy · 파일이름.bat …).
아래는 꼭 쓰지 않아도 되는 추가 명령이에요.

  cd P:\\                     드라이브로 가기 (PowerShell). cmd 에서는  P:  또는  paldrive cd
  paldrive                   앱 창(파일 탐색기) 열기
  paldrive login | logout    로그인 | 로그아웃
  paldrive status            동기화 상태
  paldrive sync              지금 바로 동기화
  paldrive path              드라이브 위치 보기
  paldrive explorer          탐색기로 열기
  paldrive terminal          새 터미널을 드라이브에서 열기
  paldrive run <파일> [..]   드라이브 안의 프로그램 실행 (exe · bat · cmd · msi · 그 밖의 파일)
  paldrive install <이름>    프로그램 설치: 드라이브 안의 설치 파일, 또는 winget
                             예) paldrive install virtualbox   paldrive install linux
  paldrive uninstall         PAL Drive 앱 지우기 (파일은 남아요)";

/// 창 프로그램이라 콘솔이 없어요. 부른 터미널에 붙어서 글을 보여 줘요 (> 로 돌린 출력은 그대로 둬요)
fn console() {
    unsafe {
        AttachConsole(ATTACH_PARENT_PROCESS);
        for (id, dev) in [(STD_INPUT_HANDLE, "CONIN$"), (STD_OUTPUT_HANDLE, "CONOUT$"), (STD_ERROR_HANDLE, "CONOUT$")] {
            let h = GetStdHandle(id); if !h.is_null() && h != INVALID_HANDLE_VALUE && GetFileType(h) != FILE_TYPE_UNKNOWN { continue; }
            let sa = windows_sys::Win32::Security::SECURITY_ATTRIBUTES { nLength: size_of::<windows_sys::Win32::Security::SECURITY_ATTRIBUTES>() as u32, lpSecurityDescriptor: std::ptr::null_mut(), bInheritHandle: 1 };
            let c = CreateFileW(sys::w(dev).as_ptr(), GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &sa, OPEN_EXISTING, 0, std::ptr::null_mut());
            if c != INVALID_HANDLE_VALUE { SetStdHandle(id, c); }
        }
    }
}
macro_rules! say { ($($a:tt)*) => {{ use std::io::Write; let _ = writeln!(std::io::stdout(), $($a)*); }} } // 닫힌 파이프에서도 멈추지 않게

pub fn main() -> i32 {
    let a: Vec<String> = std::env::args_os().skip(1).map(|x| x.to_string_lossy().into_owned()).collect();
    match a.first().map(String::as_str) {
        Some("cli") => { console(); cli(&a[1..]) }
        Some("uninstall") => { if sys::ask("PAL Drive 앱을 지울까요?\n\n드라이브의 파일은 그대로 남아요.\n이 PC 에는 내용을 받아 둔 파일만 남아요.", true) { gui::close_running(); if gui::running() { sys::ask("PAL Drive 를 먼저 끝낸 뒤 다시 해 주세요.", false); return 1; } sys::uninstall(); } 0 }
        x => {
            let me = std::env::current_exe().unwrap_or_default(); let quiet = x == Some("--background");
            if !sys::same_path(&me, &sys::installed_exe()) && x != Some("--portable") { // 내려받은 파일을 연 경우 = 설치 · 업데이트
                if x != Some("--install") && !sys::ask(if sys::setting("installed").is_some() { "PAL Drive 를 이 버전으로 바꿀까요?" } else { "PAL Drive 를 설치할까요?\n\n· 내 파일이 P: 드라이브(폴더)로 보여요\n· 터미널 명령 paldrive 를 쓸 수 있어요\n· Windows 를 켤 때 같이 켜져요 (앱에서 끌 수 있어요)" }, true) { return 0; }
                gui::close_running();
                if let Err(e) = sys::install() { sys::ask(&format!("설치하지 못했어요.\n{e}"), false); return 1; }
                return if Command::new(sys::installed_exe()).spawn().is_ok() { 0 } else { 1 };
            }
            gui::run(quiet)
        }
    }
}
fn root() -> Option<(PathBuf, Option<char>)> { let a = sys::load_login()?; app::prepare(&a.uid).ok() }
fn start_app(arg: &str) { if !gui::running() { let _ = Command::new(std::env::current_exe().unwrap_or_default()).args([arg].iter().filter(|x| !x.is_empty())).spawn(); } }

fn cli(a: &[String]) -> i32 {
    let need = || { let r = root(); if r.is_none() { say!("먼저 로그인해 주세요:  paldrive login"); } r };
    match a.first().map(|x| x.to_lowercase()).as_deref() {
        None => { if gui::running() { gui::show_running(); } else { start_app(""); } 0 }
        Some("login") => {
            if sys::load_login().is_some() { say!("이미 로그인돼 있어요. 다른 계정은 먼저  paldrive logout"); return 0; }
            match app::login(true, |c, u| say!("브라우저에서 이 코드가 보이면 [이 기기 연결]을 누르세요:  {c}\n브라우저가 안 열리면: {u}"), || false) {
                Ok(_) => { if gui::running() { gui::tell_running(gui::WM_RELOGIN); } else { start_app("--background"); } say!("로그인했어요. 동기화를 시작해요."); if let Some((r, d)) = root() { say!("위치: {}", d.map(|c| format!("{c}:\\")).unwrap_or(r.display().to_string())); } 0 }
                Err(e) => { say!("{e}"); 1 }
            }
        }
        Some("logout") => { if gui::running() { gui::tell_running(gui::WM_LOGOUT); } else { app::logout(""); } say!("로그아웃했어요. 이 PC 의 파일은 남아 있어요."); 0 }
        Some("status") => {
            let Some((r, d)) = need() else { return 1 };
            say!("위치: {}{}", d.map(|c| format!("{c}:\\  =  ")).unwrap_or_default(), r.display());
            if gui::running() { say!("{}", std::fs::read_to_string(sys::data_dir().join("status.txt")).unwrap_or_default().trim_end()); } else { say!("앱이 꺼져 있어요 (paldrive 로 켜기)"); } 0
        }
        Some("sync") => {
            if need().is_none() { return 1; }
            if gui::running() { app::wake(); say!("동기화를 시작했어요. 상태: paldrive status"); return 0; }
            let Some(mut e) = sys::load_login().and_then(|l| app::engine(&l).ok()) else { return 1 };
            e.on = Box::new(|w, p, done| if done { say!("{} {p}", match w { crate::sync::Act::Up => "올림", crate::sync::Act::Down => "받음", crate::sync::Act::Del => "지움", crate::sync::Act::Move => "옮김", crate::sync::Act::Skip => "건너뜀" }) });
            for _ in 0..5 { if let Err(x) = e.cycle() { say!("{x}"); return 1; } if !e.soon { break; } std::thread::sleep(std::time::Duration::from_millis(1600)); }
            for (p, m) in &e.problems { say!("! {p} - {m}"); } say!("모두 맞췄어요."); 0
        }
        Some("path") => { let Some((r, d)) = need() else { return 1 }; say!("{}", d.map(|c| format!("{c}:\\")).unwrap_or(r.display().to_string())); 0 }
        Some("explorer" | "open") => { let Some((r, _)) = need() else { return 1 }; sys::open(&r.to_string_lossy(), "", None, false); 0 }
        Some("terminal") => { let Some((r, d)) = need() else { return 1 }; sys::terminal(&d.map(|c| PathBuf::from(format!("{c}:\\"))).unwrap_or(r)); 0 }
        Some("run") => { let Some((r, d)) = need() else { return 1 }; start_app("--background"); let Some(f) = a.get(1) else { say!("실행할 파일을 적어 주세요:  paldrive run 게임.exe"); return 1 }; match find(f, &r, d) { Some(p) => exec(&p, &a[2..]), None => { say!("파일이 없어요: {f}"); 1 } } }
        Some("install") => {
            let Some(n) = a.get(1) else { say!("예) paldrive install virtualbox"); return 1 };
            if let Some(p) = root().and_then(|(r, d)| find(n, &r, d)) { return exec(&p, &a[2..]); }
            install(&a[1..].join(" "))
        }
        Some("uninstall") => { sys::open(&sys::installed_exe().to_string_lossy(), "uninstall", None, false); 0 }
        Some("version" | "--version" | "-v") => { say!("PAL Drive {}", env!("CARGO_PKG_VERSION")); 0 }
        Some("help" | "--help" | "-h" | "/?") => { say!("{HELP}"); 0 }
        Some(x) => { say!("모르는 명령이에요: {x}\n\n{HELP}"); 2 }
    }
}
/// 지금 폴더 → 드라이브 순서로 찾고, P: 경로는 실제 폴더로 바꿔요.
/// (관리자 권한으로 켜지는 설치 프로그램은 P: 를 볼 수 없어서, 실제 경로로 열어야 해요)
fn find(f: &str, root: &Path, d: Option<char>) -> Option<PathBuf> {
    let p = Path::new(f); let cwd = std::env::current_dir().unwrap_or_default();
    let p = [cwd.join(p), root.join(p)].into_iter().find(|x| x.is_file())?; let s = p.to_string_lossy().into_owned();
    Some(match d { Some(c) if s.to_uppercase().starts_with(&format!("{c}:\\")) => root.join(&s[3..]), _ => p })
}
fn exec(p: &Path, args: &[String]) -> i32 {
    let (dir, e) = (p.parent().unwrap_or(Path::new(".")), p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default());
    let quoted = || args.iter().map(|x| if x.contains(' ') { format!("\"{x}\"") } else { x.clone() }).collect::<Vec<_>>().join(" ");
    let r = match e.as_str() {
        "exe" | "com" | "bat" | "cmd" => Command::new(p).args(args).current_dir(dir).status(),
        "msi" => Command::new("msiexec").arg("/i").arg(p).args(args).status(),
        _ => { return if sys::open(&p.to_string_lossy(), &quoted(), Some(dir), false) { 0 } else { say!("열 수 있는 프로그램이 없어요."); 1 }; }
    };
    match r {
        Ok(s) => s.code().unwrap_or(1),
        Err(x) if x.raw_os_error() == Some(ERROR_ELEVATION_REQUIRED as i32) => if sys::open(&p.to_string_lossy(), &quoted(), Some(dir), true) { say!("관리자 권한으로 열었어요."); 0 } else { say!("취소했어요."); 1 },
        Err(x) => { say!("실행하지 못했어요: {x}"); 1 }
    }
}
fn install(n: &str) -> i32 {
    let id = match n.to_lowercase().as_str() {
        "linux" | "ubuntu" | "wsl" | "리눅스" | "우분투" => { // Windows 안의 리눅스(WSL). 관리자 권한이 필요하고, 끝난 뒤 다시 시작해야 할 수 있어요
            say!("리눅스(Ubuntu, WSL)를 설치해요. 관리자 권한을 허용해 주세요. 끝나면 PC 를 다시 시작하고 터미널에서  ubuntu  를 실행하세요.");
            return if sys::open("cmd.exe", "/k wsl --install -d Ubuntu", None, true) { 0 } else { say!("취소했어요."); 1 };
        }
        "virtualbox" | "vbox" | "v박스" | "버추얼박스" => "Oracle.VirtualBox", "python" | "파이썬" => "Python.Python.3.13", "vscode" => "Microsoft.VisualStudioCode", "git" => "Git.Git", "node" | "nodejs" => "OpenJS.NodeJS.LTS", "7zip" | "7z" => "7zip.7zip", "chrome" | "크롬" => "Google.Chrome",
        _ => "",
    };
    let mut c = Command::new("winget"); c.arg("install"); if id.is_empty() { c.arg(n); } else { c.args(["-e", "--id", id]); }
    match c.status() { Ok(s) => s.code().unwrap_or(1), Err(_) => { say!("winget 이 없어요. Microsoft Store 에서 '앱 설치 관리자'를 설치한 뒤 다시 해 주세요."); 1 } }
}

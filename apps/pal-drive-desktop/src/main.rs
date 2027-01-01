// PAL Drive 데스크톱 — 창 없이 터미널 명령으로 부르면(cli) 명령만 하고 끝나요
#![cfg_attr(windows, windows_subsystem = "windows")]
mod api;
mod http;
mod sync;
#[cfg(windows)] mod app;
#[cfg(windows)] mod cli;
#[cfg(windows)] mod explorer;
#[cfg(windows)] mod gui;
#[cfg(windows)] mod sys;

#[cfg(windows)]
fn main() { std::process::exit(cli::main()); }

/// 리눅스에서는 동기화만 시험해요:  pal-drive <갱신 토큰> <uid> <폴더>   → 바뀐 것이 없을 때까지 맞추고, 문제를 출력해요
#[cfg(not(windows))]
fn main() {
    let a: Vec<String> = std::env::args().collect();
    if a.len() != 4 { eprintln!("PAL Drive 는 Windows 용이에요 (여기서는 시험만 돼요)"); std::process::exit(2); }
    let mut e = sync::Engine::new(api::Api::new(a[1].clone()), a[3].clone().into(), a[2].clone()).expect("engine");
    e.on = Box::new(|w, p, done| if done { println!("{w:?} {p}") });
    for _ in 0..8 {
        if let Err(x) = e.cycle() { println!("ERR {x}"); std::process::exit(1); }
        if e.soon { std::thread::sleep(std::time::Duration::from_millis(1600)); continue; }
        if !e.local_dirty() && !e.remote_dirty().unwrap_or(true) { break; }
    }
    for (p, m) in &e.problems { println!("PROBLEM {p}: {m}"); }
}

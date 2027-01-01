// PAL Drive 데스크톱 — 창 없이 터미널 명령으로 부르면(cli) 명령만 하고 끝나요
#![cfg_attr(windows, windows_subsystem = "windows")]
mod api;
mod http;
mod sync;
#[cfg(windows)] mod cloud;
#[cfg(windows)] mod app;
#[cfg(windows)] mod cli;
#[cfg(windows)] mod explorer;
#[cfg(windows)] mod gui;
#[cfg(windows)] mod sys;

#[cfg(windows)]
fn main() { #[cfg(feature = "dev")] if std::env::args().nth(1).as_deref() == Some("serve") { return serve(); } std::process::exit(cli::main()); }

#[cfg(not(windows))]
fn main() { #[cfg(feature = "dev")] serve(); #[cfg(not(feature = "dev"))] eprintln!("PAL Drive 는 Windows 용이에요"); }

/// 시험용(dev): pal-drive serve <갱신 토큰> <uid> <폴더> — 표준 입력의 명령(go 맞추기 · free 비우기 · quit)을 하고 END 를 찍어요
#[cfg(feature = "dev")]
fn serve() {
    use std::io::BufRead;
    let a: Vec<String> = std::env::args().skip(2).collect();
    let mut e = sync::Engine::new(api::Api::new(a[0].clone()), a[2].clone().into(), a[1].clone()).expect("engine");
    #[cfg(windows)] if std::env::var("PALDRIVE_CLOUD").is_ok() { e.cloud = Some(Box::new(cloud::attach(a[2].as_ref(), &a[1], e.api.clone()).expect("cloud"))); e.mark_all(); }
    e.on = Box::new(|w, p, done| if done { println!("{w:?} {p}") });
    for l in std::io::stdin().lock().lines() {
        match l.unwrap().trim() {
            "go" => { for _ in 0..8 {
                if let Err(x) = e.cycle() { println!("ERR {x}"); break; }
                if e.soon { std::thread::sleep(std::time::Duration::from_millis(1600)); continue; }
                if !e.local_dirty() && !e.remote_dirty().unwrap_or(true) { break; }
            } e.tidy(false, None); for (p, m) in &e.problems { println!("PROBLEM {p}: {m}"); } }
            "free" => e.tidy(true, None), _ => break,
        }
        println!("END");
    }
}

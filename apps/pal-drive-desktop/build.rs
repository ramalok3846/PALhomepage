// 아이콘 · 매니페스트(고해상도, 관리자 권한 필요 없음) · 버전 정보를 EXE 에 넣어요 (mingw 의 windres)
use std::{env, path::PathBuf, process::Command};
fn main() {
    println!("cargo:rerun-if-changed=res");
    if env::var("CARGO_CFG_WINDOWS").is_err() { return; }
    let out = PathBuf::from(env::var("OUT_DIR").unwrap());
    let v = env::var("CARGO_PKG_VERSION").unwrap();
    let rc = std::fs::read_to_string("res/app.rc").unwrap().replace("@VER@", &v).replace("@VERC@", &v.replace('.', ","));
    std::fs::write(out.join("app.rc"), rc).unwrap();
    let ok = Command::new(if cfg!(windows) { "windres" } else { "x86_64-w64-mingw32-windres" }).args(["-I", "res", "-c", "65001", "-O", "coff"]).arg(out.join("app.rc")).arg(out.join("app.o")).status().expect("windres 가 필요해요 (gcc-mingw-w64-x86-64)").success();
    assert!(ok, "windres 실패");
    println!("cargo:rustc-link-arg={}", out.join("app.o").display());
}

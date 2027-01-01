//! PAL Drive 서버(/api/paldrive)와 PAL 로그인(기기 연결, PALbrowser 와 같은 방식)
use crate::http::{request, Body};
use serde_json::{json, Value};
use std::{fs::File, sync::Mutex, time::{Duration, Instant}};

const KEY: &str = "AIzaSyCEmf0KIiaF11nmS2CfBNA5yxZA9nrtmUU"; // 웹에도 공개된 Firebase 웹 키 (js/firebase-init.js). 비밀값이 아니에요

#[derive(Debug, Clone)]
pub enum Fail {
    Login(String),              // 다시 로그인해야 해요
    Net(String),                // 잠시 뒤 다시
    Server(u16, String, String), // (상태, 코드, 안내 문구)
}
impl std::fmt::Display for Fail { fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result { f.write_str(match self { Fail::Login(m) | Fail::Net(m) | Fail::Server(_, _, m) => m }) } }

fn dev(name: &str) -> Option<String> { if cfg!(feature = "dev") { std::env::var(name).ok().filter(|v| !v.is_empty()) } else { None } }
pub fn site() -> String { dev("PALDRIVE_SITE").unwrap_or_else(|| "https://www.ramalok.kr".into()) }
fn post_json(url: &str, auth: Option<&str>, b: &Value) -> Result<(u16, Value), Fail> {
    let mut h = vec![("Content-Type".to_string(), "application/json".to_string())];
    if let Some(t) = auth { h.push(("Authorization".into(), format!("Bearer {t}"))); }
    let (code, got) = request("POST", url, &h, Body::Bytes(b.to_string().as_bytes()), None).map_err(Fail::Net)?;
    Ok((code, serde_json::from_slice(&got).unwrap_or(Value::Null)))
}
fn s(v: &Value, k: &str) -> String { v[k].as_str().unwrap_or("").to_string() }

pub struct Link { pub code: String, secret: String, pub url: String }
pub struct Login { pub refresh: String, pub uid: String }
pub fn link_start() -> Result<Link, Fail> {
    let (c, v) = post_json(&format!("{}/api/download", site()), None, &json!({ "action": "link-start", "app": "paldrive" }))?;
    let l = Link { code: s(&v, "code"), secret: s(&v, "secret"), url: s(&v, "verifyUrl") };
    if c != 200 || l.code.is_empty() || !l.url.starts_with("https://") { return Err(Fail::Net(format!("로그인을 시작하지 못했어요 ({c})"))); }
    Ok(l)
}
/// 아직이면 None
pub fn link_poll(l: &Link) -> Result<Option<Login>, Fail> {
    let (_, v) = post_json(&format!("{}/api/download", site()), None, &json!({ "action": "link-poll", "code": l.code, "secret": l.secret }))?;
    match v["status"].as_str() {
        Some("pending") => Ok(None),
        Some("approved") => {
            let base = dev("PALDRIVE_SITE").unwrap_or_else(|| "https://identitytoolkit.googleapis.com".into());
            let (c, t) = post_json(&format!("{base}/v1/accounts:signInWithCustomToken?key={KEY}"), None, &json!({ "token": v["customToken"], "returnSecureToken": true }))?;
            let refresh = s(&t, "refreshToken");
            if c != 200 || refresh.is_empty() { return Err(Fail::Login("로그인을 끝내지 못했어요. 다시 해 주세요".into())); }
            let (_, uid, _) = exchange(&refresh)?;
            Ok(Some(Login { refresh, uid }))
        }
        Some("expired") => Err(Fail::Login("연결 코드의 시간이 지났어요. 다시 로그인해 주세요".into())),
        _ => Err(Fail::Net("로그인 상태를 확인하지 못했어요".into())),
    }
}
/// 갱신 토큰 → (ID 토큰, uid, 새 갱신 토큰)
fn exchange(refresh: &str) -> Result<(String, String, String), Fail> {
    let base = dev("PALDRIVE_SITE").unwrap_or_else(|| "https://securetoken.googleapis.com".into());
    let h = [("Content-Type".to_string(), "application/x-www-form-urlencoded".to_string())];
    let safe: String = refresh.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect();
    let (c, got) = request("POST", &format!("{base}/v1/token?key={KEY}"), &h, Body::Bytes(format!("grant_type=refresh_token&refresh_token={safe}").as_bytes()), None).map_err(Fail::Net)?;
    let v: Value = serde_json::from_slice(&got).unwrap_or(Value::Null);
    if c == 400 || c == 403 { return Err(Fail::Login("로그인이 풀렸어요. 다시 로그인해 주세요".into())); }
    if c != 200 { return Err(Fail::Net(format!("로그인을 확인하지 못했어요 ({c})"))); }
    Ok((s(&v, "id_token"), s(&v, "user_id"), s(&v, "refresh_token")))
}

pub struct Api { refresh: String, token: Mutex<Option<(String, Instant)>> }
impl Api {
    pub fn new(refresh: String) -> Self { Api { refresh, token: Mutex::new(None) } }
    fn token(&self) -> Result<String, Fail> {
        let mut g = self.token.lock().unwrap();
        if let Some((t, at)) = &*g { if at.elapsed() < Duration::from_secs(50 * 60) { return Ok(t.clone()); } }
        let (t, _, _) = exchange(&self.refresh)?;
        *g = Some((t.clone(), Instant::now())); Ok(t)
    }
    pub fn call(&self, action: &str, mut b: Value) -> Result<Value, Fail> {
        b["action"] = json!(action);
        for again in [true, false] {
            let (c, v) = post_json(&format!("{}/api/paldrive", site()), Some(&self.token()?), &b)?;
            if c == 200 { return Ok(v); }
            if c == 401 { *self.token.lock().unwrap() = None; if again { continue; } return Err(Fail::Login("로그인이 풀렸어요. 다시 로그인해 주세요".into())); }
            let msg = s(&v, "message");
            if c >= 500 && c != 503 || c == 0 { return Err(Fail::Net(if msg.is_empty() { format!("서버 오류 ({c})") } else { msg })); }
            return Err(Fail::Server(c, s(&v, "error"), if msg.is_empty() { format!("처리하지 못했어요 ({c})") } else { msg }));
        }
        unreachable!()
    }
    pub fn upload(&self, name: &str, parent: &str, replace: &str, f: &mut File, size: u64) -> Result<String, Fail> {
        let r = self.call("upload", json!({ "name": name, "parent": parent, "size": size, "type": "", "replace": replace }))?;
        let id = s(&r, "id");
        let heads: Vec<_> = r["headers"].as_object().map(|o| o.iter().map(|(k, v)| (k.clone(), v.as_str().unwrap_or("").to_string())).collect()).unwrap_or_default();
        let out = match request("PUT", &s(&r, "url"), &heads, Body::File(f, size), None) {
            Ok((c, _)) if c < 300 => self.call("done", json!({ "id": id })).map(|_| id.clone()),
            Ok((c, _)) => Err(Fail::Net(format!("저장소가 업로드를 거절했어요 ({c})"))),
            Err(e) => Err(Fail::Net(e)),
        };
        if out.is_err() { let _ = self.call("remove", json!({ "id": id })); }
        out
    }
    pub fn download(&self, id: &str, to: &mut dyn std::io::Write) -> Result<(), Fail> {
        let r = self.call("download", json!({ "id": id, "ack": true }))?;
        match request("GET", &s(&r, "url"), &[], Body::None, Some(to)) { Ok((c, _)) if c < 300 => Ok(()), Ok((c, _)) => Err(Fail::Net(format!("내려받지 못했어요 ({c})"))), Err(e) => Err(Fail::Net(e)) }
    }
}

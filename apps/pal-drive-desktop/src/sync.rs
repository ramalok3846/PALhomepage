//! 폴더 동기화. 지난번 상태(state.json) · 지금 이 PC · 지금 드라이브 셋을 비교해요.
//!  · 지우기는 언제나 되돌릴 수 있게: 드라이브 쪽은 휴지통(30일), 이 PC 쪽은 폴더 안 .paldrive/removed (30일)
//!  · 양쪽에서 같이 고쳤으면 둘 다 남겨요: "이름 (이 PC 사본 …)"
//!  · 폴더를 읽지 못하거나 표식(.paldrive/uid)이 없으면 "지웠다"고 보지 않아요
use crate::api::{Api, Fail};
use serde_json::{json, Value};
use std::{sync::Arc, cmp::Ordering, collections::{BTreeMap, HashMap, HashSet}, fs, io::Read, path::{Path, PathBuf}, time::{Duration, Instant, SystemTime, UNIX_EPOCH}};

pub const META: &str = ".paldrive";
#[derive(Clone, Debug, PartialEq)]
struct Entry { id: String, dir: bool, size: u64, mtime: i64, hash: String, rname: String }
#[derive(Clone, Debug, PartialEq)]
struct Local { dir: bool, size: u64, mtime: i64 }
#[derive(Clone, Debug)]
struct Remote { id: String, dir: bool, size: u64, at: u64, name: String }
#[derive(Clone, Debug)]
pub struct Info { pub used: u64, pub limit: Option<u64> }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Act { Up, Down, Del, Move, Skip }

/// 파일 내용을 열 때만 받는 Windows 기능 (cloud.rs). 없으면 모두 받아 둬요
#[allow(dead_code)]
pub trait Cloud: Send {
    fn create(&self, p: &Path, id: &str, size: u64, at: u64) -> Result<(), String>; // 내용 없이 자리만
    fn adopt(&self, p: &Path, id: &str) -> Result<(), String>; // 이 파일 = 드라이브의 id, 지금 같음
    fn id(&self, p: &Path) -> Option<String>;
    fn hydrate(&self, p: &Path) -> Result<(), String>; // 내용 받기
    fn free(&self, p: &Path, same: &dyn Fn() -> bool) -> Result<(), String>; // 내용 비우기 (목록에는 남아요). 혼자 연 뒤에 same 으로 한 번 더 확인해요
    fn release(&self, p: &Path) -> Result<(), String>; // 보통 파일로
}
#[cfg(windows)] fn attrs(m: &fs::Metadata) -> u32 { use std::os::windows::fs::MetadataExt; m.file_attributes() }
#[cfg(not(windows))] fn attrs(_: &fs::Metadata) -> u32 { 0 }
const ONLINE: u32 = 0x40_0000; const PINNED: u32 = 0x8_0000; const UNPINNED: u32 = 0x10_0000; // RECALL_ON_DATA_ACCESS · "항상 유지" · "공간 확보"
/// 아직 내용을 받지 않은 파일
fn online(p: &Path) -> bool { fs::symlink_metadata(p).map(|m| m.is_file() && attrs(&m) & ONLINE != 0).unwrap_or(false) }
/// 앱을 지우기 전에: 내용이 드라이브에만 있는 파일을 목록에서 빼요 (드라이브의 파일은 그대로)
#[allow(dead_code)]
pub fn forget_online(root: &Path) {
    let _ = fs::remove_file(root.join(META).join("state.json")); if root.join(META).join("state.json").exists() { return; } // 기억이 남으면 "지웠다"고 볼 수 있어서 먼저 없애요
    let mut todo = vec![root.to_path_buf()];
    while let Some(d) = todo.pop() { for f in fs::read_dir(&d).into_iter().flatten().flatten() { let p = f.path(); if f.file_type().map(|t| t.is_dir()).unwrap_or(false) { todo.push(p); } else if online(&p) { let _ = fs::remove_file(&p); } } }
}

pub struct Engine {
    pub cloud: Option<Box<dyn Cloud>>, unmarked: HashSet<String>,
    pub api: Arc<Api>, pub root: PathBuf, uid: String, state: BTreeMap<String, Entry>, pub rev: String, last_full: Option<Instant>,
    failed: HashMap<String, (Local, Instant)>, pub problems: BTreeMap<String, String>, pub info: Option<Info>,
    pub on: Box<dyn FnMut(Act, &str, bool) + Send>, // (무엇을, 어느 파일, 끝났나)
    pub paused: Box<dyn Fn() -> bool + Send>, pub soon: bool,
}

fn name_of(p: &str) -> &str { p.rsplit('/').next().unwrap() }
fn parent_of(p: &str) -> &str { p.rfind('/').map(|k| &p[..k]).unwrap_or("") }
fn join(a: &str, b: &str) -> String { if a.is_empty() { b.into() } else { format!("{a}/{b}") } }
fn under(p: &str, dir: &str) -> bool { p.len() > dir.len() && p.starts_with(dir) && p.as_bytes()[dir.len()] == b'/' }
fn ext(n: &str) -> String { n.rfind('.').map(|k| n[k + 1..].to_lowercase()).unwrap_or_default() }
fn depth(a: &str, b: &str) -> Ordering { a.matches('/').count().cmp(&b.matches('/').count()).then(a.cmp(b)) }
fn junk(n: &str) -> bool { matches!(n.to_lowercase().as_str(), "desktop.ini" | "thumbs.db" | ".ds_store") }
/// 동기화하지 않는 파일 (임시 파일 등)
fn ignored(n: &str) -> bool { let l = n.to_lowercase(); junk(n) || n.starts_with("~$") || l.ends_with(".tmp") || l.ends_with(".crdownload") || l.ends_with(".part") }
/// Windows 에서 쓸 수 있는 이름으로
pub fn safe_name(n: &str) -> String {
    let t: String = n.chars().map(|c| if c < ' ' || "<>:\"/\\|?*".contains(c) { '_' } else { c }).collect();
    let t = t.trim_end_matches(['.', ' ']).trim_start();
    let stem = t.split('.').next().unwrap_or("").trim_end().to_uppercase();
    let dev = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL") || (stem.len() == 4 && (stem.starts_with("COM") || stem.starts_with("LPT")) && stem.as_bytes()[3].is_ascii_digit());
    if t.is_empty() || dev || t.eq_ignore_ascii_case(META) { format!("_{t}") } else { t.to_string() }
}
fn numbered(n: &str, k: usize) -> String { match n.rfind('.') { Some(i) if i > 0 => format!("{} ({k}){}", &n[..i], &n[i..]), _ => format!("{n} ({k})") } }
fn now() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) }
fn mtime(m: &fs::Metadata) -> i64 { m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_nanos() as i64).unwrap_or(0) }
/// 내용이 같은지 보는 지문 (보안용이 아니에요)
fn hash(p: &Path) -> std::io::Result<String> {
    let (mut h, mut buf) = (Hash::default(), vec![0u8; 1 << 18]); let mut f = fs::File::open(p)?;
    loop { let n = f.read(&mut buf)?; if n == 0 { break; } h.add(&buf[..n]); } Ok(h.text())
}
pub struct Hash(u64, u64);
impl Default for Hash { fn default() -> Self { Hash(0xcbf29ce484222325, 0x9e3779b97f4a7c15) } }
impl Hash {
    pub fn add(&mut self, b: &[u8]) { for x in b { self.0 = (self.0 ^ *x as u64).wrapping_mul(0x100000001b3); self.1 = (self.1.rotate_left(5) ^ *x as u64).wrapping_mul(0x517cc1b727220a95); } }
    pub fn text(&self) -> String { format!("{:016x}{:016x}", self.0, self.1) }
}
/// 열 때 받은 파일의 지문 (드라이브의 id → 지문). 올릴 때마다 id 가 새로 생겨서 같은 id 면 내용도 같아요
pub static SEEN: std::sync::Mutex<BTreeMap<String, String>> = std::sync::Mutex::new(BTreeMap::new());
fn io(what: &str) -> impl Fn(std::io::Error) -> Fail + '_ { move |e| Fail::Net(format!("{what}: {e}")) }

impl Engine {
    pub fn new(api: Api, root: PathBuf, uid: String) -> Result<Self, Fail> {
        let meta = root.join(META); let marker = meta.join("uid");
        let known = fs::read_to_string(&marker).map(|x| x.trim() == uid).unwrap_or(false);
        for d in ["tmp", "removed"] { fs::create_dir_all(meta.join(d)).map_err(io("동기화 폴더를 만들지 못했어요"))?; }
        #[cfg(windows)] crate::sys::hide(&meta);
        if let Ok(l) = fs::read_dir(meta.join("tmp")) { for f in l.flatten() { let _ = fs::remove_file(f.path()); } }
        let mut state = BTreeMap::new();
        if known { // 표식이 없으면(폴더를 새로 만들었으면) 예전 상태를 버리고 처음부터 맞춰요
            if let Some(o) = fs::read(meta.join("state.json")).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).and_then(|v| v["files"].as_object().cloned()) {
                for (k, v) in o { let s = |n: &str| v[n].as_str().unwrap_or("").to_string(); state.insert(k.clone(), Entry { id: s("id"), dir: v["dir"] == true, size: v["size"].as_u64().unwrap_or(0), mtime: v["mtime"].as_i64().unwrap_or(0), hash: s("hash"), rname: s("rname") }); }
            }
        }
        fs::write(&marker, &uid).map_err(io("동기화 폴더에 쓰지 못했어요"))?;
        Ok(Engine { cloud: None, unmarked: HashSet::new(), api: Arc::new(api), root, uid, state, rev: String::new(), last_full: None, failed: HashMap::new(), problems: BTreeMap::new(), info: None, on: Box::new(|_, _, _| {}), paused: Box::new(|| false), soon: false })
    }
    fn abs(&self, p: &str) -> PathBuf { let mut r = self.root.clone(); for x in p.split('/') { r.push(x); } r }
    fn save(&self) -> Result<(), Fail> {
        let files: serde_json::Map<String, Value> = self.state.iter().map(|(k, e)| (k.clone(), json!({ "id": e.id, "dir": e.dir, "size": e.size, "mtime": e.mtime, "hash": e.hash, "rname": e.rname }))).collect();
        let (t, f) = (self.root.join(META).join("state.new"), self.root.join(META).join("state.json"));
        fs::write(&t, json!({ "v": 1, "files": files }).to_string()).and_then(|_| fs::rename(&t, &f)).map_err(io("동기화 상태를 저장하지 못했어요"))
    }
    fn guard(&self) -> Result<(), Fail> {
        match fs::read_to_string(self.root.join(META).join("uid")) { Ok(u) if u.trim() == self.uid => Ok(()), _ => Err(Fail::Net("동기화 폴더가 없어졌거나 바뀌었어요. 앱을 다시 시작해 주세요".into())) }
    }
    fn scan(&self) -> Result<BTreeMap<String, Local>, Fail> {
        let (mut out, mut todo) = (BTreeMap::new(), vec![String::new()]);
        while let Some(d) = todo.pop() {
            let dir = if d.is_empty() { self.root.clone() } else { self.abs(&d) };
            for f in fs::read_dir(&dir).map_err(io("폴더를 읽지 못했어요"))? {
                let f = f.map_err(io("폴더를 읽지 못했어요"))?;
                let Some(n) = f.file_name().to_str().map(String::from) else { continue };
                if d.is_empty() && n.eq_ignore_ascii_case(META) { continue; }
                let m = match f.metadata() { Ok(m) => m, Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue, Err(e) => return Err(io("파일을 읽지 못했어요")(e)) };
                if f.file_type().map(|t| t.is_symlink()).unwrap_or(true) { continue; } // 바로가기(심볼릭 링크 · 정션)는 따라가지 않아요
                let p = join(&d, &n);
                if m.is_dir() { out.insert(p.clone(), Local { dir: true, size: 0, mtime: 0 }); todo.push(p); } else if !ignored(&n) { out.insert(p, Local { dir: false, size: m.len(), mtime: mtime(&m) }); }
            }
        }
        Ok(out)
    }
    /// 이 PC 에서 바뀐 것이 있나 (서버에 묻지 않아요)
    pub fn local_dirty(&self) -> bool {
        self.scan().map(|l| l.len() != self.state.len() || l.iter().any(|(p, x)| match self.state.get(p) { Some(e) => e.dir != x.dir || (!e.dir && (e.size != x.size || e.mtime != x.mtime)), None => true })).unwrap_or(false)
    }
    /// 드라이브에서 바뀐 것이 있나
    pub fn remote_dirty(&self) -> Result<bool, Fail> {
        if self.last_full.map(|t| t.elapsed() > Duration::from_secs(600)).unwrap_or(true) { return Ok(true); }
        Ok(self.api.call("rev", json!({}))?["rev"].as_str().unwrap_or("") != self.rev)
    }

    /// 드라이브 목록 → 이 PC 에서의 경로. 이미 받은 것은 그 이름을 지키고, 겹치는 이름에는 (2) 를 붙여요
    fn layout(&self, list: &Value) -> BTreeMap<String, Remote> {
        let mut kids: HashMap<String, Vec<Remote>> = HashMap::new();
        for i in list.as_array().into_iter().flatten() {
            if i["trashedAt"].as_u64().unwrap_or(0) > 0 { continue; }
            let r = Remote { id: i["id"].as_str().unwrap_or("").into(), dir: i["dir"] == true, size: i["size"].as_u64().unwrap_or(0), at: i["at"].as_u64().unwrap_or(0), name: i["name"].as_str().unwrap_or("").into() };
            if r.id.is_empty() || (!r.dir && ignored(&safe_name(&r.name))) { continue; }
            kids.entry(i["parent"].as_str().unwrap_or("").into()).or_default().push(r);
        }
        let had: HashMap<&str, (&String, &Entry)> = self.state.iter().map(|(p, e)| (e.id.as_str(), (p, e))).collect();
        let (mut out, mut todo, mut seen) = (BTreeMap::new(), vec![(String::new(), String::new(), 0)], HashSet::new());
        while let Some((id, path, lv)) = todo.pop() {
            if lv > 30 || !seen.insert(id.clone()) { continue; }
            let mut l = kids.remove(&id).unwrap_or_default();
            let keep = |r: &Remote| had.get(r.id.as_str()).filter(|(_, e)| e.rname == r.name).map(|(p, _)| name_of(p).to_string());
            l.sort_by(|a, b| keep(b).is_some().cmp(&keep(a).is_some()).then(a.at.cmp(&b.at)).then(a.id.cmp(&b.id)));
            let mut used = HashSet::new();
            for r in l {
                let base = keep(&r).unwrap_or_else(|| safe_name(&r.name)); let (mut n, mut k) = (base.clone(), 2);
                while !used.insert(n.to_lowercase()) { n = numbered(&base, k); k += 1; }
                let p = join(&path, &n);
                if r.dir { todo.push((r.id.clone(), p.clone(), lv + 1)); }
                out.insert(p, r);
            }
        }
        out
    }
    /// 상태에서 경로(와 그 안)를 옮겨 적어요
    fn rebase(&mut self, from: &str, to: &str) {
        let keys: Vec<String> = self.state.keys().filter(|k| *k == from || under(k, from)).cloned().collect();
        for k in keys { let e = self.state.remove(&k).unwrap(); self.state.insert(format!("{to}{}", &k[from.len()..]), e); }
    }
    fn forget(&mut self, p: &str) { self.state.retain(|k, _| k != p && !under(k, p)); }
    /// 비어 있는 이름 찾기
    fn free(&self, p: &str, tag: &str) -> String {
        let n = name_of(p); let (a, b) = match n.rfind('.') { Some(i) if i > 0 => (&n[..i], &n[i..]), _ => (n, "") };
        (1..).map(|k| join(parent_of(p), &format!("{a} ({tag}{}){b}", if k > 1 { format!(" {k}") } else { String::new() }))).find(|x| !self.abs(x).exists() && !self.state.contains_key(x)).unwrap()
    }
    /// 이 PC 에서 치우기: 바로 지우지 않고 .paldrive/removed 에 30일 둬요
    fn quarantine(&self, p: &str) -> std::io::Result<()> { if online(&self.abs(p)) { return fs::remove_file(self.abs(p)); } if let Some(c) = &self.cloud { let _r = c.release(&self.abs(p)); #[cfg(feature = "dev")] if let Err(x) = _r { println!("RELEASE {p}: {x}"); } } let d = self.root.join(META).join("removed").join(now().to_string()); fs::create_dir_all(&d)?; let mut to = d.join(name_of(p)); let mut k = 2; while to.exists() { to = d.join(numbered(name_of(p), k)); k += 1; } fs::rename(self.abs(p), to) }
    fn purge(&self) { if let Ok(l) = fs::read_dir(self.root.join(META).join("removed")) { for d in l.flatten() { if d.file_name().to_str().and_then(|n| n.parse::<u64>().ok()).map(|t| t + 30 * 86400 < now()).unwrap_or(false) { let _ = fs::remove_dir_all(d.path()); } } } }
    fn same(&self, p: &str, e: &Entry) -> bool { fs::metadata(self.abs(p)).map(|m| m.is_file() && m.len() == e.size && (mtime(&m) == e.mtime || attrs(&m) & ONLINE != 0 || hash(&self.abs(p)).map(|h| h == e.hash).unwrap_or(false))).unwrap_or(false) }
    /// 파일 하나의 문제는 적어 두고 계속, 연결 · 로그인 문제는 멈춰요
    fn item(&mut self, p: &str, r: Result<(), Fail>) -> Result<(), Fail> {
        match r { Ok(()) => { self.problems.remove(p); Ok(()) }
            Err(Fail::Server(c, code, m)) if c != 503 && !matches!(code.as_str(), "suspended" | "readonly" | "guardian_blocked" | "terms_required" | "guardian_consent_required") => { self.problems.insert(p.into(), m); (self.on)(Act::Skip, p, true); Ok(()) }
            Err(e) => Err(e) }
    }
    /// Windows 에 "드라이브와 같음" 표시. 쓰는 중이라 안 되면 다음에 다시 해요
    fn mark(&mut self, p: &str) { let Some(c) = &self.cloud else { return }; let Some(e) = self.state.get(p) else { self.unmarked.remove(p); return }; match c.adopt(&self.abs(p), &e.id) { Ok(()) => { self.unmarked.remove(p); } Err(_x) => { #[cfg(feature = "dev")] println!("MARK {p}: {_x}"); self.unmarked.insert(p.into()); } } }
    /// 탐색기의 "항상 이 장치에 유지" · "공간 확보" 를 들어줘요. all = 모두 비우기, idle = 이 시간 넘게 안 연 것만 비우기
    #[allow(dead_code)]
    pub fn tidy(&mut self, all: bool, idle: Option<Duration>) {
        if self.cloud.is_none() { return; }
        for p in self.unmarked.clone() { let a = self.abs(&p); let same = match (self.state.get(&p), fs::metadata(&a)) { (Some(e), Ok(m)) => e.dir || (m.len() == e.size && mtime(&m) == e.mtime), _ => false }; if same { self.mark(&p); } else { self.unmarked.remove(&p); } }
        for (p, e) in self.state.iter().filter(|(_, e)| !e.dir && e.size > 0) {
            let a = self.abs(p); let Ok(m) = fs::metadata(&a) else { continue }; let (f, c) = (attrs(&m), self.cloud.as_ref().unwrap());
            if f & ONLINE != 0 { if f & PINNED != 0 { let _ = c.hydrate(&a); } continue; }
            let old = || idle.map(|d| m.accessed().ok().into_iter().chain(m.modified().ok()).chain(m.created().ok()).max().and_then(|t| t.elapsed().ok()).map(|t| t > d).unwrap_or(false)).unwrap_or(false);
            if f & PINNED != 0 || !(all || f & UNPINNED != 0 || old()) || m.len() != e.size || mtime(&m) != e.mtime { continue; }
            if c.id(&a).as_deref() == Some(&e.id) { let _r = c.free(&a, &|| fs::metadata(&a).map(|m| m.len() == e.size && mtime(&m) == e.mtime).unwrap_or(false)); #[cfg(feature = "dev")] if let Err(x) = _r { println!("FREE {p}: {x}"); } } // 드라이브의 어느 파일인지 확실할 때만 비워요
        }
    }
    /// 이미 받아 둔 파일에 모두 표시하기 (예전 버전에서 올라온 뒤 처음 한 번)
    #[allow(dead_code)]
    pub fn mark_all(&mut self) { let l: Vec<String> = self.state.iter().filter(|(p, e)| fs::metadata(self.abs(p)).map(|m| e.dir || (m.len() == e.size && mtime(&m) == e.mtime)).unwrap_or(false)).map(|(p, _)| p.clone()).collect(); for p in l { self.mark(&p); } }
    fn remote_dir(&mut self, p: &str) -> Result<String, Fail> {
        if p.is_empty() { return Ok(String::new()); }
        if let Some(e) = self.state.get(p) { return Ok(e.id.clone()); }
        let parent = self.remote_dir(parent_of(p))?;
        let id = self.api.call("mkdir", json!({ "name": name_of(p), "parent": parent }))?["id"].as_str().unwrap_or("").to_string();
        self.state.insert(p.into(), Entry { id: id.clone(), dir: true, size: 0, mtime: 0, hash: String::new(), rname: name_of(p).into() });
        self.mark(p); Ok(id)
    }
    fn send(&mut self, p: &str, l: &Local, replace: &str) -> Result<(), Fail> {
        if let Some((x, at)) = self.failed.get(p) { if x == l && at.elapsed() < Duration::from_secs(600) { return Ok(()); } } // 안 되는 파일을 계속 올려 보지 않아요
        let age = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos() as i64).unwrap_or(0) - l.mtime;
        if (0..1_500_000_000).contains(&age) { self.soon = true; return Ok(()); } // 아직 쓰는 중일 수 있어요
        if name_of(p).encode_utf16().count() > 120 { self.problems.insert(p.into(), "이름이 너무 길어요 (120자까지)".into()); return Ok(()); }
        let parent = self.remote_dir(parent_of(p))?; let f = self.abs(p);
        let (Ok(h), Ok(mut file)) = (hash(&f), fs::File::open(&f)) else { self.soon = true; self.problems.insert(p.into(), "다른 프로그램이 쓰고 있어요. 닫으면 올려요".into()); return Ok(()); };
        (self.on)(Act::Up, p, false);
        match self.api.upload(name_of(p), &parent, replace, &mut file, l.size) {
            Ok(id) => { self.failed.remove(p); self.problems.remove(p); self.state.insert(p.into(), Entry { id, dir: false, size: l.size, mtime: l.mtime, hash: h, rname: name_of(p).into() }); self.mark(p); (self.on)(Act::Up, p, true); Ok(()) }
            Err(e) => { if matches!(e, Fail::Server(..)) { self.failed.insert(p.into(), (l.clone(), Instant::now())); } Err(e) }
        }
    }
    fn fetch(&mut self, p: &str, r: &Remote) -> Result<(), Fail> {
        if let Some(c) = &self.cloud { // 내용은 열 때 받아요
            let to = self.abs(p); if online(&to) { let _ = fs::remove_file(&to); } // 내용이 없는 예전 자리
            if !to.exists() {
                if let Some(d) = to.parent() { fs::create_dir_all(d).map_err(io("폴더를 만들지 못했어요"))?; }
                c.create(&to, &r.id, r.size, r.at).map_err(|e| Fail::Net(format!("파일 자리를 만들지 못했어요 ({e})")))?;
                let m = fs::metadata(&to).map_err(io("파일을 읽지 못했어요"))?;
                self.state.insert(p.into(), Entry { id: r.id.clone(), dir: false, size: m.len(), mtime: mtime(&m), hash: String::new(), rname: r.name.clone() }); (self.on)(Act::Down, p, true); return Ok(());
            }
        }
        (self.on)(Act::Down, p, false);
        let (tmp, to) = (self.root.join(META).join("tmp").join(&r.id), self.abs(p)); let w = "디스크에 쓰지 못했어요";
        let got = (|| { let mut f = fs::File::create(&tmp).map_err(io(w))?; self.api.download(&r.id, &mut f)?; let _ = f.set_modified(UNIX_EPOCH + Duration::from_millis(r.at)); f.sync_all().map_err(io(w))?;
            if f.metadata().map_err(io(w))?.len() != r.size { return Err(Fail::Net("파일을 끝까지 받지 못했어요".into())); } Ok(()) })();
        if let Err(e) = got { let _ = fs::remove_file(&tmp); return Err(e); }
        let h = hash(&tmp).map_err(io(w))?;
        if to.exists() { // 상태에 없던 파일이 이 PC 에도 있어요: 같으면 그대로, 다르면 둘 다 남겨요
            if to.is_file() && hash(&to).map(|x| x == h).unwrap_or(false) { let _ = fs::remove_file(&tmp); }
            else { let c = self.free(p, "이 PC 사본"); if fs::rename(&to, self.abs(&c)).is_err() { let _ = fs::remove_file(&tmp); self.soon = true; return Ok(()); } fs::rename(&tmp, &to).map_err(io(w))?; }
        } else { if let Some(d) = to.parent() { fs::create_dir_all(d).map_err(io(w))?; } fs::rename(&tmp, &to).map_err(io(w))?; }
        let m = fs::metadata(&to).map_err(io(w))?;
        self.state.insert(p.into(), Entry { id: r.id.clone(), dir: false, size: m.len(), mtime: mtime(&m), hash: h, rname: r.name.clone() }); self.mark(p);
        (self.on)(Act::Down, p, true); Ok(())
    }

    /// 한 번 맞추기
    pub fn cycle(&mut self) -> Result<(), Fail> {
        self.soon = false; self.guard()?;
        { let mut s = SEEN.lock().unwrap(); if !s.is_empty() { for e in self.state.values_mut().filter(|e| e.hash.is_empty() && !e.dir) { if let Some(h) = s.remove(&e.id) { e.hash = h; } } s.clear(); } }
        let r = self.run(); let s = self.save();
        if r.is_ok() && !(self.paused)() { self.last_full = Some(Instant::now()); } else { self.last_full = None; }
        r.and(s)
    }
    fn run(&mut self) -> Result<(), Fail> { // 드라이브 쪽 구조를 바꿨으면 목록을 새로 받아 다시 맞춰요
        for last in [false, false, false, true] { if self.round(last)? { return Ok(()); } } Ok(())
    }
    /// 끝까지 갔으면 true, 옮기기 · 지우기를 보내서 목록이 달라졌으면 false
    fn round(&mut self, last: bool) -> Result<bool, Fail> {
        let list = self.api.call("list", json!({}))?;
        if !list["items"].is_array() { return Err(Fail::Net("목록을 읽지 못했어요".into())); }
        self.info = Some(Info { used: list["used"].as_u64().unwrap_or(0), limit: list["limit"].as_u64() });
        let blocked: HashSet<String> = list["block"].as_array().into_iter().flatten().filter_map(|x| x.as_str().map(String::from)).collect();
        let max = list["fileLimit"].as_u64();
        self.purge();

        // 1) 드라이브에서 옮기거나 이름을 바꾼 것 → 이 PC 에서도
        for _ in 0..20000 {
            let want = self.layout(&list["items"]); let at: HashMap<&str, &String> = want.iter().map(|(p, r)| (r.id.as_str(), p)).collect();
// 옮겨 갈 자리가 얕은 것부터: 위 폴더가 먼저 자리를 잡아야 해요
            let Some((from, to)) = self.state.iter().filter_map(|(p, e)| at.get(e.id.as_str()).filter(|t| **t != p).map(|t| (p.clone(), (*t).clone()))).min_by(|a, b| depth(&a.1, &b.1)) else { break };
            let rname = want[&to].name.clone();
            if self.state.get(&to).map(|e| e.id == self.state[&from].id).unwrap_or(false) { self.forget(&from); continue; }
            let (a, b) = (self.abs(&from), self.abs(&to));
            if a.exists() {
                if b.exists() && from.to_lowercase() != to.to_lowercase() { // 자리를 차지한 것을 잠깐 비켜요 (서로 이름을 바꾼 경우 포함)
                    let c = self.free(&to, if self.state.contains_key(&to) { "옮기는 중" } else { "이 PC 사본" });
                    fs::rename(&b, self.abs(&c)).map_err(io("파일을 옮기지 못했어요"))?; self.rebase(&to, &c);
                }
                if let Some(d) = b.parent() { fs::create_dir_all(d).map_err(io("폴더를 만들지 못했어요"))?; }
                fs::rename(&a, &b).map_err(io("파일을 옮기지 못했어요"))?; (self.on)(Act::Move, &to, true);
            } else if self.state.contains_key(&to) { self.forget(&to); }
            self.rebase(&from, &to); if let Some(e) = self.state.get_mut(&to) { e.rname = rname; }
        }
        let remote = self.layout(&list["items"]); let live: HashSet<String> = remote.values().map(|r| r.id.clone()).collect();

        // 2) 이 PC 에서 옮기거나 이름을 바꾼 것 → 드라이브에서도 (다시 올리지 않아요)
        let mut local = self.scan()?;
        if let Some(c) = &self.cloud { // 내용을 안 받은 채 확장자를 바꾼 파일 등: 드라이브에서 지우기 전에 내용부터 받아요
            for (p, l) in &local {
                let a = self.abs(p); if l.dir || self.state.contains_key(p) || remote.contains_key(p) || !online(&a) { continue; }
                if self.state.values().any(|e| e.size == l.size && e.mtime == l.mtime && c.id(&a).as_deref() == Some(&e.id) && ext(&e.rname) == ext(p)) { continue; } // 이름만 바꿨거나 옮긴 것
                if c.hydrate(&a).is_err() { if c.id(&a).map(|i| live.contains(&i)).unwrap_or(false) { return Err(Fail::Net("파일 내용을 받지 못했어요. 잠시 뒤 다시 할게요".into())); } self.problems.insert(p.clone(), "드라이브에 없는 파일이라 열 수 없어요".into()); }
            }
        }
        let mut changed = self.push_moves(&local, &live)?;

        // 3) 지운 것
        let mut keys: Vec<String> = self.state.keys().cloned().collect(); keys.sort_by(|a, b| depth(a, b));
        for p in &keys {
            let Some(e) = self.state.get(p).cloned() else { continue };
            let here = local.get(p).map(|l| l.dir == e.dir).unwrap_or(false);
            if live.contains(&e.id) && !here { // 이 PC 에서 지웠어요 → 휴지통으로
                if e.dir && remote.iter().any(|(q, r)| under(q, p) && self.state.get(q).map(|x| x.id != r.id).unwrap_or(true)) { self.state.remove(p); continue; } // 다른 곳에서 새로 넣은 것이 있으면 폴더는 살려요
                let r = self.api.call("trash", json!({ "id": e.id })).map(|_| ());
                if r.is_ok() { changed = true; self.forget(p); (self.on)(Act::Del, p, true); }
                self.item(p, r)?;
            } else if !live.contains(&e.id) && !here { self.state.remove(p); }
        }
        for p in keys.iter().rev() { // 드라이브에서 지웠어요 → 안쪽부터 치워요
            let Some(e) = self.state.get(p).cloned() else { continue };
            if live.contains(&e.id) { continue; }
            if e.dir { if let Ok(l) = fs::read_dir(self.abs(p)) { for f in l.flatten() { if f.file_name().to_str().map(junk).unwrap_or(false) { let _ = fs::remove_file(f.path()); } } } if fs::remove_dir(self.abs(p)).is_ok() { local.remove(p); } self.state.remove(p); }
            else if self.same(p, &e) { if self.quarantine(p).is_ok() { self.state.remove(p); local.remove(p); if !remote.contains_key(p) { (self.on)(Act::Del, p, true); } } else { self.soon = true; self.problems.insert(p.clone(), "다른 프로그램이 쓰고 있어서 아직 지우지 못했어요".into()); } }
            else { self.state.remove(p); } // 이 PC 에서 고친 파일이면 남겨서 새로 올려요
        }
        self.problems.retain(|p, _| local.contains_key(p));
        if changed { if last { self.soon = true; } return Ok(last); }

        // 4) 드라이브에 새로 생긴 것 → 이 PC 로 (위 폴더부터)
        let mut down: Vec<&String> = remote.keys().filter(|p| !self.state.contains_key(*p)).collect(); down.sort_by(|a, b| depth(a, b));
        let down: Vec<(String, Remote)> = down.into_iter().map(|p| (p.clone(), remote[p].clone())).collect();
        for (p, r) in &down {
            if (self.paused)() { return Ok(true); }
            let f = self.abs(p);
            if r.dir {
                if f.is_file() { let c = self.free(p, "이 PC 사본"); fs::rename(&f, self.abs(&c)).map_err(io("파일을 옮기지 못했어요"))?; }
                fs::create_dir_all(&f).map_err(io("폴더를 만들지 못했어요"))?;
                self.state.insert(p.clone(), Entry { id: r.id.clone(), dir: true, size: 0, mtime: 0, hash: String::new(), rname: r.name.clone() }); self.mark(p);
            } else { let x = self.fetch(p, r); self.item(p, x)?; }
        }

        // 5) 이 PC 에서 고쳤거나 새로 만든 것 → 드라이브로 (위 폴더부터)
        let local = self.scan()?; let mut keys: Vec<&String> = local.keys().collect(); keys.sort_by(|a, b| depth(a, b));
        for p in keys {
            if (self.paused)() { return Ok(true); }
            let l = &local[p];
            let old = match self.state.get(p) {
                Some(e) if e.dir || (e.size == l.size && e.mtime == l.mtime) => continue,
                Some(e) => { let a = self.abs(p); if e.size == l.size && (online(&a) || hash(&a).map(|h| h == e.hash).unwrap_or(false)) { self.state.get_mut(p).unwrap().mtime = l.mtime; self.mark(p); continue; } e.id.clone() }
                None => String::new(),
            };
            if old.is_empty() && !l.dir && online(&self.abs(p)) { continue; } // 내용을 받을 수 없는 파일
            if remote.contains_key(p) && old.is_empty() { continue; } // 방금 받지 못한 파일 자리
            if l.dir { let r = self.remote_dir(p).map(|_| ()); self.item(p, r)?; continue; }
            if blocked.contains(&ext(p)) { self.problems.insert(p.clone(), format!(".{} 파일은 보안상 올릴 수 없어요", ext(p))); continue; }
            if max.map(|m| l.size > m).unwrap_or(false) { self.problems.insert(p.clone(), format!("파일 하나는 {}MB까지예요", max.unwrap() >> 20)); continue; }
            let r = self.send(p, l, &old); self.item(p, r)?;
        }
        self.rev = list["rev"].as_str().unwrap_or("").into();
        Ok(true)
    }
    fn push_moves(&mut self, local: &BTreeMap<String, Local>, live: &HashSet<String>) -> Result<bool, Fail> {
        let mut changed = false;
        // 폴더째: 안의 파일(이름 · 크기 · 시각)이 모두 같은 새 폴더가 있으면 폴더 하나만 옮겨요
        let set = |it: Vec<(String, u64, i64)>| { let mut v = it; v.sort(); v };
        let mut gone: Vec<String> = self.state.iter().filter(|(p, e)| e.dir && live.contains(&e.id) && !local.contains_key(*p)).map(|(p, _)| p.clone()).collect(); gone.sort_by(|a, b| depth(a, b));
        for d in gone {
            if !self.state.contains_key(&d) { continue; }
            let was = set(self.state.iter().filter(|(p, e)| under(p, &d) && !e.dir).map(|(p, e)| (p[d.len()..].to_string(), e.size, e.mtime)).collect());
            if was.is_empty() { continue; }
            let hit = local.iter().filter(|(p, l)| l.dir && !self.state.contains_key(*p)).map(|(p, _)| p).find(|n| was == set(local.iter().filter(|(p, l)| under(p, n) && !l.dir).map(|(p, l)| (p[n.len()..].to_string(), l.size, l.mtime)).collect()));
            if let Some(n) = hit { let r = self.relocate(&d, n); changed |= r.is_ok(); self.item(n, r)?; }
        }
        let gone: Vec<String> = self.state.iter().filter(|(p, e)| !e.dir && live.contains(&e.id) && !local.contains_key(*p)).map(|(p, _)| p.clone()).collect();
        for g in gone {
            let e = self.state[&g].clone();
            let mut c: Vec<&String> = local.iter().filter(|(p, l)| !l.dir && !self.state.contains_key(*p) && l.size == e.size && l.mtime == e.mtime && ext(p) == ext(&g) && (e.size > 0 || name_of(p) == name_of(&g))).map(|(p, _)| p).collect();
            c.sort_by_key(|p| name_of(p) != name_of(&g));
            if let Some(n) = c.first().map(|x| x.to_string()) { let r = self.relocate(&g, &n); changed |= r.is_ok(); self.item(&n, r)?; }
        }
        Ok(changed)
    }
    fn relocate(&mut self, from: &str, to: &str) -> Result<(), Fail> {
        let id = self.state[from].id.clone();
        if parent_of(from) != parent_of(to) { let parent = self.remote_dir(parent_of(to))?; self.api.call("move", json!({ "id": id, "parent": parent }))?; }
        if name_of(from) != name_of(to) { self.api.call("rename", json!({ "id": id, "name": name_of(to) }))?; self.state.get_mut(from).unwrap().rname = name_of(to).into(); }
        self.rebase(from, to); (self.on)(Act::Move, to, true); Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn names() {
        for (a, b) in [("a:b?.txt", "a_b_.txt"), ("CON.txt", "_CON.txt"), ("com1", "_com1"), ("끝. ", "끝"), ("..", "_"), (".paldrive", "_.paldrive"), ("컴퓨터.hwp", "컴퓨터.hwp")] { assert_eq!(safe_name(a), b); }
        assert_eq!(numbered("a.b.txt", 2), "a.b (2).txt"); assert!(under("a/b", "a") && !under("ab", "a") && !under("a", "a")); assert!(ignored("~$보고서.docx") && !ignored("a.txt"));
    }
}

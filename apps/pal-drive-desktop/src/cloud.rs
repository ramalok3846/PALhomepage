//! 구글 드라이브 · OneDrive 처럼: 파일 목록만 PC 에 두고 내용은 열 때 받아요 (Windows Cloud Files API, Windows 10 1709 이상).
//! 없는 Windows 에서는 attach 가 None 을 주고, 예전처럼 모두 받아 둬요.
use crate::{api::Api, sync::Cloud, sys::w};
use std::{ffi::{c_void, CString}, io::{self, Write}, mem::{size_of, transmute, zeroed}, path::Path, ptr::{null, null_mut}, sync::{Arc, OnceLock}};
use windows_sys::{core::GUID, Win32::{Foundation::*, Storage::{CloudFilters::*, FileSystem::*}, System::LibraryLoader::*}};

type Hr = i32;
const PROVIDER: GUID = GUID::from_u128(0x5b1f0a63_2c0e_4f57_8f2b_50414c445256);
const PAGE: usize = 1 << 18; // 한 번에 넘겨주는 크기 (4KB 의 배수)
struct Lib {
    register: unsafe extern "system" fn(*const u16, *const CF_SYNC_REGISTRATION, *const CF_SYNC_POLICIES, i32) -> Hr, unregister: unsafe extern "system" fn(*const u16) -> Hr,
    connect: unsafe extern "system" fn(*const u16, *const CF_CALLBACK_REGISTRATION, *const c_void, i32, *mut i64) -> Hr, disconnect: unsafe extern "system" fn(i64) -> Hr,
    execute: unsafe extern "system" fn(*const CF_OPERATION_INFO, *mut CF_OPERATION_PARAMETERS) -> Hr, progress: unsafe extern "system" fn(i64, i64, i64, i64) -> Hr,
    create: unsafe extern "system" fn(*const u16, *mut CF_PLACEHOLDER_CREATE_INFO, u32, i32, *mut u32) -> Hr,
    convert: unsafe extern "system" fn(HANDLE, *const c_void, u32, i32, *mut i64, *mut c_void) -> Hr,
    update: unsafe extern "system" fn(HANDLE, *const CF_FS_METADATA, *const c_void, u32, *const c_void, u32, i32, *mut i64, *mut c_void) -> Hr,
    open: unsafe extern "system" fn(*const u16, i32, *mut HANDLE) -> Hr, close: unsafe extern "system" fn(HANDLE),
    info: unsafe extern "system" fn(HANDLE, i32, *mut c_void, u32, *mut u32) -> Hr, pin: unsafe extern "system" fn(HANDLE, i32, i32, *mut c_void) -> Hr,
    dehydrate: unsafe extern "system" fn(HANDLE, i64, i64, i32, *mut c_void) -> Hr, hydrate: unsafe extern "system" fn(HANDLE, i64, i64, i32, *mut c_void) -> Hr, revert: unsafe extern "system" fn(HANDLE, i32, *mut c_void) -> Hr,
}
fn lib() -> Option<&'static Lib> {
    static L: OnceLock<Option<Lib>> = OnceLock::new();
    L.get_or_init(|| unsafe {
        let m = LoadLibraryExW(w("cldapi.dll").as_ptr(), null_mut(), LOAD_LIBRARY_SEARCH_SYSTEM32); if m.is_null() { return None; }
        macro_rules! f { ($n:literal) => { transmute(GetProcAddress(m, CString::new($n).unwrap().as_ptr() as _)?) }; }
        Some(Lib { register: f!("CfRegisterSyncRoot"), unregister: f!("CfUnregisterSyncRoot"), connect: f!("CfConnectSyncRoot"), disconnect: f!("CfDisconnectSyncRoot"), execute: f!("CfExecute"), progress: f!("CfReportProviderProgress"), create: f!("CfCreatePlaceholders"),
            convert: f!("CfConvertToPlaceholder"), update: f!("CfUpdatePlaceholder"), open: f!("CfOpenFileWithOplock"), close: f!("CfCloseHandle"), info: f!("CfGetPlaceholderInfo"), pin: f!("CfSetPinState"), dehydrate: f!("CfDehydratePlaceholder"), hydrate: f!("CfHydratePlaceholder"), revert: f!("CfRevertPlaceholder") })
    }).as_ref()
}
fn ok(at: &str, h: Hr) -> Result<(), String> { if h >= 0 { Ok(()) } else { Err(format!("{at} 0x{h:08X}")) } }

/// 이 폴더에 이어 두는 동안 열리는 파일의 내용을 받아 줘요
pub struct Mount { l: &'static Lib, key: i64 }
impl Drop for Mount { fn drop(&mut self) { unsafe { (self.l.disconnect)(self.key); } } }

pub fn attach(root: &Path, uid: &str, api: Arc<Api>) -> Result<Mount, String> {
    let l = lib().ok_or("이 Windows 에는 기능이 없어요")?; let p = w(root);
    unsafe {
        let (name, ver) = (w("PAL Drive"), w(env!("CARGO_PKG_VERSION"))); let id = uid.as_bytes();
        let reg = CF_SYNC_REGISTRATION { StructSize: size_of::<CF_SYNC_REGISTRATION>() as u32, ProviderName: name.as_ptr(), ProviderVersion: ver.as_ptr(), SyncRootIdentity: id.as_ptr() as _, SyncRootIdentityLength: id.len() as u32, FileIdentity: null(), FileIdentityLength: 0, ProviderId: PROVIDER };
        let pol = CF_SYNC_POLICIES { StructSize: size_of::<CF_SYNC_POLICIES>() as u32, Hydration: CF_HYDRATION_POLICY { Primary: CF_HYDRATION_POLICY_FULL, Modifier: CF_HYDRATION_POLICY_MODIFIER_AUTO_DEHYDRATION_ALLOWED }, Population: CF_POPULATION_POLICY { Primary: CF_POPULATION_POLICY_ALWAYS_FULL, Modifier: CF_POPULATION_POLICY_MODIFIER_NONE }, InSync: CF_INSYNC_POLICY_NONE, HardLink: CF_HARDLINK_POLICY_NONE, PlaceholderManagement: CF_PLACEHOLDER_MANAGEMENT_POLICY_DEFAULT };
        let base = CF_REGISTER_FLAG_DISABLE_ON_DEMAND_POPULATION_ON_ROOT | CF_REGISTER_FLAG_MARK_IN_SYNC_ON_ROOT;
        if (l.register)(p.as_ptr(), &reg, &pol, base | CF_REGISTER_FLAG_UPDATE) < 0 { ok("register", (l.register)(p.as_ptr(), &reg, &pol, base))?; }
        let table = [CF_CALLBACK_REGISTRATION { Type: CF_CALLBACK_TYPE_FETCH_DATA, Callback: Some(fetch) }, CF_CALLBACK_REGISTRATION { Type: CF_CALLBACK_TYPE_NONE, Callback: None }];
        let ctx = Arc::into_raw(api); let mut key = 0; // 콜백이 언제 끝날지 몰라서 풀지 않아요 (로그인할 때마다 아주 조금)
        ok("connect", (l.connect)(p.as_ptr(), table.as_ptr(), ctx as _, CF_CONNECT_FLAG_NONE, &mut key))?; Ok(Mount { l, key })
    }
}
/// 앱을 지울 때. 안 받은 파일은 먼저 치워야 해요 (sync::forget_online)
pub fn unregister(root: &Path) { if let Some(l) = lib() { unsafe { (l.unregister)(w(root).as_ptr()); } } }

/// 받는 대로 Windows 에 넘겨주는 통로
struct Feed { l: &'static Lib, op: CF_OPERATION_INFO, pos: i64, start: i64, end: i64, buf: Vec<u8>, hash: crate::sync::Hash, got: i64 }
impl Feed {
    fn give(&mut self, n: usize) -> io::Result<()> {
        let n = n.min((self.end - self.pos).max(0) as usize); if n == 0 { return Ok(()); }
        self.put(0, self.buf.as_ptr() as _, n as i64).map_err(io::Error::other)?; self.pos += n as i64; self.buf.drain(..n);
        unsafe { (self.l.progress)(self.op.ConnectionKey, self.op.TransferKey, self.end - self.start, self.pos - self.start); } Ok(())
    }
    fn put(&self, status: NTSTATUS, b: *const c_void, n: i64) -> Result<(), String> {
        unsafe { let mut p: CF_OPERATION_PARAMETERS = zeroed(); p.ParamSize = (std::mem::offset_of!(CF_OPERATION_PARAMETERS, Anonymous) + size_of::<CF_OPERATION_PARAMETERS_0_6>()) as u32;
            p.Anonymous.TransferData = CF_OPERATION_PARAMETERS_0_6 { Flags: 0, CompletionStatus: status, Buffer: b, Offset: self.pos, Length: n }; ok("transfer", (self.l.execute)(&self.op, &mut p)) }
    }
}
impl Write for Feed {
    fn write(&mut self, b: &[u8]) -> io::Result<usize> {
        self.hash.add(b); self.got += b.len() as i64;
        let mut at = b; if self.start > self.pos { let k = (self.start - self.pos).min(b.len() as i64); self.pos += k; at = &b[k as usize..]; } // 앞부분은 이미 있어요
        self.buf.extend_from_slice(at); while self.buf.len() >= PAGE && self.pos < self.end { self.give(PAGE)?; } if self.pos >= self.end { self.buf.clear(); }
        Ok(b.len())
    }
    fn flush(&mut self) -> io::Result<()> { Ok(()) }
}
unsafe extern "system" fn fetch(i: *const CF_CALLBACK_INFO, p: *const CF_CALLBACK_PARAMETERS) {
    let (i, r) = (&*i, (*p).Anonymous.FetchData); let Some(l) = lib() else { return };
    let id = String::from_utf8_lossy(std::slice::from_raw_parts(i.FileIdentity as *const u8, i.FileIdentityLength as usize)).into_owned(); let api = &*(i.CallbackContext as *const Api);
    let op = CF_OPERATION_INFO { StructSize: size_of::<CF_OPERATION_INFO>() as u32, Type: CF_OPERATION_TYPE_TRANSFER_DATA, ConnectionKey: i.ConnectionKey, TransferKey: i.TransferKey, CorrelationVector: i.CorrelationVector, SyncStatus: null(), RequestKey: i.RequestKey };
    let (start, end) = (r.RequiredFileOffset, r.RequiredFileOffset + r.RequiredLength); let mut f = Feed { l, op, pos: 0, start, end, buf: Vec::with_capacity(PAGE * 2), hash: Default::default(), got: 0 };
    let got = api.download(&id, &mut f).is_ok() && { let n = f.buf.len(); f.give(n).is_ok() } && f.pos >= end;
    if got && f.got == i.FileSize { crate::sync::SEEN.lock().unwrap().insert(id, f.hash.text()); }
    if !got { f.pos = f.pos.max(start); let _ = f.put(STATUS_CLOUD_FILE_NETWORK_UNAVAILABLE, null(), end - f.pos); }
}

struct File(&'static Lib, HANDLE);
impl Drop for File { fn drop(&mut self) { unsafe { (self.0.close)(self.1); } } }
struct Plain(HANDLE);
impl Drop for Plain { fn drop(&mut self) { unsafe { CloseHandle(self.0); } } }
impl Mount {
    /// 표시만 바꾸는 손잡이 (읽기 전용 파일 · 폴더도 되고, 내용을 받게 하지 않아요)
    fn plain(&self, p: &Path) -> Result<Plain, String> {
        unsafe { let h = CreateFileW(w(p).as_ptr(), WRITE_DAC | FILE_READ_ATTRIBUTES, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, null(), OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT, null_mut()); if h == INVALID_HANDLE_VALUE { Err(format!("open {}", GetLastError())) } else { Ok(Plain(h)) } }
    }
    fn open(&self, p: &Path, flags: i32) -> Result<File, String> { let mut h = null_mut(); ok("open", unsafe { (self.l.open)(w(p).as_ptr(), flags, &mut h) })?; Ok(File(self.l, h)) }
}
impl Cloud for Mount {
    fn create(&self, p: &Path, id: &str, size: u64, at: u64) -> Result<(), String> {
        unsafe {
            let (dir, name) = (w(p.parent().ok_or("parent")?), w(p.file_name().ok_or("name")?)); let t = (at as i64 + 11_644_473_600_000) * 10_000; // 1970 → 1601
            let mut c: CF_PLACEHOLDER_CREATE_INFO = zeroed(); c.RelativeFileName = name.as_ptr(); c.FileIdentity = id.as_ptr() as _; c.FileIdentityLength = id.len() as u32; c.Flags = CF_PLACEHOLDER_CREATE_FLAG_MARK_IN_SYNC;
            c.FsMetadata = CF_FS_METADATA { BasicInfo: FILE_BASIC_INFO { CreationTime: t, LastAccessTime: t, LastWriteTime: t, ChangeTime: t, FileAttributes: FILE_ATTRIBUTE_NORMAL }, FileSize: size as i64 };
            let mut n = 0; ok("create", (self.l.create)(dir.as_ptr(), &mut c, 1, 0, &mut n))?; ok("create", c.Result)
        }
    }
    fn adopt(&self, p: &Path, id: &str) -> Result<(), String> {
        let known = self.id(p).is_some(); // 먼저 봐요: 열어 둔 채 또 열면 앞의 것이 풀려요
        let f = self.plain(p)?; let (b, n) = (id.as_ptr() as *const c_void, id.len() as u32);
        unsafe { if known { ok("update", (self.l.update)(f.0, null(), b, n, null(), 0, CF_UPDATE_FLAG_MARK_IN_SYNC, null_mut(), null_mut())) } else { ok("convert", (self.l.convert)(f.0, b, n, CF_CONVERT_FLAG_MARK_IN_SYNC, null_mut(), null_mut())) } }
    }
    fn id(&self, p: &Path) -> Option<String> {
        let f = self.open(p, CF_OPEN_FILE_FLAG_NONE).ok()?; let mut b = [0u64; 64]; let mut n = 0; // u64: 정렬
        unsafe { ok("info", (self.l.info)(f.1, CF_PLACEHOLDER_INFO_BASIC, b.as_mut_ptr() as _, size_of_val(&b) as u32, &mut n)).ok()?; let i = b.as_ptr() as *const CF_PLACEHOLDER_BASIC_INFO; let at = std::ptr::addr_of!((*i).FileIdentity) as *const u8;
            Some(String::from_utf8_lossy(std::slice::from_raw_parts(at, ((*i).FileIdentityLength as usize).min(400))).into_owned()) }
    }
    fn hydrate(&self, p: &Path) -> Result<(), String> { let f = self.open(p, CF_OPEN_FILE_FLAG_NONE)?; ok("hydrate", unsafe { (self.l.hydrate)(f.1, 0, -1, 0, null_mut()) }) }
    fn free(&self, p: &Path, same: &dyn Fn() -> bool) -> Result<(), String> { // 누가 쓰고 있으면 열리지 않아서 비우지 않아요. 드라이브와 다르면 Windows 가 거절해요
        let f = self.open(p, CF_OPEN_FILE_FLAG_EXCLUSIVE | CF_OPEN_FILE_FLAG_WRITE_ACCESS)?;
        if !same() { return Err("방금 바뀐 파일".into()); }
        unsafe { ok("dehydrate", (self.l.dehydrate)(f.1, 0, -1, 0, null_mut()))?; (self.l.pin)(f.1, 0, 0, null_mut()); } Ok(()) // "공간 확보" 표시를 지워야 다음에 열었을 때 바로 비우지 않아요
    }
    fn release(&self, p: &Path) -> Result<(), String> { let f = self.open(p, CF_OPEN_FILE_FLAG_EXCLUSIVE | CF_OPEN_FILE_FLAG_WRITE_ACCESS)?; ok("revert", unsafe { (self.l.revert)(f.1, 0, null_mut()) }) }
}

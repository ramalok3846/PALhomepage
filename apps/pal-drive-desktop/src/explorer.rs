//! 창 안에 넣는 진짜 Windows 파일 탐색기 (IExplorerBrowser).
//! 더블클릭 실행 · 드래그 · 오른쪽 클릭 · 이름 바꾸기 · 복사/붙여넣기를 Windows 가 그대로 해 줘요
use crate::{gui::WM_MOVED, sys::{from_w, w}};
use std::{cell::{Cell, RefCell}, ffi::c_void, mem::transmute, path::{Path, PathBuf}, ptr::{null, null_mut}};
use windows_sys::{core::GUID, Win32::{Foundation::*, System::Com::*, UI::{Shell::*, WindowsAndMessaging::*}}};

type This = *mut c_void;
type Pidl = *const c_void;
const BROWSER: GUID = GUID::from_u128(0x71f96385_ddd6_48d3_a0c1_ae06e8b055fb);
const I_BROWSER: GUID = GUID::from_u128(0xdfd3b6b5_c10c_4be9_85f6_a66969f402f6);
const I_EVENTS: GUID = GUID::from_u128(0x361bbdc7_e6ee_4e13_be58_58e2240c810f);
const I_UNKNOWN: GUID = GUID::from_u128(0x00000000_0000_0000_c000_000000000046);
const I_INPUT: GUID = GUID::from_u128(0x68284faa_6a48_11d0_8c78_00c04fd918b4);
const I_VIEW: GUID = GUID::from_u128(0x000214e3_0000_0000_c000_000000000046);
thread_local! { // 창 스레드에서만 써요
    static OBJ: Cell<(This, This)> = const { Cell::new((null_mut(), null_mut())) }; // (탐색기, 키보드 처리)
    static HOST: Cell<HWND> = const { Cell::new(null_mut()) };
    static AT: RefCell<PathBuf> = const { RefCell::new(PathBuf::new()) };
}
unsafe fn f(o: This, n: usize) -> usize { *(*(o as *const *const usize)).add(n) } // COM 함수 표의 n 번째
unsafe fn release(o: This) { if !o.is_null() { transmute::<usize, extern "system" fn(This) -> u32>(f(o, 2))(o); } }
fn same(a: &GUID, b: &GUID) -> bool { (a.data1, a.data2, a.data3, a.data4) == (b.data1, b.data2, b.data3, b.data4) }

// 폴더를 옮겨 다닐 때 알려 주는 상대 (프로그램이 끝날 때까지 하나만 있어요)
#[repr(C)] struct Events { v: *const [usize; 7] }
unsafe impl Sync for Events {}
extern "system" fn query(me: This, id: *const GUID, out: *mut This) -> i32 { unsafe { if same(&*id, &I_EVENTS) || same(&*id, &I_UNKNOWN) { *out = me; 0 } else { *out = null_mut(); E_NOINTERFACE } } }
extern "system" fn count(_: This) -> u32 { 1 }
extern "system" fn nothing(_: This, _: Pidl) -> i32 { 0 }
extern "system" fn arrived(_: This, p: Pidl) -> i32 {
    let mut b = [0u16; 32768 / 8]; if unsafe { SHGetPathFromIDListEx(p as _, b.as_mut_ptr(), b.len() as u32, 0) } != 0 { AT.replace(PathBuf::from(from_w(&b))); }
    unsafe { PostMessageW(HOST.get(), WM_MOVED, 0, 0); } 0
}

pub fn open(host: HWND, r: RECT, root: &Path) -> bool {
    unsafe {
        let mut o: This = null_mut(); if CoCreateInstance(&BROWSER, null_mut(), CLSCTX_INPROC_SERVER, &I_BROWSER, &mut o) < 0 || o.is_null() { return false; }
        HOST.set(host);
        transmute::<usize, extern "system" fn(This, u32) -> i32>(f(o, 11))(o, 0x40); // 테두리 없이
        let look = [4u32, 0]; // 자세히 보기
        if transmute::<usize, extern "system" fn(This, HWND, *const RECT, *const [u32; 2]) -> i32>(f(o, 3))(o, host, &r, &look) < 0 { release(o); return false; }
        let table: &'static [usize; 7] = Box::leak(Box::new([query as *const () as usize, count as *const () as usize, count as *const () as usize, nothing as *const () as usize, nothing as *const () as usize, arrived as *const () as usize, nothing as *const () as usize]));
        let ev: &'static Events = Box::leak(Box::new(Events { v: table })); let mut cookie = 0u32; let _ = ev.v;
        transmute::<usize, extern "system" fn(This, *const Events, *mut u32) -> i32>(f(o, 9))(o, ev, &mut cookie);
        let mut input: This = null_mut(); transmute::<usize, extern "system" fn(This, *const GUID, *mut This) -> i32>(f(o, 0))(o, &I_INPUT, &mut input);
        OBJ.set((o, input)); go(root)
    }
}
pub fn close() { let (o, i) = OBJ.replace((null_mut(), null_mut())); if !o.is_null() { unsafe { release(i); transmute::<usize, extern "system" fn(This) -> i32>(f(o, 4))(o); release(o); } AT.replace(PathBuf::new()); } }
pub fn is_open() -> bool { !OBJ.get().0.is_null() }
pub fn resize(r: RECT) { let o = OBJ.get().0; if !o.is_null() { unsafe { transmute::<usize, extern "system" fn(This, *mut c_void, RECT) -> i32>(f(o, 5))(o, null_mut(), r); } } }
/// 지금 보고 있는 폴더
pub fn at() -> PathBuf { AT.with_borrow(|p| p.clone()) }
unsafe fn browse(p: Pidl, flag: u32) -> bool { let o = OBJ.get().0; !o.is_null() && transmute::<usize, extern "system" fn(This, Pidl, u32) -> i32>(f(o, 13))(o, p, flag) >= 0 }
pub fn go(p: &Path) -> bool { unsafe { let id = ILCreateFromPathW(w(p).as_ptr()); if id.is_null() { return false; } let r = browse(id as _, 0); ILFree(id); r } }
pub fn back() { unsafe { browse(null(), 0x4000); } }
pub fn forward() { unsafe { browse(null(), 0x8000); } }
/// 키보드 (F2 · Delete · Ctrl+C/V · Enter …) 를 탐색기에 먼저 줘요
pub fn key(m: &MSG) -> bool { let i = OBJ.get().1; !i.is_null() && (WM_KEYFIRST..=WM_KEYLAST).contains(&m.message) && unsafe { transmute::<usize, extern "system" fn(This, *const MSG) -> i32>(f(i, 5))(i, m) == 0 } }
/// 지금 폴더에 새 폴더를 만들고 바로 이름을 쓸 수 있게 해요
pub fn new_folder() {
    let d = at(); if d.as_os_str().is_empty() { return; }
    let p = (1..).map(|k| d.join(if k == 1 { "새 폴더".to_string() } else { format!("새 폴더 ({k})") })).find(|p| !p.exists()).unwrap();
    if std::fs::create_dir(&p).is_err() { return; }
    unsafe {
        SHChangeNotify(SHCNE_MKDIR as _, SHCNF_PATHW | SHCNF_FLUSH, w(&p).as_ptr() as _, null());
        let (o, mut v): (This, This) = (OBJ.get().0, null_mut()); let id = ILCreateFromPathW(w(&p).as_ptr());
        if !o.is_null() && !id.is_null() && transmute::<usize, extern "system" fn(This, *const GUID, *mut This) -> i32>(f(o, 17))(o, &I_VIEW, &mut v) >= 0 && !v.is_null() {
            transmute::<usize, extern "system" fn(This, Pidl, u32) -> i32>(f(v, 14))(v, ILFindLastID(id) as _, 0xf); release(v); // 선택하고 이름 바꾸기 상태로
        }
        ILFree(id);
    }
}

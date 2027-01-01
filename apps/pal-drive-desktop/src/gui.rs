//! 창과 알림 영역(트레이) 아이콘. GDI+ 로 직접 그려요
use crate::{app::{self, Phase, VIEW}, explorer, sys::{self, w}};
use std::{cell::RefCell, path::PathBuf, ptr::{null, null_mut}, sync::atomic::Ordering::SeqCst};
use windows_sys::Win32::{Foundation::*, Graphics::{Gdi::*, GdiPlus::*}, System::{LibraryLoader::GetModuleHandleW, Ole::{OleInitialize, OleUninitialize}, Threading::*}, UI::{HiDpi::*, Input::KeyboardAndMouse::*, Shell::*, WindowsAndMessaging::*}};

const CLASS: &str = "PALDriveWindow";
const WM_TRAY: u32 = 0x8002; const WM_SHOW: u32 = 0x8003; pub const WM_LOGOUT: u32 = 0x8004; pub const WM_RELOGIN: u32 = 0x8005; const WM_QUIT_APP: u32 = 0x8006; pub const WM_MOVED: u32 = 0x8007;
const WIDTH: i32 = 960; const HEIGHT: i32 = 640; const TOP: f32 = 60.0; const BOTTOM: f32 = 36.0;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Cmd { Login, Cancel, Folder, Terminal, Web, Sync, Pause, Auto, Logout, Update, Show, Quit, Back, Forward, Up, Goto(usize), NewFolder, More, Free, Problems }
thread_local! { static HITS: RefCell<(Vec<(RECT, Cmd)>, Option<Cmd>)> = const { RefCell::new((Vec::new(), None)) }; }

fn find() -> HWND { unsafe { FindWindowW(w(CLASS).as_ptr(), null()) } }
pub fn running() -> bool { !find().is_null() }
pub fn tell_running(m: u32) { unsafe { let h = find(); AllowSetForegroundWindow(u32::MAX); PostMessageW(h, m, 0, 0); } }
pub fn show_running() { tell_running(WM_SHOW); }
pub fn close_running() { if running() { tell_running(WM_QUIT_APP); for _ in 0..50 { if !running() { break; } std::thread::sleep(std::time::Duration::from_millis(100)); } } }

pub fn run(quiet: bool) -> i32 {
    unsafe {
        let m = CreateMutexW(null(), 0, w("Local\\PALDriveApp").as_ptr());
        if GetLastError() == ERROR_ALREADY_EXISTS { if !quiet { show_running(); } CloseHandle(m); return 0; }
        OleInitialize(null_mut()); let mut tok = 0; let inp = GdiplusStartupInput { GdiplusVersion: 1, DebugEventCallback: 0, SuppressBackgroundThread: 0, SuppressExternalCodecs: 0 };
        GdiplusStartup(&mut tok, &inp, null_mut());
        let inst = GetModuleHandleW(null()); let class = w(CLASS);
        let wc = WNDCLASSW { style: CS_HREDRAW | CS_VREDRAW, lpfnWndProc: Some(proc), cbClsExtra: 0, cbWndExtra: 0, hInstance: inst, hIcon: LoadIconW(inst, 1 as _), hCursor: LoadCursorW(null_mut(), IDC_ARROW), hbrBackground: null_mut(), lpszMenuName: null(), lpszClassName: class.as_ptr() };
        RegisterClassW(&wc);
        let k = GetDpiForSystem() as i32; let st = WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN;
        let mut r = RECT { left: 0, top: 0, right: WIDTH * k / 96, bottom: HEIGHT * k / 96 }; AdjustWindowRect(&mut r, st, 0);
        let (cw, ch) = (r.right - r.left, r.bottom - r.top); let (sx, sy) = (GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN));
        let h = CreateWindowExW(0, class.as_ptr(), w("PAL Drive").as_ptr(), st, (sx - cw) / 2, ((sy - ch) / 2).max(0), cw, ch, null_mut(), null_mut(), inst, null());
        if h.is_null() { return 1; }
        app::WINDOW.store(h as isize, SeqCst); tray(h, NIM_ADD);
        let logged = app::start_sync(); app::check_version();
        if !quiet || !logged { ShowWindow(h, SW_SHOW); SetForegroundWindow(h); }
        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 { if explorer::key(&msg) { continue; } TranslateMessage(&msg); DispatchMessageW(&msg); }
        explorer::close(); GdiplusShutdown(tok); OleUninitialize(); 0
    }
}
unsafe fn tray(h: HWND, how: NOTIFY_ICON_MESSAGE) {
    let mut n: NOTIFYICONDATAW = std::mem::zeroed(); n.cbSize = size_of::<NOTIFYICONDATAW>() as u32; n.hWnd = h; n.uID = 1; n.uFlags = NIF_ICON | NIF_MESSAGE | NIF_TIP; n.uCallbackMessage = WM_TRAY; n.hIcon = LoadIconW(GetModuleHandleW(null()), 1 as _);
    let t: Vec<u16> = format!("PAL Drive - {}", app::status_text(&VIEW.lock().unwrap())).encode_utf16().take(120).collect(); n.szTip[..t.len()].copy_from_slice(&t);
    Shell_NotifyIconW(how, &n);
}
fn place() -> Option<PathBuf> { let v = VIEW.lock().unwrap(); v.drive.map(|c| PathBuf::from(format!("{c}:\\"))).or(v.root.clone()) }
unsafe fn act(h: HWND, c: Cmd) {
    match c {
        Cmd::Login => app::start_login(), Cmd::Cancel => app::cancel_login(),
        Cmd::Folder => { if let Some(p) = place() { sys::open(&p.to_string_lossy(), "", None, false); } }
        Cmd::Terminal => { if let Some(p) = place() { sys::terminal(&p); } }
        Cmd::Web => { sys::open("https://www.ramalok.kr/paldrive/", "", None, false); }
        Cmd::Update => { sys::open("https://www.ramalok.kr/paldrive/desktop", "", None, false); }
        Cmd::Sync => { app::PAUSED.store(false, SeqCst); app::update(|v| v.phase = Phase::Starting); app::wake(); }
        Cmd::Pause => { let on = !app::PAUSED.load(SeqCst); app::PAUSED.store(on, SeqCst); app::update(|v| v.phase = if on { Phase::Paused } else { Phase::Starting }); app::wake(); }
        Cmd::Auto => { sys::set_autostart(!sys::autostart()); InvalidateRect(h, null(), 0); }
        Cmd::Logout => if MessageBoxW(h, w("로그아웃할까요?\n\n로그아웃해 있는 동안에는 아직 받지 않은 파일(구름 표시)을 열 수 없어요. 다시 로그인하면 그대로 이어져요.").as_ptr(), w("PAL Drive").as_ptr(), MB_YESNO | MB_ICONQUESTION) == IDYES { app::logout(""); },
        Cmd::Show => { ShowWindow(h, if IsIconic(h) != 0 { SW_RESTORE } else { SW_SHOW }); SetForegroundWindow(h); }
        Cmd::Back => explorer::back(), Cmd::Forward => explorer::forward(), Cmd::NewFolder => explorer::new_folder(),
        Cmd::Up => { let c = crumbs(); if c.len() > 1 { explorer::go(&c[c.len() - 2].1); } }
        Cmd::Goto(i) => { if let Some(x) = crumbs().get(i) { explorer::go(&x.1); } }
        Cmd::More => menu(h, &[(Cmd::Sync, "지금 동기화"), pause(), (Cmd::Free, "PC 공간 확보 (내용은 열 때 다시 받기)"), (Cmd::Folder, "Windows 탐색기로 열기"), (Cmd::Web, "웹에서 열기"), (Cmd::Auto, if sys::autostart() { "Windows 켤 때 자동 실행 끄기" } else { "Windows 켤 때 자동 실행 켜기" }), (Cmd::Logout, "로그아웃"), (Cmd::Quit, "끝내기")]),
        Cmd::Free => { app::FREE.store(true, SeqCst); app::PAUSED.store(false, SeqCst); app::wake(); }
        Cmd::Problems => { let t: String = VIEW.lock().unwrap().problems.iter().take(15).map(|(f, m)| format!("{f}\n    {m}\n\n")).collect(); if !t.is_empty() { MessageBoxW(h, w(t).as_ptr(), w("동기화하지 못한 파일").as_ptr(), MB_ICONINFORMATION); } }
        Cmd::Quit => { DestroyWindow(h); }
    }
}
fn pause() -> (Cmd, &'static str) { (Cmd::Pause, if app::PAUSED.load(SeqCst) { "동기화 다시 시작" } else { "동기화 잠시 멈춤" }) }
unsafe fn tray_menu(h: HWND) {
    let out = VIEW.lock().unwrap().root.is_none();
    if out { menu(h, &[(Cmd::Show, "로그인"), (Cmd::Quit, "끝내기")]) } else { menu(h, &[(Cmd::Show, "PAL Drive 열기"), (Cmd::Terminal, "cmd 열기"), (Cmd::Web, "웹에서 열기"), (Cmd::Sync, "지금 동기화"), pause(), (Cmd::Quit, "끝내기")]) }
}
unsafe fn menu(h: HWND, list: &[(Cmd, &str)]) {
    let m = CreatePopupMenu(); for (i, (_, t)) in list.iter().enumerate() { AppendMenuW(m, MF_STRING, i + 1, w(t).as_ptr()); }
    let mut p = POINT { x: 0, y: 0 }; GetCursorPos(&mut p); SetForegroundWindow(h);
    let k = TrackPopupMenu(m, TPM_RETURNCMD | TPM_RIGHTBUTTON, p.x, p.y, 0, h, null()); DestroyMenu(m);
    if k > 0 { act(h, list[k as usize - 1].0); }
}
/// 드라이브 폴더부터 지금 폴더까지 (이름, 경로)
fn crumbs() -> Vec<(String, PathBuf)> {
    let Some(root) = VIEW.lock().unwrap().root.clone() else { return vec![] }; let mut out = vec![("PAL Drive".to_string(), root.clone())]; let at = explorer::at();
    match at.strip_prefix(&root) { Result::Ok(x) => { let mut p = root; for c in x.components() { p = p.join(c); out.push((c.as_os_str().to_string_lossy().into_owned(), p.clone())); } } Err(_) => if !at.as_os_str().is_empty() { out.push((at.display().to_string(), at)); } }
    out
}
fn scale(h: HWND) -> f32 { (unsafe { GetDpiForWindow(h) }).max(96) as f32 / 96.0 }
/// 로그인했으면 탐색기를 보이고, 아니면 치워요
unsafe fn fit(h: HWND) {
    let root = VIEW.lock().unwrap().root.clone(); let (mut r, k): (RECT, f32) = (std::mem::zeroed(), scale(h)); GetClientRect(h, &mut r); r.top = (TOP * k) as i32; r.bottom = (r.bottom - (BOTTOM * k) as i32).max(r.top);
    match root { Some(p) => if explorer::is_open() { explorer::resize(r) } else if p.is_dir() { explorer::open(h, r, &p); }, None => explorer::close() }
}
fn hit(l: LPARAM) -> Option<Cmd> { let (x, y) = ((l & 0xffff) as i16 as i32, ((l >> 16) & 0xffff) as i16 as i32); HITS.with_borrow(|h| h.0.iter().find(|(r, _)| x >= r.left && x < r.right && y >= r.top && y < r.bottom).map(|x| x.1)) }

unsafe extern "system" fn proc(h: HWND, m: u32, wp: WPARAM, l: LPARAM) -> LRESULT {
    match m {
        WM_PAINT => { let mut ps: PAINTSTRUCT = std::mem::zeroed(); let dc = BeginPaint(h, &mut ps); let mut r: RECT = std::mem::zeroed(); GetClientRect(h, &mut r);
            let (mem, bmp) = (CreateCompatibleDC(dc), CreateCompatibleBitmap(dc, r.right, r.bottom)); let old = SelectObject(mem, bmp);
            paint(mem, r.right, r.bottom, scale(h)); BitBlt(dc, 0, 0, r.right, r.bottom, mem, 0, 0, SRCCOPY); SelectObject(mem, old); DeleteObject(bmp); DeleteDC(mem); EndPaint(h, &ps); return 0; }
        WM_ERASEBKGND => return 1,
        WM_SIZE => { if wp as u32 != SIZE_MINIMIZED { fit(h); } return 0; }
        WM_GETMINMAXINFO => { let k = scale(h); (*(l as *mut MINMAXINFO)).ptMinTrackSize = POINT { x: (680.0 * k) as i32, y: (440.0 * k) as i32 }; return 0; }
        WM_DPICHANGED => { let r = &*(l as *const RECT); SetWindowPos(h, null_mut(), r.left, r.top, r.right - r.left, r.bottom - r.top, SWP_NOZORDER | SWP_NOACTIVATE); return 0; }
        WM_MOVED => { InvalidateRect(h, null(), 0); return 0; }
        app::WM_REDRAW => { if explorer::is_open() != VIEW.lock().unwrap().root.is_some() { fit(h); } InvalidateRect(h, null(), 0); tray(h, NIM_MODIFY); return 0; }
        WM_MOUSEMOVE => { let c = hit(l); let was = HITS.with_borrow_mut(|x| std::mem::replace(&mut x.1, c)); SetCursor(LoadCursorW(null_mut(), if c.is_some() { IDC_HAND } else { IDC_ARROW })); if was != c { InvalidateRect(h, null(), 0); } return 0; }
        WM_SETCURSOR if (l & 0xffff) as u32 == HTCLIENT => return 1,
        WM_LBUTTONUP => { if let Some(c) = hit(l) { act(h, c); } return 0; }
        WM_KEYDOWN if wp as u16 == VK_ESCAPE => { ShowWindow(h, SW_HIDE); return 0; }
        WM_TRAY => { match (l & 0xffff) as u32 { WM_LBUTTONUP | WM_LBUTTONDBLCLK => act(h, Cmd::Show), WM_RBUTTONUP => tray_menu(h), _ => {} } return 0; }
        WM_SHOW => { act(h, Cmd::Show); return 0; }
        WM_LOGOUT => { app::logout(""); return 0; }
        WM_RELOGIN => { app::start_sync(); return 0; }
        WM_CLOSE => { ShowWindow(h, SW_HIDE); return 0; } // 닫아도 알림 영역에서 계속 동기화해요
        WM_QUIT_APP => { DestroyWindow(h); return 0; }
        WM_DESTROY => { tray(h, NIM_DELETE); app::PAUSED.store(true, SeqCst); PostQuitMessage(0); return 0; }
        _ => {}
    }
    DefWindowProcW(h, m, wp, l)
}

// ---------- 그리기 ----------
struct Pen { g: *mut GpGraphics, k: f32 }
#[derive(Clone, Copy)] enum Al { L, C, R }
impl Pen {
    unsafe fn round(&self, x: f32, y: f32, ww: f32, hh: f32, r: f32, c: u32) {
        let (x, y, ww, hh, d) = (x * self.k, y * self.k, ww * self.k, hh * self.k, (r * 2.0 * self.k).max(0.1)); let (mut p, mut b) = (null_mut(), null_mut());
        GdipCreatePath(FillModeAlternate, &mut p); GdipAddPathArc(p, x, y, d, d, 180.0, 90.0); GdipAddPathArc(p, x + ww - d, y, d, d, 270.0, 90.0); GdipAddPathArc(p, x + ww - d, y + hh - d, d, d, 0.0, 90.0); GdipAddPathArc(p, x, y + hh - d, d, d, 90.0, 90.0); GdipClosePathFigure(p);
        GdipCreateSolidFill(c, &mut b); GdipFillPath(self.g, b as _, p); GdipDeleteBrush(b as _); GdipDeletePath(p);
    }
    #[allow(clippy::too_many_arguments)]
    unsafe fn text(&self, s: &str, x: f32, y: f32, ww: f32, px: f32, bold: bool, c: u32, al: Al) {
        let (mut fam, mut f, mut b, mut sf) = (null_mut(), null_mut(), null_mut(), null_mut());
        if GdipCreateFontFamilyFromName(w("Malgun Gothic").as_ptr(), null_mut(), &mut fam) != Ok { GdipGetGenericFontFamilySansSerif(&mut fam); }
        GdipCreateFont(fam, px * self.k, if bold { FontStyleBold } else { FontStyleRegular }, UnitPixel, &mut f); GdipCreateSolidFill(c, &mut b); GdipCreateStringFormat(StringFormatFlagsNoWrap, 0, &mut sf);
        GdipSetStringFormatTrimming(sf, StringTrimmingEllipsisCharacter); GdipSetStringFormatAlign(sf, match al { Al::L => StringAlignmentNear, Al::C => StringAlignmentCenter, Al::R => StringAlignmentFar });
        let r = RectF { X: x * self.k, Y: y * self.k, Width: ww * self.k, Height: px * 1.7 * self.k }; let t = w(s);
        GdipDrawString(self.g, t.as_ptr(), -1, f, &r, sf, b as _);
        GdipDeleteStringFormat(sf); GdipDeleteBrush(b as _); GdipDeleteFont(f); GdipDeleteFontFamily(fam);
    }
    unsafe fn button(&self, label: &str, x: f32, y: f32, ww: f32, c: Cmd, main: bool, t: &Theme) {
        let hot = HITS.with_borrow(|h| h.1 == Some(c));
        if !main { self.round(x - 1.0, y - 1.0, ww + 2.0, 42.0, 11.0, t.line); }
        self.round(x, y, ww, 40.0, 10.0, if main { if hot { 0xff6a5ac8 } else { 0xff7b6cda } } else if hot { t.tint } else { t.card });
        self.text(label, x, y + 9.5, ww, 14.0, true, if main { 0xffffffff } else { t.ink }, Al::C); self.area(x, y, ww, 40.0, c);
    }
    /// 평소엔 글자만, 마우스를 올리면 바탕이 생기는 단추
    unsafe fn flat(&self, s: &str, x: f32, ww: f32, px: f32, c: Cmd, t: &Theme) { if HITS.with_borrow(|h| h.1 == Some(c)) { self.round(x, 13.0, ww, 34.0, 8.0, t.tint); } self.text(s, x, 30.0 - px * 0.85, ww, px, false, t.ink, Al::C); self.area(x, 13.0, ww, 34.0, c); }
    unsafe fn width(&self, s: &str, px: f32) -> f32 {
        let (mut fam, mut f) = (null_mut(), null_mut()); if GdipCreateFontFamilyFromName(w("Malgun Gothic").as_ptr(), null_mut(), &mut fam) != Ok { GdipGetGenericFontFamilySansSerif(&mut fam); } GdipCreateFont(fam, px * self.k, FontStyleRegular, UnitPixel, &mut f);
        let (a, mut b): (RectF, RectF) = (RectF { X: 0.0, Y: 0.0, Width: 9000.0, Height: 100.0 }, std::mem::zeroed()); GdipMeasureString(self.g, w(s).as_ptr(), -1, f, &a, null(), &mut b, null_mut(), null_mut()); GdipDeleteFont(f); GdipDeleteFontFamily(fam); b.Width / self.k
    }
    unsafe fn link(&self, label: &str, x: f32, y: f32, ww: f32, c: Cmd, al: Al, t: &Theme) { let hot = HITS.with_borrow(|h| h.1 == Some(c)); self.text(label, x, y, ww, 12.5, hot, t.deep, al); self.area(x, y - 4.0, ww, 28.0, c); }
    fn area(&self, x: f32, y: f32, ww: f32, hh: f32, c: Cmd) { let i = |v: f32| (v * self.k) as i32; HITS.with_borrow_mut(|h| h.0.push((RECT { left: i(x), top: i(y), right: i(x + ww), bottom: i(y + hh) }, c))); }
}
#[allow(non_upper_case_globals)] const Ok: Status = windows_sys::Win32::Graphics::GdiPlus::Ok;
struct Theme { bg: u32, card: u32, ink: u32, muted: u32, line: u32, tint: u32, deep: u32 }
unsafe fn paint(dc: HDC, pw: i32, ph: i32, k: f32) {
    let t = Theme { bg: 0xfff7f6fc, card: 0xffffffff, ink: 0xff1e1b3a, muted: 0xff5e5a7a, line: 0xffe4e0f4, tint: 0xffece8fa, deep: 0xff5a49bc }; // 안에 넣은 탐색기와 어울리게 밝은 색만 써요
    HITS.with_borrow_mut(|h| h.0.clear()); let path = crumbs();
    let mut g = null_mut(); GdipCreateFromHDC(dc, &mut g); GdipSetSmoothingMode(g, SmoothingModeAntiAlias); GdipSetTextRenderingHint(g, TextRenderingHintAntiAliasGridFit); GdipSetPixelOffsetMode(g, PixelOffsetModeHighQuality); GdipGraphicsClear(g, t.bg);
    let (p, ww, hh) = (Pen { g, k }, pw as f32 / k, ph as f32 / k); let v = VIEW.lock().unwrap();
    let logo = |x: f32, y: f32, s: f32| { p.round(x, y, s, s, s * 0.22, 0xff6a5ac8); p.round(x + s * 0.2, y + s * 0.25, s * 0.34, s * 0.3, s * 0.06, 0xffffffff); p.round(x + s * 0.2, y + s * 0.34, s * 0.6, s * 0.41, s * 0.06, 0xffffffff); };
    if v.root.is_none() {
        let (x, y) = (ww / 2.0 - 200.0, (hh / 2.0 - 250.0).max(-50.0));
        logo(x + 168.0, y + 84.0, 64.0); p.text("PAL Drive", x + 20.0, y + 164.0, 360.0, 26.0, true, t.ink, Al::C);
        if let Phase::Linking(code, _) = &v.phase {
            p.text("브라우저에서 로그인한 뒤, 아래 코드와 같으면", x + 20.0, y + 212.0, 360.0, 14.0, false, t.muted, Al::C); p.text("[이 기기 연결]을 눌러 주세요", x + 20.0, y + 234.0, 360.0, 14.0, false, t.muted, Al::C);
            p.round(x + 60.0, y + 280.0, 280.0, 76.0, 14.0, t.tint); p.text(code, x + 60.0, y + 295.0, 280.0, 30.0, true, t.deep, Al::C); p.button("취소", x + 60.0, y + 380.0, 280.0, Cmd::Cancel, false, &t);
        } else {
            p.text("내 파일을 P: 드라이브에서 폴더처럼 써요", x + 20.0, y + 212.0, 360.0, 14.0, false, t.muted, Al::C);
            p.button("PAL 계정으로 로그인", x + 60.0, y + 280.0, 280.0, Cmd::Login, true, &t); p.text("비밀번호는 브라우저에서만 입력해요", x + 20.0, y + 334.0, 360.0, 12.0, false, t.muted, Al::C);
            if !v.note.is_empty() { p.text(&v.note, x + 20.0, y + 372.0, 360.0, 13.0, true, 0xffc2410c, Al::C); }
        }
    } else {
        for (i, (s, c)) in [("\u{2190}", Cmd::Back), ("\u{2192}", Cmd::Forward), ("\u{2191}", Cmd::Up)].into_iter().enumerate() { p.flat(s, 12.0 + 36.0 * i as f32, 34.0, 17.0, c, &t); }
        let right = [("+ 새 폴더", 96.0, Cmd::NewFolder, true), ("cmd", 76.0, Cmd::Terminal, false), ("더 보기", 76.0, Cmd::More, false)]; let mut x = ww - 12.0 - right.iter().map(|r| r.1 + 8.0).sum::<f32>() + 8.0; let end = x - 12.0;
        for (s, w, c, main) in right { p.button(s, x, 10.0, w, c, main, &t); x += w + 8.0; }
        // 지금 위치. 길면 앞쪽을 줄여요
        let wide: Vec<f32> = path.iter().map(|c| (p.width(&c.0, 14.0) + 14.0).min(220.0)).collect(); let mut from = 0; while from + 1 < path.len() && 126.0 + wide[from..].iter().map(|w| w + 14.0).sum::<f32>() > end { from += 1; }
        let mut x = 126.0;
        for i in from..path.len() { if i > 0 { p.text("\u{203A}", x, 18.0, 14.0, 14.0, false, t.muted, Al::C); x += 14.0; } let w = wide[i].min(end - x); if w < 20.0 { break; } p.flat(&path[i].0, x, w, 14.0, Cmd::Goto(i), &t); x += w; }
        // 아래 줄: 동기화 상태
        let y = hh - BOTTOM; p.round(0.0, y, ww, 1.0, 0.05, t.line);
        let dot = match &v.phase { Phase::Idle if v.problems.is_empty() => 0xff12a150, Phase::Idle | Phase::Offline(_) => 0xffe07b1a, Phase::Paused => 0xff8d88ad, _ => 0xff7b6cda }; p.round(16.0, y + 14.0, 9.0, 9.0, 4.5, dot);
        if v.problems.is_empty() { p.text(&app::status_text(&v), 32.0, y + 9.0, ww * 0.5, 12.5, false, t.ink, Al::L); } else { p.link(&format!("{} (눌러서 보기)", app::status_text(&v)), 32.0, y + 9.0, ww * 0.5, Cmd::Problems, Al::L, &t); }
        if v.newer { p.link("새 버전 받기", ww - 130.0, y + 9.0, 114.0, Cmd::Update, Al::R, &t); } else { let d = v.drive.map(|c| format!("{c}: 드라이브")).unwrap_or_default(); let u = v.info.as_ref().map(app::usage).unwrap_or_default(); p.text(&format!("{d}   {u}"), ww * 0.5, y + 9.0, ww * 0.5 - 16.0, 12.5, false, t.muted, Al::R); }
    }
    GdipDeleteGraphics(g);
}

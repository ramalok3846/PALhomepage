// PAL 윈도우 앱 (Electron). 라이브 사이트를 앱 창으로 열고, 알림 · 화면 켜 두기 · (출결 앱) 전체 화면 고정을 도와요.
//  PAL_APP=place   → PAL플레이스 (장소·리뷰, 일반 사용자)
//  PAL_APP=parent  → PAL edu 패런츠 (학부모)    PAL_APP=attend → PALAttend 출결 (입구 컴퓨터, 키오스크 고정 + 로그인 때 자동 실행)
//  빌드할 때 electron-builder.config.cjs 가 package.json 의 palApp 에 값을 넣어요. 개발 중에는 PAL_APP 환경변수로 골라요.
'use strict';
const { app, BrowserWindow, ipcMain, Tray, nativeImage, Menu, globalShortcut, powerSaveBlocker, session, shell, dialog, Notification } = require('electron');
const path = require('path');
const pkg = require('./package.json');
const KIND = (['attend', 'place'].includes(pkg.palApp || process.env.PAL_APP) ? (pkg.palApp || process.env.PAL_APP) : 'parent');
const BASE = process.env.PAL_BASE || 'https://www.ramalok.kr';
const CFG = {
  parent: { name: 'PAL edu 패런츠', url: BASE + '/palparents/', kiosk: false },
  attend: { name: 'PALAttend 출결', url: BASE + '/palacademy/?mode=attend', kiosk: true },
  place: { name: 'PAL플레이스', url: BASE + '/palplace/', kiosk: false },
}[KIND];
const ALLOW_HOSTS = new Set(['www.ramalok.kr', 'ramalok.kr', 'palhomepage.vercel.app', 'accounts.google.com']);
const trusted = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && (ALLOW_HOSTS.has(x.hostname) || /\.ramalok\.kr$/.test(x.hostname) || /\.firebaseapp\.com$/.test(x.hostname) || /\.googleapis\.com$/.test(x.hostname)); } catch (e) { return false; } };

if (!app.requestSingleInstanceLock()) app.quit();
let win = null, kiosk = CFG.kiosk, blocker = null, tray = null, quitting = false, trayTipShown = false;
const ICON = path.join(__dirname, 'build', `icon-${KIND}.png`); // 창 · 작업 표시줄 아이콘 (설치 파일 아이콘은 electron-builder 가 .ico 로 넣어요)

function create() {
  win = new BrowserWindow({ width: KIND === 'attend' ? 1280 : KIND === 'place' ? 1180 : 460, height: KIND === 'attend' ? 800 : KIND === 'place' ? 820 : 860, minWidth: 360, minHeight: 600, title: CFG.name, backgroundColor: '#0F1B2D', autoHideMenuBar: true, fullscreen: kiosk, kiosk, icon: ICON,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  Menu.setApplicationMenu(null);
  win.loadURL(CFG.url);
  win.webContents.setWindowOpenHandler(({ url }) => { if (trusted(url)) return { action: 'allow' }; shell.openExternal(url).catch(() => {}); return { action: 'deny' }; }); // 로그인 팝업 등 PAL 주소만 앱 안에서 열어요
  win.webContents.on('will-navigate', (e, url) => { if (!trusted(url)) { e.preventDefault(); shell.openExternal(url).catch(() => {}); } });
  win.on('page-title-updated', (e) => e.preventDefault());
  win.on('focus', () => { try { win.flashFrame(false); } catch (e) {} });
  // 학부모 앱: 창을 닫아도 꺼지지 않고 알림 영역(트레이)으로 숨어서 알림을 계속 받아요. 완전히 끄려면 트레이 아이콘 › 완전히 종료
  win.on('close', (e) => { if (KIND === 'parent' && !quitting && app.isPackaged) { e.preventDefault(); win.hide(); if (!trayTipShown) { trayTipShown = true; try { new Notification({ title: CFG.name, body: '창을 닫아도 알림은 계속 받아요. 완전히 끄려면 작업 표시줄 오른쪽 아래 아이콘에서 “완전히 종료”를 눌러 주세요.', icon: ICON }).show(); } catch (x) {} } } });
}

/* ---------- 이 컴퓨터의 앱 설정 (설치 시간대 · 켜질 때 바로 설치 · 로그온 자동 실행 최초 등록 여부) ---------- */
const fs = require('fs');
const SET_FILE = () => path.join(app.getPath('userData'), 'pal-settings.json');
const DEF = { installFrom: 3, installTo: 5, startupInstall: true, autostartInit: false };
function loadSet() { try { return Object.assign({}, DEF, JSON.parse(fs.readFileSync(SET_FILE(), 'utf8'))); } catch (e) { return Object.assign({}, DEF); } }
function saveSet(o) { const c = loadSet(); const n = Object.assign(c, o); n.installFrom = Math.min(23, Math.max(0, Math.round(Number(n.installFrom)))); n.installTo = Math.min(24, Math.max(0, Math.round(Number(n.installTo)))); n.startupInstall = !!n.startupInstall; try { fs.writeFileSync(SET_FILE(), JSON.stringify(n)); } catch (e) {} return n; }
const inWindow = (h, from, to) => (from === to ? false : from < to ? h >= from && h < to : h >= from || h < to); // 자정을 넘는 시간대(예 22~6)도 돼요

/* ---------- 자동 업데이트 (electron-updater) ----------
 * 새 버전이 사이트에 올라오면(GitHub Actions 가 main 빌드를 올려요) 앱이 알아서 받아 둬요.
 *  · 학부모 앱: 받은 뒤 "지금 다시 시작 / 나중에" 를 물어요 (나중에 = 앱을 끌 때 설치)
 *  · 출결 앱(입구 컴퓨터): 수업 중에 갑자기 꺼지지 않게 ① 설치 시간대(기본 03~05시, 설정에서 변경)에 자동으로 다시 시작해서 설치 ② 컴퓨터를 켜서 앱이 막 시작됐을 때(10분 안) 새 버전이 있으면 바로 설치 ③ 직원이 설정에서 "지금 설치" ④ 끌 때도 설치
 *  개발 중(npm start)에는 확인하지 않아요. 확인 주소는 설치 파일에 들어 있는 app-update.yml 이에요. */
const upd = { status: 'idle', version: '', percent: 0, checkedAt: 0, error: '', current: app.getVersion() }; // idle | checking | none | downloading | ready | error | dev
let updater = null;
function installNow() { if (updater && upd.status === 'ready') { try { updater.quitAndInstall(KIND === 'attend', true); return true; } catch (e) { return false; } } return false; }
function autoInstallIfDue() {
  if (KIND !== 'attend' || upd.status !== 'ready') return;
  const st = loadSet();
  if (inWindow(new Date().getHours(), st.installFrom, st.installTo) || (st.startupInstall && process.uptime() < 600)) installNow();
}
function checkNow() {
  if (!updater) { upd.status = 'dev'; return Promise.resolve(upd); }
  if (upd.status === 'checking' || upd.status === 'downloading') return Promise.resolve(upd);
  upd.status = 'checking'; upd.error = '';
  return updater.checkForUpdates().then((r) => { upd.checkedAt = Date.now(); if (upd.status === 'checking') upd.status = 'none'; return upd; }).catch((e) => { upd.status = 'error'; upd.error = String((e && e.message) || e).slice(0, 120); return upd; });
}
function setupUpdates() {
  if (!app.isPackaged) { upd.status = 'dev'; return; }
  try { ({ autoUpdater: updater } = require('electron-updater')); } catch (e) { upd.status = 'dev'; return; }
  updater.autoDownload = true; updater.autoInstallOnAppQuit = true; updater.allowDowngrade = false;
  updater.on('update-available', (info) => { upd.status = 'downloading'; upd.version = info.version; upd.percent = 0; });
  updater.on('download-progress', (p) => { upd.percent = Math.round(p.percent || 0); });
  updater.on('update-not-available', () => { upd.status = 'none'; });
  updater.on('update-downloaded', (info) => {
    upd.status = 'ready'; upd.version = info.version; upd.percent = 100;
    try { new Notification({ title: CFG.name, body: `새 버전(${info.version})을 받았어요. ` + (KIND === 'attend' ? '설치 시간대에 자동으로 설치해요.' : '다시 시작하면 설치돼요.') }).show(); } catch (e) {}
    if (KIND !== 'attend' && win) {
      dialog.showMessageBox(win, { type: 'info', buttons: ['지금 다시 시작', '나중에'], defaultId: 0, cancelId: 1, title: '업데이트', message: `새 버전(${info.version})을 받았어요.`, detail: '지금 다시 시작하면 바로 설치돼요. 나중에를 고르면 앱을 끌 때 설치돼요.' })
        .then((r) => { if (r.response === 0) installNow(); }).catch(() => {});
    }
    autoInstallIfDue();
  });
  updater.on('error', (e) => { upd.status = 'error'; upd.error = String((e && e.message) || e).slice(0, 120); /* 인터넷이 없거나 서버가 바쁠 때는 조용히 다음 번에 다시 확인해요 */ });
  setTimeout(checkNow, 20 * 1000); setInterval(checkNow, 3 * 3600 * 1000);
  setInterval(autoInstallIfDue, 5 * 60 * 1000); // 설치 시간대가 되면 받아 둔 업데이트를 설치해요
}

/* ---------- 웹 화면(PAL 주소)이 부르는 기능 (preload.js 의 palDesktop) ---------- */
const okSender = (e) => trusted(e.senderFrame ? e.senderFrame.url : e.sender.getURL());
const autostartOn = () => { try { return !!app.getLoginItemSettings().openAtLogin; } catch (e) { return false; } };
ipcMain.handle('pal:autostart:get', (e) => ({ supported: app.isPackaged && process.platform !== 'linux', on: autostartOn() }));
ipcMain.handle('pal:autostart:set', (e, on) => { if (!okSender(e) || !app.isPackaged) return autostartOn(); try { app.setLoginItemSettings({ openAtLogin: !!on }); } catch (x) {} return autostartOn(); });
ipcMain.handle('pal:update:status', () => Object.assign({ kind: KIND }, upd, loadSet()));
ipcMain.handle('pal:update:check', async (e) => { if (!okSender(e)) return upd; await checkNow(); return Object.assign({ kind: KIND }, upd, loadSet()); });
ipcMain.handle('pal:update:install', (e) => { if (!okSender(e)) return false; return installNow(); });
ipcMain.handle('pal:update:schedule', (e, o) => { if (!okSender(e)) return loadSet(); return o && typeof o === 'object' ? saveSet({ installFrom: o.installFrom, installTo: o.installTo, startupInstall: o.startupInstall }) : loadSet(); });

function setKiosk(on) { if (!win) return; kiosk = !!on; win.setKiosk(kiosk); win.setFullScreen(kiosk); if (!kiosk) { win.setAlwaysOnTop(false); win.focus(); } }
ipcMain.handle('pal:kiosk', (e, on) => { if (!trusted(e.senderFrame ? e.senderFrame.url : e.sender.getURL())) return kiosk; setKiosk(on); return kiosk; }); // 웹 화면(잠금 번호를 입력한 뒤)에서 앱 고정 풀기
ipcMain.handle('pal:isKiosk', () => kiosk);
// 시스템 알림 (윈도우 알림 센터). 창이 안 보이거나 다른 창을 보고 있어도 떠요. 누르면 앱 창이 앞으로 나와요
ipcMain.handle('pal:notify', (e, o) => {
  if (!okSender(e)) return false; o = o || {};
  try {
    const n = new Notification({ title: String(o.title || CFG.name).slice(0, 80), body: String(o.body || '').slice(0, 240), icon: ICON, silent: false });
    n.on('click', () => { if (win) { win.show(); if (win.isMinimized()) win.restore(); win.focus(); } });
    n.show(); if (win && !win.isFocused()) win.flashFrame(true); // 작업 표시줄 아이콘도 깜빡여요
  } catch (x) { return false; }
  return true;
});
function setupTray() {
  if (KIND !== 'parent' || tray) return;
  try {
    tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 })); tray.setToolTip(CFG.name);
    const open = () => { if (!win) return; win.show(); if (win.isMinimized()) win.restore(); win.focus(); };
    tray.setContextMenu(Menu.buildFromTemplate([{ label: '열기', click: open }, { type: 'separator' }, { label: '완전히 종료', click: () => { quitting = true; app.quit(); } }]));
    tray.on('click', open);
  } catch (e) {}
}
app.on('before-quit', () => { quitting = true; });
// 윈도우 설정 열기: 카메라 · 마이크 · 알림 권한 (PC 앱은 브라우저처럼 권한 창이 따로 안 떠서, 막혀 있으면 윈도우 설정에서 켜야 해요)
ipcMain.handle('pal:openSettings', (e, kind) => { if (!okSender(e)) return false; const m = { camera: 'ms-settings:privacy-webcam', microphone: 'ms-settings:privacy-microphone', notifications: 'ms-settings:notifications' }[kind]; if (m) shell.openExternal(m).catch(() => {}); return !!m; });
// 앱 다시 시작 · 종료 (웹 화면에서 잠금 번호를 입력한 뒤 불러요)
ipcMain.handle('pal:app:quit', (e) => { if (!okSender(e)) return false; setImmediate(() => { try { app.quit(); } catch (x) { app.exit(0); } }); return true; });
ipcMain.handle('pal:app:relaunch', (e) => { if (!okSender(e)) return false; if (app.isPackaged) { app.relaunch(); setImmediate(() => app.exit(0)); } else { win && win.reload(); } return true; });

app.whenReady().then(() => {
  // 알림 · 마이크 · 카메라(앱 전화, QR) · 전체 화면 은 PAL 주소에서만 허용해요
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => { try { return trusted(origin || (wc && wc.getURL())) && ['notifications', 'media', 'camera', 'microphone', 'fullscreen', 'clipboard-sanitized-write'].includes(permission); } catch (e) { return false; } }); // 카메라 · 마이크 장치 목록(이름)도 볼 수 있게
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(trusted(wc.getURL()) && ['notifications', 'media', 'fullscreen', 'mediaKeySystem', 'clipboard-sanitized-write'].includes(permission)));
  blocker = powerSaveBlocker.start('prevent-display-sleep'); // 화면 · 앱이 절전으로 멈춰 알림이 늦는 걸 막아요 (안드로이드의 배터리 최적화 제외와 같은 목적)
  if (app.isPackaged && !loadSet().autostartInit) { app.setLoginItemSettings({ openAtLogin: true }); saveSet({ autostartInit: true }); } // 처음 한 번 '로그온 시 자동 실행'으로 등록해요 (출결: 입구 컴퓨터 · 학부모: 꺼져 있으면 알림을 못 받아서). 앱 설정에서 끌 수 있어요 (이후에는 설정에서 켜고 끌 수 있어요)
  app.setAppUserModelId({ attend: 'kr.ramalok.palattend.desktop', place: 'kr.ramalok.palplace.desktop' }[KIND] || 'kr.ramalok.palparents.desktop'); // 윈도우 알림에 앱 이름이 보이게
  create(); setupTray(); setupUpdates();
  // 출결 앱 앱 고정(키오스크) 켜기/끄기: Ctrl+Alt+Shift+K — 학원 직원이 나올 때 써요
  globalShortcut.register('CommandOrControl+Alt+Shift+K', () => setKiosk(!kiosk));
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) create(); });
});
app.on('second-instance', () => { if (win) { win.show(); if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('will-quit', () => { globalShortcut.unregisterAll(); if (blocker !== null) powerSaveBlocker.stop(blocker); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

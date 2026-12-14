// PAL 윈도우 앱 (Electron). 라이브 사이트를 앱 창으로 열고, 알림 · 화면 켜 두기 · (출결 앱) 전체 화면 고정을 도와요.
//  PAL_APP=parent  → PAL edu 패런츠 (학부모)    PAL_APP=attend → PALAttend 출결 (입구 컴퓨터, 키오스크 고정 + 로그인 때 자동 실행)
//  빌드할 때 electron-builder.config.cjs 가 package.json 의 palApp 에 값을 넣어요. 개발 중에는 PAL_APP 환경변수로 골라요.
'use strict';
const { app, BrowserWindow, Menu, globalShortcut, powerSaveBlocker, session, shell } = require('electron');
const pkg = require('./package.json');
const KIND = (pkg.palApp || process.env.PAL_APP || 'parent') === 'attend' ? 'attend' : 'parent';
const BASE = process.env.PAL_BASE || 'https://www.ramalok.kr';
const CFG = {
  parent: { name: 'PAL edu 패런츠', url: BASE + '/palparents/', kiosk: false },
  attend: { name: 'PALAttend 출결', url: BASE + '/palacademy/?mode=attend', kiosk: true },
}[KIND];
const ALLOW_HOSTS = new Set(['www.ramalok.kr', 'ramalok.kr', 'palhomepage.vercel.app', 'accounts.google.com']);
const trusted = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && (ALLOW_HOSTS.has(x.hostname) || /\.ramalok\.kr$/.test(x.hostname) || /\.firebaseapp\.com$/.test(x.hostname) || /\.googleapis\.com$/.test(x.hostname)); } catch (e) { return false; } };

if (!app.requestSingleInstanceLock()) app.quit();
let win = null, kiosk = CFG.kiosk, blocker = null;

function create() {
  win = new BrowserWindow({ width: KIND === 'attend' ? 1280 : 460, height: KIND === 'attend' ? 800 : 860, minWidth: 360, minHeight: 600, title: CFG.name, backgroundColor: '#0F1B2D', autoHideMenuBar: true, fullscreen: kiosk, kiosk,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  Menu.setApplicationMenu(null);
  win.loadURL(CFG.url);
  win.webContents.setWindowOpenHandler(({ url }) => { if (trusted(url)) return { action: 'allow' }; shell.openExternal(url).catch(() => {}); return { action: 'deny' }; }); // 로그인 팝업 등 PAL 주소만 앱 안에서 열어요
  win.webContents.on('will-navigate', (e, url) => { if (!trusted(url)) { e.preventDefault(); shell.openExternal(url).catch(() => {}); } });
  win.on('page-title-updated', (e) => e.preventDefault());
}

app.whenReady().then(() => {
  // 알림 · 마이크 · 카메라(앱 전화, QR) · 전체 화면 은 PAL 주소에서만 허용해요
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(trusted(wc.getURL()) && ['notifications', 'media', 'fullscreen', 'mediaKeySystem', 'clipboard-sanitized-write'].includes(permission)));
  blocker = powerSaveBlocker.start('prevent-display-sleep'); // 화면 · 앱이 절전으로 멈춰 알림이 늦는 걸 막아요 (안드로이드의 배터리 최적화 제외와 같은 목적)
  if (app.isPackaged && KIND === 'attend') app.setLoginItemSettings({ openAtLogin: true }); // 입구 컴퓨터는 켜면 바로 출결 앱
  app.setAppUserModelId(KIND === 'attend' ? 'kr.ramalok.palattend' : 'kr.ramalok.palparents'); // 윈도우 알림에 앱 이름이 보이게
  create();
  // 출결 앱 앱 고정(키오스크) 켜기/끄기: Ctrl+Alt+Shift+K — 학원 직원이 나올 때 써요
  globalShortcut.register('CommandOrControl+Alt+Shift+K', () => { if (!win) return; kiosk = !kiosk; win.setKiosk(kiosk); win.setFullScreen(kiosk); });
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) create(); });
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('will-quit', () => { globalShortcut.unregisterAll(); if (blocker !== null) powerSaveBlocker.stop(blocker); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

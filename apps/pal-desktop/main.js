// PAL 윈도우 앱 (Electron). 라이브 사이트를 앱 창으로 열고, 알림 · 화면 켜 두기 · (출결 앱) 전체 화면 고정을 도와요.
//  PAL_APP=parent  → PAL edu 패런츠 (학부모)    PAL_APP=attend → PALAttend 출결 (입구 컴퓨터, 키오스크 고정 + 로그인 때 자동 실행)
//  빌드할 때 electron-builder.config.cjs 가 package.json 의 palApp 에 값을 넣어요. 개발 중에는 PAL_APP 환경변수로 골라요.
'use strict';
const { app, BrowserWindow, ipcMain, Menu, globalShortcut, powerSaveBlocker, session, shell, dialog, Notification } = require('electron');
const path = require('path');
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
const ICON = path.join(__dirname, 'build', `icon-${KIND}.png`); // 창 · 작업 표시줄 아이콘 (설치 파일 아이콘은 electron-builder 가 .ico 로 넣어요)

function create() {
  win = new BrowserWindow({ width: KIND === 'attend' ? 1280 : 460, height: KIND === 'attend' ? 800 : 860, minWidth: 360, minHeight: 600, title: CFG.name, backgroundColor: '#0F1B2D', autoHideMenuBar: true, fullscreen: kiosk, kiosk, icon: ICON,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  Menu.setApplicationMenu(null);
  win.loadURL(CFG.url);
  win.webContents.setWindowOpenHandler(({ url }) => { if (trusted(url)) return { action: 'allow' }; shell.openExternal(url).catch(() => {}); return { action: 'deny' }; }); // 로그인 팝업 등 PAL 주소만 앱 안에서 열어요
  win.webContents.on('will-navigate', (e, url) => { if (!trusted(url)) { e.preventDefault(); shell.openExternal(url).catch(() => {}); } });
  win.on('page-title-updated', (e) => e.preventDefault());
}

/* ---------- 자동 업데이트 (electron-updater) ----------
 * 새 버전이 사이트에 올라오면(GitHub Actions 가 main 빌드를 올려요) 앱이 알아서 받아 둬요.
 *  · 학부모 앱: 받은 뒤 "지금 다시 시작 / 나중에" 를 물어요 (나중에 = 앱을 끌 때 설치)
 *  · 출결 앱(입구 컴퓨터): 수업 중에 갑자기 꺼지지 않게, 새벽(03~05시)에 자동으로 다시 시작해서 설치해요 (끌 때도 설치)
 *  개발 중(npm start)에는 확인하지 않아요. 확인 주소는 설치 파일에 들어 있는 app-update.yml 이에요. */
function setupUpdates() {
  if (!app.isPackaged) return;
  let autoUpdater; try { ({ autoUpdater } = require('electron-updater')); } catch (e) { return; }
  autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true; autoUpdater.allowDowngrade = false;
  let ready = null;
  autoUpdater.on('update-downloaded', (info) => {
    ready = info;
    try { new Notification({ title: CFG.name, body: `새 버전(${info.version})을 받았어요. ` + (KIND === 'attend' ? '새벽에 자동으로 설치해요.' : '다시 시작하면 설치돼요.') }).show(); } catch (e) {}
    if (KIND !== 'attend' && win) {
      dialog.showMessageBox(win, { type: 'info', buttons: ['지금 다시 시작', '나중에'], defaultId: 0, cancelId: 1, title: '업데이트', message: `새 버전(${info.version})을 받았어요.`, detail: '지금 다시 시작하면 바로 설치돼요. 나중에를 고르면 앱을 끌 때 설치돼요.' })
        .then((r) => { if (r.response === 0) autoUpdater.quitAndInstall(); }).catch(() => {});
    }
  });
  autoUpdater.on('error', () => { /* 인터넷이 없거나 서버가 바쁠 때는 조용히 다음 번에 다시 확인해요 */ });
  const check = () => { try { autoUpdater.checkForUpdates().catch(() => {}); } catch (e) {} };
  setTimeout(check, 20 * 1000); setInterval(check, 3 * 3600 * 1000);
  if (KIND === 'attend') setInterval(() => { const h = new Date().getHours(); if (ready && h >= 3 && h < 5) autoUpdater.quitAndInstall(true, true); }, 10 * 60 * 1000); // 출결 앱: 새벽에 설치 후 자동으로 다시 열어요
}

function setKiosk(on) { if (!win) return; kiosk = !!on; win.setKiosk(kiosk); win.setFullScreen(kiosk); if (!kiosk) { win.setAlwaysOnTop(false); win.focus(); } }
ipcMain.handle('pal:kiosk', (e, on) => { if (!trusted(e.senderFrame ? e.senderFrame.url : e.sender.getURL())) return kiosk; setKiosk(on); return kiosk; }); // 웹 화면(잠금 번호를 입력한 뒤)에서 앱 고정 풀기
ipcMain.handle('pal:isKiosk', () => kiosk);

app.whenReady().then(() => {
  // 알림 · 마이크 · 카메라(앱 전화, QR) · 전체 화면 은 PAL 주소에서만 허용해요
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(trusted(wc.getURL()) && ['notifications', 'media', 'fullscreen', 'mediaKeySystem', 'clipboard-sanitized-write'].includes(permission)));
  blocker = powerSaveBlocker.start('prevent-display-sleep'); // 화면 · 앱이 절전으로 멈춰 알림이 늦는 걸 막아요 (안드로이드의 배터리 최적화 제외와 같은 목적)
  if (app.isPackaged && KIND === 'attend') app.setLoginItemSettings({ openAtLogin: true }); // 입구 컴퓨터는 켜면 바로 출결 앱
  app.setAppUserModelId(KIND === 'attend' ? 'kr.ramalok.palattend' : 'kr.ramalok.palparents'); // 윈도우 알림에 앱 이름이 보이게
  create(); setupUpdates();
  // 출결 앱 앱 고정(키오스크) 켜기/끄기: Ctrl+Alt+Shift+K — 학원 직원이 나올 때 써요
  globalShortcut.register('CommandOrControl+Alt+Shift+K', () => setKiosk(!kiosk));
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) create(); });
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('will-quit', () => { globalShortcut.unregisterAll(); if (blocker !== null) powerSaveBlocker.stop(blocker); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

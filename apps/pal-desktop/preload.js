/* 웹 화면(출석체크)이 PC 앱의 '앱 고정'(전체 화면 · 작업 표시줄 숨김)을 풀고 켤 수 있게 하는 최소 다리예요. PAL 주소에서만 동작해요 (main.js 에서 확인). */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('palDesktop', {
  kiosk: (on) => ipcRenderer.invoke('pal:kiosk', !!on),
  isKiosk: () => ipcRenderer.invoke('pal:isKiosk'),
  app: { quit: () => ipcRenderer.invoke('pal:app:quit'), relaunch: () => ipcRenderer.invoke('pal:app:relaunch') }, // 앱 종료 · 다시 시작
  openSettings: (kind) => ipcRenderer.invoke('pal:openSettings', kind), // 윈도우 설정(카메라 · 마이크 · 알림) 열기
  notify: (title, body) => ipcRenderer.invoke('pal:notify', { title, body }), // 시스템 알림
  autostart: { get: () => ipcRenderer.invoke('pal:autostart:get'), set: (on) => ipcRenderer.invoke('pal:autostart:set', !!on) }, // 윈도우 로그온 시 자동 실행
  update: { status: () => ipcRenderer.invoke('pal:update:status'), check: () => ipcRenderer.invoke('pal:update:check'), install: () => ipcRenderer.invoke('pal:update:install'), schedule: (o) => ipcRenderer.invoke('pal:update:schedule', o) },
});

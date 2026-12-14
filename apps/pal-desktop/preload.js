/* 웹 화면(출석체크)이 PC 앱의 '앱 고정'(전체 화면 · 작업 표시줄 숨김)을 풀고 켤 수 있게 하는 최소 다리예요. PAL 주소에서만 동작해요 (main.js 에서 확인). */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('palDesktop', {
  kiosk: (on) => ipcRenderer.invoke('pal:kiosk', !!on),
  isKiosk: () => ipcRenderer.invoke('pal:isKiosk'),
});

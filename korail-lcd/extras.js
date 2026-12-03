'use strict';
// 플레이어 부가 기능: 자동 숨김 툴바 · 전체화면 · 단축키(설정에서 변경) · 앱 아이콘/제목
(function () {
  const $ = id => document.getElementById(id), K = () => KS.get();
  const api = () => window.__ktx || {};

  // ---- 전체화면 ----
  function toggleFs() {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => { });
  }
  document.addEventListener('fullscreenchange', () => { $('btnFs').innerHTML = KI(document.fullscreenElement ? 'shrink' : 'expand'); });

  // ---- 왼쪽 위 버튼: 처음과 왼쪽 위에 마우스를 가져갔을 때만 보이고, 설정한 시간 뒤 부드럽게 사라짐 ----
  let hideT = null, curT = null;
  function showUi() {
    const u = K().ui; document.body.classList.add('ui-show'); clearTimeout(hideT);
    if (u.autoHide) hideT = setTimeout(() => document.body.classList.remove('ui-show'), Math.max(1, u.hideSec) * 1000);
  }
  function pointer(e) {
    const p = (e.touches && e.touches[0]) || e;
    document.body.classList.remove('ui-hide'); clearTimeout(curT); curT = setTimeout(() => { if (document.fullscreenElement) document.body.classList.add('ui-hide'); }, Math.max(1, K().ui.hideSec) * 1000);   // 전체화면에서는 마우스 화살표도 숨김
    if (p.clientX < 340 && p.clientY < 140) showUi();
  }
  addEventListener('mousemove', pointer); addEventListener('mousedown', pointer); addEventListener('touchstart', pointer, { passive: true });
  function applyUi() { const u = K().ui; if (!u.autoHide) document.body.classList.add('ui-show'); else showUi(); }

  // ---- 단축키 ----
  const toggleUiOff = () => document.body.classList.toggle('ui-off');
  const ACTIONS = {
    play: () => api().playPause(), skip: () => api().skip(), reset: () => api().reset(), live: () => api().live(),
    drawer: () => $('drawer').classList.toggle('open'), settings: () => api().openSettings(), table: () => api().openTable(),
    fullscreen: toggleFs, hideUI: toggleUiOff
  };
  const match = (e, k) => !!k && (k === 'Space' ? e.code === 'Space' : (e.key.length === 1 ? e.key.toLowerCase() === String(k).toLowerCase() : e.key === k));
  addEventListener('keydown', e => {
    const tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'SELECT' || tg === 'TEXTAREA' || e.ctrlKey || e.altKey || e.metaKey) return;
    const keys = K().keys;
    for (const [act, fn] of Object.entries(ACTIONS)) if (match(e, keys[act])) { e.preventDefault(); fn(); showUi(); return; }
    if (e.key === 'Escape') document.body.classList.remove('ui-off');
  });

  // ---- 버튼 ----
  $('btnFs').onclick = toggleFs; $('btnSettings2').onclick = () => api().openSettings(); $('btnTable2').onclick = () => api().openTable();
  $('stage').addEventListener('dblclick', toggleFs);

  // ---- 앱 아이콘 / 창 제목 (작업 표시줄 아이콘은 페이지 아이콘을 따라감) ----
  function applyIcon() {
    const u = K().ui, link = $('appIcon'); if (u.icon) link.href = u.icon; else link.href = 'assets/app_icon_256.png?v=3';
    document.title = u.title || '코레일 열차 안내';
  }
  addEventListener('storage', e => { if (e.key === KS.KEY) { applyIcon(); applyUi(); } });
  KS.applyUiTheme(); applyIcon(); applyUi();
})();

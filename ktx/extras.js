'use strict';
// 플레이어 부가 기능: 자동 숨김 툴바 · 전체화면 · 단축키(설정에서 변경) · 앱 아이콘/제목
(function () {
  const $ = id => document.getElementById(id), K = () => KS.get();
  const api = () => window.__ktx || {};

  // ---- 전체화면 ----
  function toggleFs() {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => { });
  }
  document.addEventListener('fullscreenchange', () => { $('btnFs').textContent = document.fullscreenElement ? '🗗' : '⛶'; });

  // ---- 툴바 자동 숨김(마우스를 움직이면 잠시 나타남) ----
  let hideT = null;
  function showUi() {
    const u = K().ui; document.body.classList.add('ui-show'); document.body.classList.remove('ui-hide'); clearTimeout(hideT);
    if (u.autoHide) hideT = setTimeout(() => { document.body.classList.remove('ui-show'); if (document.fullscreenElement) document.body.classList.add('ui-hide'); }, Math.max(1, u.hideSec) * 1000);
  }
  addEventListener('mousemove', showUi); addEventListener('mousedown', showUi); addEventListener('touchstart', showUi, { passive: true });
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
    const u = K().ui, link = $('appIcon'); if (u.icon) link.href = u.icon; else link.href = 'assets/app_icon.svg';
    document.title = u.title || 'KTX 도착 안내';
  }
  addEventListener('storage', e => { if (e.key === KS.KEY) { applyIcon(); applyUi(); } });
  KS.applyUiTheme(); applyIcon(); applyUi();
})();

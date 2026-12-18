/* PAL 개발자 도구 차단 — 모든 PAL(ramalok.kr) 화면에서 개발자 도구를 열면 경고 페이지(/devtools-blocked)로 바로 이동해요.
 *  · 단축키(F12 · Ctrl/⌘+Shift+I·J·C·K·E·M · Ctrl/⌘+U · Ctrl/⌘+S · ⌘+⌥+I·J·C·U)와 오른쪽 클릭 메뉴를 막아요.
 *  · 개발자 도구가 열렸는지 계속 살펴요 (디버거 문은 쓰지 않아요): ① 콘솔이 열리면 반응하는 감지용 객체 ② 창 안쪽·바깥쪽 크기 차이
 *  · 켜져 있는 동안은 어느 화면을 열어도 경고 페이지로 다시 와요. 경고 페이지는 개발자 도구를 닫아야 돌아가는 버튼이 켜져요.
 *  · 자바스크립트를 꺼도 각 화면의 <noscript> 가 경고 페이지(?js=off)로 보내요.
 *  · 관리자로 로그인한 브라우저(pal_dev_ok, 12시간)와 localhost 는 예외예요.
 *  ※ 일반 방문자의 구경·조작을 어렵게 하는 장치예요. 데이터 보호는 서버 규칙(database.rules)과 서버 검사가 맡아요. */
(function () {
  'use strict';
  if (window.__palShield) return; window.__palShield = true;
  var host = location.hostname, path = location.pathname;
  var onBlockPage = path === '/devtools-blocked' || path.indexOf('/devtools-blocked/') === 0;
  if (window.top !== window) return; // 다른 화면 안에 들어간 경우는 바깥 화면이 처리해요
  if (/(^|\.)localhost$/.test(host) || host === '127.0.0.1') return;
  try { var ok = Number(localStorage.getItem('pal_dev_ok') || 0); if (ok && Date.now() - ok < 12 * 3600 * 1000) return; } catch (e) {}
  var phone = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');

  // ---- 관리자 설정 (관리자 > 사이트 관리 > 보호 설정: settings/shield). 기본은 모든 주소에서 켜짐 ----
  //   { devtools: { on: true, off: ['/제외할/경로', …] }, rightclick: { on: true, mode: 'all'|'media', off: ['/경로', …] } }
  //   처음에는 이 브라우저에 저장해 둔 값을 쓰고, 뒤에서 최신 값을 받아 바로 적용해요 (받아 오지 못하면 기본값).
  var CK = 'pal_shield_cfg', cfg = { devtools: { on: true, off: [] }, rightclick: { on: true, mode: 'all', off: [] } };
  function norm(v) {
    var d = v && v.devtools || {}, r = v && v.rightclick || {};
    var list = function (a) { return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string' && /^\//.test(x); }).slice(0, 100) : []; };
    return { devtools: { on: d.on !== false, off: list(d.off) }, rightclick: { on: r.on !== false, mode: r.mode === 'media' ? 'media' : 'all', off: list(r.off) } };
  }
  try { var cv = JSON.parse(localStorage.getItem(CK) || 'null'); if (cv) cfg = norm(cv); } catch (e) {}
  function listed(arr) { var p = location.pathname.replace(/\/+$/, '') || '/'; for (var i = 0; i < arr.length; i++) { var a = arr[i].replace(/\/+$/, '') || '/'; if (p === a || (a !== '/' && p.indexOf(a + '/') === 0)) return true; } return false; }
  function devOn() { return cfg.devtools.on && !listed(cfg.devtools.off); }
  function rcOn() { return cfg.rightclick.on && !listed(cfg.rightclick.off); }
  try {
    fetch('https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/shield.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) { cfg = norm(v); try { localStorage.setItem(CK, JSON.stringify(v || null)); } catch (e) {} })
      .catch(function () {});
  } catch (e) {}

  // ---- 키·메뉴 차단 (모든 기기) ----
  // 오른쪽 버튼: 글자 입력칸·편집 가능한 곳·data-allow-context 가 붙은 곳은 허용하고, 그 밖(이미지·영상·인쇄·배경 등)은 막아요 (도용 방지)
  function needMenu(t) { try { return !!(t && t.closest && t.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"],[data-allow-context]')); } catch (e) { return false; } }
  function isMedia(t) { try { return !!(t && t.closest && t.closest('img,video,canvas,picture,svg,audio,source')); } catch (e) { return false; } }
  document.addEventListener('contextmenu', function (e) {
    if (!rcOn() || needMenu(e.target)) return;
    if (cfg.rightclick.mode === 'media' && !isMedia(e.target)) return;
    e.preventDefault();
  }, true);
  document.addEventListener('dragstart', function (e) { if (rcOn() && isMedia(e.target)) e.preventDefault(); }, true); // 이미지를 끌어다 저장하는 것도 막아요
  function blockKey(e) {
    if (!devOn()) return;
    var k = (e.key || '').toLowerCase(), code = e.keyCode || e.which, c = e.ctrlKey || e.metaKey;
    var hit = code === 123 || e.key === 'F12' // F12
      || (c && e.shiftKey && !e.altKey && k.length === 1 && 'ijckem'.indexOf(k) >= 0) // Ctrl/⌘+Shift+I·J·C·K·E·M
      || (c && e.altKey && k.length === 1 && 'ijcu'.indexOf(k) >= 0) // ⌘+⌥+I·J·C·U
      || (c && !e.shiftKey && !e.altKey && (k === 'u' || k === 's')); // 소스 보기 · 저장
    if (hit) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); return false; }
  }
  ['keydown', 'keyup', 'keypress'].forEach(function (t) { window.addEventListener(t, blockKey, true); document.addEventListener(t, blockKey, true); });
  // 폰·태블릿 기기는 창 크기 비교를 쓰지 않아요(주소창·키보드로 크기가 달라져요). 대신 콘솔 감지는 그대로 써서,
  // PC 개발자 도구의 '모바일 모드(기기 에뮬레이션)'로 열어도 막혀요. 진짜 폰 이용자는 개발자 도구가 없어서 영향이 없어요.

  // ---- 개발자 도구 감지 (디버거 없이) ----
  var consoleOpen = false, probe = new Image();
  Object.defineProperty(probe, 'id', { get: function () { consoleOpen = true; return 'pal'; } }); // 개발자 도구가 이 객체를 그리려 할 때만 불려요
  function sizeOpen() {
    var dw = window.outerWidth - window.innerWidth, dh = window.outerHeight - window.innerHeight;
    if (phone) return false; // 모바일 화면(기기 에뮬레이션 포함)은 콘솔 감지만 써요
    return dw > 170 || dh > 270; // 오른쪽·아래에 붙은 개발자 도구 (브라우저 주소창·탭 높이는 이보다 작아요)
  }
  function isOpen() {
    consoleOpen = false;
    try { console.log('%c', probe); if (console.clear && !onBlockPage) console.clear(); } catch (e) {}
    return consoleOpen || sizeOpen();
  }
  function go() {
    try { sessionStorage.setItem('pal_dt_hit', String(Date.now())); } catch (e) {}
    var from = location.pathname + location.search;
    try { location.replace('/devtools-blocked?from=' + encodeURIComponent(from.slice(0, 300))); } catch (e) { location.href = '/devtools-blocked'; }
  }
  var last = null;
  function tick() {
    if (!onBlockPage && !devOn()) return;
    var open = isOpen();
    if (onBlockPage) { if (open !== last) window.dispatchEvent(new CustomEvent('pal-devtools', { detail: open })); last = open; return; }
    if (open) go();
  }
  tick();
  setInterval(tick, 500);
  window.addEventListener('resize', tick);
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('focus', tick);
})();

/* PAL 개발자 도구 차단 — 모든 PAL(ramalok.kr) 화면에서 개발자 도구를 열면 안내 페이지(/devtools-blocked)로 바로 이동해요.
 *  · 단축키(F12 · Ctrl/⌘+Shift+I·J·C · Ctrl/⌘+U)와 오른쪽 클릭 메뉴를 막아요.
 *  · 개발자 도구가 열려 있으면(디버거 지연 감지) 즉시 이동해요. 창 크기 비교는 브라우저 옆 패널과 헷갈려서 쓰지 않아요.
 *  · 관리자로 로그인한 브라우저(pal_dev_ok, 12시간)와 localhost 는 예외예요.
 *  ※ 이 기능은 일반 방문자의 구경·조작을 어렵게 하는 장치예요. 데이터 보호는 서버 규칙(database.rules)과 서버 검사가 맡아요. */
(function () {
  'use strict';
  if (window.__palShield) return; window.__palShield = true;
  var host = location.hostname, path = location.pathname;
  if (window.top !== window) return; // 다른 화면 안에 들어간 경우는 바깥 화면이 처리해요
  if (/^(localhost|127\.0\.0\.1)$/.test(host) || /(^|\.)localhost$/.test(host)) return;
  if (path === '/devtools-blocked' || path.indexOf('/devtools-blocked/') === 0) return;
  try { var ok = Number(localStorage.getItem('pal_dev_ok') || 0); if (ok && Date.now() - ok < 12 * 3600 * 1000) return; } catch (e) {}
  if (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '')) { block(); return; } // 폰·태블릿은 단축키·오른쪽 메뉴만 막아요 (원격 디버깅은 따로 감지하기 어려워요)

  function go() {
    var from = location.pathname + location.search;
    try { location.replace('/devtools-blocked?from=' + encodeURIComponent(from.slice(0, 300))); } catch (e) { location.href = '/devtools-blocked'; }
  }
  function block() {
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); }, true);
  }
  block();
  document.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (e.key === 'F12' || (c && e.shiftKey && (k === 'i' || k === 'j' || k === 'c' || k === 'k')) || (c && e.altKey && (k === 'i' || k === 'j' || k === 'c' || k === 'u')) || (c && !e.shiftKey && k === 'u')) {
      e.preventDefault(); e.stopPropagation();
    }
  }, true);
  // 개발자 도구가 열려 있으면 debugger 문에서 멈춰서 시간이 오래 걸려요 (닫혀 있으면 바로 지나가요)
  var strikes = 0;
  function probe() {
    var t = performance.now();
    (function () { /* eslint-disable-next-line no-debugger */ debugger; })();
    if (performance.now() - t > 120) { if (++strikes >= 1) go(); } else strikes = 0;
  }
  setInterval(probe, 1000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') probe(); });
})();

/* PAL 접속 기록 — PAL 콘솔(/console)의 통계가 읽는 데이터를 남겨요.
 * 모든 서비스 페이지에 <script src="/js/pal-analytics.js" defer></script> 한 줄만 넣으면 연결돼요.
 *
 * 남기는 것: 시각 · 서비스(앱) · 경로 · 익명 방문 ID(탭을 닫으면 사라지는 sessionStorage) · 유입(도메인만) · 기기 종류 · 언어 · 화면 크기 · (로그인했다면) uid
 * 남기지 않는 것: 이름·이메일·IP·쿼리스트링·URL 해시
 * 저장 위치: Realtime Database analytics/ev/{YYYYMMDD}/{id}  (읽기는 관리자만 — database.rules.all.json)
 * 끄기: window.PAL_NO_ANALYTICS = true 를 먼저 지정하거나, 브라우저 '추적 안 함(DNT)' 설정을 켜면 기록하지 않아요.
 * 관리자 화면·콘솔 자체(/admin, /console)는 기록하지 않아요.
 */
(function () {
  'use strict';
  // 새 PAL 로고 전체 적용(js/pal-brand.js): 정해진 시각이 되면 모든 PAL 페이지(관리자·콘솔 포함)의 로고·파비콘이 새 것으로 바뀌어요.
  try { if (!window.__palTerms && !window.__palTermsLoad) { window.__palTermsLoad = true; var ts = document.createElement('script'); ts.src = '/js/pal-terms.js?v=20261225a'; ts.defer = true; (document.head || document.documentElement).appendChild(ts); } } catch (e) {}
  try { if (!window.__palBrand && !window.__palBrandLoad) { window.__palBrandLoad = true; var bs = document.createElement('script'); bs.src = '/js/pal-brand.js?v=20261228b'; (document.head || document.documentElement).appendChild(bs); } } catch (e) {}
  // PAL 자체 홍보(js/pal-promo.js): 홈과 일부 서비스에서만 불러와요. 접속 기록을 끄거나(DNT) 해도 광고 동작과는 별개예요.
  try {
    var ap = location.pathname.replace(/\/index\.html$/, '/') || '/', af = ap.split('/')[1] || '';
    if (!window.PAL_NO_ADS && !window.PAL_NO_PROMO && !window.__palPromoLoad && !/^admin\./i.test(location.hostname) && (ap === '/' || /^(pal_monitor|poland-quiz|doraksil|birye-sikdang|palmath)$/.test(af))) {
      window.__palPromoLoad = true; var as = document.createElement('script'); as.src = '/js/pal-promo.js?v=20261227a'; as.defer = true; (document.head || document.documentElement).appendChild(as);
    }
  } catch (e) {}
  if (window.PAL_NO_ANALYTICS || window.__palAnalytics) return;
  window.__palAnalytics = true;
  try { if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return; } catch (e) {}
  var path = location.pathname.replace(/\/index\.html$/, '/') || '/';
  if (/^\/(admin|console|pal-console)(\/|$)/.test(path) || window.PAL_ADMIN) return;

  var DB = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';

  // 주소의 첫 마디 → 서비스 이름 (config/site.json 의 서비스 폴더와 같은 이름)
  var APPS = { pal_monitor: 'pal_monitor', pal_browser: 'pal_browser', 'poland-quiz': 'poland-quiz', 'pal-canva': 'pal-canva', doraksil: 'doraksil', 'birye-sikdang': 'birye-sikdang', 'jjedu-ms-canva': 'jjedu-ms-canva', bbald_ai: 'bbald_ai', putreceipt: 'putreceipt', palmath: 'palmath', purpletalk: 'purpletalk' };
  var first = path.split('/')[1] || '';
  var app = APPS[first] || 'home';

  function sid() {
    try { var s = sessionStorage.getItem('pal_sid'); if (!s) { s = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); sessionStorage.setItem('pal_sid', s); } return s; }
    catch (e) { return 'nosession'; }
  }
  function day(t) { var d = new Date(t + 9 * 3600e3); return d.getUTCFullYear() + ('0' + (d.getUTCMonth() + 1)).slice(-2) + ('0' + d.getUTCDate()).slice(-2); } // 한국 시간 기준 날짜
  function dev() {
    var ua = navigator.userAgent || '';
    if (/ipad|tablet/i.test(ua)) return 'tablet';
    return /mobi|android|iphone/i.test(ua) ? 'mobile' : 'desktop';
  }
  function refHost() {
    try { if (!document.referrer) return ''; var u = new URL(document.referrer); return u.hostname === location.hostname ? '' : u.hostname.slice(0, 120); } catch (e) { return ''; }
  }

  var lastSent = '';
  function send(extraPath) {
    var p = (extraPath || path).slice(0, 200);
    if (p === lastSent) return; lastSent = p;
    var t = Date.now();
    var ev = { t: t, app: app, path: p, sid: sid(), dev: dev(), lang: String(navigator.language || '').slice(0, 12), scr: (screen.width || 0) + 'x' + (screen.height || 0) };
    var r = refHost(); if (r) ev.ref = r;
    try { if (window.palAuth && window.palAuth.currentUser && window.palAuth.currentUser()) ev.uid = window.palAuth.currentUser().uid; } catch (e) {}
    try {
      fetch(DB + '/analytics/ev/' + day(t) + '.json', { method: 'POST', body: JSON.stringify(ev), keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(function () {});
    } catch (e) {}
  }

  // 페이지가 실제로 보일 때 한 번 (미리 불러두기·백그라운드 탭은 제외)
  function go() { if (document.visibilityState === 'hidden') { document.addEventListener('visibilitychange', function f() { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', f); send(); } }); } else send(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();

  // 같은 탭 안에서 주소만 바뀌는 앱(SPA)도 화면 이동으로 셉니다. (해시 이동은 제외)
  var ps = history.pushState;
  history.pushState = function () { var r = ps.apply(this, arguments); setTimeout(function () { send(location.pathname.replace(/\/index\.html$/, '/') || '/'); }, 0); return r; };
  window.addEventListener('popstate', function () { send(location.pathname.replace(/\/index\.html$/, '/') || '/'); });
  // 직접 알리기: PalAnalytics.event('이름') — 앱 안의 중요한 행동(예: 퀴즈 시작)을 가짜 경로 "/@이름" 으로 남겨요.
  window.PalAnalytics = { event: function (name) { send('/@' + String(name || '').replace(/[^\w가-힣\-]/g, '').slice(0, 60)); }, app: app };
})();

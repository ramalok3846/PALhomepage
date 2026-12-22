/* PAL 새 로고 전체 적용 — 정해진 시각(한국 시간 2026-12-16 17:00)이 되면 모든 PAL 페이지가 한꺼번에 새 로고로 바뀌어요.
 *  · 파비콘(탭 아이콘): /favicon.svg 로 바뀌고, 예전 png 는 대체 아이콘으로 남아요.
 *  · 화면의 "P" 로고 칸(.mark · .ax-mark · PALbrowser 로고)이 새 마크로 바뀌어요. (관리자가 직접 올린 로고 이미지가 있으면 그대로 둬요)
 *  · 페이지를 열어 둔 채로 그 시각이 지나도 새로 고침 없이 바뀌어요.
 *  서비스별 로고도 같은 시각에 바뀌어요: 서비스마다 그 서비스 색의 새 아이콘(/brand/svc/서비스.svg)이 탭 아이콘·화면 속 로고 그림·"P" 로고 칸에 쓰여요.
 *  미리보기: 주소 뒤에 ?brand=new (새 로고) / ?brand=old (예전 로고) — 이 탭에서만 기억해요.
 *  적용 시각을 바꾸려면 아래 AT 를 고쳐요. (이 파일은 js/pal-analytics.js 가 모든 페이지에 불러와요)
 */
(function () {
  'use strict';
  if (window.__palBrand) return; window.__palBrand = true;
  var AT = Date.UTC(2026, 11, 16, 8, 0, 0); // 2026-12-16 17:00 KST
  var root = document.documentElement, on = false;
  // 서비스 주소 → 서비스 아이콘 이름 (brand/svc/<이름>.svg · <이름>-180.png). 서비스가 아닌 페이지는 PAL 공통 아이콘이에요.
  var SVC = ['pal_browser', 'pal_monitor', 'pal-canva', 'purpletalk', 'palmail', 'palmath', 'palscience', 'birye-sikdang', 'doraksil', 'poland-quiz', 'palacademy', 'palparents', 'paledubook', 'edu-palbank', 'korail-lcd', 'dronegame', '3dpill'];
  function svcId() { var p = location.pathname; for (var i = 0; i < SVC.length; i++) if (p === '/' + SVC[i] || p.indexOf('/' + SVC[i] + '/') === 0) return SVC[i]; return ''; }
  var SID = svcId();
  // 서비스 안에서 예전 로고 그림으로 쓰이던 파일 (그림 주소가 이걸로 끝나면 새 아이콘으로 바꿔요)
  var IMGS = { 'palmath': ['img/logo.svg'], 'palscience': ['img/logo.svg'], 'edu-palbank': ['img/logo.svg'], 'purpletalk': ['/purpletalk/img/icon.svg'], 'birye-sikdang': ['/birye-sikdang/favicon.svg'] };

  function pick() {
    var q = ''; try { q = new URLSearchParams(location.search).get('brand') || ''; } catch (e) {}
    try { if (q === 'new' || q === 'old') sessionStorage.setItem('pal_brand', q); } catch (e) {}
    var v = ''; try { v = sessionStorage.getItem('pal_brand') || ''; } catch (e) {}
    if (v === 'old') return false;
    if (v === 'new') return true;
    var c = cfg();
    if (c.mode === 'new') return true;
    if (c.mode === 'old') return false;
    return Date.now() >= (c.at || AT);
  }
  // 관리자(로고·파비콘 관리)가 정한 적용 방식: settings/brand = { mode: 'schedule'|'new'|'old', at: 적용 시각(ms) }
  // 처음 그릴 때는 저장해 둔 값을 쓰고, 뒤에서 최신 값을 받아 와요. (받아 오지 못하면 기본 일정대로)
  function cfg() {
    var c = {}; try { c = JSON.parse(localStorage.getItem('pal_brand_cfg') || '{}') || {}; } catch (e) {}
    if (typeof c !== 'object') c = {};
    return { mode: c.mode === 'new' || c.mode === 'old' ? c.mode : 'schedule', at: typeof c.at === 'number' && c.at > 0 ? c.at : 0 };
  }
  function refresh() {
    if (!window.fetch) return;
    fetch('https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/brand.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var next = d && typeof d === 'object' ? { mode: d.mode, at: d.at } : {};
        var before = JSON.stringify(cfg()); try { localStorage.setItem('pal_brand_cfg', JSON.stringify(next)); } catch (e) {}
        if (JSON.stringify(cfg()) !== before) { if (pick()) apply(); else if (on) { try { location.reload(); } catch (e) {} } else plan(); }
      }).catch(function () {});
  }
  var timer = 0;
  function plan() { clearTimeout(timer); var left = (cfg().at || AT) - Date.now(); if (left > 0 && left < 2147483000) timer = setTimeout(function () { if (pick()) apply(); }, left + 50); }

  function isMark(el) {
    if (el.closest('.gate-logo-warn') || el.classList.contains('pal-newmark')) return false;
    // 홈 상단 로고: 관리자가 예전 로고 그림을 올려 둔 칸(.mark-img)도 새 로고로 바꿔요 (홈 편집에서 올린 그림은 그대로 보관돼요)
    if (el.classList.contains('mark-img')) return !!(el.parentElement && /(^|\s)(brand|gb-top|ax-brand)(\s|$)/.test(el.parentElement.className));
    var t = (el.textContent || '').trim();
    if (/(^|\s)([a-z]+-)?mark(\s|$)/.test(el.className)) { // mark · ax-mark · brand-mark · mb-mark(내 계정·요금·지원) · au-mark(로그인 팝업)
      if (t === 'P') return true;
      // PALbrowser 처럼 글자 없이 아이콘(svg)만 든 로고 칸
      if (!t && el.children.length === 1 && el.firstElementChild.tagName.toLowerCase() === 'svg' && el.parentElement && /(^|\s)([a-z]+-)?brand(\s|$)/.test(el.parentElement.className)) return true;
    }
    return false;
  }
  function scan(scope) {
    var list = (scope || document).querySelectorAll('[class*="mark"]');
    for (var i = 0; i < list.length; i++) if (isMark(list[i])) list[i].classList.add('pal-newmark');
    var olds = SID && IMGS[SID];
    if (olds) {
      var imgs = (scope || document).querySelectorAll('img');
      for (var j = 0; j < imgs.length; j++) {
        var s = imgs[j].getAttribute('src') || '';
        for (var k = 0; k < olds.length; k++) if (s.slice(-olds[k].length) === olds[k]) { imgs[j].setAttribute('src', '/brand/svc/' + SID + '.svg'); break; }
      }
    }
  }
  function favicon() {
    var head = document.head; if (!head || document.getElementById('pal-new-icon')) return;
    if (head.querySelector('link[rel~="icon"][data-own-icon]')) return; // 서비스가 자기 아이콘을 파비콘으로 쓰는 페이지(예: PAL플레이스)는 그대로 둬요
    var olds = head.querySelectorAll('link[rel~="icon"]');
    for (var i = 0; i < olds.length; i++) { olds[i].rel = 'alternate icon'; }
    var l = document.createElement('link'); l.id = 'pal-new-icon'; l.rel = 'icon'; l.type = 'image/svg+xml'; l.href = SID ? '/brand/svc/' + SID + '.svg?v=20261217' : '/favicon.svg?v=20261217';
    head.insertBefore(l, head.firstChild);
    var at = head.querySelectorAll('link[rel="apple-touch-icon"]'); // 홈 화면 추가용 아이콘도 새 것으로
    for (var j = 0; j < at.length; j++) at[j].href = SID ? '/brand/svc/' + SID + '-180.png' : '/brand/pal-180.png';
  }
  function css() {
    if (document.getElementById('pal-brand-css')) return;
    var l = document.createElement('link'); l.id = 'pal-brand-css'; l.rel = 'stylesheet'; l.href = '/css/pal-brand.css?v=20261218a'; (document.head || root).appendChild(l);
  }
  function apply() {
    if (on) return; on = true;
    root.setAttribute('data-brand', 'new'); if (SID) root.setAttribute('data-svc', SID); css();
    function go() { favicon(); scan(); var t = 0, mo = typeof MutationObserver === 'function' ? new MutationObserver(function () { if (t) return; t = setTimeout(function () { t = 0; scan(); }, 80); }) : null; if (mo && document.body) mo.observe(document.body, { childList: true, subtree: true }); } // 화면이 다시 그려져도(SPA) 계속 새 로고를 유지해요
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
  if (pick()) apply(); else plan();
  refresh();
})();

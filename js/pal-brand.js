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
  var SVC = ['pal_browser', 'pal_monitor', 'pal-canva', 'purpletalk', 'palmail', 'paldrive', 'palmath', 'palscience', 'birye-sikdang', 'doraksil', 'poland-quiz', 'palacademy', 'palparents', 'paledubook', 'edu-palbank', 'korail-lcd', 'dronegame', '3dpill'];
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

/* ---------- 새해 꾸미기 (2027 정미년) ----------
 * 파비콘·홈 화면 아이콘·로고 칸을 새해 아이콘(brand/newyear/)으로 바꾸고, 홈에는 인사 띠와 불꽃놀이를 더해요. 켜져 있는 동안 크리스마스 꾸미기는 쉬어요.
 * 기본: 2027-01-01 ~ 설 연휴 뒤 2027-02-10(한국 시간) 자동. 관리자 > 서비스 관리 > 새해 꾸미기(settings/newyear.mode = auto|on|off).
 * 미리 보기: 주소 뒤에 ?newyear=on 또는 ?newyear=off — 이 탭에서만 */
(function () {
  'use strict';
  if (window.PalNewYear) return;
  var KEY = 'pal_newyear_cfg', FROM = Date.UTC(2026, 11, 31, 15, 0, 0), TO = Date.UTC(2027, 1, 10, 14, 59, 59);
  var root = document.documentElement, shown = false, mo = null, timer = 0;
  var SVC = ['pal_browser', 'pal_monitor', 'pal-canva', 'purpletalk', 'palmail', 'paldrive', 'palmath', 'palscience', 'birye-sikdang', 'doraksil', 'poland-quiz', 'palacademy', 'palparents', 'paledubook', 'edu-palbank', 'korail-lcd', 'dronegame', '3dpill'];
  var SID = ''; for (var i = 0; i < SVC.length; i++) if (location.pathname === '/' + SVC[i] || location.pathname.indexOf('/' + SVC[i] + '/') === 0) SID = SVC[i];
  var HOME = /^\/($|home-classic|mobile|m$|2026|yearend)/.test(location.pathname) && !/^(admin|drive|mail|lagoai)\./.test(location.hostname);
  function mode() { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && (v.mode === 'on' || v.mode === 'off') ? v.mode : 'auto'; } catch (e) { return 'auto'; } }
  function active() {
    var q = ''; try { q = new URLSearchParams(location.search).get('newyear') || ''; if (q) sessionStorage.setItem('pal_newyear_pv', q); q = sessionStorage.getItem('pal_newyear_pv') || ''; } catch (e) {}
    if (q === 'on' || q === 'off') return q === 'on';
    var m = mode(); if (m !== 'auto') return m === 'on';
    var n = Date.now(); return n >= FROM && n <= TO;
  }
  function demote() {
    var ls = document.head ? document.head.querySelectorAll('link[rel~="icon"]:not(#pal-ny-icon)') : [];
    for (var i = 0; i < ls.length; i++) if (ls[i].rel !== 'alternate icon') { ls[i].setAttribute('data-ny-was', ls[i].rel); ls[i].rel = 'alternate icon'; }
  }
  function ribbon() {
    var today = new Date().toDateString();
    try { if (localStorage.getItem('pal_ny_ribbon') === today) return; } catch (e) {}
    var box = document.createElement('div'); box.id = 'pal-ny-ribbon'; box.className = 'pal-ny-ribbon'; box.setAttribute('role', 'status');
    // 붉은 양(정미년) 그림
    box.innerHTML = '<svg viewBox="0 0 68 60" aria-hidden="true"><g fill="#fff"><circle cx="22" cy="28" r="12"/><circle cx="34" cy="22" r="13"/><circle cx="45" cy="30" r="12"/><circle cx="32" cy="36" r="13"/><circle cx="20" cy="37" r="9"/></g><ellipse cx="51" cy="25" rx="10" ry="11" fill="#FFD9B8"/><path d="M46 15c-9-4-11 8-3 9M57 15c9-4 11 8 3 9" fill="none" stroke="#FFD666" stroke-width="3.5" stroke-linecap="round"/><circle cx="48" cy="24" r="1.8" fill="#5A1A2A"/><circle cx="55" cy="24" r="1.8" fill="#5A1A2A"/><path d="M49 30q2.5 2.5 5 0" fill="none" stroke="#5A1A2A" stroke-width="1.5" stroke-linecap="round"/><path d="M24 46v9M40 46v9" stroke="#FFD9B8" stroke-width="4" stroke-linecap="round"/></svg>' +
      '<span><b>2027 정미년 새해 복 많이 받으세요!</b><br>올해도 PAL과 함께 건강하고 즐거운 한 해 되세요.</span><button type="button" aria-label="새해 인사 닫기">×</button>';
    box.querySelector('button').onclick = function () { try { localStorage.setItem('pal_ny_ribbon', today); } catch (e) {} box.remove(); };
    document.body.insertBefore(box, document.body.firstChild);
  }
  function burst() {
    if (document.hidden) return;
    var sky = document.getElementById('pal-ny-sky');
    if (!sky) { sky = document.createElement('div'); sky.id = 'pal-ny-sky'; sky.className = 'pal-ny-sky'; sky.setAttribute('aria-hidden', 'true'); document.body.appendChild(sky); }
    var colors = ['#FFD666', '#FF6B81', '#B9A8FF', '#FF9F43', '#7FE0FF'], color = colors[Math.floor(Math.random() * colors.length)];
    var x = 8 + Math.random() * 84, y = 8 + Math.random() * 42, bits = [];
    for (var i = 0; i < 26; i++) {
      var a = Math.PI * 2 * i / 26, r = 60 + Math.random() * 70, p = document.createElement('i');
      p.style.cssText = 'left:' + x + '%;top:' + y + '%;--c:' + color + ';--x:' + Math.round(Math.cos(a) * r) + 'px;--y:' + Math.round(Math.sin(a) * r) + 'px';
      sky.appendChild(p); bits.push(p);
    }
    setTimeout(function () { bits.forEach(function (p) { p.remove(); }); }, 1900);
  }
  // 처음 1분 동안만 터뜨려요 (계속 움직이면 읽기 불편해서)
  function fireworks() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var n = 0; burst(); setTimeout(burst, 350); setTimeout(burst, 800);
    timer = setInterval(function () { burst(); if (Math.random() < .5) setTimeout(burst, 400); if (++n > 20) clearInterval(timer); }, 3000);
  }
  function on() {
    var head = document.head; if (shown || !head) return; shown = true;
    root.setAttribute('data-newyear', '2027'); root.removeAttribute('data-xmas'); root.removeAttribute('data-xmas-hat');
    var k = document.createElement('link'); k.id = 'pal-ny-css'; k.rel = 'stylesheet'; k.href = '/css/pal-newyear.css?v=20270101'; head.appendChild(k);
    var icon = SID ? '/brand/newyear/svc/' + SID : '/brand/newyear/icon';
    if (SID) { k = document.createElement('style'); k.id = 'pal-ny-svc'; k.textContent = 'html[data-newyear][data-svc] .pal-newmark.pal-newmark{background-image:url("' + icon + '.svg?v=20270101")!important}'; head.appendChild(k); }
    if (!head.querySelector('link[rel~="icon"][data-own-icon]')) {
      demote(); var l = document.createElement('link'); l.id = 'pal-ny-icon'; l.rel = 'icon'; l.type = 'image/svg+xml'; l.href = icon + '.svg?v=20270101'; head.insertBefore(l, head.firstChild);
      if (typeof MutationObserver === 'function') { mo = new MutationObserver(demote); mo.observe(head, { childList: true }); }
      var at = head.querySelectorAll('link[rel="apple-touch-icon"]'); for (var j = 0; j < at.length; j++) at[j].href = icon + '-180.png?v=20270101';
    }
    if (HOME && document.body) { ribbon(); fireworks(); }
  }
  function off() {
    if (!shown) return; shown = false;
    if (mo) { mo.disconnect(); mo = null; } clearInterval(timer);
    var was = document.querySelectorAll('link[data-ny-was]'); for (var w = 0; w < was.length; w++) { was[w].rel = was[w].getAttribute('data-ny-was'); was[w].removeAttribute('data-ny-was'); }
    root.removeAttribute('data-newyear');
    ['pal-ny-css', 'pal-ny-svc', 'pal-ny-icon', 'pal-ny-ribbon', 'pal-ny-sky'].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove(); });
  }
  function run() { if (active()) on(); else off(); if (window.PalXmas) window.PalXmas.refresh(); }
  window.PalNewYear = { active: active, refresh: run };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  try {
    fetch('https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/newyear.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) { var before = mode(); try { localStorage.setItem(KEY, JSON.stringify(v || null)); } catch (e) {} if (mode() !== before) run(); })
      .catch(function () {});
  } catch (e) {}
})();

/* ---------- 크리스마스 꾸미기 ----------
 * 파비콘(탭 아이콘)·홈 화면 아이콘을 크리스마스 시안(brand/xmas/a~d.svg)으로 바꾸고, 로고 칸에 산타 모자를 얹고, (켰다면) 눈을 내려요.
 * 기본: 2026-12-22 ~ 2027-01-31(한국 시간) 자동, 시안은 날마다 a~h 를 돌려가며. 관리자 > 사이트 관리 > 크리스마스(settings/xmas)에서 시안·기간·켜기/끄기를 바꿔요.
 * 미리 보기: 주소 뒤에 ?xmas=a~h (켜기) 또는 ?xmas=off — 이 탭에서만 */
(function () {
  'use strict';
  if (window.__palXmas) return; window.__palXmas = true;
  var KEY = 'pal_xmas_cfg', FROM = Date.UTC(2026, 11, 21, 15, 0, 0), TO = Date.UTC(2027, 0, 31, 14, 59, 59);
  var root = document.documentElement, shown = '';
  var num = function (v) { v = Number(v); return v > 0 && isFinite(v) ? v : 0; };
  function norm(v) { v = v && typeof v === 'object' ? v : {}; return { mode: v.mode === 'on' || v.mode === 'off' ? v.mode : 'auto', variant: /^[a-hr]$/.test(v.variant) ? v.variant : 'r', from: num(v.from) || FROM, to: num(v.to) || TO, snow: v.snow === true, hat: v.hat !== false }; }
  function cfg() { var c = null; try { c = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {} return norm(c); }
  function preview() {
    var q = ''; try { q = new URLSearchParams(location.search).get('xmas') || ''; if (q) sessionStorage.setItem('pal_xmas_pv', q); q = sessionStorage.getItem('pal_xmas_pv') || ''; } catch (e) {}
    return q;
  }
  function state() {
    var c = cfg(), pv = preview();
    if (window.PalNewYear && window.PalNewYear.active()) return null; // 새해 꾸미기가 켜져 있으면 쉬어요
    if (pv === 'off') return null;
    if (/^[a-h]$/.test(pv)) { c.variant = pv; return c; }
    if (c.mode === 'off') return null;
    if (c.mode === 'on') return c;
    var n = Date.now(); return n >= c.from && n <= c.to ? c : null;
  }
  var mo = null;
  // 다른 스크립트가 나중에 넣는 일반 파비콘 링크는 '보조 아이콘'으로 내려서, 크리스마스 아이콘이 우선되게 해요
  function demote() {
    var ls = document.head ? document.head.querySelectorAll('link[rel~="icon"]:not(#pal-xmas-icon)') : [];
    for (var i = 0; i < ls.length; i++) { if (ls[i].rel === 'icon' || /(^|\s)icon(\s|$)/.test(ls[i].rel)) { ls[i].setAttribute('data-xmas-was', ls[i].rel); ls[i].rel = 'alternate icon'; } }
  }
  function off() {
    if (mo) { mo.disconnect(); mo = null; }
    var was = document.querySelectorAll('link[data-xmas-was]'); for (var w = 0; w < was.length; w++) { was[w].rel = was[w].getAttribute('data-xmas-was'); was[w].removeAttribute('data-xmas-was'); }
    root.removeAttribute('data-xmas'); root.removeAttribute('data-xmas-hat');
    var l = document.getElementById('pal-xmas-icon'); if (l) l.remove();
    var s = document.getElementById('pal-snow'); if (s) s.remove();
    shown = '';
  }
  // 'r' = 날마다 다른 시안(a~h 를 한국 날짜 순서로 돌려요)
  function pickVariant(v) { return v === 'r' ? 'abcdefgh'.charAt(Math.floor((Date.now() + 9 * 3600000) / 86400000) % 8) : v; }
  function on(c) {
    var head = document.head; if (!head) return;
    c = { mode: c.mode, variant: pickVariant(c.variant), from: c.from, to: c.to, snow: c.snow, hat: c.hat };
    var sig = [c.variant, c.hat, c.snow].join();
    if (shown === sig) return; off(); shown = sig;
    root.setAttribute('data-xmas', c.variant); if (c.hat) root.setAttribute('data-xmas-hat', '');
    if (!document.getElementById('pal-xmas-css')) { var k = document.createElement('link'); k.id = 'pal-xmas-css'; k.rel = 'stylesheet'; k.href = '/css/pal-xmas.css?v=20261228a'; head.appendChild(k); }
    if (!head.querySelector('link[rel~="icon"][data-own-icon]')) { // 서비스가 자기 아이콘을 쓰는 페이지(PAL플레이스)는 그대로 둬요
      demote(); var l = document.createElement('link'); l.id = 'pal-xmas-icon'; l.rel = 'icon'; l.type = 'image/svg+xml'; l.href = '/brand/xmas/' + c.variant + '.svg?v=20261222a'; head.insertBefore(l, head.firstChild);
      if (typeof MutationObserver === 'function') { mo = new MutationObserver(function () { demote(); }); mo.observe(head, { childList: true }); }
      var at = head.querySelectorAll('link[rel="apple-touch-icon"]'); for (var j = 0; j < at.length; j++) at[j].href = '/brand/xmas/' + c.variant + '-180.png?v=20261222a';
    }
    if (c.snow && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      var box = document.createElement('div'); box.id = 'pal-snow'; box.className = 'pal-snow'; box.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 28; i++) { var f = document.createElement('i'); f.style.cssText = 'left:' + (Math.random() * 100).toFixed(1) + '%;--s:' + (3 + Math.random() * 5).toFixed(1) + 'px;--o:' + (.5 + Math.random() * .45).toFixed(2) + ';--d:' + (9 + Math.random() * 10).toFixed(1) + 's;--w:-' + (Math.random() * 14).toFixed(1) + 's;--x:' + (Math.round(Math.random() * 80) - 40) + 'px'; box.appendChild(f); }
      (document.body || root).appendChild(box);
    }
  }
  function run() { var c = state(); if (c) on(c); else if (shown) off(); }
  function go() { run(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  // 최신 설정을 받아 와요 (받아 오지 못하면 저장해 둔 값·기본값으로)
  try {
    fetch('https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/xmas.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) { var before = JSON.stringify(cfg()); try { localStorage.setItem(KEY, JSON.stringify(v || null)); } catch (e) {} if (JSON.stringify(cfg()) !== before) run(); })
      .catch(function () {});
  } catch (e) {}
  window.PalXmas = { state: state, refresh: run };
})();

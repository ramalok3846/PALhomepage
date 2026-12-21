// PAL 소개 첫 화면 · 이용약관/개인정보/환불 페이지 공용 껍데기
//  - 위쪽 메뉴(서비스·이용 규칙 드롭다운), 폰 아래 바로가기 독(dock)과 시트를 한 곳의 목록에서 만들어요.
//  - 서비스 목록은 저장소에 실제로 있는 사이트 주소(config/site.json 의 pages·slashDirs·proxies)로 바로 연결돼요.
//  - 이모지는 쓰지 않고 SVG·서비스 아이콘 파일만 써요.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // ── 아이콘 (SVG 선 아이콘) ──
  var P = {
    home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    arrow: '<path d="M9 6l6 6-6 6"/>'
  };
  function svg(n, cls) { return '<svg class="' + (cls || 'ldi') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || (window.PalLanding && window.PalLanding.ICONS[n]) || '') + '</svg>'; }

  // ── 서비스 목록: 저장소의 실제 사이트로 연결 (아이콘은 /brand/svc, 없으면 SVG) ──
  var SERVICES = [
    { n: '빨드 AI', d: '궁금한 것을 대화로 물어보기', h: '/bbald_ai', img: '/css/bbald-icon.png' },
    { n: 'PALMath', d: '초·중·고 맞춤 수학 학습', h: '/palmath/', img: '/brand/svc/palmath.svg' },
    { n: '폴란드 퀴즈', d: '폴란드 상식 퀴즈', h: '/poland-quiz', img: '/brand/svc/poland-quiz.svg' },
    { n: 'PAL Canva', d: '프레젠테이션 편집기', h: '/pal-canva', img: '/brand/svc/pal-canva.svg' },
    { n: 'PAL 브라우저', d: '가볍고 빠른 전용 브라우저', h: '/pal_browser', ic: 'globe' },
    { n: 'putreceipt', d: '영수증 모아 보기', h: '/putreceipt', ic: 'receipt' },
    { n: 'PALmonitor', d: '다운로드 센터', h: '/pal_monitor', img: '/brand/svc/pal_monitor.svg' }
  ];
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function icon(it) { return it.img ? '<img class="ic-img" src="' + it.img + '" alt="" width="40" height="40" decoding="async">' : '<span class="ic-box">' + svg(it.ic) + '</span>'; }
  var path = location.pathname.replace(/\/+$/, '') || '/';
  function cur(it) { return path === it.h.replace(/\/+$/, '') ? ' aria-current="page"' : ''; }
  function row(it) { return '<a href="' + it.h + '"' + cur(it) + '>' + icon(it) + '<span class="tx"><b>' + esc(it.n) + '</b><small>' + esc(it.d) + '</small></span></a>'; }
  function dd(label, items, more) { return '<div class="ld-dd"><button type="button" aria-haspopup="true" aria-expanded="false">' + label + '</button><div class="ld-menu">' + items.map(row).join('') + (more || '') + '</div></div>'; }
  var ALL = '<a class="ld-all" href="/services"><span>전체 서비스 보기</span>' + svg('arrow') + '</a>';

  // ── 위쪽 메뉴 (관리자에서 바꾼 값이 있으면 그걸 써요) ──
  var nav = $('[data-ld-nav]'), CFG = null;
  function svcList() {
    var l = CFG && CFG.nav && CFG.nav.services;
    if (l && l.length) return l.map(function (x) { return { n: x.name, d: x.desc || '', h: x.url, ic: 'globe' }; });
    // 기본 목록 + 연결된 서비스(js/connected-services.js)에서 빠진 주소를 자동으로 덧붙여요 (새 서비스 주소가 생기면 메뉴에도 나와요)
    var have = {}, out = SERVICES.slice();
    out.forEach(function (x) { have[x.h.replace(/\/+$/, '').toLowerCase()] = 1; });
    (window.PalConnected || []).forEach(function (c) { if (!c || !c.url || !c.name || c.id === 'test') return; var k = c.url.replace(/\/+$/, '').toLowerCase(); if (have[k]) return; have[k] = 1; out.push({ n: c.name, d: c.desc || '', h: c.url, img: c.image || '', ic: 'globe' }); });
    return out;
  }
  function buildNav() {
    if (!nav) return;
    var n = (CFG && CFG.nav) || {};
    var about = n.aboutUrl != null ? n.aboutUrl : (nav.getAttribute('data-about') || '#about');
    var aboutLabel = n.aboutLabel != null ? n.aboutLabel : (nav.getAttribute('data-about-label') || 'PAL 소개');
    var newsUrl = n.newsUrl || '/notice', newsLabel = n.newsLabel != null ? n.newsLabel : '소식';
    var html = '';
    if (aboutLabel) html += '<a href="' + esc(about) + '">' + esc(aboutLabel) + '</a>';
    if (n.servicesLabel !== '') html += dd(esc(n.servicesLabel || '서비스'), svcList(), ALL);
    if (newsLabel) html += '<a href="' + esc(newsUrl) + '"' + (path === newsUrl ? ' aria-current="page"' : '') + '>' + esc(newsLabel) + '</a>';
    (n.links || []).forEach(function (l) { var u = window.PalLanding ? window.PalLanding.safeUrl(l.url) : ''; if (l.label && u) html += '<a href="' + esc(u) + '"' + (path === u ? ' aria-current="page"' : '') + '>' + esc(l.label) + '</a>'; });
    nav.innerHTML = html;
    bindDD();
  }

  buildNav();

  // ── 폰 아래 독 + 시트 ──
  var tabNow = document.body.getAttribute('data-ld-tab') || 'home', homeHref = document.body.getAttribute('data-ld-home') || '#top';
  function tab(id, label, ic, attrs) {
    var on = tabNow === id ? ' class="on" aria-current="page"' : '';
    var inner = svg(ic) + '<span>' + label + '</span>';
    return attrs.href ? '<a href="' + attrs.href + '"' + on + '>' + inner + '</a>' : '<button type="button" id="' + attrs.id + '"' + on + '>' + inner + '</button>';
  }
  var dock = document.createElement('nav');
  dock.className = 'ld-dock'; dock.setAttribute('aria-label', '하단 바로가기');
  dock.innerHTML = tab('home', '홈', 'home', { href: homeHref }) + tab('svc', '서비스', 'grid', { href: '/services' }) + tab('news', '소식', 'bell', { href: '/notice' }) + tab('me', '마이', 'user', { href: '/account' });
  document.body.appendChild(dock);
  function buildDock() {
    var d = CFG && CFG.dock;
    if (!d || !d.on || !d.items.length) return;
    dock.innerHTML = d.items.map(function (it) {
      var u = window.PalLanding.safeUrl(it.url) || '/', on = path === (u.replace(/\/+$/, '') || '/') || (u === '#top' && path === '/');
      return '<a href="' + esc(u) + '"' + (on ? ' class="on" aria-current="page"' : '') + '>' + svg(it.icon) + '<span>' + esc(it.label) + '</span></a>';
    }).join('');
  }

  // 표는 폰에서 옆으로 잘리지 않게 칸마다 제목을 달아 쌓아 보여요 (본문이 나중에 바뀌어도 다시 달아요)
  function labelTables() {
    all('.lg-table').forEach(function (t) {
      var heads = all('thead th', t).map(function (th) { return th.textContent.trim(); });
      all('tbody tr', t).forEach(function (tr) { all('td', tr).forEach(function (td, i) { if (heads[i] && td.getAttribute('data-label') !== heads[i]) td.setAttribute('data-label', heads[i]); }); });
    });
  }
  labelTables();
  var lc = $('.lg-card');
  if (lc && window.MutationObserver) new MutationObserver(labelTables).observe(lc, { childList: true, subtree: true });

  // ── 컴퓨터: 위쪽 드롭다운 ──
  function closeDD() { all('.ld-dd').forEach(function (x) { x.classList.remove('open'); $('button', x).setAttribute('aria-expanded', 'false'); }); }
  function bindDD() {
    all('.ld-dd > button').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var d = b.parentNode, was = d.classList.contains('open');
        closeDD();
        if (!was) { d.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
      });
    });
  }
  document.addEventListener('click', closeDD);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeDD(); } });

  // ── 맨 위 공지 배너 (닫으면 이 탭에서는 다시 안 떠요) ──
  function initBanner() {
    var bn = $('.banner[data-bk]');
    if (!bn) return;
    var bk = bn.getAttribute('data-bk');
    try { if (sessionStorage.getItem(bk)) bn.remove(); } catch (e) {}
    var bx = $('.banner-x', bn);
    if (bx) bx.addEventListener('click', function () { try { sessionStorage.setItem(bk, '1'); } catch (e) {} bn.remove(); });
  }
  initBanner();

  // ── 내려가며 나타나기 ──
  function initReveal() {
    var items = all('.rv:not(.in)');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: 0.15 });
      items.forEach(function (el) { io.observe(el); });
    } else items.forEach(function (el) { el.classList.add('in'); });
  }
  initReveal();

  // ── 관리자 '사이트 설정'에서 편집한 첫 화면 (settings/home/landing) ──
  // 값이 없거나 꺼져 있으면 HTML 에 들어 있는 기본 화면을 그대로 둬요.
  function applyLanding(raw) {
    if (!window.PalLanding || !raw || typeof raw !== 'object') return;
    var c = window.PalLanding.normalize(raw);
    if (!c.on) return;
    CFG = c;
    var st = $('#ld-style');
    if (!st) { st = document.createElement('style'); st.id = 'ld-style'; document.head.appendChild(st); }
    st.textContent = window.PalLanding.styleCss(c);
    var ob = $('.banner'); if (ob) ob.remove();
    var bh = window.PalLanding.bannerHtml(c);
    var top = $('header.top');
    if (bh && top) top.insertAdjacentHTML('beforebegin', bh);
    var m = $('main'); if (m) m.innerHTML = window.PalLanding.mainHtml(c);
    var f = $('footer.ld-foot'), fh = window.PalLanding.footerHtml(c);
    if (f) f.outerHTML = fh; else if (fh) document.body.insertAdjacentHTML('beforeend', fh);
    var bn = $('.brand'); if (bn) { var mk = $('.mark', bn), nm = $('.brand-name', bn); if (mk) { if (c.brand.logo) mk.innerHTML = '<img src="' + esc(c.brand.logo) + '" alt="" style="width:100%;height:100%;object-fit:contain;border-radius:inherit">'; else mk.textContent = c.brand.mark; } if (nm) nm.textContent = c.brand.name; }
    buildNav(); buildDock(); initBanner(); initReveal();
    var y = String(new Date().getFullYear()); all('.yr').forEach(function (el) { el.textContent = y; });
    document.body.classList.add('ld-custom');
  }
  window.PalLd = { apply: applyLanding };

  // ── 예전처럼 '고객상담' 버튼 (관리자 '상담 창' 설정을 따라가요) ──
  var HOME_DB = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/home.json';
  function loadJs(src, cb) { var e = document.createElement('script'); e.src = src; e.onload = cb; e.onerror = cb; document.head.appendChild(e); }
  function getJson(u) { return fetch(u, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function mountPromo(d) {
    var old = $('.ld-promo'); if (old) old.remove();
    var m = $('main'); if (!m || !document.body.hasAttribute('data-ld-lp')) return;
    var box = document.createElement('div'); box.className = 'ld-promo';
    var ok = false; try { ok = window.PalHome.promo(d, box); } catch (e) {}
    if (!ok) return;
    var pos = (d.promo && d.promo.position) || 'top', hs = $('.ld-hero', m);
    if (pos === 'bottom') m.appendChild(box); else if (pos === 'middle' && hs) hs.after(box); else m.insertBefore(box, m.firstChild);
  }
  function mountConsult(d, isLive) {
    if (!d || !window.PalHome) return;
    if (isLive) mountPromo(d);
    try { window.PalHome.sync(d); } catch (e) {}
    var old = $('.consult'); if (old) old.remove();
    var cb = null; try { cb = window.PalHome.consultButton(d); } catch (e) {}
    if (cb) document.body.appendChild(cb);
    try { document.dispatchEvent(new Event('pal-home-mounted')); } catch (e) {}
  }
  function initConsult() {
    if (document.body.hasAttribute('data-ld-noconsult')) return;
    var steps = [];
    if (!window.PalConnected) steps.push('/js/connected-services.js?v=20261216a');
    if (!window.PalHome) steps.push('/js/home-render.js?v=20261219a');
    if (!window.PalHomeExtras) steps.push('/js/home-extras.js?v=20261129a');
    (function next() {
      var u = steps.shift();
      if (u) return loadJs(u, next);
      var live = false;
      getJson('/js/home-default.json').then(function (d) { if (!live) mountConsult(d); });
      getJson(HOME_DB).then(function (d) { if (d && typeof d === 'object') { live = true; mountConsult(d, true); } });
    })();
  }
  if (document.readyState === 'complete') initConsult(); else window.addEventListener('load', initConsult);

  if (document.body.hasAttribute('data-ld-lp')) {
    var LP = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/home/landing.json';
    var go = function () { getJson(LP).then(applyLanding); };
    if (window.PalLanding) go(); else loadJs('/js/landing-render.js?v=20261222d', go);
  }

  try { var fs = Number(localStorage.getItem('pal_fs')); if (fs >= 85 && fs <= 130) document.documentElement.style.fontSize = fs + '%'; } catch (e) {}
  try { if (localStorage.getItem('pal_motion') === 'off') document.documentElement.classList.add('pal-calm'); } catch (e) {}

  var y = String(new Date().getFullYear());
  all('.yr').forEach(function (el) { el.textContent = y; });
})();

/* PAL 자체 홍보(하우스 광고) — PAL 서비스끼리 서로 알려 주는 광고예요. (외부 광고·추적 없음)
 *  ※ AdSense 광고는 js/pal-ads.js(관리자 > 광고)가 따로 맡아요. 이 파일은 설정 키 settings/promo 를 써서 서로 섞이지 않아요.
 *  · 홈: 상단 배너(여러 개 돌아가며) + 소개 영상    · 서비스: 하단 작은 슬롯 + 전체화면(건너뛰기 가능, 6시간에 한 번)
 * 불러오는 곳: js/pal-analytics.js 가 홈·서비스 페이지에서만 이 파일을 불러와요. (서비스 폴더마다 따로 넣을 필요 없어요)
 * 켜기/끄기·횟수: 관리자 > 광고 > "PAL 자체 홍보" (settings/promo). 만 14세 미만 회원에게는 AdSense 와 같은 규칙(settings/ads.hideMinor)으로 숨겨요. 설정을 못 읽으면 기본값으로 동작해요.
 * 가볍게: 화면이 다 뜬 뒤에 불러오고, 그림은 SVG, 움직임은 화면에 보일 때만 돌아가요. 영상은 누를 때만 받아요.
 * 끄기: 페이지에서 window.PAL_NO_ADS 또는 PAL_NO_PROMO = true 를 먼저 지정하면 아무것도 하지 않아요.
 */
(function (root) {
  'use strict';
  var V = '20261209c';
  var DB = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';

  // ---------- 광고 소재 (그림은 모두 직접 그린 SVG) ----------
  var ART = {
    monitor: '<rect class="fl" x="34" y="20" width="172" height="94" rx="8"/><rect class="st" x="34" y="20" width="172" height="94" rx="8"/><path class="st" d="M110 114v14M90 130h40"/><rect class="fl2" x="48" y="90" width="18" height="16" rx="2"/><rect class="fl2" x="72" y="82" width="18" height="24" rx="2"/><rect class="fl2" x="96" y="94" width="18" height="12" rx="2"/><polyline class="sa an draw" points="48,86 76,66 100,76 130,44 156,56 192,32"/><circle class="fa an pls" cx="192" cy="32" r="4"/>',
    browser: '<rect class="fl" x="22" y="18" width="196" height="114" rx="10"/><rect class="st" x="22" y="18" width="196" height="114" rx="10"/><path class="st" d="M22 38h196"/><circle class="fa" cx="35" cy="28" r="3"/><circle class="fw" cx="45" cy="28" r="3" opacity=".5"/><circle class="fw" cx="55" cy="28" r="3" opacity=".5"/><rect class="fl2" x="70" y="23" width="96" height="10" rx="5"/><rect class="fw" x="34" y="50" width="88" height="6" rx="3" opacity=".25"/><rect class="fw" x="34" y="64" width="74" height="6" rx="3" opacity=".25"/><rect class="fw" x="34" y="78" width="82" height="6" rx="3" opacity=".25"/><rect class="fw" x="34" y="92" width="58" height="6" rx="3" opacity=".25"/><rect class="fl2" x="136" y="46" width="72" height="76" rx="8"/><rect class="fa an pop" x="143" y="54" width="46" height="15" rx="7.5"/><rect class="fw an pop d1" x="153" y="76" width="48" height="15" rx="7.5" opacity=".92"/><rect class="fa an pop d2" x="143" y="98" width="34" height="15" rx="7.5"/><path class="sa an pls" d="M196 56v6M193 59h6" stroke-width="2"/>',
    design: '<rect class="fl2" x="38" y="24" width="164" height="100" rx="8"/><rect class="st" x="38" y="24" width="164" height="100" rx="8"/><circle class="fa an flt" cx="84" cy="72" r="20"/><rect class="fw an flt d1" x="116" y="48" width="44" height="44" rx="8" opacity=".92"/><path class="sa an flt d2" d="M172 104l16-28 16 28z" transform="translate(-6 0)"/><g class="an slx d1"><path class="fw" d="M146 84l0 18 5-5 4 9 4-2-4-9 7 0z" stroke="#1E1B3A" stroke-width="1.5" stroke-linejoin="round"/></g>',
    math: '<rect class="fl2 an pop" x="34" y="22" width="56" height="56" rx="12"/><rect class="fl2 an pop d1" x="98" y="22" width="56" height="56" rx="12"/><rect class="fl2 an pop d2" x="34" y="86" width="56" height="56" rx="12" transform="translate(0 -4)"/><rect class="fl2 an pop d3" x="98" y="86" width="56" height="56" rx="12" transform="translate(0 -4)"/><text x="62" y="62" font-size="38" text-anchor="middle">+</text><text x="126" y="62" font-size="38" text-anchor="middle">&#8722;</text><text x="62" y="122" font-size="38" text-anchor="middle">&#215;</text><text x="126" y="122" font-size="38" text-anchor="middle">&#247;</text><rect class="fa an pls" x="170" y="58" width="44" height="34" rx="10"/><text x="192" y="83" font-size="26" text-anchor="middle" style="fill:#1E1B3A">=</text>',
    plate: '<circle class="fl2" cx="120" cy="76" r="56"/><circle class="st" cx="120" cy="76" r="56"/><circle class="fl" cx="120" cy="76" r="40"/><text x="120" y="56" font-size="14" text-anchor="middle">3 : 2</text><rect class="fa an bar" x="76" y="66" width="88" height="12" rx="6"/><rect class="fw an bar d1" x="76" y="88" width="58" height="12" rx="6" opacity=".9"/>',
    chat: '<rect class="fl2 an pop" x="28" y="24" width="112" height="28" rx="14"/><rect class="fa an pop d1" x="100" y="62" width="112" height="28" rx="14"/><rect class="fl2 an pop d2" x="28" y="100" width="72" height="28" rx="14"/><circle class="fw an pls d2" cx="48" cy="114" r="3.5"/><circle class="fw an pls d3" cx="64" cy="114" r="3.5"/><circle class="fw an pls" cx="80" cy="114" r="3.5"/>',
    quiz: '<rect class="fl2" x="44" y="16" width="152" height="118" rx="10"/><rect class="st" x="44" y="16" width="152" height="118" rx="10"/><rect x="60" y="30" width="40" height="12" rx="2" fill="#F4F6FF"/><rect x="60" y="42" width="40" height="12" rx="2" fill="#E5485D"/><rect class="fl" x="60" y="66" width="120" height="16" rx="8"/><rect class="fl an pop" x="60" y="88" width="120" height="16" rx="8" style="fill:#2A4FB0"/><rect class="fl" x="60" y="110" width="120" height="16" rx="8"/><path class="sa an draw d1" d="M160 96l5 5 10-11"/>',
    shield: '<path class="fl2" d="M120 20l52 19v40c0 28-22 45-52 55-30-10-52-27-52-55V39z"/><path class="st" d="M120 20l52 19v40c0 28-22 45-52 55-30-10-52-27-52-55V39z"/><path class="sa an draw" d="M98 76l16 16 28-32" style="stroke:#fff"/><circle class="fa an pls" cx="188" cy="34" r="4"/><circle class="fa an pls d2" cx="54" cy="104" r="3"/>'
  };
  var CR = [
    { id: 'monitor', app: 'pal_monitor', a: '#7B6CDA', art: 'monitor', tag: 'PAL 모니터', title: 'PAL 모니터 받아 가세요', sub: 'PAL 다운로드 센터에서 설치 파일을 받아요', cta: '다운로드', href: '/pal_monitor' },
    { id: 'browser', app: 'pal_browser', a: '#5B8CFF', art: 'browser', tag: 'PALbrowser', title: 'AI가 옆에서 돕는 브라우저', sub: '요약·번역·자동 디버깅 · Windows와 Android', cta: '자세히 보기', href: '/pal_browser' },
    { id: 'design', app: 'pal-canva', a: '#8B6BFF', art: 'design', tag: 'PAL Design', title: '누구나 쉽게 만드는 디자인', sub: '발표 자료와 디자인을 바로 만들어 보세요', cta: '만들어 보기', href: '/pal-canva' },
    { id: 'palmath', app: 'palmath', a: '#19B07D', art: 'math', tag: 'PALMath', title: '내 수준에 맞는 수학 학습', sub: '초·중·고 전 단원 개념·문제·시험지 인쇄까지', cta: '시작하기', href: '/palmath/' },
    { id: 'birye', app: 'birye-sikdang', a: '#F59E0B', art: 'plate', tag: 'PAL 비례식당', title: '비율로 만드는 맛있는 하루', sub: '직접 계량하고 계산하며 작은 식당을 키워요', cta: '입장하기', href: '/birye-sikdang/' },
    { id: 'talk', app: 'purpletalk', a: '#9A6BFF', art: 'chat', tag: 'PAL PurpleTalk', title: 'PAL 계정으로 쓰는 메신저', sub: '그룹채팅·오픈채팅·음성·영상 통화까지', cta: '대화하기', href: '/purpletalk/' },
    { id: 'quiz', app: 'poland-quiz', a: '#E5485D', art: 'quiz', tag: '폴란드 퀴즈', title: '폴란드, 얼마나 알고 있나요?', sub: '세계박람회 폴란드 퀴즈에 도전해 보세요', cta: '풀어 보기', href: '/poland-quiz/' },
    { id: 'account', app: '', a: '#7B6CDA', art: 'shield', tag: 'PAL 통합 계정', title: '가입 한 번으로 모든 서비스에서', sub: 'PAL 통합 계정 하나로 편하게 이어서 써요', cta: '가입하기', href: '/signup' }
  ];
  var IC = {
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>'
  };
  function artSvg(c) { return '<svg viewBox="0 0 240 150" aria-hidden="true" focusable="false">' + ART[c.art] + '</svg>'; }

  if (root.__PAL_PROMO_TEST) { root.PalPromoData = { list: CR, svg: artSvg, V: V }; return; }
  if (root.PAL_NO_ADS || root.PAL_NO_PROMO || root.__palPromo) return;
  if (root.top !== root) return; // 다른 페이지 안(iframe)에서는 띄우지 않아요
  root.__palPromo = true;

  // ---------- 어디서 띄울지 ----------
  var host = location.hostname.toLowerCase();
  var path = location.pathname.replace(/\/index\.html$/, '/') || '/';
  var first = path.split('/')[1] || '';
  if (/^admin\./.test(host) || root.PAL_ADMIN || /^(admin|console|pal-console)$/.test(first)) return;
  var isHome = path === '/';
  var FULL_APPS = { pal_monitor: 1, 'poland-quiz': 1, doraksil: 1, 'birye-sikdang': 1, palmath: 1 }; // 메신저·편집기처럼 작업 중인 앱은 전체화면·슬롯에서 뺐어요
  var isSvc = !!FULL_APPS[first];
  if (!isHome && !isSvc) return;

  var DEF = { hideMinor: true, enabled: true, home: true, video: true, videoAuto: true, slot: true, full: true, fullHours: 6, skipSec: 5, videoPos: 'afterBanner' };
  function clampCfg(c) {
    var o = {}; for (var k in DEF) o[k] = DEF[k];
    if (c && typeof c === 'object') {
      ['enabled', 'home', 'video', 'videoAuto', 'slot', 'full', 'hideMinor'].forEach(function (k) { if (c[k] === false) o[k] = false; });
      var h = Number(c.fullHours); if (h >= 1 && h <= 168) o.fullHours = Math.floor(h);
      var s = Number(c.skipSec); if (s >= 0 && s <= 15) o.skipSec = Math.floor(s);
      if (c.videoPos === 'top' || c.videoPos === 'afterHero' || c.videoPos === 'bottom') o.videoPos = c.videoPos;
    }
    return o;
  }
  function loadCfg() {
    try { var c = JSON.parse(sessionStorage.getItem('pal_promo_cfg') || 'null'); if (c && Date.now() - c.t < 600000) return Promise.resolve(clampCfg(c.v)); } catch (e) {}
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 2500) : 0;
    var opt = { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined };
    var get = function (p) { return fetch(DB + '/settings/' + p + '.json', opt).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    return Promise.all([get('promo'), get('ads/hideMinor')]) // hideMinor 는 관리자 > 광고 의 "만 14세 미만 숨기기" 와 같은 값이에요
      .then(function (r) { var v = r[0] && typeof r[0] === 'object' ? r[0] : {}; if (r[1] === false) v.hideMinor = false; try { sessionStorage.setItem('pal_promo_cfg', JSON.stringify({ t: Date.now(), v: v })); } catch (e) {} return clampCfg(v); })
      .then(function (c) { clearTimeout(timer); return c; });
  }


  // ---------- 만 14세 미만 회원에게는 숨겨요 (AdSense 광고 js/pal-ads.js 와 같은 규칙: minors/{uid} 생년월일 또는 가입 때 아동 기록) ----------
  var minor = false;
  function ageOf(birth) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birth || '')); if (!m) return null;
    var k = new Date(Date.now() + 9 * 3600e3), age = k.getUTCFullYear() - Number(m[1]);
    if (k.getUTCMonth() + 1 < Number(m[2]) || (k.getUTCMonth() + 1 === Number(m[2]) && k.getUTCDate() < Number(m[3]))) age--;
    return age;
  }
  function checkMinor(user) {
    var key = 'pal_promo_minor_' + user.uid, c = null;
    try { c = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (e) {}
    if (c && Date.now() - c.t < 600000) return Promise.resolve(!!c.m);
    return user.getIdToken().then(function (tk) {
      var q = '.json?auth=' + encodeURIComponent(tk);
      return fetch(DB + '/minors/' + encodeURIComponent(user.uid) + q, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (v) {
        if (v && typeof v === 'object') { var a = ageOf(v.birth); return a == null || a < 14; }
        return fetch(DB + '/users/' + encodeURIComponent(user.uid) + '/consent/minor' + q, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (f) { return f === true; });
      });
    }).then(function (m) { try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), m: m })); } catch (e) {} return m; }).catch(function () { return false; });
  }
  function clearPromo() {
    var a = document.querySelectorAll('.pa'); for (var i = 0; i < a.length; i++) a[i].remove();
    document.documentElement.style.overflow = '';
  }
  function watchAge(on, ready) { // 로그인 상태를 지켜봐요. 4초 안에 확인이 안 되면 로그인 안 한 것으로 보고 진행해요(나중에 아동으로 확인되면 그때 치워요)
    if (!on) { ready(); return; }
    var tries = 0, called = false;
    setTimeout(function () { if (!called) { called = true; ready(); } }, 4000);
    (function wait() {
      if (root.palAuth && root.palAuth.onAuthStateChanged) {
        root.palAuth.onAuthStateChanged(function (u) {
          if (!u) { minor = false; if (!called) { called = true; ready(); } return; }
          checkMinor(u).then(function (m) { minor = m; if (m) clearPromo(); if (!called) { called = true; if (!m) ready(); } });
        });
        return;
      }
      if (++tries > 40) { if (!called) { called = true; ready(); } return; }
      setTimeout(wait, 100);
    })();
  }

  // ---------- 도우미 ----------
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function sess(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) {} return null; }
  function track(id) { try { if (root.PalAnalytics) root.PalAnalytics.event('promo-click-' + id); } catch (e) {} }
  function others() { return CR.filter(function (c) { return c.app !== first && !(c.id === 'account' && !!(root.palAuth && root.palAuth.currentUser && root.palAuth.currentUser())); }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function art(c) { var d = el('span', 'pa-art'); d.style.setProperty('--a', c.a); d.innerHTML = artSvg(c); return d; }
  function link(c, cls) { var a = el('a', cls); a.href = c.href; a.addEventListener('click', function () { track(c.id); }); return a; }
  function live(node) { // 화면에 보일 때만 그림이 움직여요
    var arts = node.querySelectorAll('.pa-art');
    function set(on) { for (var i = 0; i < arts.length; i++) arts[i].classList.toggle('pa-live', on); }
    if (!('IntersectionObserver' in root)) { set(true); return function () {}; }
    var io = new IntersectionObserver(function (es) { set(es[0].isIntersecting && document.visibilityState !== 'hidden'); }, { threshold: 0.05 });
    io.observe(node);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') set(false); });
    return function () { io.disconnect(); };
  }
  function tag(c) { var t = el('span', 'pa-tag'); t.appendChild(el('b', null, '광고')); t.appendChild(document.createTextNode(c.tag)); return t; }
  function cssReady(cb) {
    if (document.getElementById('pal-promo-css')) return cb();
    var l = document.createElement('link'); l.id = 'pal-promo-css'; l.rel = 'stylesheet'; l.href = '/css/pal-promo.css?v=' + V;
    var done = false, f = function () { if (!done) { done = true; cb(); } };
    l.onload = f; l.onerror = function () {}; document.head.appendChild(l); setTimeout(f, 1500);
  }

  // ---------- 홈 상단 배너 ----------
  function homeBanner() {
    if (sess('pal_promo_top_x') === '1') return;
    var list = shuffle(others()).slice(0, 4);
    var bar = el('div', 'pa pa-top'); bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'PAL 서비스 소개 광고');
    var inn = el('div', 'pa-in'), slides = el('div', 'pa-slides'), dots = el('div', 'pa-dots');
    list.forEach(function (c, i) {
      var s = link(c, 'pa-s' + (i === 0 ? ' on' : '')); s.style.setProperty('--a', c.a);
      var tx = el('span', 'pa-tx'); tx.appendChild(tag(c)); tx.appendChild(el('b', null, c.title)); tx.appendChild(el('span', 'sub', c.sub));
      var cta = el('span', 'pa-cta', c.cta); cta.insertAdjacentHTML('beforeend', IC.arrow);
      s.appendChild(art(c)); s.appendChild(tx); s.appendChild(cta); slides.appendChild(s); dots.appendChild(el('i', i === 0 ? 'on' : ''));
    });
    var x = el('button', 'pa-x'); x.type = 'button'; x.setAttribute('aria-label', '광고 닫기'); x.innerHTML = IC.x;
    x.addEventListener('click', function () { sess('pal_promo_top_x', '1'); bar.classList.remove('on'); setTimeout(function () { bar.remove(); }, 400); });
    inn.appendChild(slides); inn.appendChild(x); bar.appendChild(inn);
    document.body.insertBefore(bar, document.body.firstChild);
    live(bar);
    requestAnimationFrame(function () { bar.classList.add('on'); });
    if (list.length > 1) {
      var idx = 0, hold = false, S = slides.children, D = dots.children;
      bar.addEventListener('mouseenter', function () { hold = true; }); bar.addEventListener('mouseleave', function () { hold = false; });
      bar.addEventListener('focusin', function () { hold = true; }); bar.addEventListener('focusout', function () { hold = false; });
      setInterval(function () {
        if (hold || document.visibilityState === 'hidden') return;
        S[idx].classList.remove('on'); idx = (idx + 1) % S.length; S[idx].classList.add('on');
      }, 6500);
    }
  }

  // ---------- 홈 소개 영상 (눌러야 받아요) ----------
  function homeVideo(cfg) {
    function place() {
      if (document.querySelector('.pa-video')) return true;
      var main = document.querySelector('#app main') || document.querySelector('main');
      if (!main) return false;
      var sec = el('section', 'pa pa-video'); sec.setAttribute('aria-label', 'PAL 소개 영상'); sec.style.setProperty('--a', '#7B6CDA');
      var box = el('div', 'pa-vbox');
      var img = new Image(); img.className = 'pa-poster'; img.alt = ''; img.decoding = 'async'; img.loading = 'lazy'; img.src = '/promo/pal-promo.jpg?v=' + V; img.onerror = function () { img.remove(); };
      var btn = el('button', 'pa-play'); btn.type = 'button'; btn.setAttribute('aria-label', 'PAL 소개 영상 재생');
      var sp = el('span'); sp.innerHTML = IC.play; sp.appendChild(document.createTextNode('PAL 소개 영상 보기 (0:24)')); btn.appendChild(sp);
      box.appendChild(img); box.appendChild(btn); sec.appendChild(box);
      var started = false;
      // 영상 재생: 눌러서 보거나, 자동 재생이 켜져 있으면 화면에 보일 때 소리 없이 자동으로 시작해요 (브라우저는 소리 없는 자동 재생만 허용해요). 소리는 컨트롤에서 켜요.
      function start(auto) {
        if (started) return; started = true;
        var v = document.createElement('video'); v.controls = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto'; v.poster = img.src || ''; v.setAttribute('aria-label', 'PAL 소개 영상');
        if (auto) { v.muted = true; v.loop = true; }
        v.src = '/promo/pal-promo.mp4?v=' + V; v.addEventListener('error', function () { btn.remove(); box.appendChild(el('div', 'pa-vcap', '영상을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.')); v.remove(); });
        box.appendChild(v); btn.remove(); try { if (root.PalAnalytics) root.PalAnalytics.event(auto ? 'promo-video-auto' : 'promo-video-play'); } catch (e) {}
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      }
      btn.addEventListener('click', function () { start(false); });
      var saveData = !!(navigator.connection && navigator.connection.saveData);
      if (cfg.videoAuto !== false && !saveData && 'IntersectionObserver' in root) {
        var io = new IntersectionObserver(function (en) { if (en[0] && en[0].isIntersecting) { io.disconnect(); start(true); } }, { threshold: 0.5 });
        io.observe(sec);
      }
      // 영상 자리(관리자 > 광고 > 소개 영상 위치): top 맨 위 · afterBanner 큰 배너 아래(기본) · afterHero 첫 화면 아래 · bottom 맨 아래
      var vslot = main.querySelector('[data-ld-slot="video"]'); // 구역 순서의 "소개 영상 자리"가 있으면 그 자리에
      if (vslot) { vslot.appendChild(sec); return true; }
      var pos = cfg.videoPos || 'afterBanner', hero = main.querySelector('.hero') || main.querySelector('.ld-hero');
      var anchor = pos === 'afterHero' ? (hero || main.querySelector('.promo') || main.querySelector('.ld-promo')) : (main.querySelector('.promo') || main.querySelector('.ld-promo') || hero);
      if (pos === 'top') main.insertBefore(sec, main.firstChild);
      else if (pos === 'bottom') main.appendChild(sec);
      else if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(sec, anchor.nextSibling); else main.insertBefore(sec, main.firstChild);
      return true;
    }
    function go() { place(); var app = document.getElementById('app'); if (app && 'MutationObserver' in root) { var t = 0, mo = new MutationObserver(function () { clearTimeout(t); t = setTimeout(place, 150); }); mo.observe(app, { childList: true }); setTimeout(function () { mo.disconnect(); }, 30000); } }
    if ('IntersectionObserver' in root) { go(); } else go();
  }

  // ---------- 서비스 하단 슬롯 ----------
  function slot() {
    var key = 'pal_promo_slot_x_' + first, today = new Date().toISOString().slice(0, 10);
    if (store(key) === today) return;
    var c = shuffle(others())[0]; if (!c) return;
    var box = el('div', 'pa pa-slot'); box.setAttribute('role', 'complementary'); box.setAttribute('aria-label', 'PAL 서비스 소개 광고'); box.style.setProperty('--a', c.a);
    var a = link(c, 'pa-link'); var tx = el('span', 'pa-tx'); tx.appendChild(tag(c)); tx.appendChild(el('b', null, c.title)); tx.appendChild(el('span', 'sub', c.sub));
    a.appendChild(art(c)); a.appendChild(tx);
    var x = el('button', 'pa-x'); x.type = 'button'; x.setAttribute('aria-label', '광고 닫기'); x.innerHTML = IC.x;
    x.addEventListener('click', function () { store(key, today); box.classList.remove('on'); setTimeout(function () { box.remove(); }, 400); });
    box.appendChild(a); box.appendChild(x); document.body.appendChild(box); live(box);
    requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add('on'); }); });
  }

  // ---------- 전체화면 (건너뛰기 가능 · 6시간에 한 번) ----------
  function fullscreen(cfg, done) {
    var last = Number(store('pal_promo_full_t') || 0);
    if (sess('pal_promo_full_s') === '1' || (last && Date.now() - last < cfg.fullHours * 3600000) || /pal_sso/.test(location.hash)) return done(false);
    var prev = store('pal_promo_full_last'), pool = others().filter(function (c) { return c.id !== prev; });
    var c = shuffle(pool.length ? pool : others())[0]; if (!c) return done(false);
    store('pal_promo_full_t', String(Date.now())); sess('pal_promo_full_s', '1'); store('pal_promo_full_last', c.id);
    var opener = document.activeElement;
    var ov = el('div', 'pa pa-full'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', c.tag + ' 광고'); ov.style.setProperty('--a', c.a);
    var card = el('div', 'pa-card'), body = el('div', 'pa-body');
    body.appendChild(tag(c)); body.appendChild(el('h2', null, c.title)); body.appendChild(el('p', null, c.sub));
    var cta = link(c, 'pa-cta'); cta.textContent = c.cta; cta.insertAdjacentHTML('beforeend', IC.arrow); body.appendChild(cta);
    var skip = el('button', 'pa-skip'); skip.type = 'button';
    var left = cfg.skipSec, bar = el('div', 'pa-bar'), fill = el('i'); bar.appendChild(fill);
    function label() { skip.innerHTML = ''; if (left > 0) { skip.disabled = true; skip.textContent = left + '초 후 닫을 수 있어요'; } else { skip.disabled = false; skip.insertAdjacentHTML('beforeend', IC.x); skip.appendChild(document.createTextNode('건너뛰기')); } }
    label();
    card.appendChild(art(c)); card.appendChild(body); card.appendChild(skip); card.appendChild(bar); ov.appendChild(card);
    document.body.appendChild(ov); document.documentElement.style.overflow = 'hidden'; live(ov);
    fill.style.transition = 'transform ' + Math.max(cfg.skipSec, 1) + 's linear'; requestAnimationFrame(function () { requestAnimationFrame(function () { fill.style.transform = 'scaleX(0)'; }); });
    requestAnimationFrame(function () { ov.classList.add('on'); });
    var tm = setInterval(function () { if (left > 0) { left--; label(); if (!left) skip.focus(); } }, 1000);
    function close() { clearInterval(tm); document.removeEventListener('keydown', onKey); ov.classList.remove('on'); document.documentElement.style.overflow = ''; setTimeout(function () { ov.remove(); }, 300); try { if (opener && opener.focus) opener.focus(); } catch (e) {} done(true); }
    function onKey(e) {
      if (e.key === 'Escape' && left <= 0) close();
      else if (e.key === 'Tab') { var f = [cta, skip].filter(function (x) { return !x.disabled; }); if (!f.length) return; var i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); }
    }
    document.addEventListener('keydown', onKey);
    skip.addEventListener('click', function () { if (left <= 0) close(); });
    cta.focus({ preventScroll: true });
  }

  function start() {
    loadCfg().then(function (cfg) {
      if (!cfg.enabled) return;
      watchAge(cfg.hideMinor, function () { if (minor) return; cssReady(function () {
        if (isHome) { if (cfg.home) homeBanner(); if (cfg.video) homeVideo(cfg); return; }
        var showSlot = function () { if (cfg.slot) setTimeout(slot, 800); };
        if (cfg.full) setTimeout(function () { fullscreen(cfg, showSlot); }, 1200); else showSlot();
      }); });
    });
  }
  function idle() { (root.requestIdleCallback || function (f) { setTimeout(f, 300); })(start, { timeout: 2000 }); }
  if (document.readyState === 'complete') idle(); else root.addEventListener('load', idle);
})(window);

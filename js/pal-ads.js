/* PAL 광고 (Google AdSense) — 딱 두 곳에만 나와요.
 *   1) PC 홈페이지(/)       : 화면 양옆 세로 광고 (넓은 화면에서만)       설정 키 web
 *   2) 빨드 AI(/bbald_ai)   : 대화가 N번 끝날 때마다 전체화면 30초 광고 (들어올 때는 안 나옴) 설정 키 bbald · bbaldEvery
 * 그 밖의 페이지·서비스(모바일 홈 포함)에는 넣지 않아요. 이 스크립트를 넣은 페이지가 위 둘뿐이에요.
 *
 * 켜고 끄기·횟수: 관리자 > 광고 (Realtime Database settings/ads 의 web · bbald · bbaldEvery). 값이 없으면 켜짐, 횟수는 3.
 *   대화 한 번 = /bbald_ai 의 CHAT_PATH 주소로 간 POST 요청이 정상 응답으로 끝난 것. 빨드 AI 의 대화 주소가 다르면 CHAT_PATH 를 고쳐요.
 * 노출 기록: 광고가 실제로 뜰 때 analytics/ev 에 app="ad", path="/@ad:이름" 으로 남겨요 → 콘솔 > 광고 에서 봐요.
 *   이름: web-left · web-right · bbald-full(전체화면 열림) · bbald-done(30초를 끝까지 봄)
 *
 * AdSense 승인 후 아래 CLIENT 와 SLOTS 를 채워요. CLIENT 가 비어 있으면 운영 화면에는 아무것도 안 보이고,
 * 미리보기·로컬(또는 ?ads=preview)에서만 자리 표시가 보여요. 운영이 아닌 곳에서는 테스트 광고(adtest)로 요청해요.
 */
(function () {
  'use strict';
  if (window.__palAds) return;
  window.__palAds = true;

  var CLIENT = 'ca-pub-7070361980549579';
  var SLOTS = { 'web-left': '', 'web-right': '', 'bbald-full': '' }; // 광고 단위 ID(숫자)
  // 심사 없는 광고망(Adsterra·Monetag 등)의 '배너' 코드를 그대로 붙여넣는 곳. 샌드박스 iframe 안에서만 실행돼요(팝업·리디렉션 차단).
  var HTML_SLOTS = { 'web-left': '', 'web-right': '', 'bbald-full': '' };
  var HTML_SIZE = { 'web-left': [160, 600], 'web-right': [160, 600], 'bbald-full': [300, 250] };
  var HTML_ANY = !!(HTML_SLOTS['web-left'] || HTML_SLOTS['web-right'] || HTML_SLOTS['bbald-full']);
  var DB = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
  var PROD = ['ramalok.kr', 'www.ramalok.kr'];
  var SECONDS = 30;
  var CHAT_PATH = 'api/chat'; // 빨드 AI 가 대화 한 번을 보내는 주소: fetch("api/chat") — 상대 주소라서 앞 슬래시 없이 비교해요

  var path = location.pathname.replace(/\/index\.html$/, '/');
  var kind = /^\/bbald_ai(\/|$)/.test(path) ? 'bbald' : (path === '/' || path === '' || path === '/pal-ad-test') ? 'web' : '';
  if (!kind || window.PAL_NO_ADS) return;
  if (kind === 'web' && /^m\./.test(location.hostname)) return; // 모바일 홈에는 넣지 않아요
  if (/^admin\./.test(location.hostname)) return;

  var isProd = PROD.indexOf(location.hostname) > -1;
  var preview = /[?&]ads=preview\b/.test(location.search) || (!isProd && !CLIENT && !HTML_ANY);
  if (!CLIENT && !HTML_ANY && !preview) return;

  var seen = {};
  function sid() { try { return sessionStorage.getItem('pal_sid') || (sessionStorage.setItem('pal_sid', Math.random().toString(36).slice(2, 10) + Date.now().toString(36)), sessionStorage.getItem('pal_sid')); } catch (e) { return 'nosession'; } }
  function day(t) { var d = new Date(t + 9 * 3600e3); return d.getUTCFullYear() + ('0' + (d.getUTCMonth() + 1)).slice(-2) + ('0' + d.getUTCDate()).slice(-2); }
  function log(name) { // 미리보기 자리표시는 기록하지 않아요
    if (!(CLIENT || HTML_ANY) || !isProd || seen[name]) return; seen[name] = 1;
    var t = Date.now();
    try { fetch(DB + '/analytics/ev/' + day(t) + '.json', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: t, app: 'ad', path: '/@ad:' + name, sid: sid(), dev: /mobi|android|iphone/i.test(navigator.userAgent) ? 'mobile' : 'desktop' }) }).catch(function () {}); } catch (e) {}
  }

  function lib() {
    if (!CLIENT || document.querySelector('script[data-pal-adsense], script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')) return;
    var s = document.createElement('script'); s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(CLIENT);
    s.setAttribute('data-pal-adsense', ''); document.head.appendChild(s);
  }
  function unit(name, style) {
    var wrap = document.createElement('div'); wrap.className = 'pal-ad-unit';
    if (HTML_SLOTS[name]) {
      var sz = HTML_SIZE[name] || [300, 250], f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
      f.setAttribute('referrerpolicy', 'no-referrer'); f.setAttribute('scrolling', 'no');
      f.style.cssText = 'border:0;display:block;margin:0 auto;width:' + sz[0] + 'px;height:' + sz[1] + 'px;max-width:100%';
      f.srcdoc = '<!doctype html><meta charset="utf-8"><body style="margin:0">' + HTML_SLOTS[name];
      wrap.appendChild(f);
    } else if (CLIENT && SLOTS[name]) {
      var ins = document.createElement('ins'); ins.className = 'adsbygoogle'; ins.style.cssText = style || 'display:block';
      ins.setAttribute('data-ad-client', CLIENT); ins.setAttribute('data-ad-slot', SLOTS[name]);
      if (!isProd) ins.setAttribute('data-adtest', 'on');
      wrap.appendChild(ins);
      setTimeout(function () { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {} }, 0);
    } else {
      var ph = document.createElement('div'); ph.className = 'pal-ad-ph';
      ph.textContent = '광고 · ' + name + (CLIENT ? ' (단위 ID 없음)' : ' (AdSense 연결 전)');
      wrap.appendChild(ph);
    }
    return wrap;
  }
  function css() {
    if (document.getElementById('pal-ads-css')) return;
    var st = document.createElement('style'); st.id = 'pal-ads-css';
    st.textContent =
      '.pal-ad-rail{position:fixed;top:96px;width:160px;z-index:30;display:block}.pal-ad-rail.l{left:max(8px,calc(50% - 540px - 176px))}.pal-ad-rail.r{right:max(8px,calc(50% - 540px - 176px))}' +
      '.pal-ad-rail small,.pal-ad-full small{display:block;font:11px/1.4 sans-serif;color:#8A92A6;margin-bottom:3px}' +
      '.pal-ad-rail .pal-ad-unit{width:160px;min-height:600px}.pal-ad-ph{display:flex;align-items:center;justify-content:center;text-align:center;min-height:240px;padding:8px;border:1px dashed #9aa3b8;border-radius:10px;color:#8A92A6;font:12px/1.5 sans-serif}' +
      '.pal-ad-full{position:fixed;inset:0;z-index:2147483000;background:#fff;color:#111;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;font-family:sans-serif;overflow:auto}' +
      '.pal-ad-stack{width:min(1000px,94vw);display:flex;flex-direction:column;gap:10px}' +
      '.pal-ad-full .pal-ad-unit{width:100%;min-height:min(62vh,560px);box-sizing:border-box;display:flex;align-items:center;justify-content:center}.pal-ad-full .pal-ad-unit ins{width:100%}' +
      '.pal-ad-full .pal-ad-ph{width:100%;min-height:min(56vh,520px)}' +
      '.pal-ad-bar{height:8px;width:100%;background:#e5e7eb;border-radius:999px;overflow:hidden}.pal-ad-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#16a34a,#4ade80 60%,#86efac);transition:width 1s linear}' +
      '.pal-ad-full button{font:700 16px sans-serif;padding:13px 30px;border-radius:999px;border:0;background:#16a34a;color:#fff;cursor:pointer}.pal-ad-full button[disabled]{opacity:.5;cursor:not-allowed}';
    document.head.appendChild(st);
  }

  // ---- 만 14세 미만 회원에게는 광고를 보이지 않아요 ----
  // 로그인한 회원이 아동 기록(minors/{uid})의 생년월일로 만 14세 미만이거나, 가입 때 아동으로 기록(users/{uid}/consent/minor)됐으면 광고를 끄고 이미 뜬 광고도 치워요.
  // 로그인하지 않은 방문자는 나이를 알 수 없어서 광고가 나와요.
  var minor = false, hideMinorOn = true; // hideMinorOn: 관리자 > 광고 의 "만 14세 미만 숨기기" (기본 켜짐)
  function ageOf(birth) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birth || '')); if (!m) return null;
    var k = new Date(Date.now() + 9 * 3600e3), age = k.getUTCFullYear() - Number(m[1]);
    if (k.getUTCMonth() + 1 < Number(m[2]) || (k.getUTCMonth() + 1 === Number(m[2]) && k.getUTCDate() < Number(m[3]))) age--;
    return age;
  }
  function checkMinor(user) {
    var key = 'pal_ad_minor_' + user.uid, c = null;
    try { c = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (e) {}
    if (c && Date.now() - c.t < 10 * 60 * 1000) return Promise.resolve(!!c.m);
    return user.getIdToken().then(function (tk) {
      var q = '.json?auth=' + encodeURIComponent(tk);
      return fetch(DB + '/minors/' + encodeURIComponent(user.uid) + q, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (v) {
        if (v && typeof v === 'object') { var a = ageOf(v.birth); return a == null || a < 14; } // 기록은 있는데 나이를 못 읽으면 안전하게 아동으로 봐요
        return fetch(DB + '/users/' + encodeURIComponent(user.uid) + '/consent/minor' + q, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (f) { return f === true; });
      });
    }).then(function (m) { try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), m: m })); } catch (e) {} return m; }).catch(function () { return false; });
  }
  function clearAds() {
    var a = document.querySelectorAll('.pal-ad-rail,.pal-ad-full'); for (var i = 0; i < a.length; i++) a[i].remove();
    document.documentElement.style.overflow = ''; locked = false;
  }
  // 로그인 상태를 지켜봐요 (페이지를 연 뒤에 로그인해도 바로 적용). palAuth 는 다른 스크립트가 늦게 만들 수 있어서 잠깐 기다려요.
  function watchAge(ready) {
    if (!hideMinorOn) { ready(); return; }
    var tries = 0, called = false;
    setTimeout(function () { if (!called) { called = true; ready(); } }, 4000); // 로그인 확인이 4초 넘게 걸리면 일단 진행해요 (나중에 아동으로 확인되면 그때 치워요)
    (function wait() {
      if (window.palAuth && window.palAuth.onAuthStateChanged) {
        window.palAuth.onAuthStateChanged(function (u) {
          if (!u) { minor = false; if (!called) { called = true; ready(); } return; }
          checkMinor(u).then(function (m) { minor = m; if (m) clearAds(); if (!called) { called = true; ready(); } });
        });
        return;
      }
      if (++tries > 40) { if (!called) { called = true; ready(); } return; } // 4초 안에 안 생기면 로그인 안 한 것으로 봐요
      setTimeout(wait, 100);
    })();
  }

  // 웹 사이드 광고: 화면 너비가 WIDE 이상일 때만 만들고, 좁아지면 아예 지워요 (숨기기만 하면 광고가 못 뜨는 빈 자리가 남아서). 다시 넓어지면 다시 만들어요.
  // 개발자 도구로 지우거나 숨기면(display:none 등) 넓은 화면에서는 1초 안에 다시 만들어요.
  var WIDE = '(min-width:1380px)', sideOn = false;
  function railsOk() {
    var r = document.querySelectorAll('.pal-ad-rail'); if (r.length !== 2) return false;
    for (var i = 0; i < r.length; i++) {
      var cs = getComputedStyle(r[i]), u = r[i].querySelector('.pal-ad-unit');
      if (!document.body.contains(r[i]) || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.5 || !u || !u.offsetHeight) return false;
    }
    return true;
  }
  function removeRails() { var a = document.querySelectorAll('.pal-ad-rail'); for (var i = 0; i < a.length; i++) a[i].remove(); }
  function buildRails() {
    removeRails(); css(); lib();
    ['l', 'r'].forEach(function (s) {
      var name = s === 'l' ? 'web-left' : 'web-right';
      var box = document.createElement('aside'); box.className = 'pal-ad-rail ' + s; box.setAttribute('aria-label', '광고');
      box.style.setProperty('display', 'block', 'important'); box.style.setProperty('visibility', 'visible', 'important'); box.style.setProperty('opacity', '1', 'important'); // 스타일로 숨기는 것도 막아요
      var lb = document.createElement('small'); lb.textContent = '광고'; box.appendChild(lb);
      box.appendChild(unit(name, 'display:inline-block;width:160px;height:600px'));
      document.body.appendChild(box);
      log(name);
    });
  }
  function syncSide() {
    var want = sideOn && !minor && window.matchMedia(WIDE).matches;
    if (!want) { if (document.querySelector('.pal-ad-rail')) removeRails(); return; }
    if (!railsOk()) buildRails();
  }
  function side() {
    if (sideOn) return; sideOn = true;
    syncSide();
    var mq = window.matchMedia(WIDE);
    if (mq.addEventListener) mq.addEventListener('change', syncSide); else if (mq.addListener) mq.addListener(syncSide);
    window.addEventListener('resize', syncSide);
    setInterval(syncSide, 1000);
  }

  var locked = false; // 광고를 끝까지 보기 전까지 true — 이 동안은 대화 요청을 보내지 않아요
  function full() {
    if (locked || minor) return;
    locked = true;
    css(); lib();
    var ov = document.createElement('div'); ov.className = 'pal-ad-full'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', '광고');
    var stack = document.createElement('div'); stack.className = 'pal-ad-stack'; ov.appendChild(stack);
    var bar = document.createElement('div'); bar.className = 'pal-ad-bar'; bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(SECONDS));
    var fill = document.createElement('i'); bar.appendChild(fill); stack.appendChild(bar); // 진행 바는 광고 바로 위
    stack.appendChild(unit('bbald-full', 'display:block;width:100%;min-height:300px'));
    var btn = document.createElement('button'); btn.type = 'button'; btn.disabled = true; ov.appendChild(btn);
    document.body.appendChild(ov);
    var prevOv = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
    seen['bbald-full'] = 0; seen['bbald-done'] = 0; log('bbald-full');
    var left = SECONDS, started = Date.now(), done = false;
    // 개발자 도구로 광고 창을 지우면 바로 다시 붙여요 (끝나기 전까지)
    var guard = window.MutationObserver ? new MutationObserver(function () { if (!done && !document.body.contains(ov)) document.body.appendChild(ov); }) : null;
    if (guard) guard.observe(document.body, { childList: true });
    var iv = setInterval(function () {
      if (!done && !document.body.contains(ov)) document.body.appendChild(ov);
      var el = Math.floor((Date.now() - started) / 1000); // 시계를 기준으로 세요 (탭이 멈춰도 30초는 지나야 해요)
      left = Math.max(0, SECONDS - el);
      fill.style.width = Math.min(100, (el / SECONDS) * 100) + '%'; bar.setAttribute('aria-valuenow', String(Math.min(SECONDS, el)));
      if (left > 0) { btn.textContent = left + '초 후 건너뛰기'; return; }
      clearInterval(iv); done = true; btn.disabled = false; btn.textContent = '계속 대화하기'; log('bbald-done'); btn.focus();
    }, 250);
    btn.addEventListener('click', function () { if (!done) return; if (guard) guard.disconnect(); ov.remove(); document.documentElement.style.overflow = prevOv; locked = false; });
  }

  // 대화 횟수 세기: 같은 탭에서 fetch 로 나가는 대화 요청(POST + CHAT_PATH)이 정상으로 끝날 때마다 1 → N 의 배수에서 광고
  function watchChats(every) {
    var KEY = 'pal_ad_chats';
    function bump() {
      var c = 0; try { c = Number(sessionStorage.getItem(KEY)) || 0; } catch (e) {}
      c++; try { sessionStorage.setItem(KEY, String(c)); } catch (e) {}
      if (c % every === 0 && !minor) setTimeout(full, 400);
    }
    var of = window.fetch; if (!of) return;
    window.fetch = function (input, init) {
      try { // 광고를 보는 중에는 대화 요청을 보내지 않아요
        var u0 = typeof input === 'string' ? input : (input && input.url) || '', m0 = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (locked && m0 === 'POST' && u0.indexOf(CHAT_PATH) > -1) return Promise.resolve(new Response(JSON.stringify({ error: '광고를 끝까지 보면 계속 대화할 수 있어요.' }), { status: 429, headers: { 'Content-Type': 'application/json' } }));
      } catch (e) {}
      var p = of.apply(this, arguments);
      try {
        var url = typeof input === 'string' ? input : (input && input.url) || '';
        var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (method === 'POST' && url.indexOf(CHAT_PATH) > -1) {
          p.then(function (res) {
            if (!res || !res.ok || !res.clone) return;
            // 답이 스트리밍이면 끝까지 다 받은 뒤에 센다 (답변 도중에 광고가 끼지 않게)
            var cl = res.clone(), rd = cl.body && cl.body.getReader ? cl.body.getReader() : null;
            if (!rd) return bump();
            (function pump() { rd.read().then(function (r) { if (r.done) bump(); else pump(); }).catch(function () {}); })();
          }).catch(function () {});
        }
      } catch (e) {}
      return p;
    };
  }

  function start() {
    // 관리자 설정(켜기/끄기·횟수)을 읽어요. 못 읽으면 켜진 것으로 보고 3번마다 나와요.
    fetch(DB + '/settings/ads.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (cfg) {
        cfg = cfg || {};
        if (cfg[kind] === false) return;
        hideMinorOn = cfg.hideMinor !== false;
        if (kind === 'web') return watchAge(side);
        var n = Math.floor(Number(cfg.bbaldEvery)); if (!(n >= 1 && n <= 50)) n = 3;
        if (/[?&]ads=preview\b/.test(location.search)) { window.PalAdsTest = full; } // 미리보기: 콘솔에서 PalAdsTest() 로 바로 확인
        watchChats(n); watchAge(function () {}); // 대화 세기는 바로 시작하고, 나이 확인이 끝나면 아동은 광고가 꺼져요
      });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

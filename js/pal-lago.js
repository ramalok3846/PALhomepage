/* lagoai.ramalok.kr 의 LAGO 화면에 끼워 넣어요(middleware.js). LAGO 코드는 다른 저장소라 여기서 바꾸지 않고,
 * LAGO 의 로그인·가입 화면은 그대로 두되 입력 칸을 "PAL 계정으로 로그인" 버튼(/pal-login)으로 바꿔요. 로그아웃도 PAL 로그아웃으로 보내요. */
(function () {
  'use strict';
  // 새해 기간에는 탭 아이콘도 새해 아이콘으로 (~2027-02-10)
  if (Date.now() >= Date.UTC(2026, 11, 31, 15) && Date.now() <= Date.UTC(2027, 1, 10, 14, 59, 59)) document.addEventListener('DOMContentLoaded', function () {
    Array.prototype.forEach.call(document.querySelectorAll('link[rel~="icon"]'), function (l) { l.rel = 'alternate icon'; });
    var l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/svg+xml'; l.href = '/brand/newyear/icon.svg?v=20270101'; document.head.appendChild(l);
  });
  function hint() { try { return !!localStorage.getItem('lago_fbhint'); } catch (e) { return false; } }
  var FORMS = { loginForm: ['LAGO에 오신 걸 환영해요', 'PAL 계정으로 로그인하고 대화를 이어가세요', 'PAL 계정으로 로그인'], joinForm: ['LAGO 시작하기', 'LAGO는 PAL 계정으로 써요. 계정이 없으면 다음 화면에서 가입할 수 있어요', 'PAL 계정으로 시작하기'] };
  function add(parent, tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; n.textContent = text; parent.appendChild(n); return n; }
  // LAGO 는 화면을 그릴 때마다 새로 만들어서, 바뀔 때마다 확인해요
  function swap() {
    Object.keys(FORMS).forEach(function (id) {
      var f = document.getElementById(id);
      if (!f || f.getAttribute('data-pal')) return;
      f.setAttribute('data-pal', '1');
      f.textContent = '';
      add(f, 'h2', '', FORMS[id][0]);
      add(f, 'p', 'muted', FORMS[id][1]);
      add(f, 'a', 'btn pri', FORMS[id][2]).href = '/pal-login';
    });
  }
  // ---- PAL 공통 색 · "PAL · LAGO" 표기 (PAL 이 항상 앞) ----
  var css = document.createElement('style');
  css.textContent = '.brand{background:linear-gradient(155deg,#071640 0%,#0B1F55 42%,#2F3189 70%,var(--pal,#7B6CDA) 100%)!important}' +
    '.pal-co{display:inline-flex;align-items:center;gap:.35em;vertical-align:middle;margin-right:.35em}.pal-co img{display:block;width:auto}.pal-co i{font-style:normal;font-weight:800;opacity:.7}.pal-wm{display:inline-flex;align-items:center}' +
    '.pal-pop{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:20px;background:rgba(7,12,36,.62);backdrop-filter:blur(3px);animation:palfade .2s ease}' +
    '.pal-pop .win{position:relative;width:100%;max-width:440px;max-height:88vh;overflow:auto;background:#fff;color:#1b1b2f;border-radius:22px;box-shadow:0 30px 80px rgba(5,8,30,.45);animation:palup .28s ease}' +
    '.pal-pop .hd{position:relative;padding:26px 26px 24px;color:#fff;background:linear-gradient(135deg,#071640 0%,#0B1F55 45%,#3B3796 75%,var(--pal,#7B6CDA) 100%)}' +
    '.pal-pop .hd .lg{display:flex;align-items:center;gap:9px;margin-bottom:18px}.pal-pop .hd .lg img{display:block;height:28px;width:auto}.pal-pop .hd .lg i{font-style:normal;font-weight:800;font-size:22px;opacity:.7}.pal-pop .hd .lg svg{color:#fff}' +
    '.pal-pop .kick{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.04em;padding:4px 11px;border-radius:999px;background:rgba(255,255,255,.16);margin-bottom:10px}' +
    '.pal-pop h2{margin:0;font-size:23px;line-height:1.35;color:#fff}' +
    '.pal-pop .x{position:absolute;top:14px;right:14px;width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;font-size:20px;line-height:1;cursor:pointer}' +
    '.pal-pop .bd{padding:20px 26px 6px}.pal-pop ul{list-style:none;margin:0;padding:0;display:grid;gap:10px}' +
    '.pal-pop li{position:relative;padding:12px 14px 12px 34px;border-radius:12px;background:#f5f4fc;font-size:14px;line-height:1.6}' +
    '.pal-pop li:before{content:"";position:absolute;left:15px;top:20px;width:8px;height:8px;border-radius:50%;background:var(--pal,#7B6CDA)}' +
    '.pal-pop .ft{display:flex;gap:10px;padding:16px 26px 12px}.pal-pop .ft>*{flex:1;text-align:center;font:inherit;font-size:14.5px;font-weight:700;border-radius:13px;padding:13px 16px;border:1px solid #dcdaef;background:#fff;color:#1b1b2f;text-decoration:none;cursor:pointer}' +
    '.pal-pop .ft a{background:var(--pal,#7B6CDA);border-color:var(--pal,#7B6CDA);color:#fff}' +
    '.pal-pop .today{display:block;margin:0 auto 14px;border:0;background:none;color:#7a7a92;font:inherit;font-size:12.5px;text-decoration:underline;cursor:pointer}' +
    '@keyframes palfade{from{opacity:0}}@keyframes palup{from{opacity:0;transform:translateY(16px)}}@media (prefers-reduced-motion:reduce){.pal-pop,.pal-pop .win{animation:none}}';
  (document.head || document.documentElement).appendChild(css);
  function brand() {
    var marks = document.querySelectorAll('svg.wm:not([data-pal])');
    Array.prototype.forEach.call(marks, function (svg) {
      svg.setAttribute('data-pal', '1');
      var h = Number(svg.getAttribute('height')) || 18;
      var wrap = document.createElement('span'); wrap.className = 'pal-wm';
      var co = document.createElement('span'); co.className = 'pal-co';
      var img = document.createElement('img'); img.alt = 'PAL'; img.src = svg.closest('.brand') ? '/brand/pal-logo-white.svg' : '/brand/pal-logo.svg'; img.style.height = Math.round(h * 1.25) + 'px';
      co.appendChild(img); add(co, 'i', '', '·').style.fontSize = h + 'px';
      svg.parentNode.insertBefore(wrap, svg); wrap.appendChild(co); wrap.appendChild(svg);
    });
    Array.prototype.forEach.call(document.querySelectorAll('small'), function (s) {
      if (s.childElementCount === 0 && /©\s*(\d{4}\s*)?LAGO/.test(s.textContent)) s.textContent = s.textContent.replace(/LAGO/, 'PAL · LAGO');
    });
    if (document.title.indexOf('LAGO') >= 0 && document.title.indexOf('PAL') < 0) document.title = document.title.replace('LAGO', 'PAL · LAGO');
  }

  // ---- 통합 안내 팝업: 관리자 > 서비스 관리 > LAGO AI (settings/lago) ----
  var POPUP = { enabled: true, version: 1, frequency: 'daily', title: 'PAL·LAGO 통합 안내', body: 'PAL과 LAGO AI가 하나의 계정으로 통합됐어요.\nPAL 계정으로 로그인하면 두 서비스에서 이어져요.\n2026년 12월 31일부터 개정 약관이 적용돼요.', button: '자세히 보기', url: 'https://www.ramalok.kr/integration' };
  function popup(cfg) {
    var c = Object.assign({}, POPUP, cfg || {});
    if (c.enabled === false) return;
    var key = 'pal_lago_pop', today = c.version + ':' + new Date().toDateString(), once = c.version + ':once';
    try {
      var saved = localStorage.getItem(key);
      if (c.frequency === 'once' && saved === once) return;
      if (saved === today || (c.frequency === 'daily' && sessionStorage.getItem(key) === today)) return;
    } catch (e) {}
    var back = document.createElement('div'); back.className = 'pal-pop';
    var win = add(back, 'div', 'win', ''); win.setAttribute('role', 'dialog'); win.setAttribute('aria-modal', 'true'); win.setAttribute('aria-label', String(c.title || ''));
    var hd = add(win, 'div', 'hd', '');
    var lg = add(hd, 'div', 'lg', '');
    var img = add(lg, 'img', '', ''); img.src = '/brand/pal-logo-white.svg'; img.alt = 'PAL';
    add(lg, 'i', '', '·');
    var word = document.querySelector('svg.wm');
    if (word) { var w = word.cloneNode(true); w.setAttribute('data-pal', '1'); w.setAttribute('height', '22'); w.setAttribute('width', '71'); w.style.color = '#fff'; lg.appendChild(w); }
    else add(lg, 'b', '', 'LAGO');
    add(hd, 'span', 'kick', '통합 안내'); add(hd, 'h2', '', String(c.title || ''));
    var list = add(add(win, 'div', 'bd', ''), 'ul', '', '');
    String(c.body || '').split('\n').forEach(function (line) { line = line.replace(/^\s*[-·•]\s*/, '').trim(); if (line) add(list, 'li', '', line); });
    var ft = add(win, 'div', 'ft', '');
    function close(mark) {
      try {
        if (c.frequency === 'once') localStorage.setItem(key, once);
        else if (mark) localStorage.setItem(key, today);
        else sessionStorage.setItem(key, today);
      } catch (e) {}
      document.removeEventListener('keydown', onKey); back.remove();
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    var ok = add(ft, 'button', '', '확인'); ok.type = 'button'; ok.addEventListener('click', function () { close(); });
    if (c.button && /^(https:\/\/|\/(?!\/))/.test(c.url || '')) { var a = add(ft, 'a', '', c.button); a.href = c.url; a.addEventListener('click', function () { close(); }); }
    var t = add(win, 'button', 'today', '오늘 하루 보지 않기'); t.type = 'button'; t.addEventListener('click', function () { close(true); });
    var x = add(hd, 'button', 'x', '×'); x.type = 'button'; x.setAttribute('aria-label', '닫기'); x.addEventListener('click', function () { close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(back);
  }
  function loadPopup() {
    fetch('https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/lago/popup.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (c) { setTimeout(function () { popup(c); }, 900); }, function () { popup(null); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadPopup); else loadPopup();
  new MutationObserver(function () { swap(); brand(); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('[data-act="logout"]');
    if (!el) return;
    e.preventDefault(); e.stopImmediatePropagation();
    location.href = '/pal-login?out=1';
  }, true);
  // 다른 PAL 화면에서 로그아웃했으면(pal_sso=0) 여기서도 로그아웃
  if (/(?:^|;\s*)pal_sso=0/.test(document.cookie) && hint()) location.replace('/pal-login?out=sync');
})();

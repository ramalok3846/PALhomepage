/* 마이페이지(계정 · 요금제·크레딧 · 고객지원) 공통 도우미 — 위쪽 바 · 로그인 확인 · 알림 · 대화상자 · 요금 API
 * 사용: <body class="mb"> … <header id="mb-top"></header> … 페이지 스크립트에서 Mb.shell('account')
 */
(function (g) {
  'use strict';
  var DBU = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
  var Mb = g.Mb = { DBU: DBU };

  // ---------- DOM ----------
  Mb.h = function (tag, attrs) {
    var e = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, ''); else e.setAttribute(k, v);
    });
    (function add(list) { list.forEach(function (c) { if (c == null || c === false) return; if (Array.isArray(c)) add(c); else e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }); })(kids);
    return e;
  };
  var h = Mb.h;
  Mb.ic = function (name, cls) { return h('i', { class: 'ic ic-' + name + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' }); };

  // ---------- 알림 · 대화상자 ----------
  var toastEl = null, toastT = 0;
  Mb.toast = function (text, kind) {
    if (!toastEl) { toastEl = h('div', { class: 'mb-toast', role: 'status' }); document.body.appendChild(toastEl); }
    toastEl.textContent = text; toastEl.className = 'mb-toast on' + (kind === 'err' ? ' err' : '');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 3200);
  };
  /** 확인/입력 대화상자. opts: { title, text, body(요소), ok:'확인', cancel:'취소', danger, validate() } → Promise<true|false> */
  Mb.dialog = function (o) {
    return new Promise(function (resolve) {
      var prev = document.activeElement;
      var ok = h('button', { type: 'button', class: 'mb-btn ' + (o.danger ? 'danger' : 'pri'), text: o.ok || '확인' });
      var no = h('button', { type: 'button', class: 'mb-btn', text: o.cancel || '취소' });
      var msg = h('div', { class: 'mb-msg', role: 'alert' });
      var dlg = h('div', { class: 'mb-dlg', role: 'dialog', 'aria-modal': 'true' }, h('h3', { text: o.title || '' }), o.text ? h('p', { text: o.text }) : null, o.body || null, msg, h('div', { class: 'mb-acts', style: 'justify-content:flex-end;margin-top:14px' }, o.cancel === false ? null : no, ok));
      var ov = h('div', { class: 'mb-ov' }, dlg);
      function close(v) { document.removeEventListener('keydown', onKey, true); ov.remove(); if (prev && prev.focus) try { prev.focus(); } catch (e) {} resolve(v); }
      function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(false); } }
      document.addEventListener('keydown', onKey, true);
      ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(false); });
      no.addEventListener('click', function () { close(false); });
      ok.addEventListener('click', function () {
        if (!o.validate) return close(true);
        var why = o.validate(); if (why) { msg.textContent = why; return; } close(true);
      });
      document.body.appendChild(ov);
      var f = dlg.querySelector('input,select,textarea'); (f || ok).focus();
    });
  };

  // ---------- 로그인 · 프로필 사진 ----------
  var P = null, user = null, listeners = [], known = false;
  function ready() { return new Promise(function (res) { if (g.palAuth) return res(g.palAuth); g.addEventListener('pal-firebase-ready', function () { res(g.palAuth); }, { once: true }); }); }
  Mb.ready = ready;
  Mb.user = function () { return user; };
  Mb.onUser = function (cb) { listeners.push(cb); if (known) cb(user); };
  Mb.token = function (force) { return ready().then(function (p) { return p.getIdToken(!!force); }); };
  // 프로필 사진은 로그인 계정(Firebase Auth)의 photoURL 이에요. 직접 올린 사진은 /api/avatar 주소가, Google 로그인은 Google 사진이 기본이에요.
  Mb.photoOf = function (u) { return (u && u.photoURL) || ''; };
  Mb.initial = function (u) { return ((u && (u.displayName || u.email)) || 'U').trim().charAt(0).toUpperCase(); };
  Mb.avatar = function (u, big) {
    var av = h('span', { class: 'mb-av' + (big ? ' lg' : '') }), src = Mb.photoOf(u);
    if (src) { var img = h('img', { src: src, alt: '', referrerpolicy: 'no-referrer' }); img.addEventListener('error', function () { av.textContent = Mb.initial(u); }); av.appendChild(img); } else av.textContent = Mb.initial(u);
    return av;
  };
  // ---------- 위쪽 바 ----------
  var NAV = [['/', 'home', '홈', 'home'], ['/account', 'user', '계정', 'account'], ['/billing', 'coin', '요금제 · 크레딧', 'billing'], ['/support', 'chat', '고객지원', 'support']];
  function paintTop() {
    var slot = document.getElementById('mb-slot'); if (!slot) return;
    slot.textContent = '';
    if (!known) return;
    if (!user) { slot.appendChild(h('button', { type: 'button', class: 'mb-login', text: '로그인', onclick: function () { Mb.login(); } })); return; }
    var name = user.displayName || (user.email || '').split('@')[0] || '회원';
    slot.appendChild(h('a', { class: 'mb-user', href: '/account', title: '내 계정' }, Mb.avatar(user), h('span', { class: 'nm', text: name })));
  }
  Mb.repaint = paintTop;
  Mb.login = function () { if (g.PalSSO) g.PalSSO.login(); else location.href = '/login?redirect=' + encodeURIComponent(location.href); };
  Mb.shell = function (key) {
    var top = document.getElementById('mb-top'); if (!top) return;
    top.className = 'mb-top'; top.textContent = '';
    var svg = '<span class="mb-mark" aria-hidden="true">P</span>';
    var brand = h('a', { class: 'mb-brand', href: '/', 'aria-label': 'PAL 홈' }); brand.innerHTML = svg + '<span>PAL</span>';
    var nav = h('nav', { class: 'mb-nav', 'aria-label': '마이페이지' }, NAV.map(function (n) { return h('a', { href: n[0], 'aria-current': n[3] === key ? 'page' : null }, Mb.ic(n[1]), n[2]); }));
    top.appendChild(h('div', { class: 'mb-top-in' }, brand, nav, h('div', { id: 'mb-slot' })));
    paintTop();
    // 폰: 홈과 같은 아래 메뉴 (마이페이지 = 내 계정 설정)
    if (!document.getElementById('mb-tab')) {
      var on = key === 'support' ? '/support' : '/account';
      var S = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
      var T = [['/', '홈', '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
        ['/services', '서비스', '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'],
        ['/support', '문의', '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'],
        ['/#help', '안내', '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'],
        ['/account', '마이', '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>']];
      var tab = h('nav', { class: 'mb-tab', id: 'mb-tab', 'aria-label': '하단 메뉴' }, T.map(function (t) { var a = h('a', { href: t[0], class: t[0] === on ? 'on' : null }); a.innerHTML = S(t[2]) + t[1]; return a; }));
      document.body.appendChild(tab);
    }
  };
  /** 제목 띠 */
  Mb.hero = function (kick, title, text, extra) {
    var art = '<svg class="art" viewBox="0 0 400 400" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><circle cx="200" cy="200" r="64"/><circle cx="200" cy="200" r="124"/><circle cx="200" cy="200" r="184"/><path d="M200 136V16M255 232l104 60M145 232 41 292" stroke-dasharray="3 5"/><circle class="fc" cx="200" cy="16" r="6"/><circle class="fc" cx="359" cy="292" r="6"/><circle class="fc" cx="41" cy="292" r="6"/></svg>';
    var el = h('section', { class: 'mb-hero' }, h('div', { class: 'mb-hero-in' }, h('span', { class: 'kick', text: kick }), h('h1', { text: title }), text ? h('p', { text: text }) : null, extra || null));
    el.insertAdjacentHTML('afterbegin', art); return el;
  };
  /** 로그인이 필요한 화면 안내 */
  Mb.gate = function (title, text) {
    return h('div', { class: 'mb-card mb-gate' }, h('div', { class: 'gi' }, Mb.ic('lock')), h('h2', { text: title }), h('p', { text: text }), h('button', { type: 'button', class: 'mb-btn pri', onclick: Mb.login }, '로그인 / 회원가입'));
  };
  g.addEventListener('pal-profile-updated', function () { if (g.palAuth) { user = g.palAuth.currentUser(); paintTop(); } });
  ready().then(function (p) {
    P = p;
    p.onAuthStateChanged(function (u) { user = u; known = true; paintTop(); listeners.slice().forEach(function (cb) { try { cb(u); } catch (e) { console.error(e); } }); });
  });

  // ---------- 요금 API ----------
  Mb.api = function (action, payload) {
    return Mb.token().then(function (token) {
      return fetch('/api/billing', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(Object.assign({ action: action }, payload || {})) });
    }).then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { r: r, j: j }; }); })
      .then(function (x) {
        if (x.r.ok && x.j && x.j.ok) return x.j;
        var c = x.j && x.j.error;
        var map = { server_misconfigured: '요금 서비스가 아직 준비 중이에요.', coupon_not_found: '없는 쿠폰이에요.', already_used: '이미 사용한 쿠폰이에요.', invalid_code: '쿠폰 번호 형식이 올바르지 않아요.', minor_payment_blocked: '만 14세 미만 회원은 유료 결제를 이용할 수 없어요.', minor_benefit_blocked: '만 14세 미만 회원은 혜택을 받을 수 없어요.', live_disabled: '실제 결제는 아직 열리지 않았어요.', invalid_token: '로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.' };
        var e = new Error((x.j && x.j.message) || map[c] || '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.'); e.code = c; throw e;
      });
  };

  // ---------- 서식 ----------
  // 아동 기록(minors/{uid})이 있어도 동의가 끝났고 만 14세(한국 시간)가 넘었으면 제한 대상이 아니에요 (서버 lib/minor.js 와 같은 기준)
  Mb.minorRestricted = function (rec) {
    if (!rec) return false;
    if (rec.status !== 'approved') return true;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(rec.birth || '')); if (!m) return true;
    var k = new Date(Date.now() + 9 * 3600e3), age = k.getUTCFullYear() - Number(m[1]);
    if (k.getUTCMonth() + 1 < Number(m[2]) || (k.getUTCMonth() + 1 === Number(m[2]) && k.getUTCDate() < Number(m[3]))) age -= 1;
    return age < 14;
  };
  Mb.fmtDate = function (ts) { return ts ? new Date(ts).toLocaleDateString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric' }) : '-'; };
  Mb.fmtTime = function (ts) { return ts ? new Date(ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };
  Mb.num = function (n) { return Number(n || 0).toLocaleString('ko-KR'); };
  Mb.errText = function (err) {
    var c = (err && err.code) || '';
    var map = { 'auth/wrong-password': '비밀번호가 맞지 않아요.', 'auth/invalid-credential': '비밀번호가 맞지 않아요.', 'auth/too-many-requests': '시도가 너무 많아요. 잠시 후 다시 해 주세요.', 'auth/requires-recent-login': '보안을 위해 다시 로그인한 뒤 시도해 주세요.', 'auth/email-already-in-use': '이미 사용 중인 이메일이에요.', 'auth/invalid-email': '이메일 형식이 올바르지 않아요.', 'auth/weak-password': '비밀번호는 6자 이상이어야 해요.', 'auth/network-request-failed': '네트워크 연결을 확인해 주세요.', 'auth/operation-not-allowed': '지금은 사용할 수 없는 기능이에요.', 'auth/popup-closed-by-user': '창이 닫혔어요.', 'auth/popup-blocked': '팝업이 차단됐어요. 허용하고 다시 눌러 주세요.' };
    return map[c] || ((err && err.message && !/^Firebase|auth\//.test(err.message)) ? err.message : '문제가 생겼어요. 잠시 후 다시 시도해 주세요.' + (c ? ' (' + c + ')' : ''));
  };
})(window);

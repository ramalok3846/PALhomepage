// 관리자 진입 잠금
// - 홈페이지 오른쪽 아래를 5번 연달아 누르면 "관리자 화면으로 갈까요?" 확인 → (설정에 따라) 비밀번호 또는 사진 암호 → 이동
// - 비밀번호/사진 암호는 관리자 화면(admin 서브도메인)에서 설정하고, 원문은 저장하지 않고 PBKDF2 해시만 저장합니다.
// 주의: 이 값은 공개 홈페이지 데이터에 들어 있어서 "관리자 주소로 가기 전의 문(가림막)"일 뿐 보안 경계가 아닙니다.
//       실제 보호는 admin 서브도메인의 Firebase 로그인 + admins 등록이 맡습니다.
(function (g) {
  'use strict';

  var ITER = 210000;
  var MIN_PASSWORD = 8, MIN_PHOTO = 4, MAX_PHOTO = 12;
  var TILES = ['🌸', '🚀', '🐳', '🍉', '🎸', '🦊', '⛰️', '🍀', '🌙', '🎈', '🐝', '☕'];
  var TILE_BG = [
    'linear-gradient(135deg,#FFD1E8,#FF9BC7)', 'linear-gradient(135deg,#C9D6FF,#8FA8FF)', 'linear-gradient(135deg,#BDF0FF,#6FD0F5)',
    'linear-gradient(135deg,#FFD6D6,#FF8E8E)', 'linear-gradient(135deg,#E6D1FF,#B58CFF)', 'linear-gradient(135deg,#FFE2B8,#FFB45E)',
    'linear-gradient(135deg,#D6E4F0,#9DB7CF)', 'linear-gradient(135deg,#CFF5D2,#7FD98A)', 'linear-gradient(135deg,#D9D4FF,#8E86E8)',
    'linear-gradient(135deg,#FFD3EA,#FF8FD0)', 'linear-gradient(135deg,#FFF1B3,#FFD43B)', 'linear-gradient(135deg,#EAD9C8,#C9A37E)'
  ];
  var LOCK_KEY = 'pal_gate_lock', MAX_FAIL = 5, LOCK_MS = 5 * 60 * 1000;

  // ---------- 해시 ----------
  function b64e(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function b64d(str) { var s = atob(str), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function canon(kind, value) {
    return kind === 'photo' ? 'ph:' + value.join('-') : 'pw:' + String(value).normalize('NFC');
  }
  async function derive(text, saltB64, iter) {
    var key = await crypto.subtle.importKey('raw', new TextEncoder().encode(text), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64d(saltB64), iterations: iter }, key, 256);
    return b64e(new Uint8Array(bits));
  }
  async function hashSecret(kind, value) {
    var salt = b64e(crypto.getRandomValues(new Uint8Array(16)));
    return { kind: kind, salt: salt, iter: ITER, hash: await derive(canon(kind, value), salt, ITER) };
  }
  async function verifySecret(secret, kind, value) {
    if (!secret || secret.kind !== kind || !secret.hash || !secret.salt || !secret.iter) return false;
    var h = await derive(canon(kind, value), secret.salt, secret.iter);
    if (h.length !== secret.hash.length) return false;
    var d = 0;
    for (var i = 0; i < h.length; i++) d |= h.charCodeAt(i) ^ secret.hash.charCodeAt(i);
    return d === 0;
  }
  // 설정이 비밀번호/사진 암호를 요구하고, 해당 종류의 값이 실제로 설정돼 있을 때만 추가 인증을 합니다.
  function needsSecret(cfg) {
    return (cfg.mode === 'password' || cfg.mode === 'photo') && !!(cfg.secret && cfg.secret.hash && cfg.secret.kind === cfg.mode);
  }

  // ---------- 이동할 주소 ----------
  function adminUrl(cfg) {
    var custom = g.PalHome && g.PalHome.safeUrl(cfg && cfg.adminUrl);
    if (custom) return custom;
    var ah = g.PalHosts && g.PalHosts.adminFor(location.hostname);
    if (ah) return 'https://' + ah + '/';
    if (/(^|\.)ramalok\.kr$/i.test(location.hostname)) return 'https://admin.ramalok.kr/';
    return '/admin';
  }

  // ---------- 잠금(시도 횟수 제한: 이 브라우저 기준) ----------
  function lockLeft() {
    try { var v = JSON.parse(localStorage.getItem(LOCK_KEY) || 'null'); return v && v.until > Date.now() ? v.until - Date.now() : 0; } catch (e) { return 0; }
  }
  function recordFail() {
    try {
      var v = JSON.parse(localStorage.getItem(LOCK_KEY) || 'null') || { n: 0, until: 0 };
      if (v.until && v.until <= Date.now()) v = { n: 0, until: 0 };
      v.n += 1;
      if (v.n >= MAX_FAIL) { v.until = Date.now() + LOCK_MS; v.n = 0; }
      localStorage.setItem(LOCK_KEY, JSON.stringify(v));
    } catch (e) {}
  }
  function clearFail() { try { localStorage.removeItem(LOCK_KEY); } catch (e) {} }

  // ---------- DOM 도우미 ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, k) || attrs[k] == null || attrs[k] === false) continue;
      if (k === 'class') el.className = attrs[k]; else if (k === 'text') el.textContent = attrs[k]; else el.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    (function add(list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c == null || c === false) continue;
        if (Array.isArray(c)) add(c); else el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    })(Array.prototype.slice.call(arguments, 2));
    return el;
  }

  var styled = false;
  function injectStyle() {
    if (styled) return;
    styled = true;
    var css = [
      '.pg-hot{position:fixed;right:0;bottom:0;width:64px;height:64px;z-index:40;background:transparent;-webkit-tap-highlight-color:transparent;touch-action:manipulation;user-select:none;-webkit-user-select:none}',
      '.pg-ov{position:fixed;inset:0;z-index:2000;display:grid;place-items:center;padding:20px;background:rgba(15,10,35,.55);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);animation:pgfade .15s ease}',
      '@keyframes pgfade{from{opacity:0}to{opacity:1}}',
      '.pg-card{width:100%;max-width:380px;max-height:92vh;overflow:auto;background:var(--card,var(--panel,#fff));color:var(--text,#241E3B);border:1px solid var(--line,#E6E1F6);border-radius:22px;box-shadow:0 24px 60px rgba(0,0,0,.35);padding:24px;font-family:var(--font,inherit);line-height:1.55;text-align:left}',
      '.pg-card h2{font-size:1.15rem;letter-spacing:-.01em;margin:0 0 6px}',
      '.pg-card p{margin:0;color:var(--muted,#6B6389);font-size:.9rem}',
      '.pg-card input[type=password]{width:100%;margin-top:14px;padding:12px 14px;border-radius:12px;border:1px solid var(--line,#E6E1F6);background:var(--card-soft,var(--panel-2,#FAF9FE));color:inherit;font:inherit;font-size:1rem}',
      '.pg-card input[type=password]:focus{outline:none;border-color:var(--primary,#7B6CDA);box-shadow:0 0 0 3px rgba(124,92,252,.2)}',
      '.pg-msg{min-height:1.4em;margin-top:10px;color:#E5485D;font-size:.84rem;font-weight:600}',
      '.pg-msg.ok{color:#2FA37E}',
      '.pg-row{display:flex;gap:10px;margin-top:16px}',
      '.pg-btn{flex:1;padding:12px 14px;border-radius:12px;font:inherit;font-weight:800;font-size:.92rem;cursor:pointer;border:1px solid var(--line,#E6E1F6);background:var(--card,var(--panel,#fff));color:inherit}',
      '.pg-btn:disabled{opacity:.5;cursor:not-allowed}',
      '.pg-btn.pri{border:0;color:#fff;background:linear-gradient(135deg,#7B6CDA,#A06BFF 50%,#E58BD9)}',
      '.pg-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px}',
      '.pg-tile{aspect-ratio:1/1;border-radius:14px;border:2px solid transparent;font-size:1.8rem;display:grid;place-items:center;cursor:pointer;padding:0;background-repeat:no-repeat;transition:transform .12s,border-color .12s,box-shadow .12s}',
      '.pg-tile:active{transform:scale(.92)}',
      '.pg-tile.on{border-color:var(--primary,#7B6CDA);box-shadow:0 0 0 3px rgba(124,92,252,.28)}',
      '.pg-dots{display:flex;gap:6px;justify-content:center;min-height:12px;margin-top:12px}',
      '.pg-dots i{width:10px;height:10px;border-radius:50%;background:var(--primary,#7B6CDA)}',
      '@media (prefers-reduced-motion:reduce){.pg-ov{animation:none}.pg-tile{transition:none}}'
    ].join('\n');
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
  }

  function openModal() {
    injectStyle();
    var prev = document.activeElement;
    var card = h('div', { class: 'pg-card' });
    var ov = h('div', { class: 'pg-ov', role: 'dialog', 'aria-modal': 'true' }, card);
    function close() { document.removeEventListener('keydown', onKey, true); ov.remove(); if (prev && prev.focus) try { prev.focus(); } catch (e) {} }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); if (api.onCancel) api.onCancel(); } }
    var api = { card: card, close: close, onCancel: null };
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) { close(); if (api.onCancel) api.onCancel(); } });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov);
    return api;
  }

  // ---------- 사진 격자 ----------
  function buildTile(i, cfg) {
    var b = h('button', { type: 'button', class: 'pg-tile', 'data-i': String(i), 'aria-label': '사진 ' + (i + 1) });
    var url = g.PalHome && g.PalHome.safeUrl(cfg && cfg.photoUrl);
    if (url) {
      b.style.backgroundImage = 'url("' + url.replace(/["\\\n\r]/g, function (c) { return encodeURIComponent(c); }) + '")';
      b.style.backgroundSize = '400% 300%';
      b.style.backgroundPosition = ((i % 4) * 100 / 3) + '% ' + (Math.floor(i / 4) * 100 / 2) + '%';
    } else {
      b.textContent = TILES[i];
      b.style.background = TILE_BG[i];
    }
    return b;
  }
  function photoGrid(cfg, onChange) {
    var seq = [];
    var dots = h('div', { class: 'pg-dots', 'aria-hidden': 'true' });
    var grid = h('div', { class: 'pg-grid', role: 'group', 'aria-label': '사진 선택' });
    function paint() {
      dots.textContent = '';
      seq.forEach(function () { dots.appendChild(h('i')); });
      if (onChange) onChange(seq.slice());
    }
    for (var i = 0; i < 12; i++) grid.appendChild(buildTile(i, cfg));
    grid.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('.pg-tile');
      if (!t || seq.length >= MAX_PHOTO) return;
      seq.push(+t.getAttribute('data-i'));
      t.classList.add('on');
      setTimeout(function () { t.classList.remove('on'); }, 160);
      paint();
    });
    return { el: h('div', null, grid, dots), value: function () { return seq.slice(); }, reset: function () { seq = []; paint(); } };
  }

  // ---------- 진입 절차 ----------
  function fmtLock(ms) { var m = Math.ceil(ms / 60000); return m + '분'; }

  function start(cfg, opts) {
    opts = opts || {};
    if (!cfg || (!cfg.enabled && !opts.test)) return;
    var go = opts.onSuccess || function () { location.assign(adminUrl(cfg)); };
    var m = openModal();

    function success() { clearFail(); m.close(); go(); }

    function stepConfirm() {
      m.card.textContent = '';
      m.card.appendChild(h('h2', { text: '관리자 화면으로 이동할까요?' }));
      m.card.appendChild(h('p', { text: opts.test ? '테스트 중이에요. 실제로 이동하지는 않아요.' : '관리자만 쓸 수 있는 화면이에요. 계속하시겠어요?' }));
      var ok = h('button', { type: 'button', class: 'pg-btn pri', text: '계속' });
      var no = h('button', { type: 'button', class: 'pg-btn', text: '취소' });
      m.card.appendChild(h('div', { class: 'pg-row' }, no, ok));
      no.addEventListener('click', m.close);
      ok.addEventListener('click', function () {
        if (!needsSecret(cfg)) return success();
        if (lockLeft() > 0) return stepLocked();
        cfg.mode === 'photo' ? stepPhoto() : stepPassword();
      });
      ok.focus();
    }

    function stepLocked() {
      m.card.textContent = '';
      m.card.appendChild(h('h2', { text: '잠시 후 다시 시도해 주세요' }));
      m.card.appendChild(h('p', { text: '인증에 여러 번 실패해서 ' + fmtLock(lockLeft()) + ' 동안 잠겼어요.' }));
      var close = h('button', { type: 'button', class: 'pg-btn', text: '닫기' });
      close.addEventListener('click', m.close);
      m.card.appendChild(h('div', { class: 'pg-row' }, close));
    }

    function failed(msgEl) {
      recordFail();
      if (lockLeft() > 0) return stepLocked();
      msgEl.textContent = '맞지 않아요. 다시 확인해 주세요.';
    }

    function stepPassword() {
      m.card.textContent = '';
      var input = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': '관리자 진입 비밀번호', placeholder: '비밀번호' });
      var msg = h('div', { class: 'pg-msg', role: 'alert' });
      var ok = h('button', { type: 'button', class: 'pg-btn pri', text: '확인' });
      var no = h('button', { type: 'button', class: 'pg-btn', text: '취소' });
      m.card.appendChild(h('h2', { text: '비밀번호를 입력하세요' }));
      m.card.appendChild(h('p', { text: '관리자 진입용 추가 인증이에요.' }));
      m.card.appendChild(input); m.card.appendChild(msg);
      m.card.appendChild(h('div', { class: 'pg-row' }, no, ok));
      no.addEventListener('click', m.close);
      var busy = false;
      async function submit() {
        if (busy || !input.value) return;
        busy = true; ok.disabled = true; msg.textContent = '';
        try {
          if (await verifySecret(cfg.secret, 'password', input.value)) return success();
          input.value = '';
          failed(msg);
        } catch (e) { msg.textContent = '확인하지 못했어요. 보안 연결(https)에서 다시 시도해 주세요.'; }
        finally { busy = false; ok.disabled = false; if (input.isConnected) input.focus(); }
      }
      ok.addEventListener('click', submit);
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
      input.focus();
    }

    function stepPhoto() {
      m.card.textContent = '';
      var msg = h('div', { class: 'pg-msg', role: 'alert' });
      var ok = h('button', { type: 'button', class: 'pg-btn pri', text: '확인', disabled: true });
      var clear = h('button', { type: 'button', class: 'pg-btn', text: '지우기' });
      var no = h('button', { type: 'button', class: 'pg-btn', text: '취소' });
      var pg = photoGrid(cfg, function (s) { ok.disabled = s.length < 1; });
      m.card.appendChild(h('h2', { text: '사진 암호를 누르세요' }));
      m.card.appendChild(h('p', { text: '정해 둔 순서대로 사진을 눌러 주세요.' }));
      m.card.appendChild(pg.el); m.card.appendChild(msg);
      m.card.appendChild(h('div', { class: 'pg-row' }, no, clear, ok));
      no.addEventListener('click', m.close);
      clear.addEventListener('click', function () { pg.reset(); msg.textContent = ''; });
      var busy = false;
      ok.addEventListener('click', async function () {
        if (busy) return;
        busy = true; ok.disabled = true; msg.textContent = '';
        try {
          if (await verifySecret(cfg.secret, 'photo', pg.value())) return success();
          pg.reset();
          failed(msg);
        } catch (e) { msg.textContent = '확인하지 못했어요. 보안 연결(https)에서 다시 시도해 주세요.'; }
        finally { busy = false; }
      });
    }

    stepConfirm();
    return m;
  }

  // 관리자 화면에서 사진 암호를 새로 정할 때: 같은 순서를 두 번 눌러야 확정됩니다.
  function setupPhoto(cfg) {
    return new Promise(function (resolve) {
      var m = openModal();
      var first = null, done = false;
      function finish(v) { if (done) return; done = true; m.close(); resolve(v); }
      m.onCancel = function () { finish(null); };
      function render() {
        m.card.textContent = '';
        var msg = h('div', { class: 'pg-msg', role: 'alert' });
        var next = h('button', { type: 'button', class: 'pg-btn pri', text: first ? '확정' : '다음', disabled: true });
        var clear = h('button', { type: 'button', class: 'pg-btn', text: '지우기' });
        var no = h('button', { type: 'button', class: 'pg-btn', text: '취소' });
        var pg = photoGrid(cfg, function (s) { next.disabled = s.length < MIN_PHOTO; });
        m.card.appendChild(h('h2', { text: first ? '한 번 더 눌러 확인해 주세요' : '사진 암호 만들기' }));
        m.card.appendChild(h('p', { text: first ? '방금 정한 순서와 똑같이 눌러 주세요.' : '사진을 ' + MIN_PHOTO + '번 이상 순서대로 눌러 주세요. 같은 사진을 여러 번 눌러도 돼요. 길수록 안전해요.' }));
        m.card.appendChild(pg.el); m.card.appendChild(msg);
        m.card.appendChild(h('div', { class: 'pg-row' }, no, clear, next));
        no.addEventListener('click', function () { finish(null); });
        clear.addEventListener('click', function () { pg.reset(); msg.textContent = ''; });
        next.addEventListener('click', function () {
          var v = pg.value();
          if (!first) { first = v; return render(); }
          if (v.join('-') !== first.join('-')) { first = null; render(); m.card.querySelector('.pg-msg').textContent = '두 번이 달라요. 처음부터 다시 정해 주세요.'; return; }
          finish(v);
        });
      }
      render();
    });
  }

  // ---------- 오른쪽 아래 5번 연타 ----------
  function installHotspot() {
    injectStyle();
    var hot = h('div', { class: 'pg-hot', 'aria-hidden': 'true' });
    document.body.appendChild(hot);
    var taps = [];
    hot.addEventListener('click', function () {
      var now = Date.now();
      taps.push(now);
      taps = taps.filter(function (t) { return now - t <= 3000; }).slice(-5);
      if (taps.length >= 5) {
        taps = [];
        var d = g.PalHome && g.PalHome.current ? g.PalHome.current() : null;
        start((d || g.PalHome.normalize(null)).gate);
      }
    });
    return hot;
  }

  g.PalGate = {
    MIN_PASSWORD: MIN_PASSWORD, MIN_PHOTO: MIN_PHOTO,
    hashSecret: hashSecret, verifySecret: verifySecret, needsSecret: needsSecret,
    adminUrl: adminUrl, start: start, setupPhoto: setupPhoto, installHotspot: installHotspot
  };

  var cs = document.currentScript;
  if (cs && cs.hasAttribute('data-hotspot')) {
    if (document.body) installHotspot(); else document.addEventListener('DOMContentLoaded', installHotspot);
  }
})(window);

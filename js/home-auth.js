// 홈페이지 로그인 · 회원 메뉴 · 약관 동의 · 내 정보/탈퇴
// - 로그인 버튼(헤더)은 home-render.js 가 그려 두고, 여기서 동작과 로그인 상태 표시를 맡습니다.
// - Firebase SDK는 처음 필요할 때(또는 이전에 로그인한 적이 있을 때)만 불러옵니다.
(function () {
  'use strict';

  var HINT = 'pal_auth_hint';
  var DBURL = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
  var DB_MOD = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
  var fbPromise = null;
  var user = null;
  var consentBusy = false;
  var openCount = 0;

  function loadFb() {
    if (!fbPromise) {
      fbPromise = Promise.all([import('/js/firebase-init.js?v=20261214b'), import(DB_MOD)]).then(function (r) {
        return { app: r[0].app, P: window.palAuth, m: r[1], db: r[1].getDatabase(r[0].app) };
      });
    }
    return fbPromise;
  }

  // ---------- 도우미 ----------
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
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var toastTimer;
  function toast(msg, ms) {
    var t = $('.au-toast');
    if (!t) { t = h('div', { class: 'au-toast', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('on'); }, ms || 2800);
  }

  function errText(err) {
    var c = (err && err.code) || '';
    var map = {
      'auth/invalid-email': '이메일 형식이 올바르지 않아요.',
      'auth/missing-password': '비밀번호를 입력해 주세요.',
      'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않아요. Google 로 가입한 계정이라면 "Google 로 계속하기"를 눌러 주세요.',
      'auth/account-exists-with-different-credential': '이 이메일은 이메일·비밀번호로 가입된 계정이에요. 이메일로 로그인한 뒤 내 계정에서 Google 을 연결할 수 있어요.',
      'auth/wrong-password': '이메일 또는 비밀번호가 맞지 않아요.',
      'auth/user-not-found': '이메일 또는 비밀번호가 맞지 않아요.',
      'auth/too-many-requests': '시도가 너무 많아요. 잠시 후 다시 해 주세요.',
      'auth/network-request-failed': '네트워크 연결을 확인해 주세요.',
      'auth/popup-closed-by-user': '로그인 창이 닫혔어요.',
      'auth/cancelled-popup-request': '로그인 창이 닫혔어요.',
      'auth/popup-blocked': '팝업이 차단됐어요. 팝업을 허용하고 다시 눌러 주세요.',
      'auth/unauthorized-domain': '이 주소에서는 Google 로그인을 쓸 수 없어요. (Firebase 승인된 도메인에 없어요)',
      'auth/user-disabled': '사용이 중지된 계정이에요. 문의해 주세요.',
      'auth/requires-recent-login': '보안을 위해 다시 로그인한 뒤 시도해 주세요.',
      'auth/operation-not-allowed': '이 로그인 방식은 지금 사용할 수 없어요.'
    };
    return map[c] || ((err && err.message && !/^Firebase|auth\//.test(err.message)) ? err.message : '문제가 생겼어요. 잠시 후 다시 시도해 주세요.' + (c ? ' (' + c + ')' : ''));
  }

  var GOOGLE_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  function googleBtn(label) {
    var b = h('button', { type: 'button', class: 'au-btn' });
    b.innerHTML = GOOGLE_SVG + '<span></span>';
    b.lastChild.textContent = label;
    return b;
  }

  // ---------- 모달 ----------
  function openModal() {
    var prev = document.activeElement;
    var card = h('div', { class: 'au-card', role: 'dialog', 'aria-modal': 'true' });
    var bd = h('div', { class: 'au-brand', 'aria-hidden': 'true' }); bd.innerHTML = '<span class="au-mark">P</span><span>PAL</span>'; card.appendChild(bd);
    var ov = h('div', { class: 'au-ov' }, card);
    openCount++;
    function close() { document.removeEventListener('keydown', onKey, true); ov.remove(); openCount--; if (prev && prev.focus) try { prev.focus(); } catch (e) {} }
    function onKey(e) { if (e.key === 'Escape' && !api.locked) { e.stopPropagation(); close(); } }
    var api = { card: card, close: close, locked: false };
    ov.addEventListener('mousedown', function (e) { if (e.target === ov && !api.locked) close(); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov);
    return api;
  }
  function xBtn(m) { var x = h('button', { type: 'button', class: 'au-x', 'aria-label': '닫기' }); x.addEventListener('click', m.close); return x; }

  // ---------- 헤더 표시 ----------
  function initial(u) { return (u.displayName || u.email || 'U').trim().charAt(0).toUpperCase(); }
  function avatar(u) {
    var av = h('span', { class: 'au-av' });
    if (u.photoURL) {
      var img = h('img', { src: u.photoURL, alt: '', referrerpolicy: 'no-referrer' });
      img.addEventListener('error', function () { av.textContent = initial(u); });
      av.appendChild(img);
    } else av.textContent = initial(u);
    return av;
  }
  function renderSlot() {
    var slot = $('.auth-slot');
    if (!slot) return;
    slot.textContent = '';
    if (!user) { slot.appendChild(h('button', { type: 'button', class: 'auth-btn', 'data-auth': 'login', text: '로그인' })); return; }
    var name = user.displayName || (user.email || '').split('@')[0] || '회원';
    slot.appendChild(h('button', { type: 'button', class: 'auth-chip', 'data-auth': 'menu', 'aria-haspopup': 'true', 'aria-expanded': 'false' }, avatar(user), h('span', { class: 'nm', text: name })));
    var big = avatar(user); big.classList.add('lg');
    var item = function (act, label, sub, path) { return h('button', { type: 'button', class: 'mi', 'data-auth': act }, h('span', { class: 'mi-ic', 'aria-hidden': 'true' }, svg(path)), h('span', { class: 'mi-t' }, h('b', { text: label }), sub ? h('small', { text: sub }) : null)); };
    var menu = h('div', { class: 'auth-menu big', hidden: true },
      h('div', { class: 'who' }, big, h('div', { class: 'wh' }, h('b', { text: name }), h('span', { text: user.email || '' }))),
      h('div', { class: 'mi-list' },
        item('me', '내 계정', '프로필 · 닉네임 · 사진 변경', 'M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'),
        item('security', '보안 · 로그인 방법', '비밀번호 · 구글 연결', 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'),
        item('billing', '내 요금제 · 크레딧', '쿠폰 등록 · 사용 내역', 'M3 7h18v10H3zM3 11h18'),
        item('notify', '알림 · 화면 설정', '메일 알림 · 테마', 'M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0'),
        h('button', { type: 'button', class: 'mi adm', 'data-auth': 'admin', hidden: true }, h('span', { class: 'mi-ic', 'aria-hidden': 'true' }, svg('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .5-1-1 .5-2-3-1-1 2h-1.5l-1-2-3 1 .5 2-1 1-2-.5-1 3 2 1v1.5l-2 1 1 3 2-.5 1 1-.5 2 3 1 1-2h1.5l1 2 3-1-.5-2 1-1 2 .5 1-3-2-1z')), h('span', { class: 'mi-t' }, h('b', { text: '관리 메뉴' }), h('small', { text: '관리자 화면으로 이동' })))),
      h('div', { class: 'mi-foot' },
        h('button', { type: 'button', class: 'out-btn', 'data-auth': 'logout' }, svg('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9'), '로그아웃'),
        h('button', { type: 'button', class: 'sw-btn', 'data-auth': 'switch', text: '다른 계정으로 로그인' })));
    slot.appendChild(menu);
    // 관리자 계정이면 '관리 메뉴'를 보여요 (admins/{uid} === true)
    try { user.getIdToken().then(function (t) { return fetch(DBURL + '/admins/' + user.uid + '.json?auth=' + encodeURIComponent(t)); }).then(function (r) { return r.ok ? r.json() : null; }).then(function (v) { var ab = menu.querySelector('.adm'); if (ab && v === true) ab.hidden = false; }).catch(function () {}); } catch (e) {}
  }
  function svg(d) { var n = 'http://www.w3.org/2000/svg', s = document.createElementNS(n, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '20'); s.setAttribute('height', '20'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.9'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); var p = document.createElementNS(n, 'path'); p.setAttribute('d', d); s.appendChild(p); return s; }
  document.addEventListener('pal-home-mounted', renderSlot);
  window.addEventListener('pal-profile-updated', function () { if (window.palAuth) { user = window.palAuth.currentUser(); renderSlot(); } });

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-auth]');
    var menu = $('.auth-menu');
    if (!t) { if (menu && !menu.hidden && !e.target.closest('.auth-slot')) menu.hidden = true; return; }
    var a = t.getAttribute('data-auth');
    if (a === 'login') { if (window.PalSSO) window.PalSSO.login(); else openLogin(); }
    else if (a === 'menu') { if (menu) { menu.hidden = !menu.hidden; t.setAttribute('aria-expanded', String(!menu.hidden)); } }
    else if (a === 'me') { if (menu) menu.hidden = true; location.href = '/account'; }
    else if (a === 'billing') { if (menu) menu.hidden = true; location.href = '/billing'; }
    else if (a === 'security') { if (menu) menu.hidden = true; location.href = '/account#security'; }
    else if (a === 'notify') { if (menu) menu.hidden = true; location.href = '/account#notify'; }
    else if (a === 'admin') { if (menu) menu.hidden = true; window.open('https://admin.ramalok.kr/', '_blank', 'noopener'); }
    else if (a === 'switch') { if (menu) menu.hidden = true; if (window.PalSSO) window.PalSSO.login({ prompt: 'login' }); }
    else if (a === 'logout') { if (menu) menu.hidden = true; doLogout(); }
  });

  // ---------- 로그인 ----------
  function signupAllowed() { try { return window.PalHome.current().auth.signup !== false; } catch (e) { return true; } }

  function openLogin() {
    if ($('.au-card[data-kind="login"]')) return;
    var m = openModal();
    m.card.setAttribute('data-kind', 'login');
    var mode = 'login';
    var email = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email', placeholder: 'name@example.com', 'aria-label': '이메일' });
    var pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: '비밀번호', 'aria-label': '비밀번호' });
    var msg = h('div', { class: 'au-msg', role: 'alert' });
    var title = h('h2', { text: '로그인' });
    var sub = h('p', { class: 'au-sub', text: 'PAL 계정으로 로그인하세요.' });
    var pwFld = h('label', { class: 'au-fld' }, h('span', { text: '비밀번호' }), pw);
    var submit = h('button', { type: 'submit', class: 'au-btn pri', text: '로그인' });
    var g = googleBtn('Google로 로그인');
    var orEl = h('div', { class: 'au-or', text: '또는' });
    var toggleReset = h('button', { type: 'button', text: '비밀번호를 잊으셨나요?' });
    var links = h('div', { class: 'au-links' }, toggleReset, signupAllowed() ? h('a', { href: '/signup', text: '회원가입' }) : null);

    function setMode(next) {
      mode = next; msg.textContent = '';
      var reset = mode === 'reset';
      title.textContent = reset ? '비밀번호 재설정' : '로그인';
      sub.textContent = reset ? '가입한 이메일로 재설정 링크를 보내 드려요.' : 'PAL 계정으로 로그인하세요.';
      pwFld.hidden = reset; g.hidden = reset; orEl.hidden = reset;
      submit.textContent = reset ? '재설정 메일 보내기' : '로그인';
      toggleReset.textContent = reset ? '로그인으로 돌아가기' : '비밀번호를 잊으셨나요?';
    }
    function busy(on) { [submit, g, toggleReset].forEach(function (b) { b.disabled = on; }); }
    function say(text, ok) { msg.textContent = text; msg.className = 'au-msg' + (ok ? ' ok' : ''); }

    var form = h('form', { novalidate: true }, h('label', { class: 'au-fld' }, h('span', { text: '이메일' }), email), pwFld, msg, submit);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var em = email.value.trim();
      if (!em) return say('이메일을 입력해 주세요.');
      if (mode === 'login' && !pw.value) return say('비밀번호를 입력해 주세요.');
      busy(true); say('');
      loadFb().then(function (fb) {
        if (mode === 'reset') return fb.P.resetPassword(em).then(function () { say('재설정 메일을 보냈어요. 메일함(스팸함 포함)을 확인해 주세요.', true); });
        return fb.P.signIn(em, pw.value).then(function () { m.close(); toast('로그인했어요.'); });
      }).catch(function (err) { say(errText(err)); }).then(function () { busy(false); });
    });
    toggleReset.addEventListener('click', function () { setMode(mode === 'reset' ? 'login' : 'reset'); });
    g.addEventListener('click', function () {
      busy(true); say('');
      loadFb().then(function (fb) { return fb.P.signInWithGoogle(); })
        .then(function () { m.close(); toast('로그인했어요.'); })
        .catch(function (err) { say(errText(err)); }).then(function () { busy(false); });
    });

    m.card.appendChild(xBtn(m)); m.card.appendChild(title); m.card.appendChild(sub);
    m.card.appendChild(form); m.card.appendChild(orEl); m.card.appendChild(g); m.card.appendChild(links);
    email.focus();
    loadFb().catch(function () {}); // 미리 불러와 두면 로그인이 더 빨라요
  }

  // ---------- 로그아웃 ----------
  function doLogout() {
    if (window.PalSSO && window.PalSSO.logout) { window.PalSSO.logout({ page: true, service: 'home' }); return; } // 통합 로그아웃 화면(/logout)에서 안내하고 돌아와요
    loadFb().then(function (fb) { return fb.P.signOut(); }).then(function () { toast('로그아웃했어요.'); }).catch(function (err) { toast(errText(err)); });
  }

  // ---------- 약관 동의(가입 후 처음 로그인했거나 약관이 바뀐 경우) ----------
  function consentList(state, onChange) {
    var all = h('input', { type: 'checkbox', id: 'cs-all' });
    var boxes = {};
    var list = h('div', { class: 'cs-list' }, h('div', { class: 'cs-item all' }, h('label', null, all, h('span', { text: '전체 동의' }))));
    window.PalConsent.ITEMS.forEach(function (it) {
      var cb = h('input', { type: 'checkbox', 'data-consent': it.id });
      boxes[it.id] = cb;
      var row = h('div', { class: 'cs-item' },
        h('label', null, cb, h('span', null, h('span', { class: 'cs-tag ' + (it.required ? 'req' : 'opt'), text: it.required ? '필수' : '선택' }), it.label)));
      if (it.link) row.appendChild(h('a', { class: 'cs-more', href: it.link, target: '_blank', rel: 'noopener', text: it.linkLabel || '자세히 보기' }));
      if (it.detail) {
        var ul = h('ul', { class: 'cs-detail', hidden: true }, it.detail.map(function (d) { return h('li', { text: d }); }));
        var more = h('button', { type: 'button', class: 'cs-more', text: '내용 보기' });
        more.addEventListener('click', function () { ul.hidden = !ul.hidden; more.textContent = ul.hidden ? '내용 보기' : '내용 접기'; });
        row.appendChild(more); row.appendChild(ul);
      }
      list.appendChild(row);
    });
    function sync() {
      Object.keys(boxes).forEach(function (k) { state[k] = boxes[k].checked; });
      all.checked = Object.keys(boxes).every(function (k) { return boxes[k].checked; });
      onChange();
    }
    all.addEventListener('change', function () { Object.keys(boxes).forEach(function (k) { boxes[k].checked = all.checked; }); sync(); });
    Object.keys(boxes).forEach(function (k) { boxes[k].addEventListener('change', sync); });
    return list;
  }

  function ensureConsent(u) {
    if (consentBusy) return;
    consentBusy = true;
    loadFb().then(function (fb) {
      return fb.m.get(fb.m.ref(fb.db, 'users/' + u.uid + '/consent')).then(function (snap) {
        if (window.PalConsent.isCurrent(snap.val()) || (window.PalConsent.status && window.PalConsent.status(snap.val()) === 'overdue')) return;
        openConsent(fb, u);
      });
    }).catch(function () { /* 읽지 못하면 다음 접속 때 다시 확인합니다 */ }).then(function () { consentBusy = false; });
  }

  function openConsent(fb, u) {
    var m = openModal(); m.locked = true;
    var state = {};
    var ok = h('button', { type: 'button', class: 'au-btn pri', text: '동의하고 계속', disabled: true });
    var no = h('button', { type: 'button', class: 'au-btn', text: '동의하지 않고 로그아웃' });
    var msg = h('div', { class: 'au-msg', role: 'alert' });
    var ageBox = h('div', null);
    var gate = null;
    function refresh() { ok.disabled = !(window.PalConsent.requiredOk(state) && (!gate || gate.valid())); }
    var list = consentList(state, refresh);
    m.card.appendChild(h('h2', { text: '약관에 동의해 주세요' }));
    m.card.appendChild(h('p', { class: 'au-sub', text: '서비스를 이용하려면 아래 내용을 확인하고 동의해 주세요.' }));
    m.card.appendChild(ageBox); m.card.appendChild(list); m.card.appendChild(msg); m.card.appendChild(h('div', { class: 'au-row' }, no, ok));
    if (window.PalAgeGate) gate = window.PalAgeGate.build(ageBox, { ownEmail: function () { return u.email || ''; }, onChange: refresh });
    ok.addEventListener('click', function () {
      ok.disabled = true;
      var av = gate ? gate.value() : null;
      var via = (u.providerData && u.providerData[0] && u.providerData[0].providerId === 'google.com') ? 'google' : 'login';
      fb.m.set(fb.m.ref(fb.db, 'users/' + u.uid + '/consent'), window.PalConsent.record(state, via, av))
        .then(function () {
          if (av && av.minor) {
            // 만 14세 미만: 법정대리인에게 동의 요청을 보내고, 동의 전에는 로그아웃해요
            return window.PalMinor.request(fb.P, fb.m, fb.db, u, av).then(function () {
              m.locked = false; m.close(); fb.P.signOut();
              toast('만 14세 미만은 보호자의 동의가 필요해요. 보호자 이메일로 동의 요청을 보냈어요.');
            });
          }
          m.locked = false; m.close(); toast('동의가 저장됐어요.');
        })
        .catch(function () { msg.textContent = '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'; refresh(); });
    });
    no.addEventListener('click', function () { m.locked = false; m.close(); fb.P.signOut(); });
  }

  // ---------- 내 정보 / 탈퇴 ----------
  function providers(u) { return (u.providerData || []).map(function (p) { return p.providerId; }); }

  // ---------- 내 요금제 · 크레딧 · 쿠폰 ----------
  var PLANS_URL = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/plans.json';
  function billingApi(action, payload) {
    return loadFb().then(function (fb) { return fb.P.getIdToken(false); }).then(function (token) {
      return fetch('/api/billing', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(Object.assign({ action: action }, payload || {})) });
    }).then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { r: r, j: j }; }); })
      .then(function (x) {
        if (x.r.ok && x.j && x.j.ok) return x.j;
        var c = x.j && x.j.error, e = new Error((x.j && x.j.message) || ({ server_misconfigured: '요금 서비스가 아직 준비 중이에요.', coupon_not_found: '없는 쿠폰이에요.', already_used: '이미 사용한 쿠폰이에요.', invalid_code: '쿠폰 번호 형식이 올바르지 않아요.' }[c]) || (x.r.status === 404 ? '요금 서비스가 아직 준비 중이에요.' : '요청에 실패했어요.'));
        e.code = c; throw e;
      });
  }
  function openBilling() {
    if (!user) return;
    var m = openModal();
    var body = h('div', null, h('p', { class: 'au-sub', text: '불러오는 중…' }));
    m.card.appendChild(xBtn(m));
    m.card.appendChild(h('h2', { text: '내 요금제 · 크레딧' }));
    m.card.appendChild(body);
    var plans = {}, payCfg = {};
    function draw(d) {
      var b = d.billing, nm = (plans[b.plan] && plans[b.plan].name) || (b.plan === 'free' ? '무료' : b.plan);
      body.textContent = '';
      body.appendChild(h('dl', { class: 'au-kv' },
        h('dt', { text: '요금제' }), h('dd', { text: nm + (b.planUntil ? ' · ' + new Date(b.planUntil).toLocaleDateString('ko-KR') + '까지' : '') }),
        h('dt', { text: '크레딧' }), h('dd', null, h('b', { text: Number(b.credits || 0).toLocaleString('ko-KR') }))));
      if (b.expired) body.appendChild(h('p', { class: 'au-sub', text: '이용 중이던 요금제 기간이 끝나 무료로 돌아왔어요. 크레딧은 그대로예요.' }));
      var code = h('input', { type: 'text', maxlength: '32', placeholder: '쿠폰 번호', autocomplete: 'off', 'aria-label': '쿠폰 번호', style: 'text-transform:uppercase' });
      var msg = h('div', { class: 'au-msg', role: 'alert' });
      var go = h('button', { type: 'button', class: 'au-btn pri', text: '쿠폰 등록' });
      function run() {
        if (!code.value.trim()) return;
        go.disabled = true; msg.textContent = '';
        billingApi('redeem', { code: code.value }).then(function (r) { toast('쿠폰을 등록했어요: ' + r.applied.join(', ')); return billingApi('me').then(draw); })
          .catch(function (e) { msg.textContent = e.message; msg.className = 'au-msg'; go.disabled = false; });
      }
      go.addEventListener('click', run); code.addEventListener('keydown', function (e) { if (e.key === 'Enter') run(); });
      body.appendChild(h('div', { class: 'au-sec' }, h('h3', { text: '쿠폰 등록' }), h('label', { class: 'au-fld' }, h('span', { text: '쿠폰 번호' }), code), go, msg));
      var vis = Object.keys(plans).filter(function (k) { return plans[k] && plans[k].visible !== false; }).sort(function (a, c) { return (plans[a].order || 0) - (plans[c].order || 0); });
      if (vis.length) {
        var wrap = h('div', { class: 'au-sec' }, h('h3', { text: '요금제' }));
        vis.forEach(function (k) {
          var p = plans[k], live = payCfg && payCfg.mode === 'live';
          var sub = h('button', { type: 'button', class: 'au-btn', 'data-pay': k, text: b.plan === k ? '이용 중' : (live ? 'Google Pay로 결제' : '결제 준비 중'), disabled: b.plan === k || !live });
          sub.addEventListener('click', function () {
            if (!window.PalGPay) { toast('결제 도우미를 불러오지 못했어요.'); return; }
            sub.disabled = true;
            window.PalGPay.pay({ test: false, cfg: payCfg, price: p.price, label: p.name })
              .then(function (token) { return billingApi('pay', { plan: k, token: token }); })
              .then(function () { toast('결제가 완료됐어요.'); return billingApi('me').then(draw); })
              .catch(function (e) { toast(e.canceled ? e.message : (e.code === 'payment_gateway_not_configured' || e.code === 'payment_not_implemented' || e.code === 'live_disabled' ? '결제는 곧 열려요. 지금은 쿠폰으로 이용해 주세요.' : e.message)); sub.disabled = false; });
          });
          wrap.appendChild(h('div', { class: 'bl-plan', style: 'border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px' },
            h('b', { text: p.name + ' · ' + (p.price ? Number(p.price).toLocaleString('ko-KR') + '원' : '무료') }),
            h('div', { class: 'au-sub', style: 'margin:2px 0 8px', text: (p.credits ? '크레딧 ' + p.credits + ' · ' : '') + ((p.perks || []).join(' · ') || '') }), sub));
        });
        body.appendChild(wrap);
      }
      if (d.ledger && d.ledger.length) {
        var lg = h('div', { class: 'au-sec' }, h('h3', { text: '최근 내역' }));
        d.ledger.slice(0, 8).forEach(function (l) { lg.appendChild(h('div', { class: 'au-sub', style: 'margin:0 0 4px', text: new Date(l.ts).toLocaleDateString('ko-KR') + ' · ' + (l.delta > 0 ? '+' : '') + l.delta + ' · ' + (l.reason || '') })); });
        body.appendChild(lg);
      }
    }
    fetch(PLANS_URL.replace('plans.json', 'paymentConfig.json'), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) { payCfg = c || {}; }).catch(function () {})
      .then(function () { return fetch(PLANS_URL, { cache: 'no-store' }); }).then(function (r) { return r.ok ? r.json() : null; }).then(function (p) { plans = p || {}; }).catch(function () {})
      .then(function () { return billingApi('me'); }).then(draw)
      .catch(function (e) { body.textContent = ''; body.appendChild(h('p', { class: 'au-sub', text: e.message })); });
  }

  function openProfile() {
    if (!user) return;
    var u = user, ids = providers(u), hasPw = !ids.length || ids.indexOf('password') > -1;
    var m = openModal();
    var name = h('input', { type: 'text', maxlength: '40', value: u.displayName || '', 'aria-label': '이름' });
    var msg = h('div', { class: 'au-msg', role: 'alert' });
    var save = h('button', { type: 'button', class: 'au-btn', text: '이름 저장' });
    function say(t, ok) { msg.textContent = t; msg.className = 'au-msg' + (ok ? ' ok' : ''); }
    save.addEventListener('click', function () {
      save.disabled = true;
      loadFb().then(function (fb) { return fb.P.updateDisplayName(name.value.trim()); })
        .then(function () { user = window.palAuth.currentUser(); renderSlot(); say('이름을 저장했어요.', true); })
        .catch(function (e) { say(errText(e)); }).then(function () { save.disabled = false; });
    });
    var L = { password: '이메일/비밀번호', 'google.com': 'Google' };
    var created = u.metadata && u.metadata.creationTime ? new Date(u.metadata.creationTime).toLocaleDateString('ko-KR') : '-';
    m.card.appendChild(xBtn(m));
    m.card.appendChild(h('h2', { text: '내 정보' }));
    m.card.appendChild(h('div', { style: 'display:flex;align-items:center;gap:12px;margin:10px 0 14px' }, avatar(u), h('div', null, h('b', { text: u.displayName || '(이름 없음)' }), h('div', { class: 'au-sub', style: 'margin:0', text: u.email || '' }))));
    m.card.appendChild(h('label', { class: 'au-fld' }, h('span', { text: '이름' }), name));
    m.card.appendChild(save);
    m.card.appendChild(msg);
    m.card.appendChild(h('dl', { class: 'au-kv' },
      h('dt', { text: '로그인 방식' }), h('dd', { text: (ids.length ? ids.map(function (i) { return L[i] || i; }) : ['이메일/비밀번호']).join(' · ') }),
      h('dt', { text: '가입일' }), h('dd', { text: created }),
      h('dt', { text: '이메일 인증' }), h('dd', { text: u.emailVerified ? '인증됨' : '아직 인증 전' })));

    if (hasPw) {
      var sec = h('div', { class: 'au-sec' }, h('h3', { text: '비밀번호 · 인증' }));
      var rst = h('button', { type: 'button', class: 'au-btn', text: '비밀번호 재설정 메일 받기' });
      rst.addEventListener('click', function () {
        rst.disabled = true;
        loadFb().then(function (fb) { return fb.P.resetPassword(u.email); }).then(function () { say(u.email + ' 로 재설정 메일을 보냈어요.', true); })
          .catch(function (e) { say(errText(e)); }).then(function () { rst.disabled = false; });
      });
      sec.appendChild(rst);
      if (!u.emailVerified) {
        var ver = h('button', { type: 'button', class: 'au-btn', style: 'margin-top:8px', text: '이메일 인증 메일 다시 보내기' });
        ver.addEventListener('click', function () {
          ver.disabled = true;
          loadFb().then(function (fb) { return fb.P.sendVerificationEmail(); }).then(function () { say('인증 메일을 보냈어요.', true); })
            .catch(function (e) { say(errText(e)); }).then(function () { ver.disabled = false; });
        });
        sec.appendChild(ver);
      }
      m.card.appendChild(sec);
    }
    var del = h('button', { type: 'button', class: 'au-btn danger', text: '회원 탈퇴' });
    del.addEventListener('click', function () { m.close(); openDelete(); });
    m.card.appendChild(h('div', { class: 'au-sec' }, h('h3', { text: '계정 삭제' }), del));
  }

  function openDelete() {
    if (!user) return;
    var u = user, ids = providers(u), hasPw = !ids.length || ids.indexOf('password') > -1;
    var m = openModal();
    var word = h('input', { type: 'text', placeholder: '탈퇴', 'aria-label': '확인 문구', autocomplete: 'off' });
    var pw = hasPw ? h('input', { type: 'password', autocomplete: 'current-password', placeholder: '현재 비밀번호', 'aria-label': '현재 비밀번호' }) : null;
    var msg = h('div', { class: 'au-msg', role: 'alert' });
    var go = h('button', { type: 'button', class: 'au-btn danger', text: '탈퇴하기' });
    var cancel = h('button', { type: 'button', class: 'au-btn', text: '취소' });
    m.card.appendChild(h('h2', { text: '정말 탈퇴할까요?' }));
    m.card.appendChild(h('p', { class: 'au-sub', text: '계정과 저장된 정보가 삭제되고 되돌릴 수 없어요. 같은 이메일로 다시 가입은 할 수 있어요.' }));
    m.card.appendChild(h('label', { class: 'au-fld' }, h('span', { text: '확인을 위해 "탈퇴"를 입력해 주세요' }), word));
    if (pw) m.card.appendChild(h('label', { class: 'au-fld' }, h('span', { text: '현재 비밀번호' }), pw));
    else m.card.appendChild(h('p', { class: 'au-sub', text: '탈퇴하기를 누르면 Google 계정으로 한 번 더 확인해요.' }));
    m.card.appendChild(msg); m.card.appendChild(h('div', { class: 'au-row' }, cancel, go));
    cancel.addEventListener('click', m.close);
    go.addEventListener('click', function () {
      if (word.value.trim() !== '탈퇴') { msg.textContent = '"탈퇴"라고 입력해 주세요.'; return; }
      if (pw && !pw.value) { msg.textContent = '현재 비밀번호를 입력해 주세요.'; return; }
      go.disabled = cancel.disabled = true; m.locked = true; msg.textContent = '';
      var uid = u.uid;
      loadFb().then(function (fb) {
        // 1) 다시 인증 → 2) 내 DB 기록 정리 → 3) Firebase Auth 계정 삭제 (인증이 실패하면 아무것도 지우지 않아요)
        return (pw ? fb.P.reauthenticateWithPassword(pw.value) : fb.P.reauthenticateWithGoogle()).then(function () {
          var paths = ['users/' + uid, 'pal_canva/meta/' + uid, 'pal_canva/data/' + uid, 'pal_canva/billing/' + uid];
          return Promise.all(paths.map(function (p) { return fb.m.set(fb.m.ref(fb.db, p), null).catch(function () {}); }));
        }).then(function () { return fb.P.deleteCurrentUser(); });
      }).then(function () {
        try { localStorage.removeItem(HINT); } catch (e) {}
        m.locked = false; m.close(); toast('탈퇴가 완료됐어요. 이용해 주셔서 감사합니다.');
      }).catch(function (err) {
        m.locked = false; go.disabled = cancel.disabled = false;
        msg.textContent = (err && (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential')) ? '비밀번호가 맞지 않아요.' : errText(err);
      });
    });
  }

  // ---------- PAL 아이디 자동 만들기 ----------
  // 아이디가 없는 회원은 서버가 이메일 앞부분으로 만들어요. 이 브라우저에서 한 번만 확인하고, 자동으로 만든 아이디면 알려 줘요.
  function ensureId(u) {
    var KEY = 'pal_id_seen';
    try { if (localStorage.getItem(KEY) === u.uid) return; } catch (e) { return; }
    u.getIdToken().then(function (t) {
      return fetch('/api/account', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: JSON.stringify({ action: 'id_get' }), cache: 'no-store' });
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.id) return; // 아직 못 만들었으면(동의 전 등) 다음에 다시 확인해요
      try { localStorage.setItem(KEY, u.uid); } catch (e) {}
      if (j.auto) toast('내 PAL 아이디는 ' + j.id + '@ramalok.kr 이에요. 내 계정에서 바꿀 수 있어요.', 6000);
    }).catch(function () {});
  }

  // ---------- 시작 ----------
  function attachState() {
    loadFb().then(function (fb) {
      fb.P.onAuthStateChanged(function (u) {
        user = u;
        renderSlot();
        try { if (u) localStorage.setItem(HINT, '1'); else localStorage.removeItem(HINT); } catch (e) {}
        if (u) { ensureConsent(u); ensureId(u); }
      });
    }).catch(function () {});
  }

  var wantsLogin = /[?&]login=1\b/.test(location.search) || location.hash === '#login';
  var hinted = false;
  try { hinted = localStorage.getItem(HINT) === '1'; } catch (e) {}
  var attached = false;
  function attachOnce() { if (!attached) { attached = true; attachState(); } }
  if (hinted || wantsLogin) attachOnce();
  else {
    document.addEventListener('click', function once(e) {
      if (e.target.closest && e.target.closest('[data-auth="login"]')) { document.removeEventListener('click', once, true); attachOnce(); }
    }, true);
    // 다른 PAL 서비스·통합 로그인 화면에서 이미 로그인했을 수도 있으니, 이 브라우저에 Firebase 로그인 저장소가 있으면 상태를 확인한다.
    try {
      if (window.indexedDB && indexedDB.databases) indexedDB.databases().then(function (l) {
        if (l.some(function (d) { return d.name === 'firebaseLocalStorageDb'; })) attachOnce();
      }, function () {});
    } catch (e) {}
  }
  if (wantsLogin) setTimeout(function () { if (window.PalSSO) window.PalSSO.login(); else openLogin(); }, 200);
  window.addEventListener('pal-idle-logout', function () { toast('활동이 없어 안전을 위해 로그아웃했어요.'); });
})();

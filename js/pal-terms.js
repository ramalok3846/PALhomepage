/* 약관·처리방침 개정 알림과 재동의.
 * · 큰 배너: 개정 공지(동의 마감까지). 이미 동의한 회원에게는 안 보여요.
 * · 팝업: 로그인한 회원 중 새 버전에 동의하지 않은 사람에게 로그인할 때마다(브라우저를 새로 열 때마다) 알려요.
 *   마감 전 = "나중에" 가능 / 마감 뒤 = 동의해야 이용 가능(로그아웃·탈퇴만 가능)
 * 버전·시행일·마감일은 js/consent.js 한 곳에서 바꿔요. 다음 개정 때는 아래 CHANGES 요약도 바꿔요. */
(function () {
  'use strict';
  if (window.__palTerms || window.top !== window) return;
  window.__palTerms = true;
  var DB = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
  var CHANGES = [
    'PAL이 LAGO AI를 흡수 통합해요. LAGO AI는 PAL의 서비스가 되고, 회원 정보는 PAL로 이전돼요.',
    'PAL Mail(외부 메일) · PAL Drive 이용과 국외 이전 안내가 추가됐어요.',
    '만 14세 미만 자녀 보호(보호자 설정) 내용이 추가됐어요.'
  ];
  var path = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '') || '/';
  var NO_POPUP = /^\/(login|login-g|signup|logout|sso-bridge|reset-password|verify-email|guardian|terms|privacy|refund|palmail\/terms|devtools-blocked)(\/|$)/;
  var BANNER_ON = /^\/($|account|services|billing|support|home-classic|mobile|m$|terms|privacy|refund)/;
  var GATED = /^\/(pal-login|palmail|paldrive)(\/(?!(terms|share)(\/|$))|$)/.test(path); // 새 약관 대상 서비스: 유예 중에도 동의 전에는 못 써요
  if (/^(drive|mail)\.ramalok\.kr$/.test(location.hostname) && !/\/(terms|share)(\/|\.|$)/.test(path)) GATED = true; // 전용 주소(drive.·mail.)
  var user = null, bannerEl = null, modal = null;

  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} return null; }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function dateText(ms) { var d = new Date(ms + 9 * 3600000); return d.getUTCFullYear() + '년 ' + (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일'; }
  function style() {
    if (document.getElementById('pal-terms-css')) return;
    var P = 'var(--primary,#7B6CDA)';
    var s = el('style', { id: 'pal-terms-css', text:
      '.pt-ban{background:' + P + ';color:#fff;padding:18px 20px;font-family:inherit;line-height:1.6;position:relative;z-index:50}' +
      '.pt-ban-in{max-width:1000px;margin:0 auto;display:flex;flex-wrap:wrap;gap:10px 20px;align-items:center;justify-content:space-between}' +
      '.pt-ban b{display:block;font-size:1.15rem}.pt-ban span{font-size:.92rem}' +
      '.pt-ban a{display:inline-block;background:#fff;color:#4b3fa8;font-weight:800;border-radius:999px;padding:8px 16px;margin-right:6px;text-decoration:none;font-size:.88rem}' +
      '.pt-ov{position:fixed;inset:0;z-index:2147483200;background:rgba(20,16,40,.6);display:grid;place-items:center;padding:16px}' +
      '.pt-box{background:#fff;color:#251f3f;border-radius:22px;max-width:480px;width:100%;max-height:90vh;overflow:auto;padding:26px 22px;font-size:.93rem;line-height:1.65;box-shadow:0 20px 60px rgba(0,0,0,.35);text-align:left}' +
      '.pt-box h2{font-size:1.25rem;margin:0 0 8px}.pt-box ul{margin:10px 0 12px 1.2em;padding:0;list-style:disc}' +
      '.pt-box .pt-dl{background:#f1effb;border-radius:12px;padding:10px 12px;font-weight:700;margin:10px 0}' +
      '.pt-box label{display:flex;gap:8px;align-items:flex-start;margin:8px 0;cursor:pointer}.pt-box label a{color:#4b3fa8;font-weight:700;margin-left:4px}' +
      '.pt-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.pt-btns button,.pt-btns a{flex:1;min-width:120px;border:1px solid #d9d4f3;background:#fff;color:#251f3f;border-radius:12px;padding:12px;font:inherit;font-weight:800;text-align:center;text-decoration:none;cursor:pointer}' +
      '.pt-btns .pri{background:' + P + ';border-color:' + P + ';color:#fff}.pt-btns .pri:disabled{opacity:.45;cursor:default}.pt-msg{color:#b42318;min-height:1.2em;margin-top:6px}' });
    document.head.appendChild(s);
  }
  function load(cb) {
    if (window.PalConsent && window.PalConsent.status) return cb();
    var s = document.createElement('script'); s.src = '/js/consent.js?v=20261225a'; s.onload = cb; document.head.appendChild(s);
  }

  function showBanner() {
    var C = window.PalConsent;
    if (bannerEl || !BANNER_ON.test(path) || Date.now() > C.DEADLINE || !document.body) return;
    style();
    bannerEl = el('div', { class: 'pt-ban', role: 'region', 'aria-label': '약관 개정 중요 공지' }, [el('div', { class: 'pt-ban-in' }, [
      el('div', {}, [el('b', { text: '중요 · 이용약관과 개인정보처리방침이 바뀌어요 (' + dateText(C.EFFECTIVE_AT) + ' 적용)' }),
        el('span', { text: 'PAL이 LAGO AI를 흡수 통합해요. 회원은 ' + dateText(C.DEADLINE - 1) + '까지 다시 동의해 주세요. PAL Mail · PAL Drive · LAGO AI 는 동의 전까지 이용할 수 없고, 마감이 지나면 전체 이용이 제한돼요.' })]),
      el('div', {}, [el('a', { href: '/terms', text: '이용약관' }), el('a', { href: '/privacy', text: '개인정보처리방침' })])
    ])]);
    document.body.insertBefore(bannerEl, document.body.firstChild);
  }
  function hideBanner() { if (bannerEl) { bannerEl.remove(); bannerEl = null; } }
  function close() { if (modal) { modal.remove(); modal = null; document.documentElement.style.overflow = ''; } }

  function rest(u, method, body) {
    return u.getIdToken().then(function (t) {
      return fetch(DB + '/users/' + encodeURIComponent(u.uid) + '/consent.json?auth=' + encodeURIComponent(t), { method: method, cache: 'no-store', body: body ? JSON.stringify(body) : undefined });
    }).then(function (r) { if (!r.ok) throw new Error('consent ' + r.status); return r.json(); });
  }

  function open(u, prev, status, P) {
    var C = window.PalConsent, over = status === 'overdue';
    if (modal || NO_POPUP.test(path) || (over && /^\/account(\/|$)/.test(path))) return; // 탈퇴는 내 계정에서 할 수 있게 열어 둬요
    style();
    var box = function (name, href) { var c = el('input', { type: 'checkbox' }); return [c, el('label', {}, [c, el('span', { text: '(필수) ' + name }), el('a', { href: href, target: '_blank', rel: 'noopener', text: '전문 보기' })])]; };
    var t = box('바뀐 이용약관에 동의합니다', '/terms'), p = box('바뀐 개인정보 수집·이용에 동의합니다', '/privacy');
    var ok = el('button', { type: 'button', class: 'pri', text: '동의하고 계속' }); ok.disabled = true;
    var later = el('button', { type: 'button', text: over ? '로그아웃' : '나중에' });
    if (GATED && !over) later.textContent = '홈으로';
    var msg = el('div', { class: 'pt-msg', role: 'alert' });
    t[0].onchange = p[0].onchange = function () { ok.disabled = !(t[0].checked && p[0].checked); };
    ok.onclick = function () {
      ok.disabled = true; msg.textContent = '';
      var rec = C.record({ marketing: prev.marketing === true }, 'reconsent', { minor: prev.minor === true });
      rest(u, 'PUT', rec).then(function () { close(); hideBanner(); if (GATED) location.reload(); }, function () { msg.textContent = '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'; ok.disabled = false; });
    };
    later.onclick = function () {
      if (over) { P.signOut().then(function () { location.href = '/'; }); return; }
      if (GATED) { location.href = '/'; return; }
      ss('pal_terms_later', u.uid + ':' + C.VERSION); close();
    };
    modal = el('div', { class: 'pt-ov' }, [el('div', { class: 'pt-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': '약관 재동의' }, [
      el('h2', { text: over ? '약관에 동의해야 이용할 수 있어요' : '바뀐 약관에 동의해 주세요' }),
      el('div', { text: dateText(C.EFFECTIVE_AT) + '부터 적용되는 중요한 변경이에요.' }),
      el('ul', {}, CHANGES.map(function (c) { return el('li', { text: c }); })),
      el('div', { class: 'pt-dl', text: over ? '동의 기간(' + dateText(C.DEADLINE - 1) + ')이 지나 이용이 제한됐어요. 동의하면 바로 풀려요. 동의하지 않으면 탈퇴할 수 있어요.' : '동의 마감: ' + dateText(C.DEADLINE - 1) + '. 그때까지 동의하지 않으면 이용이 제한되고, 안내 후 탈퇴 처리될 수 있어요.' }),
      GATED && !over ? el('div', { class: 'pt-dl', text: '이 서비스는 새 약관에 해당해서, 동의하기 전까지는 이용할 수 없어요.' }) : null,
      t[1], p[1], msg,
      el('div', { class: 'pt-btns' }, [later, ok, over ? el('a', { href: '/account', text: '회원 탈퇴' }) : null])
    ])]);
    document.body.appendChild(modal); document.documentElement.style.overflow = 'hidden';
  }

  function watch(P) {
    P.onAuthStateChanged(function (u) {
      if (!u) { user = null; close(); ss('pal_terms_later', null); showBanner(); return; }
      user = u;
      var C = window.PalConsent;
      rest(u, 'GET').then(function (c) {
        if (user !== u) return;
        var s = C.status(c);
        if (s === 'current') { close(); hideBanner(); return; }
        if (s === 'none') return; // 동의 기록이 없는 계정은 로그인·홈의 가입 동의 창이 맡아요
        showBanner();
        if (s === 'grace' && !GATED && ss('pal_terms_later') === u.uid + ':' + C.VERSION) return;
        open(u, c, s, P);
      }).catch(function () { /* 읽지 못하면 다음 접속 때 다시 확인해요 */ });
    });
  }

  function start() {
    load(function () {
      var hinted = false; try { hinted = localStorage.getItem('pal_auth_hint') === '1'; } catch (e) {}
      if (!hinted) showBanner(); // 로그인한 적이 있으면 동의 여부를 확인한 뒤에 보여요
      if (window.palAuth) watch(window.palAuth);
      else window.addEventListener('pal-firebase-ready', function () { watch(window.palAuth); }, { once: true });
      if (hinted) setTimeout(function () { if (!window.palAuth) showBanner(); }, 4000);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

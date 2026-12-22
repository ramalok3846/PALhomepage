/* PAL Edu 공통 조각 — 과목별 서비스(수학·영어·과학)·에듀북·아카데미를 한 줄로 잇는 상단 메뉴, 과목 목록, 로그인 상태.
 * 디자인 토큰·버튼·카드는 /palmath/css/app.css 를 같이 써요(색·간격은 CSS 변수). 로고는 각 서비스의 공용 파일을 불러 와요(복사해 넣지 않아요). */
(function (g) {
  'use strict';
  var hub = function () { return (g.PalSSO && g.PalSSO.hub) || g.location.origin; };

  /** 과목 서비스 목록. don = 기부함(RTDB), bank = 은행 화면, verifier = 검증 방식(calc: 식 계산을 독립 풀이 · review: 구조 검사 후 사람·Claude 검수) */
  var SUBJECTS = {
    math: { name: 'PALMath', ko: '수학', path: '/palmath/', bank: '/palmath/bank/', don: 'palmath/problemdon', verifier: 'calc', logo: '/palmath/img/logo.svg' },
    english: { name: 'PALEnglish', ko: '영어', path: '/palenglish/', bank: '/edu-palbank/english/bank/', don: 'palenglish/problemdon', verifier: 'review', logo: '/edu-palbank/english/img/logo.svg' },
    science: { name: 'PAL Science', ko: '과학', path: '/palscience/', bank: '/palscience/bank/', don: 'palscience/problemdon', verifier: 'calc', logo: '/palmath/img/logo.svg' }
  };
  var LINKS = [['/paledu/', 'PAL Edu'], ['/palmath/', '수학'], ['/palenglish/', '영어'], ['/palscience/', '과학'], ['/paledubook/', '에듀북'], ['/palacademy/', '아카데미']];

  function el(tag, attrs) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'html') n.innerHTML = attrs[k]; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null || c === false) continue; (Array.isArray(c) ? c : [c]).forEach(function (x) { n.append(x && x.nodeType ? x : document.createTextNode(String(x))); }); }
    return n;
  }
  function toast(msg) { var t = el('div', { class: 'toast', role: 'status' }, msg); document.body.append(t); setTimeout(function () { t.remove(); }, 3500); }

  /** 상단 메뉴: 현재 서비스(active = 경로 앞부분) 강조 + 로그인 상태 */
  function header(active) {
    var links = LINKS.map(function (l) { return '<a href="' + (l[0] === '/palacademy/' ? hub() + l[0] : l[0]) + '" class="' + (active === l[0] ? 'on' : '') + '">' + l[1] + '</a>'; }).join('');
    var who = el('div', { class: 'nav-actions' });
    var bar = el('header', { class: 'topbar' }, el('div', { class: 'topbar-in' }, el('a', { href: '/paledu/', class: 'brand', html: '<span>PAL<b>Edu</b></span>' }), el('nav', { class: 'nav', html: links }), who));
    document.body.prepend(bar);
    function paint(u) {
      who.replaceChildren(u ? el('span', { class: 'chip' }, u.displayName || (u.email || '').split('@')[0] || '회원') : el('button', { class: 'btn btn-primary btn-sm', onclick: function () { g.PalSSO && g.PalSSO.login({ popup: true }); } }, 'PAL 로그인'));
    }
    paint(g.PalSSO ? g.PalSSO.user() : null);
    if (g.PalSSO) g.PalSSO.onChange(paint);
    return bar;
  }
  function user() { return g.PalSSO ? g.PalSSO.user() : null; }
  function whenUser() { return new Promise(function (res) { var u = user(); if (u) return res(u); if (!g.PalSSO) return res(null); var t = setTimeout(function () { res(user()); }, 4000); g.PalSSO.onChange(function (x) { clearTimeout(t); res(x); }); }); }
  function academyUrl() { return hub() + '/palacademy/'; }

  g.PalEdu = { SUBJECTS: SUBJECTS, LINKS: LINKS, el: el, toast: toast, header: header, user: user, whenUser: whenUser, academyUrl: academyUrl };
})(typeof window !== 'undefined' ? window : globalThis);

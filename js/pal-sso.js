/* PAL 통합 로그인(SSO) 도우미 — 홈페이지·모든 서비스가 같은 방식으로 로그인/로그아웃을 부릅니다.
 *
 * 사용법 (서비스 페이지):
 *   <script type="module" src="/js/firebase-init.js"></script>
 *   <script src="/js/pal-sso.js"></script>
 *
 *   PalSSO.login()                       // 통합 로그인 화면(/login)으로 이동 → 끝나면 지금 페이지로 돌아옴
 *   PalSSO.login({ popup: true })        // 팝업으로 로그인 (구글 로그인처럼). 팝업이 막히면 자동으로 이동 방식
 *   PalSSO.login({ redirect: '/poland-quiz' })
 *   PalSSO.logout()
 *   PalSSO.onChange(function (user) {})  // user = { uid, email, displayName, photoURL } | null
 *   PalSSO.user()                        // 지금 로그인한 사람 (없으면 null)
 *   PalSSO.getIdToken()                  // 서버 API에 보낼 인증 토큰
 *
 * 같은 주소(www.ramalok.kr 아래 /poland-quiz, /pal-canva 등)는 브라우저가 로그인 정보를 그대로 공유하고,
 * 다른 서브도메인은 /api/sso-exchange 가 주는 커스텀 토큰으로 로그인을 이어받습니다.
 * 자동 로그아웃(기본 1시간 무활동)은 js/firebase-init.js 가 처리합니다.
 */
(function () {
  'use strict';

  var host = location.hostname;
  // 통합 로그인 화면(/login)은 "지금 보고 있는 주소" 자체에서 엽니다. (ramalok.kr 과 www.ramalok.kr 은 브라우저가 서로 다른 사이트로
  // 보기 때문에, 주소가 다른 허브로 보내면 로그인 정보가 공유되지 않아 돌아와도 로그아웃 상태로 보입니다.)
  // admin.ramalok.kr 같은 하위 주소만 www 허브를 쓰고, 커스텀 토큰으로 로그인을 이어받습니다.
  var onBrand = /(^|\.)ramalok\.kr$/.test(host);
  var servesHub = host === 'ramalok.kr' || host === 'www.ramalok.kr';
  var HUB = onBrand && !servesHub ? 'https://www.ramalok.kr' : location.origin;

  // 로그인 후 돌아가거나 결과를 보내도 되는 주소: 같은 사이트이거나 *.ramalok.kr (https)
  function safeTarget(url) {
    try {
      var u = new URL(url, location.origin);
      var okHost = u.origin === location.origin || u.hostname === 'ramalok.kr' || /\.ramalok\.kr$/.test(u.hostname);
      var okProto = u.protocol === 'https:' || (u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname)) || u.origin === location.origin;
      return okHost && okProto ? u : null;
    } catch (e) { return null; }
  }

  function pub(u) { return u ? { uid: u.uid, email: u.email || '', displayName: u.displayName || '', photoURL: u.photoURL || '' } : null; }

  function ready() {
    return new Promise(function (res) {
      if (window.palAuth) return res(window.palAuth);
      window.addEventListener('pal-firebase-ready', function () { res(window.palAuth); }, { once: true });
    });
  }

  function loginUrl(o) {
    var q = new URLSearchParams();
    q.set('redirect', (o.redirect && safeTarget(o.redirect)) ? new URL(o.redirect, location.origin).href : location.href);
    if (o.popup) { q.set('mode', 'popup'); q.set('origin', location.origin); }
    if (new URL(HUB).origin !== location.origin) q.set('handoff', '1');
    if (o.prompt === 'login') q.set('prompt', 'login');
    return HUB + '/login?' + q.toString();
  }

  var api = {
    hub: HUB,
    safeTarget: safeTarget,
    user: function () { return window.palAuth ? pub(window.palAuth.currentUser()) : null; },
    ready: ready,
    onChange: function (cb) { return ready().then(function (P) { return P.onAuthStateChanged(function (u) { cb(pub(u)); }); }); },
    getIdToken: function (force) { return ready().then(function (P) { return P.getIdToken(!!force); }); },
    logout: function () { return ready().then(function (P) { return P.signOut(); }); },
    login: function (o) {
      o = o || {};
      var url = loginUrl(o);
      if (!o.popup) { location.href = url; return Promise.resolve(null); }
      return new Promise(function (resolve, reject) {
        var w = window.open(url, 'pal-sso', 'width=480,height=720,menubar=no,toolbar=no');
        if (!w) { location.href = loginUrl({ redirect: o.redirect }); return resolve(null); }
        var hubOrigin = new URL(HUB).origin, done = false;
        function finish(fn, v) { if (done) return; done = true; window.removeEventListener('message', onMsg); clearInterval(iv); fn(v); }
        function onMsg(e) {
          if (e.origin !== hubOrigin || !e.data || e.data.type !== 'pal-sso') return;
          if (!e.data.ok) return finish(reject, new Error(e.data.error || 'login_failed'));
          ready().then(function (P) {
            var cur = P.currentUser();
            if (cur && cur.uid === (e.data.user && e.data.user.uid)) return;
            if (e.data.customToken) return P.signInWithCustomToken(e.data.customToken);
          }).then(function () { finish(resolve, { user: e.data.user, idToken: e.data.idToken }); }, function (er) { finish(reject, er); });
        }
        window.addEventListener('message', onMsg);
        var iv = setInterval(function () { if (w.closed) finish(resolve, null); }, 600);
      });
    }
  };

  // 통합 로그인 화면에서 돌아올 때 주소 뒤에 붙어 온 로그인 정보(#pal_sso=...)를 받아 로그인
  (function consume() {
    var m = /[#&]pal_sso=([^&]+)/.exec(location.hash || '');
    if (!m) return;
    var tok = decodeURIComponent(m[1]);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    ready().then(function (P) { return P.signInWithCustomToken(tok); })
      .then(function () { window.dispatchEvent(new Event('pal-sso-signed-in')); }, function (e) { console.warn('SSO 로그인 이어받기 실패', e && e.code); });
  })();

  window.PalSSO = api;
})();

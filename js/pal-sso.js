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
  // 로그인 허브는 항상 www.ramalok.kr 하나예요. (ramalok.kr → www 로 이동하는 설정이라 www 가 실제 대표 주소)
  // 다른 주소(admin.·m.·기타 서브도메인)는 브라우저 저장소가 따로라서, 허브가 주는 커스텀 토큰으로 로그인을 이어받아요.
  // 기본 제공 주소(vercel.app)는 palhomepage.vercel.app 을 허브로 써요.
  var onBrand = /(^|\.)ramalok\.kr$/.test(host);
  var onVercelFam = /^(admin|m)palhomepage\.vercel\.app$/.test(host);
  var HUB = onBrand ? (host === 'www.ramalok.kr' ? location.origin : 'https://www.ramalok.kr')
    : (onVercelFam ? 'https://palhomepage.vercel.app' : location.origin);
  var isHub = new URL(HUB).origin === location.origin;

  // 로그인 후 돌아가거나 결과를 보내도 되는 주소: 같은 사이트이거나 *.ramalok.kr (https)
  function safeTarget(url) {
    try {
      var u = new URL(url, location.origin);
      var okHost = u.origin === location.origin || u.hostname === 'ramalok.kr' || /\.ramalok\.kr$/.test(u.hostname) || /^((admin|m)?palhomepage)\.vercel\.app$/.test(u.hostname);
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
    if (!isHub) q.set('handoff', '1');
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
    logout: function () { return ready().then(function (P) { setFlag('0'); hadUser = false; try { localStorage.removeItem('pal_last_active'); if (onBrand) document.cookie = 'pal_active=; Domain=.ramalok.kr; Path=/; Max-Age=0'; } catch (e) {} return P.signOut(); }); },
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
    if (tok === 'none') return; // 자동 확인 결과: 허브에도 로그인이 없어요
    ready().then(function (P) { return P.signInWithCustomToken(tok); })
      .then(function () { window.dispatchEvent(new Event('pal-sso-signed-in')); }, function (e) { console.warn('SSO 로그인 이어받기 실패', e && e.code); });
  })();


  // ---------- 서브도메인 로그인 자동 연결 / 로그아웃 동기화 ----------
  // 쿠키 pal_sso (Domain=.ramalok.kr, 값은 1/0 뿐 — 로그인 정보가 아니라 "로그인 여부 표시"예요)
  //   1 = 어딘가(허브 포함)에서 로그인됨 · 0 = 어딘가에서 로그아웃함
  // - 이 주소에 로그인이 없고 표시가 1이면 → 허브에서 조용히 확인해 로그인을 이어받아요 (m. 으로 자동 이동했을 때도 로그인 유지)
  // - 이 주소에 로그인이 있는데 표시가 0이면 → 다른 곳에서 로그아웃한 것이니 여기서도 로그아웃해요
  var FLAG = 'pal_sso';
  function getFlag() { var m = new RegExp('(?:^|;\\s*)' + FLAG + '=([^;]*)').exec(document.cookie || ''); return m ? m[1] : ''; }
  function setFlag(v) {
    if (!onBrand) return;
    try { document.cookie = FLAG + '=' + v + '; Domain=.ramalok.kr; Path=/; Max-Age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (e) {}
  }
  var skipPath = /^\/(login|signup|reset-password|verify-email)(\/|$)/.test(location.pathname);
  var TRY = 'pal_sso_try';
  function triedRecently() { try { var t = Number(sessionStorage.getItem(TRY)) || 0; return Date.now() - t < 5 * 60 * 1000; } catch (e) { return true; } }
  function silentCheck() {
    if (isHub || skipPath || window.top !== window || window.opener || triedRecently()) return;
    try { sessionStorage.setItem(TRY, String(Date.now())); } catch (e) { return; }
    var back = location.href.replace(/#.*$/, '');
    location.replace(HUB + '/login?silent=1&handoff=1&redirect=' + encodeURIComponent(back));
  }
  var hadUser = false;
  ready().then(function (P) {
    var first = true;
    P.onAuthStateChanged(function (u) {
      if (u) { hadUser = true; setFlag('1'); try { sessionStorage.removeItem(TRY); } catch (e) {} }
      else {
        if (hadUser && !window.PAL_ADMIN) setFlag('0'); // 로그인돼 있다가 로그아웃(직접·자동) → 다른 주소도 따라 로그아웃 (관리자 화면의 자동 로그아웃은 제외)
        else if (first && !/[#&]pal_sso=/.test(location.hash || '')) {
          // 아직 로그인이 없음: 다른 주소에서 로그인했거나(표시 1) 기본 제공 주소(쿠키를 못 나누는 vercel.app)면 허브에 물어봐요
          if (onBrand ? getFlag() === '1' : onVercelFam) silentCheck();
        }
      }
      first = false;
    });
    function pull() {
      var u = P.currentUser();
      if (hadUser && u && onBrand && getFlag() === '0') { hadUser = false; P.signOut().catch(function () {}); }
    }
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') pull(); });
    window.addEventListener('focus', pull);
    setInterval(pull, 15000);
  });

  window.PalSSO = api;
})();

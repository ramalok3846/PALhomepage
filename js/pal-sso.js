/* PAL 통합 로그인(SSO) 도우미 — 홈페이지·모든 서비스가 같은 방식으로 로그인/로그아웃을 부릅니다.
 *
 * 사용법 (서비스 페이지):
 *   <script type="module" src="/js/firebase-init.js"></script>
 *   <script src="/js/pal-sso.js"></script>
 *
 *   PalSSO.login()                       // 통합 로그인 화면(/login)으로 이동 → 끝나면 지금 페이지로 돌아옴
 *   PalSSO.login({ popup: true })        // 팝업으로 로그인 (구글 로그인처럼). 팝업이 막히면 자동으로 이동 방식
 *   PalSSO.login({ redirect: '/poland-quiz' })
 *   PalSSO.login({ popup: true, service: 'palmath' })   // 요청한 서비스 id (config/ 서비스 폴더 이름) — 로그인 화면에 이름이 표시돼요
 *   PalSSO.logout()                      // 이 기기에서 조용히 로그아웃
 *   PalSSO.logout({ page: true, redirect: '/', service: 'palmath' })   // 통합 로그아웃 화면(/logout)으로 가서 안내 후 돌아옴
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
  var onLocal = /(^|\.)localhost$/.test(host); // 개발용: localhost 가 허브, m.localhost 등이 서브도메인
  var sameSite = onBrand || onLocal; // 브라우저가 같은 사이트로 보는 주소들 (로그인 저장소를 숨은 창으로 열 수 있어요)
  var HUB = onBrand ? (host === 'www.ramalok.kr' ? location.origin : 'https://www.ramalok.kr')
    : onLocal ? (host === 'localhost' ? location.origin : location.protocol + '//localhost' + (location.port ? ':' + location.port : ''))
    : (onVercelFam ? 'https://palhomepage.vercel.app' : location.origin);
  var isHub = new URL(HUB).origin === location.origin;

  // 로그인 후 돌아가거나 결과를 보내도 되는 주소: 같은 사이트이거나 *.ramalok.kr (https)
  function safeTarget(url) {
    try {
      var u = new URL(url, location.origin);
      var okHost = u.origin === location.origin || (onLocal && /(^|\.)localhost$/.test(u.hostname)) || u.hostname === 'ramalok.kr' || /\.ramalok\.kr$/.test(u.hostname) || /^((admin|m)?palhomepage)\.vercel\.app$/.test(u.hostname);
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

  // 저장된 로그인은 페이지가 열린 직후 잠깐 뒤에야 복원돼요. 그 전에 "로그인 안 됨"으로 판단하거나 로그아웃하면 로그인이 그대로 남아요.
  function settled(P) {
    return new Promise(function (res) {
      var done = false, un = null;
      function fin() { if (done) return; done = true; try { if (typeof un === 'function') un(); } catch (e) {} res(P); }
      try { un = P.onAuthStateChanged(function () { fin(); }); if (done && typeof un === 'function') un(); } catch (e) { fin(); }
      setTimeout(fin, 4000);
    });
  }

  // 다른 창(팝업·새 탭)에서 한 로그인이 이 창의 저장소에 반영될 때까지 기다려요 (보통 1초 안쪽). 시간 안에 안 오면 null.
  function waitUser(P, ms) {
    return new Promise(function (res) {
      var done = false, un = null, t = null;
      function fin(u) { if (done) return; done = true; clearTimeout(t); try { if (typeof un === 'function') un(); } catch (e) {} res(u); }
      t = setTimeout(function () { fin(P.currentUser()); }, ms);
      try { un = P.onAuthStateChanged(function (u) { if (u) fin(u); }); if (done && typeof un === 'function') un(); } catch (e) { fin(P.currentUser()); }
    });
  }

  function loginUrl(o) {
    var q = new URLSearchParams();
    q.set('redirect', (o.redirect && safeTarget(o.redirect)) ? new URL(o.redirect, location.origin).href : location.href);
    if (o.popup) { q.set('mode', 'popup'); q.set('origin', location.origin); }
    if (!isHub) q.set('handoff', '1');
    if (o.prompt === 'login') q.set('prompt', 'login');
    if (o.service && /^[a-z0-9_-]{1,30}$/i.test(o.service)) q.set('service', o.service); // 로그인 화면에 "어느 서비스가 요청했는지" 보여 줘요 (주소와 맞을 때만 표시)
    return HUB + '/login?' + q.toString();
  }

  // 통합 로그아웃 화면 주소: 돌아갈 주소(redirect)와 요청 서비스(service)를 실어 보내요
  function logoutUrl(o) {
    var q = new URLSearchParams();
    q.set('redirect', (o.redirect && safeTarget(o.redirect)) ? new URL(o.redirect, location.origin).href : location.href.replace(/#.*$/, ''));
    if (o.service && /^[a-z0-9_-]{1,30}$/i.test(o.service)) q.set('service', o.service);
    if (o.mode === 'popup' || o.mode === 'tab') { q.set('mode', o.mode); q.set('origin', location.origin); }
    return HUB + '/logout?' + q.toString();
  }

  var api = {
    hub: HUB,
    safeTarget: safeTarget,
    user: function () { return window.palAuth ? pub(window.palAuth.currentUser()) : null; },
    ready: ready,
    settled: function () { return ready().then(settled); },
    onChange: function (cb) { return ready().then(function (P) { return P.onAuthStateChanged(function (u) { cb(pub(u)); }); }); },
    getIdToken: function (force) { return ready().then(function (P) { return P.getIdToken(!!force); }); },
    // 로그아웃. 기본은 이 기기(주소)에서만 조용히 로그아웃해요(다른 주소는 곧 따라 로그아웃).
    //   PalSSO.logout({ page: true, redirect: '돌아갈 주소', service: '서비스 id' }) → 로그아웃한 뒤 통합 로그아웃 화면(/logout)으로 가서 안내하고, 끝나면 원래 화면으로 돌아와요. (모든 서비스의 로그아웃 버튼이 이 방식을 써요)
    logout: function (o) {
      var run = function () { return ready().then(settled).then(function (P) { setFlag('0'); hadUser = false; ss(NOPULL, '1'); try { localStorage.removeItem('pal_last_active'); localStorage.removeItem('pal_auth_hint'); if (onBrand) document.cookie = 'pal_active=; Domain=.ramalok.kr; Path=/; Max-Age=0'; } catch (e) {} return P.signOut().then(function () { if (P.currentUser()) return P.signOut(); }); }); };
      if (!o || (!o.page && !o.popup && !o.tab)) return run();
      // 통합 로그아웃 화면(/logout)에서 "로그아웃할까요?" 확인을 받고 로그아웃해요. 팝업·새 탭이면 끝난 뒤 결과를 이 창에 알려 줘요.
      if (o.popup || o.tab) {
        return new Promise(function (resolve) {
          var url = logoutUrl(Object.assign({}, o, { mode: o.tab ? 'tab' : 'popup' }));
          var w = o.tab ? window.open(url, '_blank') : window.open(url, 'pal-sso-out', 'width=480,height=640,menubar=no,toolbar=no');
          if (!w) { location.href = logoutUrl(o); return resolve(null); }
          var done = false;
          function finish(v) { if (done) return; done = true; window.removeEventListener('message', onMsg); clearInterval(iv); resolve(v); }
          function onMsg(e) {
            if (e.origin !== hubOrigin0 || !e.data || e.data.type !== 'pal-sso-logout') return;
            if (!e.data.ok) return finish(false);
            run().catch(function () {}).then(function () { finish(true); });
          }
          var hubOrigin0 = new URL(HUB).origin;
          window.addEventListener('message', onMsg);
          var iv = setInterval(function () { if (w.closed) { // 창이 닫혔어요 — 허브에서 로그아웃됐는지 확인해 따라가요
            ready().then(function (P) { return sync(); }).then(function () { return window.palAuth && window.palAuth.currentUser() ? false : true; }).then(finish, function () { finish(null); }); } }, 600);
        });
      }
      // 이 주소(m.·admin. 등)에서 먼저 로그아웃해 두고 통합 로그아웃 화면으로 가요 — 허브에서 확인·로그아웃을 마치면 모든 주소가 같이 로그아웃돼요
      var nav = function () { location.href = logoutUrl(o); return new Promise(function () {}); };
      return isHub ? nav() : run().catch(function () {}).then(nav); // 허브(www)는 /logout 에서 확인을 받고 로그아웃해요
    },
    logoutUrl: function (o) { return logoutUrl(o || {}); },
    login: function (o) {
      o = o || {};
      if (o.tab) o.popup = true;
      var url = loginUrl(o);
      if (!o.popup) { location.href = url; return Promise.resolve(null); }
      return new Promise(function (resolve, reject) {
        var w = o.tab ? window.open(url, '_blank') : window.open(url, 'pal-sso', 'width=480,height=720,menubar=no,toolbar=no');
        if (!w) { location.href = loginUrl({ redirect: o.redirect, service: o.service }); return resolve(null); } // 팝업이 막히면 이 창에서 이동
        var hubOrigin1 = new URL(HUB).origin, done = false, got = false;
        function finish(fn, v) { if (done) return; done = true; window.removeEventListener('message', onMsg); clearInterval(iv); fn(v); }
        // 허브 로그인을 이 주소로 끌어와요 (창이 결과를 못 보냈거나 토큰이 없을 때의 대비)
        // (같은 주소면 저장소를 함께 써서 곧 따라오고, 다른 서브도메인이면 숨은 창으로 끌어와요)
        function pullFromHub(ms) {
          ss(NOPULL, null); ss(TRY, null);
          return ready().then(function (P) {
            if (P.currentUser()) return P.currentUser();
            if (isHub) return waitUser(P, ms);
            if (!sameSite) return null;
            return sync().then(function () { return P.currentUser() || waitUser(P, Math.min(ms, 2000)); });
          });
        }
        function onMsg(e) {
          if (e.origin !== hubOrigin1 || !e.data || e.data.type !== 'pal-sso') return;
          if (!e.data.ok) return finish(reject, new Error(e.data.error || 'login_failed'));
          got = true;
          ready().then(function (P) {
            var cur = P.currentUser();
            if (cur && cur.uid === (e.data.user && e.data.user.uid)) return null;
            ss(NOPULL, null);
            if (e.data.customToken) return P.signInWithCustomToken(e.data.customToken).then(function () { window.dispatchEvent(new Event('pal-sso-signed-in')); });
            return pullFromHub(6000);
          }).then(function () { return ready(); }).then(function (P) {
            if (!P.currentUser()) throw new Error('session_not_connected');
            finish(resolve, { user: e.data.user, idToken: e.data.idToken });
          }, function (er) { // 토큰으로 못 들어갔으면 허브에서 한 번 더 끌어와 봐요
            pullFromHub(6000).then(function (u) { if (u) finish(resolve, { user: pub(u) }); else finish(reject, er); }, function () { finish(reject, er); });
          });
        }
        window.addEventListener('message', onMsg);
        var iv = setInterval(function () {
          if (!w.closed || got) return;
          // 창이 결과 없이 닫혔어요 — 그래도 허브에서 로그인이 됐을 수 있어서 확인해요
          clearInterval(iv); got = true;
          pullFromHub(1800).then(function (u) { finish(resolve, u ? { user: pub(u) } : null); }, function () { finish(resolve, null); });
        }, 600);
      });
    },
    // 허브(www)의 로그인을 지금 주소로 바로 끌어와요 (새 탭·리다이렉트로 로그인한 뒤 이 탭이 돌아왔을 때 등)
    pull: function () { ss(NOPULL, null); ss(TRY, null); return sync().then(function () { return api.user(); }); }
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


  // ---------- 서브도메인 로그인 연결 (www ↔ m ↔ admin) ----------
  // 쿠키 pal_sso (Domain=.ramalok.kr, 값은 1/0 뿐 — 로그인 정보가 아니라 "로그인 여부 표시"예요)  1 = 로그인됨 · 0 = 어딘가에서 로그아웃함
  // 연결 방법: 허브(www)의 숨은 창(/sso-bridge)과 주고받아요. 같은 사이트(ramalok.kr)라 브라우저가 허브의 로그인 저장소를 그대로 열어 줘요.
  //   · 허브에 로그인이 있고 여기엔 없다 → 로그인을 이어받아요 (화면 이동 없이)
  //   · 여기엔 있고 허브엔 없다 (예: 관리자 화면에서 직접 로그인) → 허브에도 알려요
  //   · 어딘가에서 로그아웃했다(표시 0) → 여기서도 로그아웃해요
  //   · 숨은 창이 막히는 환경이면 예전 방식(허브로 잠깐 이동해 확인)으로 대신해요
  var FLAG = 'pal_sso', TRY = 'pal_sso_try', NOPULL = 'pal_sso_nopull';
  function getFlag() { var m = new RegExp('(?:^|;\\s*)' + FLAG + '=([^;]*)').exec(document.cookie || ''); return m ? m[1] : ''; }
  function setFlag(v) {
    if (!sameSite) return;
    try { document.cookie = FLAG + '=' + v + '; ' + (onBrand ? 'Domain=.ramalok.kr; ' : '') + 'Path=/; Max-Age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (e) {}
  }
  var skipPath = /^\/(login|signup|reset-password|verify-email|sso-bridge|logout)(\/|$)/.test(location.pathname);
  var inert = isHub || skipPath || window.top !== window || !!window.opener;
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} return null; }
  function triedRecently() { var t = Number(ss(TRY)) || 0; return Date.now() - t < 5 * 60 * 1000; }
  // 예전 방식: 허브 로그인 화면으로 잠깐 이동해서 확인하고 돌아와요
  function silentCheck() {
    if (inert || ss(NOPULL) === '1' || triedRecently()) return;
    ss(TRY, String(Date.now()));
    location.replace(HUB + '/login?silent=1&handoff=1&redirect=' + encodeURIComponent(location.href.replace(/#.*$/, '')));
  }

  // ---- 숨은 창 통신 ----
  var hubOrigin = new URL(HUB).origin, frame = null, frameReady = null, waiting = {}, seq = 0;
  function openBridge() {
    if (frameReady) return frameReady;
    var f = document.createElement('iframe');
    f.src = HUB + '/sso-bridge'; f.title = 'PAL 로그인 연결'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
    frameReady = new Promise(function (res, rej) {
      f.addEventListener('load', function () { res(f); });
      f.addEventListener('error', function () { rej(new Error('bridge_error')); });
      setTimeout(function () { rej(new Error('bridge_timeout')); }, 8000);
    });
    frameReady.catch(function () { frameReady = null; if (f.parentNode) f.parentNode.removeChild(f); frame = null; });
    frame = f;
    window.addEventListener('message', function (e) {
      var d = e.data;
      if (e.origin !== hubOrigin || !d || d.ns !== 'pal-bridge' || !waiting[d.id]) return;
      var w = waiting[d.id]; delete waiting[d.id]; clearTimeout(w.t); w.res(d);
    });
    (document.body || document.documentElement).appendChild(f);
    return frameReady;
  }
  function ask(msg) {
    return openBridge().then(function (f) {
      return new Promise(function (res, rej) {
        var id = ++seq; msg.ns = 'pal-bridge'; msg.id = id;
        waiting[id] = { res: res, t: setTimeout(function () { delete waiting[id]; rej(new Error('bridge_no_reply')); }, 10000) };
        f.contentWindow.postMessage(msg, hubOrigin);
      });
    });
  }
  function exchangeLocal(P) {
    return P.getIdToken(false).then(function (t) {
      return fetch('/api/sso-exchange', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: '{}', cache: 'no-store' });
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && j.customToken ? j.customToken : null; });
  }

  var hadUser = false, syncing = null;
  function sync() {
    if (inert || !sameSite) return Promise.resolve();
    if (syncing) return syncing;
    syncing = ready().then(function (P) {
      var local = P.currentUser();
      return ask({ t: 'state' }).then(function (s) {
        if (local && s.out) { hadUser = false; return P.signOut(); } // 다른 곳에서 로그아웃함
        if (!local && s.uid) {
          if (ss(NOPULL) === '1') return null; // 이 탭에서 직접 로그아웃했으면 자동으로 다시 로그인하지 않아요
          return ask({ t: 'get' }).then(function (g) {
            if (!g.customToken) return null;
            return P.signInWithCustomToken(g.customToken).then(function () { window.dispatchEvent(new Event('pal-sso-signed-in')); });
          });
        }
        if (local && !s.uid) return exchangeLocal(P).then(function (tok) { return tok ? ask({ t: 'put', customToken: tok }) : null; }); // 허브에도 알림
        return null;
      });
    }).catch(function () {
      // 숨은 창이 막혔거나 응답이 없음 → 예전 방식
      if (!window.palAuth || !window.palAuth.currentUser()) { if (getFlag() === '1') silentCheck(); }
    }).then(function () { syncing = null; });
    return syncing;
  }

  ready().then(function (P) {
    var first = true;
    P.onAuthStateChanged(function (u) {
      // 다른 곳(홈·m·관리자)에서 로그아웃해서 표시가 0 인데 이 화면에는 예전 로그인이 남아 있으면, 표시를 1 로 덮어쓰지 말고 로그아웃해요
      // (덮어쓰면 로그아웃이 취소되고 오히려 이쪽 로그인이 허브를 다시 로그인시켜서 "로그아웃해도 계속 로그인"이 돼요)
      if (u && first && sameSite && getFlag() === '0' && !/[#&]pal_sso=/.test(location.hash || '')) { hadUser = false; first = false; P.signOut().catch(function () {}); return; }
      if (u) { hadUser = true; setFlag('1'); ss(NOPULL, null); ss(TRY, null); }
      else if (hadUser) {
        ss(NOPULL, '1'); // 직접·자동 로그아웃한 탭은 허브에서 다시 끌어오지 않아요
        if (!window.PAL_ADMIN) setFlag('0'); // 다른 주소도 따라 로그아웃 (관리자 화면의 자동 로그아웃은 회원 로그인을 풀지 않음)
      }
      var hash = /[#&]pal_sso=/.test(location.hash || '');
      if (onVercelFam) { if (first && !u && !hash) silentCheck(); } // 기본 제공 주소(vercel.app)는 쿠키·숨은 창을 못 쓰니 허브로 잠깐 이동해 확인
      else if (!hash || u) sync();
      first = false;
    });
    function pull() {
      var u = P.currentUser();
      if (hadUser && u && sameSite && getFlag() === '0') { hadUser = false; P.signOut().catch(function () {}); }
    }
    function tick() { pull(); sync(); }
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') tick(); });
    window.addEventListener('focus', tick);
    setInterval(tick, 20000);
  });

  window.PalSSO = api;
})();

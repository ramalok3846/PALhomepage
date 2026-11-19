/* 로그인 연결 숨은 창(허브 쪽) — www.ramalok.kr/sso-bridge
 * m.·admin. 같은 서브도메인이 이 페이지를 숨은 iframe 으로 열어서, 허브(www)에 로그인돼 있는지 묻고(state) 로그인을 이어받고(get),
 * 자기 쪽 로그인을 허브에 알려 주는(put) 데 써요. www·m·admin 은 같은 사이트(ramalok.kr)라 브라우저가 로그인 저장소를 그대로 열어 줘요.
 * 보안: 우리 주소에서 온 메시지에만 답하고, 답은 보낸 주소로만 돌려줘요. 비활성 계정은 서버(/api/sso-exchange)가 토큰을 안 줘요.
 *   요청 { ns:'pal-bridge', id, t:'state'|'get'|'put'|'logout', customToken? }
 *   응답 { ns:'pal-bridge', id, ...}   state → { uid|null, out }   get → { uid, customToken }   put → { ok }
 */
(function () {
  'use strict';
  var local = /(^|\.)localhost$/.test(location.hostname);
  function allowed(origin) {
    var h; try { h = new URL(origin); } catch (e) { return false; }
    if (h.protocol !== 'https:' && !(local && h.protocol === 'http:')) return false;
    return /(^|\.)ramalok\.kr$/.test(h.hostname) || (local && /(^|\.)localhost$/.test(h.hostname));
  }
  function getFlag() { var m = /(?:^|;\s*)pal_sso=([^;]*)/.exec(document.cookie || ''); return m ? m[1] : ''; }
  var ready = new Promise(function (res) {
    function go() {
      var P = window.palAuth, done = false;
      P.onAuthStateChanged(function () { if (!done) { done = true; res(P); } });
    }
    if (window.palAuth) go(); else window.addEventListener('pal-firebase-ready', go, { once: true });
  });
  function exchange(P, user) {
    return user.getIdToken().then(function (t) {
      return fetch('/api/sso-exchange', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: '{}', cache: 'no-store' });
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && j.customToken ? j.customToken : null; }).catch(function () { return null; });
  }
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.ns !== 'pal-bridge' || !allowed(e.origin)) return;
    function reply(x) { x.ns = 'pal-bridge'; x.id = d.id; try { e.source.postMessage(x, e.origin); } catch (er) {} }
    ready.then(function (P) {
      var u = P.currentUser();
      if (d.t === 'state') return reply({ uid: u ? u.uid : null, out: getFlag() === '0' });
      if (d.t === 'get') {
        if (!u) return reply({ uid: null, out: getFlag() === '0' });
        return exchange(P, u).then(function (tok) { reply({ uid: u.uid, customToken: tok }); });
      }
      if (d.t === 'put') {
        if (u) return reply({ ok: false, reason: 'has_user', uid: u.uid });
        if (typeof d.customToken !== 'string' || d.customToken.length > 4000) return reply({ ok: false, reason: 'bad_token' });
        return P.signInWithCustomToken(d.customToken).then(function () { reply({ ok: true }); }, function (er) { reply({ ok: false, reason: (er && er.code) || 'error' }); });
      }
      if (d.t === 'logout') return P.signOut().then(function () { reply({ ok: true }); }, function () { reply({ ok: false }); });
    });
  });
})();

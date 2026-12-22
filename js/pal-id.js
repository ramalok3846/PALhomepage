/* PAL 아이디 도우미 — /api/id 를 부르는 작은 함수 모음 (가입 · 내 계정 · 로그인 방법 통합이 같이 써요)
 *   PalId.check(id)    → { valid, available, mine, reason }
 *   PalId.get() / PalId.set(id) / PalId.remove()   (로그인한 사람만)
 *   PalId.hint(input, out)   입력칸 아래에 "쓸 수 있어요 / 이미 쓰고 있어요 / 형식" 을 보여 줘요 */
(function (g) {
  'use strict';
  var RE = /^[a-z][a-z0-9_]{3,19}$/;
  var MSG = { format: '영문 소문자로 시작하는 4~20자(소문자·숫자·밑줄)로 적어 주세요.', reserved: '쓸 수 없는 아이디예요.', id_taken: '이미 다른 분이 쓰고 있어요.', invalid_id: '아이디 형식이 올바르지 않아요.', missing_token: '로그인이 필요해요.', invalid_token: '로그인이 필요해요.', server_error: '지금은 처리하지 못했어요. 잠시 후 다시 해 주세요.' };
  function token() { return window.palAuth && window.palAuth.getIdToken ? window.palAuth.getIdToken() : Promise.resolve(null); }
  function call(body, auth) {
    return (auth ? token() : Promise.resolve(null)).then(function (t) {
      var h = { 'content-type': 'application/json' }; if (t) h.authorization = 'Bearer ' + t;
      body = Object.assign({}, body, { action: 'id_' + body.action });
      return fetch('/api/account', { method: 'POST', headers: h, body: JSON.stringify(body), cache: 'no-store', keepalive: true }); // 화면을 떠나도 요청은 끝까지 보내요
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
  }
  var DOMAIN = 'ramalok.kr'; // 아이디 = PAL 메일 주소의 앞부분 (lib/palmail-core.js 의 PALMAIL_DOMAIN 기본값과 같아요)
  var norm = function (v) { v = String(v || '').trim().toLowerCase(); return v.slice(-DOMAIN.length - 1) === '@' + DOMAIN ? v.slice(0, -DOMAIN.length - 1) : v; }; // 아이디@ramalok.kr 로 적어도 아이디만 남겨요
  var timer = 0;
  g.PalId = {
    RE: RE, MSG: MSG,
    DOMAIN: DOMAIN, norm: norm,
    addr: function (id) { return id ? id + '@' + DOMAIN : ''; },
    isAddr: function (v) { v = String(v || '').trim().toLowerCase(); return v.slice(-DOMAIN.length - 1) === '@' + DOMAIN; },
    login: function (id, password) { return call({ action: 'login', id: norm(id), password: password }, false); }, // → { customToken } 또는 { error }
    check: function (id) { return call({ action: 'check', id: id }, true); },
    get: function () { return call({ action: 'get' }, true); },
    set: function (id) { return call({ action: 'set', id: id }, true); },
    remove: function () { return call({ action: 'remove' }, true); },
    err: function (j) { return MSG[j && j.error] || MSG.server_error; },
    hint: function (input, out) {
      input.addEventListener('input', function () {
        clearTimeout(timer); var v = g.PalId.norm(input.value); out.className = 'aa-note idh'; out.removeAttribute('data-ok');
        if (!v) { out.textContent = ''; return; }
        if (!RE.test(v)) { out.textContent = MSG.format; out.setAttribute('data-ok', '0'); return; }
        out.textContent = '확인 중…';
        timer = setTimeout(function () { g.PalId.check(v).then(function (j) { if (g.PalId.norm(input.value) !== v) return; var ok = j.valid && j.available; out.textContent = ok ? (j.mine ? '내가 쓰는 아이디예요.' : '쓸 수 있는 아이디예요.') : (j.reason === 'reserved' ? MSG.reserved : MSG.id_taken); out.setAttribute('data-ok', ok ? '1' : '0'); }).catch(function () { out.textContent = ''; }); }, 350);
      });
    }
  };
})(window);

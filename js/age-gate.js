/* 생년월일 확인 + 만 14세 미만 가입 시 법정대리인 정보 받기 + 법정대리인 동의 요청 보내기
 *   PalAgeGate.build(container, { ownEmail: () => '...', onChange })  → { value(), valid(), minor() }
 *   PalMinor.request(P, m, db, user, v)    아동 기록(minors/{uid})을 만들고 보호자 이메일로 동의 링크를 보내요
 *   PalMinor.resend(P, m, db, user)        동의 링크를 다시 보내요 (60초에 한 번)
 *   PalMinor.get(m, db, uid)               minors/{uid} 읽기 (없으면 null)
 *   m = firebase-database 모듈(ref · set · get · update), db = getDatabase(app)
 * 만 14세 이상이면 생년월일은 저장하지 않고 나이만 확인해요(개인정보 최소 수집).
 * 만 14세 미만이면 법정대리인(보호자) 이름·관계·이메일을 받아 minors/{uid} 에 저장해요. 보호자가 동의하기 전까지 서비스를 쓸 수 없어요.
 */
(function (g) {
  'use strict';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var RELATIONS = [['parent', '부 또는 모'], ['guardian', '그 밖의 법정대리인(후견인 등)']];

  // 한국 시간 기준 만 나이
  function ageOf(y, mo, d, now) {
    var k = new Date((now || Date.now()) + 9 * 3600e3);
    var age = k.getUTCFullYear() - y;
    if (k.getUTCMonth() + 1 < mo || (k.getUTCMonth() + 1 === mo && k.getUTCDate() < d)) age -= 1;
    return age;
  }
  function validDate(y, mo, d) { var t = new Date(Date.UTC(y, mo - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function sel(label, opts, ph) {
    var s = el('select'); s.setAttribute('aria-label', label);
    var o = el('option', null, ph); o.value = ''; s.appendChild(o);
    opts.forEach(function (x) { var op = el('option', null, x[1]); op.value = x[0]; s.appendChild(op); });
    return s;
  }

  function build(container, opts) {
    opts = opts || {};
    var now = new Date(Date.now() + 9 * 3600e3), thisYear = now.getUTCFullYear();
    var wrap = el('div', 'ag');
    var row = el('div', 'ag-row');
    var lab = el('div', 'ag-lab', '생년월일'); lab.id = 'ag-lab-' + Math.random().toString(36).slice(2, 7);
    var ys = [], i; for (i = thisYear; i >= thisYear - 100; i--) ys.push([String(i), i + '년']);
    var ms = []; for (i = 1; i <= 12; i++) ms.push([String(i), i + '월']);
    var ds = []; for (i = 1; i <= 31; i++) ds.push([String(i), i + '일']);
    var sy = sel('태어난 해', ys, '년'), sm = sel('태어난 달', ms, '월'), sd = sel('태어난 날', ds, '일');
    row.appendChild(sy); row.appendChild(sm); row.appendChild(sd);
    wrap.appendChild(lab); wrap.appendChild(row);
    wrap.appendChild(el('p', 'ag-hint', '만 나이를 확인하는 데에만 써요. 만 14세 이상이면 생년월일은 저장하지 않아요.'));

    var minorBox = el('div', 'ag-minor'); minorBox.hidden = true;
    minorBox.appendChild(el('h3', null, '만 14세 미만은 보호자의 동의가 필요해요'));
    minorBox.appendChild(el('p', null, '개인정보 보호법에 따라 만 14세 미만 아동이 가입하려면 법정대리인(부모 등)의 동의가 있어야 해요. 아래 보호자 정보를 적으면 보호자 이메일로 동의 요청을 보내고, 보호자가 동의하면 서비스를 쓸 수 있어요. 동의 전에는 로그인과 서비스 이용이 제한돼요.'));
    var gName = el('input'); gName.type = 'text'; gName.maxLength = 60; gName.autocomplete = 'off'; gName.placeholder = '보호자 이름';
    var gRel = sel('보호자와의 관계', RELATIONS, '관계 선택'); gRel.value = 'parent';
    var gMail = el('input'); gMail.type = 'email'; gMail.maxLength = 200; gMail.autocomplete = 'off'; gMail.inputMode = 'email'; gMail.placeholder = '보호자 이메일 (동의 요청을 받을 주소)';
    function fld(label, node) { var l = el('label', 'ag-f'); l.appendChild(el('span', null, label)); l.appendChild(node); return l; }
    minorBox.appendChild(fld('보호자 이름', gName)); minorBox.appendChild(fld('관계', gRel)); minorBox.appendChild(fld('보호자 이메일', gMail));
    minorBox.appendChild(el('p', 'ag-hint', '보호자 이름·이메일은 동의를 확인하는 데에만 쓰고, 탈퇴할 때 함께 지워요. 보호자는 받은 메일의 링크를 열어 본인 확인 후 동의 여부를 정해요.'));
    var msg = el('div', 'ag-msg'); msg.setAttribute('role', 'status');
    wrap.appendChild(minorBox); wrap.appendChild(msg);
    container.appendChild(wrap);

    function read() {
      var y = Number(sy.value), mo = Number(sm.value), d = Number(sd.value);
      if (!y || !mo || !d || !validDate(y, mo, d)) return { ok: false, why: sy.value && sm.value && sd.value ? '존재하지 않는 날짜예요.' : '' };
      var birth = y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      var age = ageOf(y, mo, d);
      if (age < 0) return { ok: false, why: '미래 날짜는 고를 수 없어요.' };
      return { ok: true, birth: birth, age: age, minor: age < 14 };
    }
    function guardian() { return { name: gName.value.trim(), relation: gRel.value || 'parent', email: gMail.value.trim().toLowerCase() }; }
    function check() {
      var r = read(), own = (opts.ownEmail && opts.ownEmail() || '').trim().toLowerCase();
      var ok = r.ok, why = r.why || '';
      minorBox.hidden = !(r.ok && r.minor);
      if (r.ok && r.minor) {
        var gd = guardian();
        if (gd.name.length < 2) { ok = false; why = ''; }
        else if (!EMAIL_RE.test(gd.email)) { ok = false; why = gd.email ? '보호자 이메일 형식이 올바르지 않아요.' : ''; }
        else if (own && gd.email === own) { ok = false; why = '보호자 이메일은 가입하는 본인 이메일과 달라야 해요.'; }
      }
      msg.textContent = why; msg.className = 'ag-msg' + (why ? ' err' : '');
      return ok;
    }
    var all = [sy, sm, sd, gName, gRel, gMail];
    all.forEach(function (n) { n.addEventListener('input', function () { var ok = check(); if (opts.onChange) opts.onChange(ok); }); n.addEventListener('change', function () { var ok = check(); if (opts.onChange) opts.onChange(ok); }); });
    return {
      valid: function () { return check(); },
      minor: function () { var r = read(); return !!(r.ok && r.minor); },
      value: function () { var r = read(); return { birth: r.birth || '', age: r.age, minor: !!(r.ok && r.minor), guardian: r.ok && r.minor ? guardian() : null }; },
      recheck: check,
    };
  }

  // ---------- 법정대리인 동의 요청 ----------
  function hubOrigin() { return (g.PalSSO && g.PalSSO.hub) || location.origin; }
  function get(m, db, uid) { return m.get(m.ref(db, 'minors/' + uid)).then(function (s) { return s.val() || null; }); }
  function request(P, m, db, user, v) {
    var rec = { status: 'pending', birth: v.birth, guardian: { name: v.guardian.name, relation: v.guardian.relation, email: v.guardian.email }, requestedAt: Date.now() };
    return m.set(m.ref(db, 'minors/' + user.uid), rec).then(function () { return P.sendEmailLink(rec.guardian.email, hubOrigin() + '/guardian?c=' + encodeURIComponent(user.uid)); }).then(function () { return rec; });
  }
  function resend(P, m, db, user) {
    return get(m, db, user.uid).then(function (rec) {
      if (!rec || rec.status !== 'pending') throw new Error('not_pending');
      if (rec.lastRequestAt && Date.now() - rec.lastRequestAt < 60000) { var e = new Error('too_soon'); e.code = 'too_soon'; throw e; }
      return m.set(m.ref(db, 'minors/' + user.uid + '/lastRequestAt'), Date.now()).then(function () { return P.sendEmailLink(rec.guardian.email, hubOrigin() + '/guardian?c=' + encodeURIComponent(user.uid)); }).then(function () { return rec; });
    });
  }
  function changeGuardian(P, m, db, user, gd) {
    return get(m, db, user.uid).then(function (rec) {
      if (!rec || rec.status !== 'pending') throw new Error('not_pending');
      var next = { status: 'pending', birth: rec.birth, guardian: { name: gd.name, relation: gd.relation, email: gd.email }, requestedAt: rec.requestedAt, lastRequestAt: Date.now() };
      return m.set(m.ref(db, 'minors/' + user.uid), next).then(function () { return P.sendEmailLink(gd.email, hubOrigin() + '/guardian?c=' + encodeURIComponent(user.uid)); }).then(function () { return next; });
    });
  }
  function maskEmail(e) { e = String(e || ''); var i = e.indexOf('@'); if (i < 1) return e; return e.slice(0, Math.min(2, i)) + '***' + e.slice(i); }

  g.PalAgeGate = { build: build, ageOf: ageOf };
  g.PalMinor = { get: get, request: request, resend: resend, changeGuardian: changeGuardian, maskEmail: maskEmail, EMAIL_RE: EMAIL_RE, RELATIONS: RELATIONS };
})(window);

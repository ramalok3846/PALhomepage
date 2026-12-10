/* PALAttend(테스트) — 학원(직원 · 시스템 관리자) 화면: 오늘 출결 · 키오스크 · 전화 · ARS · 학부모 앱 · 이용권 · 관리자 */
(function (g) {
  'use strict';
  const Lab = g.Lab, { h, mount, toast, pad, hm, won } = Lab; const $app = document.getElementById('app');
  const S = { aid: '', academies: [], R: null, tab: 'board', user: null, api: null, isAdmin: false, seen: new Set(), call: null, rest: 0 };
  const LS = 'pallab:aid';
  const TABS = [['board', 'users', '오늘 출결'], ['kiosk', 'tablet', '키오스크'], ['phone', 'phone', '전화'], ['ars', 'list', 'ARS 설정'], ['parent', 'bell', '학부모 앱'], ['pay', 'card', '이용권'], ['admin', 'shield', '시스템 관리자']];

  async function waitAuth() {
    await new Promise((res) => { if (g.palAuth) res(); else { g.addEventListener('pal-firebase-ready', res, { once: true }); setTimeout(res, 6000); } });
    await new Promise((res) => { if (g.acDb) return res(); g.addEventListener('acdb-ready', res, { once: true }); setTimeout(res, 4000); });
    if (!g.palAuth) return null;
    let u = await new Promise((res) => { let done = false; const t = setTimeout(() => { if (!done) { done = true; res(g.palAuth.currentUser()); } }, 4500); g.palAuth.onAuthStateChanged((x) => { if (done) return; done = true; clearTimeout(t); res(x); }); });
    return u;
  }
  const login = () => { if (!g.PalSSO) return toast('통합 로그인을 불러오지 못했어요. 새로고침해 주세요.', 'err'); g.PalSSO.login({ popup: true, redirect: location.href, service: 'palacademy' }).then(() => location.reload()).catch(() => {}); };
  const err = (e) => toast(e && e.message ? e.message : '실패했어요', 'err');
  const busy = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { err(e); } finally { btn.disabled = false; } };

  function landing() {
    mount($app, h('div.login', h('div.login-box', h('div.brand', h('span.mark', 'PAL'), 'Attend ', h('em.beta', '테스트')), h('p.muted', '학원 직원 또는 시스템 관리자 계정으로 로그인하세요.'), h('button.btn.primary.wide', { onclick: login }, 'PAL 계정으로 로그인'))));
  }

  /* ---------- 학원 고르기 ---------- */
  async function loadAcademies() {
    const out = [];
    try { const m = await g.acDb.get('palacademy/myAcademies/' + S.user.uid); for (const aid of Object.keys(m || {})) { try { const a = await g.acDb.get('palacademy/academies/' + aid); if (a) out.push({ id: aid, name: a.name }); } catch (e) {} } } catch (e) {}
    try { const r = await Lab.staffApi('')('adminList', {}); S.isAdmin = true; S.adminData = r; r.academies.forEach((a) => { if (!out.some((x) => x.id === a.id)) out.push({ id: a.id, name: a.name + ' (관리자 보기)' }); }); } catch (e) { S.isAdmin = false; }
    return out;
  }
  async function start() {
    S.academies = await loadAcademies();
    if (!S.academies.length) return mount($app, h('div.login', h('div.login-box', h('p', '연결된 학원이 없어요. PAL 아카데미에서 학원을 먼저 만들거나 초대 코드로 참여해 주세요.'), h('a.btn.primary.wide', { href: '/palacademy/' }, 'PAL 아카데미 열기'))));
    const want = new URLSearchParams(location.search).get('aid') || localStorage.getItem(LS);
    pick((S.academies.find((a) => a.id === want) || S.academies[0]).id);
  }
  async function pick(aid) {
    S.aid = aid; localStorage.setItem(LS, aid); S.api = Lab.staffApi(() => S.aid); S.R = null;
    shell(); await refresh(true); startPoll();
  }
  async function refresh(first) {
    try { S.R = await S.api('roster', {}); S.locked = false; }
    catch (e) { if (e.code === 'subscription_required') { S.locked = true; try { S.R = { sub: { active: false }, academy: { name: '' }, students: [], classes: [], today: {}, online: {}, settings: {}, staffOnline: [] }; S.status = await S.api('status', {}); } catch (x) {} if (first && !['pay', 'admin'].includes(S.tab)) S.tab = 'pay'; } else { err(e); return; } }
    shell(); view();
  }

  /* ---------- 틀 ---------- */
  function shell() {
    const sel = h('select.in.sm', { 'aria-label': '학원', onchange: (e) => pick(e.target.value) }, S.academies.map((a) => h('option', { value: a.id, selected: a.id === S.aid }, a.name)));
    const sub = S.R && S.R.sub;
    mount($app, h('div.hubwrap',
      h('header.top', h('div.brand', h('span.mark', 'PAL'), 'Attend ', h('em.beta', '테스트')), sel, h('span.grow'),
        sub && sub.active ? h('span.chip.ok', '이용권 ' + new Date(sub.until).toLocaleDateString('ko-KR') + '까지') : S.isAdmin ? h('span.chip.warn', '이용권 없음 (관리자 권한으로 열람)') : h('span.chip.warn', '이용권 필요'),
        S.rest > Date.now() ? h('span.chip.warn', 'svg:cup:14', ' 휴식 중') : null,
        h('span.faint', S.user.displayName || S.user.email), h('a.btn.ghost.sm', { href: '/palacademy/' }, 'PAL 아카데미')),
      h('nav.tabs', TABS.filter((t) => t[0] !== 'admin' || S.isAdmin).map(([k, ic, t]) => h('button.tab' + (S.tab === k ? '.on' : ''), { type: 'button', onclick: () => { S.tab = k; shell(); view(); } }, 'svg:' + ic + ':18', t))),
      h('main#main')));
  }
  const main = () => document.getElementById('main');
  function view() { const m = main(); if (!m) return; if (S.locked && !['pay', 'admin', 'parent'].includes(S.tab)) { return mount(m, h('div.card', h('h3', 'svg:lock:18', ' 이용권이 필요해요'), h('p', '출결 시스템은 추가 이용권을 결제해야 쓸 수 있어요. 지금은 테스트 환경이라 Google Pay 테스트 결제(청구 없음)로 켤 수 있어요.'), h('button.btn.primary', { onclick: () => { S.tab = 'pay'; shell(); view(); } }, '이용권 화면으로'))); } ({ board, kiosk, phone, ars, parent, pay, admin }[S.tab] || board)(m); }

  /* ---------- 오늘 출결 ---------- */
  const STN = { in: '출석', late: '지각', early: '조퇴', absent: '결석', excused: '사유 결석' };
  const todayCls = (st) => { const dow = new Date().getDay(); const c = (S.R.classes || []).find((x) => st.classes.includes(x.id) && x.sched.some((s) => s.d === dow)) || (S.R.classes || []).find((x) => st.classes.includes(x.id)); return c ? c.id : 'x'; };
  const stateOf = (st) => { const t = S.R.today[st.id] || { att: {} }; const v = Object.values(t.att || {}); const bad = v.find((x) => x.st === 'absent' || x.st === 'excused'); if (bad) return { k: bad.st, t: STN[bad.st] }; if (t.out) return { k: 'out', t: '하원 ' + hm(t.out) }; if (t.in) { const l = v.find((x) => x.st === 'late'); return { k: l ? 'late' : 'in', t: (l ? '지각 ' : '등원 ') + hm(t.in) }; } return { k: 'none', t: '미등원' }; };
  function board(m) {
    const R = S.R, list = R.students.slice().sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    const cnt = { in: 0, late: 0, out: 0, absent: 0, none: 0 }; list.forEach((s) => { const k = stateOf(s).k; cnt[k === 'excused' ? 'absent' : k === 'early' ? 'out' : k] = (cnt[k === 'excused' ? 'absent' : k === 'early' ? 'out' : k] || 0) + 1; });
    const q = h('input.in.sm', { type: 'search', placeholder: '이름 검색', oninput: () => draw() });
    const body = h('div.card.nopad'); const draw = () => {
      const f = q.value.trim(); mount(body, h('table.tbl', h('thead', h('tr', h('th', '학생'), h('th', '상태'), h('th', '학부모 앱'), h('th', '처리'), h('th', '통화'))),
        h('tbody', list.filter((s) => !f || s.name.includes(f)).map((s) => { const st = stateOf(s); const on = R.online[s.id];
          const mark = (k) => h('button.btn.mini', { type: 'button', title: STN[k], onclick: (e) => busy(e.currentTarget, async () => { await S.api('mark', { sid: s.id, cid: todayCls(s), st: k }); toast(`${s.name} ${STN[k]} 처리`); await refresh(); }) }, STN[k]);
          return h('tr', h('td', h('b', s.name), h('div.faint', s.grade || '')), h('td', h('span.stat.' + st.k, st.t)), h('td', h('span.dot' + (on ? '.on' : ''), { title: on ? '앱이 켜져 있어요' : '앱이 꺼져 있거나 알림 설정 전이에요' }), on ? ' 연결됨' : s.palNo ? ' 꺼짐' : ' 번호 없음'), h('td.acts', mark('in'), mark('late'), mark('absent'), mark('early')),
            h('td.acts', h('button.btn.mini.icon', { type: 'button', 'aria-label': s.name + ' 음성 통화', onclick: () => callStudent(s, 'voice') }, 'svg:phone:16'), h('button.btn.mini.icon', { type: 'button', 'aria-label': s.name + ' 영상 통화', onclick: () => callStudent(s, 'video') }, 'svg:video:16'))); })))); };
    draw();
    mount(m, h('div.row.between', h('div.stats', ...[['등원', cnt.in], ['지각', cnt.late], ['하원', cnt.out], ['결석', cnt.absent], ['미등원', cnt.none]].map(([t, n]) => h('div.stat-box', h('b', n || 0), h('span', t)))), h('div.row', q, h('button.btn.ghost.sm', { onclick: () => refresh() }, 'svg:refresh:16', ' 새로고침'))),
      list.length ? body : h('div.card', '이 학원에 학생이 없어요. PAL 아카데미에서 학생을 먼저 등록해 주세요.'),
      h('p.faint', `${R.day} · 이 화면의 출결은 테스트 데이터로만 저장돼요.` + (R.settings.mirror ? ' (연동 켜짐: 기존 PAL 아카데미 출결에도 같이 기록)' : '')));
  }

  /* ---------- 키오스크 ---------- */
  function kiosk(m) {
    const R = S.R, st = R.settings; const url = location.origin + '/pallab/kiosk.html?aid=' + S.aid;
    const chk = (k, t, d) => h('label.chk', h('input', { type: 'checkbox', checked: !!st[k], onchange: (e) => { st[k] = e.target.checked; } }), ' ', t, d ? h('small.muted', ' — ' + d) : null);
    const num = (k, t) => h('label.fld.inline', t, h('input.in.num', { type: 'number', min: 0, max: 600, value: st[k], oninput: (e) => { st[k] = Number(e.target.value); } }));
    const miss = R.students.filter((s) => !s.palNo);
    mount(m, h('div.card', h('h3', 'svg:tablet:18', ' 출결 키오스크 (입구 태블릿)'), h('p', '학원 입구 태블릿에서 아래 주소를 열고 학원 계정으로 로그인해 두세요. 학생이 PAL 학생번호 · QR 카드 · 전화번호 뒤 4자리로 등원/하원을 찍으면 수업 출석·지각·조퇴가 기록되고 학부모 앱에 알림이 가요.'),
        h('div.row', h('input.in.grow', { value: url, readonly: true, onfocus: (e) => e.target.select() }), h('a.btn.primary', { href: url, target: '_blank', rel: 'noopener' }, '키오스크 열기'), h('button.btn.ghost', { onclick: () => navigator.clipboard && navigator.clipboard.writeText(url).then(() => toast('주소를 복사했어요')) }, '복사'))),
      h('div.card', h('h3', 'svg:gear:18', ' 출결 규칙'), h('div.row.wrap', num('before', '수업 몇 분 전부터 등원 인정'), num('grace', '지각 유예(분)')),
        chk('early', '수업이 10분 넘게 남았는데 하원하면 조퇴 처리'), chk('notifyIn', '등원 알림을 학부모 앱에 보내기'), chk('notifyOut', '하원 알림을 학부모 앱에 보내기'),
        chk('mirror', '기존 PAL 아카데미 출결·알림에도 같이 기록', '켜면 실제 출결 데이터에 들어가요. 테스트 중에는 꺼 두세요'),
        h('div.row', h('button.btn.primary', { onclick: (e) => busy(e.currentTarget, async () => { await S.api('setSettings', { settings: st }); toast('저장했어요'); }) }, '저장'))),
      h('div.card', h('h3', 'svg:card:18', ' 학생번호 (QR 카드 · 키오스크용)'), h('p', `학생번호가 없는 학생이 ${miss.length}명 있어요. (학부모 앱 로그인 · 키오스크 · QR 카드에 같이 써요)`),
        miss.length ? h('button.btn.primary', { onclick: (e) => busy(e.currentTarget, async () => { const tok = await g.palAuth.getIdToken(false); for (let i = 0; i < miss.length; i += 10) { const r = await fetch(Lab.PARENTS_API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ action: 'issue', aid: S.aid, sids: miss.slice(i, i + 10).map((s) => s.id) }) }); if (!r.ok) throw new Error('학생번호를 만들지 못했어요'); } toast('학생번호를 만들었어요'); await refresh(); }) }, '없는 학생에게 모두 발급') : null,
        h('div.chips', R.students.map((s) => h('span.chip', s.name, ' ', h('code', s.palNo || '—'))))));
  }

  /* ---------- 전화 ---------- */
  const ext = (s, i) => 1001 + i;
  function phone(m) {
    const R = S.R, list = R.students.slice().sort((a, b) => a.id.localeCompare(b.id)).map((s, i) => Object.assign({ ext: String(ext(s, i)) }, s));
    let num = ''; const disp = h('div.pv-disp', ''), match = h('div.pv-match');
    const upd = () => { disp.textContent = num || '내선번호 또는 이름'; const hit = num ? list.filter((s) => s.ext.startsWith(num)) : []; mount(match, hit.slice(0, 4).map((s) => h('button.pv-cm', { type: 'button', onclick: () => { num = s.ext; upd(); } }, h('b', s.name), ' ', h('small', s.ext)))); };
    const go = (kind) => { const s = list.find((x) => x.ext === num) || (match.firstChild && list.find((x) => x.ext.startsWith(num))); if (!s) return toast('내선번호를 확인해 주세요 (아래 연락처 참고)', 'err'); callStudent(s, kind); };
    const recents = JSON.parse(localStorage.getItem('pallab:recent:' + S.aid) || '[]');
    const rest = (mins) => S.api('staffPoll', { rest: mins }).then((r) => { S.rest = r.rest; shell(); view(); toast(mins ? `${mins}분 동안 수신 전화를 받지 않아요` : '휴식을 마쳤어요'); }).catch(err);
    const vmBox = h('div.card'), incBox = h('div.card');
    mount(m, h('div.phone-grid',
      h('div.pv-phone', disp, match, Lab.dialpad({ onKey: (k) => { if (/\d/.test(k) && num.length < 6) { num += k; upd(); } } }),
        h('div.pv-callrow', h('button.pv-round.green', { type: 'button', 'aria-label': '음성 통화', onclick: () => go('voice') }, 'svg:phone:28'), h('button.pv-round.blue', { type: 'button', 'aria-label': '영상 통화', onclick: () => go('video') }, 'svg:video:28'), h('button.pv-round.gray', { type: 'button', 'aria-label': '지우기', onclick: () => { num = num.slice(0, -1); upd(); } }, 'svg:back:26'))),
      h('div', h('div.card', h('h3', 'svg:users:18', ' 연락처 (전화번호 없이 앱으로 바로 연결)'), h('div.contacts', list.map((s) => h('div.crow', h('div.pv-ava.sm', s.name.slice(0, 1)), h('div.grow', h('b', s.name), h('div.faint', '내선 ' + s.ext + (R.online[s.id] ? ' · 앱 연결됨' : ''))), h('button.btn.mini.icon', { 'aria-label': s.name + ' 음성 통화', onclick: () => callStudent(s, 'voice') }, 'svg:phone:16'), h('button.btn.mini.icon', { 'aria-label': s.name + ' 영상 통화', onclick: () => callStudent(s, 'video') }, 'svg:video:16'))))),
        h('div.card', h('h3', 'svg:headset:18', ' 상담 상태'), h('p', R.staffOnline.length ? `지금 ${R.staffOnline.filter((x) => !x.rest).length}명이 전화를 받을 수 있어요. (이 화면을 열어 두면 학부모 전화가 와요)` : '이 화면을 열어 두면 학부모가 ARS 에서 상담원 연결을 눌렀을 때 전화가 와요.'),
          h('div.row', h('button.btn.ghost', { onclick: () => rest(10) }, 'svg:cup:16', ' 10분 휴식'), h('button.btn.ghost', { onclick: () => rest(30) }, '30분'), S.rest > Date.now() ? h('button.btn.primary', { onclick: () => rest(0) }, '휴식 끝') : null), h('p.faint', '폭언 등으로 힘들 때 휴식(업무 일시 중단)을 눌러 수신을 멈출 수 있어요. 산업안전보건법 제41조: 근로자는 업무의 일시적 중단 · 전환을 요구할 수 있고, 이를 이유로 불이익을 줄 수 없어요.')),
        vmBox, incBox)));
    upd(); loadVm(vmBox); loadInc(incBox);
  }
  async function loadVm(box) {
    try { const r = await S.api('vmList', {}); mount(box, h('h3', 'svg:voicemail:18', ' 남긴 메시지 (ARS)'), r.items.length ? r.items.map((x) => h('div.vm' + (x.read ? '' : '.new'), h('div.grow', h('b', x.name), ' ', h('small.faint', new Date(x.at).toLocaleString('ko-KR')), x.text ? h('div', x.text) : null),
      x.hasAudio ? h('button.btn.mini', { onclick: async (e) => busy(e.currentTarget, async () => { const a = await S.api('vmGet', { id: x.id }); const au = new Audio(a.audio); await au.play(); x.read = true; }) }, 'svg:play:14', ` 듣기 ${x.secs}초`) : null, h('button.btn.mini.icon', { 'aria-label': '지우기', onclick: async () => { await S.api('vmDel', { id: x.id }); loadVm(box); } }, 'svg:trash:14'))) : h('p.faint', '남긴 메시지가 없어요.')); } catch (e) { mount(box, h('p.faint', e.message)); }
  }
  async function loadInc(box) {
    try { const r = await S.api('incidents', {}); mount(box, h('h3', 'svg:shield:18', ' 폭언 대응 기록'), h('p.faint', '[폭언 대응]을 누른 기록이에요. 고객응대근로자 보호 조치 자료로 쓸 수 있어요.'), r.items.length ? r.items.map((x) => h('div.vm', h('div.grow', h('b', x.name), ` · ${x.step}차 경고 · ${x.by} `, h('small.faint', new Date(x.at).toLocaleString('ko-KR')), x.note ? h('div', x.note) : null))) : h('p.faint', '기록이 없어요.')); } catch (e) { mount(box, h('p.faint', e.message)); }
  }

  /* ---------- 통화 시작 · 수신 ---------- */
  async function startCall(info, caller, kind, id, who) {
    if (S.call) return toast('이미 통화 중이에요');
    const c = new Lab.Call({ api: S.api, id, kind, caller, ice: S.R.ice }); S.call = c;
    const scr = Lab.callScreen({ name: who, sub: '통화 중', call: c, noAvatar: false, onEnd: (r) => { S.call = null; if (r === 'abuse' || r === 'hangup') { shell(); view(); } }, extra: [
      { icon: 'shield', label: '폭언 대응', cls: 'warnb', onclick: async () => { try { const r = await S.api('warn', { id }); toast(r.ended ? '2차 경고 후 통화를 종료했어요. 잠시 쉬어도 돼요.' : '1차 경고 안내를 상대에게 들려줬어요.'); if (r.ended) { S.rest = 0; } } catch (e) { err(e); } } },
    ] });
    try { await c.start(); } catch (e) { err(e); c.finish('media', 'me'); S.call = null; try { await S.api('callEnd', { id, reason: 'cancel' }); } catch (x) {} }
    return scr;
  }
  async function callStudent(s, kind) {
    if (S.call) return toast('이미 통화 중이에요');
    try { const r = await S.api('callStart', { sid: s.id, kind }); if (!r.parentOnline) toast('학부모 앱이 꺼져 있을 수 있어요. 45초 안에 받지 않으면 부재중으로 남아요.'); const rec = JSON.parse(localStorage.getItem('pallab:recent:' + S.aid) || '[]').filter((x) => x.sid !== s.id); rec.unshift({ sid: s.id, name: s.name, at: Date.now(), kind }); localStorage.setItem('pallab:recent:' + S.aid, JSON.stringify(rec.slice(0, 20)));
      await startCall(s, true, kind, r.id, s.name + ' 학부모'); } catch (e) { err(e); }
  }
  function startPoll() {
    clearInterval(S.poller); let n = 0;
    S.poller = setInterval(async () => {
      if (!S.aid || S.locked || document.hidden && n++ % 4) return;
      try { const r = await S.api('staffPoll', {}); S.rest = r.rest;
        if (S.call || S.incomingUp) return;
        const q = r.queue.find((x) => !S.seen.has(x.id)); if (!q) return; S.seen.add(q.id); S.incomingUp = true;
        Lab.notify('전화가 왔어요', q.name + (q.dept ? ' · ' + q.dept : ''), 'inc');
        Lab.incoming({ name: q.name, sub: q.dept ? q.dept + ' 상담 요청' : '상담 요청 (ARS 에서 연결)', kind: q.kind,
          onAccept: async () => { S.incomingUp = false; try { await S.api('callAccept', { id: q.id }); await startCall(q, false, q.kind, q.id, q.name); } catch (e) { err(e); } },
          onReject: async () => { S.incomingUp = false; try { await S.api('callEnd', { id: q.id, reason: 'rejected' }); } catch (e) {} } });
      } catch (e) { if (e.code === 'subscription_required') { S.locked = true; } }
    }, 2000);
    setInterval(() => { if (S.tab === 'board' && !S.call && !document.hidden && S.R) refresh(); }, 30000);
  }

  /* ---------- ARS ---------- */
  async function ars(m) {
    mount(m, h('div.card', '불러오는 중…'));
    try { const r = await S.api('arsGet', {}); const box = h('div'); mount(m, h('p.muted', '학부모가 학원에 전화를 걸면 맨 처음 이 안내가 나오고, 번호를 누르면 정해 둔 동작을 해요. (전화기에서 쓰는 ARS 와 같은 방식이에요)'), box); Lab.arsEditor(box, r.ars, r.defaults, async (a) => { const x = await S.api('arsSet', { ars: a }); }); } catch (e) { mount(m, h('div.card', e.message)); }
  }

  /* ---------- 학부모 앱 ---------- */
  function parent(m) {
    const url = location.origin + '/pallab/parent.html?aid=' + S.aid; const d = (S.R && S.R.downloads) || (S.status && S.status.downloads) || {}; const on = Object.keys(S.R.online || {}).length;
    const dl = (ic, t, link, note) => h('div.dlrow', h('div.dlic', 'svg:' + ic + ':26'), h('div.grow', h('b', t), h('div.faint', note)), link ? h('a.btn.primary', { href: link, rel: 'noopener' }, 'svg:download:16', ' 받기') : h('span.chip', '준비 중'));
    mount(m, h('div.card', h('h3', 'svg:bell:18', ' 학부모 앱 (테스트)'), h('p', '학부모는 아래 주소(학원 코드가 들어 있어요)를 열고 자녀 이름과 학원에 등록된 학부모 전화번호 뒤 4자리로 들어와요. 학생 정보에 학부모 연락처가 있어야 해요. 등원·하원·지각·결석 알림과 학원 전화를 이 앱에서 받아요. 처음 들어오면 설치 → 알림 허용 → 배터리 최적화 제외 순서로 안내해요.'),
        h('div.row', h('input.in.grow', { value: url, readonly: true, onfocus: (e) => e.target.select() }), h('a.btn.primary', { href: url, target: '_blank', rel: 'noopener' }, '열기'), h('button.btn.ghost', { onclick: () => navigator.clipboard && navigator.clipboard.writeText(url).then(() => toast('주소를 복사했어요')) }, '복사')),
        h('p.faint', `지금 앱이 켜져 있는 학생: ${on}명`)),
      h('div.card', h('h3', 'svg:download:18', ' 설치 파일'), dl('android', '안드로이드 (APK)', d.apk, '설치 후 알림 · 배터리 최적화 제외를 안내해요'), dl('desktop', '윈도우 (exe)', d.exe, '컴퓨터에서 알림을 받을 때'), dl('apple', '아이폰 (iOS)', d.ios || '', '나중에 만들 예정이에요 (지금은 사파리 → 홈 화면에 추가)'),
        h('p.faint', '파일 주소는 시스템 관리자 탭에서 넣어요. 주소가 비어 있으면 “준비 중”으로 보여요.')),
      h('div.card', h('h3', 'svg:alert:18', ' 알림이 오는 방식 (꼭 읽어 주세요)'), h('ul.plain', h('li', '지금은 앱이 켜져 있는 동안 3초마다 확인하는 방식이에요. 앱이 완전히 꺼져 있으면 알림이 늦거나 안 올 수 있어요.'), h('li', '그래서 안드로이드는 “배터리 최적화 제외”가 꼭 필요해요. (APK 앱에서는 앱이 직접 요청하고, 웹에서는 설정 화면 안내만 해요)'), h('li', '앱이 꺼져 있어도 바로 울리게 하려면 FCM(안드로이드)·APNs(아이폰) 푸시를 따로 연결해야 해요. 다음 단계예요.'))));
  }

  /* ---------- 이용권 (Google Pay 테스트) ---------- */
  async function pay(m) {
    let st; try { st = await S.api('status', {}); S.status = st; } catch (e) { return mount(m, h('div.card', e.message)); }
    const ok = st.sub.active; const btn = h('button.btn.primary.big', { onclick: (e) => busy(e.currentTarget, async () => {
      if (!g.PalGPay) throw new Error('Google Pay 도구를 불러오지 못했어요.');
      const token = await g.PalGPay.pay({ test: true, price: st.price, cfg: { merchantName: 'PALAttend (테스트)' } });
      const r = await S.api('pay', { token, test: true }); toast('테스트 결제 완료 (청구 없음) · 이용권이 켜졌어요'); await refresh();
    }) }, 'svg:card:18', ` ${won(st.price)} · Google Pay 로 ${st.periodDays}일 이용권 ${ok ? '연장' : '켜기'} (테스트)`);
    mount(m, h('div.card', h('h3', 'svg:card:18', ' 출결 시스템 이용권'), h('div.price', h('b', won(st.price)), h('span', ` / ${st.periodDays}일`)),
        h('p', ok ? `이용 중이에요. ${new Date(st.sub.until).toLocaleString('ko-KR')} 까지.` : '아직 이용권이 없어요. 출결 키오스크 · 학부모 알림 · 전화 · ARS 를 모두 쓸 수 있어요.'),
        h('div.warnbox', 'svg:alert:18', ' 테스트 환경이에요. Google Pay 테스트 카드로 결제 창만 확인하고 ', h('b', '실제로 돈이 빠져나가지 않아요'), '. 실제 결제는 나중에 통합 요금제와 함께 열어요.'),
        S.R && S.R.sub !== undefined ? btn : btn, h('p.faint', '결제는 학원 대표(소유자)만 할 수 있어요. 시스템 관리자는 시스템 관리자 탭에서 이용권을 직접 지급 · 회수해요.')));
  }

  /* ---------- 시스템 관리자 ---------- */
  async function admin(m) {
    mount(m, h('div.card', '불러오는 중…'));
    try {
      const r = await Lab.staffApi('')('adminList', {}); const cfg = r.cfg; const f = { price: cfg.price, periodDays: cfg.periodDays, ice: JSON.stringify(cfg.ice || []), apk: cfg.downloads.apk, exe: cfg.downloads.exe, ios: cfg.downloads.ios };
      const fld = (t, k, ty) => h('label.fld', t, h('input.in', { type: ty || 'text', value: f[k], oninput: (e) => { f[k] = e.target.value; } }));
      mount(m, h('div.card', h('h3', 'svg:gear:18', ' 이용권 · 설치 파일 · 연결 설정'), h('div.grid3', fld('이용권 가격(원)', 'price', 'number'), fld('이용 기간(일)', 'periodDays', 'number')),
          fld('TURN/STUN 서버 (JSON, 선택) — 엄격한 통신망에서도 통화가 이어지게 해요', 'ice'), fld('안드로이드 APK 주소(https)', 'apk'), fld('윈도우 exe 주소(https)', 'exe'), fld('아이폰 앱 주소(https)', 'ios'),
          h('button.btn.primary', { onclick: (e) => busy(e.currentTarget, async () => { let ice; try { ice = JSON.parse(f.ice || '[]'); } catch (x) { throw new Error('TURN 설정이 올바른 JSON 이 아니에요'); } await Lab.staffApi('')('adminSetConfig', { price: Number(f.price), periodDays: Number(f.periodDays), ice, downloads: { apk: f.apk, exe: f.exe, ios: f.ios } }); toast('저장했어요'); }) }, '저장')),
        h('div.card.nopad', h('h3.pad', 'svg:school:18', ' 학원별 이용권'), h('table.tbl', h('thead', h('tr', h('th', '학원'), h('th', '이용권'), h('th', '관리'))), h('tbody', r.academies.map((a) => h('tr', h('td', h('b', a.name)), h('td', a.active ? h('span.stat.in', new Date(a.until).toLocaleDateString('ko-KR') + '까지') : h('span.stat.none', '없음')),
          h('td.acts', h('button.btn.mini', { onclick: () => pick(a.id) }, '이 학원 열기'), ...[30, 90].map((d) => h('button.btn.mini', { onclick: (e) => busy(e.currentTarget, async () => { await Lab.staffApi(a.id)('adminGrant', { days: d }); toast(`${a.name} ${d}일 지급`); admin(m); }) }, '+' + d + '일')), a.active ? h('button.btn.mini', { onclick: (e) => busy(e.currentTarget, async () => { await Lab.staffApi(a.id)('adminGrant', { days: 0 }); toast('회수했어요'); admin(m); }) }, '회수') : null))))),
          h('p.faint.pad', '“이 학원 열기”를 누르면 그 학원의 출결 · 전화 · ARS 를 관리자 권한으로 열어 볼 수 있어요 (이용권이 없어도 돼요).')));
    } catch (e) { mount(m, h('div.card', e.message)); }
  }

  (async () => {
    const u = await waitAuth(); if (!u) return landing();
    S.user = { uid: u.uid, email: u.email || '', displayName: u.displayName || '' };
    g.palAuth.onAuthStateChanged((x) => { if (!x && S.user) location.reload(); });
    start().catch(err);
  })();
})(window);

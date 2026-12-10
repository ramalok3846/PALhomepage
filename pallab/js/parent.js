/* PALAttend(테스트) — 학부모 앱: 이름 + 학부모 전화번호 뒤 4자리 로그인 → 출결 알림 · 학원에 전화(ARS → 상담원) · 학원이 거는 전화 받기
 * 처음 들어오면 [설치 → 알림 허용 → 배터리 최적화 제외] 를 차례로 안내해요. */
(function (g) {
  'use strict';
  const Lab = g.Lab, { h, mount, toast, pad, hm } = Lab; const $app = document.getElementById('app');
  const K = 'pallab:parent'; const S = { tok: '', cfg: null, tab: 'att', feed: [], since: 0, today: null, call: null, seen: new Set(), recent: [] };
  const load = () => { try { return JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { return null; } };
  const api = Lab.parentApi(() => S.tok);
  const SET = 'pallab:setup'; const setup = () => { try { return JSON.parse(localStorage.getItem(SET) || '{}'); } catch (e) { return {}; } }; const setSetup = (o) => localStorage.setItem(SET, JSON.stringify(Object.assign(setup(), o)));
  let deferred = null; g.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; if (S.cfg) view(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !Lab.NATIVE) g.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

  /* ---------- 로그인 ---------- */
  function loginView(msg) {
    const qs = new URLSearchParams(location.search); const saved = load() || {};
    const aid0 = qs.get('aid') || (S.draft && S.draft.aid) || localStorage.getItem(K + ':aid') || '';
    const aidIn = h('input.in', { type: 'text', maxlength: 24, placeholder: '학원 코드 (링크로 들어오면 자동)', autocomplete: 'off', value: aid0 });
    const name = h('input.in', { type: 'text', maxlength: 30, placeholder: '자녀 이름', autocomplete: 'off', value: (S.draft && S.draft.name) || localStorage.getItem(K + ':name') || '' });
    const p4 = h('input.in.big', { type: 'tel', inputmode: 'numeric', maxlength: 4, placeholder: '0000', autocomplete: 'off', style: 'text-align:center;letter-spacing:.4em' });
    const go = async (e) => { const b = e.currentTarget; b.disabled = true; S.draft = { aid: aidIn.value.trim(), name: name.value.trim() }; try { const r = await Lab.parentLogin(aidIn.value.trim(), name.value.trim(), p4.value.trim()); localStorage.setItem(K, JSON.stringify({ token: r.token, exp: r.exp, child: r.child, academy: r.academy })); localStorage.setItem(K + ':aid', aidIn.value.trim()); localStorage.setItem(K + ':name', name.value.trim()); S.tok = r.token; await enter(); } catch (x) { loginView(x.message); } b.disabled = false; };
    p4.addEventListener('input', () => { p4.value = p4.value.replace(/\D/g, '').slice(0, 4); });
    p4.addEventListener('keydown', (e) => { if (e.key === 'Enter') go({ currentTarget: loginBtn }); });
    const loginBtn = h('button.btn.primary.wide', { onclick: go }, '들어가기');
    mount($app, h('div.plogin', h('div.plogo', 'svg:check:36'), h('h1', 'PALAttend'), h('p.muted', '자녀 이름과 학원에 등록한 학부모 전화번호 뒤 4자리로 들어와요. 아이의 등원 · 하원 알림을 받고 학원과 앱으로 전화할 수 있어요.'),
      aid0 ? null : h('label.fld', '학원 코드', aidIn), name, h('label.fld', '전화번호 뒤 4자리', p4), msg ? h('p.bad', msg) : null, loginBtn,
      h('p.faint', '실제 전화번호는 알려주지 않아도 돼요 (테스트 버전). 학원에 등록한 번호와 다르면 학원에 문의해 주세요.')));
    if (aid0) aidIn.type = 'hidden';
  }
  async function enter() {
    try { S.cfg = await api('config', {}); }
    catch (e) { if (e.code === 'bad_token' || e.code === 'revoked' || e.code === 'token_expired') { localStorage.removeItem(K); return loginView(e.message); } if (e.code === 'subscription_required') { S.cfg = { blocked: true, academy: { name: '' } }; return mount($app, h('div.plogin', h('h1', '아직 준비 중이에요'), h('p', '이 학원은 출결 알림 서비스를 아직 켜지 않았어요. 학원에 문의해 주세요.'), h('button.btn.ghost', { onclick: () => { localStorage.removeItem(K); loginView(); } }, '다른 번호로'))); } S.cfg = (S.cfg) || null; return mount($app, h('div.plogin', h('p', e.message), h('button.btn.primary', { onclick: enter }, '다시 시도'))); }
    shell(); view(); startPoll();
  }

  /* ---------- 틀 ---------- */
  function shell() {
    mount($app, h('div.pshell', h('header.ptop', h('div', h('b', S.cfg.child.name), h('small', ' ' + (S.cfg.child.grade || ''))), h('div.faint', S.cfg.academy.name), h('span.grow')), h('main#pmain'),
      h('nav.pnav', [['att', 'bell', '출결'], ['call', 'phone', '전화'], ['me', 'user', '내 앱']].map(([k, ic, t]) => h('button' + (S.tab === k ? '.on' : ''), { type: 'button', onclick: () => { S.tab = k; shell(); view(); } }, 'svg:' + ic + ':24', h('span', t))))));
  }
  const view = () => { const m = document.getElementById('pmain'); if (!m) return; ({ att, call, me }[S.tab] || att)(m); };

  /* ---------- 출결 ---------- */
  const T = { in: ['등원', 'ok'], late: ['지각', 'warn'], out: ['하원', 'out'], absent: ['결석', 'bad'], note: ['안내', 'out'], call: ['부재중', 'bad'] };
  function att(m) {
    const t = S.today; let st = ['아직 등원 전이에요', 'none'];
    if (t) { if (t.out) st = ['하원했어요 ' + hm(t.out), 'out']; else if (t.in) st = [(t.items.some((x) => x.st === 'late') ? '지각 · ' : '등원했어요 ') + hm(t.in), t.items.some((x) => x.st === 'late') ? 'warn' : 'ok']; if (t.items.some((x) => x.st === 'absent' || x.st === 'excused')) st = ['결석으로 처리됐어요', 'bad']; }
    mount(m, setupCard(), h('div.today.' + st[1], h('small', '오늘'), h('b', st[0]), t && t.items.length ? h('div.chips', t.items.map((x) => h('span.chip', x.cls + ' ' + ({ in: '출석', late: '지각', early: '조퇴', absent: '결석', excused: '사유 결석' }[x.st] || x.st)))) : null),
      h('h3.sh', '최근 알림'), S.feed.length ? h('div.feed', S.feed.slice().reverse().slice(0, 30).map((f) => { const x = T[f.t] || T.note; return h('div.fi', h('span.chip.' + x[1], x[0]), h('div.grow', f.text), h('small.faint', new Date(f.at).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }) + ' ' + hm(f.at))); })) : h('p.faint', '아직 알림이 없어요. 아이가 등원하면 여기에 나타나요.'));
  }

  /* ---------- 처음 설정: 설치 → 알림 → 배터리 ---------- */
  function setupCard() {
    const s = setup(), perm = Lab.notifPerm(), dl = (S.cfg && S.cfg.downloads) || {}; const installed = Lab.standalone();
    const done = { install: installed || s.install, notif: perm === 'granted', battery: s.battery || Lab.isIOS() };
    if (done.install && done.notif && done.battery) return null; if (s.hide) return null;
    const step = (n, ok, title, desc, ...acts) => h('div.step' + (ok ? '.ok' : ''), h('div.sn', ok ? 'svg:check:18' : String(n)), h('div.grow', h('b', title), h('div.faint', desc), h('div.row.wrap', ...acts)));
    const link = (ic, t, href) => href ? h('a.btn.ghost.sm', { href, rel: 'noopener' }, 'svg:' + ic + ':16', ' ' + t) : h('span.chip', t + ' 준비 중');
    return h('div.card.setup', h('h3', 'svg:bell:18', ' 알림을 받으려면 3가지만 해 주세요'),
      step(1, done.install, '앱 설치', Lab.isIOS() ? '아이폰 앱은 나중에 나와요. 지금은 사파리 공유 버튼 → 홈 화면에 추가를 눌러 주세요.' : '앱으로 설치하면 알림이 더 잘 와요.',
        deferred ? h('button.btn.primary.sm', { onclick: async () => { deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; setSetup({ install: true }); view(); } }, 'svg:download:16', ' 이 기기에 설치') : null,
        link('android', '안드로이드 APK', dl.apk), link('desktop', '윈도우 exe', dl.exe), h('span.chip', '아이폰 앱 준비 중'), h('button.btn.ghost.sm', { onclick: () => { setSetup({ install: true }); view(); } }, '이미 설치했어요')),
      step(2, done.notif, '알림 허용', perm === 'denied' ? '알림이 막혀 있어요. 브라우저/기기 설정에서 이 앱의 알림을 허용해 주세요.' : perm === 'unsupported' ? '이 브라우저는 알림을 지원하지 않아요. 앱을 설치해 주세요.' : '등원 · 하원 · 학원 전화를 알려 드려요.',
        perm === 'default' ? h('button.btn.primary.sm', { onclick: async () => { const r = await Lab.askNotif(); toast(r === 'granted' ? '알림을 켰어요' : '알림이 허용되지 않았어요'); view(); } }, 'svg:bell:16', ' 알림 허용') : null),
      step(3, done.battery, '배터리 최적화 제외', Lab.isIOS() ? '아이폰은 필요 없어요.' : '꺼 두면 앱이 닫혔을 때 알림이 늦거나 안 와요. “제한 없음/최적화 안 함”으로 바꿔 주세요.',
        h('button.btn.primary.sm', { onclick: async () => { const r = await Lab.askBattery(); if (r === 'granted') { setSetup({ battery: true }); toast('배터리 최적화에서 제외했어요'); view(); } else if (r === 'manual') { toast('설정 → 앱 → PALAttend → 배터리 → 제한 없음 으로 바꿔 주세요'); } } }, 'svg:battery:16', ' 설정 열기'), h('button.btn.ghost.sm', { onclick: () => { setSetup({ battery: true }); view(); } }, '설정했어요')),
      h('div.row', h('button.btn.ghost.sm', { onclick: () => { setSetup({ hide: true }); view(); } }, '나중에')));
  }

  /* ---------- 전화 (삼성 전화기처럼) ---------- */
  function call(m) {
    let num = ''; const disp = h('div.pv-disp', ''); const upd = () => { disp.textContent = num || S.cfg.academy.name; disp.classList.toggle('ph', !num); };
    const recent = JSON.parse(localStorage.getItem(K + ':recent') || '[]'); let tab = 'pad';
    const start = (kind) => callAcademy(kind);
    const body = h('div.pbody'); const draw = () => {
      if (tab === 'pad') mount(body, disp, h('div.pv-hint', '전화번호 없이 앱으로 바로 걸려요. 처음엔 자동응답(ARS) 안내가 나와요.'), Lab.dialpad({ onKey: (k) => { if (num.length < 12) { num += k; upd(); } } }), h('div.pv-callrow', h('button.pv-round.green', { type: 'button', 'aria-label': '음성 통화', onclick: () => start('voice') }, 'svg:phone:28'), h('button.pv-round.blue', { type: 'button', 'aria-label': '영상 통화', onclick: () => start('video') }, 'svg:video:28'), h('button.pv-round.gray', { type: 'button', 'aria-label': '지우기', onclick: () => { num = num.slice(0, -1); upd(); } }, 'svg:back:26')));
      else if (tab === 'rec') mount(body, recent.length ? recent.map((r) => h('div.crow', h('div.pv-ava.sm', 'svg:' + (r.kind === 'video' ? 'video' : 'phone') + ':16'), h('div.grow', h('b', r.name), h('div.faint', new Date(r.at).toLocaleString('ko-KR') + ' · ' + r.result)), h('button.btn.mini.icon', { 'aria-label': '다시 걸기', onclick: () => start(r.kind) }, 'svg:phone:16'))) : h('p.faint.pad', '통화 기록이 없어요.'));
      else mount(body, h('div.crow', h('div.pv-ava.sm', S.cfg.academy.name.slice(0, 1)), h('div.grow', h('b', S.cfg.academy.name), h('div.faint', '학원 대표 · 앱 전화')), h('button.btn.mini.icon', { 'aria-label': '음성 통화', onclick: () => start('voice') }, 'svg:phone:16'), h('button.btn.mini.icon', { 'aria-label': '영상 통화', onclick: () => start('video') }, 'svg:video:16')), S.cfg.academy.phone ? h('p.faint.pad', '일반 전화번호: ' + S.cfg.academy.phone) : null);
    };
    const tabs = h('div.ptabs', [['pad', 'keypad', '키패드'], ['rec', 'clock', '최근 기록'], ['con', 'users', '연락처']].map(([k, ic, t]) => h('button' + (tab === k ? '.on' : ''), { type: 'button', onclick: () => { tab = k; mount(m, tabs2(), body); draw(); } }, 'svg:' + ic + ':20', t)));
    const tabs2 = () => h('div.ptabs', [['pad', 'keypad', '키패드'], ['rec', 'clock', '최근 기록'], ['con', 'users', '연락처']].map(([k, ic, t]) => h('button' + (tab === k ? '.on' : ''), { type: 'button', onclick: () => { tab = k; mount(m, tabs2(), body); draw(); } }, 'svg:' + ic + ':20', t)));
    mount(m, tabs2(), body); upd(); draw();
  }
  const logCall = (kind, result) => { const r = JSON.parse(localStorage.getItem(K + ':recent') || '[]'); r.unshift({ name: S.cfg.academy.name, kind, at: Date.now(), result }); localStorage.setItem(K + ':recent', JSON.stringify(r.slice(0, 20))); };
  const onWarn = (n) => { const L = S.cfg.ars.legal; Lab.say(n >= 2 ? L.warn2 : L.warn1); };

  async function callAcademy(kind) {
    if (S.call) return toast('이미 통화 중이에요'); Lab.audioCtx();
    if (!navigator.mediaDevices || !g.RTCPeerConnection) return toast('이 기기에서는 통화를 쓸 수 없어요.', 'err');
    let live = null;
    Lab.arsPhone({ ars: S.cfg.ars, name: S.cfg.academy.name, child: S.cfg.child, api, today: async () => (await api('today', {})).today,
      onConnect: async (dept) => {
        const r = await api('callStart', { kind, dept }); if (!r.queued) return { reason: 'no_staff' };
        const c = new Lab.Call({ api, id: r.id, kind, caller: true, ice: S.cfg.ice }); c.onWarn = onWarn;
        let res; const waitP = new Promise((ok) => { res = ok; }); const timeout = setTimeout(() => { c.hangup('noanswer'); res({ reason: 'noanswer' }); }, S.cfg.ars.waitSec * 1000);
        c.onInfo = (x) => { if (x.state === 'active') { clearTimeout(timeout); c.onInfo = null; res({ ok: true }); } };
        const prevEnd = c.onEnd; c.onEnd = (why) => { clearTimeout(timeout); res({ reason: why === 'rejected' ? 'rejected' : 'noanswer' }); };
        try { await c.start(); } catch (e) { clearTimeout(timeout); toast(e.message, 'err'); try { await api('callEnd', { id: r.id, reason: 'cancel' }); } catch (x) {} return { reason: 'error' }; }
        const out = await waitP; if (out.ok) live = c; else c.finish('x', 'system'); return out;
      },
      onClose: (r) => { if (r.connected && live) { logCall(kind, '연결됨'); runCall(live, S.cfg.academy.name, '상담원 통화'); } else logCall(kind, r.end === 'vm' ? '메시지 남김' : '연결 안 됨'); } });
  }
  function runCall(c, who, sub) {
    S.call = c; c.onWarn = onWarn;
    Lab.callScreen({ name: who, sub, call: c, onEnd: () => { S.call = null; if (S.tab === 'call') view(); } });
  }

  /* ---------- 내 앱 ---------- */
  function me(m) {
    const perm = Lab.notifPerm();
    const row = (ic, t, sub, ...a) => h('div.crow', h('div.pv-ava.sm', 'svg:' + ic + ':16'), h('div.grow', h('b', t), h('div.faint', sub)), ...a);
    mount(m, h('div.card', row('bell', '알림', perm === 'granted' ? '켜져 있어요' : perm === 'denied' ? '막혀 있어요 (기기 설정에서 허용해 주세요)' : perm === 'unsupported' ? '이 브라우저는 지원하지 않아요' : '꺼져 있어요', perm === 'default' ? h('button.btn.mini', { onclick: async () => { await Lab.askNotif(); view(); } }, '켜기') : null),
        row('battery', '배터리 최적화 제외', setup().battery ? '설정했다고 표시했어요' : '아직이에요', h('button.btn.mini', { onclick: () => Lab.askBattery().then((r) => { if (r === 'granted') setSetup({ battery: true }); toast(r === 'manual' ? '설정 → 앱 → 배터리 → 제한 없음' : '설정 화면을 열었어요'); view(); }) }, '열기')),
        row('wave', '앱 연결', '3초마다 확인해요. 앱이 닫히면 알림이 늦을 수 있어요.'),
        h('button.btn.ghost.wide', { onclick: () => { setSetup({ hide: false }); S.tab = 'att'; shell(); view(); } }, '설치 · 알림 안내 다시 보기')),
      h('div.card', h('button.btn.ghost.wide', { onclick: () => { localStorage.removeItem(K); location.reload(); } }, '다른 학생으로 로그인')));
  }

  /* ---------- 알림 확인 (3초) ---------- */
  function startPoll() {
    clearInterval(S.poller); let n = 0;
    const tick = async () => {
      if (S.call) return; try {
        const r = await api('poll', { since: S.since, today: n++ % 10 === 0 });
        if (r.today) { S.today = r.today; }
        const first = !S.since; r.feed.forEach((f) => { if (!S.feed.some((x) => x.id === f.id)) { S.feed.push(f); if (!first) { Lab.notify((S.cfg.child.name || '아이') + ' · ' + (T[f.t] || T.note)[0], f.text, 'att'); toast(f.text); } S.since = Math.max(S.since, f.at); } });
        if (!S.since) S.since = r.now - 1; if (r.feed.length || r.today) { if (S.tab === 'att') view(); }
        if (r.incoming && !S.seen.has(r.incoming.id) && !S.incomingUp) { S.seen.add(r.incoming.id); S.incomingUp = true; const x = r.incoming; Lab.notify('학원에서 전화가 왔어요', x.name, 'inc');
          Lab.incoming({ name: S.cfg.academy.name, sub: x.name + ' 선생님', kind: x.kind, onAccept: async () => { S.incomingUp = false; try { await api('callAccept', { id: x.id }); const c = new Lab.Call({ api, id: x.id, kind: x.kind, caller: false, ice: S.cfg.ice }); runCall(c, S.cfg.academy.name, x.name + ' 선생님'); await c.start(); logCall(x.kind, '받음'); } catch (e) { toast(e.message, 'err'); S.call = null; } }, onReject: async () => { S.incomingUp = false; try { await api('callEnd', { id: x.id, reason: 'rejected' }); } catch (e) {} } }); }
      } catch (e) { if (['bad_token', 'revoked', 'token_expired'].includes(e.code)) { localStorage.removeItem(K); clearInterval(S.poller); loginView(e.message); } }
    };
    S.poller = setInterval(() => { if (!document.hidden || n++ % 3 === 0) tick(); }, 3000); tick();
  }

  (async () => { const saved = load(); if (saved && saved.token && saved.exp > Date.now()) { S.tok = saved.token; S.cfg = null; return enter(); } loginView(); })();
})(window);

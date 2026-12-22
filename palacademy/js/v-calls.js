/* PAL 아카데미 — 출결 · 전화 (PALAttend): 오늘 출결 · 앱 전화 · ARS · 시스템 관리자 · 설정(화면 색 · 출결 시간 · 상담 시간 · 앱 전화 켜기)
 *  화면은 palcss1(/css/palcss1.css)의 pal-* 모양을 따르고, 전화 엔진은 /palattend/js/ 를 같이 써요 (학부모 앱 PAL edu 패런츠도 같은 엔진).
 *  서버: /api/pal-attend (lib/pal-attend-core.js) — 통화 신호 · ARS · 폭언 대응. (유료 · 결제 기능은 없어요) 출결 기록 자체는 기존 PAL 아카데미 데이터를 그대로 써요.
 *  화면 색 · 앱 전화: data/{aid}/ui {accent, soft, calls}   출결 시간 · 키오스크: data/{aid}/kiosk (v-parents.js 의 KDEF 참고)
 *  연보라(lavender)는 THEMES 에 있고, 색 직접 지정은 ui.accent='custom' + ui.custom('#RRGGBB'). */
(function (g) {
  'use strict';
  const AC = g.AC, Lab = g.Lab; if (!AC || !Lab) return;
  const { h, mount } = Lab; const { db, P, S, toast, confirmBox } = AC;
  const api = Lab.staffApi(() => S.aid);
  if ('serviceWorker' in navigator && Lab.NATIVE) { try { navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {}); } catch (e) {} } // 앱(안드로이드)에서는 PWA 서비스 워커를 쓰지 않아요 (예전에 등록된 것도 지워요)
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !Lab.NATIVE) g.addEventListener('load', () => { navigator.serviceWorker.register('/palacademy/sw.js', { scope: '/palacademy/' }).catch(() => {}); }); // 출결 앱(PWA) 설치 · 알림
  Lab.toast = (m, k) => toast(m, k === 'err' ? 'err' : 'ok');
  const A = AC.attend = { isAdmin: false, downloads: {}, loaded: false, error: '' };
  const usable = () => !!(AC.ui && AC.ui.calls === true); // 앱 전화를 학원이 켰는지 (설정 › 출결 · 전화)
  const err = (e) => toast(e && e.message ? e.message : '실패했어요', 'err');
  const busy = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { err(e); } finally { btn.disabled = false; } };
  const hm = Lab.hm, won = Lab.won;
  const scope = (...kids) => h('div.pal.pa-scope', kids);

  /* ---------- 화면 색 (연한 색 테마) ----------
   * c = [포인트색, 진한색, 연한 면, 연한 선]  bg = 바탕. 연보라 포함. 직접 지정(custom)은 AC.customTheme 이 한 색으로 만들어요. */
  const THEMES = {
    pal: { n: 'PAL 연보라(기본)', c: ['var(--pal-brand)', 'var(--pal-brand-deep)', 'var(--pal-tint)', 'var(--pal-brand-200)'], bg: '#F7F6FC' }, // PAL 공통 디자인(css/pal-theme.css) 값을 그대로 따라가요
    blue: { n: '기본 파랑', c: ['#2F5F9E', '#244B7F', '#EEF3F9', '#C9D7EA'], bg: '#F3F6FA' },
    sky: { n: '연한 하늘', c: ['#2A86B0', '#1F6A8D', '#EAF5FA', '#BFE0EE'], bg: '#F1F8FB' },
    mint: { n: '연한 민트', c: ['#2E8B78', '#226B5C', '#EAF6F3', '#BFE3DA'], bg: '#F1F8F6' },
    green: { n: '연한 초록', c: ['#3F8F5A', '#2E7148', '#EDF6EF', '#C6E1CE'], bg: '#F3F8F4' },
    peach: { n: '연한 살구', c: ['#C2703A', '#9E5628', '#FCF1E8', '#F0D3BA'], bg: '#FBF6F1' },
    pink: { n: '연한 분홍', c: ['#C2477E', '#A3376A', '#FBEDF3', '#F0C8DA'], bg: '#FBF3F7' },
    gray: { n: '차분한 회색', c: ['#4B5563', '#374151', '#F1F2F4', '#D5D8DD'], bg: '#F4F5F6' },
    lavender: { n: '연보라', c: ['#7B63B8', '#5F4A96', '#F2EEFA', '#D9CFEE'], bg: '#F6F3FB' },
  };
  AC.THEMES = THEMES;
  const LSUI = () => 'palacademy:ui:' + S.aid;
  /* 색 직접 지정: #RRGGBB · RRGGBB · #RGB · rgb(r,g,b) · r,g,b 를 받아요 → '#RRGGBB' (못 읽으면 '') */
  const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  AC.parseColor = (v) => {
    v = String(v || '').trim(); let m;
    if ((m = /^#?([0-9a-f]{6})$/i.exec(v))) return '#' + m[1].toUpperCase();
    if ((m = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(v))) return ('#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toUpperCase();
    if ((m = /^(?:rgb\(\s*)?(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*\)?$/i.exec(v)) && [m[1], m[2], m[3]].every((x) => Number(x) <= 255)) return ('#' + hex2(m[1]) + hex2(m[2]) + hex2(m[3])).toUpperCase();
    return '';
  };
  const rgbOf = (hx) => [1, 3, 5].map((i) => parseInt(hx.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + a.map((x, i) => hex2(x + (b[i] - x) * t)).join('').toUpperCase(); // a 에서 b 쪽으로 t 만큼
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  /** 직접 고른 색 하나로 화면 색 네 가지(포인트 · 진한 · 연한 면 · 연한 선)와 바탕을 만들어요. 흰 글자가 안 보일 만큼 밝으면 글자가 읽히도록 조금 진하게 맞춰요 */
  AC.customTheme = (hx) => {
    let c = rgbOf(hx), adjusted = false; for (let i = 0; i < 12 && 1.05 / (lum(c) + 0.05) < 3.2; i++) { c = rgbOf(mix(c, [0, 0, 0], 0.12)); adjusted = true; }
    const main = '#' + c.map(hex2).join('').toUpperCase(), W = [255, 255, 255];
    return { n: '직접 지정', c: [main, mix(c, [0, 0, 0], 0.22), mix(c, W, 0.92), mix(c, W, 0.78)], bg: mix(c, W, 0.955), adjusted };
  };
  const themeOf = (ui) => (ui && ui.accent === 'custom' && AC.parseColor(ui.custom) ? AC.customTheme(AC.parseColor(ui.custom)) : THEMES[ui && ui.accent] || THEMES.pal);
  AC.applyTheme = (ui) => {
    ui = ui || {}; const t = themeOf(ui); const st = document.documentElement.style;
    ['--primary', '--primary-deep', '--primary-soft', '--primary-line'].forEach((k, i) => st.setProperty(k, t.c[i]));
    if (ui.accent && ui.accent !== 'blue' && ui.accent !== 'pal' && ui.soft !== false) st.setProperty('--bg', t.bg); else st.removeProperty('--bg');
    document.documentElement.dataset.paSoft = ui.soft === false ? '0' : '1';
  };
  async function loadTheme() {
    let ui = null; try { ui = JSON.parse(localStorage.getItem(LSUI()) || 'null'); } catch (e) {}
    if (ui) AC.applyTheme(ui);
    try { const v = await db().get(P('ui')); if (v) { ui = v; localStorage.setItem(LSUI(), JSON.stringify(v)); } } catch (e) {}
    AC.ui = ui || { accent: 'pal', soft: true }; AC.applyTheme(AC.ui);
  }

  /* ---------- 앱 전화 상태 · 수신 전화 ---------- */
  let poller = null, cur = null, incomingUp = false; const seen = new Set();
  let initP = null;
  AC.loadTheme = () => loadTheme(); // 출석체크 키오스크 화면도 학원이 고른 색을 써요 (전화 수신 확인은 하지 않아요)
  AC.attendInit = () => (initP = run());
  /** 설정(앱 전화 켜짐 · 화면 색) 읽기가 끝날 때까지 기다려요 */
  AC.attendReady = () => (A.loaded ? Promise.resolve() : (initP || AC.attendInit()));
  const run = async () => {
    stopPoll(); A.loaded = false; A.error = '';
    try { const r = await api('status', {}); A.isAdmin = r.isAdmin; A.downloads = r.downloads || {}; }
    catch (e) { A.error = e.message; A.isAdmin = false; }
    A.loaded = true; await loadTheme(); if (usable()) startPoll();
    if (!A.error && Lab.ensureVoicePack) setTimeout(() => { Lab.ensureVoicePack(api, true).catch(() => {}); }, 2500); // 학원 화면에 들어오면 음성 팩을 서버에서 완성하고 이 기기에 저장해 둬요
  };
  function stopPoll() { clearInterval(poller); poller = null; }
  function startPoll() {
    stopPoll(); let n = 0;
    poller = setInterval(async () => {
      if (!S.aid || (document.hidden && n++ % 4)) return;
      try {
        const r = await api('staffPoll', {}); A.rest = r.rest;
        if (cur || incomingUp) return; const q = r.queue.find((x) => !seen.has(x.id)); if (!q) return; seen.add(q.id); incomingUp = true;
        Lab.notify('전화가 왔어요', q.name + (q.dept ? ' · ' + q.dept : ''), 'inc');
        Lab.incoming({ name: q.name, sub: q.dept ? q.dept + ' 상담 요청' : '상담 요청 (ARS 에서 연결)', kind: q.kind,
          onAccept: async () => { incomingUp = false; try { await api('callAccept', { id: q.id }); await startCall(false, q.kind, q.id, q.name); } catch (e) { err(e); } },
          onReject: async () => { incomingUp = false; try { await api('callEnd', { id: q.id, reason: 'rejected' }); } catch (e) {} } });
      } catch (e) { if (e.code === 'subscription_required') stopPoll(); }
    }, 3000);
  }
  let ice = null;
  async function startCall(caller, kind, id, who) {
    if (cur) return toast('이미 통화 중이에요', 'err');
    if (!ice) { try { ice = (await api('roster', {})).ice; } catch (e) { ice = [{ urls: 'stun:stun.l.google.com:19302' }]; } }
    const c = new Lab.Call({ api, id, kind, caller, ice }); cur = c;
    c.autoRecord = true; // 학원이 녹음을 켜 둔 통화(서버가 rec 로 알려 줘요)는 직원 기기에서 자동 녹음 → 끝나면 서버에 저장
    c.onRecorded = (rec) => Lab.uploadRecording(api, id, rec).then(() => toast('통화 녹음을 저장했어요', 'ok')).catch((e) => toast('통화 녹음을 저장하지 못했어요: ' + e.message, 'err'));
    Lab.callScreen({ name: who, sub: '통화 중', call: c, onEnd: () => { cur = null; }, extra: [
      { icon: 'shield', label: '폭언 대응', cls: 'warnb', onclick: async () => { try { const r = await api('warn', { id }); toast(r.ended ? '2차 경고 후 통화를 종료했어요. 잠시 쉬어도 돼요.' : '1차 경고 안내를 상대에게 들려줬어요.', 'ok'); } catch (e) { err(e); } } }] });
    try { await c.start(); } catch (e) { err(e); c.finish('media', 'me'); cur = null; try { await api('callEnd', { id, reason: 'cancel' }); } catch (x) {} }
  }
  AC.callStudent = async (s, kind) => {
    if (!usable()) return toast('앱 전화가 꺼져 있어요 (설정 › 출결 · 전화 › 앱 전화 사용)', 'err');
    if (cur) return toast('이미 통화 중이에요', 'err');
    try { const r = await api('callStart', { sid: s.id, kind }); if (!r.parentOnline) toast('학부모 앱이 꺼져 있을 수 있어요. 45초 안에 받지 않으면 부재중으로 남아요.');
      await startCall(true, kind, r.id, s.name + ' 학부모'); } catch (e) { err(e); }
  };
  /** 학생 한 명에게 거는 작은 버튼 두 개 (앱 전화가 꺼져 있으면 null) */
  AC.callButtons = (s) => (usable() ? h('span.pa-callbtns', h('button.pal-btn.is-ghost.is-sm.is-icon', { type: 'button', 'aria-label': s.name + ' 음성 통화', title: '앱 음성 통화', onclick: () => AC.callStudent(s, 'voice') }, 'svg:phone:16'), h('button.pal-btn.is-ghost.is-sm.is-icon', { type: 'button', 'aria-label': s.name + ' 영상 통화', title: '앱 영상 통화', onclick: () => AC.callStudent(s, 'video') }, 'svg:video:16')) : null);

  /* ---------- 공용 조각 ---------- */
  const stat = (label, n, tone) => h('div.pal-card.is-flat.pa-stat' + (tone ? '.' + tone : ''), h('div.pal-stat', h('span', label), h('b', String(n))));
  /** 앱 전화 켜기/끄기 (학원 모두에게 적용). 켜져 있어야 학부모 앱에 전화 탭이 생기고 수신 전화가 울려요 */
  AC.setCalls = async (on) => {
    if (!AC.need('settings')) return false;
    await db().update(P('ui'), { calls: !!on }); AC.ui = Object.assign({}, AC.ui, { calls: !!on });
    try { localStorage.setItem(LSUI(), JSON.stringify(AC.ui)); } catch (e) {}
    if (on) startPoll(); else stopPoll(); return true;
  };
  const callsOff = (what) => scope(h('div.pal-card.pa-upsell', h('div.pa-up-ic', 'svg:phone:26'), h('div', h('h3.pal-h3', '앱 전화가 꺼져 있어요'), h('p.pal-small', `${what}을(를) 쓰려면 앱 전화를 켜 주세요. 켜면 학부모 앱(PAL edu 패런츠)에 전화 탭이 생기고, 학부모가 거는 전화가 이 화면 어디서든 울려요. 전화번호는 필요 없어요.`),
    A.error ? h('div.pal-alert.is-warning', h('div', h('b', '서버에 연결하지 못했어요'), A.error)) : null,
    h('div.pa-actions', h('button.pal-btn', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { if (await AC.setCalls(true)) { toast('앱 전화를 켰어요', 'ok'); AC.render(); } }) }, '앱 전화 켜기'), h('a.pal-btn.is-ghost', { href: '#/settings/attend' }, '설정에서 보기')))));

  /* ================= 탭: 오늘 출결 (키오스크 · 등하원) ================= */
  AC.todayTab = async (pane) => {
    await AC.attendReady().catch(() => {});
    const cfg = Object.assign({}, AC.KIOSK_DEF, (await db().get(P('kiosk')).catch(() => null)) || {});
    const today = AC.ymd(new Date()); let chk = {};
    const board = h('div'), stats = h('div.pa-stats');
    const draw = () => {
      const studs = AC.studentList().filter((s) => AC.sessionsOn(s, today).length || chk[s.id]);
      const c = { in: 0, out: 0, wait: 0 };
      studs.forEach((s) => { const r = chk[s.id]; if (!r || !r.in) c.wait++; else if (r.out && r.out >= r.in) c.out++; else c.in++; });
      mount(stats, stat('학원에 있음', c.in, 'ok'), stat('하원', c.out, 'info'), stat('아직 안 옴', c.wait));
      const act = async (s, kind) => { if (!AC.need('students')) return; try { const r = await AC.kioskCheck(s.id, cfg, { force: kind, by: S.user.displayName || S.user.email || '선생님' }); toast(`${s.name} ${r.kind === 'in' ? '등원' : '하원'} 처리했어요`, 'ok'); } catch (e) { err(e); } };
      mount(board, studs.length ? h('table.pal-table', h('thead', h('tr', ['학생', '오늘 수업', '상태', '등원', '하원', '처리', usable() ? '전화' : ''].map((t) => h('th', t)))),
        h('tbody', studs.sort((a, b) => ((chk[b.id] && chk[b.id].in) || 0) - ((chk[a.id] && chk[a.id].in) || 0) || AC.byName(a, b)).map((s) => {
          const r = chk[s.id] || {}, here = r.in && !(r.out && r.out >= r.in), done = r.out && r.out >= (r.in || 0);
          return h('tr', h('td', h('a.pa-name', { href: '#/student/' + s.id + '/attend' }, s.name), h('small.pal-small', ' ' + (s.grade || ''))),
            h('td.pal-small', AC.sessionsOn(s, today).map((x) => `${x.c.name} ${x.s}~${x.e}`).join(', ') || '-'),
            h('td', here ? h('span.pal-badge.is-success', '학원에 있음') : done ? h('span.pal-badge.is-info', '하원') : h('span.pal-badge.is-soft', '아직 안 옴')),
            h('td', r.in ? hm(r.in) : '-'), h('td', done ? hm(r.out) : '-'),
            h('td', here ? h('button.pal-btn.is-soft.is-sm', { type: 'button', onclick: () => act(s, 'out') }, '하원 처리') : h('button.pal-btn.is-ghost.is-sm', { type: 'button', onclick: () => act(s, 'in') }, done ? '다시 등원' : '등원 처리')),
            usable() ? h('td', AC.callButtons(s)) : null);
        }))) : h('div.pal-empty', '오늘 수업이 있는 학생이 없어요.'));
    };
    const off = db().on ? db().on(P('checkins/' + today), (v) => { chk = v || {}; draw(); }) : null; if (!off) db().get(P('checkins/' + today)).then((v) => { chk = v || {}; draw(); });
    AC.onLeave(() => { if (typeof off === 'function') off(); });
    const kUrl = AC.palNo.KIOSK_URL + '&aid=' + S.aid, aUrl = AC.palNo.APP_URL + '?aid=' + S.aid;
    const qr = (t) => { const b = h('div.pa-qr'); AC.qrSvg(t).then((v) => { b.innerHTML = v; }).catch(() => { b.textContent = 'QR 을 만들지 못했어요'; }); return b; };
    const copy = (t, m) => navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast(m || '복사했어요', 'ok'));
    const guide = `[${S.academy.name}] 출결 알림 앱이에요. ${aUrl} 로 들어와 자녀 이름과 학부모 전화번호 뒤 4자리를 입력하세요. 처음엔 알림 허용과 배터리 최적화 제외를 안내해 드려요.`;
    mount(pane, scope(stats,
      h('div.pa-cols',
        h('div.pal-card.pa-card.pa-grow', h('div.pa-head', h('h3.pal-h3', `오늘 등하원 · ${AC.ymd(new Date()).slice(5).replace('-', '월 ')}일`), h('small.pal-small', '키오스크로 찍으면 여기에 바로 보여요')), board),
        h('div.pa-side',
          h('div.pal-card.pa-card', h('h3.pal-h3', 'svg:tablet:18', ' 출석체크 키오스크'), h('p.pal-small', '입구 태블릿에서 열어 두세요. 학생번호 · QR 카드 · 전화번호 뒤 4자리로 등원/하원을 찍어요.'),
            h('div.pa-urlrow', qr(kUrl), h('div', h('code.pa-url', kUrl))), h('div.pa-actions', h('button.pal-btn.is-sm', { type: 'button', onclick: () => { location.href = AC.palNo.KIOSK_URL + '&aid=' + encodeURIComponent(S.aid); } }, '이 기기에서 열기'), h('button.pal-btn.is-ghost.is-sm', { type: 'button', onclick: () => copy(kUrl) }, '주소 복사')),
            h('p.pal-small', '출결 시간 규칙은 ', h('a', { href: '#/settings/attend' }, '설정 › 출결 · 전화'), '에서 바꿔요.')),
          h('div.pal-card.pa-card', h('h3.pal-h3', 'svg:download:18', ' 앱 받기 (EXE · APK · PWA)'), h('p.pal-small', '약관에 동의하고 받아요. 출결 앱은 입구 태블릿용(알림 · 배터리 최적화 제외 · 앱 고정), 학부모 앱은 학부모에게 안내해 주세요(알림 · 배터리 최적화 제외).'),
            h('div.pa-actions', h('button.pal-btn.is-sm', { type: 'button', onclick: () => Lab.installDialog({ app: 'attend', downloads: A.downloads }) }, 'svg:tablet:16', ' 출결 앱 받기'), h('button.pal-btn.is-soft.is-sm', { type: 'button', onclick: () => Lab.installDialog({ app: 'parent', downloads: A.downloads }) }, 'svg:users:16', ' 학부모 앱 받기'), h('button.pal-btn.is-ghost.is-sm', { type: 'button', onclick: () => Lab.appSetup('attend') }, 'svg:shield:16', ' 이 기기 권한 설정'))),
          h('div.pal-card.pa-card', h('h3.pal-h3', 'svg:bell:18', ' 학부모 앱 (알림)'), h('p.pal-small', '학부모는 이 주소로 들어와 자녀 이름과 학부모 전화번호 뒤 4자리로 로그인해요. 학생 정보에 학부모 연락처가 있어야 해요.'),
            h('div.pa-urlrow', qr(aUrl), h('div', h('code.pa-url', aUrl))), h('div.pa-actions', h('button.pal-btn.is-sm', { type: 'button', onclick: () => copy(guide, '안내 문구를 복사했어요') }, '안내 문구 복사'), h('button.pal-btn.is-ghost.is-sm', { type: 'button', onclick: () => copy(aUrl) }, '주소 복사')))))));
  };

  /* ================= 탭: 전화 ================= */
  AC.callTab = async (pane) => {
    if (!usable()) return mount(pane, callsOff('앱 전화(음성 · 영상)'));
    const list = AC.studentList().filter((s) => (s.status || 'active') !== 'left').sort((a, b) => String(a.id).localeCompare(String(b.id))).map((s, i) => Object.assign({}, s, { ext: String(1001 + i) }));
    let num = ''; const disp = h('div.pv-disp', ''), match = h('div.pv-match'), q = h('input.pal-input', { type: 'search', placeholder: '이름으로 찾기' }), cl = h('div.pa-contacts');
    const upd = () => { disp.textContent = num || '내선번호'; disp.classList.toggle('ph', !num); const hit = num ? list.filter((s) => s.ext.startsWith(num)) : []; mount(match, hit.slice(0, 4).map((s) => h('button.pv-cm', { type: 'button', onclick: () => { num = s.ext; upd(); } }, h('b', s.name), ' ', h('small', s.ext)))); };
    const drawList = () => { const f = q.value.trim(); mount(cl, list.filter((s) => !f || s.name.includes(f)).map((s) => h('div.pal-userrow', h('span.pal-avatar.is-sm', s.name.slice(0, 1)), h('div.tx', s.name, h('small', `내선 ${s.ext}${s.grade ? ' · ' + s.grade : ''}`)), AC.callButtons(s)))); };
    q.addEventListener('input', drawList);
    const go = (kind) => { const s = list.find((x) => x.ext === num) || (num && list.find((x) => x.ext.startsWith(num))); if (!s) return toast('내선번호를 확인해 주세요 (오른쪽 연락처 참고)', 'err'); AC.callStudent(s, kind); };
    const rest = (m) => api('staffPoll', { rest: m }).then((r) => { A.rest = r.rest; toast(m ? `${m}분 동안 수신 전화를 받지 않아요` : '휴식을 마쳤어요', 'ok'); AC.render(); }).catch(err);
    const vmBox = h('div.pal-card.pa-card'), incBox = h('div.pal-card.pa-card'), recBox = h('div.pal-card.pa-card.hide-empty');
    mount(pane, scope(h('div.pa-phonegrid',
      h('div.pal-card.pa-card.pa-dial', h('h3.pal-h3', 'svg:phone:18', ' 전화 걸기'), h('p.pal-small', '전화번호 없이 학부모 앱으로 바로 걸려요. 내선번호를 누르거나 오른쪽 연락처에서 골라요.'),
        h('div.pv-phone', disp, match, Lab.dialpad({ onKey: (k) => { if (/\d/.test(k) && num.length < 6) { num += k; upd(); } } }),
          h('div.pv-callrow', h('button.pv-round.green', { type: 'button', 'aria-label': '음성 통화', onclick: () => go('voice') }, 'svg:phone:28'), h('button.pv-round.blue', { type: 'button', 'aria-label': '영상 통화', onclick: () => go('video') }, 'svg:video:28'), h('button.pv-round.gray', { type: 'button', 'aria-label': '지우기', onclick: () => { num = num.slice(0, -1); upd(); } }, 'svg:back:26')))),
      h('div.pa-col',
        h('div.pal-card.pa-card', h('h3.pal-h3', 'svg:users:18', ' 연락처'), q, cl),
        h('div.pal-card.pa-card', h('h3.pal-h3', 'svg:headset:18', ' 상담 받기'), h('p.pal-small', '이 화면(PAL 아카데미)을 열어 두면 학부모가 ARS 에서 상담원 연결을 눌렀을 때 전화가 와요.'),
          h('div.pa-actions', h('button.pal-btn.is-soft.is-sm', { type: 'button', onclick: () => rest(10) }, 'svg:cup:16', ' 10분 휴식'), h('button.pal-btn.is-ghost.is-sm', { type: 'button', onclick: () => rest(30) }, '30분'), A.rest > Date.now() ? h('button.pal-btn.is-sm', { type: 'button', onclick: () => rest(0) }, '휴식 끝') : null),
          h('p.pal-small', '폭언 등으로 힘들 때 휴식(업무 일시 중단)으로 수신을 멈출 수 있어요. 산업안전보건법 제41조: 근로자는 업무의 일시적 중단 · 전환을 요구할 수 있고, 이를 이유로 불이익을 줄 수 없어요.')),
        recBox, vmBox, incBox))));
    upd(); drawList();
    api('vmList', {}).then((r) => mount(vmBox, h('h3.pal-h3', 'svg:voicemail:18', ' 남긴 메시지 (ARS)'), r.items.length ? r.items.map((x) => h('div.pal-userrow', h('div.tx', h('b', x.name), x.text ? h('div', x.text) : null, h('small', new Date(x.at).toLocaleString('ko-KR') + (x.read ? '' : ' · 새 메시지'))),
      x.hasAudio ? h('button.pal-btn.is-soft.is-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { const a = await api('vmGet', { id: x.id }); await new Audio(a.audio).play(); }) }, 'svg:play:14', ` 듣기 ${x.secs}초`) : null,
      h('button.pal-btn.is-ghost.is-sm.is-icon', { type: 'button', 'aria-label': '지우기', onclick: async () => { await api('vmDel', { id: x.id }); AC.render(); } }, 'svg:trash:14'))) : h('p.pal-small', '남긴 메시지가 없어요. 글 메시지는 메시지 탭에도 들어와요.'))).catch((e) => mount(vmBox, h('p.pal-small', e.message)));
    api('recList', {}).then((r) => mount(recBox, h('h3.pal-h3', 'svg:voicemail:18', ' 통화 녹음'), h('p.pal-small', `통화 연결 때부터 자동으로 녹음돼요. 원장 · 실장만 들을 수 있고, ${r.days}일이 지나면 자동으로 지워져요. 통화 시작 때 “녹음됩니다” 안내가 나가요.`),
      r.items.length ? r.items.map((x) => h('div.pal-userrow', h('div.tx', h('b', x.name), ` · ${x.dir === 's2p' ? '학원이 건 전화' : '학부모가 건 전화'}`, h('small', `${new Date(x.at).toLocaleString('ko-KR')} · ${Math.floor(x.secs / 60)}분 ${x.secs % 60}초 · ${x.by}`)),
        h('button.pal-btn.is-soft.is-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { const a = await api('recGet', { id: x.id }); const au = new Audio(a.audio); await au.play(); }) }, 'svg:play:14', ' 듣기'),
        h('button.pal-btn.is-ghost.is-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { const a = await api('recGet', { id: x.id }); const l = h('a', { href: a.audio, download: `통화녹음_${x.name}_${Lab.ymd(new Date(x.at))}.webm` }); document.body.appendChild(l); l.click(); l.remove(); }) }, 'svg:download:14', ' 받기'),
        h('button.pal-btn.is-ghost.is-sm.is-icon', { type: 'button', 'aria-label': '녹음 지우기', onclick: async () => { if (await confirmBox('녹음 지우기', `${x.name} 통화 녹음을 지울까요? 되돌릴 수 없어요.`, '지우기', true)) { await api('recDel', { id: x.id }); AC.render(); } } }, 'svg:trash:14'))) : h('p.pal-small', '저장된 녹음이 없어요.'))).catch((e) => { if (e.code === 'no_permission') recBox.remove(); else mount(recBox, h('p.pal-small', e.message)); });
    api('incidents', {}).then((r) => mount(incBox, h('h3.pal-h3', 'svg:shield:18', ' 폭언 대응 기록'), h('p.pal-small', '[폭언 대응]을 누른 기록이에요. 고객응대근로자 보호 조치 자료로 쓸 수 있어요.'), r.items.length ? r.items.map((x) => h('div.pal-userrow', h('div.tx', h('b', x.name), ` · ${x.step}차 경고 · ${x.by}`, x.note ? h('div', x.note) : null, h('small', new Date(x.at).toLocaleString('ko-KR'))))) : h('p.pal-small', '기록이 없어요.'))).catch((e) => mount(incBox, h('p.pal-small', e.message)));
  };

  /* ================= 탭: ARS ================= */
  AC.arsTab = async (pane) => {
    mount(pane, scope(h('div.pal-card.pa-card', '불러오는 중…')));
    try { const r = await api('arsGet', {}); const box = h('div.pa-ars'); mount(pane, scope(h('p.pal-small.pa-lead', '학부모가 학원 앱으로 전화를 걸면 맨 처음 이 안내가 나오고, 번호를 누르면 정해 둔 동작을 해요. 전화기에서 쓰는 ARS 와 같은 방식이에요.'), box));
      Lab.setVoice({ api, pack: r.pack, voice: r.ars && r.ars.voice });
      Lab.arsEditor(box, r.ars, r.defaults, async (a) => { if (!AC.need('settings')) throw new Error('권한이 없어요'); await api('arsSet', { ars: a }); return true; }, { api, pack: r.pack, ttsReady: r.ttsReady, ttsTotal: r.ttsTotal }); }
    catch (e) { mount(pane, scope(h('div.pal-card.pa-card', e.message))); }
  };

  /* ================= 탭 · 화면: 시스템 관리자 ================= */
  async function adminView(box) {
    mount(box, scope(h('div.pal-card.pa-card', '불러오는 중…')));
    try {
      const r = await Lab.staffApi('')('adminList', {}); const cfg = r.cfg; const f = { ice: JSON.stringify(cfg.ice || []), parentApk: cfg.downloads.parentApk, parentExe: cfg.downloads.parentExe, attendApk: cfg.downloads.attendApk, attendExe: cfg.downloads.attendExe, ios: cfg.downloads.ios };
      const fld = (t, k) => h('label.pa-fld', h('span.pal-label', t), h('input.pal-input', { type: 'text', value: f[k], oninput: (e) => { f[k] = e.target.value; } }));
      mount(box, scope(
        h('div.pal-card.pa-card', h('h3.pal-h3', 'svg:gear:18', ' 연결 · 설치 파일 설정'),
          fld('TURN/STUN 서버 (JSON, 선택) — 엄격한 통신망에서도 통화가 이어지게 해요', 'ice'), h('div.pa-grid3', fld('학부모 앱 APK 주소(https)', 'parentApk'), fld('학부모 앱 EXE 주소(https)', 'parentExe'), fld('아이폰 앱 주소(https)', 'ios')), h('div.pa-grid3', fld('출결 앱 APK 주소(https)', 'attendApk'), fld('출결 앱 EXE 주소(https)', 'attendExe')),
          h('div.pa-actions', h('button.pal-btn', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { let ice; try { ice = JSON.parse(f.ice || '[]'); } catch (x) { throw new Error('TURN 설정이 올바른 JSON 이 아니에요'); } await Lab.staffApi('')('adminSetConfig', { ice, downloads: { parentApk: f.parentApk, parentExe: f.parentExe, attendApk: f.attendApk, attendExe: f.attendExe, ios: f.ios } }); toast('저장했어요', 'ok'); }) }, '저장'))),
        h('div.pal-card.pa-card', h('h3.pal-h3', 'svg:wifi:18', ' 통화 연결 · TURN(중계) 서버'),
          h('p.pal-small', '앱 전화는 기기끼리 직접 연결돼요. 서로 다른 공유기 · 통신사에서는 직접 연결이 안 되는데, 이때 TURN 서버가 있으면 중계로 이어져요. TURN 이 없어도 통화는 “데이터 통화”(소리를 서버로 주고받는 방식)로 자동 전환돼서 인터넷만 되면 이어져요 — 다만 소리가 1초쯤 늦어요.'),
          h('div.pa-row2', { style: 'gap:8px;flex-wrap:wrap;align-items:center' }, h('span.pal-badge' + (r.turnNow ? '.is-success' : ''), r.turnAuto ? (r.turnNow ? 'Cloudflare TURN 자동 연결됨' : 'Cloudflare TURN 키는 있는데 연결이 안 돼요 (키 · 토큰 확인)') : 'Cloudflare TURN 안 쓰는 중'), h('span.pal-small', (cfg.ice || []).some((x) => x.username) ? '직접 입력한 TURN 이 있어요' : '직접 입력한 TURN 이 없어요')),
          h('p.pal-small', '자동 방법: Cloudflare Realtime › TURN 에서 키를 만들고, Vercel · Cloudflare 환경변수에 CF_TURN_KEY_ID · CF_TURN_API_TOKEN 을 넣어요 (docs/PALATTEND.md).'),
          (() => { const t = { urls: '', user: '', pass: '' }; const cur = (cfg.ice || []).find((x) => x.username); if (cur) { t.urls = (Array.isArray(cur.urls) ? cur.urls : [cur.urls]).join(', '); t.user = cur.username; t.pass = cur.credential || ''; } const res = h('p.pal-small', '');
            return h('div', h('div.pa-grid3', h('label.pa-fld', h('span.pal-label', 'TURN 주소 (쉼표로 여러 개)'), h('input.pal-input', { type: 'text', value: t.urls, placeholder: 'turn:서버:3478, turns:서버:5349?transport=tcp', oninput: (e) => { t.urls = e.target.value; } })), h('label.pa-fld', h('span.pal-label', '아이디'), h('input.pal-input', { type: 'text', value: t.user, autocomplete: 'off', oninput: (e) => { t.user = e.target.value; } })), h('label.pa-fld', h('span.pal-label', '비밀번호'), h('input.pal-input', { type: 'password', value: t.pass, autocomplete: 'new-password', oninput: (e) => { t.pass = e.target.value; } }))),
              h('div.pa-actions',
                h('button.pal-btn', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { const urls = t.urls.split(',').map((x) => x.trim()).filter(Boolean); if (urls.some((u) => !/^(stun|turn|turns):/.test(u))) throw new Error('주소는 turn: 또는 turns: 로 시작해야 해요'); const keep = (cfg.ice || []).filter((x) => !x.username); const ice = keep.concat(urls.length ? [{ urls, username: t.user, credential: t.pass }] : []); await Lab.staffApi('')('adminSetConfig', { ice, downloads: cfg.downloads }); toast(urls.length ? 'TURN 서버를 저장했어요' : '직접 입력한 TURN 을 지웠어요', 'ok'); }) }, 'TURN 저장'),
                h('button.pal-btn.is-ghost', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { res.textContent = '시험하는 중… (최대 7초)'; const cf = await Lab.staffApi('')('roster', { aid: (r.academies[0] || {}).id }).then((x) => x.ice).catch(() => cfg.ice || []); const x = await Lab.testTurn(cf); res.textContent = x.ok ? `정상: 중계(TURN) 연결 후보 ${x.relay}개 · ${x.ms}ms` : '중계 연결 후보를 못 받았어요 — 주소 · 아이디 · 비밀번호를 확인하거나, 서버 포트(3478/5349)가 막혀 있는지 확인해 주세요. (그래도 통화는 데이터 통화로 이어져요)'; res.className = 'pal-small ' + (x.ok ? 'pa-ok' : 'pa-bad'); }) }, 'TURN 연결 시험')), res); })()),
        h('div.pal-card.pa-card.pa-flush', h('h3.pal-h3.pa-pad', 'svg:school:18', ' 학원별 출결 보기'), h('table.pal-table', h('thead', h('tr', h('th', '학원'), h('th', '관리'))),
          h('tbody', r.academies.map((a) => h('tr', h('td', h('b', a.name)), h('td', h('button.pal-btn.is-ghost.is-sm', { type: 'button', onclick: () => adminBoard(a) }, '출결 보기')))))),
          h('p.pal-small.pa-pad', '“출결 보기”는 그 학원의 오늘 출결을 시스템 관리자 권한으로 열어 보고 고쳐요.'))));
    } catch (e) { mount(box, scope(h('div.pal-card.pa-card', e.message))); }
  }
  async function adminBoard(a) {
    const ap = Lab.staffApi(a.id); let r; try { r = await ap('roster', {}); } catch (e) { return err(e); }
    const body = h('div'); const cn = Object.fromEntries(r.classes.map((c) => [c.id, c.name]));
    const draw = () => mount(body, h('table.pal-table', h('thead', h('tr', ['학생', '반', '등원', '하원', '처리'].map((t) => h('th', t)))), h('tbody', r.students.map((s) => { const t = r.today[s.id] || {}; const cid = s.classes[0];
      const mk = (st, lb) => h('button.pal-btn.is-ghost.is-sm', { type: 'button', disabled: !cid, onclick: (e) => busy(e.currentTarget, async () => { await ap('mark', { sid: s.id, cid, st }); toast(`${s.name} ${lb} 처리`, 'ok'); }) }, lb);
      return h('tr', h('td', h('b', s.name)), h('td.pal-small', s.classes.map((c) => cn[c]).filter(Boolean).join(', ') || '-'), h('td', t.in ? hm(t.in) : '-'), h('td', t.out ? hm(t.out) : '-'), h('td', h('div.pa-actions', mk('in', '출석'), mk('late', '지각'), mk('absent', '결석')))); }))));
    draw();
    await AC.modal(`${a.name} · ${r.day} 출결 (시스템 관리자)`, scope(body), [{ label: '닫기', primary: true }], { wide: true });
  }
  AC.adminTab = (pane) => adminView(pane);
  /** 학원이 없는 시스템 관리자용 입구 (학원 고르기 화면에서 부르면 모달로 열려요) */
  AC.attendAdminEntry = async (host) => {
    try { await Lab.staffApi('')('adminList', {}); } catch (e) { return; }
    host.appendChild(h('div.card.sec', h('h2', 'PALAttend 시스템 관리자'), h('p.muted', '연결 · 설치 파일 설정과 학원 출결 보기를 학원에 들어가지 않고도 할 수 있어요.'), h('button.btn.btn-primary', { type: 'button', onclick: () => { const box = h('div'); AC.modal('PALAttend 시스템 관리자', box, [{ label: '닫기', primary: true }], { wide: true }); adminView(box); } }, '열기')));
  };

  /* ================= 설정 › 출결 · 전화 ================= */
  AC.attendSettings = async (box) => {
    await AC.attendReady().catch(() => {});
    const ui = Object.assign({ accent: 'pal', soft: true }, AC.ui || {}); const cfg = Object.assign({}, AC.KIOSK_DEF, (await db().get(P('kiosk')).catch(() => null)) || {});
    const n = (v, a, b, d) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; };
    /* 1) 화면 색 */
    const sw = h('div.pa-swatches'); const cbox = h('div.pa-custom');
    const drawSw = () => { mount(sw, Object.entries(THEMES).map(([k, t]) => h('button.pa-sw' + (ui.accent === k ? '.on' : ''), { type: 'button', title: t.n, onclick: () => { ui.accent = k; AC.applyTheme(ui); drawSw(); } },
      h('span.pa-dot', { style: `background:${t.c[0]};box-shadow:0 0 0 4px ${t.c[2]}` }), h('b', t.n))).concat(h('button.pa-sw' + (ui.accent === 'custom' ? '.on' : ''), { type: 'button', title: '색 직접 지정', onclick: () => { if (!AC.parseColor(ui.custom)) ui.custom = THEMES[ui.accent] ? THEMES[ui.accent].c[0] : '#7B63B8'; ui.accent = 'custom'; AC.applyTheme(ui); drawSw(); } },
      h('span.pa-dot', { style: `background:conic-gradient(#e55,#eb4,#5c5,#4bd,#75e,#e5b,#e55);box-shadow:0 0 0 4px #eee` }), h('b', '직접 지정'))));
      drawCustom(); };
    /* 직접 지정: 색 동그라미(선택기) · HEX(#7B63B8) · RGB(123, 99, 184) 어느 쪽으로 넣어도 서로 맞춰져요 */
    const drawCustom = () => {
      if (ui.accent !== 'custom') { mount(cbox); return; }
      const hx = AC.parseColor(ui.custom) || '#7B63B8'; const [r0, g0, b0] = [1, 3, 5].map((i) => parseInt(hx.slice(i, i + 2), 16)); const th = AC.customTheme(hx);
      const apply = (v) => { const c = AC.parseColor(v); if (!c) return false; ui.custom = c; AC.applyTheme(ui); return c; };
      const hexIn = h('input.pal-input', { type: 'text', value: hx, maxlength: 20, placeholder: '#7B63B8', style: 'max-width:160px', oninput: (e) => { const c = apply(e.target.value); e.target.classList.toggle('is-bad', !c); if (c) { wheel.value = c; [1, 3, 5].forEach((i, k) => { rgb[k].value = parseInt(c.slice(i, i + 2), 16); }); note.textContent = ''; } } });
      const wheel = h('input', { type: 'color', value: hx, 'aria-label': '색 선택', style: 'width:56px;height:44px;padding:0;border:0;background:none;cursor:pointer', oninput: (e) => { const c = apply(e.target.value); hexIn.value = c; [1, 3, 5].forEach((i, k) => { rgb[k].value = parseInt(c.slice(i, i + 2), 16); }); } });
      const rgb = ['R', 'G', 'B'].map((n, k) => h('input.pal-input', { type: 'number', min: 0, max: 255, value: [r0, g0, b0][k], 'aria-label': n, style: 'max-width:84px', oninput: () => { const c = apply(`${rgb[0].value || 0}, ${rgb[1].value || 0}, ${rgb[2].value || 0}`); if (c) { hexIn.value = c; wheel.value = c; } } }));
      const note = h('small.pal-small', th.adjusted ? '너무 밝은 색은 글자가 안 보여서 조금 진하게 맞춰 써요.' : '');
      mount(cbox, h('div.pa-row2', { style: 'align-items:center;gap:10px;flex-wrap:wrap' }, wheel, h('label.pa-fld', h('span.pal-label', 'HEX'), hexIn), h('label.pa-fld', h('span.pal-label', 'R'), rgb[0]), h('label.pa-fld', h('span.pal-label', 'G'), rgb[1]), h('label.pa-fld', h('span.pal-label', 'B'), rgb[2])),
        h('small.pal-small', '색 동그라미를 누르거나 #7B63B8 · 7B63B8 · 123, 99, 184 처럼 넣어도 돼요. 넣는 즉시 화면에 미리 보여요.'), note);
    };
    drawSw();
    const soft = h('input', { type: 'checkbox', checked: ui.soft !== false, onchange: (e) => { ui.soft = e.target.checked; AC.applyTheme(ui); } });
    const saveUi = h('button.pal-btn', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { if (!AC.need('settings')) return; if (ui.accent === 'custom' && !AC.parseColor(ui.custom)) throw new Error('색을 HEX(#7B63B8)나 RGB(123, 99, 184)로 넣어 주세요'); const sv = { accent: ui.accent, soft: ui.soft !== false, custom: ui.accent === 'custom' ? AC.parseColor(ui.custom) : (ui.custom || null) }; await db().update(P('ui'), sv); AC.ui = Object.assign({}, AC.ui, sv); try { localStorage.setItem(LSUI(), JSON.stringify(AC.ui)); } catch (x) {} toast('화면 색을 저장했어요 (학원 모두에게 적용돼요)', 'ok'); }) }, '화면 색 저장');
    /* 2) 출결 시간 */
    const f = {
      before: h('input.pal-input', { type: 'number', min: 10, max: 240, value: cfg.before }), grace: h('input.pal-input', { type: 'number', min: 0, max: 60, value: cfg.grace }),
      again: h('input.pal-input', { type: 'number', min: 1, max: 120, value: cfg.again }), reenter: h('input.pal-input', { type: 'number', min: 1, max: 60, value: cfg.reenter }), earlyMin: h('input.pal-input', { type: 'number', min: 1, max: 120, value: cfg.earlyMin }),
      pin: h('input.pal-input', { type: 'text', inputmode: 'numeric', maxlength: 6, value: cfg.pin || '', placeholder: '비워 두면 없음', autocomplete: 'off' }), hello: h('input.pal-input', { type: 'text', maxlength: 40, value: cfg.hello || '', placeholder: '예) 오늘도 힘내요!' }),
    };
    const chk = { early: cfg.early, latePoint: cfg.latePoint, phone4: cfg.phone4, camera: cfg.camera };
    const lbl = (t, ctl, hint) => h('label.pa-fld', h('span.pal-label', t), ctl, hint ? h('small.pal-small', hint) : null);
    const swt = (k, text) => h('label.pal-switch', h('input', { type: 'checkbox', checked: !!chk[k], onchange: (e) => { chk[k] = e.target.checked; } }), text);
    const lateSkill = AC.list(S.skills).find((k) => k.name === '지각');
    const saveK = h('button.pal-btn', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { if (!AC.need('students')) return;
      const v = { grace: n(f.grace.value, 0, 60, 0), before: n(f.before.value, 10, 240, 120), again: n(f.again.value, 1, 120, 10), reenter: n(f.reenter.value, 1, 60, 3), earlyMin: n(f.earlyMin.value, 1, 120, 10), early: chk.early, latePoint: chk.latePoint, phone4: chk.phone4, camera: chk.camera, pin: f.pin.value.replace(/\D/g, '').slice(0, 6), hello: f.hello.value.trim().slice(0, 40) };
      await db().update(P('kiosk'), v); toast('출결 시간을 저장했어요 (키오스크는 1분 안에 새 설정을 받아요)', 'ok'); }) }, '출결 시간 저장');
    /* 안내 음성 · 효과음 */
    const sc = Object.assign({}, AC.KIOSK_SAY, cfg.say || {});
    const SAYS = [['in', '등원', '정시에 등원했을 때'], ['late', '지각 등원', '지각 기준을 넘겨 등원했을 때'], ['out', '하원', '하원했을 때'], ['early', '조퇴', '수업이 남았는데 하원했을 때'], ['again', '이미 등원', '하원 가능 시간 전에 다시 찍었을 때'], ['againOut', '이미 하원', '하원 직후 다시 찍었을 때'], ['notFound', '못 찾음', '카드·전화번호로 학생을 못 찾았을 때'], ['err', '기록 실패', '인터넷 문제 등으로 기록하지 못했을 때'], ['pinErr', '잠금 번호 틀림', '키오스크 잠금 번호를 잘못 눌렀을 때'], ['notQr', 'PAL 학생 카드 아님', 'PAL 학생 카드가 아닌 QR을 찍었을 때'], ['short', '번호를 덜 눌렀을 때', '전화번호 뒤 4자리를 다 누르지 않고 확인했을 때']];
    const sayF = {}; SAYS.forEach(([k]) => { sayF[k] = h('input.pal-input', { type: 'text', maxlength: 120, value: sc[k] || '', placeholder: AC.KIOSK_SAY[k] }); });
    const sayChk = { on: sc.on !== false, sfx: sc.sfx !== false };
    const volSel = h('select.pal-input', { style: 'max-width:200px' }, [['1', '보통'], ['2', '크게'], ['3', '아주 크게']].map(([v, t]) => h('option', { value: v, selected: String(Math.round(Number(sc.vol) || 2)) === v }, t)));
    const touchSel = h('select.pal-input', { style: 'max-width:340px' }, [['close', '팝업을 터치하면 바로 닫혀요'], ['reset', '팝업을 터치하면 아래 막대 시간이 처음부터 다시 줄어들어요']].map(([v, t]) => h('option', { value: v, selected: (sc.touch || 'close') === v }, t)));
    /* 상황별 알림 방식: 음성 · 효과음 종류 · 팝업(없음 / 자동 사라짐 / 확인 버튼) · 팝업 시간 */
    const SFX_OPTS = Object.entries(Lab.SFX).concat([['off', '소리 없음']]);
    const nsav = sc.n || {}; const nf = {};
    SAYS.forEach(([k]) => { const d = nsav[k] || {}; nf[k] = {
      voice: h('input', { type: 'checkbox', checked: d.voice != null ? !!d.voice : sc.on !== false }),
      sfx: h('select.pal-input', SFX_OPTS.map(([v, t]) => h('option', { value: v, selected: (d.sfx || (sc.sfx === false ? 'off' : 'auto')) === v }, t))),
      popup: h('select.pal-input', [['auto', '팝업 · 자동으로 사라짐'], ['confirm', '팝업 · 확인 버튼 눌러야 사라짐'], ['off', '팝업 없음']].map(([v, t]) => h('option', { value: v, selected: (d.popup || 'auto') === v }, t))),
      sec: h('input.pal-input', { type: 'number', min: 1, max: 60, step: 0.5, value: d.sec || (k === 'err' || k === 'notFound' ? 4 : 4.5), style: 'max-width:90px' }),
    }; if (k === 'pinErr' || k === 'notQr' || k === 'short') { nf[k].popup.value = 'off'; nf[k].popup.disabled = true; nf[k].sec.disabled = true; } });
    const PRESETS = [['전체(음성 + 효과음 + 팝업)', { voice: true, sfx: 'auto', popup: 'auto' }], ['음성 + 팝업', { voice: true, sfx: 'off', popup: 'auto' }], ['효과음 + 팝업', { voice: false, sfx: 'auto', popup: 'auto' }], ['음성만', { voice: true, sfx: 'off', popup: 'off' }], ['효과음만', { voice: false, sfx: 'auto', popup: 'off' }], ['팝업만(조용히)', { voice: false, sfx: 'off', popup: 'auto' }], ['음성 + 효과음 (팝업 없음)', { voice: true, sfx: 'auto', popup: 'off' }]];
    const applyPreset = (v) => SAYS.forEach(([k]) => { nf[k].voice.checked = v.voice; nf[k].sfx.value = v.sfx; if (k !== 'pinErr' && k !== 'notQr' && k !== 'short') nf[k].popup.value = v.popup; });
    const readSay = () => { const v = { on: true, sfx: true, vol: Number(volSel.value) || 2, touch: touchSel.value, n: {} }; SAYS.forEach(([k]) => { v[k] = (sayF[k].value || '').trim().slice(0, 120) || AC.KIOSK_SAY[k]; v.n[k] = { voice: nf[k].voice.checked, sfx: nf[k].sfx.value, popup: nf[k].popup.value, sec: Math.min(60, Math.max(1, Number(nf[k].sec.value) || 4.5)) }; }); return v; };
    const sayApi = Lab.staffApi(() => S.aid);
    const prevSay = (k) => async (e) => { const btn = e.currentTarget; const t = (sayF[k].value || AC.KIOSK_SAY[k]).replace(/\{이름\}/g, '홍길동').trim(); btn.disabled = true; try { const r = await sayApi('ttsPreview', { text: t }); const a = new Audio('data:audio/mpeg;base64,' + r.a); await a.play(); } catch (x) { try { Lab.say(t, {}); } catch (y) {} } btn.disabled = false; };
    const prevSfx = (k) => () => { const v = nf[k].sfx.value; if (v === 'off') return; const base = { in: 'in', late: 'in', out: 'out', early: 'out', again: 'again', againOut: 'again', notFound: 'err', err: 'err', pinErr: 'pinerr', notQr: 'err', short: 'err' }[k]; Lab.sfx(v === 'auto' ? base : v, Number(volSel.value) || 2); };
    /* 전체 미리 보기: 지금 화면에서 고른 효과음 + 음성 + 팝업(자동/확인 · 터치 동작)을 실제 키오스크와 똑같이 보여 줘요 (저장 전에도 돼요) */
    const SAMPLE = { in: ['in', '등원했어요', '어서 오세요!'], late: ['late', '등원했어요', '조금 늦었지만 잘 왔어요!'], out: ['out', '하원했어요', '안녕히 가세요!'], early: ['out', '하원했어요 (조퇴)', '안녕히 가세요!'], again: ['again', '이미 등원했어요', '아까 등원했어요'], againOut: ['again', '이미 하원했어요', '아까 하원했어요'], notFound: ['err', '다시 확인해 주세요', '학생을 찾지 못했어요'], err: ['err', '다시 확인해 주세요', '기록하지 못했어요'] };
    const prevAll = (k) => async (e) => {
      const base = { in: 'in', late: 'in', out: 'out', early: 'out', again: 'again', againOut: 'again', notFound: 'err', err: 'err', pinErr: 'pinerr', notQr: 'err', short: 'err' }[k]; const sx = nf[k].sfx.value; if (sx !== 'off') Lab.sfx(sx === 'auto' ? base : sx, Number(volSel.value) || 2);
      if (nf[k].voice.checked) { const t = (sayF[k].value || AC.KIOSK_SAY[k]).replace(/\{이름\}/g, '홍길동').trim(); sayApi('ttsPreview', { text: t }).then((r) => new Audio('data:audio/mpeg;base64,' + r.a).play()).catch(() => { try { Lab.say(t, {}); } catch (y) {} }); }
      const sm = SAMPLE[k], mode = nf[k].popup.value; if (!sm || mode === 'off') { if (sm) toast('이 상황은 “팝업 없음”으로 정해져 있어요', 'ok'); return; }
      const wrap = h('div.kz.pal', { style: 'position:fixed;inset:0;z-index:9999' }); const over = h('div.kz-over'); wrap.appendChild(over); document.body.appendChild(wrap);
      const node = h('div.kz-res.k-' + sm[0], h('div.kz-rhead', h('span.kz-ricon', 'svg:' + (sm[0] === 'err' ? 'alert' : sm[0] === 'out' ? 'arrowOut' : sm[0] === 'again' ? 'clock' : 'check') + ':38'), h('div.kz-rtitle', sm[1])), h('div.kz-rbody', h('div.kz-rname', '홍길동'), h('div.kz-rsub', sm[2])));
      AC.showPopup(over, node, { mode, sec: Number(nf[k].sec.value) || 4.5, touch: touchSel.value, onClose: () => wrap.remove() });
    };
    const evRow = ([k, name, hint]) => h('div.pa-ev', h('div.pa-ev-h', h('b', name), h('small.pal-small', hint)),
      lbl('멘트', h('div.row', sayF[k], h('button.pal-btn.is-ghost', { type: 'button', onclick: prevSay(k) }, '음성 듣기'), h('button.pal-btn', { type: 'button', onclick: prevAll(k) }, '전체 미리 보기'))),
      h('div.pa-ev-g', h('label.pal-switch', nf[k].voice, '음성'), lbl('효과음', h('div.row', nf[k].sfx, h('button.pal-btn.is-ghost', { type: 'button', onclick: prevSfx(k) }, '듣기'))), lbl('팝업', nf[k].popup), lbl('팝업 시간(초)', nf[k].sec)));
    const saveSay = h('button.pal-btn', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { if (!AC.need('students')) return; await db().update(P('kiosk'), { say: readSay() }); toast('안내 음성을 저장했어요 (키오스크는 1분 안에 받아요). 인터넷 없이도 읽으려면 ‘전화 · ARS’의 음성 팩 만들기를 눌러 주세요', 'ok'); }) }, '안내 음성 저장');

    /* PC 앱(EXE) 업데이트 · 로그온 자동 실행 — 이 컴퓨터(앱)에만 저장돼요. 브라우저에서는 안내만 보여요 */
    const pcBox = h('div');
    const drawPc = async () => {
      const u = Lab.pcUpdate(); const au = await Lab.autostartState();
      if (!u && au.kind === 'none') { mount(pcBox, h('p.pal-small', 'PC 앱(PALAttend 출결 EXE)이나 안드로이드 앱에서 이 설정을 열면, 이 기기의 업데이트 시간과 “켜면 자동 실행”을 정할 수 있어요.')); return; }
      const st = u ? await u.status().catch(() => null) : null; const hrs = (v, max) => h('select.pal-input', { style: 'max-width:120px' }, Array.from({ length: max + 1 }, (_, i) => h('option', { value: i, selected: i === v }, String(i).padStart(2, '0') + '시')));
      const from = st ? hrs(st.installFrom, 23) : null, to = st ? hrs(st.installTo, 24) : null; const su = st ? h('input', { type: 'checkbox', checked: st.startupInstall !== false }) : null;
      mount(pcBox,
        au.kind !== 'none' ? h('label.pal-switch', h('input', { type: 'checkbox', checked: au.on, onchange: (e) => busy(e.target, async () => { const r = await Lab.setAutostart(e.target.checked); e.target.checked = r.on; toast(r.on ? (r.ready ? '로그온(부팅) 시 자동 실행을 켰어요' : '켰어요. 안드로이드는 “다른 앱 위에 표시”를 허용해야 열려요') : '자동 실행을 껐어요', 'ok'); }) }), au.kind === 'pc' ? '윈도우 로그온 시 이 앱 자동 실행' : '기기를 켜면 이 앱 자동 실행') : null,
        st && st.status !== 'dev' ? h('div', h('p.pal-small', `현재 v${st.current} · ${Lab.updText(st)}`),
          h('div.pa-grid3', lbl('설치 시간대 시작', from, '이 시간대에 새 버전이 있으면 자동으로 설치하고 다시 열어요'), lbl('설치 시간대 끝', to, '시작과 같으면 시간대 설치를 안 해요')),
          h('label.pal-switch', su, '컴퓨터를 켜서 앱이 막 시작됐을 때(10분 안) 새 버전이 있으면 바로 설치'),
          h('div.pa-actions',
            h('button.pal-btn', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { await u.schedule({ installFrom: Number(from.value), installTo: Number(to.value), startupInstall: su.checked }); toast('업데이트 시간을 저장했어요', 'ok'); }) }, '시간 저장'),
            h('button.pal-btn.is-ghost', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { const r = await u.check(); toast(Lab.updText(r), 'ok'); drawPc(); }) }, '지금 업데이트 확인'),
            st.status === 'ready' ? h('button.pal-btn', { type: 'button', onclick: async () => { toast('설치하려고 앱을 다시 시작해요', 'ok'); await u.install(); } }, '지금 설치하고 다시 시작') : null)) : null);
    };
    drawPc();
    /* 3) 전화 · ARS 시간 */
    const callSw = h('label.pal-switch', h('input', { type: 'checkbox', checked: usable(), onchange: (e) => busy(e.target, async () => { if (!(await AC.setCalls(e.target.checked))) e.target.checked = !e.target.checked; else toast(e.target.checked ? '앱 전화를 켰어요' : '앱 전화를 껐어요', 'ok'); }) }), '앱 전화 사용');
    const arsBox = h('div.pa-ars-set');
    const loadArs = async () => {
      try {
        const r = await api('arsGet', {}); const a = r.ars, days = ['일', '월', '화', '수', '목', '금', '토'];
        const rer = () => loadArsDraw();
        const loadArsDraw = () => mount(arsBox,
          h('label.pal-switch', h('input', { type: 'checkbox', checked: a.hours.on, onchange: (e) => { a.hours.on = e.target.checked; rer(); } }), '상담 시간을 정해서, 그 밖에는 메시지 남기기로 안내하기'),
          h('label.pal-switch', h('input', { type: 'checkbox', checked: a.legal.record, onchange: (e) => { a.legal.record = e.target.checked; rer(); } }), '통화 자동 녹음 (시작 안내에 “녹음됩니다”를 알리고, 연결되면 자동으로 녹음해요)'),
          a.legal.record ? h('div.pa-grid3', lbl('녹음 보관 기간(일)', h('input.pal-input', { type: 'number', min: 7, max: 365, value: a.legal.recDays, oninput: (e) => { a.legal.recDays = Number(e.target.value); } }), '지나면 자동으로 지워져요 · 듣기는 원장 · 실장만')) : null,
          a.hours.on ? h('div.pa-row2', h('input.pal-input.pa-time', { type: 'time', value: a.hours.start, oninput: (e) => { a.hours.start = e.target.value; } }), h('span', '~'), h('input.pal-input.pa-time', { type: 'time', value: a.hours.end, oninput: (e) => { a.hours.end = e.target.value; } }),
            days.map((d, i) => h('button.pal-chip' + (a.hours.days.includes(i) ? '.is-active' : ''), { type: 'button', onclick: () => { a.hours.days = a.hours.days.includes(i) ? a.hours.days.filter((x) => x !== i) : a.hours.days.concat(i); rer(); } }, d))) : null,
          h('div.pa-grid3', lbl('상담원 대기 시간(초)', h('input.pal-input', { type: 'number', min: 10, max: 60, value: a.waitSec, oninput: (e) => { a.waitSec = Number(e.target.value); } }), '이 시간 안에 받지 않으면 메시지 남기기로 안내해요'), lbl('무입력 대기(초)', h('input.pal-input', { type: 'number', min: 4, max: 20, value: a.idleSec, oninput: (e) => { a.idleSec = Number(e.target.value); } })), lbl('무입력 반복 횟수', h('input.pal-input', { type: 'number', min: 0, max: 5, value: a.maxRepeat, oninput: (e) => { a.maxRepeat = Number(e.target.value); } }))),
          h('div.pa-actions', h('button.pal-btn', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { if (!AC.need('settings')) return; await api('arsSet', { ars: a }); toast('상담 시간을 저장했어요', 'ok'); }) }, '상담 시간 저장'), h('a.pal-btn.is-ghost', { href: '#/parents/ars' }, 'ARS 안내 멘트 고치기')));
        loadArsDraw();
      } catch (e) { mount(arsBox, h('p.pal-small', e.message)); }
    };
    mount(box, scope(
      h('div.pal-card.pa-card', h('h3.pal-h3', '화면 색 (연한 색 테마)'), h('p.pal-small', '학원 화면 전체의 포인트 색을 바꿔요. 목록에서 고르거나 “직접 지정”으로 원하는 색을 HEX · RGB로 넣을 수 있어요. 연한 배경을 켜면 바탕도 같은 색으로 은은하게 물들어요. 고르는 즉시 미리 보여 주고, 저장해야 학원 모두에게 적용돼요.'), sw, cbox,
        h('label.pal-switch', soft, '연한 배경 사용'), h('div.pa-actions', saveUi, h('button.pal-btn.is-ghost', { type: 'button', onclick: () => { AC.applyTheme(AC.ui); ui.accent = (AC.ui || {}).accent || 'blue'; ui.custom = (AC.ui || {}).custom; ui.soft = (AC.ui || {}).soft !== false; drawSw(); soft.checked = ui.soft; } }, '되돌리기'))),
      h('div.pal-card.pa-card', h('h3.pal-h3', '출결 시간'), h('p.pal-small', '키오스크 · 오늘 출결에서 쓰는 시간 규칙이에요.'),
        h('div.pa-grid3', lbl('등원 인정 (수업 몇 분 전부터)', f.before, '이보다 이르면 그 수업은 출석에 안 넣어요'), lbl('지각 기준 (수업 시작 후 몇 분까지 출석)', f.grace, '0이면 1분만 늦어도 지각'), lbl('하원 가능 (등원 후 몇 분 뒤부터)', f.again, '그 전에 다시 찍으면 “이미 등원”으로만 안내해요')),
        h('div.pa-grid3', lbl('하원 후 다시 등원 (몇 분 뒤부터)', f.reenter, '그 전에 다시 찍으면 “이미 하원”으로만 안내해요'), lbl('조퇴 기준 (수업이 몇 분 넘게 남았을 때)', f.earlyMin), lbl('화면 잠금 번호 (키오스크에서 나갈 때)', f.pin)),
        lbl('등원 인사말', f.hello), swt('early', '수업이 남았는데 하원하면 조퇴로 바꾸기'), swt('latePoint', `지각이면 '지각' 포인트도 주기${lateSkill ? ` (${lateSkill.pts}점)` : ' (포인트 항목에 지각을 먼저 만들어 주세요)'}`), swt('phone4', '전화번호 뒤 4자리로도 찍기'), swt('camera', '카메라로 QR 학생 카드 읽기'),
        h('div.pa-actions', saveK)),
      h('div.pal-card.pa-card', h('h3.pal-h3', '출석체크 안내 음성 · 효과음'), h('p.pal-small', '학생이 찍으면 상황마다 음성 · 효과음(딩동 등) · 팝업을 정한 대로 내보내요. 위의 “한 번에 정하기”로 전체를 바꾸고, 아래에서 상황별로 다듬을 수 있어요. 문구의 {이름}은 학생 이름으로 바뀌어요. 안내 음성은 모두 Google 신경망 음성이에요. 이 사이트·앱에 들어오면 음성 팩이 자동으로 만들어져 이 기기에 저장되고, 인터넷이 없어도 저장된 음성(이름 없는 문장)으로 읽어요. 목소리 · 속도는 ‘전화 · ARS’ 설정과 같아요.'),
        lbl('소리 크기 (효과음 + 안내 음성)', volSel, '키오스크가 시끄러운 곳이면 “아주 크게”'),
        lbl('팝업을 터치했을 때', touchSel, '자동으로 사라지는 팝업에만 적용돼요 (확인 버튼 팝업은 버튼을 눌러야 사라져요)'),
        h('div.pa-presets', h('b.pal-label', '한 번에 정하기'), PRESETS.map(([t, v]) => h('button.pal-chip', { type: 'button', onclick: () => applyPreset(v) }, t))),
        SAYS.map(evRow),
        h('div.pa-actions', saveSay)),
      h('div.pal-card.pa-card', h('h3.pal-h3', 'PC · 태블릿 앱 (업데이트 · 자동 실행)'), pcBox),
      h('div.pal-card.pa-card', h('h3.pal-h3', '앱 전화 · ARS'), callSw, h('p.pal-small', '켜면 학부모 앱(PAL edu 패런츠)에 전화 탭이 생기고, 학부모가 거는 전화가 PAL 아카데미 어디서든 울려요. 끄면 전화 탭이 사라져요.'), arsBox)));
    loadArs();
  };

  /* ---------- 학원 › 학부모 · 출석체크 의 탭 ---------- */
  AC.attendTab = (tab, pane) => ({ call: AC.callTab, ars: AC.arsTab, admin: AC.adminTab }[tab] || AC.todayTab)(pane);
})(window);

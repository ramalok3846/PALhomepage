/* PAL 아카데미 — 시작 · 로그인 · 학원 등록/참여/선택 · 화면 틀 */
(function (g) {
  'use strict';
  const AC = g.AC, { $, el, mount, toast, modal, fld, busy, db, S, ROLES } = AC;
  const LS = 'palacademy:aid';
  const KINDS = { math: '수학 학원', english: '영어 학원', science: '과학 학원', korean: '국어·논술 학원', all: '종합 학원', study: '공부방·교습소', art: '예체능 학원', etc: '기타' };
  AC.KINDS = KINDS;

  async function waitAuth() {
    await new Promise((res) => { if (g.palAuth) res(); else { g.addEventListener('pal-firebase-ready', res, { once: true }); setTimeout(res, 6000); } });
    await new Promise((res) => { if (g.acDb) return res(); g.addEventListener('acdb-ready', res, { once: true }); setTimeout(res, 4000); });
    if (!g.palAuth) return null;
    let u = await new Promise((res) => { let done = false; const t = setTimeout(() => { if (!done) { done = true; res(g.palAuth.currentUser()); } }, 4500); g.palAuth.onAuthStateChanged((x) => { if (done) return; done = true; clearTimeout(t); res(x); }); });
    if (!u) u = await new Promise((res) => { const t = setTimeout(() => res(null), 1500); g.addEventListener('pal-sso-signed-in', () => { clearTimeout(t); res(g.palAuth.currentUser()); }, { once: true }); });
    return u;
  }
  const login = () => { if (!g.PalSSO) return toast('통합 로그인을 불러오지 못했어요. 새로고침해 주세요.', 'err'); g.PalSSO.login({ popup: true, redirect: location.href, service: 'palacademy' }).then((r) => { if (r && r.user) location.reload(); }).catch(() => {}); };

  /* ---------- 로그인 전: 소개 ---------- */
  function landing() {
    const feat = (ic, t, d) => el('div', { class: 'card feat' }, el('div', { class: 'feat-ic' }, ic), el('h3', {}, t), el('p', { class: 'muted' }, d));
    mount($('#app'), el('div', { class: 'landing' },
      el('header', { class: 'l-top wrap' }, el('a', { class: 'brand', href: './' }, el('span', { class: 'mark' }, 'A'), 'PAL 아카데미'), el('button', { class: 'btn btn-primary btn-sm', onclick: login }, 'PAL 로그인')),
      el('section', { class: 'hero wrap' }, el('div', { class: 'kicker' }, 'PAL EDU · 학원 운영 플랫폼'), el('h1', {}, '반·진도·학생·문제·수납을', el('br'), '한 곳에서'),
        el('p', { class: 'lead' }, '학원을 등록하고 반을 만들면, 시간표와 진도표, 학생 포인트(칭찬·지각), 시험 점수, AI 문제 만들기, 학원비 수납까지 바로 쓸 수 있어요.'),
        el('div', { class: 'row', style: 'justify-content:center' }, el('button', { class: 'btn btn-primary', onclick: login }, '로그인하고 학원 등록하기'), el('a', { class: 'btn btn-ghost', href: '/signup?redirect=' + encodeURIComponent(location.href) }, '회원가입'))),
      el('section', { class: 'wrap grid g3 feats' },
        feat('🏫', '반 만들기', '중등 심화반처럼 반을 만들고 과목·요일·시간·강의실·수강료를 정해요.'),
        feat('🗓️', '시간표 · 진도표', '반 시간표로 주간 시간표가 자동으로 짜이고, 겹치는 강의실·선생님을 알려 줘요. 진도표는 수업 날짜까지 자동으로 채워요.'),
        feat('⭐', '학생 포인트', '문제 풀이 +1, 지각 −1처럼 항목별로 바로 점수를 줘요. 반 화면에서 학생을 눌러 한 번에!'),
        feat('📊', '성적 관리', '시험을 만들고 반 학생 점수를 입력하면 평균·석차·학생별 추이 그래프가 나와요.'),
        feat('🤖', 'AI 문제 만들기', 'Gemini AI가 문제를 만들고 고쳐 줘요. 한글(HWPX)·워드(DOCX)·PDF·사진에서 문제를 뽑고, 워드 파일로 내보내요.'),
        feat('💳', '수납 관리', '이번 달 학원비를 한 번에 청구하고, 납부를 기록하면 수납 데이터가 쌓여 월별 매출을 볼 수 있어요.')),
      el('footer', { class: 'wrap l-foot faint' }, 'PAL EDU — PAL Math · PAL Science · PAL Academy · PAL Test', el('br'), el('a', { href: '/' }, 'PAL 홈'), ' · ', el('a', { href: '/terms' }, '이용약관'), ' · ', el('a', { href: '/privacy' }, '개인정보처리방침'))));
  }

  /* ---------- 학원 등록 · 참여 ---------- */
  async function myAcademies() {
    const m = await db().get(`palacademy/myAcademies/${S.user.uid}`); const out = [];
    for (const aid of Object.keys(m || {})) {
      try { const a = await db().get(`palacademy/academies/${aid}`); const me = await db().get(`palacademy/members/${aid}/${S.user.uid}`); if (a && me) out.push(Object.assign({ id: aid, role: me.role }, a)); else if (!me) await db().remove(`palacademy/myAcademies/${S.user.uid}/${aid}`); } catch (e) {}
    }
    return out;
  }
  async function createAcademy(f) {
    const aid = AC.rid(12), now = Date.now();
    await db().set(`palacademy/academies/${aid}`, { name: f.name, kind: f.kind, phone: f.phone || '', address: f.address || '', owner: S.user.uid, createdAt: now });
    await db().set(`palacademy/members/${aid}/${S.user.uid}`, { role: 'owner', name: S.user.displayName || '', email: S.user.email || '', at: now });
    await db().set(`palacademy/myAcademies/${S.user.uid}/${aid}`, true);
    return aid;
  }
  async function joinAcademy(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 8) throw new Error('초대 코드는 8자리예요.');
    const inv = await db().get(`palacademy/invites/${code}`);
    if (!inv || inv.exp < Date.now()) throw new Error('없거나 기간이 지난 초대 코드예요.');
    await db().set(`palacademy/members/${inv.aid}/${S.user.uid}`, { role: inv.role, name: S.user.displayName || '', email: S.user.email || '', at: Date.now(), invite: code });
    await db().set(`palacademy/myAcademies/${S.user.uid}/${inv.aid}`, true);
    return inv.aid;
  }
  function onboarding(list) {
    const name = el('input', { type: 'text', maxlength: 60, placeholder: '예: 팔 수학학원' });
    const kind = el('select', {}, Object.entries(KINDS).map(([k, v]) => el('option', { value: k }, v)));
    const phone = el('input', { type: 'tel', maxlength: 20, placeholder: '02-000-0000' });
    const addr = el('input', { type: 'text', maxlength: 120, placeholder: '학원 주소 (선택)' });
    const code = el('input', { type: 'text', maxlength: 9, placeholder: 'ABCD-1234', style: 'text-transform:uppercase;letter-spacing:.1em' });
    const mk = el('button', { class: 'btn btn-primary', onclick: (e) => busy(e.currentTarget, async () => {
      if (name.value.trim().length < 2) return toast('학원 이름을 2자 이상 입력해 주세요', 'err');
      const aid = await createAcademy({ name: name.value.trim(), kind: kind.value, phone: phone.value.trim(), address: addr.value.trim() });
      localStorage.setItem(LS, aid); toast('학원을 등록했어요!', 'ok'); start();
    }) }, '학원 등록하기');
    const jn = el('button', { class: 'btn btn-ghost', onclick: (e) => busy(e.currentTarget, async () => { const aid = await joinAcademy(code.value); localStorage.setItem(LS, aid); toast('학원에 참여했어요', 'ok'); start(); }) }, '참여하기');
    mount($('#app'), el('div', { class: 'onb wrap narrow' },
      el('div', { class: 'row between', style: 'margin:18px 0' }, el('a', { class: 'brand', href: './' }, el('span', { class: 'mark' }, 'A'), 'PAL 아카데미'), el('span', { class: 'muted' }, S.user.email || '', ' · ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); g.PalSSO && g.PalSSO.logout().then(() => location.reload()); } }, '로그아웃'))),
      list && list.length ? el('div', { class: 'card sec' }, el('h2', {}, '내 학원'), list.map((a) => el('button', { class: 'list-row btn-row', onclick: () => { localStorage.setItem(LS, a.id); start(); } }, el('b', { class: 'grow' }, a.name), el('span', { class: 'pill' }, ROLES[a.role] || a.role), ' →'))) : null,
      el('div', { class: 'card sec' }, el('div', { class: 'kicker' }, 'NEW ACADEMY'), el('h2', {}, '학원 등록'), el('p', { class: 'muted' }, '등록한 사람이 원장(관리자)이 돼요. 선생님은 설정에서 초대 코드로 부를 수 있어요.'),
        el('div', { class: 'grid g2' }, fld('학원 이름', name), fld('종류', kind), fld('전화번호', phone), fld('주소', addr)), el('div', { class: 'row', style: 'margin-top:12px' }, mk)),
      el('div', { class: 'card sec' }, el('h2', {}, '초대 코드로 참여'), el('p', { class: 'muted' }, '원장님께 받은 8자리 초대 코드를 넣으면 선생님·실장으로 참여해요.'), el('div', { class: 'row' }, code, jn))));
  }

  /* ---------- 화면 틀 ---------- */
  const NAV = [['home', '🏠', '홈'], ['classes', '🏫', '반'], ['timetable', '🗓️', '시간표'], ['students', '🧑‍🎓', '학생'], ['tests', '📊', '성적'], ['sets', '🤖', '문제 만들기'], ['ppt', '📽️', 'PPT 만들기'], ['pay', '💳', '수납', 'fin'], ['settings', '⚙️', '설정']];
  function shell(list) {
    const sel = list.length > 1 ? el('select', { class: 'ac-pick', 'aria-label': '학원 고르기', onchange: (e) => { if (e.target.value === '+') { localStorage.removeItem(LS); onboarding(list); return; } localStorage.setItem(LS, e.target.value); start(); } }, list.map((a) => el('option', { value: a.id, selected: a.id === S.aid }, a.name)), el('option', { value: '+' }, '+ 학원 추가·참여')) : null;
    mount($('#app'), el('div', { class: 'shell' },
      el('aside', { class: 'side' },
        el('a', { class: 'brand', href: '#/home' }, el('span', { class: 'mark' }, 'A'), el('span', {}, 'PAL 아카데미')),
        el('div', { class: 'ac-name' }, sel || el('b', {}, S.academy.name), el('span', { class: 'pill' }, ROLES[S.role] || '')),
        el('nav', { class: 'nav', 'aria-label': '메뉴' }, NAV.filter((n) => n[3] !== 'fin' || AC.canFin()).map(([r, ic, t]) => el('a', { href: '#/' + r, 'data-r': r }, el('i', { 'aria-hidden': 'true' }, ic), el('span', {}, t)))),
        el('div', { class: 'side-foot' }, el('span', { class: 'faint' }, S.user.displayName || S.user.email), el('div', { class: 'row' }, el('a', { href: '/palmath/', class: 'faint' }, 'PAL Math'), el('a', { href: '#', class: 'faint', onclick: (e) => { e.preventDefault(); if (list.length < 2) { localStorage.removeItem(LS); onboarding(list); } else $('.ac-pick').focus(); } }, '학원 추가'), el('a', { href: '#', class: 'faint', onclick: (e) => { e.preventDefault(); g.PalSSO && g.PalSSO.logout().then(() => location.reload()); } }, '로그아웃')))),
      el('main', { id: 'main', class: 'main', tabindex: '-1' })));
  }

  async function start() {
    mount($('#app'), el('div', { class: 'splash' }, el('div', { class: 'spinner', 'aria-label': '불러오는 중' })));
    let list = [];
    try { list = await myAcademies(); } catch (e) { console.error(e); mount($('#app'), el('div', { class: 'wrap narrow' }, el('div', { class: 'card sec empty' }, '학원 정보를 읽지 못했어요. 데이터베이스 규칙이 아직 게시되지 않았을 수 있어요. ', el('button', { class: 'btn btn-ghost btn-sm', onclick: start }, '다시 시도')))); return; }
    if (!list.length) return onboarding(list);
    const want = localStorage.getItem(LS); const a = list.find((x) => x.id === want) || list[0];
    S.aid = a.id; S.role = a.role; S.academy = a;
    try { await AC.loadBase(); } catch (e) { console.error(e); toast('학원 데이터를 읽지 못했어요: ' + (e.message || e), 'err'); }
    shell(list);
    if (!location.hash) location.hash = '#/home'; else AC.render();
  }

  (async () => {
    const u = await waitAuth();
    if (!u) return landing();
    S.user = { uid: u.uid, email: u.email || '', displayName: u.displayName || '' };
    g.palAuth.onAuthStateChanged((x) => { if (!x && S.user) location.reload(); });
    start();
  })();
})(window);

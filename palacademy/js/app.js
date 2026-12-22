/* PAL 아카데미 — 시작 · 로그인 · 학원 등록/참여/선택 · 화면 틀 */
(function (g) {
  'use strict';
  const AC = g.AC, { $, el, mount, toast, modal, fld, busy, db, S, ROLES } = AC;
  const LS = 'palacademy:aid';
  const QS = new URLSearchParams(location.search);
  const MODE = QS.get('mode') === 'attend' ? 'attend' : ''; // ?mode=attend → PAL 출석체크(전체 화면 키오스크, v-kiosk.js)
  const KINDS = { academy: '학원', study: '공부방 · 교습소', tutor: '개인 과외', etc: '기타' };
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

  /* ---------- 로그인 전 ---------- */
  function landing() {
    mount($('#app'), el('div', { class: 'login-page' },
      el('div', { class: 'login-box' },
        el('div', { class: 'brand' }, el('span', { class: 'mark' }, 'PAL'), 'PAL 아카데미'),
        el('p', { class: 'muted' }, MODE ? 'PAL 출석체크 — 학원 입구 태블릿에서 학원 계정(학생 관리 권한)으로 로그인해 두세요.' : '학원 운영 · 반 · 시간표 · 학생 · 성적 · 문제지 · 발표 자료 · 수납'),
        el('button', { class: 'btn btn-primary wfull', onclick: login }, 'PAL 계정으로 로그인'),
        el('a', { class: 'btn btn-ghost wfull', href: '/signup?redirect=' + encodeURIComponent(location.href) }, '회원가입')),
      el('footer', { class: 'login-foot faint' }, el('a', { href: '/' }, 'PAL 홈'), ' · ', el('a', { href: '/terms' }, '이용약관'), ' · ', el('a', { href: '/privacy' }, '개인정보처리방침'))));
  }

  /* ---------- 학원 등록 · 참여 ---------- */
  async function myAcademies() {
    const m = await db().get(`palacademy/myAcademies/${S.user.uid}`); const out = [];
    for (const aid of Object.keys(m || {})) {
      try { const a = await db().get(`palacademy/academies/${aid}`); const me = await db().get(`palacademy/members/${aid}/${S.user.uid}`); if (a && me) out.push(Object.assign({ id: aid, role: me.role, perm: me.perm || null }, a)); else if (!me) await db().remove(`palacademy/myAcademies/${S.user.uid}/${aid}`); } catch (e) {}
    }
    return out;
  }
  async function createAcademy(f) {
    const aid = AC.rid(12), now = Date.now();
    await db().set(`palacademy/academies/${aid}`, { name: f.name, intro: f.intro || '', subjects: f.subjects, grades: f.grades || [], kind: f.kind, phone: f.phone || '', address: f.address || '', owner: S.user.uid, createdAt: now });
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
    const name = el('input', { type: 'text', maxlength: 60, placeholder: '예: 한빛 학원' });
    const intro = el('textarea', { maxlength: 300, rows: 3, placeholder: '예: 중·고등 내신과 수능을 함께 준비하는 소규모 학원입니다.' });
    const subj = AC.chips(AC.SUBJECTS, [], '과목'), grd = AC.chips(AC.GRADES, [], '대상');
    const kind = el('select', {}, Object.entries(KINDS).map(([k, v]) => el('option', { value: k }, v)));
    const phone = el('input', { type: 'tel', maxlength: 20, placeholder: '02-000-0000' });
    const addr = el('input', { type: 'text', maxlength: 120 });
    const code = el('input', { type: 'text', maxlength: 9, placeholder: 'ABCD-1234', style: 'text-transform:uppercase;letter-spacing:.1em' });
    const mk = el('button', { class: 'btn btn-primary', onclick: (e) => busy(e.currentTarget, async () => {
      if (name.value.trim().length < 2) { name.focus(); return toast('학원 이름을 2자 이상 입력해 주세요', 'err'); }
      if (!subj.get().length) return toast('과목을 하나 이상 골라 주세요', 'err');
      const aid = await createAcademy({ name: name.value.trim(), intro: intro.value.trim(), subjects: subj.get(), grades: grd.get(), kind: kind.value, phone: phone.value.trim(), address: addr.value.trim() });
      localStorage.setItem(LS, aid); start();
    }) }, '학원 등록');
    const jn = el('button', { class: 'btn btn-ghost', onclick: (e) => busy(e.currentTarget, async () => { const aid = await joinAcademy(code.value); localStorage.setItem(LS, aid); start(); }) }, '참여');
    mount($('#app'), el('div', { class: 'onb wrap narrow' },
      el('div', { class: 'row between', style: 'margin:18px 0' }, el('a', { class: 'brand', href: './' }, el('span', { class: 'mark' }, 'PAL'), '아카데미'), el('span', { class: 'muted' }, S.user.email || '', ' · ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); g.PalSSO && g.PalSSO.logout({ page: true, service: 'palacademy' }); } }, '로그아웃'))),
      list && list.length ? el('div', { class: 'card sec' }, el('h2', {}, '내 학원'), list.map((a) => el('button', { class: 'list-row btn-row', onclick: () => { localStorage.setItem(LS, a.id); start(); } }, el('b', { class: 'grow' }, a.name), el('span', { class: 'pill' }, ROLES[a.role] || a.role), ''))) : null,
      el('div', { class: 'card sec' }, el('h2', {}, '학원 등록'),
        fld('학원 이름', name), fld('학원 소개', intro, '수업 방식·대상·특징 등. 자동 작성할 때 참고해요.'),
        fld('과목 (여러 개 선택)', subj.node), fld('대상 (여러 개 선택)', grd.node),
        el('div', { class: 'grid g2' }, fld('형태', kind), fld('전화번호', phone)), fld('주소', addr),
        el('div', { class: 'row', style: 'margin-top:12px' }, mk)),
      el('div', { class: 'card sec' }, el('h2', {}, '초대 코드로 참여'), el('div', { class: 'row' }, code, jn))));
    if (AC.attendAdminEntry) AC.attendAdminEntry($('.onb'));
    name.focus();
  }

  /* ---------- 화면 틀 ---------- */
  const NAV = [['home', '홈'], ['folders', '폴더'], ['classes', '반'], ['timetable', '시간표 · 표'], ['students', '학생'], ['plink', 'PAL 학습 현황'], ['assign', 'PAL 과제'], ['parents', '학부모 · 출석체크'], ['leads', '상담 · 문의'], ['calendar', '학사 일정'], ['tests', '성적'], ['library', '교재 · 문제지'], ['ppt', '발표 자료'], ['design', '디자인'], ['pay', '수납'], ['staff', '직원 · 업무'], ['settings', '설정']];
  function shell(list) {
    const sel = list.length > 1 ? el('select', { class: 'ac-pick', 'aria-label': '학원 고르기', onchange: (e) => { if (e.target.value === '+') { localStorage.removeItem(LS); onboarding(list); return; } localStorage.setItem(LS, e.target.value); start(); } }, list.map((a) => el('option', { value: a.id, selected: a.id === S.aid }, a.name)), el('option', { value: '+' }, '+ 학원 추가·참여')) : null;
    mount($('#app'), el('div', { class: 'shell' },
      el('aside', { class: 'side' },
        el('a', { class: 'brand', href: '#/home' }, el('span', { class: 'mark' }, 'PAL'), el('span', {}, '아카데미')),
        el('div', { class: 'ac-name' }, sel || el('b', {}, S.academy.name), el('span', { class: 'pill' }, ROLES[S.role] || '')),
        el('nav', { class: 'nav', 'aria-label': '메뉴' }, NAV.filter((n) => !AC.ROUTE_PERM[n[0]] || AC.can(AC.ROUTE_PERM[n[0]])).map(([r, t]) => el('a', { href: '#/' + r, 'data-r': r }, t))),
        el('div', { class: 'side-foot' }, el('span', { class: 'faint' }, S.user.displayName || S.user.email), el('div', { class: 'row' }, el('a', { href: '/palmath/', class: 'faint' }, 'PAL Math'), el('a', { href: '#', class: 'faint', onclick: (e) => { e.preventDefault(); if (list.length < 2) { localStorage.removeItem(LS); onboarding(list); } else $('.ac-pick').focus(); } }, '학원 추가'), el('a', { href: '#', class: 'faint', onclick: (e) => { e.preventDefault(); g.PalSSO && g.PalSSO.logout({ page: true, service: 'palacademy' }); } }, '로그아웃')))),
      el('main', { id: 'main', class: 'main', tabindex: '-1' })));
  }

  async function start() {
    mount($('#app'), el('div', { class: 'splash' }, el('div', { class: 'spinner', 'aria-label': '불러오는 중' })));
    let list = [];
    try { list = await myAcademies(); } catch (e) { console.error(e); mount($('#app'), el('div', { class: 'wrap narrow' }, el('div', { class: 'card sec empty' }, '학원 정보를 읽지 못했어요. 데이터베이스 규칙이 아직 게시되지 않았을 수 있어요. ', el('button', { class: 'btn btn-ghost btn-sm', onclick: start }, '다시 시도')))); return; }
    if (!list.length) return onboarding(list);
    const want = QS.get('aid') || localStorage.getItem(LS); const a = list.find((x) => x.id === want) || list.find((x) => x.id === localStorage.getItem(LS)) || list[0];
    S.aid = a.id; S.role = a.role; S.perm = a.perm; S.academy = a;
    try { await AC.loadBase(); } catch (e) { console.error(e); toast('학원 데이터를 읽지 못했어요: ' + (e.message || e), 'err'); }
    if (MODE === 'attend' && AC.kiosk) return AC.kiosk(list);
    if (AC.attendInit) AC.attendInit().then(() => {}).catch(() => {}); // PALAttend 이용권 · 화면 색 · 수신 전화
    shell(list);
    if (AC.parentsBadge) AC.parentsBadge();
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

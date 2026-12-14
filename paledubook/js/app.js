/* PAL Edu Book — 시작 · 로그인 · 책장 · 책 등록 · 스캔 · 페이지 · AI 정리 · 내보내기 */
(function (g) {
  'use strict';
  const PEB = g.PEB, { $, el, mount, toast, modal, confirmBox, fld, busy, fmtDate, rid, list, arr, AREAS, AREA_VIEW, SUBJECTS, SUBJECT_AREAS, LEVELS, SUBJ_COLOR, db, U, S, K, route, go, head, tabs } = PEB;
  const SHR = () => S.space === 'shared', shelf = () => (SHR() ? '공용 책장' : '내 책장');
  const I = PEB.items;

  async function waitAuth() {
    await new Promise((res) => { if (g.palAuth) res(); else { g.addEventListener('pal-firebase-ready', res, { once: true }); setTimeout(res, 6000); } });
    await new Promise((res) => { if (g.pebDb) return res(); g.addEventListener('pebdb-ready', res, { once: true }); setTimeout(res, 4000); });
    if (!g.palAuth) return null;
    let u = await new Promise((res) => { let done = false; const t = setTimeout(() => { if (!done) { done = true; res(g.palAuth.currentUser()); } }, 4500); g.palAuth.onAuthStateChanged((x) => { if (done) return; done = true; clearTimeout(t); res(x); }); });
    if (!u) u = await new Promise((res) => { const t = setTimeout(() => res(null), 1500); g.addEventListener('pal-sso-signed-in', () => { clearTimeout(t); res(g.palAuth.currentUser()); }, { once: true }); });
    return u;
  }
  const login = () => { if (!g.PalSSO) return toast('통합 로그인을 불러오지 못했어요. 새로고침해 주세요.', 'err'); g.PalSSO.login({ popup: true, redirect: location.href, service: 'paledubook' }).then((r) => { if (r && r.user) location.reload(); }).catch(() => {}); };
  const logout = (e) => { e.preventDefault(); g.PalSSO && g.PalSSO.logout().then(() => location.reload()); };
  const brand = () => el('a', { class: 'brand', href: '#/home' }, el('span', { class: 'mark' }, 'PAL'), el('span', {}, 'Edu Book'));

  function landing() {
    mount($('#app'), el('div', { class: 'login-page' },
      el('div', { class: 'login-box' }, brand(),
        el('p', { class: 'muted' }, '교재를 등록하고 페이지를 찍으면, 책처럼 반듯하게 펴서 저장하고 단어장 · 리스닝 대본 · 리딩 지문과 문제로 정리해 드려요.'),
        el('button', { class: 'btn btn-primary wfull', onclick: login }, 'PAL 계정으로 로그인'),
        el('a', { class: 'btn btn-ghost wfull', href: '/signup?redirect=' + encodeURIComponent(location.href) }, '회원가입')),
      el('footer', { class: 'login-foot faint' }, el('a', { href: '/' }, 'PAL 홈'), ' · ', el('a', { href: '/palacademy/' }, 'PAL 아카데미'), ' · ', el('a', { href: '/terms' }, '이용약관'), ' · ', el('a', { href: '/privacy' }, '개인정보처리방침'))));
  }
  function shell() {
    mount($('#app'), el('div', { class: 'shell' },
      el('aside', { class: 'side' }, brand(),
        el('div', { class: 'ac-name' }, el('b', {}, S.user.displayName || S.user.email || '내 책장'), el('span', { class: 'pill' }, '베타')),
        el('nav', { class: 'nav', 'aria-label': '메뉴' }, [['home', '내 책장'], ['shared', '공용 책장'], ['new', '새 책 등록'], ['guide', '사용 방법']].concat(S.admin ? [['admin', '관리자']] : []).map(([r, t]) => el('a', { href: '#/' + r, 'data-r': r }, t))),
        el('div', { class: 'side-foot' }, el('span', { class: 'faint' }, S.user.email), el('div', { class: 'row' }, el('a', { href: '/palacademy/', class: 'faint' }, 'PAL 아카데미'), el('a', { href: '#', class: 'faint', onclick: logout }, '로그아웃')))),
      el('main', { id: 'main', class: 'main', tabindex: '-1' })));
  }

  /* ---------- 데이터 ---------- */
  const getBooks = async () => list(await db().get(U('books'))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const getPages = async (bid) => list(await db().get(U('pages/' + bid))).sort((a, b) => (a.ord || 0) - (b.ord || 0));
  const getItems = async (bid) => list(await db().get(U('items/' + bid))).sort((a, b) => (a.ord || 0) - (b.ord || 0));
  const touch = (bid, patch, sp) => db(sp).update(U('books/' + bid, sp), Object.assign({ updatedAt: Date.now() }, patch || {}));
  async function recount(bid, sp) { const [p, it] = await Promise.all([db(sp).get(U('pages/' + bid, sp)), db(sp).get(U('items/' + bid, sp))]); await touch(bid, { pages: Object.keys(p || {}).length, items: Object.keys(it || {}).length }, sp); }
  const metaLine = (b) => [b.subject, b.level, AREAS[b.area]].filter(Boolean);
  function coverNode(b, cls) {
    if (b.coverThumb) return el('img', { class: 'bk-cover ' + (cls || ''), src: b.coverThumb, alt: b.title + ' 표지' });
    return el('div', { class: 'bk-cover bk-blank ' + (cls || ''), style: { background: SUBJ_COLOR[b.subject] || '#5B6B7F' } }, el('b', {}, b.title), el('span', {}, metaLine(b).join(' · ')));
  }

  /* ---------- 책장 ---------- */
  route('home', async (main) => {
    mount(main, el('div', { class: 'empty' }, el('div', { class: 'spinner', style: 'margin:0 auto' })));
    const sh = SHR(); let books = await getBooks(); let cur = '', q = '';
    // 공용 책장: 지운 책은 관리자만, 숨긴 책은 관리자 · 올린 사람만 봐요
    if (sh) books = books.filter((b) => (!b.deleted || S.admin) && (!b.hidden || S.admin || b.owner === S.user.uid));
    const grid = el('div', { class: 'bk-grid' });
    const ago = (t) => { const m = Math.round((Date.now() - (t || 0)) / 60000); return m < 1 ? '방금' : m < 60 ? m + '분 전' : m < 1440 ? Math.round(m / 60) + '시간 전' : fmtDate(t); };
    const draw = () => mount(grid, books.filter((b) => (!cur || b.subject === cur) && (!q || [b.title, b.author, b.publisher, b.ownerName].join(' ').toLowerCase().includes(q))).map((b) => el('a', { class: 'bk-card' + (b.deleted || b.hidden ? ' bk-off' : ''), href: K('#/book/' + b.id) }, coverNode(b),
      el('div', { class: 'bk-info' }, el('b', { class: 'bk-title' }, b.title), el('div', { class: 'faint bk-sub' }, b.author || ''), el('div', {}, metaLine(b).map((t) => el('span', { class: 'tag' }, t)), b.deleted ? el('span', { class: 'tag c-neg' }, '지움') : null, b.hidden ? el('span', { class: 'tag' }, '숨김') : null, b.locked ? el('span', { class: 'tag' }, '잠금') : null), el('div', { class: 'faint bk-sub' }, `${b.pages || 0}쪽 · 정리 ${b.items || 0}개`),
        sh ? el('div', { class: 'faint bk-sub' }, `${b.ownerName || ''} 올림${b.updatedByName ? ` · ${b.updatedByName} ${ago(b.updatedAt)} 고침` : ''}`) : null))),
    el('button', { class: 'bk-card bk-add', type: 'button', onclick: () => go('#/new') }, el('span', { class: 'bk-plus' }, '+'), sh ? '공용 책장에 새 책' : '새 책 등록'));
    const subs = SUBJECTS.filter((s) => books.some((b) => b.subject === s));
    mount(main, head(shelf(), 'PAL Edu Book', el('button', { class: 'btn btn-primary', onclick: () => go('#/new') }, sh ? '공용 책장에 새 책' : '새 책 등록')),
      sh ? el('div', { class: 'card sec sh-info' }, el('b', {}, '모두 함께 쓰는 책장이에요. '), el('span', { class: 'muted' }, 'PAL 계정이면 누구나 책을 올리고 고칠 수 있어요. 누가 언제 무엇을 고쳤는지 책의 "기록" 탭에 남고, 언제든 이전 버전으로 되돌릴 수 있어요. 이상한 책은 "신고"해 주세요. 내 책장의 책은 "내보내기" 탭에서 공용 책장에 올릴 수 있어요.')) : books.length ? null : steps(),
      sh && books.length > 6 ? el('div', { class: 'row toolbar' }, el('input', { type: 'search', placeholder: '책 제목 · 저자 · 올린 사람 찾기', oninput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); } })) : null,
      subs.length > 1 ? tabs([['', '전체']].concat(subs.map((s) => [s, s])), '', (k) => { cur = k; draw(); }) : null, grid);
    draw();
  });
  function steps() {
    return el('div', { class: 'card sec eb-steps' }, el('h2', {}, '이렇게 써요'), el('ol', {},
      el('li', {}, el('b', {}, '책 등록 '), '— 과목(영어) · 과정(토플) · 영역(단어)을 고르고 표지 · 저자를 올려요.'),
      el('li', {}, el('b', {}, '페이지 스캔 '), '— 카메라로 찍으면 모서리를 찾아 책처럼 반듯하고 하얗게 펴서 저장해요.'),
      el('li', {}, el('b', {}, 'AI 정리 '), '— 단어장(뜻 · 예문 · 어원) · 리스닝(대본 원문 · 문제) · 리딩(지문 · 문제)으로 정리해요.'),
      el('li', {}, el('b', {}, 'PAL 아카데미로 '), '— 정리한 단어 · 지문 · 문제를 골라 문제지로 가져갈 수 있게 저장돼요 (연동 준비 중).')));
  }
  route('guide', async (main) => {
    mount(main, head('사용 방법', 'PAL Edu Book'), steps(),
      el('div', { class: 'card sec tips' }, el('h2', {}, '잘 찍는 요령'), el('ul', {},
        el('li', {}, '책을 어두운 책상 위에 펴고, 페이지 전체가 화면에 들어오게 찍어요. 파란 테두리가 페이지에 맞으면 찍기.'),
        el('li', {}, '"자동 촬영"을 켜면 테두리가 멈춰 있을 때 저절로 찍혀요. 책장을 넘기며 연달아 찍기 좋아요.'),
        el('li', {}, '펼친 두 쪽을 한 번에 찍었다면 "두 쪽 나누기"를 켜요.'),
        el('li', {}, '보정: 깔끔하게(그림자 · 누런 종이 제거) / 흑백(글자 또렷, 인쇄용) / 원본 색.'),
        el('li', {}, '모서리 자동 찾기에는 오픈소스 OpenCV.js 를 써요. 처음 열 때 한 번 내려받아요(약 10MB).'))));
  });

  /* ---------- 책 등록 · 정보 ---------- */
  route('new', async (main) => { mount(main, head(SHR() ? '공용 책장에 새 책' : '새 책 등록', 'PAL Edu Book'), SHR() ? el('p', { class: 'muted' }, '공용 책장의 책은 PAL 계정이 있는 모두가 보고 고칠 수 있어요.') : null); bookForm(main, null); });
  function bookForm(host, b) {
    b = b || {}; let coverCanvas = null; let coverThumb = b.coverThumb || '';
    const title = el('input', { type: 'text', maxlength: 120, value: b.title || '', placeholder: '예: 해커스 토플 보카' });
    const author = el('input', { type: 'text', maxlength: 120, value: b.author || '', placeholder: '예: 해커스 어학연구소' });
    const publisher = el('input', { type: 'text', maxlength: 80, value: b.publisher || '' });
    const subject = el('select', {}, SUBJECTS.map((s) => el('option', { value: s, selected: (b.subject || '영어') === s }, s)));
    const level = el('input', { type: 'text', maxlength: 40, value: b.level || '', list: 'peb-levels', placeholder: '예: TOEFL, 수능, 고1' });
    const levels = el('datalist', { id: 'peb-levels' });
    const area = el('select', {});
    const memo = el('textarea', { rows: 2, maxlength: 500, placeholder: '메모 (판 · 연도 · 반 등)' }, b.memo || '');
    const solved = el('input', { type: 'checkbox', checked: !!b.solved });
    const drawAreas = () => { const s = subject.value, cur = area.value || b.area; mount(area, (SUBJECT_AREAS[s] || Object.keys(AREAS).filter((k) => k !== 'answer')).map((k) => el('option', { value: k, selected: cur === k }, AREAS[k] + (s === '영어' && k === 'word' ? ' (단어장)' : '')))); mount(levels, (LEVELS[s] || LEVELS['']).map((v) => el('option', { value: v }))); };
    subject.addEventListener('change', drawAreas); drawAreas();
    const cov = el('div', { class: 'bk-cov-edit' });
    const aiBtn = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', hidden: true, onclick: (e) => busy(e.currentTarget, async () => {
      const data = coverCanvas ? coverCanvas.toDataURL('image/jpeg', 0.85).split(',')[1] : await PEB.getImage64('c_' + b.id);
      if (!data) return toast('표지 사진을 먼저 올려 주세요', 'warn');
      const r = await PEB.ai('cover', { file: { mime: 'image/jpeg', data } }); const c = r.cover || {};
      if (c.title) title.value = c.title; if (c.author) author.value = c.author; if (c.publisher) publisher.value = c.publisher;
      if (c.subject && SUBJECTS.includes(c.subject)) { subject.value = c.subject; drawAreas(); } if (c.level) level.value = c.level; if (c.area) area.value = c.area;
      toast('표지를 읽어 채웠어요. 확인해 주세요', 'ok');
    }) }, 'AI로 표지 읽어 채우기');
    const drawCover = () => { mount(cov, coverThumb ? el('img', { src: coverThumb, alt: '표지' }) : el('div', { class: 'bk-cov-ph' }, '표지 사진')); aiBtn.hidden = !coverThumb; };
    const shoot = (files) => PEB.scan.open({ title: '표지 찍기', single: true, files, onSave: async (pg) => { const c = await PEB.scan.toCanvas(pg); coverCanvas = PEB.scan.fit(c, 1000); coverThumb = PEB.thumbOf(c, 260); drawCover(); } });
    const pick = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: (e) => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) shoot(f); } });
    drawCover();
    const save = el('button', { class: 'btn btn-primary', type: 'button', onclick: (e) => busy(e.currentTarget, async () => {
      if (!title.value.trim()) { title.focus(); return toast('책 제목을 입력해 주세요', 'err'); }
      const now = Date.now(), bid = b.id || rid(14);
      const rec = { title: title.value.trim(), author: author.value.trim(), publisher: publisher.value.trim(), subject: subject.value, level: level.value.trim(), area: area.value, memo: memo.value.trim(), solved: solved.checked, updatedAt: now };
      if (coverCanvas) { await PEB.putImage('c_' + bid, coverCanvas, 0.85); PEB.dropImage('c_' + bid); rec.cover = true; rec.coverThumb = coverThumb; }
      if (b.id) await db().update(U('books/' + bid), rec);
      else await db().set(U('books/' + bid), Object.assign({ createdAt: now, pages: 0, items: 0, pageSeq: 0, cover: false, coverThumb: '' }, SHR() ? { owner: S.user.uid, ownerName: PEB.userName() } : {}, rec));
      toast(b.id ? '책 정보를 고쳤어요' : '책을 등록했어요. 이제 페이지를 찍어 보세요', 'ok');
      if (b.id && host.__close) host.__close(); go('#/book/' + bid);
    }) }, b.id ? '저장' : '등록');
    const form = el('div', { class: 'card sec bk-form' },
      el('div', { class: 'bk-form-g' },
        el('div', {}, cov, el('div', { class: 'row', style: 'margin-top:8px;justify-content:center' }, el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => shoot() }, '표지 찍기'), el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => pick.click() }, '사진 고르기'), pick), el('div', { class: 'center', style: 'margin-top:6px' }, aiBtn)),
        el('div', {}, fld('책 제목', title), el('div', { class: 'grid g2' }, fld('저자', author), fld('출판사', publisher)),
          el('div', { class: 'grid g3' }, fld('과목', subject), fld('과정 · 학년', level), fld('영역', area)), levels,
          fld('메모', memo, '영역은 AI 정리 방식을 정해요 — 단어: 단어장(뜻·예문·어원) / 리스닝: 대본 원문·문제 / 리딩: 지문·문제 / 문제: 문제·정답·해설'),
          el('label', { class: 'row bk-solved' }, solved, el('span', {}, el('b', {}, '좀 푼 책이에요'), el('span', { class: 'faint' }, ' — 연필 풀이 · 적어 넣은 답 · 체크 표시는 AI가 무시하고 인쇄된 내용만 정리해요. 페이지 그림의 손글씨는 "손글씨 지우기"로 지울 수 있어요.'))),
          el('div', { class: 'row', style: 'margin-top:8px' }, save))));
    host.appendChild(form);
    return form;
  }
  function editBookModal(b) {
    const host = el('div'); bookForm(host, b);
    const pr = modal('책 정보', host, [{ label: '닫기' }], { wide: true, nofocus: true }); host.__close = pr.close;
  }

  /* ---------- 세션 (Day · Passage 처럼 책을 나눠 보기) ---------- */
  // books/{bid}/sessions/{sid} = {name, ord}   pages.session · items.session = sid ('' 는 세션 없음)
  const sessList = (b) => list(b.sessions).sort((x, y) => (x.ord || 0) - (y.ord || 0));
  // 답지: 특별 세션 '@ans' 에 담아요 (답지 쪽 · 답지 내용). AI는 이 쪽을 언제나 '답지' 방식으로 읽어요
  const ANS = '@ans', ANS_S = { id: ANS, name: '답지' };
  const areasFor = (b) => (SUBJECT_AREAS[b.subject] || Object.keys(AREAS).filter((k) => k !== 'answer')).concat('answer');
  const SKEY = (bid) => 'peb:sess:' + bid;
  const sessName = (b, n) => (b.subject === '수학' ? '단원 ' : { word: 'Day ', grammar: 'Chapter ', reading: 'Passage ', listening: 'Lecture ' }[b.area] || '세션 ') + String(n).padStart(2, '0');
  async function newSession(b, name) {
    const ss = sessList(b), ord = (ss.length ? Math.max(...ss.map((x) => x.ord || 0)) : 0) + 1;
    const rec = { name: String(name || sessName(b, ord)).slice(0, 40), ord }, sid = rid(10);
    await db().set(U(`books/${b.id}/sessions/${sid}`), rec);
    b.sessions = Object.assign({}, b.sessions, { [sid]: rec });
    return Object.assign({ id: sid }, rec);
  }
  async function askSession(b) {
    const inp = el('input', { type: 'text', maxlength: 40, value: sessName(b, sessList(b).length + 1) });
    const v = await modal('새 세션', fld('세션 이름', inp, '예: Day 01, Passage 3, Unit 2 · 단어장은 Day 마다, 리딩은 지문마다 나누면 좋아요.'), [{ label: '취소' }, { label: '만들기', primary: true }]);
    if (v !== '만들기' || !inp.value.trim()) return null;
    return newSession(b, inp.value.trim());
  }

  /* ---------- 페이지 저장 (스캔 결과) ---------- */
  // pg = {blob, thumb(Blob), w, h} — 쪽 번호(ord)는 찍은 순서대로 미리 정해 두고, 올리기는 여러 쪽을 동시에 해요
  async function addPage(b, pg, info, ord, ctr) {
    const pid = rid(14), [data, thumb] = await Promise.all([PEB.blob64(pg.blob), PEB.blobUrl(pg.thumb)]);
    await PEB.putB64(pid, data, b.space);
    const rec = { ord, thumb, w: pg.w, h: pg.h, mode: (info && info.mode) || '', session: (info && info.session) || '', at: Date.now(), done: 0 };
    await db(b.space).set(U(`pages/${b.id}/${pid}`, b.space), rec);
    ctr.saved++; await db(b.space).update(U('books/' + b.id, b.space), { pageSeq: ctr.seq, pages: ctr.pages0 + ctr.saved, updatedAt: Date.now() });
    if (info && info.ai) aiq.add(b, Object.assign({ id: pid }, rec), data);
    return pid;
  }
  async function scanInto(b, files, after, sess) {
    const fresh = (await db(b.space).get(U('books/' + b.id, b.space))) || {};
    const ctr = { seq: Number(fresh.pageSeq) || 0, pages0: Number(fresh.pages) || 0, saved: 0 };
    PEB.scan.open({ title: b.title, files, session: sess || null, onNewSession: () => newSession(b),
      ai: { on: localStorage.getItem('peb:liveai') === '1', onToggle: (v) => localStorage.setItem('peb:liveai', v ? '1' : '0') },
      onSave: (pg, info) => addPage(b, pg, info, ++ctr.seq, ctr), // ++ 는 부르는 순서대로 (찍은 순서)
      onClose: (n) => { if (n) toast(aiq.busy() ? `${n}쪽을 저장했어요. AI 정리는 뒤에서 계속돼요` : `${n}쪽을 저장했어요. "AI 돌리기"로 한 번에 정리해요`, 'ok'); after && after(n); } });
  }

  /* ---------- AI 정리 (AI 돌리기 · 여러 쪽을 동시에) ---------- */
  async function extractPage(b, p, area, data0) {
    area = p.session === ANS ? 'answer' : (area || b.area || 'word');
    let data = data0 || await PEB.getImage64(p.id, b.space); if (!data) throw new Error('페이지 그림이 없어요');
    if (data.length > 3800000) { const im = await PEB.loadImage(await PEB.imageUrl(p.id, b.space)); data = PEB.scan.fit(im, 1500).toDataURL('image/jpeg', 0.8).split(',')[1]; }
    const r = await PEB.ai('extract', { area, subject: b.subject, level: b.level, title: b.title, file: { mime: 'image/jpeg', data } });
    // 수학(개념 + 문제)은 한 번 읽어서 개념 · 문제로 나눠 담아요
    const rows = area === 'math' ? arr(r.concepts).map((d) => ['concept', d]).concat(arr(r.problems).map((d) => ['problem', d]))
      : (area === 'word' ? arr(r.words) : area === 'grammar' ? arr(r.grammars) : area === 'listening' ? arr(r.listenings) : area === 'reading' ? arr(r.readings) : area === 'answer' ? arr(r.answers) : area === 'concept' ? arr(r.concepts) : arr(r.problems)).map((d) => [area, d]);
    return storeRows(b, p, area, rows, 'AI 정리');
  }
  /** AI 없이 글자 읽기 (OCR) — 쪽을 골라 읽고, 나눈 결과를 확인한 뒤 저장 */
  function ocrPages(b, pages, area) {
    if (!pages.length) return toast('읽을 쪽이 없어요', 'warn');
    if (pages.length > 20) { toast('한 번에 20쪽까지 읽어요 (앞 20쪽)', 'warn'); pages = pages.slice(0, 20); }
    const first = pages[0];
    return PEB.ocr.run({ b, pages, area: area || (first.session === ANS ? 'answer' : first.area || b.area || 'word'), areas: areasFor(b),
      save: (p, a, rows) => storeRows(b, p, a, rows, '글자 읽기', { ocr: true }) }).then(async () => { await recount(b.id, b.space); PEB.render(true); });
  }
  /** 한 쪽에서 정리한 내용 저장 (AI · 글자 읽기 공용) — rows = [[area, d]] · 같은 쪽 같은 영역의 예전 내용은 바꿔요 */
  async function storeRows(b, p, area, rows, label, extra) {
    const kinds = area === 'math' ? ['concept', 'problem'] : Array.from(new Set([area].concat(rows.map((r) => r[0]))));
    // 이 페이지에서 같은 영역으로 정리했던 것은 새 결과로 바꿔요 (잘라 둔 그림도)
    const old = list(await db(b.space).get(U('items/' + b.id, b.space))).filter((it) => it.page === p.id && kinds.includes(it.area));
    const patch = {}, figs = []; old.forEach((it) => { patch[it.id] = null; if (it.d && it.d.fig && it.d.fig.key) figs.push(it.d.fig.key); });
    const add = rows.map(([a, d], i) => [rid(14), { area: a, page: p.id, session: p.session || '', ord: (p.ord || 0) * 1000 + i, at: Date.now(), d }]);
    await cropFigs(p, add, b.space).catch((e) => console.warn('fig', e));
    add.forEach(([id, rec]) => { patch[id] = rec; });
    PEB.note(label); try { await db(b.space).update(U('items/' + b.id, b.space), patch); } finally { PEB.note(null); }
    if (figs.length) await db(b.space).update(U('blobs', b.space), Object.fromEntries(figs.map((k) => [k, null])));
    await db(b.space).update(U(`pages/${b.id}/${p.id}`, b.space), Object.assign({ done: rows.length, area }, extra || {}));
    return rows.length;
  }
  /* ---------- 수학 그림: AI가 알려 준 영역(0~1000)을 페이지에서 잘라 'f_'+iid 로 저장 ---------- */
  async function cropBox(pid, box, sp) {
    const im = await PEB.loadImage(await PEB.imageUrl(pid, sp)), W = im.naturalWidth || im.width, H = im.naturalHeight || im.height;
    const pad = 12, y0 = Math.max(0, box[0] / 1000 * H - pad), x0 = Math.max(0, box[1] / 1000 * W - pad), y1 = Math.min(H, box[2] / 1000 * H + pad), x1 = Math.min(W, box[3] / 1000 * W + pad);
    const k = Math.min(1, 1100 / Math.max(1, x1 - x0)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round((x1 - x0) * k)); c.height = Math.max(1, Math.round((y1 - y0) * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height); return c;
  }
  async function cropFigs(p, add, sp) {
    for (const [id, rec] of add) {
      const f = rec.d && rec.d.fig; if (!f || !Array.isArray(f.box)) { if (rec.d) delete rec.d.fig; continue; }
      const key = 'f_' + id; await PEB.putImage(key, await cropBox(p.id, f.box, sp), 0.9, sp); PEB.dropImage(key); rec.d.fig = { box: f.box, key };
    }
  }
  /** 그림 직접 자르기: 페이지 위에서 끌어 네모를 그려요 */
  async function figCrop(b, it) {
    const im = await PEB.loadImage(await PEB.imageUrl(it.page)).catch(() => null); if (!im) return toast('페이지 그림이 없어요', 'err');
    const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, k = Math.min(1, 1400 / W), c = el('canvas', { class: 'fc-canvas' }); c.width = Math.round(W * k); c.height = Math.round(H * k);
    const x = c.getContext('2d'); let box = (it.d.fig && it.d.fig.box) || null, st = null;
    const draw = () => { x.drawImage(im, 0, 0, c.width, c.height); if (!box) return; const [y0, x0, y1, x1] = box.map((v, i) => v / 1000 * (i % 2 ? c.width : c.height)); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, x0 / k, y0 / k, (x1 - x0) / k, (y1 - y0) / k, x0, y0, x1 - x0, y1 - y0); x.strokeStyle = '#1F6FEB'; x.lineWidth = 3; x.strokeRect(x0, y0, x1 - x0, y1 - y0); };
    const at = (e) => { const r = c.getBoundingClientRect(); return [Math.max(0, Math.min(1000, (e.clientY - r.top) / r.height * 1000)), Math.max(0, Math.min(1000, (e.clientX - r.left) / r.width * 1000))]; };
    c.addEventListener('pointerdown', (e) => { st = at(e); c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (!st) return; const q = at(e); box = [Math.min(st[0], q[0]), Math.min(st[1], q[1]), Math.max(st[0], q[0]), Math.max(st[1], q[1])].map(Math.round); draw(); });
    c.addEventListener('pointerup', () => { st = null; });
    draw();
    const v = await modal('그림 자르기', el('div', {}, el('p', { class: 'faint' }, '문제의 도형 · 그래프 · 표를 끌어서 네모로 감싸요.'), el('div', { class: 'fc-wrap' }, c)),
      [{ label: '취소' }].concat(it.d.fig ? [{ label: '그림 빼기' }] : [], [{ label: '저장', primary: true }]), { wide: true, nofocus: true });
    const key = 'f_' + it.id;
    if (v === '그림 빼기') { const d = Object.assign({}, it.d); delete d.fig; await db().update(U(''), { [`items/${b.id}/${it.id}/d`]: d, [`blobs/${key}`]: null }); PEB.dropImage(key); toast('그림을 뺐어요', 'ok'); return PEB.render(true); }
    if (v !== '저장') return;
    if (!box || box[2] - box[0] < 15 || box[3] - box[1] < 15) return toast('그림 영역을 끌어서 그려 주세요', 'warn');
    await PEB.putImage(key, await cropBox(it.page, box), 0.9); PEB.dropImage(key);
    await db().update(U(`items/${b.id}/${it.id}/d`), { fig: { box, key } }); toast('그림을 넣었어요', 'ok'); PEB.render(true);
  }
  async function pool(arr0, n, fn, stopped) {
    let i = 0; await Promise.all(Array.from({ length: Math.min(n, arr0.length) }, async () => { while (i < arr0.length && !stopped()) { const k = i++; await fn(arr0[k], k); } }));
  }
  const PAR = 6; // 동시에 보내는 쪽 수

  /* 찍으면서 AI 정리 — 저장된 쪽을 뒤에서 차례로(동시에 PAR 쪽) 정리하고 오른쪽 아래에 진행을 보여 줘요 */
  const aiq = (() => {
    const Q = [], st = { run: 0, ok: 0, fail: 0, total: 0, items: 0, books: new Set() }; let chip = null;
    const draw = () => {
      if (!chip) { chip = el('div', { class: 'aiq-chip', role: 'status' }); document.body.appendChild(chip); }
      const left = Q.length + st.run;
      if (!st.total) { chip.hidden = true; return; }
      chip.hidden = false; chip.classList.toggle('done', !left);
      chip.textContent = left ? `AI 정리 중 ${st.ok + st.fail}/${st.total}쪽 · ${st.items}개` : `AI 정리 끝 · ${st.ok}쪽 ${st.items}개${st.fail ? ` · 실패 ${st.fail}` : ''}`;
      if (left) clearTimeout(st.t);
      if (!left) { clearTimeout(st.t); st.t = setTimeout(finish, 2500); } // 찍는 중이면 다음 쪽이 곧 들어와요
    };
    const finish = () => {
      if (Q.length || st.run || !st.total) return;
      { const bs = Array.from(st.books); st.total = st.ok = st.fail = st.items = 0; st.books.clear(); setTimeout(() => { if (!st.total) chip.hidden = true; }, 4000); Promise.all(bs.map((b) => recount(b.id, b.space))).then(() => { if (!document.querySelector('.m-wrap,.sc-root') && /^#\/s?(book|page)\//.test(location.hash)) PEB.render(true); }); }
    };
    let rt = 0; // 쪽이 끝날 때마다 책 화면을 살짝 늦춰 새로 그려요 (창이 열려 있으면 건너뛰어요)
    const refresh = () => { clearTimeout(rt); rt = setTimeout(() => { if (!document.querySelector('.m-wrap,.sc-root') && /^#\/s?book\//.test(location.hash)) PEB.render(true); }, 1200); };
    const pump = () => {
      while (st.run < PAR && Q.length) {
        const j = Q.shift(); st.run++;
        extractPage(j.b, j.p, j.b.area, j.data).then((n) => { st.ok++; st.items += n; }, (e) => { st.fail++; toast(`${j.p.ord}쪽 AI 정리: ${e.message}`, 'err'); if (/한도|키가|API 키|꺼 두/.test(e.message)) { st.fail += Q.length; Q.length = 0; } })
          .then(() => { st.run--; draw(); pump(); refresh(); });
      }
      draw();
    };
    return { add: (b, p, data) => { Q.push({ b, p, data }); st.total++; st.books.add(b); pump(); }, busy: () => !!(Q.length || st.run) };
  })();
  function runAI(b, pages, label) {
    if (!pages.length) return toast('찍은 페이지가 없어요', 'warn');
    const ansOnly = pages.length && pages.every((p) => p.session === ANS);
    const areaSel = el('select', {}, areasFor(b).map((k) => el('option', { value: k, selected: ansOnly ? k === 'answer' : b.area === k }, AREAS[k])));
    const redo = el('input', { type: 'checkbox' });
    const info = el('p', { class: 'muted' }), bar = el('div', { class: 'prog' }, el('div', { class: 'prog-bar', style: { width: '0%' } })), log = el('div', { class: 'ai-log' });
    const todo = () => pages.filter((p) => redo.checked || !p.done);
    const upd = () => { info.textContent = `${label} · ${todo().length}쪽을 정리해요 (한 번에 ${PAR}쪽씩 동시에)`; }; redo.addEventListener('change', upd); upd();
    let stop = false, running = false, ran = false;
    const go1 = el('button', { class: 'btn btn-primary', type: 'button', onclick: async () => {
      if (running) { stop = true; go1.textContent = '멈추는 중…'; return; }
      const list1 = todo(); if (!list1.length) return toast('정리할 쪽이 없어요. "이미 정리한 쪽도 다시"를 켜 보세요', 'warn');
      running = true; ran = true; stop = false; go1.textContent = '멈추기'; go1.classList.replace('btn-primary', 'btn-danger'); areaSel.disabled = redo.disabled = true;
      let ok = 0, fail = 0, items = 0; const t0 = Date.now(); mount(log);
      const prog = () => { bar.firstChild.style.width = Math.round(((ok + fail) / list1.length) * 100) + '%'; info.textContent = `${ok + fail} / ${list1.length}쪽 · 정리 ${items}개${fail ? ` · 실패 ${fail}` : ''} · ${Math.round((Date.now() - t0) / 1000)}초`; };
      prog();
      await pool(list1, PAR, async (p) => {
        const row = el('div', { class: 'ai-row' }, el('b', {}, p.ord + '쪽'), el('span', { class: 'faint' }, '정리하는 중…')); log.prepend(row);
        try { const n = await extractPage(b, p, areaSel.value); p.done = n; ok++; items += n; row.lastChild.textContent = `${n}개`; row.lastChild.className = 'c-pos'; }
        catch (e) { fail++; row.lastChild.textContent = e.message; row.lastChild.className = 'c-neg'; if (/한도|limit|키가|API 키|꺼 두/i.test(e.message)) stop = true; }
        prog();
      }, () => stop);
      await recount(b.id);
      running = false; go1.textContent = '다시 돌리기'; go1.classList.replace('btn-danger', 'btn-primary'); areaSel.disabled = redo.disabled = false;
      toast(`${ok}쪽 · ${items}개를 정리했어요${fail ? ` (실패 ${fail}쪽)` : ''}`, ok ? 'ok' : 'warn');
    } }, 'AI 돌리기');
    modal('AI 돌리기', el('div', {}, el('div', { class: 'grid g2' }, fld('정리 방식 (영역)', areaSel), el('label', { class: 'row', style: 'margin-top:22px;gap:6px' }, redo, '이미 정리한 쪽도 다시')), info, el('div', { class: 'row' }, go1), bar, log),
      [{ label: '닫기' }], { wide: true, sticky: true, nofocus: true }).then(() => { stop = true; if (ran) PEB.render(); });
  }

  /* ---------- AI 수정 (정리한 내용을 말로 고치기) ---------- */
  const PRESETS = {
    word: ['뜻을 핵심만 2개 이하로 짧게', '빈 어원을 채워 줘 (확실한 것만)', '예문을 토플 수준의 자연스러운 문장으로, 해석도', '유의어를 3개씩 채워 줘', '빈 발음기호 채우기', '품사 표기를 n. v. adj. adv. 로 통일'],
    grammar: ['설명을 중학생도 알기 쉽게 다시 써 줘', '예문마다 해석 채우기', '문제 해설을 문법 근거와 함께 자세히', '헷갈리기 쉬운 점(tips)을 2개씩 추가', '비슷한 연습문제 3개 더 만들기'],
    reading: ['빈 해석을 채워 줘', '문제 해설을 근거 문장과 함께 자세히', '주요 어휘를 10개 뽑고 어원도', '빠진 정답을 지문 근거로 채워 줘'],
    listening: ['빈 해석을 채워 줘', '문제 해설을 대본 근거와 함께 자세히', '주요 어휘를 10개 뽑고 어원도', '화자 표시를 Professor/Student 로 통일'],
    problem: ['빠진 정답 · 해설 채우기', '단계별 풀이(steps) 채우기', '수식 오류 고치기 (KaTeX 로 안 그려지는 LaTeX)', '수식을 LaTeX 로 정리', '유형(type) 채우기', '난이도 다시 매기기', '비슷한 유사 문제 2개씩 만들기 (숫자만 바꿔서, 정답 · 풀이 포함)'],
    concept: ['설명을 더 쉽게, 줄마다 핵심만', '꼭 외울 공식 빠진 것 채우기', '예제마다 풀이를 단계별로', '주의할 점(tips) 2개씩 추가', '수식 오류 고치기 (KaTeX 로 안 그려지는 LaTeX)', '공식 증명을 설명에 짧게 추가'],
  };
  const BATCH = { word: 30, grammar: 4, reading: 4, listening: 4, problem: 12, concept: 6, answer: 4 };
  function reviseAI(b, its, area, preset) {
    its = its.filter((it) => it.area === area); if (!its.length) return toast('고칠 내용이 없어요', 'warn');
    const ins = el('textarea', { rows: 3, maxlength: 1500, placeholder: '예: 뜻을 짧게 줄이고, 어원이 빈 단어는 채워 줘' }, preset || '');
    const chips = el('div', { class: 'row', style: 'gap:6px;margin-bottom:8px' }, (PRESETS[area] || []).map((t) => el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: () => { ins.value = ins.value ? ins.value + ', ' + t : t; ins.focus(); } }, t)));
    const info = el('p', { class: 'muted' }, `${AREAS[area]} ${its.length}개를 고쳐요${its.length > BATCH[area] ? ` (${BATCH[area]}개씩 나눠 동시에)` : ''}. 지시와 관계없는 칸은 그대로 둬요.`);
    let undo = null; const res = el('div');
    return modal('AI 수정', el('div', {}, info, chips, fld('어떻게 고칠까요?', ins), res), [{ label: '닫기' }, { label: 'AI로 고치기', primary: true, onclick: async () => {
      if (!ins.value.trim()) { ins.focus(); toast('어떻게 고칠지 적어 주세요', 'err'); return false; }
      const groups = []; for (let i = 0; i < its.length; i += BATCH[area]) groups.push(its.slice(i, i + BATCH[area]));
      const byId = new Map(its.map((it) => [it.id, it])); const patch = {}, before = {}; let ch = 0, add = 0, del = 0, fail = 0;
      mount(res, el('p', { class: 'faint' }, `고치는 중… (${groups.length}묶음)`));
      await pool(groups, 3, async (gr, gi) => {
        try {
          const noFig = (d) => { const o = Object.assign({}, d || {}); delete o.fig; return o; }; // 그림은 AI가 못 고쳐요 — 그대로 둬요
          const r = await PEB.ai('revise', { area, subject: b.subject, level: b.level, title: b.title, instruction: ins.value.trim(), items: gr.map((it) => ({ id: it.id, d: noFig(it.d) })) });
          arr(r.items).forEach((x) => {
            if (x.id && byId.has(x.id)) { const it = byId.get(x.id); before[x.id] = it; const d = Object.assign({}, it.d, noFig(x.d)); patch[x.id + '/d'] = d; it.d = d; ch++; }
            else if (!x.id) { const nid = rid(14), last = gr[gr.length - 1]; before[nid] = null; patch[nid] = { area, page: last.page || '', session: last.session || '', ord: (last.ord || 0) + 0.5 + add, at: Date.now(), d: noFig(x.d) }; add++; }
          });
          arr(r.remove).forEach((id) => { if (byId.has(id)) { before[id] = byId.get(id); patch[id] = null; del++; } });
        } catch (e) { fail++; toast(e.message, 'err'); }
      }, () => false);
      if (Object.keys(patch).length) { PEB.note('AI 수정: ' + ins.value.trim().slice(0, 60)); try { await db().update(U('items/' + b.id), patch); } finally { PEB.note(null); } }
      if (add || del) await recount(b.id);
      undo = before;
      mount(res, el('div', { class: 'card', style: 'margin-top:8px' }, el('b', {}, `고침 ${ch} · 추가 ${add} · 지움 ${del}${fail ? ` · 실패 ${fail}묶음` : ''}`),
        Object.keys(undo).length ? el('button', { class: 'btn btn-ghost btn-sm', style: 'margin-left:10px', type: 'button', onclick: async (e) => busy(e.currentTarget, async () => {
          const back = {}; Object.keys(undo).forEach((id) => { const o = undo[id]; back[id] = o ? { area: o.area, page: o.page || '', session: o.session || '', ord: o.ord || 0, at: o.at || Date.now(), d: o.d } : null; });
          await db().update(U('items/' + b.id), back); await recount(b.id); undo = {}; mount(res, el('p', { class: 'c-pos' }, '되돌렸어요.'));
        }) }, '되돌리기') : null));
      return false;
    } }], { wide: true }).then(() => PEB.render());
  }

  /* ---------- 책 화면 ---------- */
  route('book', async (main, [bid, tab0]) => {
    // 스캐너를 바로 열 수 있게 모서리 찾기(OpenCV.js)를 미리 받아 둬요 (한 번만, 브라우저가 한가할 때)
    if (!document.querySelector('link[data-cvpf]')) document.head.appendChild(el('link', { rel: 'prefetch', href: '/paledubook/vendor/opencv/opencv.js', as: 'script', 'data-cvpf': '1' }));
    const b0 = await db().get(U('books/' + bid)); if (!b0 || (b0.deleted && !S.admin)) return mount(main, el('div', { class: 'card empty' }, b0 ? '지운 책이에요. ' : '책을 찾지 못했어요. ', el('a', { href: K('#/home') }, '책장으로')));
    const b = Object.assign({ id: bid, space: S.space }, b0);
    const [pages, items] = await Promise.all([getPages(bid), getItems(bid)]);
    let tab = tab0 || (items.length ? 'content' : 'pages');
    let ss = sessList(b), cur = localStorage.getItem(SKEY(bid)) || ''; if (cur && cur !== ANS && !ss.some((x) => x.id === cur)) cur = '';
    const curSess = () => (cur === ANS ? ANS_S : ss.find((x) => x.id === cur) || null);
    const inSess = (x) => !cur || (x.session || '') === cur;
    const scanSess = () => curSess() || (ss.length ? ss[ss.length - 1] : null);
    const scanAns = () => { cur = ANS; localStorage.setItem(SKEY(bid), ANS); scanInto(b, null, () => go('#/book/' + bid + '/pages'), ANS_S); };
    const pick = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) scanInto(b, f, () => go('#/book/' + bid + '/pages'), scanSess()); } });
    const body = el('div'), sbar = el('div', { class: 'ss-bar' }), aiBtn = el('button', { class: 'btn btn-primary', onclick: () => runAI(b, pages.filter(inSess), curSess() ? curSess().name : '책 전체') });
    const top = el('div', { class: 'bk-head' }, coverNode(b, 'sm'),
      el('div', { class: 'grow' }, el('div', { class: 'kicker' }, el('a', { href: K('#/home') }, shelf()), ' / ', b.subject || ''), el('h1', {}, b.title),
        el('div', { class: 'muted' }, [b.author, b.publisher].filter(Boolean).join(' · ')), el('div', { style: 'margin-top:4px' }, metaLine(b).map((t) => el('span', { class: 'tag', style: 'margin-right:4px' }, t)), b.solved ? el('span', { class: 'tag', style: 'margin-right:4px' }, '푼 책') : null, el('span', { class: 'faint' }, ` ${pages.length}쪽 · 정리 ${items.length}개`))),
      el('div', { class: 'row bk-acts' }, el('button', { class: 'btn btn-ghost', onclick: () => scanInto(b, null, () => go('#/book/' + bid + '/pages'), scanSess()) }, '페이지 스캔'), el('button', { class: 'btn btn-ghost', onclick: () => pick.click() }, '사진 올리기'), pick, el('button', { class: 'btn btn-ghost', title: '정답과 해설 페이지를 찍어 문제에 정답을 채워요', onclick: scanAns }, '답지 등록'), aiBtn,
        el('button', { class: 'btn btn-ghost', title: 'AI 없이 브라우저에서 글자를 읽어 정리해요 (무료)', onclick: () => { const P = pages.filter(inSess); const todo = P.filter((p) => !p.done); ocrPages(b, todo.length ? todo : P); } }, '글자 읽기'), el('button', { class: 'btn btn-ghost', onclick: () => editBookModal(b) }, '책 정보'),
        SHR() ? el('button', { class: 'btn btn-ghost', title: '이 책을 내 책장으로 복사해요', onclick: (e) => busy(e.currentTarget, () => copyBook(b, 'mine')) }, '내 책장으로 복사') : null,
        SHR() ? el('button', { class: 'btn btn-ghost c-neg', title: '저작권 · 부적절한 내용 등을 관리자에게 알려요', onclick: () => reportBook(b) }, '신고') : null));
    const T = [['content', '정리한 내용'], ['pages', '페이지']].concat(SHR() ? [['history', '기록']] : [], [['export', '내보내기 · PAL 아카데미']]);
    const banner = SHR() ? el('div', { class: 'sh-banner faint' }, `${b.ownerName || '누군가'} 님이 올린 공용 책이에요`, b.updatedByName ? ` · 마지막 수정 ${b.updatedByName} (${fmtDate(b.updatedAt)})` : '',
      b.locked ? el('b', { class: 'c-neg' }, ' · 관리자가 잠근 책이라 관리자만 고칠 수 있어요') : '', b.hidden ? el('b', {}, ' · 숨긴 책') : '', b.deleted ? el('b', { class: 'c-neg' }, ' · 지운 책 (관리자만 보여요)') : '') : null;
    const drawSbar = () => {
      const n = (sid) => items.filter((it) => (it.session || '') === sid).length, pn = (sid) => pages.filter((p) => (p.session || '') === sid).length;
      const chip = (sid, name, sub) => el('button', { class: 'ss-chip' + (cur === sid ? ' on' : ''), type: 'button', onclick: () => { cur = sid; localStorage.setItem(SKEY(bid), sid); drawSbar(); draw(); } }, el('b', {}, name), el('span', {}, sub));
      const loose = pages.filter((p) => !p.session).length + items.filter((it) => !it.session).length;
      const hasAns = pn(ANS) || n(ANS) || cur === ANS;
      mount(sbar, chip('', '전체', `${pages.length}쪽 · ${items.length}`), ss.map((x) => chip(x.id, x.name, `${pn(x.id)}쪽 · ${n(x.id)}`)), hasAns ? Object.assign(chip(ANS, '답지', `${pn(ANS)}쪽 · ${n(ANS)}`), { className: 'ss-chip ans' + (cur === ANS ? ' on' : '') }) : null,
        el('button', { class: 'ss-chip add', type: 'button', onclick: async () => { const s2 = await askSession(b); if (s2) { ss = sessList(b); cur = s2.id; localStorage.setItem(SKEY(bid), cur); drawSbar(); draw(); } } }, '+ 세션'),
        ss.length || loose ? el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: () => manageSessions(b, items, pages) }, '세션 관리') : null);
      const todo = pages.filter(inSess).filter((p) => !p.done).length;
      aiBtn.textContent = todo ? `AI 돌리기 (${todo}쪽)` : 'AI 돌리기';
    };
    mount(main, top, banner, sbar, tabs(T, tab, (k) => { tab = k; history.replaceState(null, '', K('#/book/' + bid + '/' + k)); draw(); }), body);
    function draw() {
      const P = pages.filter(inSess), IT = items.filter(inSess), S1 = curSess();
      if (tab === 'pages') pagesTab(body, b, P, ss, S1); else if (tab === 'export') exportTab(body, b, items); else if (tab === 'history' && SHR()) historyTab(body, b); else contentTab(body, b, IT, P, S1);
    }
    drawSbar(); draw();
  });

  function manageSessions(b, items, pages) {
    const ss = sessList(b); const units = Array.from(new Set(items.map((it) => ((it.d || {}).unit || '').trim()).filter(Boolean)));
    const rows = ss.map((x) => { const inp = el('input', { type: 'text', maxlength: 40, value: x.name }); return { x, inp, node: el('div', { class: 'row', style: 'margin-bottom:6px' }, inp,
      el('button', { class: 'btn btn-danger btn-xs', type: 'button', onclick: async () => { if (!(await confirmBox('세션 지우기', `"${x.name}" 세션을 지울까요? 페이지와 내용은 지우지 않고 "세션 없음"으로 옮겨요.`, '지우기', true))) return; const patch = { [`books/${b.id}/sessions/${x.id}`]: null }; pages.filter((p) => p.session === x.id).forEach((p) => { patch[`pages/${b.id}/${p.id}/session`] = ''; }); items.filter((it) => it.session === x.id).forEach((it) => { patch[`items/${b.id}/${it.id}/session`] = ''; }); await db().update(U(''), patch); toast('지웠어요', 'ok'); m.close(); PEB.render(); } }, '지우기')) }; });
    const auto = units.length > 1 ? el('div', { class: 'card', style: 'margin-top:10px' }, el('b', {}, 'Day · Unit 으로 자동 나누기'), el('p', { class: 'faint', style: 'margin:4px 0 8px' }, `AI가 읽은 Day·Unit 표시(${units.slice(0, 6).join(', ')}${units.length > 6 ? ' …' : ''})대로 세션을 만들고 내용을 나눠 담아요.`),
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: (e) => busy(e.currentTarget, async () => {
        const byName = new Map(sessList(b).map((x) => [x.name.trim().toLowerCase(), x.id])); const patch = {};
        for (const u of units) if (!byName.has(u.toLowerCase())) { const s2 = await newSession(b, u); byName.set(u.toLowerCase(), s2.id); }
        const votes = {};
        items.forEach((it) => { const u = ((it.d || {}).unit || '').trim(); if (!u) return; const sid = byName.get(u.toLowerCase()); patch[`items/${b.id}/${it.id}/session`] = sid; if (it.page) { votes[it.page] = votes[it.page] || {}; votes[it.page][sid] = (votes[it.page][sid] || 0) + 1; } });
        Object.keys(votes).forEach((pid) => { const best = Object.entries(votes[pid]).sort((x, y) => y[1] - x[1])[0][0]; patch[`pages/${b.id}/${pid}/session`] = best; });
        await db().update(U(''), patch); toast(`${units.length}개 세션으로 나눴어요`, 'ok'); m.close(); PEB.render();
      }) }, '자동으로 나누기')) : null;
    const m = modal('세션 관리', el('div', {}, rows.length ? el('div', {}, el('h4', {}, '이름 바꾸기 · 지우기'), rows.map((r) => r.node)) : el('p', { class: 'faint' }, '아직 세션이 없어요.'), auto,
      el('p', { class: 'faint', style: 'margin-top:10px;font-size:.82rem' }, '페이지를 다른 세션으로 옮기려면 "페이지" 탭에서 쪽을 골라 옮겨요.')),
    [{ label: '닫기' }, { label: '이름 저장', primary: true, onclick: async () => { const patch = {}; rows.forEach((r) => { const v = r.inp.value.trim(); if (v && v !== r.x.name) patch[`sessions/${r.x.id}/name`] = v.slice(0, 40); }); if (Object.keys(patch).length) { await db().update(U('books/' + b.id), patch); toast('저장했어요', 'ok'); PEB.render(); } } }], { nofocus: true });
  }

  function pagesTab(host, b, pages, ss, S1) {
    if (!pages.length) return mount(host, el('div', { class: 'card empty' }, el('p', {}, S1 ? `"${S1.name}" 세션에 찍은 페이지가 없어요.` : '아직 찍은 페이지가 없어요.'), el('button', { class: 'btn btn-primary', onclick: () => scanInto(b, null, () => PEB.render(), S1 || (ss.length ? ss[ss.length - 1] : null)) }, '페이지 스캔 시작')));
    const sel = new Set(); const grid = el('div', { class: 'pg-grid' });
    const selBar = el('div', { class: 'row toolbar ss-sel', hidden: true });
    const sname = (sid) => (ss.find((x) => x.id === sid) || {}).name || '';
    const drawSel = () => {
      selBar.hidden = !sel.size; if (!sel.size) return;
      const to = el('select', { style: 'width:auto' }, el('option', { value: '' }, '세션 없음'), ss.map((x) => el('option', { value: x.id }, x.name)), el('option', { value: '+' }, '+ 새 세션…'));
      mount(selBar, el('b', {}, `${sel.size}쪽 고름`), el('span', { class: 'faint' }, '→'), to,
        el('button', { class: 'btn btn-primary btn-sm', onclick: (e) => busy(e.currentTarget, async () => {
          let sid = to.value; if (sid === '+') { const s2 = await askSession(b); if (!s2) return; sid = s2.id; }
          const patch = {}; const its = list(await db().get(U('items/' + b.id)));
          sel.forEach((pid) => { patch[`pages/${b.id}/${pid}/session`] = sid; its.filter((it) => it.page === pid).forEach((it) => { patch[`items/${b.id}/${it.id}/session`] = sid; }); });
          await db().update(U(''), patch); toast('옮겼어요', 'ok'); PEB.render();
        }) }, '세션으로 옮기기'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => runAI(b, pages.filter((p) => sel.has(p.id)), `고른 ${sel.size}쪽`) }, 'AI 돌리기'),
        el('button', { class: 'btn btn-ghost btn-sm', title: 'AI 없이 글자 읽기', onclick: () => ocrPages(b, pages.filter((p) => sel.has(p.id))) }, '글자 읽기'),
        el('button', { class: 'btn btn-ghost btn-sm', title: '연필 풀이 · 답 · 표시를 AI로 지워요 (원본은 남아요)', onclick: () => cleanPages(b, pages.filter((p) => sel.has(p.id))) }, '손글씨 지우기'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { sel.clear(); draw(); } }, '고르기 취소'));
    };
    const draw = () => { mount(grid, pages.map((p) => el('div', { class: 'pg-card' + (sel.has(p.id) ? ' sel' : '') },
      el('label', { class: 'pg-check', title: '고르기' }, el('input', { type: 'checkbox', checked: sel.has(p.id), onchange: (e) => { if (e.target.checked) sel.add(p.id); else sel.delete(p.id); draw(); } })),
      el('a', { href: K(`#/page/${b.id}/${p.id}`) }, el('img', { src: p.thumb, alt: p.ord + '쪽', loading: 'lazy' })),
      el('div', { class: 'row between' }, el('b', {}, p.ord + '쪽'), el('span', { class: 'row', style: 'gap:4px' }, p.cleaned || p.erased ? el('span', { class: 'pill', title: '손글씨를 지웠어요' }, '✎ 지움') : null, p.done ? el('span', { class: 'pill live' }, `${AREAS[p.area] || ''} ${p.done}`) : el('span', { class: 'pill' }, '정리 전'))),
      !S1 && p.session ? el('span', { class: 'faint', style: 'font-size:.75rem' }, sname(p.session)) : null))); drawSel(); };
    const todo = pages.filter((p) => !p.done).length;
    mount(host, el('div', { class: 'row between toolbar' }, el('span', { class: 'muted' }, `${S1 ? S1.name + ' · ' : ''}${pages.length}쪽 · 정리 안 한 쪽 ${todo}`),
      el('div', { class: 'row' }, b.solved && pages.some((p) => !p.cleaned) ? el('button', { class: 'btn btn-ghost btn-sm', title: '푼 책: 손글씨를 아직 안 지운 쪽을 모두 AI로 지워요', onclick: () => cleanPages(b, pages.filter((p) => !p.cleaned)) }, `손글씨 지우기 (${pages.filter((p) => !p.cleaned).length}쪽)`) : null,
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { if (sel.size === pages.length) sel.clear(); else pages.forEach((p) => sel.add(p.id)); draw(); } }, '모두 고르기'))), selBar, grid);
    draw();
  }

  function contentTab(host, b, items, pages, S1) {
    if (!items.length) return mount(host, el('div', { class: 'card empty' }, el('p', {}, (S1 ? `"${S1.name}" 세션에 ` : '') + '아직 정리한 내용이 없어요. 페이지를 찍은 뒤 "AI 돌리기"를 누르거나 직접 추가해요.'),
      el('div', { class: 'row', style: 'justify-content:center' }, pages.length ? el('button', { class: 'btn btn-primary', onclick: () => runAI(b, pages, S1 ? S1.name : '책 전체') }, 'AI 돌리기') : null, el('button', { class: 'btn btn-ghost', onclick: () => addManual(b, b.area || 'word', '', S1) }, '직접 추가'))));
    const order = ['concept'].concat(Object.keys(AREAS).filter((a) => a !== 'concept')); // 개념이 문제보다 먼저
    const areas = order.filter((a) => items.some((it) => it.area === a));
    const AK = 'peb:area:' + b.id, last = sessionStorage.getItem(AK); // 고친 뒤 다시 그려도 보던 탭 그대로
    let cur = areas.includes(last) ? last : areas.includes(b.area) ? b.area : areas[0];
    const inner = el('div'), tabBox = el('div'), F = { unit: '' }; // F: 수학 필터 (개념 → 같은 단원 문제로 넘어갈 때)
    const nav = (a, unit) => { cur = a; F.unit = unit || ''; drawTabs(); draw(); inner.scrollIntoView({ block: 'start' }); };
    const drawTabs = () => mount(tabBox, areas.length > 1 ? tabs(areas.map((a) => [a, AREA_VIEW[a] + ' ' + items.filter((it) => it.area === a).length]), cur, (k) => { cur = k; F.unit = ''; draw(); }) : null);
    const draw = () => { sessionStorage.setItem(AK, cur); const its = items.filter((it) => it.area === cur); if (cur === 'word') wordsView(inner, b, its, S1); else if (cur === 'problem' || cur === 'concept') mathView(inner, b, its, cur, S1, { F, nav, all: items }); else blocksView(inner, b, its, cur, S1); };
    mount(host, tabBox, inner); drawTabs(); draw();
  }
  function itemTools(b, it) {
    return el('span', { class: 'row eb-tools' },
      el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: () => reviseAI(b, [it], it.area) }, 'AI 수정'),
      SHR() ? el('button', { class: 'btn btn-ghost btn-xs', type: 'button', title: '누가 언제 고쳤는지 보고 이전 버전으로 되돌려요', onclick: () => itemVersions(b, it) }, '기록') : null,
      el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: async () => { const d = await I.editItem(it.area, it.d); if (!d) return; await db().update(U(`items/${b.id}/${it.id}`), { d }); toast('고쳤어요', 'ok'); PEB.render(true); } }, '고치기'),
      (it.area === 'problem' || it.area === 'concept') && it.page ? el('button', { class: 'btn btn-ghost btn-xs', type: 'button', title: '페이지에서 도형 · 그래프를 잘라 넣어요', onclick: () => figCrop(b, it) }, it.d && it.d.fig ? '그림 ✓' : '그림') : null,
      el('button', { class: 'btn btn-danger btn-xs', type: 'button', onclick: async () => { if (!(await confirmBox('지우기', '이 내용을 지울까요?', '지우기', true))) return; await db().remove(U(`items/${b.id}/${it.id}`)); if (it.d && it.d.fig && it.d.fig.key) await db().remove(U('blobs/' + it.d.fig.key)); if (it.page) { const p = await db().get(U(`pages/${b.id}/${it.page}`)); if (p) await db().update(U(`pages/${b.id}/${it.page}`), { done: Math.max(0, (p.done || 1) - 1) }); } await recount(b.id); PEB.render(); } }, '지우기'));
  }
  async function addManual(b, area, pid, S1) {
    const d = await I.editItem(area, null); if (!d) return;
    let ord = Date.now() % 1e9, session = S1 ? S1.id : '';
    if (pid) { const p = await db().get(U(`pages/${b.id}/${pid}`)); session = p.session || ''; ord = (p.ord || 0) * 1000 + 900 + Math.floor(Math.random() * 99); await db().update(U(`pages/${b.id}/${pid}`), { done: (p.done || 0) + 1, area: p.area || area }); }
    await db().set(U(`items/${b.id}/${rid(14)}`), { area, page: pid || '', session, ord, at: Date.now(), d }); await recount(b.id); toast('추가했어요', 'ok'); PEB.render();
  }

  function wordsView(host, b, words, S1) {
    let q = '', unit = '', hide = '';
    const units = Array.from(new Set(words.map((w) => (w.d || {}).unit).filter(Boolean)));
    const search = el('input', { type: 'search', placeholder: '단어 · 뜻 · 어원 찾기', oninput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); } });
    const unitSel = units.length > 1 ? el('select', { onchange: (e) => { unit = e.target.value; draw(); } }, el('option', { value: '' }, '전체 Day · Unit'), units.map((u) => el('option', { value: u }, u))) : null;
    const hideSel = el('select', { onchange: (e) => { hide = e.target.value; draw(); }, title: '가리고 외우기' }, el('option', { value: '' }, '모두 보기'), el('option', { value: 'm' }, '뜻 가리기'), el('option', { value: 'w' }, '단어 가리기'));
    const listBox = el('div', { class: 'eb-words' }), cnt = el('span', { class: 'faint' });
    const shown = () => words.filter((w) => { const d = w.d || {}; if (unit && d.unit !== unit) return false; if (!q) return true; return [d.word, d.meaning, d.etym, d.example].join(' ').toLowerCase().includes(q); });
    const draw = () => { const s = shown(); cnt.textContent = `${s.length}단어`; mount(listBox, s.map((it) => I.wordRow(it, { hide, tools: itemTools(b, it) }))); };
    mount(host, el('div', { class: 'row toolbar' }, search, unitSel, hideSel, cnt, el('span', { class: 'grow' }),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => reviseAI(b, shown(), 'word') }, 'AI 수정'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => I.flashcards(shown()) }, '암기 카드'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printWords(b, shown(), true, S1) }, '단어 시험지'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addManual(b, 'word', '', S1) }, '+ 단어')), listBox);
    draw();
  }
  function blocksView(host, b, its, area, S1) {
    if (area === 'answer') return mount(host, el('div', { class: 'card sec eb-anshelp' }, el('b', {}, '답 맞추기'), el('span', { class: 'faint' }, ' — 답지의 정답 · 해설을 같은 번호의 문제에 채워 넣어요. 답지 구분(단원 · 쪽)마다 어느 세션의 문제인지 골라요.'), el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'btn btn-primary btn-sm', onclick: () => applyAnswers(b) }, '답 맞추기'))),
      el('div', { class: 'row toolbar' }, el('span', { class: 'faint' }, `답지 ${its.length}개 · ${its.reduce((a, it) => a + arr((it.d || {}).list).length, 0)}문항`), el('span', { class: 'grow' }),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => reviseAI(b, its, area) }, 'AI 수정'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addManual(b, area, '', S1) }, '+ 직접 추가')),
      its.map((it) => I.blockCard(it, { tools: itemTools(b, it) })));
    mount(host, el('div', { class: 'row toolbar' }, el('span', { class: 'faint' }, `${S1 ? S1.name + ' · ' : ''}${its.length}개`), el('span', { class: 'grow' }),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => reviseAI(b, its, area) }, 'AI 수정'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printBlocks(b, its, area, false, S1) }, '문제지 인쇄'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printBlocks(b, its, area, true, S1) }, '답지 인쇄'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addManual(b, area, '', S1) }, '+ 직접 추가')),
    its.map((it) => I.blockCard(it, { tools: itemTools(b, it) })));
  }

  /* ---------- 수학: 문제 · 개념 보기 (단원 · 유형 · 난이도 고르기, 수식 점검, 시험지) ---------- */
  function mathView(host, b, its, area, S1, o) {
    const P = area === 'problem', uniq = (f) => Array.from(new Set(its.map((it) => ((it.d || {})[f] || '').trim()).filter(Boolean)));
    const units = uniq('unit'), types = P ? uniq('type') : [];
    const f = { unit: units.includes(o.F.unit) ? o.F.unit : '', type: '', dif: '', q: '', err: false };
    const sel = (opts, all, key) => opts.length > 1 ? el('select', { onchange: (e) => { f[key] = e.target.value; draw(); } }, el('option', { value: '' }, all), opts.map((u) => el('option', { value: u, selected: f[key] === u }, u))) : null;
    const errs = new Map(its.map((it) => [it.id, I.texIssues(it).length]));
    const nErr = its.filter((it) => errs.get(it.id)).length;
    const shown = () => its.filter((it) => { const d = it.d || {};
      if (f.unit && (d.unit || '').trim() !== f.unit) return false; if (f.type && (d.type || '').trim() !== f.type) return false;
      if (f.dif && String(d.difficulty || '') !== f.dif) return false; if (f.err && !errs.get(it.id)) return false;
      return !f.q || JSON.stringify(d).toLowerCase().includes(f.q); });
    const listBox = el('div'), cnt = el('span', { class: 'faint' });
    const probsOf = (u) => o.all.filter((x) => x.area === 'problem' && (x.d || {}).unit === u).length;
    const draw = () => { const s = shown(); cnt.textContent = `${s.length}개`;
      mount(listBox, s.length ? s.map((it) => I.blockCard(it, { tools: itemTools(b, it), related: !P && (it.d || {}).unit && probsOf(it.d.unit) ? el('button', { class: 'btn btn-ghost btn-xs eb-rel', type: 'button', onclick: () => o.nav('problem', it.d.unit) }, `이 단원 문제 ${probsOf(it.d.unit)}개 보기 →`) : null })) : el('div', { class: 'card empty faint' }, '고른 조건에 맞는 내용이 없어요.')); };
    const errBtn = nErr ? el('button', { class: 'btn btn-ghost btn-sm c-neg', title: 'KaTeX 로 그려지지 않는 수식이 있는 것만 보기', onclick: (e) => { f.err = !f.err; e.currentTarget.classList.toggle('on', f.err); draw(); } }, `수식 오류 ${nErr}`) : null;
    mount(host,
      el('div', { class: 'row toolbar' }, el('input', { type: 'search', placeholder: P ? '문제 · 해설 찾기' : '개념 · 공식 찾기', oninput: (e) => { f.q = e.target.value.trim().toLowerCase(); draw(); } }),
        sel(units, '전체 단원', 'unit'), sel(types, '전체 유형', 'type'),
        P ? el('select', { onchange: (e) => { f.dif = e.target.value; draw(); } }, el('option', { value: '' }, '전체 난이도'), [1, 2, 3, 4, 5].map((n) => el('option', { value: String(n) }, '★'.repeat(n)))) : null,
        errBtn, cnt, el('span', { class: 'grow' }),
        nErr ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => reviseAI(b, its.filter((it) => errs.get(it.id)), area, '수식 오류 고치기 — KaTeX 로 그려지지 않는 LaTeX 를 바르게 고쳐 줘. 내용은 바꾸지 마.') }, '수식 오류 AI로 고치기') : null,
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => reviseAI(b, shown(), area) }, 'AI 수정'),
        P ? el('button', { class: 'btn btn-primary btn-sm', onclick: () => examMaker(b, shown(), S1) }, '시험지 만들기')
          : [el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printConcepts(b, shown(), false, S1) }, '개념 정리 인쇄'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printConcepts(b, shown(), true, S1) }, '공식 모음 인쇄')],
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addManual(b, area, '', S1) }, '+ 직접 추가')),
      listBox);
    draw();
  }

  /* ---------- 수학 인쇄: 시험지(1단 · 2단, 섞기, 빠른 정답 · 해설) · 개념 정리 · 공식 모음 ---------- */
  const figData = async (d) => { if (!d || !d.fig || !d.fig.key) return ''; const b64 = await PEB.getImage64(d.fig.key).catch(() => ''); return b64 ? 'data:image/jpeg;base64,' + b64 : ''; };
  async function examMaker(b, its, S1) {
    if (!its.length) return toast('문제가 없어요', 'warn');
    const title = el('input', { type: 'text', value: `${b.title}${S1 ? ' · ' + S1.name : ''} 평가` }), cols = el('select', {}, el('option', { value: '2' }, '2단 (시험지)'), el('option', { value: '1' }, '1단'));
    const max = el('input', { type: 'number', min: 1, max: its.length, value: Math.min(its.length, 20) });
    const chk = (t, on) => { const c = el('input', { type: 'checkbox', checked: on }); return [c, el('label', { class: 'row', style: 'gap:6px' }, c, t)]; };
    const [shuf, l1] = chk('문제 순서 섞기', false), [space, l2] = chk('문제마다 풀이 공간', true), [quick, l3] = chk('빠른 정답 쪽 붙이기', true), [sol, l4] = chk('해설 · 단계별 풀이 쪽 붙이기', true), [byDif, l5] = chk('쉬운 문제부터 (난이도 순)', false);
    const v = await modal('시험지 만들기', el('div', {}, fld('제목', title), el('div', { class: 'grid g2' }, fld('모양', cols), fld(`문제 수 (고른 ${its.length}개 중)`, max)), el('div', { class: 'grid g2', style: 'gap:6px' }, l1, l5, l2, l3, l4)), [{ label: '취소' }, { label: '인쇄', primary: true }]);
    if (v !== '인쇄') return;
    let qs = its.slice(); if (shuf.checked) for (let k = qs.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [qs[k], qs[j]] = [qs[j], qs[k]]; }
    if (byDif.checked) qs.sort((x, y) => (Number((x.d || {}).difficulty) || 3) - (Number((y.d || {}).difficulty) || 3));
    qs = qs.slice(0, Math.max(1, Number(max.value) || qs.length));
    const figs = await Promise.all(qs.map((it) => figData(it.d)));
    const C = I.CIRC, ansOf = (d) => (/^\d+$/.test(d.answer || '') && arr(d.choices).length ? C[Number(d.answer) - 1] || E(d.answer) : E(d.answer || '—'));
    const body = qs.map((it, i) => { const d = it.d || {}; return `<div class="q"><div class="pre"><b class="no">${i + 1}.</b> ${E(d.stem)}${d.difficulty ? ` <span class="dif">${'★'.repeat(d.difficulty)}</span>` : ''}</div>${figs[i] ? `<img class="fig" src="${figs[i]}">` : ''}${arr(d.choices).length ? `<ol class="ch${arr(d.choices).every((c) => c.length < 18) ? ' row5' : ''}">${arr(d.choices).map((c, k) => `<li>${C[k] || k + 1} ${E(c)}</li>`).join('')}</ol>` : ''}${space.checked ? '<div class="space"></div>' : ''}</div>`; }).join('');
    const quickHtml = quick.checked ? `<section class="pb"><h2>빠른 정답</h2><table class="quick"><tr>${qs.map((it, i) => `<td><b>${i + 1}</b> ${ansOf(it.d || {})}</td>${(i + 1) % 5 ? '' : '</tr><tr>'}`).join('')}</tr></table></section>` : '';
    const solHtml = sol.checked ? `<section class="${quick.checked ? '' : 'pb'}"><h2>해설</h2>${qs.map((it, i) => { const d = it.d || {}; return `<div class="sol"><b>${i + 1}.</b> 정답 ${ansOf(d)}${arr(d.steps).length ? `<ol class="steps">${arr(d.steps).map((x) => `<li class="pre">${E(x)}</li>`).join('')}</ol>` : ''}${d.explain ? `<div class="pre muted">${E(d.explain)}</div>` : ''}</div>`; }).join('')}</section>` : '';
    const two = cols.value === '2';
    PEB.printHtml(title.value, `<header class="eh"><h1>${E(title.value)}</h1><div class="muted">${E([b.subject, b.level].filter(Boolean).join(' · '))} · ${qs.length}문항 · 이름 ______________ 점수 ______</div></header><div class="${two ? 'two' : ''}">${body}</div>${quickHtml}${solHtml}`,
      `.eh{border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:10px}.two{column-count:2;column-gap:9mm;column-rule:1px solid #bbb}.q{break-inside:avoid;margin:0 0 14px}.no{margin-right:2px}.dif{color:#999;font-size:10px}.fig{display:block;max-width:100%;max-height:60mm;margin:6px auto}.ch{list-style:none;padding-left:10px;margin:6px 0}.ch.row5{display:flex;flex-wrap:wrap;gap:4px 16px}.space{height:${two ? 32 : 42}mm}.pb{break-before:page}.quick td{width:20%;text-align:left}.sol{break-inside:avoid;margin:0 0 10px;padding-bottom:8px;border-bottom:1px dashed #ccc}.steps{margin:4px 0;padding-left:20px}.katex{font-size:1.06em}`);
  }
  async function printConcepts(b, its, formulasOnly, S1) {
    if (!its.length) return toast('개념이 없어요', 'warn');
    const figs = formulasOnly ? [] : await Promise.all(its.map((it) => figData(it.d)));
    let lastUnit = null;
    const html = its.map((it, i) => { const d = it.d || {}, u = (d.unit || '').trim(), uh = u && u !== lastUnit ? `<h2 class="unit">${E(u)}</h2>` : ''; lastUnit = u || lastUnit;
      if (formulasOnly) return arr(d.formulas).length ? `${uh}<div class="fm"><b>${E(d.title || '')}</b>${arr(d.formulas).map((x) => `<div>$$${E(x)}$$</div>`).join('')}</div>` : '';
      return `${uh}<div class="cc"><h3>${E(d.title || '개념')}</h3>${d.body ? `<div class="pre">${E(d.body)}</div>` : ''}${figs[i] ? `<img class="fig" src="${figs[i]}">` : ''}${arr(d.formulas).length ? `<div class="box">${arr(d.formulas).map((x) => `<div>$$${E(x)}$$</div>`).join('')}</div>` : ''}${arr(d.examples).map((x, k) => `<div class="ex"><b>예제 ${k + 1}</b> <span class="pre">${E(x.q)}</span>${x.sol ? `<div class="pre muted">풀이 ${E(x.sol)}${x.answer ? ` — 답 ${E(x.answer)}` : ''}</div>` : ''}</div>`).join('')}${arr(d.tips).length ? `<ul class="tips">${arr(d.tips).map((t) => `<li>${E(t)}</li>`).join('')}</ul>` : ''}</div>`; }).join('');
    PEB.printHtml(b.title + (formulasOnly ? ' 공식 모음' : ' 개념 정리'), `<h1>${E(b.title)}${S1 ? ' · ' + E(S1.name) : ''} — ${formulasOnly ? '공식 모음' : '개념 정리'}</h1><p class="muted">${E([b.subject, b.level].filter(Boolean).join(' · '))}</p><div class="${formulasOnly ? 'two' : ''}">${html}</div>`,
      '.unit{border-left:5px solid #1F6FEB;padding-left:8px;margin-top:20px}.cc{break-inside:avoid;margin:10px 0 16px}.cc h3{font-size:15px;margin:0 0 4px}.box{border:1.5px solid #1F6FEB;border-radius:6px;padding:4px 10px;margin:8px 0;background:#F4F8FF}.ex{margin:6px 0;padding-left:8px;border-left:3px solid #ddd}.tips{color:#a33;margin:4px 0}.fig{display:block;max-width:70%;max-height:60mm;margin:6px auto}.two{column-count:2;column-gap:9mm}.fm{break-inside:avoid;margin:0 0 10px;border-bottom:1px dashed #ccc}');
  }

  /* ---------- 답 맞추기 (답지 → 문제 정답 · 해설) ---------- */
  const normNo = (v) => String(v || '').replace(/[\s.()[\]번문항]|^q/gi, '').toLowerCase();
  const numOf = (t) => { const m = /\d+/.exec(String(t || '')); return m ? Number(m[0]) : null; };
  async function applyAnswers(b) {
    const all = await getItems(b.id), ans = all.filter((it) => it.area === 'answer'), ss = sessList(b);
    if (!ans.length) return toast('답지 내용이 없어요. 답지 쪽을 찍고 "AI 돌리기"로 먼저 읽어 주세요', 'warn');
    const guess = (label) => {
      const L = String(label || '').toLowerCase(), k = numOf(label);
      let hit = ss.find((x) => L && (L.includes(x.name.toLowerCase()) || x.name.toLowerCase().includes(L)));
      if (!hit && k !== null) hit = ss.find((x) => numOf(x.name) === k);
      return hit ? hit.id : '*';
    };
    const rows = ans.map((it) => {
      const sel = el('select', {}, el('option', { value: '*' }, '책 전체 (차례대로)'), ss.map((x) => el('option', { value: x.id }, x.name)), el('option', { value: '' }, '세션 없음'));
      sel.value = guess((it.d || {}).label);
      return { it, sel, node: el('div', { class: 'row', style: 'margin-bottom:6px' }, el('span', { class: 'grow' }, el('b', {}, (it.d || {}).label || '(구분 없음)'), el('span', { class: 'faint' }, ` · ${arr((it.d || {}).list).length}문항`)), el('span', { class: 'faint' }, '→'), sel) };
    });
    const keep = el('input', { type: 'checkbox', checked: true });
    const v = await modal('답 맞추기', el('div', {}, el('p', { class: 'muted', style: 'margin-top:0' }, '답지 구분마다 문제가 있는 세션을 골라요. 같은 번호의 문제에 차례대로 정답 · 해설을 넣어요.'), rows.map((r) => r.node),
      el('label', { class: 'row', style: 'gap:6px;margin-top:10px' }, keep, '이미 정답 · 해설이 있는 문제는 그대로 두기')), [{ label: '취소' }, { label: '맞추기', primary: true }], { wide: true, nofocus: true });
    if (v !== '맞추기') return;
    // 세션(또는 책 전체)마다 문제를 차례대로 펼쳐 놓고, 답지 번호와 같은 문제를 앞에서부터 찾아요 (번호가 단원마다 다시 1부터여도 순서대로 맞아요)
    const qs = {}, ptr = {}, touched = new Map(); let filled = 0, miss = 0;
    const refs = (tg) => {
      if (qs[tg]) return qs[tg];
      const its = all.filter((it) => it.area !== 'answer' && it.area !== 'word' && (tg === '*' || (it.session || '') === tg)).sort((x, y) => (x.ord || 0) - (y.ord || 0));
      const out = [];
      its.forEach((it) => { const d = it.__d || (it.__d = JSON.parse(JSON.stringify(it.d || {}))); if (it.area === 'problem') out.push({ it, q: d }); else arr(d.questions).forEach((q) => out.push({ it, q })); });
      ptr[tg] = 0; return (qs[tg] = out);
    };
    rows.forEach((r) => {
      const tg = r.sel.value, R = refs(tg);
      arr((r.it.d || {}).list).forEach((a) => {
        const no = normNo(a.no); let k = -1;
        for (let j = ptr[tg]; j < R.length; j++) if (!R[j].used && normNo(R[j].q.no) === no) { k = j; break; }
        if (k < 0) for (let j = 0; j < R.length; j++) if (!R[j].used && normNo(R[j].q.no) === no) { k = j; break; }
        if (k < 0) { miss++; return; }
        const ref = R[k]; ref.used = true; ptr[tg] = k + 1; let ch = false;
        if (a.answer && (!keep.checked || !ref.q.answer)) { ref.q.answer = a.answer; ch = true; }
        if (a.explain && (!keep.checked || !ref.q.explain)) { ref.q.explain = a.explain; ch = true; }
        if (ch) { filled++; touched.set(ref.it.id, ref.it); }
      });
    });
    const patch = {}; touched.forEach((it) => { patch[`${it.id}/d`] = it.__d; });
    if (Object.keys(patch).length) await db().update(U('items/' + b.id), patch);
    toast(`${filled}문제에 정답 · 해설을 넣었어요${miss ? ` · 번호를 못 찾은 답 ${miss}개` : ''}`, filled ? 'ok' : 'warn'); PEB.render();
  }

  /* ---------- 손글씨 지우기 (AI) · 지우개 · 원래대로 ---------- */
  // 처음 고칠 때 원본을 blobs/o_{pid} 에 남겨 두고 언제든 되돌려요
  async function keepOrig(b, p) {
    if (p.orig) return;
    const data = await PEB.getImage64(p.id); if (!data) throw new Error('페이지 그림이 없어요');
    await PEB.putB64('o_' + p.id, data); await db().update(U(`pages/${b.id}/${p.id}`), { orig: true }); p.orig = true;
  }
  async function saveCanvas(b, p, c, extra) {
    await PEB.putImage(p.id, c, 0.86); PEB.dropImage(p.id);
    const rec = Object.assign({ thumb: PEB.thumbOf(c, 180), w: c.width, h: c.height }, extra || {});
    await db().update(U(`pages/${b.id}/${p.id}`), rec); Object.assign(p, rec);
  }
  async function aiClean(b, p) {
    const im = await PEB.loadImage(await PEB.imageUrl(p.id)), src = PEB.scan.fit(im, 1600);
    const r = await PEB.ai('clean', { file: { mime: 'image/jpeg', data: src.toDataURL('image/jpeg', 0.85).split(',')[1] } });
    const out = await PEB.loadImage('data:' + r.image.mime + ';base64,' + r.image.data);
    // 원래 크기 · 비율로 맞춰요
    const c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(out, 0, 0, c.width, c.height);
    return c;
  }
  function cleanPages(b, pages) {
    if (!pages.length) return toast('고른 쪽이 없어요', 'warn');
    const info = el('p', { class: 'muted' }, `${pages.length}쪽의 손글씨(연필 풀이 · 적어 넣은 답 · 표시)를 AI로 지워요. 원본은 남겨 둬서 쪽마다 "원래대로"로 되돌릴 수 있어요.`);
    const bar = el('div', { class: 'prog' }, el('div', { class: 'prog-bar', style: { width: '0%' } })), log = el('div', { class: 'ai-log' });
    let stop = false, ran = false;
    const go1 = el('button', { class: 'btn btn-primary', type: 'button', onclick: async () => {
      if (ran) { stop = true; return; }
      ran = true; go1.textContent = '멈추기'; let ok = 0, fail = 0;
      await pool(pages, 3, async (p) => {
        const row = el('div', { class: 'ai-row' }, el('b', {}, p.ord + '쪽'), el('span', { class: 'faint' }, '지우는 중…')); log.prepend(row);
        try { const c = await aiClean(b, p); await keepOrig(b, p); await saveCanvas(b, p, c, { cleaned: true }); ok++; row.lastChild.textContent = '깨끗해졌어요'; row.lastChild.className = 'c-pos'; }
        catch (e) { fail++; row.lastChild.textContent = e.message; row.lastChild.className = 'c-neg'; if (/한도|키가|API 키|꺼 두|모델/.test(e.message)) stop = true; }
        bar.firstChild.style.width = Math.round(((ok + fail) / pages.length) * 100) + '%';
      }, () => stop);
      go1.textContent = '끝'; go1.disabled = true; toast(`${ok}쪽을 깨끗하게 했어요${fail ? ` (실패 ${fail})` : ''}`, ok ? 'ok' : 'warn');
    } }, '손글씨 지우기');
    modal('손글씨 지우기 (AI)', el('div', {}, info, el('div', { class: 'row' }, go1), bar, log), [{ label: '닫기' }], { wide: true, sticky: true, nofocus: true }).then(() => { stop = true; if (ran) PEB.render(); });
  }
  async function cleanOne(b, p) {
    const c = await aiClean(b, p), before = el('img', { src: await PEB.imageUrl(p.id), alt: '지우기 전' });
    const v = await modal('손글씨 지우기 — 비교해 보세요', el('div', { class: 'cmp2' }, el('figure', {}, before, el('figcaption', {}, '지우기 전')), el('figure', {}, c, el('figcaption', {}, '지운 뒤 (AI)'))),
      [{ label: '취소' }, { label: '이대로 저장', primary: true }], { full: true, nofocus: true, sticky: true });
    if (v !== '이대로 저장') return;
    await keepOrig(b, p); await saveCanvas(b, p, c, { cleaned: true }); toast('저장했어요. "원래대로"로 언제든 되돌릴 수 있어요', 'ok'); PEB.render();
  }
  async function restoreOrig(b, p) {
    if (!(await confirmBox('원래대로', '손글씨 지우기 · 지우개로 고치기 전의 원본 그림으로 되돌릴까요?', '되돌리기'))) return;
    const data = await PEB.getImage64('o_' + p.id); if (!data) return toast('원본이 없어요', 'err');
    const im = await PEB.loadImage('data:image/jpeg;base64,' + data), c = PEB.scan.fit(im, 4000);
    await PEB.putB64(p.id, data); PEB.dropImage(p.id);
    const P = `pages/${b.id}/${p.id}/`;
    await db().update(U(''), { [P + 'thumb']: PEB.thumbOf(c, 180), [P + 'w']: c.width, [P + 'h']: c.height, [P + 'orig']: null, [P + 'cleaned']: null, [P + 'erased']: null, [`blobs/o_${p.id}`]: null });
    PEB.dropImage('o_' + p.id); toast('원래대로 되돌렸어요', 'ok'); PEB.render();
  }
  // 지우개: 손가락 · 마우스로 칠해서 지워요 (되돌리기 가능, 종이 색 고르기)
  async function eraser(b, p) {
    const im = await PEB.loadImage(await PEB.imageUrl(p.id)), c = PEB.scan.fit(im, 4000), x = c.getContext('2d', { willReadFrequently: true });
    c.className = 'er-canvas'; const undo = []; let size = 0.025, color = '#ffffff', drawing = false, last = null, picking = false;
    const pt = (e) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height }; };
    const line = (a, z) => { x.strokeStyle = color; x.lineCap = x.lineJoin = 'round'; x.lineWidth = Math.max(4, c.width * size); x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(z.x, z.y); x.stroke(); };
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (picking) { // 종이 색 고르기: 누른 곳 둘레 평균 색
        picking = false; const q = pt(e), d = x.getImageData(Math.max(0, q.x - 3) | 0, Math.max(0, q.y - 3) | 0, 7, 7).data; let r = 0, g2 = 0, bb = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g2 += d[i + 1]; bb += d[i + 2]; }
        const n = d.length / 4; color = `rgb(${(r / n) | 0},${(g2 / n) | 0},${(bb / n) | 0})`; pickC.style.boxShadow = `inset 0 0 0 4px ${color}`; toast('이 색으로 칠해요', 'ok'); return;
      }
      c.setPointerCapture(e.pointerId); undo.push(x.getImageData(0, 0, c.width, c.height)); if (undo.length > 12) undo.shift();
      drawing = true; last = pt(e); line(last, last);
    });
    c.addEventListener('pointermove', (e) => { if (!drawing) return; const q = pt(e); line(last, q); last = q; });
    const end = () => { drawing = false; }; c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    const sizes = el('div', { class: 'row', style: 'gap:4px' }, [['작게', 0.012], ['보통', 0.025], ['크게', 0.05]].map(([t, v]) => el('button', { class: 'btn btn-ghost btn-xs' + (v === size ? ' on' : ''), type: 'button', onclick: (e) => { size = v; sizes.querySelectorAll('button').forEach((bt) => bt.classList.remove('on')); e.currentTarget.classList.add('on'); } }, t)));
    const pickC = el('button', { class: 'btn btn-ghost btn-xs', type: 'button', title: '종이가 흰색이 아니면 눌러서 종이를 한 번 누르면 그 색으로 칠해요', onclick: () => { picking = true; toast('종이를 한 번 눌러 색을 골라요'); } }, '종이 색 고르기');
    const body = el('div', {}, el('div', { class: 'row toolbar' }, el('span', { class: 'faint' }, '지울 곳을 칠해요 · 굵기'), sizes, pickC, el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: () => { const d = undo.pop(); if (d) x.putImageData(d, 0, 0); } }, '↶ 되돌리기')), el('div', { class: 'er-wrap' }, c));
    const v = await modal('지우개', body, [{ label: '취소' }, { label: '저장', primary: true }], { full: true, nofocus: true, sticky: true });
    if (v !== '저장') return;
    await keepOrig(b, p); await saveCanvas(b, p, c, { erased: true }); toast('저장했어요. "원래대로"로 되돌릴 수 있어요', 'ok'); PEB.render();
  }
  /* ---------- 페이지 화면 ---------- */
  route('page', async (main, [bid, pid]) => {
    const b0 = await db().get(U('books/' + bid)); if (!b0) return go('#/home');
    const b = Object.assign({ id: bid, space: S.space }, b0), pages = await getPages(bid), i = pages.findIndex((p) => p.id === pid), p = pages[i];
    if (!p) return go('#/book/' + bid + '/pages');
    const items = (await getItems(bid)).filter((it) => it.page === pid);
    const img = el('img', { class: 'pg-img', alt: p.ord + '쪽', src: p.thumb });
    PEB.imageUrl(pid).then((u) => { if (u) img.src = u; }).catch(() => {});
    const areaSel = el('select', { class: 'pg-area' }, areasFor(b).map((k) => el('option', { value: k, selected: (p.area || (p.session === ANS ? 'answer' : b.area)) === k }, AREAS[k])));
    const nav = (k) => { const n = pages[i + k]; if (n) go(`#/page/${bid}/${n.id}`); };
    const onKey = (e) => { if (/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName) || document.querySelector('.m-wrap,.sc-root')) return; if (e.key === 'ArrowRight') nav(1); if (e.key === 'ArrowLeft') nav(-1); };
    document.addEventListener('keydown', onKey); PEB.onLeave(() => document.removeEventListener('keydown', onKey));
    const rotateImg = async (d) => { const im = await PEB.loadImage(await PEB.imageUrl(pid)); const c = PEB.scan.rotate(PEB.scan.fit(im, 4000), d); await PEB.putImage(pid, c, 0.86); PEB.dropImage(pid); await db().update(U(`pages/${bid}/${pid}`), { thumb: PEB.thumbOf(c, 180), w: c.width, h: c.height }); PEB.render(); };
    mount(main,
      el('div', { class: 'phead' }, el('div', { class: 'grow' }, el('div', { class: 'kicker' }, el('a', { href: K('#/home') }, shelf()), ' / ', el('a', { href: K(`#/book/${bid}/pages`) }, b.title)), el('h1', {}, `${p.ord}쪽`)),
        el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', disabled: i <= 0, onclick: () => nav(-1) }, '← 이전'), el('span', { class: 'faint' }, `${i + 1} / ${pages.length}`), el('button', { class: 'btn btn-ghost btn-sm', disabled: i >= pages.length - 1, onclick: () => nav(1) }, '다음 →'))),
      el('div', { class: 'pg-wrap' },
        el('div', { class: 'pg-left' }, el('div', { class: 'pg-imgbox' }, img),
          el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, () => rotateImg(-1)) }, '↺ 회전'), el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, () => rotateImg(1)) }, '↻ 회전'),
            el('a', { class: 'btn btn-ghost btn-sm', href: '#', onclick: async (e) => { e.preventDefault(); const u = await PEB.imageUrl(pid); const a = el('a', { href: u, download: `${b.title}-${p.ord}쪽.jpg` }); document.body.appendChild(a); a.click(); a.remove(); } }, '그림 받기'),
            el('button', { class: 'btn btn-ghost btn-sm', title: '연필 풀이 · 답 · 표시를 AI로 지워요', onclick: (e) => busy(e.currentTarget, () => cleanOne(b, p)) }, '손글씨 지우기'),
            el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, () => eraser(b, p)) }, '지우개'),
            p.orig ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => restoreOrig(b, p) }, '원래대로') : null,
            el('span', { class: 'grow' }),
            el('button', { class: 'btn btn-danger btn-sm', onclick: async () => {
              if (!(await confirmBox('페이지 지우기', `${p.ord}쪽과 이 쪽에서 정리한 내용 ${items.length}개를 지울까요?`, '지우기', true))) return;
              const patch = {}; items.forEach((it) => { patch[`items/${bid}/${it.id}`] = null; if (it.d && it.d.fig && it.d.fig.key) patch[`blobs/${it.d.fig.key}`] = null; }); patch[`pages/${bid}/${pid}`] = null; patch[`blobs/${pid}`] = null; patch[`blobs/o_${pid}`] = null;
              await db().update(U(''), patch); PEB.dropImage(pid); await recount(bid); toast('지웠어요', 'ok'); go(`#/book/${bid}/pages`);
            } }, '지우기'))),
        el('div', { class: 'pg-right' },
          el('div', { class: 'card sec' }, el('div', { class: 'row' }, el('b', { class: 'grow' }, 'AI 정리'), areaSel,
            el('button', { class: 'btn btn-primary btn-sm', onclick: (e) => busy(e.currentTarget, async () => {
              if (items.length && !(await confirmBox('다시 정리', `이 쪽의 ${AREAS[areaSel.value]} 내용을 새로 정리한 결과로 바꿀까요?`, '바꾸기'))) return;
              const n = await extractPage(b, p, areaSel.value); await recount(b.id); toast(n ? `${n}개를 정리했어요` : '정리할 내용을 찾지 못했어요', n ? 'ok' : 'warn'); PEB.render();
            }) }, items.length ? '다시 정리' : '정리하기'),
            el('button', { class: 'btn btn-ghost btn-sm', title: 'AI 없이 브라우저에서 글자를 읽어 나눠요 (무료)', onclick: () => ocrPages(b, [p], areaSel.value) }, '글자 읽기')),
          el('p', { class: 'faint', style: 'margin:6px 0 0;font-size:.82rem' }, { word: '단어 · 발음 · 뜻 · 예문 · 어원 · 유의어를 뽑아요.', grammar: '문법 설명 · 표 · 예문(해석) · 주의할 점 · 연습문제를 옮겨요.', listening: '대본 원문(화자 표시) · 해석 · 어휘 · 문제를 옮겨요.', reading: '지문 원문 · 해석 · 어휘 · 문제를 옮겨요.', problem: '문제 · 보기 · 정답 · 해설을 옮겨요 (수식 LaTeX).', answer: '답지의 단원 · 쪽 구분과 번호 · 정답 · 해설을 옮겨요. 답지 내용에서 "답 맞추기"로 문제에 채워요.' }[areaSel.value] || '')),
          el('div', { class: 'row between', style: 'margin:4px 0 8px' }, el('b', {}, `이 쪽 내용 ${items.length}`), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addManual(b, areaSel.value, pid) }, '+ 직접 추가')),
          items.length ? items.map((it) => I.itemNode(it, { tools: itemTools(b, it) })) : el('div', { class: 'card empty faint' }, '아직 정리하지 않았어요.'))));
  });

  /* ---------- 공용 책장: 기록 · 이전 버전 · 신고 · 복사 ---------- */
  const SH = PEB.SH, ago2 = (t) => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const getHist = async (bid) => list(await PEB.raw().get(`${SH}/history/${bid}`)).sort((a, b) => (b.at || 0) - (a.at || 0));
  const kindOf = (c) => (c.b === null || c.b === undefined ? 'add' : c.a === null || c.a === undefined ? 'del' : 'edit');
  const KIND = { add: ['추가', 'c-pos'], del: ['지움', 'c-neg'], edit: ['고침', ''] };
  const chLabel = (c) => { const k = c.p.split('/')[0], v = c.a || c.b || {}; return k === 'books' ? '책 정보' : k === 'pages' ? `${v.ord || ''}쪽 (페이지)` : PEB.itemLabel(v); };
  const short = (v) => { if (!v) return '—'; const d = v.d || v; return Object.entries(d).filter(([k, x]) => !['thumb', 'coverThumb', 'at', 'ord', 'sessions'].includes(k) && x !== '' && x !== null && !(Array.isArray(x) && !x.length)).slice(0, 6).map(([k, x]) => `${k}: ${typeof x === 'object' ? JSON.stringify(x) : x}`.slice(0, 120)).join('\n'); };
  // 바뀐 칸만 (이전 → 지금)
  const emp = (x) => (x === undefined || x === null || x === '' || x === false || (Array.isArray(x) && !x.length) ? null : x);
  function diffNode(c) {
    const bd = (c.b && (c.b.d || c.b)) || {}, ad = (c.a && (c.a.d || c.a)) || {};
    if (kindOf(c) !== 'edit') return el('div', { class: 'hs-diff pre faint' }, short(c.a || c.b));
    const keys = Array.from(new Set(Object.keys(bd).concat(Object.keys(ad)))).filter((k) => !['updatedAt', 'updatedBy', 'updatedByName', 'thumb', 'coverThumb', 'at'].includes(k) && JSON.stringify(emp(bd[k])) !== JSON.stringify(emp(ad[k])));
    const sv = (x) => (x === undefined || x === null || x === '' ? '(빈칸)' : typeof x === 'object' ? JSON.stringify(x) : String(x)).slice(0, 300);
    return el('div', { class: 'hs-diff' }, keys.slice(0, 8).map((k) => el('div', {}, el('b', {}, k), ' ', el('del', {}, sv(bd[k])), ' → ', el('ins', {}, sv(ad[k])))));
  }
  async function revertEntry(b, h) {
    const cur = await Promise.all(h.ch.map((c) => PEB.raw().get(`${SH}/${c.p}`)));
    const moved = h.ch.filter((c, i) => JSON.stringify(cur[i]) !== JSON.stringify(c.a === undefined ? null : c.a)).length;
    if (!(await confirmBox('이 변경 되돌리기', `${h.name} 님의 "${h.sum}"을(를) 되돌릴까요?${moved ? `\n그 뒤에 ${moved}곳이 또 바뀌었어요. 되돌리면 그 내용도 이 변경 전으로 돌아가요.` : ''}`, '되돌리기'))) return;
    PEB.note(`되돌림: ${h.name} · ${h.sum}`.slice(0, 120));
    try { await PEB.recWrite(h.ch.map((c) => [`${SH}/${c.p}`, c.b === undefined ? null : c.b])); } finally { PEB.note(null); } await recount(b.id); toast('되돌렸어요', 'ok'); PEB.render(true);
  }
  async function restoreTo(b, hs, idx) {
    const newer = hs.slice(0, idx); if (!newer.length) return toast('이 기록이 가장 최근이에요', 'warn');
    if (!(await confirmBox('이 시점으로 되돌리기', `${ago2(hs[idx].at)} (${hs[idx].name}) 바로 뒤의 상태로 책 전체를 되돌릴까요? 그 뒤의 변경 ${newer.length}개가 취소돼요. 되돌린 것도 기록에 남아 다시 되돌릴 수 있어요.`, '되돌리기'))) return;
    const target = new Map(); newer.forEach((h) => h.ch.forEach((c) => target.set(c.p, c.b === undefined ? null : c.b))); // 최신 → 오래된 순: 마지막에 남는 값이 그 시점의 값
    PEB.note(`${ago2(hs[idx].at)} 시점으로 되돌림`);
    try { await PEB.recWrite(Array.from(target, ([p, v]) => [`${SH}/${p}`, v])); } finally { PEB.note(null); } await recount(b.id); toast('되돌렸어요', 'ok'); PEB.render(true);
  }
  async function historyTab(host, b) {
    mount(host, el('div', { class: 'empty' }, el('div', { class: 'spinner', style: 'margin:0 auto' })));
    const hs = await getHist(b.id); let who = '';
    const people = Array.from(new Set(hs.map((h) => h.name)));
    const box = el('div', { class: 'hs-list' });
    const draw = () => mount(box, hs.length ? hs.map((h, i) => (who && h.name !== who ? null : el('div', { class: 'hs-row' },
      el('div', { class: 'hs-time' }, el('b', {}, ago2(h.at)), el('div', { class: 'faint' }, new Date(h.at).getFullYear())),
      el('div', { class: 'hs-main' }, el('div', {}, el('b', {}, h.name), ' ', h.note ? el('span', { class: 'pill' }, h.note) : null), el('div', {}, h.sum),
        (() => { const det = el('div', { hidden: true }, h.ch.map((c) => el('div', { class: 'hs-ch' }, el('span', { class: 'tag ' + KIND[kindOf(c)][1] }, KIND[kindOf(c)][0]), ' ', chLabel(c), diffNode(c)))); return [el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: (e) => { det.hidden = !det.hidden; e.currentTarget.textContent = det.hidden ? `자세히 (${h.ch.length})` : '접기'; } }, `자세히 (${h.ch.length})`), det]; })()),
      el('div', { class: 'hs-acts' }, el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: () => revertEntry(b, h) }, '이 변경 되돌리기'), i > 0 ? el('button', { class: 'btn btn-ghost btn-xs', type: 'button', title: '이 기록 바로 뒤의 상태로 책 전체를', onclick: () => restoreTo(b, hs, i) }, '이 시점으로') : el('span', { class: 'pill live' }, '지금'))))) : el('div', { class: 'card empty faint' }, '아직 고친 기록이 없어요.'));
    mount(host, el('div', { class: 'row toolbar' }, el('span', { class: 'muted' }, `고친 기록 ${hs.length}개 · 최신 순`), people.length > 1 ? el('select', { onchange: (e) => { who = e.target.value; draw(); } }, el('option', { value: '' }, '모든 사람'), people.map((n) => el('option', { value: n }, n))) : null), box);
    draw();
  }
  async function itemVersions(b, it) {
    const p = `items/${b.id}/${it.id}`, hs = (await getHist(b.id)).filter((h) => h.ch.some((c) => c.p === p));
    const rows = hs.map((h) => { const c = h.ch.find((x) => x.p === p); return { h, c }; });
    const prev = (v) => (v ? (v.area === 'word' ? I.wordRow(v) : I.blockCard(v)) : el('div', { class: 'faint' }, '(지워진 상태)'));
    const body = el('div', {}, rows.length ? rows.map(({ h, c }, i) => el('div', { class: 'hs-ver' }, el('div', { class: 'row between' }, el('div', {}, el('b', {}, ago2(h.at)), ' · ', h.name, ' ', el('span', { class: 'tag ' + KIND[kindOf(c)][1] }, KIND[kindOf(c)][0]), h.note ? el('span', { class: 'pill', style: 'margin-left:4px' }, h.note) : null),
      i === 0 ? el('span', { class: 'pill live' }, '지금 버전') : el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: async () => { PEB.note(`${ago2(h.at)} 버전으로 되돌림`); try { await PEB.recWrite([[`${SH}/${p}`, c.a === undefined ? null : c.a]]); } finally { PEB.note(null); } toast('그 버전으로 되돌렸어요', 'ok'); m.close(); PEB.render(true); } }, '이 버전으로')),
      kindOf(c) === 'edit' ? diffNode(c) : null, el('div', { class: 'hs-prev' }, prev(c.a)))) : el('p', { class: 'faint' }, '기록이 없어요 (공용 책장에 올리기 전에 만든 내용이에요).'));
    const m = modal('버전 기록 · ' + PEB.itemLabel(it), body, [{ label: '닫기' }], { wide: true, nofocus: true });
  }
  async function reportBook(b) {
    const why = el('select', {}, ['저작권 문제 (책을 통째로 올림)', '부적절한 내용', '스팸 · 장난', '틀린 내용이 많음', '기타'].map((t) => el('option', { value: t }, t))), txt = el('textarea', { rows: 3, maxlength: 1000, placeholder: '자세한 내용 (선택)' });
    const v = await modal('신고하기 · ' + b.title, el('div', {}, fld('이유', why), fld('내용', txt, '관리자가 확인하고 숨기거나 내려요.')), [{ label: '취소' }, { label: '신고', primary: true }]);
    if (v !== '신고') return;
    await PEB.raw().set(`paledubook/reports/${rid(14)}`, { bid: b.id, title: b.title, uid: S.user.uid, name: PEB.userName(), reason: why.value, text: txt.value.trim(), at: Date.now(), status: 'open' });
    toast('신고했어요. 관리자가 확인할게요', 'ok');
  }
  /** 책 복사: 내 책장 ↔ 공용 책장 (페이지 · 정리한 내용 · 그림까지) */
  async function copyBook(b, to) {
    const R = PEB.raw(), from = S.space === 'shared' ? SH : `paledubook/users/${S.user.uid}`, dst = to === 'shared' ? SH : `paledubook/users/${S.user.uid}`;
    const [pages, items] = await Promise.all([R.get(`${from}/pages/${b.id}`), R.get(`${from}/items/${b.id}`)]);
    const nb = rid(14), now = Date.now(), keys = Object.keys(pages || {}).concat(b.cover ? ['c_' + b.id] : []);
    Object.values(items || {}).forEach((it) => { if (it.d && it.d.fig && it.d.fig.key) keys.push(it.d.fig.key); });
    const book = Object.assign({}, b); delete book.id; ['space', 'deleted', 'hidden', 'locked', 'updatedBy', 'updatedByName', 'owner', 'ownerName'].forEach((k) => delete book[k]);
    Object.assign(book, { title: b.title, createdAt: now, updatedAt: now, from: { space: S.space, bid: b.id } }, to === 'shared' ? { owner: S.user.uid, ownerName: PEB.userName() } : {});
    let n = 0; const t = toast(`그림 복사 중… 0/${keys.length}`);
    for (const k of keys) { const v = await R.get(`${from}/blobs/${k}`); if (v) await R.set(`${dst}/blobs/${k === 'c_' + b.id ? 'c_' + nb : k}`, v); n++; if (t && t.textContent !== undefined) t.textContent = `그림 복사 중… ${n}/${keys.length}`; }
    await R.update(dst, { [`books/${nb}`]: book, [`pages/${nb}`]: pages || null, [`items/${nb}`]: items || null });
    if (to === 'shared') await R.update(SH, { [`history/${nb}/${R.key(SH + '/history/' + nb)}`]: { at: now, uid: S.user.uid, name: PEB.userName(), sum: `책을 공용 책장에 올렸어요 (${Object.keys(pages || {}).length}쪽 · 정리 ${Object.keys(items || {}).length}개)`, note: '올림', ch: [{ p: 'books/' + nb, b: null, a: book }] } });
    toast(to === 'shared' ? '공용 책장에 올렸어요' : '내 책장으로 복사했어요', 'ok');
    location.hash = (to === 'shared' ? '#/sbook/' : '#/book/') + nb;
  }

  /* ---------- 관리자 (#/admin · /paledubook/admin) ---------- */
  route('admin', async (main) => {
    await PEB.checkAdmin();
    if (!S.admin) return mount(main, head('Edu Book 관리자', 'PAL Edu Book'), el('div', { class: 'card sec' }, el('p', {}, '관리자만 들어올 수 있어요.'), el('p', { class: 'faint' }, '관리자 등록을 받으려면 홈페이지 관리자에게 이 번호를 알려 주세요: ', el('code', {}, S.user.uid))));
    const R = PEB.raw(); let tab = sessionStorage.getItem('peb:admtab') || 'reports';
    const body = el('div');
    mount(main, head('Edu Book 관리자', 'PAL Edu Book', el('a', { class: 'btn btn-ghost', href: '#/shared' }, '공용 책장')),
      tabs([['reports', '신고'], ['books', '공용 책'], ['admins', '관리자']], tab, (k) => { tab = k; sessionStorage.setItem('peb:admtab', k); draw(); }), body);
    const setBook = async (bid, patch, msg) => { PEB.note('관리자 · ' + msg); try { await db('shared').update(`${SH}/books/${bid}`, patch); } finally { PEB.note(null); } toast(msg, 'ok'); draw(); };
    const purge = async (b) => {
      if (!(await confirmBox('영구 삭제', `"${b.title}"의 책 · 페이지 · 내용 · 그림 · 기록을 모두 지워요. 되돌릴 수 없어요.`, '영구 삭제', true))) return;
      const [pages, items] = await Promise.all([R.get(`${SH}/pages/${b.id}`), R.get(`${SH}/items/${b.id}`)]);
      const patch = { [`books/${b.id}`]: null, [`pages/${b.id}`]: null, [`items/${b.id}`]: null, [`history/${b.id}`]: null, [`blobs/c_${b.id}`]: null };
      Object.keys(pages || {}).forEach((pid) => { patch[`blobs/${pid}`] = null; patch[`blobs/o_${pid}`] = null; });
      Object.values(items || {}).forEach((it) => { if (it.d && it.d.fig && it.d.fig.key) patch[`blobs/${it.d.fig.key}`] = null; });
      await R.update(SH, patch); toast('영구 삭제했어요', 'ok'); draw();
    };
    const bookActs = (b) => el('span', { class: 'row', style: 'gap:4px;flex-wrap:wrap' },
      el('a', { class: 'btn btn-ghost btn-xs', href: '#/sbook/' + b.id }, '열기'),
      el('button', { class: 'btn btn-ghost btn-xs', onclick: () => setBook(b.id, { hidden: !b.hidden }, b.hidden ? '숨김 풀기' : '책 숨김') }, b.hidden ? '숨김 풀기' : '숨기기'),
      el('button', { class: 'btn btn-ghost btn-xs', onclick: () => setBook(b.id, { locked: !b.locked }, b.locked ? '잠금 풀기' : '책 잠금') }, b.locked ? '잠금 풀기' : '잠그기'),
      b.deleted ? el('button', { class: 'btn btn-ghost btn-xs', onclick: () => setBook(b.id, { deleted: null }, '책 되살림') }, '되살리기') : el('button', { class: 'btn btn-danger btn-xs', onclick: () => setBook(b.id, { deleted: { at: Date.now(), uid: S.user.uid, name: PEB.userName() } }, '관리자가 책을 내림') }, '내리기'),
      el('button', { class: 'btn btn-danger btn-xs', onclick: () => purge(b) }, '영구 삭제'));
    async function draw() {
      mount(body, el('div', { class: 'empty' }, el('div', { class: 'spinner', style: 'margin:0 auto' })));
      const books = list(await R.get(`${SH}/books`)); const byId = new Map(books.map((b) => [b.id, b]));
      if (tab === 'reports') {
        const rs = list(await R.get('paledubook/reports')).sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || (b.at || 0) - (a.at || 0));
        return mount(body, rs.length ? el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['때', '책', '이유', '신고한 사람', '상태', ''].map((t) => el('th', {}, t)))),
          el('tbody', {}, rs.map((r) => { const b = byId.get(r.bid); return el('tr', { class: r.status === 'open' ? '' : 'faint' }, el('td', {}, ago2(r.at)), el('td', {}, b ? el('a', { href: '#/sbook/' + r.bid }, b.title) : (r.title || '') + ' (없음)', b && (b.hidden || b.deleted || b.locked) ? el('div', { class: 'faint' }, [b.hidden && '숨김', b.locked && '잠금', b.deleted && '내림'].filter(Boolean).join(' · ')) : null),
            el('td', {}, el('b', {}, r.reason), r.text ? el('div', { class: 'faint pre' }, r.text) : null), el('td', {}, r.name), el('td', {}, r.status === 'open' ? el('span', { class: 'pill c-neg' }, '확인 전') : el('span', { class: 'pill' }, (r.result || '처리') + (r.byName ? ' · ' + r.byName : ''))),
            el('td', {}, el('div', { class: 'row', style: 'gap:4px;flex-wrap:wrap' }, b ? bookActs(b) : null, r.status === 'open' ? [['처리함', 'done'], ['문제없음', 'ok']].map(([t, v]) => el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { await R.update('paledubook/reports/' + r.id, { status: v, result: t, by: S.user.uid, byName: PEB.userName(), doneAt: Date.now() }); draw(); } }, t)) : null))); })))) : el('div', { class: 'card empty faint' }, '신고가 없어요.'));
      }
      if (tab === 'books') {
        books.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        return mount(body, el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['책', '올린 사람', '마지막 수정', '상태', ''].map((t) => el('th', {}, t)))),
          el('tbody', {}, books.map((b) => el('tr', {}, el('td', {}, el('b', {}, b.title), el('div', { class: 'faint' }, `${b.subject || ''} · ${b.pages || 0}쪽 · 정리 ${b.items || 0}개`)), el('td', {}, b.ownerName || ''), el('td', {}, b.updatedByName ? `${b.updatedByName} · ${ago2(b.updatedAt)}` : ago2(b.updatedAt || b.createdAt)),
            el('td', {}, [b.hidden && '숨김', b.locked && '잠금', b.deleted && '내림'].filter(Boolean).join(' · ') || '보임'), el('td', {}, bookActs(b))))))), books.length ? null : el('div', { class: 'card empty faint' }, '공용 책이 없어요.'));
      }
      // 관리자: 홈페이지 관리자만 Edu Book 관리자를 정해요
      const [eduAdmins, people] = await Promise.all([R.get('paledubook/admins'), R.get('paledubook/people')]);
      const ppl = list(people).sort((a, b) => (b.at || 0) - (a.at || 0)); let q = '';
      const tb = el('tbody');
      const drawP = () => mount(tb, ppl.filter((p) => !q || [p.name, p.email].join(' ').toLowerCase().includes(q)).slice(0, 200).map((p) => el('tr', {}, el('td', {}, p.name || ''), el('td', {}, p.email || ''), el('td', { class: 'faint' }, ago2(p.at || 0)),
        el('td', {}, eduAdmins && eduAdmins[p.id] ? el('span', { class: 'pill live' }, 'Edu Book 관리자') : ''),
        el('td', {}, S.siteAdmin ? el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { await R.set('paledubook/admins/' + p.id, eduAdmins && eduAdmins[p.id] ? null : { name: p.name || '', email: p.email || '', by: S.user.uid, at: Date.now() }); toast('바꿨어요', 'ok'); draw(); } }, eduAdmins && eduAdmins[p.id] ? '관리자 빼기' : '관리자로') : null))));
      mount(body, el('p', { class: 'muted' }, S.siteAdmin ? 'Edu Book 을 한 번이라도 연 사람이 아래에 보여요. 홈페이지 관리자는 언제나 Edu Book 관리자예요.' : 'Edu Book 관리자는 홈페이지 관리자만 정할 수 있어요.'),
        el('div', { class: 'row toolbar' }, el('input', { type: 'search', placeholder: '이름 · 이메일 찾기', oninput: (e) => { q = e.target.value.trim().toLowerCase(); drawP(); } })),
        el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['이름', '이메일', '마지막 접속', '', ''].map((t) => el('th', {}, t)))), tb)));
      drawP();
    }
    draw();
  });

  /* ---------- 내보내기 · PAL 아카데미 ---------- */
  function bookJson(b, items) {
    return { format: 'paledubook/v1', exportedAt: new Date().toISOString(), book: { id: b.id, title: b.title, author: b.author || '', publisher: b.publisher || '', subject: b.subject || '', level: b.level || '', area: b.area || '' }, items: items.map((it) => ({ id: it.id, area: it.area, page: it.page || '', ord: it.ord || 0, d: it.d || {} })) };
  }
  function exportTab(host, b, items) {
    const cnt = (a) => items.filter((it) => it.area === a).length;
    const words = items.filter((it) => it.area === 'word');
    mount(host,
      el('div', { class: 'grid g2' },
        el('div', { class: 'card sec' }, el('h2', {}, 'PAL 아카데미로 가져가기'),
          el('p', { class: 'muted' }, '정리한 내용은 PAL 계정에 항목별 번호와 함께 저장돼요. PAL 아카데미의 문제지 화면에서 이 책을 골라 단어 · 지문 · 문제를 골라 넣을 수 있게 연결할 예정이에요.'),
          el('dl', { class: 'kv' }, Object.keys(AREAS).filter(cnt).map((a) => [el('dt', {}, AREA_VIEW[a]), el('dd', {}, cnt(a) + '개')])),
          !items.length ? el('p', { class: 'faint' }, '아직 정리한 내용이 없어요.') : null,
          el('a', { class: 'btn btn-ghost btn-sm', href: '/palacademy/' }, 'PAL 아카데미 열기'),
          SHR() ? null : el('div', { class: 'sh-up' }, el('h3', {}, '공용 책장에 올리기'), el('p', { class: 'faint' }, '이 책(페이지 · 정리한 내용 · 그림)을 복사해 모두가 함께 쓰는 공용 책장에 올려요. 내 책장의 책은 그대로 남아요.'),
            el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, async () => { if (await confirmBox('공용 책장에 올리기', `"${b.title}"을(를) 공용 책장에 올릴까요? PAL 계정이 있는 누구나 보고 고칠 수 있어요. 저작권이 있는 책을 통째로 올리지 않게 조심해 주세요.`, '올리기')) await copyBook(b, 'shared'); }) }, '공용 책장에 올리기'))),
        el('div', { class: 'card sec' }, el('h2', {}, '파일로 받기'),
          el('div', { class: 'col-btns' },
            el('button', { class: 'btn btn-ghost', disabled: !items.length, onclick: () => PEB.download(`${b.title}.paledubook.json`, JSON.stringify(bookJson(b, items), null, 1), 'application/json') }, '전체 내용 (JSON)'),
            el('button', { class: 'btn btn-ghost', disabled: !words.length, onclick: () => PEB.csv(`${b.title}-단어장.csv`, [['단어', '발음', '품사', '뜻', '예문', '예문 해석', '어원', '유의어', '반의어', 'Day·Unit']].concat(words.map((w) => { const d = w.d || {}; return [d.word, d.pron, d.pos, d.meaning, d.example, d.exampleKo, d.etym, arr(d.syn).join(', '), arr(d.ant).join(', '), d.unit]; }))) }, '단어장 (엑셀 CSV)'),
            el('button', { class: 'btn btn-ghost', disabled: !words.length, onclick: () => printWords(b, words, false) }, '단어장 인쇄'),
            el('button', { class: 'btn btn-ghost', disabled: !words.length, onclick: () => printWords(b, words, true) }, '단어 시험지 인쇄 (뜻 쓰기)'),
            cnt('problem') && b.subject === '수학' ? el('button', { class: 'btn btn-ghost', onclick: () => examMaker(b, items.filter((it) => it.area === 'problem')) }, '수학 시험지 만들기') : null,
            cnt('concept') ? el('button', { class: 'btn btn-ghost', onclick: () => printConcepts(b, items.filter((it) => it.area === 'concept'), false) }, '개념 정리 인쇄') : null,
            cnt('concept') ? el('button', { class: 'btn btn-ghost', onclick: () => printConcepts(b, items.filter((it) => it.area === 'concept'), true) }, '공식 모음 인쇄') : null,
            el('button', { class: 'btn btn-ghost', disabled: !(cnt('listening') + cnt('reading') + cnt('problem')), onclick: () => printBlocks(b, items.filter((it) => it.area !== 'word' && it.area !== 'concept' && it.area !== 'answer'), '', false) }, '지문 · 문제지 인쇄'),
            el('button', { class: 'btn btn-ghost', disabled: !(cnt('listening') + cnt('reading') + cnt('problem')), onclick: () => printBlocks(b, items.filter((it) => it.area !== 'word'), '', true) }, '답지 인쇄')))),
      SHR() ? (b.owner === S.user.uid || S.admin ? el('div', { class: 'card sec danger-zone' }, el('h2', {}, '공용 책장에서 내리기'), el('p', { class: 'muted' }, '올린 사람과 관리자만 내릴 수 있어요. 내린 책은 관리자 화면에서 되살릴 수 있어요.'),
        el('button', { class: 'btn btn-danger btn-sm', onclick: async () => { if (!(await confirmBox('공용 책장에서 내리기', `"${b.title}"을(를) 공용 책장에서 내릴까요?`, '내리기', true))) return; PEB.note('책 내림'); try { await db().update(U('books/' + b.id), { deleted: { at: Date.now(), uid: S.user.uid, name: PEB.userName() } }); } finally { PEB.note(null); } toast('내렸어요', 'ok'); go('#/home'); } }, '책 내리기')) : null) :
      el('div', { class: 'card sec danger-zone' }, el('h2', {}, '책 지우기'), el('p', { class: 'muted' }, '책 정보 · 찍은 페이지 · 정리한 내용을 모두 지워요. 되돌릴 수 없어요.'),
        el('button', { class: 'btn btn-danger btn-sm', onclick: async () => {
          if (!(await confirmBox('책 지우기', `"${b.title}"을(를) 모두 지울까요?`, '모두 지우기', true))) return;
          const pages = await getPages(b.id); const patch = { [`books/${b.id}`]: null, [`pages/${b.id}`]: null, [`items/${b.id}`]: null, [`blobs/c_${b.id}`]: null };
          pages.forEach((p) => { patch[`blobs/${p.id}`] = null; patch[`blobs/o_${p.id}`] = null; });
          (await getItems(b.id)).forEach((it) => { if (it.d && it.d.fig && it.d.fig.key) patch[`blobs/${it.d.fig.key}`] = null; });
          await db().update(U(''), patch); toast('지웠어요', 'ok'); go('#/home');
        } }, '이 책 지우기')));
  }
  const E = PEB.esc;
  function printWords(b, words, test, S1) {
    const rows = words.map((w, i) => { const d = w.d || {}; return `<tr><td>${i + 1}</td><td><b>${E(d.word)}</b>${d.pron ? `<div class="muted">${E(d.pron)}</div>` : ''}</td><td>${E(d.pos)}</td>${test ? '<td style="height:26px"></td>' : `<td>${E(d.meaning)}${d.example ? `<div class="muted">${E(d.example)}</div>` : ''}</td><td>${E(d.etym)}</td>`}</tr>`; }).join('');
    PEB.printHtml(b.title + (test ? ' 단어 시험' : ' 단어장'), `<h1>${E(b.title)}${S1 ? ' · ' + E(S1.name) : ''} — ${test ? '단어 시험' : '단어장'}</h1><p class="muted">${E([b.subject, b.level].filter(Boolean).join(' · '))} · ${words.length}단어${test ? ' · 이름: ______________ 점수: ______' : ''}</p><table><thead><tr><th style="width:34px">#</th><th style="width:26%">단어</th><th style="width:50px">품사</th>${test ? '<th>뜻</th>' : '<th>뜻 · 예문</th><th style="width:26%">어원</th>'}</tr></thead><tbody>${rows}</tbody></table>`);
  }
  function printBlocks(b, its, area, answers, S1) {
    const C = I.CIRC; let n = 0;
    const qHtml = (q) => { n++; return answers ? `<li><b>${E(q.no || n)}.</b> ${/^\d+$/.test(q.answer) && arr(q.choices).length ? C[Number(q.answer) - 1] || E(q.answer) : E(q.answer || '—')}${q.explain ? `<div class="muted pre">${E(q.explain)}</div>` : ''}</li>` : `<li class="q"><div class="pre">${q.no ? `<b>${E(q.no)}.</b> ` : ''}${E(q.stem)}</div>${arr(q.choices).length ? `<ol class="ch">${arr(q.choices).map((c, i) => `<li>${C[i] || i + 1} ${E(c)}</li>`).join('')}</ol>` : ''}</li>`; };
    const parts = its.map((it) => { const d = it.d || {};
      if (it.area === 'problem') return `<ol class="qs">${qHtml(d)}</ol>`;
      if (it.area === 'grammar') return `<h2>${E(d.title || '문법')}</h2>${answers ? '' : `${d.point ? `<p><b>${E(d.point)}</b></p>` : ''}${d.explanation ? `<div class="pre box">${E(d.explanation)}</div>` : ''}${arr(d.table).length ? `<table>${arr(d.table).map((r, i) => `<tr>${arr(r).map((c) => (i ? `<td>${E(c)}</td>` : `<th>${E(c)}</th>`)).join('')}</tr>`).join('')}</table>` : ''}${arr(d.examples).length ? `<ul>${arr(d.examples).map((x) => `<li>${x.wrong ? '<s>' : ''}${E(x.en)}${x.wrong ? '</s> ✗' : ''} <span class="muted">${E(x.ko)}</span></li>`).join('')}</ul>` : ''}`}<ol class="qs">${arr(d.questions).map(qHtml).join('')}</ol>`;
      const text = it.area === 'listening' ? d.script : d.passage;
      return `<h2>${E(d.title || AREAS[it.area])}</h2>${!answers && text ? `<div class="pre box">${E(text)}</div>` : ''}<ol class="qs">${arr(d.questions).map(qHtml).join('')}</ol>`; }).join('');
    PEB.printHtml(b.title + (answers ? ' 답지' : ''), `<h1>${E(b.title)}${S1 ? ' · ' + E(S1.name) : ''}${answers ? ' — 정답 · 해설' : ''}</h1><p class="muted">${E([b.subject, b.level, area ? AREAS[area] : ''].filter(Boolean).join(' · '))}</p>${parts}`, '.box{border:1px solid #ccc;padding:10px 12px;margin:6px 0 10px}.qs{list-style:none;padding:0}.q{margin:10px 0;break-inside:avoid}.ch{list-style:none;padding-left:14px;margin:4px 0}');
  }

  /* ---------- 시작 ---------- */
  (async () => {
    const u = await waitAuth();
    if (!u) return landing();
    S.user = { uid: u.uid, email: u.email || '', displayName: u.displayName || '' };
    g.palAuth.onAuthStateChanged((x) => { if (!x && S.user) location.reload(); });
    await PEB.checkAdmin().catch(() => {});
    PEB.raw().set('paledubook/people/' + u.uid, { name: PEB.userName(), email: S.user.email, at: Date.now() }).catch(() => {}); // 기록 · 관리자 화면에 이름이 보이게
    shell();
    if (!location.hash) location.hash = '#/home'; else PEB.render();
  })();
})(window);

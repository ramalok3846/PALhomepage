/* PAL Edu Book — 시작 · 로그인 · 책장 · 책 등록 · 스캔 · 페이지 · AI 정리 · 내보내기 */
(function (g) {
  'use strict';
  const PEB = g.PEB, { $, el, mount, toast, modal, confirmBox, fld, busy, fmtDate, rid, list, arr, AREAS, AREA_VIEW, SUBJECTS, SUBJECT_AREAS, LEVELS, SUBJ_COLOR, db, U, S, route, go, head, tabs } = PEB;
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
        el('nav', { class: 'nav', 'aria-label': '메뉴' }, [['home', '내 책장'], ['new', '새 책 등록'], ['guide', '사용 방법']].map(([r, t]) => el('a', { href: '#/' + r, 'data-r': r }, t))),
        el('div', { class: 'side-foot' }, el('span', { class: 'faint' }, S.user.email), el('div', { class: 'row' }, el('a', { href: '/palacademy/', class: 'faint' }, 'PAL 아카데미'), el('a', { href: '#', class: 'faint', onclick: logout }, '로그아웃')))),
      el('main', { id: 'main', class: 'main', tabindex: '-1' })));
  }

  /* ---------- 데이터 ---------- */
  const getBooks = async () => list(await db().get(U('books'))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const getPages = async (bid) => list(await db().get(U('pages/' + bid))).sort((a, b) => (a.ord || 0) - (b.ord || 0));
  const getItems = async (bid) => list(await db().get(U('items/' + bid))).sort((a, b) => (a.ord || 0) - (b.ord || 0));
  const touch = (bid, patch) => db().update(U('books/' + bid), Object.assign({ updatedAt: Date.now() }, patch || {}));
  async function recount(bid) { const [p, it] = await Promise.all([db().get(U('pages/' + bid)), db().get(U('items/' + bid))]); await touch(bid, { pages: Object.keys(p || {}).length, items: Object.keys(it || {}).length }); }
  const metaLine = (b) => [b.subject, b.level, AREAS[b.area]].filter(Boolean);
  function coverNode(b, cls) {
    if (b.coverThumb) return el('img', { class: 'bk-cover ' + (cls || ''), src: b.coverThumb, alt: b.title + ' 표지' });
    return el('div', { class: 'bk-cover bk-blank ' + (cls || ''), style: { background: SUBJ_COLOR[b.subject] || '#5B6B7F' } }, el('b', {}, b.title), el('span', {}, metaLine(b).join(' · ')));
  }

  /* ---------- 책장 ---------- */
  route('home', async (main) => {
    mount(main, el('div', { class: 'empty' }, el('div', { class: 'spinner', style: 'margin:0 auto' })));
    const books = await getBooks(); let cur = '';
    const grid = el('div', { class: 'bk-grid' });
    const draw = () => mount(grid, books.filter((b) => !cur || b.subject === cur).map((b) => el('a', { class: 'bk-card', href: '#/book/' + b.id }, coverNode(b),
      el('div', { class: 'bk-info' }, el('b', { class: 'bk-title' }, b.title), el('div', { class: 'faint bk-sub' }, b.author || ''), el('div', {}, metaLine(b).map((t) => el('span', { class: 'tag' }, t))), el('div', { class: 'faint bk-sub' }, `${b.pages || 0}쪽 · 정리 ${b.items || 0}개`)))),
    el('button', { class: 'bk-card bk-add', type: 'button', onclick: () => go('#/new') }, el('span', { class: 'bk-plus' }, '+'), '새 책 등록'));
    const subs = SUBJECTS.filter((s) => books.some((b) => b.subject === s));
    mount(main, head('내 책장', 'PAL Edu Book', el('button', { class: 'btn btn-primary', onclick: () => go('#/new') }, '새 책 등록')),
      books.length ? null : steps(),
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
  route('new', async (main) => { mount(main, head('새 책 등록', 'PAL Edu Book')); bookForm(main, null); });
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
    const drawAreas = () => { const s = subject.value, cur = area.value || b.area; mount(area, (SUBJECT_AREAS[s] || Object.keys(AREAS)).map((k) => el('option', { value: k, selected: cur === k }, AREAS[k] + (s === '영어' && k === 'word' ? ' (단어장)' : '')))); mount(levels, (LEVELS[s] || LEVELS['']).map((v) => el('option', { value: v }))); };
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
    const shoot = (files) => PEB.scan.open({ title: '표지 찍기', single: true, files, onSave: async (c) => { coverCanvas = PEB.scan.fit(c, 1000); coverThumb = PEB.thumbOf(c, 260); drawCover(); } });
    const pick = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: (e) => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) shoot(f); } });
    drawCover();
    const save = el('button', { class: 'btn btn-primary', type: 'button', onclick: (e) => busy(e.currentTarget, async () => {
      if (!title.value.trim()) { title.focus(); return toast('책 제목을 입력해 주세요', 'err'); }
      const now = Date.now(), bid = b.id || rid(14);
      const rec = { title: title.value.trim(), author: author.value.trim(), publisher: publisher.value.trim(), subject: subject.value, level: level.value.trim(), area: area.value, memo: memo.value.trim(), updatedAt: now };
      if (coverCanvas) { await PEB.putImage('c_' + bid, coverCanvas, 0.85); PEB.dropImage('c_' + bid); rec.cover = true; rec.coverThumb = coverThumb; }
      if (b.id) await db().update(U('books/' + bid), rec);
      else await db().set(U('books/' + bid), Object.assign({ createdAt: now, pages: 0, items: 0, pageSeq: 0, cover: false, coverThumb: '' }, rec));
      toast(b.id ? '책 정보를 고쳤어요' : '책을 등록했어요. 이제 페이지를 찍어 보세요', 'ok');
      if (b.id && host.__close) host.__close(); go('#/book/' + bid);
    }) }, b.id ? '저장' : '등록');
    const form = el('div', { class: 'card sec bk-form' },
      el('div', { class: 'bk-form-g' },
        el('div', {}, cov, el('div', { class: 'row', style: 'margin-top:8px;justify-content:center' }, el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => shoot() }, '표지 찍기'), el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => pick.click() }, '사진 고르기'), pick), el('div', { class: 'center', style: 'margin-top:6px' }, aiBtn)),
        el('div', {}, fld('책 제목', title), el('div', { class: 'grid g2' }, fld('저자', author), fld('출판사', publisher)),
          el('div', { class: 'grid g3' }, fld('과목', subject), fld('과정 · 학년', level), fld('영역', area)), levels,
          fld('메모', memo, '영역은 AI 정리 방식을 정해요 — 단어: 단어장(뜻·예문·어원) / 리스닝: 대본 원문·문제 / 리딩: 지문·문제 / 문제: 문제·정답·해설'),
          el('div', { class: 'row', style: 'margin-top:8px' }, save))));
    host.appendChild(form);
    return form;
  }
  function editBookModal(b) {
    const host = el('div'); bookForm(host, b);
    const pr = modal('책 정보', host, [{ label: '닫기' }], { wide: true, nofocus: true }); host.__close = pr.close;
  }

  /* ---------- 페이지 저장 (스캔 결과) ---------- */
  async function addPage(bid, canvas, info) {
    const b = await db().get(U('books/' + bid)); const ord = (Number(b && b.pageSeq) || 0) + 1;
    const pid = rid(14);
    await PEB.putImage(pid, canvas, 0.86);
    await db().set(U(`pages/${bid}/${pid}`), { ord, thumb: PEB.thumbOf(canvas, 180), w: canvas.width, h: canvas.height, mode: (info && info.mode) || '', at: Date.now(), done: 0 });
    await touch(bid, { pageSeq: ord, pages: (Number(b && b.pages) || 0) + 1 });
    return pid;
  }
  function scanInto(b, files, after) {
    PEB.scan.open({ title: b.title + ' · 페이지 스캔', files, onSave: (c, info) => addPage(b.id, c, info), onClose: (n) => { if (n) toast(`${n}쪽을 저장했어요`, 'ok'); after && after(n); } });
  }

  /* ---------- AI 정리 ---------- */
  async function extractPage(b, p, area) {
    area = area || b.area || 'word';
    let data = await PEB.getImage64(p.id); if (!data) throw new Error('페이지 그림이 없어요');
    if (data.length > 3800000) { const im = await PEB.loadImage(await PEB.imageUrl(p.id)); data = PEB.scan.fit(im, 1500).toDataURL('image/jpeg', 0.8).split(',')[1]; }
    const r = await PEB.ai('extract', { area, subject: b.subject, level: b.level, title: b.title, file: { mime: 'image/jpeg', data } });
    const rows = area === 'word' ? arr(r.words) : area === 'listening' ? arr(r.listenings) : area === 'reading' ? arr(r.readings) : arr(r.problems);
    // 이 페이지에서 같은 영역으로 정리했던 것은 새 결과로 바꿔요
    const old = list(await db().get(U('items/' + b.id))).filter((it) => it.page === p.id && it.area === area);
    const patch = {}; old.forEach((it) => { patch[it.id] = null; });
    rows.forEach((d, i) => { patch[rid(14)] = { area, page: p.id, ord: (p.ord || 0) * 1000 + i, at: Date.now(), d }; });
    await db().update(U('items/' + b.id), patch);
    await db().update(U(`pages/${b.id}/${p.id}`), { done: rows.length, area });
    await recount(b.id);
    return rows.length;
  }
  async function extractAll(b, pages, btn) {
    const todo = pages.filter((p) => !p.done); if (!todo.length) return toast('모든 페이지를 이미 정리했어요', 'ok');
    if (!(await confirmBox('AI 정리', `정리하지 않은 ${todo.length}쪽을 ${AREAS[b.area] || '단어'} 영역으로 차례로 정리할까요? (쪽마다 AI 1회)`, '정리 시작'))) return;
    let n = 0, fail = 0;
    await busy(btn, async () => { for (const p of todo) { toast(`정리하는 중… ${p.ord}쪽 (${n + fail + 1}/${todo.length})`); try { await extractPage(b, p); n++; } catch (e) { fail++; toast(`${p.ord}쪽: ${e.message}`, 'err'); if (/한도|limit|키|key/i.test(e.message)) break; } } });
    toast(`${n}쪽을 정리했어요${fail ? ` (실패 ${fail}쪽)` : ''}`, n ? 'ok' : 'warn'); PEB.render();
  }

  /* ---------- 책 화면 ---------- */
  route('book', async (main, [bid, tab0]) => {
    const b0 = await db().get(U('books/' + bid)); if (!b0) return mount(main, el('div', { class: 'card empty' }, '책을 찾지 못했어요. ', el('a', { href: '#/home' }, '책장으로')));
    const b = Object.assign({ id: bid }, b0);
    const [pages, items] = await Promise.all([getPages(bid), getItems(bid)]);
    let tab = tab0 || (items.length ? 'content' : 'pages');
    const pick = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) scanInto(b, f, () => go('#/book/' + bid + '/pages')); } });
    const body = el('div');
    const top = el('div', { class: 'bk-head' }, coverNode(b, 'sm'),
      el('div', { class: 'grow' }, el('div', { class: 'kicker' }, el('a', { href: '#/home' }, '내 책장'), ' / ', b.subject || ''), el('h1', {}, b.title),
        el('div', { class: 'muted' }, [b.author, b.publisher].filter(Boolean).join(' · ')), el('div', { style: 'margin-top:4px' }, metaLine(b).map((t) => el('span', { class: 'tag', style: 'margin-right:4px' }, t)), el('span', { class: 'faint' }, ` ${pages.length}쪽 · 정리 ${items.length}개`))),
      el('div', { class: 'row bk-acts' }, el('button', { class: 'btn btn-primary', onclick: () => scanInto(b, null, () => go('#/book/' + bid + '/pages')) }, '페이지 스캔'), el('button', { class: 'btn btn-ghost', onclick: () => pick.click() }, '사진 올리기'), pick, el('button', { class: 'btn btn-ghost', onclick: () => editBookModal(b) }, '책 정보')));
    const T = [['content', '정리한 내용' + (items.length ? ` ${items.length}` : '')], ['pages', `페이지 ${pages.length}`], ['export', '내보내기 · PAL 아카데미']];
    mount(main, top, tabs(T, tab, (k) => { tab = k; history.replaceState(null, '', '#/book/' + bid + '/' + k); draw(); }), body);
    function draw() { if (tab === 'pages') pagesTab(body, b, pages); else if (tab === 'export') exportTab(body, b, items); else contentTab(body, b, items, pages); }
    draw();
  });

  function pagesTab(host, b, pages) {
    if (!pages.length) return mount(host, el('div', { class: 'card empty' }, el('p', {}, '아직 찍은 페이지가 없어요.'), el('button', { class: 'btn btn-primary', onclick: () => scanInto(b, null, () => PEB.render()) }, '페이지 스캔 시작')));
    const todo = pages.filter((p) => !p.done).length;
    mount(host, el('div', { class: 'row between toolbar' }, el('span', { class: 'muted' }, `페이지 ${pages.length}쪽 · 정리 안 한 쪽 ${todo}`),
      el('button', { class: 'btn btn-ghost btn-sm', disabled: !todo, onclick: (e) => extractAll(b, pages, e.currentTarget) }, `정리 안 한 ${todo}쪽 모두 AI 정리`)),
    el('div', { class: 'pg-grid' }, pages.map((p) => el('a', { class: 'pg-card', href: `#/page/${b.id}/${p.id}` }, el('img', { src: p.thumb, alt: p.ord + '쪽', loading: 'lazy' }), el('div', { class: 'row between' }, el('b', {}, p.ord + '쪽'), p.done ? el('span', { class: 'pill live' }, `${AREAS[p.area] || ''} ${p.done}`) : el('span', { class: 'pill' }, '정리 전'))))));
  }

  function contentTab(host, b, items, pages) {
    if (!items.length) return mount(host, el('div', { class: 'card empty' }, el('p', {}, '아직 정리한 내용이 없어요. 페이지를 찍은 뒤 AI로 정리하거나 직접 추가해요.'),
      el('div', { class: 'row', style: 'justify-content:center' }, pages.length ? el('button', { class: 'btn btn-primary', onclick: (e) => extractAll(b, pages, e.currentTarget) }, '모든 페이지 AI 정리') : null, el('button', { class: 'btn btn-ghost', onclick: () => addManual(b, b.area || 'word', '') }, '직접 추가'))));
    const areas = Object.keys(AREAS).filter((a) => items.some((it) => it.area === a));
    let cur = areas.includes(b.area) ? b.area : areas[0];
    const inner = el('div');
    const draw = () => { const its = items.filter((it) => it.area === cur); if (cur === 'word') wordsView(inner, b, its); else blocksView(inner, b, its, cur); };
    mount(host, areas.length > 1 ? tabs(areas.map((a) => [a, AREA_VIEW[a] + ' ' + items.filter((it) => it.area === a).length]), cur, (k) => { cur = k; draw(); }) : null, inner);
    draw();
  }
  const pageOf = (pages, pid) => pages && pages.find((p) => p.id === pid);
  function itemTools(b, it) {
    return el('span', { class: 'row eb-tools' },
      el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: async () => { const d = await I.editItem(it.area, it.d); if (!d) return; await db().update(U(`items/${b.id}/${it.id}`), { d }); toast('고쳤어요', 'ok'); PEB.render(); } }, '고치기'),
      el('button', { class: 'btn btn-danger btn-xs', type: 'button', onclick: async () => { if (!(await confirmBox('지우기', '이 내용을 지울까요?', '지우기', true))) return; await db().remove(U(`items/${b.id}/${it.id}`)); if (it.page) { const p = await db().get(U(`pages/${b.id}/${it.page}`)); if (p) await db().update(U(`pages/${b.id}/${it.page}`), { done: Math.max(0, (p.done || 1) - 1) }); } await recount(b.id); PEB.render(); } }, '지우기'));
  }
  async function addManual(b, area, pid) {
    const d = await I.editItem(area, null); if (!d) return;
    let ord = Date.now() % 1e9; if (pid) { const p = await db().get(U(`pages/${b.id}/${pid}`)); ord = (p.ord || 0) * 1000 + 900 + Math.floor(Math.random() * 99); await db().update(U(`pages/${b.id}/${pid}`), { done: (p.done || 0) + 1, area: p.area || area }); }
    await db().set(U(`items/${b.id}/${rid(14)}`), { area, page: pid || '', ord, at: Date.now(), d }); await recount(b.id); toast('추가했어요', 'ok'); PEB.render();
  }

  function wordsView(host, b, words) {
    let q = '', unit = '', hide = '';
    const units = Array.from(new Set(words.map((w) => (w.d || {}).unit).filter(Boolean)));
    const search = el('input', { type: 'search', placeholder: '단어 · 뜻 · 어원 찾기', oninput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); } });
    const unitSel = units.length > 1 ? el('select', { onchange: (e) => { unit = e.target.value; draw(); } }, el('option', { value: '' }, '전체 Day · Unit'), units.map((u) => el('option', { value: u }, u))) : null;
    const hideSel = el('select', { onchange: (e) => { hide = e.target.value; draw(); }, title: '가리고 외우기' }, el('option', { value: '' }, '모두 보기'), el('option', { value: 'm' }, '뜻 가리기'), el('option', { value: 'w' }, '단어 가리기'));
    const listBox = el('div', { class: 'eb-words' }), cnt = el('span', { class: 'faint' });
    const shown = () => words.filter((w) => { const d = w.d || {}; if (unit && d.unit !== unit) return false; if (!q) return true; return [d.word, d.meaning, d.etym, d.example].join(' ').toLowerCase().includes(q); });
    const draw = () => { const s = shown(); cnt.textContent = `${s.length}단어`; mount(listBox, s.map((it) => I.wordRow(it, { hide, tools: itemTools(b, it) }))); };
    mount(host, el('div', { class: 'row toolbar' }, search, unitSel, hideSel, cnt, el('span', { class: 'grow' }),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => I.flashcards(shown()) }, '암기 카드'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printWords(b, shown(), true) }, '단어 시험지'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addManual(b, 'word', '') }, '+ 단어')), listBox);
    draw();
  }
  function blocksView(host, b, its, area) {
    mount(host, el('div', { class: 'row toolbar' }, el('span', { class: 'faint' }, `${its.length}개`), el('span', { class: 'grow' }),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printBlocks(b, its, area, false) }, '문제지 인쇄'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printBlocks(b, its, area, true) }, '답지 인쇄'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addManual(b, area, '') }, '+ 직접 추가')),
    its.map((it) => I.blockCard(it, { tools: itemTools(b, it) })));
  }

  /* ---------- 페이지 화면 ---------- */
  route('page', async (main, [bid, pid]) => {
    const b0 = await db().get(U('books/' + bid)); if (!b0) return go('#/home');
    const b = Object.assign({ id: bid }, b0), pages = await getPages(bid), i = pages.findIndex((p) => p.id === pid), p = pages[i];
    if (!p) return go('#/book/' + bid + '/pages');
    const items = (await getItems(bid)).filter((it) => it.page === pid);
    const img = el('img', { class: 'pg-img', alt: p.ord + '쪽', src: p.thumb });
    PEB.imageUrl(pid).then((u) => { if (u) img.src = u; }).catch(() => {});
    const areaSel = el('select', { class: 'pg-area' }, (SUBJECT_AREAS[b.subject] || Object.keys(AREAS)).map((k) => el('option', { value: k, selected: (p.area || b.area) === k }, AREAS[k])));
    const nav = (k) => { const n = pages[i + k]; if (n) go(`#/page/${bid}/${n.id}`); };
    const onKey = (e) => { if (/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName) || document.querySelector('.m-wrap,.sc-root')) return; if (e.key === 'ArrowRight') nav(1); if (e.key === 'ArrowLeft') nav(-1); };
    document.addEventListener('keydown', onKey); PEB.onLeave(() => document.removeEventListener('keydown', onKey));
    const rotateImg = async (d) => { const im = await PEB.loadImage(await PEB.imageUrl(pid)); const c = PEB.scan.rotate(PEB.scan.fit(im, 4000), d); await PEB.putImage(pid, c, 0.86); PEB.dropImage(pid); await db().update(U(`pages/${bid}/${pid}`), { thumb: PEB.thumbOf(c, 180), w: c.width, h: c.height }); PEB.render(); };
    mount(main,
      el('div', { class: 'phead' }, el('div', { class: 'grow' }, el('div', { class: 'kicker' }, el('a', { href: '#/home' }, '내 책장'), ' / ', el('a', { href: `#/book/${bid}/pages` }, b.title)), el('h1', {}, `${p.ord}쪽`)),
        el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', disabled: i <= 0, onclick: () => nav(-1) }, '← 이전'), el('span', { class: 'faint' }, `${i + 1} / ${pages.length}`), el('button', { class: 'btn btn-ghost btn-sm', disabled: i >= pages.length - 1, onclick: () => nav(1) }, '다음 →'))),
      el('div', { class: 'pg-wrap' },
        el('div', { class: 'pg-left' }, el('div', { class: 'pg-imgbox' }, img),
          el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, () => rotateImg(-1)) }, '↺ 회전'), el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, () => rotateImg(1)) }, '↻ 회전'),
            el('a', { class: 'btn btn-ghost btn-sm', href: '#', onclick: async (e) => { e.preventDefault(); const u = await PEB.imageUrl(pid); const a = el('a', { href: u, download: `${b.title}-${p.ord}쪽.jpg` }); document.body.appendChild(a); a.click(); a.remove(); } }, '그림 받기'),
            el('span', { class: 'grow' }),
            el('button', { class: 'btn btn-danger btn-sm', onclick: async () => {
              if (!(await confirmBox('페이지 지우기', `${p.ord}쪽과 이 쪽에서 정리한 내용 ${items.length}개를 지울까요?`, '지우기', true))) return;
              const patch = {}; items.forEach((it) => { patch[`items/${bid}/${it.id}`] = null; }); patch[`pages/${bid}/${pid}`] = null; patch[`blobs/${pid}`] = null;
              await db().update(U(''), patch); PEB.dropImage(pid); await recount(bid); toast('지웠어요', 'ok'); go(`#/book/${bid}/pages`);
            } }, '지우기'))),
        el('div', { class: 'pg-right' },
          el('div', { class: 'card sec' }, el('div', { class: 'row' }, el('b', { class: 'grow' }, 'AI 정리'), areaSel,
            el('button', { class: 'btn btn-primary btn-sm', onclick: (e) => busy(e.currentTarget, async () => {
              if (items.length && !(await confirmBox('다시 정리', `이 쪽의 ${AREAS[areaSel.value]} 내용을 새로 정리한 결과로 바꿀까요?`, '바꾸기'))) return;
              const n = await extractPage(b, p, areaSel.value); toast(n ? `${n}개를 정리했어요` : '정리할 내용을 찾지 못했어요', n ? 'ok' : 'warn'); PEB.render();
            }) }, items.length ? '다시 정리' : '정리하기')),
          el('p', { class: 'faint', style: 'margin:6px 0 0;font-size:.82rem' }, { word: '단어 · 발음 · 뜻 · 예문 · 어원 · 유의어를 뽑아요.', listening: '대본 원문(화자 표시) · 해석 · 어휘 · 문제를 옮겨요.', reading: '지문 원문 · 해석 · 어휘 · 문제를 옮겨요.', problem: '문제 · 보기 · 정답 · 해설을 옮겨요 (수식 LaTeX).' }[areaSel.value] || '')),
          el('div', { class: 'row between', style: 'margin:4px 0 8px' }, el('b', {}, `이 쪽 내용 ${items.length}`), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addManual(b, areaSel.value, pid) }, '+ 직접 추가')),
          items.length ? items.map((it) => I.itemNode(it, { tools: itemTools(b, it) })) : el('div', { class: 'card empty faint' }, '아직 정리하지 않았어요.'))));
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
          el('a', { class: 'btn btn-ghost btn-sm', href: '/palacademy/' }, 'PAL 아카데미 열기')),
        el('div', { class: 'card sec' }, el('h2', {}, '파일로 받기'),
          el('div', { class: 'col-btns' },
            el('button', { class: 'btn btn-ghost', disabled: !items.length, onclick: () => PEB.download(`${b.title}.paledubook.json`, JSON.stringify(bookJson(b, items), null, 1), 'application/json') }, '전체 내용 (JSON)'),
            el('button', { class: 'btn btn-ghost', disabled: !words.length, onclick: () => PEB.csv(`${b.title}-단어장.csv`, [['단어', '발음', '품사', '뜻', '예문', '예문 해석', '어원', '유의어', '반의어', 'Day·Unit']].concat(words.map((w) => { const d = w.d || {}; return [d.word, d.pron, d.pos, d.meaning, d.example, d.exampleKo, d.etym, arr(d.syn).join(', '), arr(d.ant).join(', '), d.unit]; }))) }, '단어장 (엑셀 CSV)'),
            el('button', { class: 'btn btn-ghost', disabled: !words.length, onclick: () => printWords(b, words, false) }, '단어장 인쇄'),
            el('button', { class: 'btn btn-ghost', disabled: !words.length, onclick: () => printWords(b, words, true) }, '단어 시험지 인쇄 (뜻 쓰기)'),
            el('button', { class: 'btn btn-ghost', disabled: !(cnt('listening') + cnt('reading') + cnt('problem')), onclick: () => printBlocks(b, items.filter((it) => it.area !== 'word'), '', false) }, '지문 · 문제지 인쇄'),
            el('button', { class: 'btn btn-ghost', disabled: !(cnt('listening') + cnt('reading') + cnt('problem')), onclick: () => printBlocks(b, items.filter((it) => it.area !== 'word'), '', true) }, '답지 인쇄')))),
      el('div', { class: 'card sec danger-zone' }, el('h2', {}, '책 지우기'), el('p', { class: 'muted' }, '책 정보 · 찍은 페이지 · 정리한 내용을 모두 지워요. 되돌릴 수 없어요.'),
        el('button', { class: 'btn btn-danger btn-sm', onclick: async () => {
          if (!(await confirmBox('책 지우기', `"${b.title}"을(를) 모두 지울까요?`, '모두 지우기', true))) return;
          const pages = await getPages(b.id); const patch = { [`books/${b.id}`]: null, [`pages/${b.id}`]: null, [`items/${b.id}`]: null, [`blobs/c_${b.id}`]: null };
          pages.forEach((p) => { patch[`blobs/${p.id}`] = null; });
          await db().update(U(''), patch); toast('지웠어요', 'ok'); go('#/home');
        } }, '이 책 지우기')));
  }
  const E = PEB.esc;
  function printWords(b, words, test) {
    const rows = words.map((w, i) => { const d = w.d || {}; return `<tr><td>${i + 1}</td><td><b>${E(d.word)}</b>${d.pron ? `<div class="muted">${E(d.pron)}</div>` : ''}</td><td>${E(d.pos)}</td>${test ? '<td style="height:26px"></td>' : `<td>${E(d.meaning)}${d.example ? `<div class="muted">${E(d.example)}</div>` : ''}</td><td>${E(d.etym)}</td>`}</tr>`; }).join('');
    PEB.printHtml(b.title + (test ? ' 단어 시험' : ' 단어장'), `<h1>${E(b.title)} — ${test ? '단어 시험' : '단어장'}</h1><p class="muted">${E([b.subject, b.level].filter(Boolean).join(' · '))} · ${words.length}단어${test ? ' · 이름: ______________ 점수: ______' : ''}</p><table><thead><tr><th style="width:34px">#</th><th style="width:26%">단어</th><th style="width:50px">품사</th>${test ? '<th>뜻</th>' : '<th>뜻 · 예문</th><th style="width:26%">어원</th>'}</tr></thead><tbody>${rows}</tbody></table>`);
  }
  function printBlocks(b, its, area, answers) {
    const C = I.CIRC; let n = 0;
    const qHtml = (q) => { n++; return answers ? `<li><b>${E(q.no || n)}.</b> ${/^\d+$/.test(q.answer) && arr(q.choices).length ? C[Number(q.answer) - 1] || E(q.answer) : E(q.answer || '—')}${q.explain ? `<div class="muted pre">${E(q.explain)}</div>` : ''}</li>` : `<li class="q"><div class="pre">${q.no ? `<b>${E(q.no)}.</b> ` : ''}${E(q.stem)}</div>${arr(q.choices).length ? `<ol class="ch">${arr(q.choices).map((c, i) => `<li>${C[i] || i + 1} ${E(c)}</li>`).join('')}</ol>` : ''}</li>`; };
    const parts = its.map((it) => { const d = it.d || {};
      if (it.area === 'problem') return `<ol class="qs">${qHtml(d)}</ol>`;
      const text = it.area === 'listening' ? d.script : d.passage;
      return `<h2>${E(d.title || AREAS[it.area])}</h2>${!answers && text ? `<div class="pre box">${E(text)}</div>` : ''}<ol class="qs">${arr(d.questions).map(qHtml).join('')}</ol>`; }).join('');
    PEB.printHtml(b.title + (answers ? ' 답지' : ''), `<h1>${E(b.title)}${answers ? ' — 정답 · 해설' : ''}</h1><p class="muted">${E([b.subject, b.level, area ? AREAS[area] : ''].filter(Boolean).join(' · '))}</p>${parts}`, '.box{border:1px solid #ccc;padding:10px 12px;margin:6px 0 10px}.qs{list-style:none;padding:0}.q{margin:10px 0;break-inside:avoid}.ch{list-style:none;padding-left:14px;margin:4px 0}');
  }

  /* ---------- 시작 ---------- */
  (async () => {
    const u = await waitAuth();
    if (!u) return landing();
    S.user = { uid: u.uid, email: u.email || '', displayName: u.displayName || '' };
    g.palAuth.onAuthStateChanged((x) => { if (!x && S.user) location.reload(); });
    shell();
    if (!location.hash) location.hash = '#/home'; else PEB.render();
  })();
})(window);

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
    const shoot = (files) => PEB.scan.open({ title: '표지 찍기', single: true, files, onSave: async (pg) => { const c = await PEB.scan.toCanvas(pg); coverCanvas = PEB.scan.fit(c, 1000); coverThumb = PEB.thumbOf(c, 260); drawCover(); } });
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

  /* ---------- 세션 (Day · Passage 처럼 책을 나눠 보기) ---------- */
  // books/{bid}/sessions/{sid} = {name, ord}   pages.session · items.session = sid ('' 는 세션 없음)
  const sessList = (b) => list(b.sessions).sort((x, y) => (x.ord || 0) - (y.ord || 0));
  const SKEY = (bid) => 'peb:sess:' + bid;
  const sessName = (b, n) => ({ word: 'Day ', grammar: 'Chapter ', reading: 'Passage ', listening: 'Lecture ' }[b.area] || '세션 ') + String(n).padStart(2, '0');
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
    await PEB.putB64(pid, data);
    const rec = { ord, thumb, w: pg.w, h: pg.h, mode: (info && info.mode) || '', session: (info && info.session) || '', at: Date.now(), done: 0 };
    await db().set(U(`pages/${b.id}/${pid}`), rec);
    ctr.saved++; await db().update(U('books/' + b.id), { pageSeq: ctr.seq, pages: ctr.pages0 + ctr.saved, updatedAt: Date.now() });
    if (info && info.ai) aiq.add(b, Object.assign({ id: pid }, rec), data);
    return pid;
  }
  async function scanInto(b, files, after, sess) {
    const fresh = (await db().get(U('books/' + b.id))) || {};
    const ctr = { seq: Number(fresh.pageSeq) || 0, pages0: Number(fresh.pages) || 0, saved: 0 };
    PEB.scan.open({ title: b.title, files, session: sess || null, onNewSession: () => newSession(b),
      ai: { on: localStorage.getItem('peb:liveai') === '1', onToggle: (v) => localStorage.setItem('peb:liveai', v ? '1' : '0') },
      onSave: (pg, info) => addPage(b, pg, info, ++ctr.seq, ctr), // ++ 는 부르는 순서대로 (찍은 순서)
      onClose: (n) => { if (n) toast(aiq.busy() ? `${n}쪽을 저장했어요. AI 정리는 뒤에서 계속돼요` : `${n}쪽을 저장했어요. "AI 돌리기"로 한 번에 정리해요`, 'ok'); after && after(n); } });
  }

  /* ---------- AI 정리 (AI 돌리기 · 여러 쪽을 동시에) ---------- */
  async function extractPage(b, p, area, data0) {
    area = area || b.area || 'word';
    let data = data0 || await PEB.getImage64(p.id); if (!data) throw new Error('페이지 그림이 없어요');
    if (data.length > 3800000) { const im = await PEB.loadImage(await PEB.imageUrl(p.id)); data = PEB.scan.fit(im, 1500).toDataURL('image/jpeg', 0.8).split(',')[1]; }
    const r = await PEB.ai('extract', { area, subject: b.subject, level: b.level, title: b.title, file: { mime: 'image/jpeg', data } });
    const rows = area === 'word' ? arr(r.words) : area === 'grammar' ? arr(r.grammars) : area === 'listening' ? arr(r.listenings) : area === 'reading' ? arr(r.readings) : arr(r.problems);
    // 이 페이지에서 같은 영역으로 정리했던 것은 새 결과로 바꿔요
    const old = list(await db().get(U('items/' + b.id))).filter((it) => it.page === p.id && it.area === area);
    const patch = {}; old.forEach((it) => { patch[it.id] = null; });
    rows.forEach((d, i) => { patch[rid(14)] = { area, page: p.id, session: p.session || '', ord: (p.ord || 0) * 1000 + i, at: Date.now(), d }; });
    await db().update(U('items/' + b.id), patch);
    await db().update(U(`pages/${b.id}/${p.id}`), { done: rows.length, area });
    return rows.length;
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
      { const bs = Array.from(st.books); st.total = st.ok = st.fail = st.items = 0; st.books.clear(); setTimeout(() => { if (!st.total) chip.hidden = true; }, 4000); Promise.all(bs.map((b) => recount(b.id))).then(() => { if (!document.querySelector('.m-wrap,.sc-root') && /^#\/(book|page)\//.test(location.hash)) PEB.render(true); }); }
    };
    let rt = 0; // 쪽이 끝날 때마다 책 화면을 살짝 늦춰 새로 그려요 (창이 열려 있으면 건너뛰어요)
    const refresh = () => { clearTimeout(rt); rt = setTimeout(() => { if (!document.querySelector('.m-wrap,.sc-root') && /^#\/book\//.test(location.hash)) PEB.render(true); }, 1200); };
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
    const areaSel = el('select', {}, (SUBJECT_AREAS[b.subject] || Object.keys(AREAS)).map((k) => el('option', { value: k, selected: b.area === k }, AREAS[k])));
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
    problem: ['빠진 정답 · 해설 채우기', '해설을 단계별로 자세히', '수식을 LaTeX 로 정리', '난이도 다시 매기기'],
  };
  const BATCH = { word: 30, grammar: 4, reading: 4, listening: 4, problem: 15 };
  function reviseAI(b, its, area) {
    its = its.filter((it) => it.area === area); if (!its.length) return toast('고칠 내용이 없어요', 'warn');
    const ins = el('textarea', { rows: 3, maxlength: 1500, placeholder: '예: 뜻을 짧게 줄이고, 어원이 빈 단어는 채워 줘' });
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
          const r = await PEB.ai('revise', { area, subject: b.subject, level: b.level, title: b.title, instruction: ins.value.trim(), items: gr.map((it) => ({ id: it.id, d: it.d || {} })) });
          arr(r.items).forEach((x) => {
            if (x.id && byId.has(x.id)) { const it = byId.get(x.id); before[x.id] = it; const d = Object.assign({}, it.d, x.d); patch[x.id + '/d'] = d; it.d = d; ch++; }
            else if (!x.id) { const nid = rid(14), last = gr[gr.length - 1]; before[nid] = null; patch[nid] = { area, page: last.page || '', session: last.session || '', ord: (last.ord || 0) + 0.5 + add, at: Date.now(), d: x.d }; add++; }
          });
          arr(r.remove).forEach((id) => { if (byId.has(id)) { before[id] = byId.get(id); patch[id] = null; del++; } });
        } catch (e) { fail++; toast(e.message, 'err'); }
      }, () => false);
      if (Object.keys(patch).length) await db().update(U('items/' + b.id), patch);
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
    const b0 = await db().get(U('books/' + bid)); if (!b0) return mount(main, el('div', { class: 'card empty' }, '책을 찾지 못했어요. ', el('a', { href: '#/home' }, '책장으로')));
    const b = Object.assign({ id: bid }, b0);
    const [pages, items] = await Promise.all([getPages(bid), getItems(bid)]);
    let tab = tab0 || (items.length ? 'content' : 'pages');
    let ss = sessList(b), cur = localStorage.getItem(SKEY(bid)) || ''; if (cur && !ss.some((x) => x.id === cur)) cur = '';
    const curSess = () => ss.find((x) => x.id === cur) || null;
    const inSess = (x) => !cur || (x.session || '') === cur;
    const scanSess = () => curSess() || (ss.length ? ss[ss.length - 1] : null);
    const pick = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) scanInto(b, f, () => go('#/book/' + bid + '/pages'), scanSess()); } });
    const body = el('div'), sbar = el('div', { class: 'ss-bar' }), aiBtn = el('button', { class: 'btn btn-primary', onclick: () => runAI(b, pages.filter(inSess), curSess() ? curSess().name : '책 전체') });
    const top = el('div', { class: 'bk-head' }, coverNode(b, 'sm'),
      el('div', { class: 'grow' }, el('div', { class: 'kicker' }, el('a', { href: '#/home' }, '내 책장'), ' / ', b.subject || ''), el('h1', {}, b.title),
        el('div', { class: 'muted' }, [b.author, b.publisher].filter(Boolean).join(' · ')), el('div', { style: 'margin-top:4px' }, metaLine(b).map((t) => el('span', { class: 'tag', style: 'margin-right:4px' }, t)), el('span', { class: 'faint' }, ` ${pages.length}쪽 · 정리 ${items.length}개`))),
      el('div', { class: 'row bk-acts' }, el('button', { class: 'btn btn-ghost', onclick: () => scanInto(b, null, () => go('#/book/' + bid + '/pages'), scanSess()) }, '페이지 스캔'), el('button', { class: 'btn btn-ghost', onclick: () => pick.click() }, '사진 올리기'), pick, aiBtn, el('button', { class: 'btn btn-ghost', onclick: () => editBookModal(b) }, '책 정보')));
    const T = [['content', '정리한 내용'], ['pages', '페이지'], ['export', '내보내기 · PAL 아카데미']];
    const drawSbar = () => {
      const n = (sid) => items.filter((it) => (it.session || '') === sid).length, pn = (sid) => pages.filter((p) => (p.session || '') === sid).length;
      const chip = (sid, name, sub) => el('button', { class: 'ss-chip' + (cur === sid ? ' on' : ''), type: 'button', onclick: () => { cur = sid; localStorage.setItem(SKEY(bid), sid); drawSbar(); draw(); } }, el('b', {}, name), el('span', {}, sub));
      const loose = pages.filter((p) => !p.session).length + items.filter((it) => !it.session).length;
      mount(sbar, chip('', '전체', `${pages.length}쪽 · ${items.length}`), ss.map((x) => chip(x.id, x.name, `${pn(x.id)}쪽 · ${n(x.id)}`)),
        el('button', { class: 'ss-chip add', type: 'button', onclick: async () => { const s2 = await askSession(b); if (s2) { ss = sessList(b); cur = s2.id; localStorage.setItem(SKEY(bid), cur); drawSbar(); draw(); } } }, '+ 세션'),
        ss.length || loose ? el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: () => manageSessions(b, items, pages) }, '세션 관리') : null);
      const todo = pages.filter(inSess).filter((p) => !p.done).length;
      aiBtn.textContent = todo ? `AI 돌리기 (${todo}쪽)` : 'AI 돌리기';
    };
    mount(main, top, sbar, tabs(T, tab, (k) => { tab = k; history.replaceState(null, '', '#/book/' + bid + '/' + k); draw(); }), body);
    function draw() {
      const P = pages.filter(inSess), IT = items.filter(inSess), S1 = curSess();
      if (tab === 'pages') pagesTab(body, b, P, ss, S1); else if (tab === 'export') exportTab(body, b, items); else contentTab(body, b, IT, P, S1);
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
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { sel.clear(); draw(); } }, '고르기 취소'));
    };
    const draw = () => { mount(grid, pages.map((p) => el('div', { class: 'pg-card' + (sel.has(p.id) ? ' sel' : '') },
      el('label', { class: 'pg-check', title: '고르기' }, el('input', { type: 'checkbox', checked: sel.has(p.id), onchange: (e) => { if (e.target.checked) sel.add(p.id); else sel.delete(p.id); draw(); } })),
      el('a', { href: `#/page/${b.id}/${p.id}` }, el('img', { src: p.thumb, alt: p.ord + '쪽', loading: 'lazy' })),
      el('div', { class: 'row between' }, el('b', {}, p.ord + '쪽'), p.done ? el('span', { class: 'pill live' }, `${AREAS[p.area] || ''} ${p.done}`) : el('span', { class: 'pill' }, '정리 전')),
      !S1 && p.session ? el('span', { class: 'faint', style: 'font-size:.75rem' }, sname(p.session)) : null))); drawSel(); };
    const todo = pages.filter((p) => !p.done).length;
    mount(host, el('div', { class: 'row between toolbar' }, el('span', { class: 'muted' }, `${S1 ? S1.name + ' · ' : ''}${pages.length}쪽 · 정리 안 한 쪽 ${todo}`),
      el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { if (sel.size === pages.length) sel.clear(); else pages.forEach((p) => sel.add(p.id)); draw(); } }, '모두 고르기'))), selBar, grid);
    draw();
  }

  function contentTab(host, b, items, pages, S1) {
    if (!items.length) return mount(host, el('div', { class: 'card empty' }, el('p', {}, (S1 ? `"${S1.name}" 세션에 ` : '') + '아직 정리한 내용이 없어요. 페이지를 찍은 뒤 "AI 돌리기"를 누르거나 직접 추가해요.'),
      el('div', { class: 'row', style: 'justify-content:center' }, pages.length ? el('button', { class: 'btn btn-primary', onclick: () => runAI(b, pages, S1 ? S1.name : '책 전체') }, 'AI 돌리기') : null, el('button', { class: 'btn btn-ghost', onclick: () => addManual(b, b.area || 'word', '', S1) }, '직접 추가'))));
    const areas = Object.keys(AREAS).filter((a) => items.some((it) => it.area === a));
    let cur = areas.includes(b.area) ? b.area : areas[0];
    const inner = el('div');
    const draw = () => { const its = items.filter((it) => it.area === cur); if (cur === 'word') wordsView(inner, b, its, S1); else blocksView(inner, b, its, cur, S1); };
    mount(host, areas.length > 1 ? tabs(areas.map((a) => [a, AREA_VIEW[a] + ' ' + items.filter((it) => it.area === a).length]), cur, (k) => { cur = k; draw(); }) : null, inner);
    draw();
  }
  function itemTools(b, it) {
    return el('span', { class: 'row eb-tools' },
      el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: () => reviseAI(b, [it], it.area) }, 'AI 수정'),
      el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: async () => { const d = await I.editItem(it.area, it.d); if (!d) return; await db().update(U(`items/${b.id}/${it.id}`), { d }); toast('고쳤어요', 'ok'); PEB.render(); } }, '고치기'),
      el('button', { class: 'btn btn-danger btn-xs', type: 'button', onclick: async () => { if (!(await confirmBox('지우기', '이 내용을 지울까요?', '지우기', true))) return; await db().remove(U(`items/${b.id}/${it.id}`)); if (it.page) { const p = await db().get(U(`pages/${b.id}/${it.page}`)); if (p) await db().update(U(`pages/${b.id}/${it.page}`), { done: Math.max(0, (p.done || 1) - 1) }); } await recount(b.id); PEB.render(); } }, '지우기'));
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
    mount(host, el('div', { class: 'row toolbar' }, el('span', { class: 'faint' }, `${S1 ? S1.name + ' · ' : ''}${its.length}개`), el('span', { class: 'grow' }),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => reviseAI(b, its, area) }, 'AI 수정'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printBlocks(b, its, area, false, S1) }, '문제지 인쇄'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printBlocks(b, its, area, true, S1) }, '답지 인쇄'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addManual(b, area, '', S1) }, '+ 직접 추가')),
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
              const n = await extractPage(b, p, areaSel.value); await recount(b.id); toast(n ? `${n}개를 정리했어요` : '정리할 내용을 찾지 못했어요', n ? 'ok' : 'warn'); PEB.render();
            }) }, items.length ? '다시 정리' : '정리하기')),
          el('p', { class: 'faint', style: 'margin:6px 0 0;font-size:.82rem' }, { word: '단어 · 발음 · 뜻 · 예문 · 어원 · 유의어를 뽑아요.', grammar: '문법 설명 · 표 · 예문(해석) · 주의할 점 · 연습문제를 옮겨요.', listening: '대본 원문(화자 표시) · 해석 · 어휘 · 문제를 옮겨요.', reading: '지문 원문 · 해석 · 어휘 · 문제를 옮겨요.', problem: '문제 · 보기 · 정답 · 해설을 옮겨요 (수식 LaTeX).' }[areaSel.value] || '')),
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
    shell();
    if (!location.hash) location.hash = '#/home'; else PEB.render();
  })();
})(window);

/* PAL 아카데미 — 시간표 · 표 문서 (엑셀처럼 편집하는 표 편집기)
 * 저장: data/{aid}/books/{id} = { title, json: "{sheets:[…], active}", n, updatedAt, by }
 * 예전 그림 시간표 data/{aid}/timetables/{id} 는 처음 열 때 같은 id 의 표 문서로 옮기고 movedTo 를 남겨요. */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, confirmBox, db, P, S } = AC;
  const by = () => S.user.displayName || S.user.email || '';
  const ready = () => (g.ACEditors ? Promise.resolve() : new Promise((res) => { g.addEventListener('ac-editors-ready', res, { once: true }); setTimeout(res, 8000); }));

  async function create(title, book) {
    const id = AC.rid(10);
    await db().set(P('books/' + id), { title, json: JSON.stringify(book), n: book.sheets.length, updatedAt: Date.now(), by: by() });
    AC.go('#/timetable/' + id);
  }
  async function fromClasses() {
    await ready();
    const blocks = [];
    AC.classList().forEach((c) => (c.sched || []).forEach((x) => blocks.push({ d: Number(x.d), s: x.s, e: x.e, title: c.name, sub: [c.room, c.teacher].filter(Boolean).join(' '), cat: c.subject || c.name })));
    if (!blocks.length) return toast('수업 시간이 정해진 반이 없습니다. 반 화면에서 수업 시간을 넣어 주세요.', 'err');
    const sh = g.ACEditors.timetableSheet({ title: S.academy.name + ' 주간 시간표', sub: S.academy.phone || '', blocks, name: '시간표' });
    create('주간 시간표', { sheets: [sh], active: 0 });
  }
  async function openFile(file) {
    if (!file) return; await ready();
    try {
      let sheets;
      if (/\.csv$/i.test(file.name)) {
        const text = await file.text(); const cells = {};
        text.replace(/\r/g, '').split('\n').forEach((line, r) => { const row = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { row.push(cur); cur = ''; } else cur += ch; } row.push(cur); row.forEach((v, c) => { if (v !== '') cells[r + ',' + c] = { v }; }); });
        sheets = [{ name: 'Sheet1', cells, cw: {}, rh: {}, merges: [] }];
      } else sheets = await g.ACEditors.readXlsx(file);
      if (!sheets.length) throw new Error('시트를 찾지 못했습니다.');
      create(file.name.replace(/\.(xlsx|csv)$/i, ''), { sheets: sheets.map((s) => Object.assign({ id: AC.rid(6), rows: 100, cols: 26, cw: {}, rh: {}, merges: [] }, s)), active: 0 });
    } catch (e) { toast('파일을 열지 못했습니다: ' + (e.message || e), 'err'); }
  }

  /* ---------- 목록 ---------- */
  AC.route('timetable', async (main, [id]) => {
    if (id === 'auto') return AC.autoTimetable(main, decodeURIComponent((location.hash.split('?')[1] || '').replace(/^v=/, '')) || 'all');
    if (id) return editor(main, id);
    const [books, olds] = await Promise.all([db().get(P('books')), db().get(P('timetables'))]);
    const rows = AC.list(books).map((b) => Object.assign({ old: false }, b)).concat(AC.list(olds).filter((t) => !t.movedTo).map((t) => Object.assign({ old: true }, t)))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const file = el('input', { type: 'file', accept: '.xlsx,.csv', hidden: true, onchange: (e) => { openFile(e.target.files[0]); e.target.value = ''; } });
    mount(main, AC.head('', '시간표 · 표',
      el('a', { class: 'btn btn-ghost', href: '#/timetable/auto' }, '반별 시간표 보기'),
      el('button', { class: 'btn btn-ghost', onclick: fromClasses }, '반 수업 시간으로 만들기'),
      el('button', { class: 'btn btn-ghost', onclick: () => file.click() }, '엑셀 파일 열기'), file,
      el('button', { class: 'btn btn-primary', onclick: async () => { await ready(); create('새 통합 문서', g.ACEditors.blankBook()); } }, '새 통합 문서')),
      rows.length ? el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl' },
        el('thead', {}, el('tr', {}, el('th', {}, '이름'), el('th', {}, '시트'), el('th', {}, '고친 날짜'), el('th', {}, '고친 사람'), el('th', {}))),
        el('tbody', {}, rows.map((b) => el('tr', { class: 'click', onclick: (e) => { if (!e.target.closest('.doc-more')) AC.go('#/timetable/' + b.id); } },
          el('td', {}, el('span', { class: 'doc-ic xl' }, 'X'), el('b', {}, b.title || '제목 없음'), b.old ? el('span', { class: 'tag', style: 'margin-left:6px' }, '이전 형식') : null),
          el('td', { class: 'muted' }, b.old ? '1' : String(b.n || 1)), el('td', { class: 'muted' }, AC.fmtDT(b.updatedAt)), el('td', { class: 'muted' }, b.by || ''),
          el('td', { class: 'nowrap' }, b.old ? null : AC.docMenu('books', b, () => AC.render())))))))
        : el('div', { class: 'card empty' }, '표 문서가 없습니다.'));
  });

  /* ---------- 편집기 ---------- */
  async function editor(main, id) {
    await ready();
    let raw = await db().get(P('books/' + id));
    if (!raw) {
      const old = await db().get(P('timetables/' + id));
      if (!old) return mount(main, el('div', { class: 'card empty' }, '없는 문서입니다. ', el('a', { href: '#/timetable' }, '목록으로')));
      raw = { title: old.title || '시간표', json: JSON.stringify(g.ACEditors.fromOldTimetable(old)), n: 1, updatedAt: Date.now(), by: by() };
      await db().set(P('books/' + id), raw); await db().update(P('timetables/' + id), { movedTo: id });
    }
    let book; try { book = JSON.parse(raw.json || ''); } catch (e) { book = null; }
    if (!book || !Array.isArray(book.sheets) || !book.sheets.length) book = g.ACEditors.blankBook();
    let gone = false;
    await AC.openEditor(main, 'sheet', {
      id, initial: book, title0: raw.title || '제목 없음',
      onBack: () => AC.go('#/timetable'),
      onSave: (title, b) => (gone ? Promise.resolve() : db().update(P('books/' + id), { title: String(title || '').slice(0, 120) || '제목 없음', json: JSON.stringify(b), n: b.sheets.length, updatedAt: Date.now(), by: by() })),
      onDelete: async () => { if (await confirmBox('문서 삭제', `"${raw.title}"을(를) 삭제할까요? 되돌릴 수 없습니다.`, '삭제', true)) { gone = true; await db().remove(P('books/' + id)); AC.go('#/timetable'); } },
    });
  }
})(window);

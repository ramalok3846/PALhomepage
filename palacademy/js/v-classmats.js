/* PAL 아카데미 — 반 화면 탭: 반 일정 · 프린트(문제지) · PPT(발표 자료) · 반 폴더
 *   반 일정 = data/{aid}/events 중 cls 가 이 반인 것 (학원 전체 일정은 학사 일정)
 *   프린트 = data/{aid}/sets 중 cid 가 이 반인 것 · PPT = data/{aid}/decks 중 cid 가 이 반인 것 */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, db, P, S } = AC;
  const by = () => S.user.displayName || S.user.email || '';
  const VIEW = { exam: '시험지', work: '학습지', answers: '답지', sols: '풀이' };
  const ready = () => (g.ACEditors ? Promise.resolve() : new Promise((res) => { g.addEventListener('ac-editors-ready', res, { once: true }); setTimeout(res, 8000); }));

  /* ---------- 반 일정 ---------- */
  AC.classSched = async (pane, cid) => {
    const c = S.classes[cid]; let showPast = false;
    const box = el('div');
    const draw = async () => {
      const all = AC.classEvents ? await AC.classEvents(cid) : []; const today = AC.ymd(new Date());
      const up = all.filter((e) => (e.end || e.date) >= today), past = all.filter((e) => (e.end || e.date) < today).reverse();
      const row = (e) => el('a', { class: 'list-row' + ((e.end || e.date) < today ? ' past' : ''), href: '#', onclick: async (ev) => { ev.preventDefault(); if (await AC.eventForm(e)) draw(); } },
        AC.eventChip(e), el('b', { class: 'grow' }, e.title, e.memo ? el('span', { class: 'faint' }, ' · ' + e.memo) : null),
        el('span', { class: 'muted' }, AC.fmtDate(new Date(e.date + 'T00:00')), e.end ? ' ~ ' + AC.fmtDate(new Date(e.end + 'T00:00')) : '', e.time ? ' ' + e.time : ''));
      mount(box,
        el('div', { class: 'card sec' }, el('h2', {}, '다가오는 반 일정'), up.length ? up.map(row) : el('p', { class: 'muted' }, '예정된 반 일정이 없어요. 단원평가 · 보강 · 숙제 검사 · 반 행사 등을 넣어 두세요.')),
        past.length ? el('div', { class: 'card sec' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { showPast = !showPast; draw(); } }, showPast ? '지난 일정 숨기기' : `지난 일정 ${past.length}개 보기`), showPast ? el('div', { style: 'margin-top:8px' }, past.map(row)) : null) : null);
    };
    mount(pane,
      el('div', { class: 'toolbar row between' },
        el('span', { class: 'muted' }, '정규 수업: ', AC.schedText(c.sched) || '정한 시간 없음'),
        el('div', { class: 'row' }, el('a', { class: 'btn btn-ghost', href: '#/calendar?c=' + cid }, '달력으로 보기'), el('button', { class: 'btn btn-primary', onclick: async () => { if (await AC.eventForm({ cls: cid, date: AC.ymd(new Date()) })) draw(); } }, '반 일정 추가'))),
      box);
    draw();
  };

  /* ---------- 프린트 · PPT ---------- */
  async function attach(kind, cid) {
    const list = AC.list(await db().get(P(kind))).filter((x) => x.cid !== cid).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (!list.length) return toast(kind === 'sets' ? '가져올 문제지가 없어요.' : '가져올 발표 자료가 없어요.', 'err');
    const picked = new Set();
    const v = await modal(kind === 'sets' ? '기존 문제지를 이 반 프린트로' : '기존 발표 자료를 이 반 PPT로', el('div', { class: 'fd-pick' }, list.map((x) => el('label', { class: 'chk' },
      el('input', { type: 'checkbox', onchange: (e) => { if (e.target.checked) picked.add(x.id); else picked.delete(x.id); } }), el('span', { class: 'grow' }, x.title || '제목 없음'),
      el('span', { class: 'faint' }, x.cid && S.classes[x.cid] ? S.classes[x.cid].name + ' · ' : '', AC.fmtDT(x.updatedAt))))), [{ label: '취소' }, { label: '넣기', primary: true }], { wide: true });
    if (v !== '넣기' || !picked.size) return false;
    for (const id of picked) await db().update(P(kind + '/' + id), { cid });
    toast(`${picked.size}개를 넣었어요`, 'ok'); return true;
  }
  async function newSet(cid, mode) {
    if (!AC.need('materials')) return;
    const c = S.classes[cid]; const id = AC.rid(10);
    await db().set(P('sets/' + id), { title: c.name + ' 프린트', subject: c.subject || '', grade: c.level || '', cid, n: 0, json: JSON.stringify({ fmt: 'html', problems: [] }), updatedAt: Date.now(), by: by() });
    AC.go('#/set/' + id + (mode === 'ai' ? '?ai=1' : mode === 'bank' ? '?bank=1' : ''));
  }
  async function newDeck(cid, ai) {
    if (!AC.need('materials')) return;
    await ready(); const c = S.classes[cid]; const id = AC.rid(10);
    const deck = g.ACEditors.deckFromOutline({ title: '', subtitle: '', academy: S.academy.name, slides: [] });
    await db().set(P('decks/' + id), { title: c.name + ' 수업', subtitle: '', v: 2, cid, json: JSON.stringify(deck), updatedAt: Date.now(), by: by() });
    AC.go('#/ppt/' + id + (ai ? '?ai=1' : ''));
  }
  const unlink = async (kind, x, redraw) => { if (await confirmBox('반에서 빼기', `"${x.title}"을(를) 이 반에서 뺄까요? (자료는 지워지지 않아요)`, '빼기')) { await db().update(P(kind + '/' + x.id), { cid: '' }); redraw(); } };

  AC.classPrints = async (pane, cid) => {
    const draw = async () => {
      const sets = AC.list(await db().get(P('sets'))).filter((s) => s.cid === cid).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const viewOf = (s) => { try { return VIEW[JSON.parse(s.json || '{}').view] || ''; } catch (e) { return ''; } };
      mount(pane,
        el('div', { class: 'toolbar row between' }, el('span', { class: 'muted' }, '이 반 수업에 쓰는 시험지 · 학습지 · 숙제 프린트예요. 열어서 [파일] › 인쇄 · PDF 로 뽑아요.'),
          el('div', { class: 'row' },
            el('button', { class: 'btn btn-ghost', onclick: async () => { if (await attach('sets', cid)) draw(); } }, '기존 문제지 가져오기'),
            el('button', { class: 'btn btn-ghost', onclick: () => newSet(cid, 'bank') }, '문제은행으로 만들기'),
            el('button', { class: 'btn btn-primary', onclick: () => newSet(cid) }, '새 프린트'))),
        sets.length ? el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl' },
          el('thead', {}, el('tr', {}, ['이름', '종류', '문항', '고친 날짜', ''].map((h) => el('th', {}, h)))),
          el('tbody', {}, sets.map((s) => el('tr', { class: 'click', onclick: (e) => { if (!e.target.closest('button')) AC.go('#/set/' + s.id); } },
            el('td', {}, el('span', { class: 'doc-ic wd' }, 'W'), el('b', {}, s.title || '제목 없음')), el('td', { class: 'muted' }, viewOf(s) || '-'), el('td', { class: 'muted' }, String(s.n || 0)),
            el('td', { class: 'muted' }, AC.fmtDT(s.updatedAt)), el('td', { class: 'nowrap' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => unlink('sets', s, draw) }, '반에서 빼기'), ' ', AC.docMenu('sets', s, draw, { cid })))))))
          : el('div', { class: 'card empty' }, '이 반 프린트가 없어요. [새 프린트]로 만들거나 기존 문제지를 가져오세요.'));
    };
    draw();
  };

  AC.classPpt = async (pane, cid) => {
    await ready();
    const draw = async () => {
      const decks = AC.list(await db().get(P('decks'))).filter((d) => d.cid === cid).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const cards = decks.map((d) => {
        let deck = null; try { deck = g.ACEditors.loadDeck(d, S.academy.name); } catch (e) { /* 무시 */ }
        const box = el('div', { class: 'deck-th' }); if (deck && deck.slides[0]) setTimeout(() => g.ACEditors.thumb(box, deck.slides[0], 0.25), 0);
        return el('div', { class: 'card deck-card' }, AC.docMenu('decks', d, draw, { cid }), el('a', { href: '#/ppt/' + d.id }, box), el('div', { class: 'deck-meta' }, el('b', {}, d.title || '제목 없음'),
          el('span', { class: 'faint' }, `슬라이드 ${deck ? deck.slides.length : 0}장 · ${AC.fmtDT(d.updatedAt)}`, ' · ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); unlink('decks', d, draw); } }, '반에서 빼기'))));
      });
      mount(pane,
        el('div', { class: 'toolbar row between' }, el('span', { class: 'muted' }, '이 반 수업에 쓰는 발표 자료(PPT)예요.'),
          el('div', { class: 'row' },
            el('button', { class: 'btn btn-ghost', onclick: async () => { if (await attach('decks', cid)) draw(); } }, '기존 발표 자료 가져오기'),
            el('button', { class: 'btn btn-ghost', onclick: () => newDeck(cid, true) }, '자동 작성으로 만들기'),
            el('button', { class: 'btn btn-primary', onclick: () => newDeck(cid) }, '새 PPT'))),
        decks.length ? el('div', { class: 'deck-grid' }, cards) : el('div', { class: 'card empty' }, '이 반 PPT가 없어요. [새 PPT]로 만들거나 기존 발표 자료를 가져오세요.'));
    };
    draw();
  };
})(window);

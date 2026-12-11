/* PAL 아카데미 — 포스터 · 디자인 (캔바처럼 꾸미는 편집기: 모집 포스터 · 특강 · 공지 · 합격 축하 · 시간표 안내)
 * 저장: data/{aid}/designs/{id} = { title, json: "{kind:'poster', size:{w,h}, slides:[{id, bg, els}]}", w, h, n, updatedAt, by }
 *   개체(els)는 발표 자료와 같아요 (+ t:'table' 표 개체, st.rad 모서리, st.op 투명도). 좌표 단위는 px (A4 세로 794×1123). */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, modal, confirmBox, db, P, S } = AC;
  const by = () => S.user.displayName || S.user.email || '';
  const ready = () => (g.ACEditors ? Promise.resolve() : new Promise((res) => { g.addEventListener('ac-editors-ready', res, { once: true }); setTimeout(res, 8000); }));
  const load = (raw) => { let j = null; try { j = JSON.parse(raw.json || 'null'); } catch (e) { /* 무시 */ } return j && Array.isArray(j.slides) && j.slides.length ? j : null; };

  async function create(tpl, size) {
    const E = g.ACEditors; const deck = E.posterDeck(tpl, size); const t = (E.templates.find((x) => x.k === tpl) || {}).name || '디자인';
    const id = AC.rid(10);
    await db().set(P('designs/' + id), { title: tpl === 'blank' ? '새 디자인' : t, json: JSON.stringify(deck), w: size.w, h: size.h, n: 1, updatedAt: Date.now(), by: by() });
    AC.go('#/design/' + id);
  }
  function picker() {
    const E = g.ACEditors; let size = E.PSIZES[0], tpl = 'recruit';
    const sizes = el('div', { class: 'dz-sizes' }); const tpls = el('div', { class: 'dz-tpls' });
    const draw = () => {
      mount(sizes, E.PSIZES.map((z) => el('button', { type: 'button', class: 'dz-size' + (z === size ? ' on' : ''), onclick: () => { size = z; draw(); } },
        el('i', { style: `aspect-ratio:${z.w}/${z.h}` }), el('b', {}, z.name), el('span', {}, z.note))));
      mount(tpls, E.templates.map((t) => el('button', { type: 'button', class: 'dz-tpl' + (t.k === tpl ? ' on' : ''), onclick: () => { tpl = t.k; draw(); } },
        el('i', { style: `background:#${t.bg}` }), el('span', {}, t.name))));
    };
    draw();
    const body = el('div', {}, el('h3', { class: 'dz-h' }, '크기'), sizes, el('h3', { class: 'dz-h' }, '서식'), tpls,
      el('p', { class: 'faint', style: 'margin:10px 0 0;font-size:.85rem' }, '서식은 학원 이름 · 전화 · 과목이 자동으로 들어갑니다. 만든 뒤에 크기 · 서식을 바꿀 수 있습니다.'));
    modal('새 디자인', body, [{ label: '취소' }, { label: '만들기', primary: true, onclick: () => create(tpl, size) }], { wide: true });
  }

  AC.route('design', async (main, [id]) => {
    if (id) return editor(main, id);
    await ready();
    const items = AC.list(await db().get(P('designs'))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const E = g.ACEditors;
    const cards = items.map((d) => {
      const deck = load(d); const z = deck ? E.sizeOf(deck) : { w: d.w || 794, h: d.h || 1123 };
      const box = el('div', { class: 'dz-th' });
      if (deck) setTimeout(() => { const k = Math.min(box.clientWidth / z.w, box.clientHeight / z.h) || 0.2; E.thumb(box, deck.slides[0], k, z); }, 0);
      return el('a', { class: 'card dz-card', href: '#/design/' + d.id }, AC.docMenu('designs', d, () => AC.render()), box,
        el('div', { class: 'deck-meta' }, el('b', {}, d.title || '제목 없음'), el('span', { class: 'faint' }, `${E.sizeName(z)} · ${(deck ? deck.slides.length : 0)}쪽 · ${AC.fmtDT(d.updatedAt)}`)));
    });
    const quick = el('div', { class: 'dz-quick' }, E.templates.filter((t) => t.k !== 'blank').map((t) => el('button', { type: 'button', class: 'dz-q', onclick: (e) => AC.busy(e.currentTarget, () => create(t.k, E.PSIZES[0])) }, el('i', { style: `background:#${t.bg}` }), t.name)));
    mount(main, AC.head('', '디자인', el('button', { class: 'btn btn-primary', onclick: picker }, '새 포스터 디자인')),
      el('div', { class: 'card sec dz-tools' },
        el('div', { class: 'row between' }, el('b', {}, '학생 카드 · 학습지 꾸미기'), el('span', { class: 'faint', style: 'font-size:.85rem' }, '색 · 로고 · 워터마크 · 안내문구를 바꾼 디자인을 저장해 두면 인쇄할 때 골라 쓸 수 있어요')),
        el('div', { class: 'row', style: 'margin-top:8px' },
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.manageCardDesigns && AC.manageCardDesigns() }, '학생 카드 디자인 관리'),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.manageDocDesigns && AC.manageDocDesigns() }, '문제지 · 학습지 디자인 관리'))),
      el('div', { class: 'card sec' }, el('div', { class: 'row between' }, el('b', {}, '포스터 서식으로 바로 만들기 (A4 세로)'), el('span', { class: 'faint', style: 'font-size:.85rem' }, 'PNG 로 저장하면 캔바 · 블로그 · 카카오톡에 그대로 올릴 수 있어요')), quick),
      items.length ? el('div', { class: 'dz-grid' }, cards) : el('div', { class: 'card empty' }, '만든 포스터 디자인이 없습니다. 위 서식을 누르거나 [새 포스터 디자인]으로 시작하세요.'));
  });

  async function editor(main, id) {
    await ready();
    const raw = await db().get(P('designs/' + id));
    if (!raw) return mount(main, el('div', { class: 'card empty' }, '없는 디자인입니다. ', el('a', { href: '#/design' }, '목록으로')));
    const deck = load(raw) || g.ACEditors.posterDeck('blank', { w: raw.w || 794, h: raw.h || 1123 });
    let gone = false;
    await AC.openEditor(main, 'poster', {
      initial: deck, title0: raw.title || '제목 없음', academy: S.academy.name,
      onBack: () => AC.go('#/design'),
      onSave: (title, d) => {
        if (gone) return Promise.resolve();
        const json = JSON.stringify(d);
        if (json.length > 4500000) { AC.toast('디자인이 너무 큽니다. 큰 사진을 줄이거나 빼 주세요.', 'err'); return Promise.resolve(); }
        return AC.saveIfAlive('designs', id, () => { gone = true; }, { title: String(title || '').slice(0, 120) || '제목 없음', json, w: d.size.w, h: d.size.h, n: d.slides.length, updatedAt: Date.now(), by: by() });
      },
      onDelete: () => AC.editorDelete('designs', id, raw.title, () => { gone = true; }),
    });
  }
})(window);

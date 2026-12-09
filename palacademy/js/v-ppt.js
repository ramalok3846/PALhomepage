/* PAL 아카데미 — 발표 자료 (파워포인트처럼 편집하는 슬라이드 편집기)
 * 저장: data/{aid}/decks/{id} = { title, subtitle, v:2, json: "{theme, slides:[{id, layout, bg, notes, els:[…]}]}", updatedAt, by, from? }
 *   개체(els) = { id, t:'text'|'rect'|'ellipse'|'line'|'image', x, y, w, h, html, st:{…}, src } — 좌표 단위는 pt (슬라이드 960×540)
 *   예전 형식(json 이 [{title, bullets, notes, kind}] 배열)은 열 때 슬라이드로 바꿔요. */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, confirmBox, db, P, S } = AC;
  const by = () => S.user.displayName || S.user.email || '';
  const ready = () => (g.ACEditors ? Promise.resolve() : new Promise((res) => { g.addEventListener('ac-editors-ready', res, { once: true }); setTimeout(res, 8000); }));

  AC.route('ppt', async (main, [id]) => {
    if (id) return editor(main, id);
    await ready();
    const decks = AC.list(await db().get(P('decks'))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const create = async (ai) => {
      const nid = AC.rid(10); const deck = g.ACEditors.deckFromOutline({ title: '', subtitle: '', academy: S.academy.name, slides: [] });
      await db().set(P('decks/' + nid), { title: '새 프레젠테이션', subtitle: '', v: 2, json: JSON.stringify(deck), updatedAt: Date.now(), by: by() });
      AC.go('#/ppt/' + nid + (ai ? '?ai=1' : ''));
    };
    const cards = decks.map((d) => {
      let deck = null; try { deck = g.ACEditors.loadDeck(d, S.academy.name); } catch (e) {}
      const box = el('div', { class: 'deck-th' });
      if (deck && deck.slides[0]) setTimeout(() => g.ACEditors.thumb(box, deck.slides[0], 0.25), 0);
      return el('a', { class: 'card deck-card', href: '#/ppt/' + d.id }, box, el('div', { class: 'deck-meta' }, el('b', {}, d.title || '제목 없음'), el('span', { class: 'faint' }, (d.cid && S.classes[d.cid] ? S.classes[d.cid].name + ' · ' : '') + `슬라이드 ${deck ? deck.slides.length : 0}장 · ${AC.fmtDT(d.updatedAt)}`)));
    });
    mount(main, AC.head('', '발표 자료',
      el('button', { class: 'btn btn-ghost', onclick: () => create(true) }, '자동 작성으로 시작'),
      el('button', { class: 'btn btn-primary', onclick: () => create(false) }, '새 프레젠테이션')),
      decks.length ? el('div', { class: 'deck-grid' }, cards) : el('div', { class: 'card empty' }, '발표 자료가 없습니다. 문제지 편집기의 [파일] > [발표 자료로 만들기]로도 만들 수 있습니다.'));
  });

  async function editor(main, id) {
    const openAi = /[?&]ai=1/.test(location.hash);
    if (openAi) history.replaceState(null, '', location.pathname + location.search + '#/ppt/' + id);
    await ready();
    const raw = await db().get(P('decks/' + id));
    if (!raw) return mount(main, el('div', { class: 'card empty' }, '없는 발표 자료입니다. ', el('a', { href: '#/ppt' }, '목록으로')));
    const deck = g.ACEditors.loadDeck(raw, S.academy.name);
    let gone = false;
    await AC.openEditor(main, 'slides', {
      initial: deck, title0: raw.title || '제목 없음', academy: S.academy.name, openAi,
      onBack: () => AC.go('#/ppt'),
      onSave: (title, d) => (gone ? Promise.resolve() : db().update(P('decks/' + id), { title: String(title || '').slice(0, 120) || '제목 없음', v: 2, json: JSON.stringify(d), updatedAt: Date.now(), by: by() })),
      onDelete: async () => { if (await confirmBox('발표 자료 삭제', `"${raw.title}"을(를) 삭제할까요? 되돌릴 수 없습니다.`, '삭제', true)) { gone = true; await db().remove(P('decks/' + id)); AC.go('#/ppt'); } },
    });
  }
})(window);

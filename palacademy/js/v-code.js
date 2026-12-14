/* PAL 아카데미 — 학습지 코드 · 코드로 정답 바로 찾기 · 학생 공개 켜고 끄기
 *   data/{aid}/sets/{id}.code     = 5자 코드 (헷갈리는 글자 0 O 1 I L 뺌)
 *   data/{aid}/sets/{id}.showAns  = true 면 학생에게 정답 공개 (기본 꺼짐)
 *   #/code            코드 검색 화면  ·  #/code/{코드}  바로 정답 화면 */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, db, P } = AC;
  const AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const gen = (used) => { for (let t = 0; t < 200; t++) { let c = ''; for (let i = 0; i < 5; i++) c += AB[Math.floor(Math.random() * AB.length)]; if (!used.has(c)) return c; } return AC.rid(6).toUpperCase(); };

  /** 코드 없는 문제지에 코드를 붙여 저장 (목록 · 편집 열 때 자동) */
  AC.setCodes = async (sets) => {
    const used = new Set(sets.map((s) => s.code).filter(Boolean));
    for (const s of sets) if (!s.code) { s.code = gen(used); used.add(s.code); try { await db().update(P('sets/' + s.id), { code: s.code }); } catch (e) { delete s.code; } }
    return sets;
  };
  AC.setCodeFor = async (pid) => { const sets = AC.list(await db().get(P('sets'))); const me = sets.find((s) => s.id === pid); if (me && me.code) return me.code; await AC.setCodes(sets); return ((sets.find((s) => s.id === pid)) || {}).code || ''; };
  AC.toggleShowAns = async (s, on) => { await db().update(P('sets/' + s.id), { showAns: !!on }); s.showAns = !!on; };

  const parse = (s) => { let j = {}; try { j = JSON.parse(s.json || '{}'); } catch (e) { /* 빈 문서 */ } return Object.assign({ problems: [] }, j, { title: s.title, subject: s.subject, code: s.code }); };

  AC.route('code', async (main, [arg]) => {
    const sets = await AC.setCodes(AC.list(await db().get(P('sets'))));
    const input = el('input', { class: 'input code-in', placeholder: '코드 (예: K7M2P) 또는 문제지 이름', value: arg ? decodeURIComponent(arg) : '', autocomplete: 'off', spellcheck: 'false' });
    const out = el('div', { class: 'code-out' });
    let kind = 'answers', blur = false;

    const show = (s) => {
      const frame = el('iframe', { class: 'code-frame', title: '정답' });
      const draw = () => { frame.srcdoc = AC.sheets.page(parse(s), kind, {}); };
      const tab = (k, t) => el('button', { class: 'btn btn-sm ' + (kind === k ? 'btn-primary' : 'btn-ghost'), onclick: () => { kind = k; draw(); mount(out, view()); } }, t);
      const pub = el('label', { class: 'chk code-pub' }, el('input', { type: 'checkbox', checked: !!s.showAns, onchange: async (e) => { try { await AC.toggleShowAns(s, e.target.checked); toast(s.showAns ? '학생에게 정답을 공개해요' : '학생에게 정답을 숨겨요', 'ok'); } catch (er) { e.target.checked = !!s.showAns; toast('바꾸지 못했어요', 'err'); } paint(); } }), ' 학생에게 정답 공개');
      const paint = () => { frame.classList.toggle('off', !s.showAns && stu); stuBtn.textContent = stu ? '선생님 화면으로' : '학생 화면으로 보기'; hint.textContent = stu ? (s.showAns ? '학생에게 보이는 화면이에요 (정답 공개 켜짐)' : '학생에게는 이렇게 가려져요 — 정답이 공개되지 않았어요') : ''; };
      let stu = false;
      const stuBtn = el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { stu = !stu; paint(); } }, '');
      const hint = el('span', { class: 'faint' });
      const view = () => el('div', {},
        el('div', { class: 'card code-card' }, el('div', { class: 'row between' }, el('div', {}, el('b', { class: 'code-big' }, s.code), ' ', el('span', { class: 'muted' }, s.title || '제목 없음', [s.subject, s.grade].filter(Boolean).length ? ' · ' + [s.subject, s.grade].filter(Boolean).join(' · ') : '')),
          el('div', { class: 'row' }, tab('answers', '정답'), tab('sols', '풀이'), el('a', { class: 'btn btn-ghost btn-sm', href: '#/set/' + s.id }, '문제지 열기'))),
          el('div', { class: 'row', style: 'margin-top:8px;gap:12px;flex-wrap:wrap' }, pub, stuBtn, hint)),
        el('div', { class: 'code-stage' }, frame, el('div', { class: 'code-veil' }, '정답이 공개되지 않았어요')));
      mount(out, view()); draw(); paint();
    };

    const find = () => {
      const q = input.value.trim(); if (!q) return mount(out, el('p', { class: 'muted' }, '학습지 위에 적힌 코드를 넣으면 정답이 바로 나와요.'));
      const c = norm(q);
      const exact = sets.find((s) => s.code === c);
      if (exact) { history.replaceState(null, '', location.pathname + location.search + '#/code/' + exact.code); return show(exact); }
      const hit = sets.filter((s) => (s.code || '').startsWith(c) || (s.title || '').toLowerCase().includes(q.toLowerCase())).slice(0, 12);
      mount(out, hit.length ? el('div', { class: 'card' }, hit.map((s) => el('a', { class: 'list-row', href: '#/code/' + s.code }, el('b', { class: 'code-big sm' }, s.code), el('span', { class: 'grow' }, s.title || '제목 없음'), el('span', { class: 'muted' }, s.showAns ? '공개' : '비공개')))) : el('p', { class: 'muted' }, '맞는 학습지가 없어요.'));
    };
    input.addEventListener('input', () => { if (input.value.trim().length !== 5) find(); else find(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') find(); });
    mount(main, AC.head('', '학습지 코드', el('a', { class: 'btn btn-ghost', href: '#/library/sets' }, '문제지 목록')), el('div', { class: 'card code-find' }, input), out);
    find(); if (!arg) setTimeout(() => input.focus(), 50);
  });
})(window);

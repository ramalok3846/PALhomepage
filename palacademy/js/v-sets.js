/* PAL 아카데미 — 문제지 (워드처럼 쪽 위에서 고치는 문서 편집기)
 * 저장: data/{aid}/sets/{id} = { title, subject, grade, cid, n, json, updatedAt, by }
 *   json = { fmt:'html', subtitle, notice, concept:{title, body}, secNotes, total, view, cols, fs, withAnswers,
 *            problems:[{id, section, type, stem, choices, answer, sols:[{title, body}], note, difficulty, unit, source, points, fig?, bank?}] }
 *   fig = 문항 그림(SVG 또는 data URL), bank = PAL 수학 문제은행 문제 번호(지문 해시)
 *   fmt:'html' 이면 글은 b·i·u·sup·sub·br 만 쓰는 HTML, 수식은 $…$. (예전 문제지는 글 형식 — 열 때 바꿔요)
 * 문항 구조를 그대로 두어 나중에 학생 태블릿 풀이·채점에 쓸 수 있어요. */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, confirmBox, toast, db, P, S } = AC;
  const by = () => S.user.displayName || S.user.email || '';
  const VIEW = { exam: '시험지', work: '학습지', answers: '답지', sols: '풀이' };

  // 문제지 탭 (교재 · 문제지 화면 안) — 예전 #/sets 주소는 그리로 보내요
  AC.route('sets', async (main) => { history.replaceState(null, '', location.pathname + location.search + '#/library/sets'); return AC.render(); });
  AC.setsTab = async (main) => {
    const sets = (await AC.setCodes(AC.list(await db().get(P('sets'))))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const status = await AC.ai('status').catch(() => null);
    // 문제지에서 만든 한글 · 워드 문서는 폴더 '문제지' 에 저장돼요 — 이 목록에도 같이 보여요
    const docs = await (async () => {
      try {
        const fo = AC.list(await db().get(P('folders'))).find((x) => !x.parent && x.name === '문제지'); if (!fo) return [];
        return AC.list(await db().get(P('files'))).filter((f) => f.folder === fo.id && !f.link && (AC.fileStore.isHwp(f) || AC.fileStore.isWord(f))).sort((a, b) => (b.at || 0) - (a.at || 0));
      } catch (e) { return []; }
    })();
    const create = async (mode) => { const id = AC.rid(10); await db().set(P('sets/' + id), { title: '새 문제지', subject: AC.subjects().length === 1 ? AC.subjects()[0] : '', grade: '', n: 0, json: JSON.stringify({ fmt: 'html', problems: [] }), updatedAt: Date.now(), by: by() }); AC.go('#/set/' + id + (mode ? '?' + mode + '=1' : '')); };
    // 새로 만들 때 어떤 파일로 할지 물어봐요 — 문제지 편집기 · 한글(HWP) · 워드(DOCX). 한글 · 워드는 문제은행 · AI 도우미가 편집기 안에 있어요.
    const pick = async () => {
      const r = await AC.modal('어떤 파일로 만들까요?', el('div', { class: 'pick-kind' },
        el('p', {}, el('b', {}, '문제지 편집기'), ' — 문항별로 관리해요. 코드 · 학생 정답 공개 · 문제은행 · 자동 작성 · 시험지/답지/풀이 보기.'),
        el('p', {}, el('b', {}, '한글 문서'), ' — 한글(HWP/HWPX) 편집기. 문제은행과 AI 도우미를 쓸 수 있어요.'),
        el('p', {}, el('b', {}, '워드 문서'), ' — 시험지 틀(제목 · 이름/반/점수 · 안내문)이 있는 워드(DOCX) 편집기. 문제은행과 AI 도우미를 쓸 수 있어요.')),
        [{ label: '취소' }, { label: '워드 문서' }, { label: '한글 문서' }, { label: '문제지 편집기', primary: true }]);
      if (r === '문제지 편집기') return create(false);
      if (r === '한글 문서') return AC.go('#/hwp/new?from=sets');
      if (r === '워드 문서') return AC.go('#/word/new?tpl=exam&from=sets');
    };
    if (/[?&]new=1/.test(location.hash)) { history.replaceState(null, '', location.pathname + location.search + '#/library/sets'); setTimeout(pick, 50); }
    const viewOf = (s) => { try { return VIEW[JSON.parse(s.json || '{}').view] || ''; } catch (e) { return ''; } };
    mount(main, el('div', { class: 'fd-tools' }, el('span', { class: 'grow' }),
      el('a', { class: 'btn btn-ghost', href: '#/code' }, '코드로 정답 찾기'),
      el('button', { class: 'btn btn-ghost', onclick: () => create('bank') }, '문제은행에서 시작'),
      el('button', { class: 'btn btn-ghost', onclick: () => create('ai') }, '자동 작성으로 시작'),
      el('button', { class: 'btn btn-primary', onclick: pick }, '새 문제지')),
      aiState(status),
      sets.length || docs.length ? el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl' },
        el('thead', {}, el('tr', {}, el('th', {}, '코드'), el('th', {}, '이름'), el('th', {}, '학생 공개'), el('th', {}, '반'), el('th', {}, '과목 · 학년'), el('th', {}, '문항'), el('th', {}, '종류'), el('th', {}, '고친 날짜'), el('th', {}, '고친 사람'), el('th', {}, ''))),
        el('tbody', {}, sets.map((s) => el('tr', { class: 'click', onclick: (e) => { if (!e.target.closest('.doc-more,.code-tag,.chk')) AC.go('#/set/' + s.id); } },
          el('td', {}, el('a', { class: 'code-tag', href: '#/code/' + s.code, title: '이 코드로 정답 보기' }, s.code || '')),
          el('td', {}, el('span', { class: 'doc-ic wd' }, 'W'), el('b', {}, s.title || '제목 없음')),
          el('td', {}, el('label', { class: 'chk', title: '켜면 학생 화면에서 정답이 보여요' }, el('input', { type: 'checkbox', checked: !!s.showAns, onchange: async (e) => { try { await AC.toggleShowAns(s, e.target.checked); toast(s.showAns ? '정답을 학생에게 공개해요' : '정답을 학생에게 숨겨요', 'ok'); } catch (er) { e.target.checked = !!s.showAns; toast('바꾸지 못했어요', 'err'); } } }), ' ', s.showAns ? '공개' : '숨김')),
          el('td', {}, s.cid && S.classes[s.cid] ? el('span', { class: 'tag', style: { borderColor: S.classes[s.cid].color } }, S.classes[s.cid].name) : el('span', { class: 'faint' }, '-')),
          el('td', { class: 'muted' }, [s.subject, s.grade].filter(Boolean).join(' · ') || '-'), el('td', { class: 'muted' }, String(s.n || 0)), el('td', { class: 'muted' }, viewOf(s)),
          el('td', { class: 'muted' }, AC.fmtDT(s.updatedAt)), el('td', { class: 'muted' }, s.by || ''), el('td', {}, AC.docMenu('sets', s, () => AC.render())))).concat(docs.map((f) => { const hwp = AC.fileStore.isHwp(f); return el('tr', { class: 'click', onclick: (e) => { if (!e.target.closest('button')) AC.go((hwp ? '#/hwp/' : '#/word/') + f.id + '?from=sets'); } }, el('td', {}, ''), el('td', {}, el('span', { class: 'doc-ic ' + (hwp ? 'hw' : 'wd') }, hwp ? '한' : 'W'), el('b', {}, f.name.replace(/\.(docx|hwpx?)$/i, ''))), el('td', {}, ''), el('td', {}, ''), el('td', { class: 'muted' }, '-'), el('td', { class: 'muted' }, ''), el('td', { class: 'muted' }, hwp ? '한글 문서' : '워드 문서'), el('td', { class: 'muted' }, AC.fmtDT(f.at)), el('td', { class: 'muted' }, f.by || ''), el('td', {}, el('button', { class: 'btn btn-ghost btn-sm del', onclick: async () => { if (await AC.fileStore.remove(f)) AC.render(); } }, '삭제'))); })))))
        : el('div', { class: 'card empty' }, '문제지가 없습니다.'));
  };
  const aiState = (st) => el('p', { class: 'faint ai-state' }, st ? (st.configured && st.enabled ? `자동 작성 사용 가능 · 오늘 ${st.used}/${st.limit || '제한 없음'}회` : st.configured ? '자동 작성이 꺼져 있습니다 (관리자 설정).' : '자동 작성 키가 등록되지 않았습니다. 관리자 콘솔 > PAL 아카데미에서 Gemini API 키를 넣어 주세요.') : '자동 작성 상태를 확인하지 못했습니다.');

  AC.route('set', async (main, [pid]) => {
    const openAi = /[?&]ai=1/.test(location.hash), openBank = /[?&]bank=1/.test(location.hash);
    if (openAi || openBank) history.replaceState(null, '', location.pathname + location.search + '#/set/' + pid);
    if (!g.ACEditors) await new Promise((res) => { g.addEventListener('ac-editors-ready', res, { once: true }); setTimeout(res, 8000); });
    const raw = await db().get(P('sets/' + pid));
    if (!raw) return mount(main, el('div', { class: 'card empty' }, '없는 문제지입니다. ', el('a', { href: '#/library/sets' }, '목록으로')));
    const initial = g.ACEditors.loadSet(raw); initial.code = raw.code || await AC.setCodeFor(pid);
    let gone = false;
    await AC.openEditor(main, 'doc', {
      pid, initial, academy: S.academy.name, openAi, openBank,
      onBack: () => AC.go('#/library/sets'),
      onSave: (title, d) => {
        if (gone) return Promise.resolve();
        const j = { fmt: 'html', subtitle: d.subtitle || '', notice: d.notice || '', concept: d.concept || { title: '', body: '' }, secNotes: d.secNotes || {}, total: d.total || 0, view: d.view, cols: d.cols, fs: d.fs, withAnswers: !!d.withAnswers, problems: d.problems };
        const js = JSON.stringify(j);
        if (js.length > 790000) { toast('문서가 너무 큽니다. 그림을 줄이거나 빼 주세요.', 'err'); return Promise.reject(new Error('too_large')); }
        return AC.saveIfAlive('sets', pid, () => { gone = true; }, { title: String(title || '').slice(0, 120) || '제목 없음', subject: d.subject || '', grade: d.grade || '', cid: d.cid || '', n: d.problems.length, json: js, updatedAt: Date.now(), by: by() });
      },
      onDelete: () => AC.editorDelete('sets', pid, raw.title, () => { gone = true; }),
    });
  });
})(window);

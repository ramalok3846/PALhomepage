/* PAL 아카데미 — 문제 만들기 (워드처럼 편집 + AI + 내려받기)
 *   문제지 목록 · 편집기 · AI(Gemini) 만들기/고치기/파일에서 뽑기 · 시험지/학습지/답지/풀이 4종 → 워드(한글)·PDF·PPT
 * 문제지는 {title, subtitle, notice, concept, secNotes, problems:[{section, type, stem, choices, answer, sols:[{title, body}], note, unit, source, points}]} 구조로 저장해서
 * 나중에 학생 태블릿 풀이(채점)에 그대로 쓸 수 있어요. */
(function (g) {
  'use strict';
  const AC = g.AC, { $, $$, el, mount, toast, modal, confirmBox, fld, busy, db, P, S } = AC;
  const TYPES = ['객관식', '단답형', '서술형', '증명', 'OX'];
  const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
  const blank = (sec) => ({ section: sec || '', type: '단답형', stem: '', choices: [], answer: '', sols: [], note: '', difficulty: 3, unit: '', source: '', points: 0 });

  AC.route('sets', async (main) => {
    const sets = AC.list(await db().get(P('sets'))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const status = await AC.ai('status').catch(() => null);
    mount(main, AC.head('PROBLEMS', '문제 만들기', el('button', { class: 'btn btn-primary', onclick: async () => { const id = AC.rid(10); await db().set(P('sets/' + id), { title: '새 문제지', subject: '', grade: '', n: 0, json: '[]', updatedAt: Date.now(), by: S.user.displayName || S.user.email }); AC.go('#/set/' + id + '?ai=1'); } }, '+ 새 문제지')),
      aiBadge(status),
      sets.length ? el('div', { class: 'grid g3' }, sets.map((s) => el('a', { class: 'card set-card', href: '#/set/' + s.id }, el('b', {}, s.title || '제목 없음'), el('div', { class: 'muted' }, [s.subject, s.grade, (s.n || 0) + '문항'].filter(Boolean).join(' · ')), el('div', { class: 'faint', style: 'font-size:.82rem' }, AC.fmtDT(s.updatedAt) + (s.by ? ' · ' + s.by : '')))))
        : el('div', { class: 'card empty' }, '문제지가 없어요. "새 문제지"를 눌러 AI에게 문제를 부탁하거나, 한글(HWPX)·워드·PDF·사진에서 문제를 가져와 보세요.'),
      el('div', { class: 'card sec tips' }, el('h3', {}, '이렇게 쓰면 좋아요'), el('ul', {}, el('li', {}, '🤖 새로 만들기 — 학년·단원·난이도·유형·개수만 정하면 정답·해설까지 만들어요.'), el('li', {}, '📄 파일에서 뽑기 — 학교 기출 PDF, 문제 사진, 한글(HWPX)·워드 파일을 올리면 문제를 나눠서 옮겨 줘요.'), el('li', {}, '👯 비슷한 문제 — 고른 문제의 숫자·상황을 바꾼 쌍둥이 문제를 만들어요.'), el('li', {}, '✏️ 고치기 — "3번 난이도 올려줘", "해설을 더 자세히" 처럼 말로 고쳐요.'), el('li', {}, '💾 워드(.docx)로 내보내면 한글에서도 열려요. 인쇄·PDF 저장도 돼요.'))));
  });
  const aiBadge = (st) => el('div', { class: 'ai-badge' + (st && st.configured && st.enabled ? '' : ' off') }, st ? (st.configured && st.enabled ? `🤖 AI 사용 가능 · ${st.model} · 오늘 ${st.used}/${st.limit || '∞'}회` : st.configured ? '🤖 AI 기능이 꺼져 있어요 (관리자 설정)' : '🤖 AI 키가 아직 등록되지 않았어요 — 관리자 콘솔 > PAL 아카데미에서 Gemini API 키를 넣어 주세요') : '🤖 AI 상태를 확인하지 못했어요 (배포된 주소에서 이용해 주세요)');

  AC.route('set', async (main, [pid]) => {
    const raw = await db().get(P('sets/' + pid));
    if (!raw) return mount(main, el('div', { class: 'card empty' }, '없는 문제지예요. ', el('a', { href: '#/sets' }, '목록으로')));
    const set = { id: pid, title: raw.title || '', subject: raw.subject || '', grade: raw.grade || '', cid: raw.cid || '', subtitle: '', notice: '', concept: { title: '', body: '' }, secNotes: {}, problems: [] };
    try { const j = JSON.parse(raw.json || '[]'); if (Array.isArray(j)) set.problems = j; else Object.assign(set, { subtitle: j.subtitle || '', notice: j.notice || '', concept: j.concept || { title: '', body: '' }, secNotes: j.secNotes || {}, problems: j.problems || [] }); } catch (e) { set.problems = []; }
    set.problems = set.problems.map(AC.sheets.norm);
    const sel = new Set();
    let dirty = false, timer = null;
    const saveState = el('span', { class: 'faint save-state' }, '저장됨');
    async function save() {
      clearTimeout(timer); if (!dirty) return;
      saveState.textContent = '저장 중…';
      try { await db().update(P('sets/' + pid), { title: set.title.slice(0, 120) || '제목 없음', subject: set.subject, grade: set.grade, cid: set.cid, n: set.problems.length, json: JSON.stringify({ subtitle: set.subtitle, notice: set.notice, concept: set.concept, secNotes: set.secNotes, problems: set.problems }), updatedAt: Date.now(), by: S.user.displayName || S.user.email }); dirty = false; saveState.textContent = '저장됨'; }
      catch (e) { saveState.textContent = '저장 실패'; toast('저장하지 못했어요: ' + e.message, 'err'); }
    }
    const touch = () => { dirty = true; saveState.textContent = '저장 대기…'; clearTimeout(timer); timer = setTimeout(save, 1500); };
    g.addEventListener('hashchange', () => { if (dirty) save(); }, { once: true });

    const title = el('input', { type: 'text', class: 'title-in', value: set.title, maxlength: 120, 'aria-label': '문제지 제목', oninput: (e) => { set.title = e.target.value; touch(); } });
    const subject = el('input', { type: 'text', value: set.subject, placeholder: '과목', maxlength: 20, oninput: (e) => { set.subject = e.target.value; touch(); } });
    const grade = el('input', { type: 'text', value: set.grade, placeholder: '학년', maxlength: 20, oninput: (e) => { set.grade = e.target.value; touch(); } });
    const listBox = el('div', { class: 'plist' });
    const selBar = el('div', { class: 'selbar' });

    /* ---- 문제 카드 ---- */
    function preview(p) {
      const n = el('div', { class: 'pv' }, el('div', { class: 'pv-stem pre' }, p.stem || '(지문 없음)'), p.type === '객관식' ? el('div', { class: 'pv-ch' }, (p.choices || []).filter((c) => c !== '').map((c, k) => el('span', {}, CIRC[k] + ' ' + c))) : null);
      setTimeout(() => AC.typeset(n), 0); return n;
    }
    function card(p, i) {
      const pv = el('div', {}, preview(p));
      const upd = (k, v) => { p[k] = v; touch(); clearTimeout(pv._t); pv._t = setTimeout(() => mount(pv, preview(p)), 500); };
      const ta = (k, rows, ph) => el('textarea', { rows, placeholder: ph, value: p[k] || '', oninput: (e) => upd(k, e.target.value) });
      const choices = el('div', { class: 'choices' }, (p.type === '객관식' ? (p.choices && p.choices.length ? p.choices : ['', '', '', '', '']) : []).map((c, k) => el('div', { class: 'row ch-row' }, el('span', {}, CIRC[k]), el('input', { type: 'text', value: c, 'aria-label': `보기 ${k + 1}`, oninput: (e) => { p.choices = p.choices && p.choices.length ? p.choices : ['', '', '', '', '']; p.choices[k] = e.target.value; upd('choices', p.choices); } }))));
      const type = el('select', { 'aria-label': '유형', onchange: (e) => { p.type = e.target.value; if (p.type === '객관식' && !(p.choices && p.choices.length)) p.choices = ['', '', '', '', '']; touch(); drawList(); } }, TYPES.map((t) => el('option', { selected: t === p.type }, t)));
      const diff = el('select', { 'aria-label': '난이도', onchange: (e) => { p.difficulty = Number(e.target.value); touch(); } }, [1, 2, 3, 4, 5].map((d) => el('option', { value: d, selected: d === Number(p.difficulty || 3) }, '난이도 ' + d)));
      const pts = el('input', { type: 'number', min: 0, max: 100, value: p.points || '', placeholder: '배점', style: 'width:70px', oninput: (e) => { p.points = Math.max(0, Number(e.target.value) || 0); touch(); } });
      const move = (d) => { const j = i + d; if (j < 0 || j >= set.problems.length) return; [set.problems[i], set.problems[j]] = [set.problems[j], set.problems[i]]; touch(); drawList(); };
      const solBox = el('div', { class: 'sols-ed' });
      const drawSols = () => mount(solBox, (p.sols || []).map((so, k) => el('div', { class: 'sol-ed' }, el('div', { class: 'row' }, el('input', { type: 'text', value: so.title || '', placeholder: k ? '예: 경시 풀이 (페르마 + 위수)' : '예: 교과 풀이 (이항정리)', 'aria-label': '풀이 이름', oninput: (e) => { so.title = e.target.value; touch(); } }), el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '풀이 삭제', onclick: () => { p.sols.splice(k, 1); touch(); drawSols(); } }, '✕')),
        el('textarea', { rows: 4, value: so.body || '', placeholder: '풀이 과정 — 줄마다 한 단계, **굵게** 강조', oninput: (e) => { so.body = e.target.value; touch(); } }))),
        (p.sols || []).length < 3 ? el('button', { class: 'btn btn-ghost btn-xs', onclick: () => { p.sols = p.sols || []; p.sols.push({ title: p.sols.length ? '경시 풀이' : '풀이', body: '' }); touch(); drawSols(); } }, (p.sols || []).length ? '+ 다른 풀이 (나란히 비교)' : '+ 풀이') : null);
      drawSols();
      return el('div', { class: 'pcard' + (sel.has(p) ? ' sel' : '') },
        el('div', { class: 'row between pc-head' }, el('label', { class: 'row' }, el('input', { type: 'checkbox', checked: sel.has(p), 'aria-label': (i + 1) + '번 선택', onchange: (e) => { e.target.checked ? sel.add(p) : sel.delete(p); drawSel(); e.target.closest('.pcard').classList.toggle('sel', e.target.checked); } }), el('b', { class: 'pno' }, (i + 1) + '번'), p.section ? el('span', { class: 'tag' }, p.section) : null), el('div', { class: 'row' }, type, diff, pts,
          el('button', { class: 'btn btn-ghost btn-xs', title: '위로', 'aria-label': '위로', onclick: () => move(-1) }, '↑'), el('button', { class: 'btn btn-ghost btn-xs', title: '아래로', 'aria-label': '아래로', onclick: () => move(1) }, '↓'),
          el('button', { class: 'btn btn-ghost btn-xs', title: '복제', onclick: () => { set.problems.splice(i + 1, 0, JSON.parse(JSON.stringify(p))); touch(); drawList(); } }, '복제'),
          el('button', { class: 'btn btn-ghost btn-xs', title: '삭제', 'aria-label': '삭제', onclick: () => { set.problems.splice(i, 1); sel.delete(p); touch(); drawList(); } }, '✕'))),
        el('div', { class: 'pc-grid' },
          el('div', {}, ta('stem', 4, '문제 지문 — 수식은 $x^2+1$ 처럼 $ 로 감싸요. 소문항은 줄을 바꿔 (1) (2)'), choices,
            el('div', { class: 'grid g3' }, fld('정답', el('input', { type: 'text', value: p.answer || '', placeholder: p.type === '객관식' ? '번호 (예: 3)' : p.type === '증명' ? '증명' : '정답', oninput: (e) => upd('answer', e.target.value) })), fld('단원 태그', el('input', { type: 'text', value: p.unit || '', placeholder: '나머지 · 이항정리 단원', oninput: (e) => upd('unit', e.target.value) })), fld('출처', el('input', { type: 'text', value: p.source || '', placeholder: '교재 p.4 · 6번', oninput: (e) => upd('source', e.target.value) }))),
            fld('대단원 묶음 (시험지 제목줄)', el('input', { type: 'text', value: p.section || '', list: 'dl-sec', placeholder: 'Ⅰ. 정수론 20문제', onchange: (e) => { p.section = e.target.value.trim(); touch(); drawList(); } })),
            el('details', { class: 'sol-det', open: !!((p.sols && p.sols.length) || p.note) }, el('summary', {}, `풀이 ${(p.sols || []).length}개${p.note ? ' · 비교' : ''}`), solBox, fld('비교 · 포인트 (풀이지 아래 회색 상자)', ta('note', 2, '예: 교과 풀이는 운 좋게 찾아야 시작되지만, 페르마는 30제곱이면 반드시 1이 됨을 보장한다.')))),
          el('div', { class: 'pc-pv' }, el('div', { class: 'faint', style: 'font-size:.78rem' }, '미리보기'), pv, p.answer ? el('div', { class: 'pv-ans' }, '정답: ', AC.sheets.ansOf(p)) : null, p.source ? el('div', { class: 'faint', style: 'text-align:right;font-size:.78rem' }, p.source) : null)));
    }
    function drawList() {
      mount(listBox, el('datalist', { id: 'dl-sec' }, [...new Set(set.problems.map((p) => p.section).filter(Boolean))].map((v) => el('option', { value: v }))), set.problems.length ? set.problems.map(card) : el('div', { class: 'card empty' }, '문제가 없어요. 오른쪽 AI 도우미로 만들거나 "문제 추가", "파일에서" 가져오기를 눌러요.'));
      drawSel();
    }
    function drawSel() {
      mount(selBar, el('span', { class: 'muted' }, `${set.problems.length}문항 · 배점 합계 ${set.problems.reduce((a, p) => a + (Number(p.points) || 0), 0)}점`), sel.size ? el('b', {}, ` · ${sel.size}개 선택`) : null,
        el('button', { class: 'btn btn-ghost btn-xs', onclick: () => { if (sel.size === set.problems.length) sel.clear(); else set.problems.forEach((p) => sel.add(p)); drawList(); } }, sel.size === set.problems.length && sel.size ? '선택 해제' : '모두 선택'),
        sel.size ? el('button', { class: 'btn btn-ghost btn-xs', onclick: () => { set.problems = set.problems.filter((p) => !sel.has(p)); sel.clear(); touch(); drawList(); } }, '선택 삭제') : null,
        el('button', { class: 'btn btn-ghost btn-xs', onclick: () => { const v = prompt('모든 문제의 배점을 몇 점으로 할까요? (총점을 문항 수로 나누려면 "총100" 처럼 적어요)', '총100'); if (!v) return; const m = /^총\s*(\d+)$/.exec(v.trim()); const n = set.problems.length; if (m && n) { const tot = Number(m[1]), base = Math.floor(tot / n), rest = tot - base * n; set.problems.forEach((p, i) => { p.points = base + (i >= n - rest ? 1 : 0); }); } else if (Number(v) >= 0) set.problems.forEach((p) => { p.points = Number(v); }); touch(); drawList(); } }, '배점 한 번에'));
    }
    const addProblems = (list, replaceSel) => {
      if (replaceSel && sel.size) { const idx = set.problems.findIndex((p) => sel.has(p)); set.problems = set.problems.filter((p) => !sel.has(p)); set.problems.splice(Math.max(0, idx), 0, ...list.map(AC.sheets.norm)); sel.clear(); }
      else set.problems = set.problems.concat(list.map(AC.sheets.norm));
      touch(); drawList();
    };

    /* ---- AI 도우미 ---- */
    const aiBox = el('div', { class: 'ai-panel card' });
    let aiTab = new URLSearchParams(location.hash.split('?')[1] || '').get('ai') ? 'new' : 'new';
    const status = el('div', { class: 'faint', style: 'font-size:.8rem;margin-top:8px' });
    const refreshStatus = () => AC.ai('status').then((st) => { status.textContent = st.configured && st.enabled ? `${st.model} · 오늘 ${st.used}/${st.limit || '∞'}회 사용` : st.configured ? 'AI 기능이 꺼져 있어요(관리자 설정).' : 'Gemini API 키가 아직 없어요 — 관리자 콘솔 > PAL 아카데미에서 등록해요.'; }).catch(() => { status.textContent = 'AI 상태를 확인하지 못했어요.'; });
    function drawAi() {
      const body = el('div');
      const tabsN = AC.tabs([['new', '새로 만들기'], ['file', '파일에서'], ['similar', '비슷한 문제'], ['edit', '고치기']], aiTab, (k) => { aiTab = k; drawAi(); });
      if (aiTab === 'new') {
        const f = { grade: el('input', { type: 'text', value: set.grade, placeholder: '중2', list: 'dl-g3' }), subject: el('input', { type: 'text', value: set.subject || '수학', placeholder: '수학' }), unit: el('input', { type: 'text', placeholder: '예: 일차함수의 그래프와 기울기' }), diff: el('select', {}, ['1 쉬움', '2 기본', '3 보통', '4 어려움', '5 최상위', '섞어서 (쉬움→어려움)'].map((d, i) => el('option', { selected: i === 2 }, d))), types: el('select', {}, ['객관식', '객관식+단답형', '객관식+서술형', '단답형', '서술형', '증명', 'OX', '섞어서'].map((t) => el('option', {}, t))), style: el('select', {}, ['시험지 (출처·대단원 묶음)', '학습지 (개념 정리 + 문제)', '풀이 (교과 풀이 vs 경시 풀이 비교)', '내신 대비', '경시·올림피아드'].map((t) => el('option', {}, t))), count: el('input', { type: 'number', min: 1, max: 30, value: 10 }), ins: el('textarea', { rows: 2, placeholder: '추가 요청 (예: 실생활 문제 위주, 학교 내신 스타일, 그래프 해석 포함)' }) };
        mount(body, el('datalist', { id: 'dl-g3' }, ['초3', '초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3'].map((v) => el('option', { value: v }))), el('div', { class: 'grid g2' }, fld('학년', f.grade), fld('과목', f.subject)), fld('단원·범위', f.unit), el('div', { class: 'grid g3' }, fld('난이도', f.diff), fld('유형', f.types), fld('개수', f.count)), fld('형태', f.style), fld('추가 요청', f.ins),
          el('button', { class: 'btn btn-primary wfull', onclick: (e) => busy(e.currentTarget, async () => {
            if (!f.unit.value.trim()) return toast('단원·범위를 적어 주세요', 'err');
            e.currentTarget.textContent = 'AI가 문제를 만드는 중… (20~60초)';
            const r = await AC.ai('problems', { opts: { mode: 'new', grade: f.grade.value, subject: f.subject.value, unit: f.unit.value, difficulty: f.diff.value, types: f.types.value, style: f.style.value, count: Math.min(30, Number(f.count.value) || 10), instruction: f.ins.value } });
            applyMeta(r);
            if (!set.grade) { set.grade = f.grade.value; grade.value = set.grade; } if (!set.subject) { set.subject = f.subject.value; subject.value = set.subject; }
            addProblems(r.problems); toast(`문제 ${r.problems.length}개를 만들었어요. 꼭 검토해 주세요!`, 'ok'); refreshStatus();
          }) }, '🤖 문제 만들기'));
      } else if (aiTab === 'file') {
        const file = el('input', { type: 'file', accept: '.pdf,.png,.jpg,.jpeg,.webp,.docx,.hwpx,.hwp,.txt' });
        const ins = el('textarea', { rows: 2, placeholder: '추가 요청 (예: 5번~12번만, 정답은 직접 풀어서 채워 줘)' });
        mount(body, el('p', { class: 'muted', style: 'font-size:.86rem' }, 'PDF·사진(3MB 이하)은 AI가 직접 보고, 한글(HWPX)·워드(DOCX)·텍스트는 글을 읽어서 AI가 문제로 나눠요. 옛 한글(.hwp)은 한글에서 HWPX 나 PDF 로 저장해서 올려 주세요.'), file, fld('추가 요청', ins),
          el('div', { class: 'row' }, el('button', { class: 'btn btn-primary', onclick: (e) => busy(e.currentTarget, () => fromFile(file.files[0], ins.value, true)) }, '🤖 AI로 문제 뽑기'), el('button', { class: 'btn btn-ghost', onclick: (e) => busy(e.currentTarget, () => fromFile(file.files[0], '', false)) }, 'AI 없이 번호로 나누기')));
      } else if (aiTab === 'similar') {
        const n = el('select', {}, [1, 2, 3].map((k) => el('option', { value: k }, `문제마다 ${k}개`)));
        const ins = el('input', { type: 'text', placeholder: '추가 요청 (예: 난이도는 한 단계 높게)' });
        mount(body, el('p', { class: 'muted', style: 'font-size:.86rem' }, `왼쪽에서 문제를 고르면(지금 ${sel.size}개) 숫자·상황을 바꾼 쌍둥이 문제를 만들어 문제지 끝에 붙여요.`), el('div', { class: 'grid g2' }, fld('개수', n), fld('추가 요청', ins)),
          el('button', { class: 'btn btn-primary wfull', onclick: (e) => busy(e.currentTarget, async () => {
            const src = set.problems.filter((p) => sel.has(p)); if (!src.length) return toast('먼저 왼쪽에서 문제를 골라 주세요', 'err');
            e.currentTarget.textContent = 'AI가 만드는 중…';
            const r = await AC.ai('problems', { opts: { mode: 'similar', count: Number(n.value), subject: set.subject, grade: set.grade, instruction: ins.value }, text: JSON.stringify(src.map(strip)) });
            sel.clear(); addProblems(r.problems); toast(`비슷한 문제 ${r.problems.length}개를 붙였어요`, 'ok'); refreshStatus();
          }) }, '👯 비슷한 문제 만들기'));
      } else {
        const ins = el('textarea', { rows: 3, placeholder: '예: 숫자를 바꿔 줘 / 난이도를 한 단계 올려 줘 / 해설을 중학생이 이해하게 더 자세히 / 서술형으로 바꿔 줘 / 보기를 5개로 맞춰 줘' });
        mount(body, el('p', { class: 'muted', style: 'font-size:.86rem' }, `고른 문제(${sel.size || '없으면 전체 ' + set.problems.length}개)를 말로 고쳐요. 결과가 그 자리를 바꿔요 — 마음에 안 들면 Ctrl+Z 대신 "되돌리기"를 눌러요.`), ins,
          el('div', { class: 'row' }, el('button', { class: 'btn btn-primary', onclick: (e) => busy(e.currentTarget, async () => {
            if (!ins.value.trim()) return toast('어떻게 고칠지 적어 주세요', 'err');
            const src = sel.size ? set.problems.filter((p) => sel.has(p)) : set.problems.slice(); if (!src.length) return toast('고칠 문제가 없어요', 'err');
            if (src.length > 30) return toast('한 번에 30문제까지 고칠 수 있어요. 문제를 골라 주세요.', 'err');
            e.currentTarget.textContent = 'AI가 고치는 중…';
            undo = JSON.stringify(set.problems);
            const r = await AC.ai('edit', { problems: src.map(strip), instruction: ins.value.trim() });
            if (!sel.size) { set.problems = r.problems.map(AC.sheets.norm); touch(); drawList(); } else addProblems(r.problems, true);
            toast('고쳤어요. 꼭 확인해 주세요!', 'ok'); refreshStatus();
          }) }, '✏️ 고치기'), el('button', { class: 'btn btn-ghost', onclick: () => { if (!undo) return toast('되돌릴 것이 없어요'); set.problems = JSON.parse(undo); undo = null; sel.clear(); touch(); drawList(); toast('되돌렸어요', 'ok'); } }, '되돌리기')));
      }
      mount(aiBox, el('h3', {}, '🤖 AI 도우미 (Gemini)'), tabsN, body, status, el('p', { class: 'faint', style: 'font-size:.78rem;margin-top:6px' }, 'AI가 만든 문제·정답은 틀릴 수 있어요. 수업에 쓰기 전에 꼭 검토해 주세요.'));
    }
    let undo = null;
    function applyMeta(r) {
      if (r.title && (set.title === '새 문제지' || !set.title)) { set.title = r.title; title.value = r.title; }
      if (r.subtitle && !set.subtitle) { set.subtitle = r.subtitle; subtitle.value = r.subtitle; }
      if (r.concept && r.concept.body && !(set.concept && set.concept.body)) { set.concept = r.concept; drawMeta(); }
    }
    const strip = (p) => ({ section: p.section, type: p.type, stem: p.stem, choices: p.choices || [], answer: p.answer, sols: p.sols || [], note: p.note, difficulty: p.difficulty, unit: p.unit, source: p.source, points: p.points });

    async function fromFile(f, ins, useAi) {
      if (!f) return toast('파일을 골라 주세요', 'err');
      const name = f.name.toLowerCase();
      const isBin = /\.(pdf|png|jpe?g|webp)$/.test(name);
      if (isBin) {
        if (!useAi) return toast('PDF·사진은 AI로만 읽을 수 있어요.', 'err');
        if (f.size > 3 * 1024 * 1024) return toast('파일이 3MB보다 커요. 필요한 쪽만 나눠서 올려 주세요.', 'err');
        const mime = name.endsWith('.pdf') ? 'application/pdf' : name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
        toast('AI가 파일을 읽는 중이에요… (20~60초)');
        const r = await AC.ai('problems', { opts: { mode: 'extract', subject: set.subject, grade: set.grade, instruction: ins }, file: { mime, data: await AC.fileToB64(f) } });
        applyMeta(r); addProblems(r.problems); toast(`${r.problems.length}문제를 가져왔어요. 그림이 있던 문제는 꼭 확인해 주세요.`, 'ok'); refreshStatus(); return;
      }
      const text = await AC.office.readText(f);
      if (!text.trim()) return toast('파일에서 글을 찾지 못했어요.', 'err');
      if (!useAi) { const ps = AC.office.splitProblems(text); if (!ps.length) return toast('"1." "2)" 같은 문제 번호를 찾지 못했어요. AI로 뽑아 보세요.', 'err'); addProblems(ps); toast(`${ps.length}문제로 나눴어요. 정답을 채워 주세요.`, 'ok'); return; }
      toast('AI가 문제를 나누는 중이에요…');
      const r = await AC.ai('problems', { opts: { mode: 'extract', subject: set.subject, grade: set.grade, instruction: ins }, text: text.slice(0, 60000) });
      applyMeta(r); addProblems(r.problems); toast(`${r.problems.length}문제를 가져왔어요`, 'ok'); refreshStatus();
    }

    /* ---- 내보내기 ---- */
    /* 시험지 · 학습지 · 답지 · 풀이 → 미리보기 · PDF(인쇄) · 워드 */
    const meta = () => Object.assign({}, set, { problems: set.problems });
    async function exportBox(kind0) {
      await save();
      let kind = kind0 || 'exam';
      const withAns = el('input', { type: 'checkbox' });
      const frame = el('iframe', { class: 'sheet-frame', title: '미리보기' });
      const kinds = el('div');
      const refresh = () => { mount(kinds, AC.tabs(Object.entries(AC.sheets.KINDS), kind, (k) => { kind = k; refresh(); })); frame.srcdoc = AC.sheets.page(meta(), kind, { academy: S.academy.name, withAnswers: withAns.checked }); };
      withAns.onchange = refresh; refresh();
      await modal('내려받기 · 인쇄', el('div', {}, kinds, el('label', { class: 'chk', style: 'margin:6px 0' }, withAns, ' 시험지 끝에 정답 쪽 붙이기'), frame,
        el('p', { class: 'faint', style: 'font-size:.8rem' }, 'PDF는 인쇄 창에서 "PDF로 저장"을 고르세요(수식이 가장 예쁘게 나와요). 워드(.docx)는 MS 워드·한글에서 열어 고칠 수 있고, 수식은 x², √2 같은 글자로 바뀌어요.')),
        [{ label: '닫기' }, { label: 'PPT', onclick: () => { toPpt(); } }, { label: '워드·한글(.docx)', onclick: () => { AC.download(`${set.title || '문제지'}_${AC.sheets.KINDS[kind]}.docx`, AC.office.docx(meta(), kind, { academy: S.academy.name, withAnswers: withAns.checked })); return false; } }, { label: 'PDF·인쇄', primary: true, onclick: () => { AC.sheets.print(meta(), kind, { academy: S.academy.name, withAnswers: withAns.checked }); return false; } }], { full: true, nofocus: true });
    }
    async function toPpt() {
      await save();
      const slides = [];
      if (set.concept && set.concept.body) slides.push({ title: set.concept.title || '개념 정리', bullets: String(set.concept.body).split('\n') });
      set.problems.forEach((p, i) => {
        slides.push({ kind: 'problem', title: `${i + 1}번${p.unit ? ' · ' + p.unit : ''}`, bullets: [p.stem].concat(p.type === '객관식' ? (p.choices || []).filter(Boolean).map((c, k) => CIRC[k] + ' ' + c) : []) });
        (p.sols || []).forEach((so) => slides.push({ title: `${i + 1}번 ${so.title || '풀이'}`, bullets: String(so.body || '').split('\n') }));
        if (p.answer) slides.push({ title: `${i + 1}번 정답`, bullets: ['답: ' + AC.sheets.ansOf(p)].concat(p.note ? ['', p.note] : []) });
      });
      const id = AC.rid(10);
      await db().set(P('decks/' + id), { title: set.title, subtitle: [set.subtitle, set.subject, set.grade].filter(Boolean).join(' · '), json: JSON.stringify(slides), updatedAt: Date.now(), from: pid });
      AC.go('#/ppt/' + id);
    }
    // 문제지 정보 (부제·안내·개념 상자·대단원 설명)
    const metaBox = el('div');
    function drawMeta() {
      const secs = [...new Set(set.problems.map((p) => p.section).filter(Boolean))];
      mount(metaBox, el('details', { class: 'card meta-det' }, el('summary', {}, '문제지 꾸미기 — 안내문 · 개념 상자 · 대단원 설명'),
        fld('안내문 (시험지 위쪽)', el('textarea', { rows: 2, value: set.notice || '', placeholder: '모든 문제는 BASIC 교재에서 골랐습니다. 증명 문제는 과정을 끝까지 쓰세요.', oninput: (e) => { set.notice = e.target.value; touch(); } })),
        el('div', { class: 'grid g2' }, fld('개념 이름 (학습지·풀이 위쪽)', el('input', { type: 'text', value: (set.concept && set.concept.title) || '', placeholder: '페르마 작은정리', oninput: (e) => { set.concept = Object.assign({}, set.concept, { title: e.target.value }); touch(); } })), fld('총점 (비우면 배점 합계)', el('input', { type: 'number', value: set.total || '', oninput: (e) => { set.total = Number(e.target.value) || 0; touch(); } }))),
        fld('개념 내용', el('textarea', { rows: 2, value: (set.concept && set.concept.body) || '', placeholder: '$p$가 소수이고 $a$가 $p$의 배수가 아니면 $a^{p-1} \\equiv 1 \\pmod p$', oninput: (e) => { set.concept = Object.assign({}, set.concept, { body: e.target.value }); touch(); } })),
        secs.length ? el('div', { class: 'fld' }, el('span', {}, '대단원 설명'), secs.map((sec) => el('div', { class: 'row' }, el('b', { style: 'min-width:140px' }, sec), el('input', { type: 'text', value: (set.secNotes || {})[sec] || '', placeholder: '교재 정수 단원 4~31쪽', oninput: (e) => { set.secNotes = Object.assign({}, set.secNotes, { [sec]: e.target.value }); touch(); } })))) : null));
    }
    const subtitle = el('input', { type: 'text', value: set.subtitle || '', placeholder: '부제 (예: 정수론 20문제 · 조합론 20문제)', maxlength: 120, oninput: (e) => { set.subtitle = e.target.value; touch(); } });

    mount(main, el('div', { class: 'phead set-head' }, el('div', { class: 'grow' }, el('div', { class: 'kicker' }, el('a', { href: '#/sets' }, '문제 만들기'), ' › ', saveState), title, subtitle, el('div', { class: 'row' }, subject, grade, el('select', { 'aria-label': '반', onchange: (e) => { set.cid = e.target.value; touch(); } }, el('option', { value: '' }, '반 지정 안 함'), AC.classList().map((c) => el('option', { value: c.id, selected: c.id === set.cid }, c.name))))),
      el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { set.problems.push(blank(set.problems.length ? set.problems[set.problems.length - 1].section : '')); touch(); drawList(); setTimeout(() => { const t = $$('.pcard textarea'); const last = t[t.length - 3] || t[t.length - 1]; if (last) last.focus(); }, 50); } }, '+ 문제 추가'),
        el('button', { class: 'btn btn-primary btn-sm', onclick: () => exportBox('exam') }, '내려받기 · 인쇄'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => exportBox('sols') }, '풀이지'), el('button', { class: 'btn btn-ghost btn-sm', onclick: toPpt }, 'PPT 만들기'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.download(`${set.title || '문제지'}.json`, JSON.stringify({ title: set.title, subject: set.subject, grade: set.grade, problems: set.problems }, null, 2), 'application/json') }, 'JSON'),
        el('button', { class: 'btn btn-danger btn-sm', onclick: async () => { if (await confirmBox('문제지 삭제', `"${set.title}" 문제지를 지울까요?`, '삭제', true)) { dirty = false; await db().remove(P('sets/' + pid)); AC.go('#/sets'); } } }, '삭제'))),
      el('div', { class: 'editor-grid' }, el('div', {}, metaBox, selBar, listBox), aiBox));
    drawMeta(); drawList(); drawAi(); refreshStatus();
  });
})(window);

/* PAL 아카데미 — 반 · 반 상세(포인트 보드 · 진도표 · 성적 · 정보) · 시간표 */
(function (g) {
  'use strict';
  const AC = g.AC, { $, $$, el, mount, toast, modal, confirmBox, fld, busy, db, P, S, DAYS, COLORS } = AC;

  async function members() { if (!S.members) { try { S.members = (await db().get(`palacademy/members/${S.aid}`)) || {}; } catch (e) { S.members = {}; } } return S.members; }
  AC.members = members;
  const teacherName = (c) => c.teacher || '';

  /* ---------- 반 만들기/고치기 ---------- */
  async function classForm(c) {
    if (!AC.need('classes')) return false;
    c = c || { color: COLORS[Object.keys(S.classes).length % COLORS.length], sched: [] };
    const ms = await members();
    const name = el('input', { type: 'text', maxlength: 40, value: c.name || '', placeholder: '예: 중등 심화반' });
    const subjList = AC.subjects().concat(c.subject && !AC.subjects().includes(c.subject) ? [c.subject] : []);
    const subject = el('select', {}, subjList.map((v) => el('option', { value: v, selected: v === c.subject }, v)));
    const level = el('input', { type: 'text', maxlength: 30, value: c.level || '', placeholder: '중2 / 심화', list: 'dl-level' });
    const teacher = el('input', { type: 'text', maxlength: 30, value: c.teacher || '', placeholder: '담당 선생님', list: 'dl-teacher' });
    const room = el('input', { type: 'text', maxlength: 20, value: c.room || '', placeholder: '1강의실' });
    const fee = el('input', { type: 'number', min: 0, step: 1000, value: c.fee || '', placeholder: '월 수강료(원)' });
    const cap = el('input', { type: 'number', min: 0, max: 200, value: c.cap || '', placeholder: '정원' });
    const memo = el('textarea', { rows: 2, maxlength: 500, placeholder: '메모 (교재, 목표 등)' }, c.memo || '');
    let color = c.color;
    const sw = el('div', { class: 'swatches' }, COLORS.map((x) => el('button', { type: 'button', class: 'sw' + (x === color ? ' on' : ''), style: { background: x }, 'aria-label': '색 ' + x, onclick: (e) => { color = x; $$('.sw', sw).forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); } })));
    const rows = el('div', { class: 'sched-rows' });
    const addRow = (x) => { x = x || { d: 1, s: '16:00', e: '17:30' }; const r = el('div', { class: 'row sched-row' }, el('select', { 'aria-label': '요일' }, DAYS.map((d, i) => el('option', { value: i, selected: i === Number(x.d) }, d + '요일'))), el('input', { type: 'time', value: x.s, step: 300, 'aria-label': '시작' }), '~', el('input', { type: 'time', value: x.e, step: 300, 'aria-label': '끝' }), el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => r.remove(), 'aria-label': '이 시간 삭제' }, '✕')); rows.appendChild(r); };
    (c.sched && c.sched.length ? c.sched : []).forEach(addRow);
    const body = el('div', {},
            el('datalist', { id: 'dl-level' }, AC.levelOptions().map((v) => el('option', { value: v }))),
      el('datalist', { id: 'dl-teacher' }, Object.values(ms).map((m) => el('option', { value: m.name || m.email }))),
      el('div', { class: 'grid g2' }, fld('반 이름', name), fld('과목', subject), fld('학년·수준', level), fld('담당 선생님', teacher), fld('강의실', room), fld('월 수강료', fee, '수납 청구에 쓰여요'), fld('정원', cap)),
      fld('색', sw),
      el('div', { class: 'fld' }, el('span', {}, '수업 시간 (시간표에 자동 반영)'), rows, el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => addRow() }, '+ 요일·시간 추가')),
      fld('메모', memo));
    if (!c.sched || !c.sched.length) addRow();
    let saved = null;
    await modal(c.id ? '반 정보 고치기' : '반 만들기', body, [{ label: '취소' }, { label: c.id ? '저장' : '만들기', primary: true, onclick: async () => {
      if (name.value.trim().length < 1) { toast('반 이름을 입력해 주세요', 'err'); return false; }
      const sched = $$('.sched-row', rows).map((r) => { const [d, s, e] = $$('select,input', r).map((x) => x.value); return { d: Number(d), s, e }; }).filter((x) => AC.toMin(x.s) !== null && AC.toMin(x.e) > AC.toMin(x.s));
      const rec = { name: name.value.trim(), subject: subject.value.trim(), level: level.value.trim(), teacher: teacher.value.trim(), room: room.value.trim(), fee: Math.max(0, Number(fee.value) || 0), cap: Math.max(0, Number(cap.value) || 0), color, sched, memo: memo.value.trim(), createdAt: c.createdAt || Date.now() };
      const id = c.id || AC.rid(8);
      await db().set(P('classes/' + id), rec); S.classes[id] = rec; saved = id;
    } }], { wide: true });
    return saved;
  }
  AC.classForm = classForm;

  /* ---------- 반 목록 ---------- */
  AC.route('classes', async (main) => {
    const cs = AC.classList();
    const count = (cid) => AC.studentList(cid).length;
    mount(main, AC.head('CLASSES', '반', el('button', { class: 'btn btn-primary', onclick: async () => { const id = await classForm(); if (id) AC.go('#/class/' + id + '/info'); } }, '+ 반 만들기')),
      cs.length ? el('div', { class: 'grid g3' }, cs.map((c) => el('a', { class: 'card cls-card', href: '#/class/' + c.id, style: { borderTopColor: c.color } },
        el('div', { class: 'row between' }, el('b', { class: 'cls-name' }, c.name), el('span', { class: 'pill' }, c.subject || '')),
        el('div', { class: 'muted' }, [c.level, teacherName(c), c.room].filter(Boolean).join(' · ') || '정보 없음'),
        el('div', { class: 'faint', style: 'font-size:.85rem' }, AC.schedText(c.sched) || '시간 미정'),
        el('div', { class: 'row between', style: 'margin-top:8px' }, el('span', {}, `학생 ${count(c.id)}명${c.cap ? ' / ' + c.cap : ''}`), c.fee ? el('span', { class: 'faint' }, AC.won(c.fee)) : null)))) : el('div', { class: 'card empty' }, '아직 반이 없어요. "반 만들기"로 첫 반을 만들어 보세요. (예: 중등 심화반)'),
      list0Archived());
    function list0Archived() { const ar = AC.list(S.classes).filter((c) => c.archived); return ar.length ? el('details', { class: 'sec' }, el('summary', { class: 'muted' }, `보관한 반 ${ar.length}개`), ar.map((c) => el('div', { class: 'list-row' }, el('span', { class: 'grow' }, c.name), el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { await db().update(P('classes/' + c.id), { archived: null }); delete S.classes[c.id].archived; AC.render(); } }, '되살리기')))) : null; }
  });

  /* ---------- 반 상세 ---------- */
  AC.route('class', async (main, [cid, tab]) => {
    const c = S.classes[cid]; if (!c) return mount(main, el('div', { class: 'card empty' }, '없는 반이에요. ', el('a', { href: '#/classes' }, '반 목록으로')));
    tab = tab || 'board';
    const T = [['board', '학생 · 포인트'], ['sched', '반 일정'], ['prints', '프린트'], ['ppt', 'PPT'], ['files', '반 폴더'], ['attend', '출석부'], ['progress', '진도표'], ['tests', '성적'], ['info', '반 정보 · 학생 배정']];
    mount(main, el('div', { class: 'phead' }, el('div', {}, el('div', { class: 'kicker' }, el('a', { href: '#/classes' }, '반'), ' › ', c.subject || ''), el('h1', {}, el('span', { class: 'dot', style: { background: c.color } }), c.name), el('div', { class: 'muted' }, [c.level, c.teacher, c.room, AC.schedText(c.sched)].filter(Boolean).join(' · '))), null),
      AC.tabs(T, tab, (k) => AC.go(`#/class/${cid}/${k}`)), el('div', { id: 'pane' }, el('div', { class: 'muted' }, '불러오는 중…')));
    const pane = $('#pane');
    if (tab === 'board') return board(pane, cid);
    if (tab === 'progress') return progress(pane, cid);
    if (tab === 'attend') return AC.classAttend(pane, cid);
    if (tab === 'tests') return AC.testsOfClass(pane, cid);
    if (tab === 'sched') return AC.classSched(pane, cid);
    if (tab === 'prints') return AC.classPrints(pane, cid);
    if (tab === 'ppt') return AC.classPpt(pane, cid);
    if (tab === 'files') return AC.folderView(pane, cid);
    return info(pane, cid);
  });

  /* ---------- 포인트 보드 (Dojo 방식) ---------- */
  function skillPicker(title, onPick) {
    const sk = AC.list(S.skills).sort((a, b) => (b.pts - a.pts) || AC.byName(a, b));
    const note = el('input', { type: 'text', maxlength: 100, placeholder: '메모 (선택) — 예: 3번 문제 풀이 발표' });
    let kind = 'pos';
    const grid = el('div', { class: 'skills' });
    const draw = () => mount(grid, sk.filter((k) => k.kind === kind).map((k) => el('button', { type: 'button', class: 'skill ' + k.kind, onclick: async () => { await onPick(k, note.value.trim()); p.close(); } }, el('span', { class: 'sk-name' }, k.name), el('span', { class: 'sk-pt' }, (k.pts > 0 ? '+' : '') + k.pts))), el('a', { class: 'skill add', href: '#/settings/skills' }, el('span', { class: 'sk-name' }, '항목 편집')));
    const tabsN = el('div', {});
    const drawTabs = () => mount(tabsN, AC.tabs([['pos', '칭찬'], ['neg', '노력 필요']], kind, (k) => { kind = k; drawTabs(); draw(); }));
    drawTabs(); draw();
    const p = modal(title, el('div', {}, tabsN, grid, note), [{ label: '닫기' }], { wide: true, nofocus: true });
    return p;
  }
  function burst(text, pos) { const b = el('div', { class: 'burst ' + (pos ? 'pos' : 'neg') }, text); document.body.appendChild(b); setTimeout(() => b.remove(), 1400); }

  async function board(pane, cid) {
    let selMode = false; const sel = new Set();
    const draw = () => {
      const st = AC.studentList(cid);
      const card = (s) => el('button', { type: 'button', class: 'stu' + (sel.has(s.id) ? ' sel' : ''), onclick: () => { if (selMode) { sel.has(s.id) ? sel.delete(s.id) : sel.add(s.id); draw(); } else give([s.id], s.name); } },
        el('span', { class: 'ava' }, AC.avaOf(s)), el('span', { class: 'nm' }, s.name), el('span', { class: 'ptb ' + ((s.pt || 0) < 0 ? 'neg' : '') }, String(s.pt || 0)));
      mount(pane, el('div', { class: 'row between toolbar' },
        el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm' + (selMode ? ' on' : ''), onclick: () => { selMode = !selMode; sel.clear(); draw(); } }, selMode ? '선택 끝내기' : '여러 명 선택'),
          selMode ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { st.forEach((s) => sel.add(s.id)); draw(); } }, '모두 선택') : null,
          selMode && sel.size ? el('button', { class: 'btn btn-primary btn-sm', onclick: () => give([...sel], `${sel.size}명`) }, `선택한 ${sel.size}명에게 포인트`) : null),
        el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => random(st) }, '랜덤 뽑기'), el('button', { class: 'btn btn-ghost btn-sm', onclick: timer }, '타이머'), el('a', { class: 'btn btn-ghost btn-sm', href: `#/class/${cid}/info` }, '학생 배정'))),
        st.length ? el('div', { class: 'board' }, el('button', { type: 'button', class: 'stu whole', onclick: () => give(st.map((s) => s.id), '반 전체') }, el('span', { class: 'ava all' }, '전체'), el('span', { class: 'nm' }, '반 전체'), el('span', { class: 'ptb' }, String(st.reduce((a, s) => a + (s.pt || 0), 0)))), st.map(card))
          : el('div', { class: 'card empty' }, '이 반에 학생이 없어요. ', el('a', { href: `#/class/${cid}/info` }, '학생 배정'), '에서 학생을 넣어 주세요.'),
        el('p', { class: 'faint', style: 'margin-top:10px;font-size:.85rem' }, '학생을 누르면 문제 풀이 +1, 지각 −1처럼 바로 포인트를 줄 수 있어요. 학생 이름을 길게 보고 싶으면 학생 메뉴에서 상세를 열어요.'));
    };
    async function give(ids, label) {
      await skillPicker(`${label} — 포인트 주기`, async (k, note) => {
        for (const sid of ids) await AC.givePoint(sid, k, cid, note);
        burst(`${k.pts > 0 ? '+' : ''}${k.pts} ${k.name}${ids.length > 1 ? ' × ' + ids.length : ''}`, k.pts >= 0);
        sel.clear(); draw();
      });
    }
    function random(st) { if (!st.length) return; const s = st[Math.floor(Math.random() * st.length)]; modal('랜덤 뽑기', el('div', { class: 'pick' }, el('div', { class: 'ava big' }, AC.avaOf(s)), el('h2', {}, s.name)), [{ label: '다시 뽑기', onclick: () => { random(st); } }, { label: '포인트 주기', onclick: () => { give([s.id], s.name); } }, { label: '닫기', primary: true }]); }
    draw();
  }
  function timer() {
    let left = 300, h = null; const disp = el('div', { class: 'timer' }, '05:00');
    const set = (s) => { left = s; disp.textContent = AC.pad(Math.floor(left / 60)) + ':' + AC.pad(left % 60); };
    const startT = () => { clearInterval(h); h = setInterval(() => { if (left <= 0) { clearInterval(h); disp.classList.add('done'); try { navigator.vibrate && navigator.vibrate(300); } catch (e) {} return; } set(left - 1); }, 1000); };
    modal('타이머', el('div', { class: 'center' }, disp, el('div', { class: 'row', style: 'justify-content:center' }, [1, 3, 5, 10, 15].map((m) => el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { disp.classList.remove('done'); set(m * 60); } }, m + '분'))), el('div', { class: 'row', style: 'justify-content:center;margin-top:8px' }, el('button', { class: 'btn btn-primary', onclick: startT }, '시작'), el('button', { class: 'btn btn-ghost', onclick: () => clearInterval(h) }, '멈춤'))), [{ label: '닫기', onclick: () => clearInterval(h) }]).then(() => clearInterval(h));
  }

  /* ---------- 진도표 ---------- */
  async function progress(pane, cid) {
    const c = S.classes[cid];
    let rows = AC.list(await db().get(P('progress/' + cid))).sort((a, b) => (a.ord || 0) - (b.ord || 0) || String(a.date).localeCompare(String(b.date)));
    const save = (r, patch) => { Object.assign(r, patch); return db().update(P(`progress/${cid}/${r.id}`), patch).catch((e) => toast('저장 실패: ' + e.message, 'err')); };
    const addRows = async (list) => { let ord = rows.reduce((m, r) => Math.max(m, r.ord || 0), 0); const up = {}; list.forEach((x) => { const id = db().key(P('progress/' + cid)); up[id] = { ord: ++ord, date: x.date || '', unit: x.unit || '', content: x.content || '', hw: x.hw || '', done: false, note: '' }; }); await db().update(P('progress/' + cid), up); rows = rows.concat(Object.keys(up).map((id) => Object.assign({ id }, up[id]))); draw(); };
    const draw = () => {
      const done = rows.filter((r) => r.done).length, today = AC.ymd(new Date());
      const inp = (r, k, ph, type) => el('input', { type: type || 'text', value: r[k] || '', placeholder: ph || '', 'aria-label': ph || k, onchange: (e) => save(r, { [k]: e.target.value }) });
      mount(pane, el('div', { class: 'row between toolbar' },
        el('div', { class: 'prog' }, el('div', { class: 'prog-bar' }, el('i', { style: { width: (rows.length ? (done / rows.length) * 100 : 0) + '%', background: c.color } })), el('span', { class: 'muted' }, `${done}/${rows.length}회 완료`)),
        el('div', { class: 'row' },
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addRows([{ date: '' }]) }, '+ 한 줄'),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: autoDates }, '수업 날짜로 채우기'),
          el('button', { class: 'btn btn-primary btn-sm', onclick: aiPlan }, '진도표 초안 (자동 작성)'),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: printIt }, '인쇄'))),
        rows.length ? el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl prog-tbl' }, el('thead', {}, el('tr', {}, ['회', '날짜', '단원', '수업 내용', '과제', '완료', ''].map((h) => el('th', {}, h)))),
          el('tbody', {}, rows.map((r, i) => el('tr', { class: (r.done ? 'done' : '') + (r.date === today ? ' today' : '') },
            el('td', { class: 'faint' }, i + 1), el('td', {}, inp(r, 'date', '날짜', 'date')), el('td', {}, inp(r, 'unit', '단원')), el('td', {}, inp(r, 'content', '수업 내용')), el('td', {}, inp(r, 'hw', '과제')),
            el('td', {}, el('input', { type: 'checkbox', checked: !!r.done, 'aria-label': (i + 1) + '회 완료', onchange: (e) => { save(r, { done: e.target.checked }); draw(); } })),
            el('td', {}, el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '삭제', onclick: async () => { await db().remove(P(`progress/${cid}/${r.id}`)); rows = rows.filter((x) => x !== r); draw(); } }, '✕'))))))) : el('div', { class: 'card empty' }, '진도표가 비어 있습니다.'));
    };
    async function autoDates() {
      if (!c.sched || !c.sched.length) return toast('반 정보에서 수업 요일·시간을 먼저 정해 주세요.', 'err');
      const start = el('input', { type: 'date', value: AC.ymd(new Date()) }), n = el('input', { type: 'number', min: 1, max: 120, value: 12 }), skip = el('input', { type: 'text', placeholder: '쉬는 날 (예: 2026-12-25, 2027-01-01)' });
      const empty = rows.filter((r) => !r.date);
      await modal('수업 날짜로 채우기', el('div', {}, el('p', { class: 'muted' }, `반 시간표(${AC.schedText(c.sched)})에 맞춰 날짜를 만들어요. 날짜가 빈 줄(${empty.length}개)이 있으면 먼저 채우고, 모자라면 새 줄을 만들어요.`), el('div', { class: 'grid g2' }, fld('시작일', start), fld('수업 횟수', n)), fld('쉬는 날', skip)), [{ label: '취소' }, { label: '만들기', primary: true, onclick: async () => {
        const ds = AC.sessionDates(c.sched, start.value, Math.max(1, Math.min(120, Number(n.value) || 1)), skip.value.split(/[,\s]+/).filter(Boolean));
        const fill = empty.slice(0, ds.length); fill.forEach((r, i) => save(r, { date: ds[i] }));
        if (ds.length > fill.length) await addRows(ds.slice(fill.length).map((d) => ({ date: d }))); else draw();
      } }]);
    }
    async function aiPlan() {
      const range = el('textarea', { rows: 3, placeholder: '교재·범위 (예: 쎈 중2-1 1~3단원, 개념원리 수학(상) 다항식~방정식)' }), n = el('input', { type: 'number', min: 1, max: 60, value: Math.max(8, rows.filter((r) => !r.unit).length || 12) }), ins = el('input', { type: 'text', placeholder: '추가 요청 (예: 4회마다 단원평가, 마지막 2회는 총정리)' }), start = el('input', { type: 'date', value: AC.ymd(new Date()) });
      await modal('진도표 초안 (자동 작성)', el('div', {}, el('p', { class: 'muted' }, `${c.name} (${[c.subject, c.level].filter(Boolean).join(', ')}) · 결과는 표 아래에 추가됩니다.`), fld('교재·범위', range), el('div', { class: 'grid g2' }, fld('수업 횟수', n), fld('시작일 (반 시간표로 날짜 배정)', start)), fld('추가 요청', ins)), [{ label: '취소' }, { label: '만들기', primary: true, onclick: async () => {
        if (!range.value.trim()) { toast('교재·범위를 적어 주세요', 'err'); return false; }
        const k = Math.max(1, Math.min(60, Number(n.value) || 12)); const dates = c.sched && c.sched.length ? AC.sessionDates(c.sched, start.value, k) : [];
        
        const r = await AC.ai('plan', { opts: { className: c.name, subject: c.subject, level: c.level, range: range.value.trim(), sessions: k, dates: dates.join(', '), instruction: ins.value.trim() } });
        const out = (r.rows || []).map((x, i) => Object.assign(x, { date: dates[i] || x.date || '' }));
        const empty = rows.filter((x) => !x.unit && !x.content);
        const fill = empty.slice(0, out.length); fill.forEach((r2, i) => save(r2, { date: out[i].date || r2.date || '', unit: out[i].unit, content: out[i].content, hw: out[i].hw }));
        if (out.length > fill.length) await addRows(out.slice(fill.length)); else draw();
        
      } }], { wide: true });
    }
    function printIt() {
      AC.printHtml(`${c.name} 진도표`, `<h1>${AC.esc(c.name)} 진도표</h1><p class="muted">${AC.esc([S.academy.name, c.subject, c.level, c.teacher, AC.schedText(c.sched)].filter(Boolean).join(' · '))}</p><table><thead><tr><th>회</th><th>날짜</th><th>단원</th><th>수업 내용</th><th>과제</th><th>완료</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${AC.esc(r.date)}</td><td>${AC.esc(r.unit)}</td><td>${AC.esc(r.content)}</td><td>${AC.esc(r.hw)}</td><td>${r.done ? '✔' : ''}</td></tr>`).join('')}</tbody></table>`);
    }
    draw();
  }

  /* ---------- 반 정보 · 학생 배정 ---------- */
  async function info(pane, cid) {
    const c = S.classes[cid];
    const all = AC.studentList(null).filter((s) => s.status !== 'left' && s.status !== 'expelled');
    const box = el('div', { class: 'assign' }, all.length ? all.map((s) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: !!(s.classes && s.classes[cid]), onchange: async (e) => { const on = e.target.checked; await db().set(P(`students/${s.id}/classes/${cid}`), on ? true : null); s.classes = s.classes || {}; if (on) S.students[s.id].classes = Object.assign({}, S.students[s.id].classes, { [cid]: true }); else if (S.students[s.id].classes) delete S.students[s.id].classes[cid];  } }), AC.avaOf(s), ' ', s.name, el('small', { class: 'faint' }, ' ' + [s.school, s.grade].filter(Boolean).join(' ')))) : el('div', { class: 'empty' }, '학생이 없어요. ', el('a', { href: '#/students' }, '학생 메뉴'), '에서 먼저 등록해 주세요.'));
    mount(pane, el('div', { class: 'grid g2' },
      el('div', { class: 'card' }, el('h3', {}, '반 정보'), el('dl', { class: 'kv' }, [['과목', c.subject], ['학년·수준', c.level], ['담당', c.teacher], ['강의실', c.room], ['수업 시간', AC.schedText(c.sched)], ['월 수강료', c.fee ? AC.won(c.fee) : ''], ['정원', c.cap || ''], ['메모', c.memo]].map(([k, v]) => [el('dt', {}, k), el('dd', {}, v || '-')])),
        el('div', { class: 'row', style: 'margin-top:12px' }, el('button', { class: 'btn btn-primary btn-sm', onclick: async () => { if (await classForm(Object.assign({ id: cid }, c))) AC.render(); } }, '고치기'),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { if (await confirmBox('반 보관', `${c.name} 반을 보관할까요? 목록·시간표에서 빠지고, 기록은 남아요.`, '보관')) { await db().update(P('classes/' + cid), { archived: true }); S.classes[cid].archived = true; AC.go('#/classes'); } } }, '보관'),
          el('button', { class: 'btn btn-danger btn-sm', onclick: async () => { if (await confirmBox('반 삭제', `${c.name} 반과 진도표를 지울까요? 학생과 포인트·성적 기록은 남아요.`, '삭제', true)) { await db().remove(P('classes/' + cid)); await db().remove(P('progress/' + cid)); delete S.classes[cid]; for (const s of AC.list(S.students)) if (s.classes && s.classes[cid]) { await db().remove(P(`students/${s.id}/classes/${cid}`)); delete S.students[s.id].classes[cid]; } AC.go('#/classes'); } } }, '삭제'))),
      el('div', { class: 'card' }, el('h3', {}, `학생 배정 (${AC.studentList(cid).length}명)`), el('p', { class: 'muted', style: 'font-size:.86rem' }, '체크하면 바로 이 반에 들어가요. 한 학생이 여러 반에 들어갈 수 있어요.'), box)));
  }

  /* ---------- 시간표 ---------- */
  AC.autoTimetable = async (main, mode) => {
    const cs = AC.classList().filter((c) => c.sched && c.sched.length);
    const ORDER = [1, 2, 3, 4, 5, 6, 0];
    let filter = mode || 'all';
    const teachers = [...new Set(cs.map((c) => c.teacher).filter(Boolean))], rooms = [...new Set(cs.map((c) => c.room).filter(Boolean))];
    const blocks = []; cs.forEach((c) => c.sched.forEach((x) => { const s = AC.toMin(x.s), e = AC.toMin(x.e); if (s !== null && e > s) blocks.push({ c, d: Number(x.d), s, e }); }));
    // 겹침(같은 강의실·같은 선생님)
    const clashes = [];
    for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) { const a = blocks[i], b = blocks[j]; if (a.d !== b.d || a.c === b.c || a.e <= b.s || b.e <= a.s) continue; if (a.c.room && a.c.room === b.c.room) clashes.push(`${DAYS[a.d]} ${a.c.room}: ${a.c.name} ↔ ${b.c.name}`); if (a.c.teacher && a.c.teacher === b.c.teacher) clashes.push(`${DAYS[a.d]} ${a.c.teacher} 선생님: ${a.c.name} ↔ ${b.c.name}`); }
    const pickedIds = filter.startsWith('c:') ? filter.slice(2).split(',').filter(Boolean) : [];
    const shown = blocks.filter((b) => filter === 'all' || b.c.teacher === filter.slice(2) && filter.startsWith('t:') || b.c.room === filter.slice(2) && filter.startsWith('r:') || filter.startsWith('c:') && pickedIds.includes(b.c.id));
    const minT = Math.min(14 * 60, ...shown.map((b) => b.s)), maxT = Math.max(22 * 60, ...shown.map((b) => b.e));
    const start = Math.floor(minT / 60) * 60, end = Math.ceil(maxT / 60) * 60, PX = 1.1;
    const today = new Date().getDay();
    const col = (d) => {
      const bs = shown.filter((b) => b.d === d).sort((a, b) => a.s - b.s);
      // 겹치는 블록은 옆으로 나란히
      const lanes = []; bs.forEach((b) => { let k = lanes.findIndex((end2) => end2 <= b.s); if (k < 0) { k = lanes.length; lanes.push(0); } lanes[k] = b.e; b.lane = k; });
      const n = Math.max(1, lanes.length);
      return el('div', { class: 'tt-col' + (d === today ? ' today' : '') }, el('div', { class: 'tt-day' }, DAYS[d]), el('div', { class: 'tt-body', style: { height: (end - start) * PX + 'px' } },
        bs.map((b) => el('a', { class: 'tt-blk', href: '#/class/' + b.c.id, title: `${b.c.name} ${AC.fromMin(b.s)}~${AC.fromMin(b.e)}`, style: { top: (b.s - start) * PX + 'px', height: (b.e - b.s) * PX - 2 + 'px', left: (b.lane * 100) / n + '%', width: 100 / n + '%', background: b.c.color } }, el('b', {}, b.c.name), el('span', {}, `${AC.fromMin(b.s)}~${AC.fromMin(b.e)}`), el('span', {}, [b.c.room, b.c.teacher].filter(Boolean).join(' · '))))));
    };
    const pickClasses = () => {
      const checks = cs.map((c) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', value: c.id, checked: pickedIds.includes(c.id) }), ' ', c.name));
      modal('반 여러 개 골라 보기', el('div', { class: 'grid g2' }, checks), [{ label: '취소' }, { label: '보기', primary: true }]).then((v) => {
        if (v !== '보기') return;
        const picked = checks.filter((l) => l.querySelector('input').checked).map((l) => l.querySelector('input').value);
        AC.go('#/timetable/auto?v=' + encodeURIComponent(picked.length ? 'c:' + picked.join(',') : 'all'));
      });
    };
    const hours = []; for (let m = start; m < end; m += 60) hours.push(m);
    mount(main, AC.head(el('a', { href: '#/timetable' }, '시간표'), '반별 자동 시간표', el('select', { 'aria-label': '보기', onchange: (e) => AC.go('#/timetable/auto?v=' + encodeURIComponent(e.target.value)) }, el('option', { value: 'all', selected: filter === 'all' }, '전체'), teachers.length ? el('optgroup', { label: '선생님' }, teachers.map((t) => el('option', { value: 't:' + t, selected: filter === 't:' + t }, t))) : null, rooms.length ? el('optgroup', { label: '강의실' }, rooms.map((r) => el('option', { value: 'r:' + r, selected: filter === 'r:' + r }, r))) : null, pickedIds.length ? el('option', { value: filter, selected: true, hidden: true }, cs.filter((c) => pickedIds.includes(c.id)).map((c) => c.name).join('+') || '고른 반') : null), el('button', { class: 'btn btn-ghost', onclick: pickClasses }, '반 여러 개 선택'), el('button', { class: 'btn btn-ghost', onclick: () => g.print() }, '인쇄'), el('a', { class: 'btn btn-primary', href: '#/timetable' }, '포스터 시간표 만들기')),
      pickedIds.length ? el('p', { class: 'faint', style: 'margin:-6px 0 8px' }, '고른 반: ', el('b', {}, cs.filter((c) => pickedIds.includes(c.id)).map((c) => c.name).join(' + ') || '없음'), ' ', el('a', { href: '#/timetable/auto' }, '(지우기)')) : null,
      clashes.length ? el('div', { class: 'card warn sec' }, el('b', {}, '겹치는 수업'), el('ul', {}, [...new Set(clashes)].map((x) => el('li', {}, x)))) : null,
      cs.length ? el('div', { class: 'card tt-wrap' }, el('div', { class: 'tt' }, el('div', { class: 'tt-col tt-hours' }, el('div', { class: 'tt-day' }, ''), el('div', { class: 'tt-body', style: { height: (end - start) * PX + 'px' } }, hours.map((m) => el('span', { style: { top: (m - start) * PX + 'px' } }, AC.fromMin(m))))), ORDER.map(col)))
        : el('div', { class: 'card empty' }, '수업 시간이 정해진 반이 없어요. 반 만들기에서 요일·시간을 넣으면 시간표가 자동으로 짜여요.'),
      el('p', { class: 'faint', style: 'font-size:.85rem;margin-top:8px' }, '시간표는 각 반의 "수업 시간"으로 자동으로 만들어져요. 블록을 누르면 반으로 가요.'));
  };
})(window);

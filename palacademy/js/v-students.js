/* PAL 아카데미 — 학생 목록(표 · 카드 · 미리보기) · 빠른 등록 · 학생 탭(포인트 · 성적 · 상담 · 정보 · AI 리포트). 학생 창은 v-profile.js */
(function (g) {
  'use strict';
  const AC = g.AC, { $, el, mount, toast, modal, confirmBox, fld, busy, db, P, F, S, STATUS } = AC;

  async function studentForm(s) {
    if (!AC.need('students')) return false;
    s = s || { status: 'active', classes: {} };
    const f = {
      name: el('input', { type: 'text', maxlength: 30, value: s.name || '' }), school: el('input', { type: 'text', maxlength: 30, value: s.school || '', placeholder: '○○중' }),
      grade: el('input', { type: 'text', maxlength: 10, value: s.grade || '', placeholder: '중2', list: 'dl-grade' }), phone: el('input', { type: 'tel', maxlength: 20, value: s.phone || '' }),
      parent: el('input', { type: 'text', maxlength: 30, value: s.parent || '', placeholder: '어머니 김○○' }), parentPhone: el('input', { type: 'tel', maxlength: 20, value: s.parentPhone || '' }),
      status: el('select', {}, Object.entries(STATUS).map(([k, v]) => el('option', { value: k, selected: k === (s.status || 'active') }, v))),
      joinedAt: el('input', { type: 'date', value: s.joinedAt || AC.ymd(new Date()) }), memo: el('textarea', { rows: 2, maxlength: 500 }, s.memo || ''),
      expelReason: el('textarea', { rows: 2, maxlength: 300, placeholder: '예: 수업 태도 · 교우 관계 문제로 학원에서 내보냄' }, s.expelledReason || ''),
    };
    const expelWrap = fld('퇴학 사유', f.expelReason, '퇴원과 달리 징계로 내보낸 경우예요.');
    expelWrap.style.display = f.status.value === 'expelled' ? '' : 'none';
    f.status.addEventListener('change', () => { expelWrap.style.display = f.status.value === 'expelled' ? '' : 'none'; });
    const cls = el('div', { class: 'assign' }, AC.classList().map((c) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', value: c.id, checked: !!(s.classes && s.classes[c.id]) }), el('span', { class: 'dot', style: { background: c.color } }), c.name)));
    let saved = null;
    await modal(s.id ? '학생 정보 고치기' : '학생 등록', el('div', {}, el('datalist', { id: 'dl-grade' }, ['초1', '초2', '초3', '초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3', 'N수'].map((v) => el('option', { value: v }))),
      el('div', { class: 'grid g2' }, fld('이름', f.name), fld('상태', f.status), fld('학교', f.school), fld('학년', f.grade), fld('학생 연락처', f.phone), fld('등록일', f.joinedAt), fld('학부모', f.parent), fld('학부모 연락처', f.parentPhone)),
      expelWrap, el('div', { class: 'fld' }, el('span', {}, '수강 반'), AC.classList().length ? cls : el('span', { class: 'faint' }, '반이 없어요.')), fld('메모', f.memo)),
    [{ label: '취소' }, { label: s.id ? '저장' : '등록', primary: true, onclick: async () => {
      if (!f.name.value.trim()) { toast('이름을 입력해 주세요', 'err'); return false; }
      const classes = {}; cls.querySelectorAll('input:checked').forEach((i) => { classes[i.value] = true; });
      const rec = { name: f.name.value.trim(), school: f.school.value.trim(), grade: f.grade.value.trim(), phone: f.phone.value.trim(), parent: f.parent.value.trim(), parentPhone: f.parentPhone.value.trim(), status: f.status.value, joinedAt: f.joinedAt.value, memo: f.memo.value.trim(), classes };
      if (f.status.value === 'expelled') Object.assign(rec, { expelledReason: f.expelReason.value.trim().slice(0, 300), expelledAt: (s.status === 'expelled' && s.expelledAt) || Date.now(), expelledBy: S.user.displayName || S.user.email || '' });
      if (s.id) { await db().update(P('students/' + s.id), Object.assign({}, rec, { classes: Object.keys(classes).length ? classes : null })); S.students[s.id] = Object.assign({}, S.students[s.id], rec); saved = s.id; }
      else { rec.createdAt = Date.now(); rec.pt = 0; const id = AC.rid(8); await db().set(P('students/' + id), rec); S.students[id] = rec; saved = id; }
    } }], { wide: true });
    return saved;
  }
  AC.studentForm = studentForm;

  async function bulkAdd() {
    if (!AC.need('students')) return;
    const ta = el('textarea', { rows: 8, placeholder: '한 줄에 한 명씩: 이름, 학교, 학년, 학생 연락처, 학부모 연락처\n예) 김하늘, 팔중, 중2, 010-1111-2222, 010-3333-4444\n이름만 적어도 돼요.' });
    const cls = el('select', {}, el('option', { value: '' }, '반 없음'), AC.classList().map((c) => el('option', { value: c.id }, c.name)));
    await modal('여러 명 한 번에 등록', el('div', {}, ta, fld('넣을 반', cls), el('p', { class: 'faint', style: 'font-size:.84rem' }, '엑셀에서 복사해 붙여넣어도 돼요 (탭으로 나뉜 칸도 읽어요).')), [{ label: '취소' }, { label: '등록', primary: true, onclick: async () => {
      const lines = ta.value.split('\n').map((x) => x.trim()).filter(Boolean); if (!lines.length) { toast('학생을 적어 주세요', 'err'); return false; }
      const up = {};
      lines.forEach((l) => { const p = l.split(/[,\t]/).map((x) => x.trim()); const id = AC.rid(8); up[id] = { name: p[0].slice(0, 30), school: (p[1] || '').slice(0, 30), grade: (p[2] || '').slice(0, 10), phone: (p[3] || '').slice(0, 20), parentPhone: (p[4] || '').slice(0, 20), status: 'active', joinedAt: AC.ymd(new Date()), pt: 0, createdAt: Date.now(), classes: cls.value ? { [cls.value]: true } : null }; });
      await db().update(P('students'), up); Object.assign(S.students, up); toast(`${lines.length}명을 등록했어요`, 'ok'); AC.render();
    } }], { wide: true });
  }

  /* ---------- 학원 > 학생 ---------- */
  AC.route('students', async (main) => {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    let st = q.get('st') || 'active', cid = q.get('c') || '', kw = '', cur = null;
    let view = localStorage.getItem('palacademy:sview') || 'tbl';
    const [tests, scores] = await Promise.all([db().get(P('tests')), db().get(P('scores')), AC.loadFaces ? AC.loadFaces() : null]);
    const lastScore = {}; AC.list(tests).sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach((t) => { const sc = (scores || {})[t.id] || {}; Object.keys(sc).forEach((sid) => { if (sc[sid].score !== undefined && sc[sid].score !== '') lastScore[sid] = { t, v: sc[sid].score }; }); });
    const listBox = el('div'), prev = el('aside', { class: 'sl-prev card', 'aria-label': '학생 미리보기' }, el('div', { class: 'sl-empty' }, el('b', {}, '학생을 눌러 보세요'), el('p', { class: 'faint' }, '수업 시간 · 이번 주 출결 · 점수를 여기서 바로 봐요. "자세히 보기"를 누르면 학생 창이 열려요.')));
    const counts = {}; AC.list(S.students).forEach((s) => { counts[s.status || 'active'] = (counts[s.status || 'active'] || 0) + 1; });
    const clsTags = (s) => Object.keys(s.classes || {}).filter((c) => S.classes[c]).map((c) => el('span', { class: 'tag', style: { borderColor: S.classes[c].color } }, S.classes[c].name));
    const narrow = () => g.innerWidth < 1100;
    const open = (s) => { if (narrow()) { const box = el('div', { class: 'sl-prev in-modal' }); modal(s.name, box, [{ label: '닫기' }], { wide: true }); preview(box, s); } else { cur = s.id; draw(); preview(prev, s); } };
    const draw = () => {
      const rows = AC.list(S.students).filter((s) => (st === 'all' || (s.status || 'active') === st) && (!cid || (s.classes && s.classes[cid])) && (!kw || [s.name, s.school, s.grade, s.phone, s.parentPhone, s.parent].join(' ').includes(kw))).sort(AC.byName);
      const face = (s, c) => (AC.faceEl ? AC.faceEl(s, c) : el('span', { class: 'ava ' + c }, AC.avaOf(s)));
      if (view === 'card') return mount(listBox, rows.length ? el('div', { class: 'sl-cards' }, rows.map((s) => el('button', { class: 'card sl-card' + (cur === s.id ? ' on' : ''), onclick: () => open(s), ondblclick: () => AC.go('#/student/' + s.id) },
        el('div', { class: 'sl-cban', style: { background: (S.classes[Object.keys(s.classes || {})[0]] || {}).color || '#5B6B7F' } }), face(s, 'sl-cface'), el('b', {}, s.name), el('div', { class: 'faint' }, [s.school, s.grade].filter(Boolean).join(' ') || ' '),
        el('div', { class: 'sl-ctags' }, clsTags(s)), el('div', { class: 'row', style: 'justify-content:center' }, el('span', { class: 'ptb ' + ((s.pt || 0) < 0 ? 'neg' : '') }, String(s.pt || 0)), el('span', { class: 'pill st-' + (s.status || 'active') }, STATUS[s.status || 'active']))))) : el('div', { class: 'card empty' }, '조건에 맞는 학생이 없어요.'));
      mount(listBox, el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['이름', '학교·학년', '반 · 수업 시간', '포인트', '최근 시험', '연락처', '상태'].map((h) => el('th', {}, h)))),
        el('tbody', {}, rows.length ? rows.map((s) => el('tr', { class: 'click' + (cur === s.id ? ' sel' : ''), onclick: () => open(s), ondblclick: () => AC.go('#/student/' + s.id) },
          el('td', {}, face(s, 'sm'), ' ', el('b', {}, s.name)), el('td', {}, [s.school, s.grade].filter(Boolean).join(' ') || '-'),
          el('td', {}, Object.keys(s.classes || {}).filter((c) => S.classes[c]).map((c) => el('div', { class: 'sl-ct' }, el('span', { class: 'tag', style: { borderColor: S.classes[c].color } }, S.classes[c].name), el('small', { class: 'faint' }, ' ' + AC.schedText(S.classes[c].sched))))),
          el('td', {}, el('span', { class: 'ptb ' + ((s.pt || 0) < 0 ? 'neg' : '') }, String(s.pt || 0))),
          el('td', {}, lastScore[s.id] ? `${lastScore[s.id].v}/${lastScore[s.id].t.max || 100}` : '-'),
          el('td', { class: 'faint' }, s.parentPhone || s.phone || '-'), el('td', {}, el('span', { class: 'pill st-' + (s.status || 'active') }, STATUS[s.status || 'active'])))) : el('tr', {}, el('td', { colspan: 7, class: 'empty' }, '조건에 맞는 학생이 없어요.'))))));
    };
    async function preview(box, s) {
      s = Object.assign({ id: s.id }, S.students[s.id] || s);
      const go = (t) => AC.go(`#/student/${s.id}${t ? '/' + t : ''}`);
      const cs = Object.keys(s.classes || {}).filter((c) => S.classes[c]).map((c) => Object.assign({ id: c }, S.classes[c]));
      const head = el('div', { class: 'sl-phead' }, el('div', { class: 'sl-pban', style: { background: `linear-gradient(120deg, ${(cs[0] || {}).color || '#2F5F9E'}, ${(cs[1] || cs[0] || {}).color || '#7A4E8C'})` } }),
        AC.faceEl ? AC.faceEl(s, 'sl-pface') : el('span', { class: 'ava sl-pface' }, AC.avaOf(s)),
        el('div', { class: 'sl-pname' }, el('b', {}, s.name), ' ', el('span', { class: 'pill st-' + (s.status || 'active') }, STATUS[s.status || 'active'])), el('div', { class: 'faint center' }, [s.school, s.grade].filter(Boolean).join(' ')));
      mount(box, head, el('div', { class: 'faint center' }, '불러오는 중…'));
      const Qk = AC.studentQuick ? await AC.studentQuick(s) : { att: {}, st: { rate: null, late: 0 }, next: '' };
      const today = AC.ymd(new Date()), mon = new Date(); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
      const week = []; for (let i = 0; i < 7; i++) { const d = new Date(mon); d.setDate(mon.getDate() + i); const k = AC.ymd(d); week.push({ k, d, ss: AC.sessionsOn ? AC.sessionsOn(s, k) : [] }); }
      const todaySess = AC.sessionsOn ? AC.sessionsOn(s, today) : [];
      const ls = lastScore[s.id];
      mount(box, head,
        el('div', { class: 'sl-pstats' }, el('div', {}, el('b', {}, String(s.pt || 0)), el('span', {}, '포인트')), el('div', {}, el('b', {}, Qk.st.rate === null ? '-' : Qk.st.rate + '%'), el('span', {}, '출석률 30일')), el('div', {}, el('b', {}, String(Qk.st.late || 0)), el('span', {}, '지각')), el('div', {}, el('b', {}, ls ? String(ls.v) : '-'), el('span', {}, '최근 시험'))),
        el('button', { class: 'btn btn-primary sl-more', onclick: () => go('') }, '자세히 보기 →'),
        el('h4', {}, '수업 시간'), cs.length ? cs.map((c) => el('div', { class: 'list-row' }, el('span', { class: 'dot', style: { background: c.color } }), el('b', {}, c.name), el('span', { class: 'grow faint' }, AC.schedText(c.sched) || '시간 미정'))) : el('p', { class: 'faint' }, '배정된 반이 없어요.'),
        Qk.next ? el('p', { class: 'sl-next' }, '⏰ 다음 수업: ', el('b', {}, Qk.next)) : null,
        el('h4', {}, '이번 주'), el('div', { class: 'sl-week' }, week.map((w) => el('div', { class: 'sl-wd' + (w.k === today ? ' today' : '') }, el('small', {}, AC.DAYS[w.d.getDay()]), w.ss.length ? w.ss.map((x) => { const r = ((Qk.att[w.k] || {})[x.c.id]); return el('div', { class: 'sl-wses' + (r ? ' att-' + r.st : ''), title: `${x.c.name} ${x.s}~${x.e}${r ? ' · ' + AC.ATT[r.st][0] : ''}`, style: { borderColor: x.c.color } }, x.s); }) : el('span', { class: 'faint' }, '·')))),
        todaySess.length ? [el('h4', {}, '오늘 출결'), todaySess.map((x) => { const r = ((Qk.att[today] || {})[x.c.id]);
          return el('div', { class: 'list-row' }, el('span', { class: 'grow' }, x.c.name, el('small', { class: 'faint' }, ` ${x.s}~${x.e}`)), el('div', { class: 'att-btns sm' }, ['in', 'late', 'absent'].map((k) => el('button', { type: 'button', class: 'att-b att-' + k + (r && r.st === k ? ' on' : ''), onclick: async () => { if (!AC.need('students')) return; if (k === 'late') { if (await AC.attendPick(s, today, x.c.id, r)) preview(box, s); return; } await AC.setAttend(s.id, today, x.c.id, r && r.st === k ? null : { st: k, cid: x.c.id }); preview(box, s); } }, AC.ATT[k][0])))); })] : null,
        el('h4', {}, '연락처'), [['학생', s.phone], [s.parent || '학부모', s.parentPhone]].filter(([, v]) => v).map(([k, v]) => el('div', { class: 'list-row' }, el('span', { class: 'faint', style: 'min-width:60px' }, k), el('a', { href: 'tel:' + v }, v))),
        !s.phone && !s.parentPhone ? el('p', { class: 'faint' }, '연락처 없음') : null,
        el('div', { class: 'sl-pbtns' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => go('cal') }, '달력'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => go('prog') }, '진도'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => go('scores') }, '성적'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.studentTabs.giveOne(s) }, '+ 포인트'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.go('#/enroll/' + s.id) }, '고치기')));
    }
    const search = el('input', { type: 'search', placeholder: '이름·학교·연락처 검색', oninput: (e) => { kw = e.target.value.trim(); draw(); } });
    const vbtn = (k, t) => el('button', { type: 'button', class: view === k ? 'on' : '', 'aria-pressed': String(view === k), onclick: (e) => { view = k; localStorage.setItem('palacademy:sview', k); e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); }); draw(); } }, t);
    mount(main, AC.head('STUDENTS', '학생', el('button', { class: 'btn btn-ghost', onclick: bulkAdd }, '여러 명 등록'), el('button', { class: 'btn btn-ghost', onclick: async () => { const id = await studentForm(); if (id) AC.go('#/student/' + id); } }, '빠른 등록'), el('a', { class: 'btn btn-primary', href: '#/enroll' }, '+ 신규 학생 등록')),
      el('div', { class: 'row toolbar' }, AC.tabs([['active', `재원 ${counts.active || 0}`], ['trial', `체험 ${counts.trial || 0}`], ['paused', `휴원 ${counts.paused || 0}`], ['left', `퇴원 ${counts.left || 0}`], ['expelled', `퇴학 ${counts.expelled || 0}`], ['all', '전체']], st, (k) => { st = k; AC.go('#/students?st=' + k + (cid ? '&c=' + cid : '')); }),
        el('select', { 'aria-label': '반', onchange: (e) => { cid = e.target.value; draw(); } }, el('option', { value: '' }, '모든 반'), AC.classList().map((c) => el('option', { value: c.id, selected: c.id === cid }, c.name))), search,
        el('div', { class: 'seg' }, vbtn('tbl', '표'), vbtn('card', '카드')),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.csv(`학생명단_${AC.ymd(new Date())}.csv`, [['이름', '학교', '학년', '반', '포인트', '학생 연락처', '학부모', '학부모 연락처', '상태', '등록일']].concat(AC.list(S.students).sort(AC.byName).map((s) => [s.name, s.school, s.grade, Object.keys(s.classes || {}).map(AC.className).filter(Boolean).join('/'), s.pt || 0, s.phone, s.parent, s.parentPhone, STATUS[s.status || 'active'], s.joinedAt]))) }, 'CSV')),
      el('div', { class: 'sl-wrap' }, listBox, prev));
    draw();
  });

  /* 학생 상세 화면(v-profile.js)에서 쓰는 탭들 */
  AC.studentTabs = { points, scores, consult, report, info: infoTab, giveOne };

  function giveOne(s) {
    const sk = AC.list(S.skills).sort((a, b) => b.pts - a.pts);
    const note = el('input', { type: 'text', maxlength: 100, placeholder: '메모 (선택)' });
    const cls = el('select', { 'aria-label': '어느 반에서' }, el('option', { value: '' }, '반 선택 안 함'), Object.keys(s.classes || {}).filter((c) => S.classes[c]).map((c) => el('option', { value: c }, S.classes[c].name)));
    const custom = el('input', { type: 'number', step: 1, placeholder: '직접 점수 (예: 3 또는 -2)', style: 'max-width:180px' });
    const customName = el('input', { type: 'text', maxlength: 30, placeholder: '항목 이름' });
    let dlg;
    const pick = async (k) => { await AC.givePoint(s.id, k, cls.value, note.value.trim()); toast(`${s.name}: ${k.pts > 0 ? '+' : ''}${k.pts} ${k.name}`, k.pts >= 0 ? 'ok' : 'warn'); dlg.close(); AC.render(); };
    dlg = modal(`${s.name} — 포인트 주기`, el('div', {},
      el('h4', {}, '칭찬'), el('div', { class: 'skills' }, sk.filter((k) => k.kind === 'pos').map((k) => el('button', { type: 'button', class: 'skill pos', onclick: () => pick(k) }, el('span', { class: 'sk-name' }, k.name), el('span', { class: 'sk-pt' }, '+' + k.pts)))),
      el('h4', {}, '노력 필요'), el('div', { class: 'skills' }, sk.filter((k) => k.kind === 'neg').map((k) => el('button', { type: 'button', class: 'skill neg', onclick: () => pick(k) }, el('span', { class: 'sk-name' }, k.name), el('span', { class: 'sk-pt' }, String(k.pts))))),
      el('div', { class: 'grid g2' }, fld('어느 반에서', cls), fld('메모', note)),
      el('div', { class: 'row' }, customName, custom, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { const v = Math.round(Number(custom.value)); if (!v || !customName.value.trim()) return toast('항목 이름과 점수를 넣어 주세요', 'err'); pick({ id: '', name: customName.value.trim(), pts: v }); } }, '직접 주기'))),
    [{ label: '닫기' }], { wide: true, nofocus: true });
  }

  async function points(pane, s) {
    const raw = await db().get(P('points/' + s.id));
    const rows = AC.list(raw).sort((a, b) => b.at - a.at);
    const pos = rows.filter((r) => r.pts >= 0), neg = rows.filter((r) => r.pts < 0);
    const sum = (a) => a.reduce((x, r) => x + Math.abs(r.pts), 0);
    const posPct = rows.length ? Math.round((sum(pos) / Math.max(1, sum(pos) + sum(neg))) * 100) : 0;
    const bySkill = {}; rows.forEach((r) => { const k = r.name; bySkill[k] = bySkill[k] || { name: k, pts: 0, n: 0, pos: r.pts >= 0 }; bySkill[k].pts += r.pts; bySkill[k].n++; });
    // 최근 8주 주별 합계
    const weeks = []; for (let i = 7; i >= 0; i--) { const end = Date.now() - i * 7 * 864e5, start = end - 7 * 864e5; weeks.push({ label: i ? i + '주 전' : '이번 주', v: rows.filter((r) => r.at > start && r.at <= end).reduce((a, r) => a + r.pts, 0) }); }
    mount(pane, el('div', { class: 'grid g4' }, AC.stat(String(s.pt || 0), '합계'), AC.stat('+' + sum(pos), '칭찬'), AC.stat('−' + sum(neg), '노력 필요'), AC.stat(posPct + '%', '긍정 비율', posPct >= 70 ? 'good' : posPct < 50 && rows.length ? 'bad' : '')),
      el('div', { class: 'grid g2 sec' },
        el('div', { class: 'card' }, el('h3', {}, '항목별'), Object.values(bySkill).sort((a, b) => b.n - a.n).map((k) => el('div', { class: 'list-row' }, el('span', { class: 'grow' }, k.name), el('span', { class: 'faint' }, k.n + '회'), el('b', { class: k.pts >= 0 ? 'c-pos' : 'c-neg' }, (k.pts > 0 ? '+' : '') + k.pts))), !rows.length ? el('div', { class: 'empty' }, '아직 포인트가 없어요.') : null),
        el('div', { class: 'card' }, el('h3', {}, '주별 포인트'), AC.barChart(weeks.map((w) => ({ label: w.label, v: Math.max(0, w.v) })), { label: '주별 포인트' }))),
      el('div', { class: 'card sec' }, el('h3', {}, '기록'), rows.length ? rows.slice(0, 200).map((r) => el('div', { class: 'list-row' }, el('b', { class: r.pts >= 0 ? 'c-pos' : 'c-neg', style: 'min-width:38px' }, (r.pts > 0 ? '+' : '') + r.pts), el('span', { class: 'grow' }, r.name, r.note ? el('span', { class: 'faint' }, ' — ' + r.note) : null), el('span', { class: 'faint' }, [AC.className(r.cid), AC.fmtDT(r.at), r.by].filter(Boolean).join(' · ')), el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '취소', title: '이 포인트 취소', onclick: async () => { if (await confirmBox('포인트 취소', `${r.name} ${r.pts}점을 취소할까요?`, '취소하기')) { await AC.undoPoint(s.id, r.id, r); AC.render(); } } }, '✕'))) : el('div', { class: 'empty' }, '아직 기록이 없어요.')));
  }

  async function scores(pane, s) {
    const [tests, sc] = await Promise.all([db().get(P('tests')), db().get(P('scores'))]);
    const rows = AC.list(tests).filter((t) => sc && sc[t.id] && sc[t.id][s.id] && sc[t.id][s.id].score !== undefined && sc[t.id][s.id].score !== '').sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map((t) => { const all = Object.values(sc[t.id]).map((x) => Number(x.score)).filter((x) => Number.isFinite(x)); const v = Number(sc[t.id][s.id].score); return { t, v, pct: Math.round((v / (t.max || 100)) * 100), avg: all.length ? Math.round(all.reduce((a, b) => a + b, 0) / all.length * 10) / 10 : 0, rank: all.filter((x) => x > v).length + 1, n: all.length, note: sc[t.id][s.id].note }; });
    const subjects = [...new Set(rows.map((r) => r.t.subject || '기타'))];
    mount(pane, rows.length ? el('div', {},
      el('div', { class: 'grid g3' }, AC.stat(rows.length + '회', '시험'), AC.stat(Math.round(rows.reduce((a, r) => a + r.pct, 0) / rows.length) + '점', '평균 (100점 환산)'), AC.stat(rows[rows.length - 1].pct + '점', '최근')),
      subjects.map((sub) => el('div', { class: 'card sec' }, el('h3', {}, sub + ' 점수 추이 (100점 환산)'), AC.lineChart(rows.filter((r) => (r.t.subject || '기타') === sub).map((r) => ({ label: r.t.name, v: r.pct })), { max: 100 }))),
      el('div', { class: 'card sec tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['날짜', '시험', '반', '점수', '반 평균', '석차', '메모'].map((h) => el('th', {}, h)))), el('tbody', {}, rows.slice().reverse().map((r) => el('tr', { class: 'click', onclick: () => AC.go('#/tests/' + r.t.id) }, el('td', {}, r.t.date || ''), el('td', {}, r.t.name), el('td', {}, AC.className(r.t.cid) || '-'), el('td', {}, el('b', {}, `${r.v}/${r.t.max || 100}`)), el('td', {}, r.avg), el('td', {}, `${r.rank}/${r.n}`), el('td', { class: 'faint' }, r.note || '')))))))
      : el('div', { class: 'card empty' }, '시험 점수가 아직 없어요. 성적 메뉴에서 시험을 만들고 점수를 넣어 주세요. ', el('a', { href: '#/tests' }, '성적으로 가기')));
  }

  async function consult(pane, s) {
    const rows = AC.list(await db().get(P('consult/' + s.id))).sort((a, b) => b.at - a.at);
    const ta = el('textarea', { rows: 3, maxlength: 2000, placeholder: '상담 내용 (학부모 통화, 학생 면담 등)' });
    const kind = el('select', {}, ['학부모 상담', '학생 면담', '전화', '문자·알림', '기타'].map((k) => el('option', {}, k)));
    mount(pane, el('div', { class: 'card' }, el('div', { class: 'row' }, kind), ta, el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'btn btn-primary btn-sm', onclick: (e) => busy(e.currentTarget, async () => { if (!ta.value.trim()) return; await db().push(P('consult/' + s.id), { at: Date.now(), kind: kind.value, text: ta.value.trim(), by: S.user.displayName || S.user.email }); AC.render(); }) }, '기록 남기기'))),
      el('div', { class: 'card sec' }, rows.length ? rows.map((r) => el('div', { class: 'consult' }, el('div', { class: 'row between' }, el('b', {}, r.kind || '상담'), el('span', { class: 'faint' }, AC.fmtDT(r.at) + ' · ' + (r.by || ''), ' ', el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '삭제', onclick: async () => { if (await confirmBox('삭제', '이 상담 기록을 지울까요?', '삭제', true)) { await db().remove(P(`consult/${s.id}/${r.id}`)); AC.render(); } } }, '✕'))), el('p', { class: 'pre' }, r.text))) : el('div', { class: 'empty' }, '상담 기록이 없어요.')));
  }

  function infoTab(pane, s) {
    mount(pane, el('div', { class: 'card' }, el('dl', { class: 'kv' }, [['학교', s.school], ['학년', s.grade], ['학생 연락처', s.phone], ['학부모', s.parent], ['학부모 연락처', s.parentPhone], ['등록일', s.joinedAt], ['상태', STATUS[s.status || 'active']]].concat(s.status === 'expelled' ? [['퇴학 사유', s.expelledReason], ['퇴학 처리일', s.expelledAt ? AC.fmtDate(s.expelledAt) : ''], ['처리자', s.expelledBy]] : []).concat([['메모', s.memo]]).map(([k, v]) => [el('dt', {}, k), el('dd', {}, v || '-')])),
      el('div', { class: 'row', style: 'margin-top:12px' }, el('button', { class: 'btn btn-primary btn-sm', onclick: async () => { if (await studentForm(s)) AC.render(); } }, '빠른 고치기'), el('a', { class: 'btn btn-ghost btn-sm', href: '#/enroll/' + s.id }, '등록 카드 (성적 · 희망 반 …)'),
        el('button', { class: 'btn btn-danger btn-sm', onclick: async () => { if (await confirmBox('학생 삭제', `${s.name} 학생과 포인트·상담 기록을 모두 지울까요? 보통은 상태를 "퇴원"으로 바꾸는 것을 권해요.`, '삭제', true)) { await db().remove(P('students/' + s.id)); await db().remove(P('points/' + s.id)); await db().remove(P('consult/' + s.id)); delete S.students[s.id]; AC.go('#/students'); } } }, '삭제'))));
  }

  /* ---------- AI 학부모 리포트 ---------- */
  async function report(pane, s) {
    const [pts, tests, sc] = await Promise.all([db().get(P('points/' + s.id)), db().get(P('tests')), db().get(P('scores'))]);
    const since = Date.now() - 31 * 864e5;
    const recent = AC.list(pts).filter((r) => r.at > since);
    const bySkill = {}; recent.forEach((r) => { bySkill[r.name] = (bySkill[r.name] || 0) + 1; });
    const exams = AC.list(tests).filter((t) => sc && sc[t.id] && sc[t.id][s.id]).sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(-6).map((t) => ({ 시험: t.name, 날짜: t.date, 점수: sc[t.id][s.id].score, 만점: t.max || 100 }));
    const summary = { 이름: s.name, 학년: [s.school, s.grade].filter(Boolean).join(' '), 수강반: Object.keys(s.classes || {}).map(AC.className).filter(Boolean), 최근한달_포인트_항목별횟수: bySkill, 최근한달_포인트합계: recent.reduce((a, r) => a + r.pts, 0), 최근시험: exams, 선생님메모: s.memo || '' };
    const out = el('textarea', { rows: 9, placeholder: 'AI가 쓴 코멘트가 여기에 나와요. 고쳐서 복사해 쓰세요.' });
    const tone = el('select', {}, ['따뜻하고 정중하게', '간결하게', '격려 위주로', '개선점을 분명하게'].map((t) => el('option', {}, t)));
    mount(pane, el('div', { class: 'card' }, el('h3', {}, '학부모 리포트 코멘트'), el('p', { class: 'muted', style: 'font-size:.88rem' }, '최근 한 달 포인트 기록과 최근 시험 점수로 AI(Gemini)가 코멘트 초안을 써요. 개인정보는 이름·학년·기록만 보내요.'),
      el('details', {}, el('summary', { class: 'faint' }, 'AI에게 보내는 내용 보기'), el('pre', { class: 'pre code' }, JSON.stringify(summary, null, 2))),
      el('div', { class: 'row', style: 'margin:10px 0' }, tone, el('button', { class: 'btn btn-primary btn-sm', onclick: (e) => busy(e.currentTarget, async () => { const r = await AC.ai('comment', { student: summary, tone: tone.value }); out.value = r.comment || ''; }) }, '코멘트 초안 (자동 작성)'), el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { try { await navigator.clipboard.writeText(out.value); toast('복사했어요', 'ok'); } catch (e) { toast('복사하지 못했어요', 'err'); } } }, '복사')), out));
  }
})(window);

/* PAL 아카데미 — 상담 · 입학 문의 (문의 → 상담 예약 → 체험 → 등록 / 보류)
 * 저장: data/{aid}/leads/{id} = { name, grade, school, parent, phone, subjects:[], source, status, at:'YYYY-MM-DDTHH:MM', memo, logs:{id:{t, text, by}}, sid, createdAt, updatedAt } */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, db, P, S } = AC;
  const LS = { new: '문의', booked: '상담 예약', trial: '체험 수업', joined: '등록', hold: '보류' };
  const SOURCES = ['전화', '방문', '지인 소개', '블로그 · 검색', '전단지 · 포스터', '인스타그램', '재원생 형제', '기타'];
  const by = () => S.user.displayName || S.user.email || '';
  const whenText = (at) => { if (!at) return ''; const d = new Date(at); if (isNaN(d)) return at; return d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' }); };
  AC.LEAD_STATUS = LS;

  async function leadForm(L) {
    if (!AC.need('leads')) return false;
    L = L || { status: 'new', subjects: [] };
    const f = {
      name: el('input', { type: 'text', maxlength: 30, value: L.name || '', placeholder: '학생 이름' }),
      grade: el('input', { type: 'text', maxlength: 10, value: L.grade || '', placeholder: '중2', list: 'dl-lgrade' }),
      school: el('input', { type: 'text', maxlength: 30, value: L.school || '', placeholder: '○○중' }),
      parent: el('input', { type: 'text', maxlength: 30, value: L.parent || '', placeholder: '어머니' }),
      phone: el('input', { type: 'tel', maxlength: 20, value: L.phone || '', placeholder: '010-0000-0000' }),
      source: el('select', {}, el('option', { value: '' }, '선택'), SOURCES.map((s) => el('option', { value: s, selected: s === L.source }, s))),
      status: el('select', {}, Object.entries(LS).map(([k, v]) => el('option', { value: k, selected: k === (L.status || 'new') }, v))),
      at: el('input', { type: 'datetime-local', value: L.at || '' }),
      memo: el('textarea', { rows: 3, maxlength: 1000, placeholder: '현재 실력 · 원하는 수업 · 가능한 요일 등' }, L.memo || ''),
    };
    const subj = AC.chips(AC.subjects(), L.subjects || [], '관심 과목');
    let saved = null;
    await modal(L.id ? '문의 고치기' : '문의 등록', el('div', {},
      el('datalist', { id: 'dl-lgrade' }, ['초1', '초2', '초3', '초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3'].map((v) => el('option', { value: v }))),
      el('div', { class: 'grid g2' }, fld('학생 이름', f.name), fld('학년', f.grade), fld('학교', f.school), fld('학부모', f.parent), fld('연락처', f.phone), fld('알게 된 경로', f.source), fld('진행 상태', f.status), fld('상담 · 체험 일시', f.at)),
      fld('관심 과목', subj.node), fld('메모', f.memo)),
    [{ label: '취소' }, { label: L.id ? '저장' : '등록', primary: true, onclick: async () => {
      if (!f.name.value.trim() && !f.phone.value.trim()) { toast('이름이나 연락처를 적어 주세요', 'err'); return false; }
      const rec = { name: f.name.value.trim(), grade: f.grade.value.trim(), school: f.school.value.trim(), parent: f.parent.value.trim(), phone: f.phone.value.trim(), source: f.source.value, status: f.status.value, at: f.at.value, memo: f.memo.value.trim(), subjects: subj.get(), updatedAt: Date.now() };
      if (L.id) { await db().update(P('leads/' + L.id), rec); saved = L.id; }
      else { rec.createdAt = Date.now(); rec.by = by(); const id = AC.rid(10); await db().set(P('leads/' + id), rec); saved = id; }
    } }], { wide: true });
    return saved;
  }

  async function toStudent(L) {
    if (L.sid && S.students[L.sid]) { AC.go('#/student/' + L.sid); return; }
    const id = await AC.studentForm({ name: L.name || '', school: L.school || '', grade: L.grade || '', parent: L.parent || '', parentPhone: L.phone || '', status: L.status === 'trial' ? 'trial' : 'active', memo: [L.subjects && L.subjects.length ? '관심 과목: ' + L.subjects.join(', ') : '', L.memo || ''].filter(Boolean).join('\n'), classes: {} });
    if (!id) return;
    await db().update(P('leads/' + L.id), { sid: id, status: S.students[id] && S.students[id].status === 'trial' ? 'trial' : 'joined', updatedAt: Date.now() });
    toast('학생으로 등록했어요', 'ok'); AC.render();
  }

  async function detail(L) {
    const logs = AC.list(L.logs).sort((a, b) => (b.t || 0) - (a.t || 0));
    const note = el('textarea', { rows: 2, maxlength: 500, placeholder: '통화 · 상담 내용을 적어 두세요' });
    const v = await modal(L.name || L.phone || '문의', el('div', {},
      el('div', { class: 'kv' },
        el('span', {}, '상태'), el('b', {}, el('span', { class: 'pill ld-' + L.status }, LS[L.status] || L.status)),
        el('span', {}, '학년 · 학교'), el('span', {}, [L.grade, L.school].filter(Boolean).join(' · ') || '-'),
        el('span', {}, '연락처'), el('span', {}, L.phone ? el('a', { href: 'tel:' + L.phone }, L.phone) : '-', L.parent ? ' (' + L.parent + ')' : ''),
        el('span', {}, '관심 과목'), el('span', {}, (L.subjects || []).join(', ') || '-'),
        el('span', {}, '상담 · 체험'), el('span', {}, whenText(L.at) || '-'),
        el('span', {}, '경로'), el('span', {}, L.source || '-'),
        el('span', {}, '등록일'), el('span', {}, AC.fmtDT(L.createdAt))),
      L.memo ? el('p', { class: 'pre', style: 'margin:10px 0' }, L.memo) : null,
      el('h3', { style: 'margin:14px 0 6px;font-size:.95rem' }, '상담 기록'), note,
      logs.length ? el('div', { class: 'ld-logs' }, logs.map((x) => el('div', { class: 'ld-log' }, el('span', { class: 'faint' }, AC.fmtDT(x.t), x.by ? ' · ' + x.by : ''), el('div', { class: 'pre' }, x.text)))) : null),
    [{ label: '삭제', danger: true }, { label: '고치기' }, { label: L.sid ? '학생 보기' : '학생으로 등록' }, { label: '기록 저장', primary: true, onclick: async () => {
      if (!note.value.trim()) { toast('기록할 내용을 적어 주세요', 'err'); return false; }
      await db().set(P(`leads/${L.id}/logs/${AC.rid(8)}`), { t: Date.now(), text: note.value.trim(), by: by() }); await db().update(P('leads/' + L.id), { updatedAt: Date.now() });
    } }], { wide: true });
    if (v === '고치기') { if (await leadForm(L)) AC.render(); }
    else if (v === '학생으로 등록' || v === '학생 보기') toStudent(L);
    else if (v === '삭제') { if (await confirmBox('문의 삭제', `${L.name || L.phone} 문의를 삭제할까요?`, '삭제', true)) { await db().remove(P('leads/' + L.id)); AC.render(); } }
    else if (v === '기록 저장') AC.render();
  }

  AC.route('leads', async (main) => {
    const all = AC.list(await db().get(P('leads'))).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    let st = new URLSearchParams(location.hash.split('?')[1] || '').get('st') || 'open', kw = '';
    const cnt = {}; all.forEach((x) => { cnt[x.status] = (cnt[x.status] || 0) + 1; });
    const month = AC.ym(); const thisMonth = all.filter((x) => AC.ym(new Date(x.createdAt || 0)) === month);
    const joinedM = thisMonth.filter((x) => x.status === 'joined').length;
    const upcoming = all.filter((x) => x.at && (x.status === 'booked' || x.status === 'trial') && new Date(x.at) >= new Date(Date.now() - 3600e3)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const body = el('tbody'); const tabsBox = el('div');
    const pick = (x) => (st === 'open' ? !['joined', 'hold'].includes(x.status) : st === 'all' || x.status === st);
    const setStatus = async (L, v) => { await db().update(P('leads/' + L.id), { status: v, updatedAt: Date.now() }); L.status = v; if (v === 'joined' && !L.sid && await confirmBox('학생 등록', `${L.name || '이 학생'}을(를) 학생 목록에도 등록할까요?`, '등록')) toStudent(L); else AC.render(); };
    const draw = () => {
      mount(tabsBox, AC.tabs([['open', `진행 중 ${all.filter((x) => !['joined', 'hold'].includes(x.status)).length}`]].concat(Object.entries(LS).map(([k, v]) => [k, `${v} ${cnt[k] || 0}`])).concat([['all', `전체 ${all.length}`]]), st, (k) => { st = k; draw(); }));
      const rows = all.filter(pick).filter((x) => !kw || [x.name, x.school, x.grade, x.phone, x.parent, x.memo].join(' ').includes(kw));
      mount(body, rows.length ? rows.map((L) => el('tr', { class: 'click', onclick: (e) => { if (!e.target.closest('select,a')) detail(L); } },
        el('td', {}, el('b', {}, L.name || '(이름 없음)'), L.sid ? el('span', { class: 'tag', style: { marginLeft: '6px' } }, '학생') : null),
        el('td', {}, [L.grade, L.school].filter(Boolean).join(' · ') || '-'),
        el('td', {}, (L.subjects || []).join(', ') || '-'),
        el('td', { class: 'faint' }, L.phone ? el('a', { href: 'tel:' + L.phone }, L.phone) : '-'),
        el('td', {}, whenText(L.at) || '-'),
        el('td', { class: 'faint' }, L.source || '-'),
        el('td', {}, el('select', { class: 'ld-sel ld-' + L.status, onchange: (e) => setStatus(L, e.target.value) }, Object.entries(LS).map(([k, v]) => el('option', { value: k, selected: k === L.status }, v))))))
        : el('tr', {}, el('td', { colspan: 7, class: 'empty' }, all.length ? '조건에 맞는 문의가 없어요.' : '아직 문의가 없어요. 전화 · 방문 문의가 오면 [문의 등록]으로 적어 두세요.')));
    };
    const search = el('input', { type: 'search', placeholder: '이름 · 학교 · 연락처 검색', oninput: (e) => { kw = e.target.value.trim(); draw(); } });
    mount(main,
      AC.head('', '상담 · 입학 문의', el('button', { class: 'btn btn-ghost', onclick: () => AC.csv(`상담문의_${AC.ymd(new Date())}.csv`, [['이름', '학년', '학교', '학부모', '연락처', '관심 과목', '경로', '상태', '상담 일시', '메모', '등록일']].concat(all.map((x) => [x.name, x.grade, x.school, x.parent, x.phone, (x.subjects || []).join(' '), x.source, LS[x.status], x.at, x.memo, AC.ymd(new Date(x.createdAt || 0))]))) }, '엑셀(CSV)로 저장'),
        el('button', { class: 'btn btn-primary', onclick: async () => { if (await leadForm()) AC.render(); } }, '문의 등록')),
      el('div', { class: 'grid g4 sec' }, AC.stat(thisMonth.length, '이번 달 문의'), AC.stat(joinedM, '이번 달 등록'), AC.stat(thisMonth.length ? Math.round((joinedM / thisMonth.length) * 100) + '%' : '-', '등록 전환율'), AC.stat(upcoming.length, '예정된 상담 · 체험')),
      upcoming.length ? el('div', { class: 'card sec' }, el('h2', {}, '다가오는 상담 · 체험'), upcoming.slice(0, 6).map((L) => el('a', { class: 'list-row', href: '#', onclick: (e) => { e.preventDefault(); detail(L); } },
        el('span', { class: 'pill ld-' + L.status }, LS[L.status]), el('b', { class: 'grow' }, L.name || L.phone, el('span', { class: 'faint' }, ' ', [L.grade, (L.subjects || []).join(', ')].filter(Boolean).join(' · '))), el('span', { class: 'muted' }, whenText(L.at))))) : null,
      el('div', { class: 'toolbar' }, tabsBox, search),
      el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['이름', '학년 · 학교', '관심 과목', '연락처', '상담 · 체험', '경로', '상태'].map((h) => el('th', {}, h)))), body)));
    draw();
  });
})(window);

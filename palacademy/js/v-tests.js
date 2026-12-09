/* PAL 아카데미 — 성적: 시험 만들기 · 점수 입력 · 통계 · 석차 */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, db, P, S } = AC;

  async function testForm(t, cid) {
    if (!AC.need('tests')) return false;
    t = t || { cid: cid || '', date: AC.ymd(new Date()), max: 100 };
    const name = el('input', { type: 'text', maxlength: 60, value: t.name || '', placeholder: '예: 12월 단원평가 (일차함수)' });
    const date = el('input', { type: 'date', value: t.date || '' });
    const cls = el('select', {}, el('option', { value: '' }, '반 없음 (전체 재원생)'), AC.classList().map((c) => el('option', { value: c.id, selected: c.id === t.cid }, c.name)));
    const max = el('input', { type: 'number', min: 1, max: 1000, value: t.max || 100 });
    const subject = el('input', { type: 'text', maxlength: 20, value: t.subject || (t.cid && S.classes[t.cid] ? S.classes[t.cid].subject : '') || '', placeholder: '수학', list: 'dl-subj2' });
    const kind = el('select', {}, ['단원평가', '월말평가', '모의고사', '내신 대비', '쪽지시험', '학교 시험(내신)', '기타'].map((k) => el('option', { selected: k === t.kind }, k)));
    const memo = el('input', { type: 'text', maxlength: 200, value: t.memo || '', placeholder: '범위·메모' });
    let saved = null;
    await modal(t.id ? '시험 고치기' : '시험 만들기', el('div', {}, el('datalist', { id: 'dl-subj2' }, AC.subjects().map((v) => el('option', { value: v }))), el('div', { class: 'grid g2' }, fld('시험 이름', name), fld('날짜', date), fld('반', cls), fld('종류', kind), fld('과목', subject), fld('만점', max)), fld('범위·메모', memo)),
      [{ label: '취소' }, { label: t.id ? '저장' : '만들기', primary: true, onclick: async () => {
        if (!name.value.trim()) { toast('시험 이름을 입력해 주세요', 'err'); return false; }
        const rec = { name: name.value.trim(), date: date.value, cid: cls.value, max: Math.max(1, Number(max.value) || 100), subject: subject.value.trim(), kind: kind.value, memo: memo.value.trim(), createdAt: t.createdAt || Date.now() };
        const id = t.id || AC.rid(8); await db().set(P('tests/' + id), rec); saved = id;
      } }], { wide: true });
    return saved;
  }

  function testRows(tests, scores) {
    return AC.list(tests).sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.createdAt - a.createdAt).map((t) => {
      const v = Object.values((scores || {})[t.id] || {}).map((x) => Number(x.score)).filter((x) => Number.isFinite(x) && x !== '');
      return Object.assign(t, { n: v.length, avg: v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null });
    });
  }
  const testTable = (rows) => el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['날짜', '시험', '반', '과목', '응시', '평균'].map((h) => el('th', {}, h)))),
    el('tbody', {}, rows.length ? rows.map((t) => el('tr', { class: 'click', onclick: () => AC.go('#/tests/' + t.id) }, el('td', {}, t.date || ''), el('td', {}, el('b', {}, t.name), t.kind ? el('span', { class: 'faint' }, ' ' + t.kind) : null), el('td', {}, AC.className(t.cid) || '전체'), el('td', {}, t.subject || ''), el('td', {}, t.n), el('td', {}, t.avg === null ? '-' : `${t.avg}/${t.max}`))) : el('tr', {}, el('td', { colspan: 6, class: 'empty' }, '시험이 없어요.')))));

  AC.testsOfClass = async (pane, cid) => {
    const [tests, scores] = await Promise.all([db().get(P('tests')), db().get(P('scores'))]);
    const rows = testRows(tests, scores).filter((t) => t.cid === cid);
    mount(pane, el('div', { class: 'row between toolbar' }, el('span', { class: 'muted' }, '이 반의 시험이에요.'), el('button', { class: 'btn btn-primary btn-sm', onclick: async () => { const id = await testForm(null, cid); if (id) AC.go('#/tests/' + id); } }, '+ 시험 만들기')), testTable(rows),
      rows.filter((t) => t.avg !== null).length > 1 ? el('div', { class: 'card sec' }, el('h3', {}, '반 평균 추이 (100점 환산)'), AC.lineChart(rows.filter((t) => t.avg !== null).reverse().map((t) => ({ label: t.name, v: Math.round((t.avg / t.max) * 100) })), { max: 100 })) : null);
  };

  AC.route('tests', async (main, [tid]) => {
    const [tests, scores] = await Promise.all([db().get(P('tests')), db().get(P('scores'))]);
    if (!tid) {
      return mount(main, AC.head('SCORES', '성적', el('button', { class: 'btn btn-primary', onclick: async () => { const id = await testForm(); if (id) AC.go('#/tests/' + id); } }, '+ 시험 만들기')), testTable(testRows(tests, scores)));
    }
    const t = tests && tests[tid]; if (!t) return mount(main, el('div', { class: 'card empty' }, '없는 시험이에요. ', el('a', { href: '#/tests' }, '성적')));
    t.id = tid;
    const sc = (scores && scores[tid]) || {};
    const pool = t.cid ? AC.studentList(t.cid) : AC.studentList(null).filter((s) => (s.status || 'active') === 'active');
    Object.keys(sc).forEach((sid) => { if (!pool.find((s) => s.id === sid) && S.students[sid]) pool.push(Object.assign({ id: sid }, S.students[sid])); });
    const statsBox = el('div'), body = el('tbody');
    const vals = () => pool.map((s) => sc[s.id] && sc[s.id].score !== undefined && sc[s.id].score !== '' ? Number(sc[s.id].score) : null);
    const drawStats = () => {
      const v = vals().filter((x) => x !== null && Number.isFinite(x));
      const avg = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0, sd = v.length ? Math.sqrt(v.reduce((a, b) => a + (b - avg) ** 2, 0) / v.length) : 0;
      const buckets = Array.from({ length: 10 }, (_, i) => ({ label: i * 10 + '', v: 0 })); v.forEach((x) => { buckets[Math.min(9, Math.floor((x / t.max) * 10))].v++; });
      mount(statsBox, el('div', { class: 'grid g4' }, AC.stat(`${v.length}/${pool.length}`, '응시'), AC.stat(v.length ? (Math.round(avg * 10) / 10) + '' : '-', '평균'), AC.stat(v.length ? Math.max(...v) + '' : '-', '최고'), AC.stat(v.length ? Math.min(...v) + '' : '-', '최저')),
        v.length ? el('div', { class: 'card sec' }, el('h3', {}, `점수 분포 (만점 ${t.max}, 표준편차 ${Math.round(sd * 10) / 10})`), AC.barChart(buckets.map((b) => ({ label: Math.round((Number(b.label) / 100) * t.max) + '~', v: b.v })), { label: '점수 분포' })) : null);
    };
    const rankOf = (x) => vals().filter((y) => y !== null && y > x).length + 1;
    const drawBody = () => mount(body, pool.sort(AC.byName).map((s) => {
      const cur = sc[s.id] || {};
      const inp = el('input', { type: 'number', min: 0, max: t.max, step: 'any', value: cur.score === undefined ? '' : cur.score, class: 'score-in', 'aria-label': s.name + ' 점수', onchange: async (e) => {
        const raw = e.target.value.trim(); const v = raw === '' ? null : Math.max(0, Math.min(t.max, Number(raw)));
        if (v === null) { await db().remove(P(`scores/${tid}/${s.id}/score`)); if (sc[s.id]) delete sc[s.id].score; } else { await db().update(P(`scores/${tid}/${s.id}`), { score: v }); sc[s.id] = Object.assign({}, sc[s.id], { score: v }); e.target.value = v; }
        drawStats(); drawRanks();
      }, onkeydown: (e) => { if (e.key === 'Enter') { const all = [...body.querySelectorAll('.score-in')]; const i = all.indexOf(e.target); if (all[i + 1]) all[i + 1].focus(); } } });
      const note = el('input', { type: 'text', maxlength: 100, value: cur.note || '', placeholder: '메모 (틀린 유형 등)', onchange: async (e) => { await db().update(P(`scores/${tid}/${s.id}`), { note: e.target.value.trim() }); sc[s.id] = Object.assign({}, sc[s.id], { note: e.target.value.trim() }); } });
      return el('tr', { 'data-sid': s.id }, el('td', {}, el('span', { class: 'ava sm' }, AC.avaOf(s)), ' ', el('a', { href: '#/student/' + s.id + '/scores' }, s.name)), el('td', {}, inp, el('span', { class: 'faint' }, ' / ' + t.max)), el('td', { class: 'rank faint' }, ''), el('td', {}, note));
    }));
    const drawRanks = () => body.querySelectorAll('tr').forEach((tr) => { const c = sc[tr.dataset.sid]; tr.querySelector('.rank').textContent = c && c.score !== undefined && c.score !== '' ? rankOf(Number(c.score)) + '등' : ''; });
    const top = async () => {
      const best = pool.filter((s) => sc[s.id] && Number(sc[s.id].score) === Number(t.max));
      if (!best.length) return toast('만점자가 없어요');
      const k = AC.list(S.skills).find((x) => x.name === '만점') || { id: '', name: '만점', pts: 3 };
      if (!(await confirmBox('만점자 포인트', `${best.map((s) => s.name).join(', ')} 학생에게 "${k.name}" ${k.pts > 0 ? '+' : ''}${k.pts}점을 줄까요?`, '주기'))) return;
      for (const s of best) await AC.givePoint(s.id, k, t.cid, t.name); toast('포인트를 줬어요', 'ok');
    };
    mount(main, el('div', { class: 'phead' }, el('div', {}, el('div', { class: 'kicker' }, el('a', { href: '#/tests' }, '성적'), ' › ', [t.kind, t.subject, AC.className(t.cid)].filter(Boolean).join(' · ')), el('h1', {}, t.name), el('div', { class: 'muted' }, [t.date, '만점 ' + t.max, t.memo].filter(Boolean).join(' · '))),
      el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: top }, '만점자 포인트'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.csv(`${t.name}.csv`, [['이름', '점수', '만점', '석차', '메모']].concat(pool.map((s) => { const c = sc[s.id] || {}; return [s.name, c.score === undefined ? '' : c.score, t.max, c.score === undefined || c.score === '' ? '' : rankOf(Number(c.score)), c.note || '']; }))) }, 'CSV'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.printHtml(t.name, `<h1>${AC.esc(t.name)}</h1><p class="muted">${AC.esc([S.academy.name, AC.className(t.cid), t.date, '만점 ' + t.max].filter(Boolean).join(' · '))}</p><table><thead><tr><th>이름</th><th>점수</th><th>석차</th><th>메모</th></tr></thead><tbody>${pool.map((s) => { const c = sc[s.id] || {}; const has = c.score !== undefined && c.score !== ''; return `<tr><td>${AC.esc(s.name)}</td><td>${has ? c.score : ''}</td><td>${has ? rankOf(Number(c.score)) : ''}</td><td>${AC.esc(c.note || '')}</td></tr>`; }).join('')}</tbody></table>`) }, '인쇄'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { if (await testForm(t)) AC.render(); } }, '고치기'),
        el('button', { class: 'btn btn-danger btn-sm', onclick: async () => { if (await confirmBox('시험 삭제', `${t.name}과 입력한 점수를 모두 지울까요?`, '삭제', true)) { await db().remove(P('tests/' + tid)); await db().remove(P('scores/' + tid)); AC.go('#/tests'); } } }, '삭제'))),
      statsBox, el('div', { class: 'card sec tbl-wrap' }, el('p', { class: 'faint', style: 'font-size:.85rem;margin-bottom:6px' }, '점수를 넣고 Enter 를 누르면 다음 학생으로 넘어가요. 바로 저장돼요.'), el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['학생', '점수', '석차', '메모'].map((h) => el('th', {}, h)))), body)));
    drawBody(); drawStats(); drawRanks();
  });
})(window);

/* PAL 아카데미 — 홈(대시보드): 오늘 수업 · 숫자 요약 · 최근 포인트 · 이번 달 수납 · 바로가기 */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, db, P, F, S } = AC;

  AC.route('home', async (main) => {
    const now = new Date(), dow = now.getDay(), nowMin = now.getHours() * 60 + now.getMinutes();
    const classes = AC.classList(), students = AC.studentList(null);
    const today = [];
    classes.forEach((c) => (c.sched || []).forEach((x) => { if (Number(x.d) === dow) today.push({ c, s: x.s, e: x.e }); }));
    today.sort((a, b) => AC.toMin(a.s) - AC.toMin(b.s));
    const quick = (href, t, d) => el('a', { class: 'card quick', href }, el('b', {}, t), el('small', { class: 'muted' }, d));
    const recentBox = el('div', { class: 'card sec' }, el('h2', {}, '최근 포인트'), el('div', { class: 'faint' }, '불러오는 중…'));
    const payBox = AC.canFin() ? el('div', { class: 'card sec' }, el('h2', {}, '이번 달 수납'), el('div', { class: 'faint' }, '불러오는 중…')) : null;
    const calBox = el('div', { class: 'card sec' }, el('h2', {}, '다가오는 일정'), el('div', { class: 'faint' }, '불러오는 중…'));
    const top = students.filter((s) => s.pt).sort((a, b) => (b.pt || 0) - (a.pt || 0)).slice(0, 5);
    mount(main,
      AC.head(now.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }), S.academy.name),
      el('div', { class: 'grid g4 sec' }, AC.stat(classes.length, '반'), AC.stat(students.filter((s) => s.status !== 'trial').length, '재원·휴원 학생'), AC.stat(students.filter((s) => s.status === 'trial').length, '체험 학생'), AC.stat(today.length, '오늘 수업')),
      el('div', { class: 'grid g4 sec' }, quick('#/timetable', '시간표 · 표', '표 문서 · 주간 시간표'), quick('#/sets', '문제지', '시험지 · 학습지 · 답지 · 풀이'), quick('#/ppt', '발표 자료', '수업용 슬라이드'), quick('#/design', '포스터 · 디자인', '모집 · 특강 · 공지 포스터')),
      el('div', { class: 'grid g2' },
        el('div', { class: 'card sec' }, el('h2', {}, '오늘 수업'),
          today.length ? today.map((t) => { const on = AC.toMin(t.s) <= nowMin && nowMin < AC.toMin(t.e), past = AC.toMin(t.e) <= nowMin;
            return el('a', { class: 'list-row' + (past ? ' past' : ''), href: '#/class/' + t.c.id }, el('span', { class: 'dot', style: { background: t.c.color || '#2F5F9E' } }), el('b', { class: 'grow' }, t.c.name), el('span', { class: 'muted' }, `${t.s}~${t.e}`, t.c.room ? ' · ' + t.c.room : ''), on ? el('span', { class: 'pill live' }, '수업 중') : null); })
            : el('p', { class: 'muted' }, classes.length ? '오늘은 수업이 없어요.' : el('span', {}, '아직 반이 없어요. ', el('a', { href: '#/classes' }, '반 만들기')))),
        el('div', { class: 'card sec' }, el('h2', {}, '포인트 순위'),
          top.length ? top.map((s, i) => el('a', { class: 'list-row', href: '#/student/' + s.id }, el('b', { class: 'rank' }, i + 1), el('span', { class: 'ava sm' }, AC.avaOf(s)), el('span', { class: 'grow' }, s.name), el('b', { class: 'c-pos' }, (s.pt > 0 ? '+' : '') + s.pt))) : el('p', { class: 'muted' }, '아직 포인트 기록이 없어요.')),
        calBox, recentBox, payBox));
    (async () => {
      let evs = []; try { evs = AC.upcomingEvents ? await AC.upcomingEvents(14) : []; } catch (e) { /* 무시 */ }
      mount(calBox, el('h2', {}, '다가오는 일정 ', el('a', { class: 'faint', href: '#/calendar', style: 'font-size:.85rem' }, '달력')),
        evs.length ? evs.slice(0, 7).map((e) => el('a', { class: 'list-row', href: e.lead ? '#/leads' : '#/calendar?m=' + e.date.slice(0, 7) }, AC.eventChip(e), el('span', { class: 'grow' }, e.title), el('span', { class: 'muted' }, AC.fmtDate(new Date(e.date + 'T00:00')), e.time ? ' ' + e.time : '')))
          : el('p', { class: 'muted' }, '2주 안에 예정된 일정이 없어요. ', el('a', { href: '#/calendar' }, '일정 추가')));
    })();
    // 최근 포인트 (학생별 마지막 기록 몇 개씩)
    (async () => {
      const recs = [];
      const ids = students.slice(0, 120).map((s) => s.id);
      const all = await Promise.all(ids.map((sid) => db().get(P('points/' + sid)).then((v) => [sid, v]).catch(() => [sid, null])));
      all.forEach(([sid, v]) => AC.list(v).forEach((r) => recs.push(Object.assign({ sid }, r))));
      recs.sort((a, b) => (b.at || 0) - (a.at || 0));
      mount(recentBox, el('h2', {}, '최근 포인트'), recs.length ? recs.slice(0, 8).map((r) => el('a', { class: 'list-row', href: '#/student/' + r.sid }, el('span', { class: 'grow' }, el('b', {}, (S.students[r.sid] || {}).name || '학생'), ' · ', r.name, r.note ? el('span', { class: 'faint' }, ' (' + r.note + ')') : null), el('b', { class: r.pts >= 0 ? 'c-pos' : 'c-neg' }, (r.pts > 0 ? '+' : '') + r.pts), el('span', { class: 'faint' }, AC.fmtDT(r.at)))) : el('p', { class: 'muted' }, '아직 기록이 없어요.'));
    })();
    if (payBox) (async () => {
      const bills = AC.list(await db().get(F('bills/' + AC.ym())));
      const sum = (a) => a.reduce((t, b) => t + (Number(b.amount) || 0), 0), paidOf = (b) => Number(b.paid !== undefined ? b.paid : b.status === 'paid' ? b.amount : 0) || 0;
      const total = sum(bills), paid = bills.reduce((t, b) => t + Math.min(Number(b.amount) || 0, paidOf(b)), 0), unpaid = bills.filter((b) => b.status !== 'paid');
      mount(payBox, el('h2', {}, '이번 달 수납 ', el('a', { class: 'faint', href: '#/pay', style: 'font-size:.85rem' }, '자세히')),
        bills.length ? el('div', {}, el('div', { class: 'prog' }, el('div', { class: 'prog-bar', style: { width: (total ? Math.round((paid / total) * 100) : 0) + '%' } })),
          el('p', {}, el('b', {}, AC.won(paid)), ' / ', AC.won(total), ' 수납 · ', el('b', { class: unpaid.length ? 'c-neg' : 'c-pos' }, `미납 ${unpaid.length}명`)))
          : el('p', { class: 'muted' }, '이번 달 청구서가 아직 없어요. ', el('a', { href: '#/pay' }, '청구서 만들기')));
    })();
  });
})(window);

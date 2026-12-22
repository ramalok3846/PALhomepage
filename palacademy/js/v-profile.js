/* PAL 아카데미 — 학생 창(프로필): 배너 · 얼굴 · 개요 · 개별 달력 · 진도 · 출결 + 기존 탭(성적 · 포인트 · 상담 · 정보 · 수납 · 리포트)
 *   data/{aid}/sprog/{sid}/{id}   개별 진도 {date, book, range, note, done, at}
 *   data/{aid}/sdiary/{sid}/{id}  학생 개별 달력 메모 {date, text, at, by}
 */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, busy, db, P, S, STATUS } = AC;
  const today = () => AC.ymd(new Date());
  const D = (k) => new Date(k + 'T00:00:00');
  const addDays = (k, n) => { const d = D(k); d.setDate(d.getDate() + n); return AC.ymd(d); };
  const md = (k) => `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}`;
  const clsOf = (s) => Object.keys(s.classes || {}).filter((c) => S.classes[c] && !S.classes[c].archived).map((c) => Object.assign({ id: c }, S.classes[c]));

  /* 학생 한 명에 대한 자료 한꺼번에 */
  async function loadAll(s) {
    const cs = clsOf(s);
    const [att, tests, scores, pts, cons, evs, prog, diary, sprog, photo] = await Promise.all([
      AC.attendOf(s.id), db().get(P('tests')).catch(() => null), db().get(P('scores')).catch(() => null), db().get(P('points/' + s.id)).catch(() => null),
      db().get(P('consult/' + s.id)).catch(() => null), db().get(P('events')).catch(() => null),
      Promise.all(cs.map((c) => db().get(P('progress/' + c.id)).catch(() => null))), db().get(P('sdiary/' + s.id)).catch(() => null),
      db().get(P('sprog/' + s.id)).catch(() => null), db().get(P('photos/' + s.id)).catch(() => null)]);
    const exams = AC.list(tests).filter((t) => scores && scores[t.id] && scores[t.id][s.id] && scores[t.id][s.id].score !== undefined && scores[t.id][s.id].score !== '')
      .map((t) => { const v = Number(scores[t.id][s.id].score), all = Object.values(scores[t.id]).map((x) => Number(x.score)).filter(Number.isFinite); return { t, v, pct: Math.round((v / (t.max || 100)) * 100), avg: all.length ? Math.round((all.reduce((a, b) => a + b, 0) / all.length) * 10) / 10 : 0, rank: all.filter((x) => x > v).length + 1, n: all.length }; })
      .sort((a, b) => String(a.t.date).localeCompare(String(b.t.date)));
    const events = AC.list(evs).filter((e) => e.date && (!e.cls || (s.classes || {})[e.cls]));
    const progress = {}; cs.forEach((c, i) => { progress[c.id] = AC.list(prog[i]).sort((a, b) => (a.ord || 0) - (b.ord || 0) || String(a.date).localeCompare(String(b.date))); });
    return { cs, att, exams, pts: AC.list(pts).sort((a, b) => b.at - a.at), cons: AC.list(cons).sort((a, b) => b.at - a.at), events, progress, diary: AC.list(diary), sprog: AC.list(sprog).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (a.at || 0) - (b.at || 0)), photo: photo || {} };
  }

  /* 하루에 있었던 일 모음 (달력 칸 · 날짜 창) */
  function dayInfo(s, X, k) {
    const sess = AC.sessionsOn(s, k).map((x) => Object.assign(x, { r: ((X.att[k] || {})[x.c.id]) || null }));
    // 시간표에 없는 날 체크한 출결(보강 등)
    Object.entries(X.att[k] || {}).forEach(([cid, r]) => { if (r && !sess.some((x) => x.c.id === cid)) sess.push({ c: Object.assign({ id: cid }, S.classes[cid] || { name: '보강 · 기타' }), s: '', e: '', r, extra: true }); });
    const exams = X.exams.filter((x) => x.t.date === k);
    const dp = X.pts.filter((p) => AC.ymd(new Date(p.at)) === k);
    const evs = X.events.filter((e) => e.date <= k && (e.end || e.date) >= k);
    const notes = X.diary.filter((d) => d.date === k);
    const cons = X.cons.filter((c) => AC.ymd(new Date(c.at)) === k);
    const prog = []; Object.entries(X.progress).forEach(([cid, rows]) => rows.filter((r) => r.date === k).forEach((r) => prog.push(Object.assign({ cid }, r))));
    const sp = X.sprog.filter((r) => r.date === k);
    return { sess, exams, pts: dp, evs, notes, cons, prog, sp, hol: AC.holiday ? AC.holiday(k) : '' };
  }

  /* ---------- 날짜 창: 출결 체크 · 점수 · 포인트 · 메모 ---------- */
  async function dayModal(s, X, k, onDone) {
    const I = dayInfo(s, X, k), past = k <= today();
    const memo = el('input', { type: 'text', maxlength: 200, placeholder: '이 날 메모 (예: 보강 약속, 숙제 미제출, 학부모 통화)' });
    let changed = false;
    const mp = modal(`${s.name} · ${k.slice(0, 4)}년 ${md(k)} (${AC.DAYS[D(k).getDay()]})${I.hol ? ' · ' + I.hol : ''}`, el('div', { class: 'sp-day' },
      el('h4', {}, '수업 · 출결'),
      I.sess.length ? I.sess.map((x) => el('div', { class: 'list-row' }, el('span', { class: 'dot', style: { background: x.c.color || '#2F5F9E' } }), el('b', { class: 'grow' }, x.c.name, x.s ? el('span', { class: 'faint' }, ` ${x.s}~${x.e}`) : null),
        x.r ? AC.attChip(x.r) : el('span', { class: 'faint' }, past ? '미체크' : '예정'),
        el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (await AC.attendPick(s, k, x.c.id, x.r)) { changed = true; mp.close(); } } }, '출결'))) : el('p', { class: 'faint' }, '수업이 없는 날이에요.'),
      I.sess.length ? null : el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { const c = clsOf(s)[0]; if (!c) return toast('반이 없어요', 'err'); if (await AC.attendPick(s, k, c.id, null)) { changed = true; mp.close(); } } }, '보강 출결 넣기'),
      I.exams.length ? [el('h4', {}, '시험'), I.exams.map((x) => el('a', { class: 'list-row', href: '#/tests/' + x.t.id }, el('span', { class: 'grow' }, x.t.name), el('b', {}, `${x.v}/${x.t.max || 100}`), el('span', { class: 'faint' }, `반 평균 ${x.avg} · ${x.rank}/${x.n}등`)))] : null,
      I.prog.length || I.sp.length ? [el('h4', {}, '진도'), I.prog.map((r) => el('div', { class: 'list-row' }, el('span', { class: 'tag' }, AC.className(r.cid)), el('span', { class: 'grow' }, [r.unit, r.content].filter(Boolean).join(' · ')), r.hw ? el('span', { class: 'faint' }, '숙제: ' + r.hw) : null)), I.sp.map((r) => el('div', { class: 'list-row' }, el('span', { class: 'tag' }, '개별'), el('span', { class: 'grow' }, [r.book, r.range].filter(Boolean).join(' '))))] : null,
      I.pts.length ? [el('h4', {}, '포인트'), el('div', { class: 'sp-pts' }, I.pts.map((p) => el('span', { class: 'skill ' + (p.pts >= 0 ? 'pos' : 'neg') }, p.name, ' ', (p.pts > 0 ? '+' : '') + p.pts)))] : null,
      I.evs.length ? [el('h4', {}, '일정'), I.evs.map((e) => el('div', { class: 'list-row' }, AC.eventChip ? AC.eventChip(e) : null, el('span', { class: 'grow' }, e.title), e.cls ? el('span', { class: 'faint' }, AC.className(e.cls)) : el('span', { class: 'faint' }, '학사 일정')))] : null,
      I.cons.length ? [el('h4', {}, '상담'), I.cons.map((c) => el('div', { class: 'list-row' }, el('b', {}, c.kind || '상담'), el('span', { class: 'grow pre' }, c.text)))] : null,
      el('h4', {}, '메모'),
      I.notes.map((n) => el('div', { class: 'list-row' }, el('span', { class: 'grow' }, n.text), el('span', { class: 'faint' }, n.by || ''), el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '메모 삭제', onclick: async () => { await db().remove(P(`sdiary/${s.id}/${n.id}`)); changed = true; mp.close(); } }, '✕'))),
      el('div', { class: 'row' }, memo, el('button', { class: 'btn btn-primary btn-sm', onclick: async () => { if (!memo.value.trim()) return; await db().push(P('sdiary/' + s.id), { date: k, text: memo.value.trim(), at: Date.now(), by: S.user.displayName || S.user.email || '' }); changed = true; mp.close(); } }, '메모 추가'))),
    [{ label: '닫기', primary: true }], { wide: true });
    await mp; if (changed && onDone) onDone();
  }

  /* ---------- 달력 (한 달) ---------- */
  function monthGrid(s, X, ym, onPick, mini) {
    const first = D(ym + '-01'), start = addDays(ym + '-01', -first.getDay()), td = today();
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const k = addDays(start, i); if (i >= 35 && k.slice(0, 7) !== ym) break;
      const I = dayInfo(s, X, k), out = k.slice(0, 7) !== ym, dow = D(k).getDay();
      const ptSum = I.pts.reduce((a, p) => a + (Number(p.pts) || 0), 0);
      const kids = mini
        ? [el('span', { class: 'spc-n' }, String(Number(k.slice(8)))), el('span', { class: 'spc-dots' }, I.sess.map((x) => el('i', { class: 'att-dot ' + (x.r ? 'att-' + x.r.st : k < td ? 'none' : 'plan') })), I.exams.length ? el('i', { class: 'att-dot exam' }) : null)]
        : [el('div', { class: 'spc-top' }, el('span', { class: 'spc-n' }, String(Number(k.slice(8)))), I.hol ? el('span', { class: 'spc-hol' }, I.hol) : null, ptSum ? el('span', { class: 'spc-pt ' + (ptSum < 0 ? 'neg' : '') }, (ptSum > 0 ? '+' : '') + ptSum) : null),
          I.sess.map((x) => el('div', { class: 'spc-ses', style: { borderColor: x.c.color || '#2F5F9E' } }, el('span', { class: 'grow' }, x.c.name), x.r ? AC.attChip(x.r) : k < td ? el('span', { class: 'spc-q' }, '?') : null)),
          I.exams.map((x) => el('div', { class: 'spc-exam' }, x.t.name, ' ', el('b', {}, x.v + '점'))),
          I.evs.slice(0, 2).map((e) => el('div', { class: 'spc-ev', style: { color: e.cls && S.classes[e.cls] ? S.classes[e.cls].color : '#5B6B7F' } }, '· ' + e.title)),
          I.prog.length ? el('div', { class: 'spc-prog' }, I.prog.map((r) => r.unit || r.content).filter(Boolean).join(', ')) : null,
          I.notes.length ? el('div', { class: 'spc-note' }, I.notes[0].text) : null,
          I.cons.length ? el('div', { class: 'spc-note' }, '상담') : null];
      cells.push(el('button', { type: 'button', class: 'spc' + (out ? ' out' : '') + (k === td ? ' today' : '') + (dow === 0 || I.hol ? ' sun' : dow === 6 ? ' sat' : ''), onclick: () => onPick(k) }, kids));
    }
    return el('div', { class: 'sp-cal' + (mini ? ' mini' : '') }, AC.DAYS.map((d, i) => el('div', { class: 'spc-h' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') }, d)), cells);
  }

  /* ---------- 위쪽: 배너 + 얼굴 (유튜브 · 인스타 느낌) ---------- */
  function hero(s, X) {
    const ph = X.photo || {}, theme = AC.BANNERS[ph.theme] || AC.BANNERS[Object.keys(AC.BANNERS)[(s.name || '').length % 8]];
    const banner = el('div', { class: 'sp-banner', style: ph.banner ? { backgroundImage: `url(${ph.banner})` } : { background: theme } },
      el('button', { class: 'sp-bbtn', onclick: () => bannerPick(s, X) }, '배너 바꾸기'));
    const face = ph.face ? el('img', { class: 'sp-face', src: ph.face, alt: s.name }) : el('div', { class: 'sp-face sp-face0' }, AC.avaOf(s));
    const st = AC.attStats(X.att, addDays(today(), -60), today());
    const lastEx = X.exams[X.exams.length - 1];
    const days = s.joinedAt ? Math.max(0, Math.round((D(today()) - D(s.joinedAt)) / 864e5)) : null;
    const nxt = nextClass(s);
    return el('div', { class: 'sp-hero card' }, banner,
      el('div', { class: 'sp-id' },
        el('div', { class: 'sp-facewrap' }, face, el('button', { class: 'sp-cam', title: '얼굴 사진 바꾸기', 'aria-label': '얼굴 사진 바꾸기', onclick: () => facePick(s, X) }, '📷')),
        el('div', { class: 'sp-meta' },
          el('div', { class: 'kicker' }, el('a', { href: '#/students' }, '학생'), ' › ', [s.school, s.grade].filter(Boolean).join(' ') || '학생'),
          el('h1', {}, s.name, ' ', el('span', { class: 'pill st-' + (s.status || 'active') }, STATUS[s.status || 'active'])),
          el('div', { class: 'sp-handle' }, [s.school, s.grade, days !== null ? `함께한 지 ${days}일` : '', nxt ? `다음 수업 ${nxt}` : ''].filter(Boolean).join(' · ')),
          el('div', { class: 'sp-tags' }, X.cs.map((c) => el('a', { class: 'tag', href: '#/class/' + c.id, style: { borderColor: c.color } }, c.name)))),
        el('div', { class: 'sp-act' },
          el('button', { class: 'btn btn-primary', onclick: () => AC.studentTabs.giveOne(s) }, '+ 포인트'),
          el('button', { class: 'btn btn-ghost', onclick: () => dayModal(s, X, today(), () => AC.render()) }, '오늘 출결'),
          el('button', { class: 'btn btn-ghost', onclick: () => AC.go('#/enroll/' + s.id) }, '고치기'))),
      el('div', { class: 'sp-stats' },
        el('div', {}, el('b', { class: (s.pt || 0) < 0 ? 'c-neg' : '' }, String(s.pt || 0)), el('span', {}, '포인트')),
        el('div', {}, el('b', {}, st.rate === null ? '-' : st.rate + '%'), el('span', {}, '출석률 (60일)')),
        el('div', {}, el('b', {}, String(st.late)), el('span', {}, '지각')),
        el('div', {}, el('b', {}, String(st.absent + st.excused)), el('span', {}, '결석')),
        el('div', {}, el('b', {}, lastEx ? lastEx.v + '' : '-'), el('span', {}, lastEx ? '최근 시험 (' + lastEx.t.name + ')' : '최근 시험')),
        el('div', {}, el('b', {}, X.exams.length ? Math.round(X.exams.reduce((a, x) => a + x.pct, 0) / X.exams.length) + '' : '-'), el('span', {}, '평균 (100점)'))));
  }
  function nextClass(s) {
    const now = new Date(), nm = now.getHours() * 60 + now.getMinutes();
    for (let i = 0; i < 8; i++) { const k = addDays(today(), i); const ss = AC.sessionsOn(s, k).filter((x) => i > 0 || AC.toMin(x.s) > nm); if (ss.length) return `${i === 0 ? '오늘' : i === 1 ? '내일' : md(k) + '(' + AC.DAYS[D(k).getDay()] + ')'} ${ss[0].s}`; }
    return '';
  }
  async function facePick(s, X) {
    if (!AC.need('students')) return;
    const has = X.photo && X.photo.face;
    const go = async () => { const f = await AC.pickFile('image/*'); if (!f) return; try { await AC.saveFace(s.id, f); toast('얼굴 사진을 바꿨어요', 'ok'); AC.render(); } catch (e) { toast(e.message, 'err'); } };
    if (!has) return go();
    modal('얼굴 사진', el('p', { class: 'muted' }, '새 사진을 올리거나 지울 수 있어요. 사진은 정사각형으로 잘려요.'), [{ label: '지우기', danger: true, onclick: async () => { await AC.removeFace(s.id); AC.render(); } }, { label: '닫기' }, { label: '새 사진 올리기', primary: true, onclick: () => { setTimeout(go); } }]);
  }
  async function bannerPick(s, X) {
    if (!AC.need('students')) return;
    const ph = X.photo || {}; let theme = ph.theme || '';
    const grid = el('div', { class: 'sp-themes' });
    const draw = () => mount(grid, Object.entries(AC.BANNERS).map(([k, v]) => el('button', { type: 'button', class: 'sp-th' + (theme === k && !ph.banner ? ' on' : ''), style: { background: v }, 'aria-label': k, onclick: async () => { await db().update(P('photos/' + s.id), { theme: k, banner: null }); ph.theme = k; ph.banner = ''; theme = k; mp.close(); AC.render(); } })));
    draw();
    const mp = modal('배너 바꾸기', el('div', {}, el('p', { class: 'muted' }, '색 배너를 고르거나 사진을 올려요. (가로로 긴 사진이 잘 맞아요 · 1500×420)'), grid),
      [ph.banner ? { label: '사진 지우기', danger: true, onclick: async () => { await db().update(P('photos/' + s.id), { banner: null }); AC.render(); } } : null, { label: '닫기' },
        { label: '사진 올리기', primary: true, onclick: () => { setTimeout(async () => { const f = await AC.pickFile('image/*'); if (!f) return; try { const d = await AC.imgData(f, 1500, 420, 0.8); await db().update(P('photos/' + s.id), { banner: d }); toast('배너를 바꿨어요', 'ok'); AC.render(); } catch (e) { toast(e.message, 'err'); } }); } }].filter(Boolean));
  }

  /* ---------- 탭: 개요 ---------- */
  function overview(pane, s, X) {
    const ym = today().slice(0, 7);
    const week = []; const mon = addDays(today(), -((D(today()).getDay() + 6) % 7));
    for (let i = 0; i < 7; i++) { const k = addDays(mon, i); week.push({ k, I: dayInfo(s, X, k) }); }
    const sched = []; X.cs.forEach((c) => (c.sched || []).forEach((x) => sched.push({ c, d: Number(x.d), s: x.s, e: x.e })));
    sched.sort((a, b) => ((a.d + 6) % 7) - ((b.d + 6) % 7) || AC.toMin(a.s) - AC.toMin(b.s));
    const it = s.intake || {};
    const upcoming = X.events.filter((e) => (e.end || e.date) >= today()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
    const mst = AC.attStats(X.att, ym + '-01', ym + '-31');
    const lastProg = X.cs.map((c) => { const rows = X.progress[c.id] || []; const done = rows.filter((r) => r.done); const next = rows.find((r) => !r.done); return { c, last: done[done.length - 1], next, n: done.length, total: rows.length }; }).filter((x) => x.total);
    mount(pane, el('div', { class: 'sp-grid' },
      el('div', { class: 'sp-col' },
        el('div', { class: 'card' }, el('h3', {}, '이번 주 수업'),
          el('div', { class: 'sp-week' }, week.map(({ k, I }) => el('button', { class: 'sp-wd' + (k === today() ? ' today' : ''), onclick: () => dayModal(s, X, k, () => AC.render()) }, el('b', {}, AC.DAYS[D(k).getDay()]), el('small', {}, md(k)),
            I.sess.length ? I.sess.map((x) => el('div', { class: 'sp-wses', style: { borderColor: x.c.color || '#2F5F9E' } }, el('span', {}, x.s || '보강'), x.r ? AC.attChip(x.r) : null)) : el('span', { class: 'faint' }, '—')))),
          sched.length ? el('div', { class: 'sp-sched' }, sched.map((x) => el('div', { class: 'list-row' }, el('span', { class: 'dot', style: { background: x.c.color || '#2F5F9E' } }), el('b', {}, AC.DAYS[x.d]), el('span', {}, `${x.s}~${x.e}`), el('span', { class: 'grow' }, x.c.name), el('span', { class: 'faint' }, [x.c.room, x.c.teacher].filter(Boolean).join(' · '))))) : el('p', { class: 'muted' }, '배정된 반이 없어요.')),
        el('div', { class: 'card' }, el('div', { class: 'row between' }, el('h3', {}, `${Number(ym.slice(5))}월`), el('a', { class: 'faint', href: `#/student/${s.id}/cal` }, '크게 보기')),
          monthGrid(s, X, ym, (k) => dayModal(s, X, k, () => AC.render()), true),
          el('div', { class: 'sp-legend' }, Object.entries(AC.ATT).map(([k, [t]]) => el('span', {}, el('i', { class: 'att-dot att-' + k }), t)), el('span', {}, el('i', { class: 'att-dot exam' }), '시험'), el('span', {}, el('i', { class: 'att-dot none' }), '미체크')),
          el('p', { class: 'faint' }, `이번 달 출석 ${mst.in} · 지각 ${mst.late} · 조퇴 ${mst.early} · 결석 ${mst.absent + mst.excused}`)),
        el('div', { class: 'card' }, el('div', { class: 'row between' }, el('h3', {}, '진도'), el('a', { class: 'faint', href: `#/student/${s.id}/prog` }, '전체')),
          lastProg.length ? lastProg.map((x) => el('div', { class: 'sp-prog' }, el('div', { class: 'row between' }, el('b', {}, x.c.name), el('span', { class: 'faint' }, `${x.n}/${x.total}`)), el('div', { class: 'prog' }, el('div', { class: 'prog-bar', style: { width: Math.round((x.n / x.total) * 100) + '%', background: x.c.color || '' } })),
            el('div', { class: 'faint' }, x.last ? `지난: ${[x.last.unit, x.last.content].filter(Boolean).join(' · ')}` : '', x.next ? ` → 다음: ${[x.next.unit, x.next.content].filter(Boolean).join(' · ')}` : ''))) : el('p', { class: 'muted' }, '반 진도표가 비어 있어요.'),
          X.sprog.filter((r) => !r.done).slice(0, 3).map((r) => el('div', { class: 'list-row' }, el('span', { class: 'tag' }, '개별'), el('span', { class: 'grow' }, [r.book, r.range].filter(Boolean).join(' ')), el('span', { class: 'faint' }, r.date ? md(r.date) : '')))) ),
      el('div', { class: 'sp-col' },
        el('div', { class: 'card' }, el('div', { class: 'row between' }, el('h3', {}, '성적'), el('a', { class: 'faint', href: `#/student/${s.id}/scores` }, '전체')),
          X.exams.length ? [AC.lineChart(X.exams.slice(-8).map((x) => ({ label: x.t.name, v: x.pct })), { max: 100 }), X.exams.slice(-4).reverse().map((x) => el('div', { class: 'list-row' }, el('span', { class: 'faint' }, x.t.date ? md(x.t.date) : ''), el('span', { class: 'grow' }, x.t.name), el('b', {}, `${x.v}/${x.t.max || 100}`), el('span', { class: 'faint' }, `평균 ${x.avg}`)))] : el('p', { class: 'muted' }, '시험 점수가 아직 없어요.')),
        el('div', { class: 'card' }, el('h3', {}, '최근 포인트'), X.pts.length ? X.pts.slice(0, 6).map((p) => el('div', { class: 'list-row' }, el('b', { class: p.pts >= 0 ? 'c-pos' : 'c-neg', style: 'min-width:34px' }, (p.pts > 0 ? '+' : '') + p.pts), el('span', { class: 'grow' }, p.name), el('span', { class: 'faint' }, AC.fmtDate(p.at)))) : el('p', { class: 'muted' }, '포인트 기록이 없어요.')),
        upcoming.length ? el('div', { class: 'card' }, el('h3', {}, '다가오는 일정'), upcoming.map((e) => el('div', { class: 'list-row' }, AC.eventChip ? AC.eventChip(e) : null, el('span', { class: 'grow' }, e.title), el('span', { class: 'faint' }, md(e.date) + (AC.dday ? ' · ' + AC.dday(e) : ''))))) : null,
        el('div', { class: 'card' }, el('h3', {}, '연락처'), el('dl', { class: 'kv' }, [['학생', s.phone], [s.parent || '학부모', s.parentPhone], ['보조 연락처', it.phone2]].filter(([, v]) => v).map(([k, v]) => [el('dt', {}, k), el('dd', {}, el('a', { href: 'tel:' + v }, v))])), !s.phone && !s.parentPhone ? el('p', { class: 'muted' }, '연락처가 없어요.') : null),
        Object.keys(it).length ? el('div', { class: 'card' }, el('div', { class: 'row between' }, el('h3', {}, '등록 정보'), el('a', { class: 'faint', href: '#/enroll/' + s.id }, '고치기')), intakeView(it)) : null,
        X.cons.length ? el('div', { class: 'card' }, el('div', { class: 'row between' }, el('h3', {}, '최근 상담'), el('a', { class: 'faint', href: `#/student/${s.id}/consult` }, '전체')), X.cons.slice(0, 2).map((c) => el('div', { class: 'consult' }, el('b', {}, c.kind || '상담'), el('span', { class: 'faint' }, ' ' + AC.fmtDate(c.at)), el('p', { class: 'pre' }, String(c.text || '').slice(0, 160))))) : null)));
  }
  function intakeView(it) {
    const rows = [['희망 반', (it.wantClasses || []).map(AC.className).filter(Boolean).join(', ') || it.wantClassText], ['희망 과목', (it.wantSubjects || []).join(', ')], ['희망 요일 · 시간', [(it.wantDays || []).join(''), it.wantTime].filter(Boolean).join(' ')], ['목표', it.goal], ['레벨 테스트', [it.levelDate, it.levelScore ? it.levelScore + '점' : '', it.levelResult].filter(Boolean).join(' · ')], ['알게 된 경로', it.source], ['이전 학원', it.prevAcademy], ['등하원', [it.commute, it.pickup].filter(Boolean).join(' · ')], ['특이사항', it.health]].filter(([, v]) => v);
    const sc = (it.scores || []).filter((x) => x.subject && (x.score || x.grade));
    return el('div', {}, sc.length ? el('table', { class: 'tbl sp-sc' }, el('thead', {}, el('tr', {}, ['과목', '시험', '점수', '등급 · 석차'].map((h) => el('th', {}, h)))), el('tbody', {}, sc.map((x) => el('tr', {}, el('td', {}, x.subject), el('td', { class: 'faint' }, x.exam || ''), el('td', {}, el('b', {}, x.score || '-')), el('td', {}, x.grade || ''))))) : null,
      el('dl', { class: 'kv' }, rows.map(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])));
  }

  /* ---------- 탭: 달력 ---------- */
  function calendar(pane, s, X) {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    let ym = q.get('m') || today().slice(0, 7);
    const box = el('div');
    const draw = () => {
      const [y, m] = ym.split('-').map(Number);
      const mv = (n) => { const d = new Date(y, m - 1 + n, 1); ym = AC.ym(d); draw(); };
      const st = AC.attStats(X.att, ym + '-01', ym + '-31');
      const exams = X.exams.filter((x) => String(x.t.date).startsWith(ym));
      mount(box, el('div', { class: 'row between toolbar' }, el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => mv(-1) }, '‹'), el('h2', { style: 'margin:0' }, `${y}년 ${m}월`), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => mv(1) }, '›'), ym !== today().slice(0, 7) ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { ym = today().slice(0, 7); draw(); } }, '이번 달') : null),
        el('div', { class: 'row' }, el('span', { class: 'muted' }, `출석률 ${st.rate === null ? '-' : st.rate + '%'} · 지각 ${st.late} · 결석 ${st.absent + st.excused}${exams.length ? ` · 시험 ${exams.length}회 평균 ${Math.round(exams.reduce((a, x) => a + x.pct, 0) / exams.length)}점` : ''}`),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printMonth(s, X, ym) }, '인쇄'))),
      monthGrid(s, X, ym, (k) => dayModal(s, X, k, async () => { Object.assign(X, await loadAll(s)); draw(); }), false),
      el('p', { class: 'faint' }, '날짜를 누르면 출결 체크 · 메모를 넣을 수 있어요. ? = 지난 수업인데 출결을 안 넣은 날.'));
    };
    mount(pane, box); draw();
  }
  function printMonth(s, X, ym) {
    const first = D(ym + '-01'), start = addDays(ym + '-01', -first.getDay()); let h = '';
    for (let w = 0; w < 6; w++) { const ks = []; for (let i = 0; i < 7; i++) ks.push(addDays(start, w * 7 + i)); if (w && ks[0].slice(0, 7) !== ym) break;
      h += '<tr>' + ks.map((k) => { const I = dayInfo(s, X, k); return `<td class="${k.slice(0, 7) !== ym ? 'out' : ''}"><b>${Number(k.slice(8))}</b>${I.hol ? ` <span class="hol">${AC.esc(I.hol)}</span>` : ''}${I.sess.map((x) => `<div>${AC.esc(x.c.name)} ${x.r ? '<b>' + AC.ATT[x.r.st][0] + '</b>' : ''}</div>`).join('')}${I.exams.map((x) => `<div>${AC.esc(x.t.name)} ${x.v}점</div>`).join('')}${I.notes.map((n) => `<div>${AC.esc(n.text)}</div>`).join('')}</td>`; }).join('') + '</tr>'; }
    AC.printHtml(`${s.name} ${ym} 달력`, `<h1>${AC.esc(s.name)} · ${ym.replace('-', '년 ')}월</h1><table class="pc"><thead><tr>${AC.DAYS.map((d) => `<th>${d}</th>`).join('')}</tr></thead><tbody>${h}</tbody></table>`,
      '@page{size:A4 landscape;margin:10mm}.pc{width:100%;border-collapse:collapse;table-layout:fixed}.pc td,.pc th{border:1px solid #bbb;vertical-align:top;padding:3px;font-size:10px;height:70px}.pc th{height:auto;background:#f3f3f3}.pc td.out{color:#aaa}.hol{color:#c0392b}');
  }

  /* ---------- 탭: 진도 ---------- */
  function progressTab(pane, s, X) {
    const td = today();
    const rowOf = (c, r) => { const a = r.date ? ((X.att[r.date] || {})[c.id]) : null; const missed = a && !AC.attPresent(a.st);
      return el('tr', { class: missed ? 'sp-miss' : '' }, el('td', {}, r.date ? md(r.date) : ''), el('td', {}, r.unit || ''), el('td', {}, r.content || ''), el('td', { class: 'faint' }, r.hw || ''), el('td', {}, r.done ? '✓' : r.date && r.date < td ? '' : el('span', { class: 'faint' }, '예정')), el('td', {}, a ? AC.attChip(a) : r.date && r.date <= td && r.done ? el('span', { class: 'faint' }, '미체크') : '')); };
    const missed = []; X.cs.forEach((c) => (X.progress[c.id] || []).forEach((r) => { const a = r.date ? ((X.att[r.date] || {})[c.id]) : null; if (a && !AC.attPresent(a.st)) missed.push({ c, r, a }); }));
    const form = async (r) => {
      if (!AC.need('students')) return;
      r = r || { date: td };
      const f = { date: el('input', { type: 'date', value: r.date || '' }), book: el('input', { type: 'text', maxlength: 60, value: r.book || '', placeholder: '교재 (예: 쎈 중2-1)' }), range: el('input', { type: 'text', maxlength: 60, value: r.range || '', placeholder: '범위 (예: p.40~52, 3단원)' }), note: el('input', { type: 'text', maxlength: 200, value: r.note || '', placeholder: '메모 (오답 · 이해도 등)' }), done: el('input', { type: 'checkbox', checked: !!r.done }) };
      const btns = [{ label: '취소' }, { label: '저장', primary: true, onclick: async () => { const v = { date: f.date.value, book: f.book.value.trim(), range: f.range.value.trim(), note: f.note.value.trim(), done: f.done.checked }; if (!v.book && !v.range) { toast('교재나 범위를 넣어 주세요', 'err'); return false; } if (r.id) await db().update(P(`sprog/${s.id}/${r.id}`), v); else await db().push(P('sprog/' + s.id), Object.assign(v, { at: Date.now() })); } }];
      if (r.id) btns.unshift({ label: '삭제', danger: true, onclick: async () => { await db().remove(P(`sprog/${s.id}/${r.id}`)); } });
      await modal(r.id ? '개별 진도 고치기' : '개별 진도 추가', el('div', {}, el('div', { class: 'grid g2' }, fld('날짜', f.date), fld('교재', f.book), fld('범위', f.range), fld('메모', f.note)), el('label', { class: 'row' }, f.done, ' 끝냄')), btns);
      AC.render();
    };
    mount(pane,
      missed.length ? el('div', { class: 'card sec sp-misscard' }, el('h3', {}, `보강이 필요한 진도 ${missed.length}개`), el('p', { class: 'faint' }, '결석한 날 나간 진도예요.'), missed.map((x) => el('div', { class: 'list-row' }, el('span', { class: 'tag', style: { borderColor: x.c.color } }, x.c.name), el('span', {}, md(x.r.date)), el('span', { class: 'grow' }, [x.r.unit, x.r.content].filter(Boolean).join(' · ')), AC.attChip(x.a)))) : null,
      el('div', { class: 'card sec' }, el('div', { class: 'row between' }, el('h3', {}, '개별 진도 (이 학생만)'), el('button', { class: 'btn btn-primary btn-sm', onclick: () => form() }, '+ 개별 진도')),
        X.sprog.length ? el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['', '날짜', '교재', '범위', '메모'].map((h) => el('th', {}, h)))), el('tbody', {}, X.sprog.map((r) => el('tr', { class: 'click' + (r.done ? ' sp-done' : '') },
          el('td', {}, el('input', { type: 'checkbox', checked: !!r.done, 'aria-label': '끝냄', onclick: (e) => e.stopPropagation(), onchange: async (e) => { await db().update(P(`sprog/${s.id}/${r.id}`), { done: e.target.checked }); r.done = e.target.checked; e.target.closest('tr').classList.toggle('sp-done', r.done); } })),
          el('td', { onclick: () => form(r) }, r.date ? md(r.date) : ''), el('td', { onclick: () => form(r) }, r.book || ''), el('td', { onclick: () => form(r) }, r.range || ''), el('td', { class: 'faint', onclick: () => form(r) }, r.note || '')))))) : el('p', { class: 'muted' }, '교재 · 숙제 범위 같은 이 학생만의 진도를 적어 두세요.')),
      X.cs.map((c) => { const rows = X.progress[c.id] || []; const n = rows.filter((r) => r.done).length;
        return el('div', { class: 'card sec' }, el('div', { class: 'row between' }, el('h3', {}, el('span', { class: 'dot', style: { background: c.color } }), ' ', c.name, ' 진도'), el('a', { class: 'faint', href: `#/class/${c.id}/progress` }, `${n}/${rows.length} · 반 진도표`)),
          rows.length ? el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['날짜', '단원', '내용', '숙제', '완료', '이 학생 출결'].map((h) => el('th', {}, h)))), el('tbody', {}, rows.map((r) => rowOf(c, r))))) : el('p', { class: 'muted' }, '반 진도표가 비어 있어요.'));
      }));
  }

  /* ---------- 탭: 출결 ---------- */
  function attendTab(pane, s, X) {
    let ym = today().slice(0, 7);
    const box = el('div');
    const draw = () => {
      const [y, m] = ym.split('-').map(Number), mv = (n) => { ym = AC.ym(new Date(y, m - 1 + n, 1)); draw(); };
      const rows = []; Object.keys(X.att).filter((k) => k.startsWith(ym)).sort().reverse().forEach((k) => Object.entries(X.att[k] || {}).forEach(([cid, r]) => { if (r && AC.ATT[r.st]) rows.push({ k, cid, r }); }));
      // 지난 수업 중 미체크
      const miss = []; for (let d = D(ym + '-01'); AC.ym(d) === ym && AC.ymd(d) <= today(); d.setDate(d.getDate() + 1)) { const k = AC.ymd(d); AC.sessionsOn(s, k).forEach((x) => { if (!((X.att[k] || {})[x.c.id])) miss.push({ k, x }); }); }
      const st = AC.attStats(X.att, ym + '-01', ym + '-31'), all = AC.attStats(X.att);
      // 최근 6달 출석률
      const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(y, m - 1 - i, 1), k = AC.ym(d), x = AC.attStats(X.att, k + '-01', k + '-31'); months.push({ label: `${d.getMonth() + 1}월`, v: x.rate || 0 }); }
      mount(box, el('div', { class: 'row between toolbar' }, el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => mv(-1) }, '‹'), el('h2', { style: 'margin:0' }, `${y}년 ${m}월`), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => mv(1) }, '›')),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.csv(`${s.name}_출결_${ym}.csv`, [['날짜', '반', '출결', '지각(분)', '메모']].concat(rows.slice().reverse().map((x) => [x.k, AC.className(x.cid), AC.ATT[x.r.st][0], x.r.min || '', x.r.note || '']))) }, 'CSV')),
      el('div', { class: 'grid g4' }, AC.stat(st.rate === null ? '-' : st.rate + '%', '이번 달 출석률', st.rate !== null && st.rate < 80 ? 'bad' : st.rate >= 95 ? 'good' : ''), AC.stat(String(st.late), '지각'), AC.stat(String(st.absent + st.excused), '결석 (사유 ' + st.excused + ')'), AC.stat(all.rate === null ? '-' : all.rate + '%', '전체 출석률')),
      el('div', { class: 'grid g2 sec' },
        el('div', { class: 'card' }, el('h3', {}, '월별 출석률'), AC.barChart(months, { label: '월별 출석률', fmt: (v) => v + '%' })),
        el('div', { class: 'card' }, el('h3', {}, `출결 안 넣은 수업 ${miss.length}개`), miss.length ? miss.slice(0, 12).map(({ k, x }) => el('div', { class: 'list-row' }, el('span', {}, md(k) + ' ' + AC.DAYS[D(k).getDay()]), el('span', { class: 'grow' }, x.c.name + ' ' + x.s), el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { await AC.setAttend(s.id, k, x.c.id, { st: 'in', cid: x.c.id }); X.att[k] = Object.assign({}, X.att[k], { [x.c.id]: { st: 'in' } }); draw(); } }, '출석'), el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (await AC.attendPick(s, k, x.c.id, null)) { X.att = await AC.attendOf(s.id); draw(); } } }, '다른 출결'))) : el('p', { class: 'muted' }, '모두 체크했어요.'))),
      el('div', { class: 'card sec tbl-wrap' }, rows.length ? el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['날짜', '반', '출결', '메모', '체크한 사람', ''].map((h) => el('th', {}, h)))), el('tbody', {}, rows.map((x) => el('tr', {}, el('td', {}, `${md(x.k)} (${AC.DAYS[D(x.k).getDay()]})`), el('td', {}, AC.className(x.cid) || '-'), el('td', {}, AC.attChip(x.r)), el('td', { class: 'faint' }, x.r.note || ''), el('td', { class: 'faint' }, x.r.by || ''),
        el('td', {}, el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (await AC.attendPick(s, x.k, x.cid, x.r)) { X.att = await AC.attendOf(s.id); draw(); } } }, '고치기')))))) : el('p', { class: 'muted' }, '이 달 출결 기록이 없어요. 반 › 출석부나 달력에서 체크해요.')));
    };
    mount(pane, box); draw();
  }

  /* ---------- 학생 창 ---------- */
  AC.route('student', async (main, [sid, tab]) => {
    const s = S.students[sid]; if (!s) return mount(main, el('div', { class: 'card empty' }, '없는 학생이에요. ', el('a', { href: '#/students' }, '학생 목록')));
    s.id = sid; tab = tab || 'home';
    mount(main, el('div', { class: 'faint' }, '불러오는 중…'));
    const X = await loadAll(s);
    const T = [['home', '개요'], ['cal', '달력'], ['prog', '진도'], ['attend', '출결'], ['scores', '성적'], ['points', '포인트'], ['parent', '학부모 · 메시지'], ['pal', 'PAL 학습'], ['consult', '상담 기록'], ['info', '정보']].concat(AC.canFin() ? [['pay', '수납']] : []).concat([['report', '리포트']]);
    const pane = el('div', { id: 'pane' });
    mount(main, hero(s, X), el('div', { class: 'sp-tabs' }, AC.tabs(T, tab, (k) => AC.go(`#/student/${sid}/${k}`))), pane);
    const ST = AC.studentTabs;
    if (tab === 'home') return overview(pane, s, X);
    if (tab === 'cal') return calendar(pane, s, X);
    if (tab === 'prog') return progressTab(pane, s, X);
    if (tab === 'attend') return attendTab(pane, s, X);
    if (tab === 'scores') return ST.scores(pane, s);
    if (tab === 'points') return ST.points(pane, s);
    if (tab === 'consult') return ST.consult(pane, s);
    if (tab === 'parent' && AC.parentTab) return AC.parentTab(pane, s);
    if (tab === 'pal' && AC.plinkTab) return AC.plinkTab(pane, s);
    if (tab === 'pay') return AC.studentPay(pane, s);
    if (tab === 'report') return ST.report(pane, s);
    return ST.info(pane, s);
  });

  /* 목록 미리보기에서 쓰는 요약 */
  AC.studentQuick = async (s) => {
    const att = await AC.attendOf(s.id);
    return { att, st: AC.attStats(att, addDays(today(), -30), today()), next: nextClass(s) };
  };
})(window);

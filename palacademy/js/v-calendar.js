/* PAL 아카데미 — 학사 일정 (달력): 학원 전체 일정(cls 없음) = 학사 일정, 반을 정한 일정 = 반 일정(반 화면에서도 보여요) + 상담 예약(문의에서)
 * 저장: data/{aid}/events/{id} = { date:'YYYY-MM-DD', end:'YYYY-MM-DD'|'', title, cat, time, cls, memo, by, updatedAt } */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, db, P, S } = AC;
  const CATS = { exam: ['시험', '#C0392B'], break: ['방학 · 휴원', '#7A4E8C'], special: ['특강', '#B88A1E'], event: ['행사', '#2E7F86'], makeup: ['보강', '#3B7D57'], pay: ['수납', '#5B6B7F'], etc: ['기타', '#2F5F9E'] };
  const by = () => S.user.displayName || S.user.email || '';
  const ymd = AC.ymd;
  const dayList = (e) => { const out = []; const a = new Date(e.date + 'T00:00'), b = new Date((e.end && e.end >= e.date ? e.end : e.date) + 'T00:00'); for (let d = new Date(a), n = 0; d <= b && n < 100; d.setDate(d.getDate() + 1), n++) out.push(ymd(d)); return out; };

  /* 공휴일 (대체 공휴일 포함, 2025~2028) — 달력 참고용 */
  const HOL = {
    '2025-01-01': '신정', '2025-01-28': '설날 연휴', '2025-01-29': '설날', '2025-01-30': '설날 연휴', '2025-03-01': '삼일절', '2025-03-03': '대체 공휴일', '2025-05-05': '어린이날 · 부처님오신날', '2025-05-06': '대체 공휴일', '2025-06-03': '대통령 선거', '2025-06-06': '현충일', '2025-08-15': '광복절', '2025-10-03': '개천절', '2025-10-05': '추석 연휴', '2025-10-06': '추석', '2025-10-07': '추석 연휴', '2025-10-08': '대체 공휴일', '2025-10-09': '한글날', '2025-12-25': '성탄절',
    '2026-01-01': '신정', '2026-02-16': '설날 연휴', '2026-02-17': '설날', '2026-02-18': '설날 연휴', '2026-03-01': '삼일절', '2026-03-02': '대체 공휴일', '2026-05-05': '어린이날', '2026-05-24': '부처님오신날', '2026-05-25': '대체 공휴일', '2026-06-03': '지방 선거', '2026-06-06': '현충일', '2026-08-15': '광복절', '2026-08-17': '대체 공휴일', '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴', '2026-10-03': '개천절', '2026-10-05': '대체 공휴일', '2026-10-09': '한글날', '2026-12-25': '성탄절',
    '2027-01-01': '신정', '2027-02-06': '설날 연휴', '2027-02-07': '설날', '2027-02-08': '설날 연휴', '2027-02-09': '대체 공휴일', '2027-03-01': '삼일절', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일', '2027-08-15': '광복절', '2027-08-16': '대체 공휴일', '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴', '2027-10-03': '개천절', '2027-10-04': '대체 공휴일', '2027-10-09': '한글날', '2027-10-11': '대체 공휴일', '2027-12-25': '성탄절', '2027-12-27': '대체 공휴일',
    '2028-01-01': '신정', '2028-01-25': '설날 연휴', '2028-01-26': '설날', '2028-01-27': '설날 연휴', '2028-03-01': '삼일절', '2028-05-02': '부처님오신날', '2028-05-05': '어린이날', '2028-06-06': '현충일', '2028-08-15': '광복절', '2028-10-02': '추석 연휴', '2028-10-03': '추석 · 개천절', '2028-10-04': '추석 연휴', '2028-10-05': '대체 공휴일', '2028-10-09': '한글날', '2028-12-25': '성탄절',
  };
  const FIXED = { '01-01': '신정', '03-01': '삼일절', '05-05': '어린이날', '06-06': '현충일', '08-15': '광복절', '10-03': '개천절', '10-09': '한글날', '12-25': '성탄절' };
  const holiday = (k) => HOL[k] || (k < '2025' || k > '2028-12-31' ? FIXED[k.slice(5)] : '') || '';
  AC.holiday = holiday;
  const dday = (e) => { const t = new Date(ymd(new Date()) + 'T00:00'), a = new Date(e.date + 'T00:00'), b = new Date((e.end || e.date) + 'T00:00'); if (t >= a && t <= b) return e.end ? '진행 중' : '오늘'; const n = Math.round((a - t) / 864e5); return n > 0 ? 'D-' + n : ''; };
  AC.dday = dday;

  async function loadAll() {
    const [ev, leads] = await Promise.all([db().get(P('events')), db().get(P('leads')).catch(() => null)]);
    const list = AC.list(ev);
    AC.list(leads).filter((x) => x.at && (x.status === 'booked' || x.status === 'trial')).forEach((x) => list.push({ id: 'L' + x.id, lead: x.id, date: String(x.at).slice(0, 10), time: String(x.at).slice(11, 16), title: `${(AC.LEAD_STATUS || {})[x.status] || '상담'} · ${x.name || x.phone || ''}`, cat: 'consult' }));
    return list;
  }
  /** scope: 'academy' = 학사 일정만 · 반 id = 그 반 일정만 · 없으면 모두 */
  AC.upcomingEvents = async (days, scope) => {
    const from = ymd(new Date()), to = days ? ymd(new Date(Date.now() + days * 864e5)) : '9999';
    return (await loadAll()).filter((e) => (e.end || e.date) >= from && e.date <= to && inScope(e, scope)).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  };
  AC.classEvents = async (cid) => (await loadAll()).filter((e) => e.cls === cid).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const inScope = (e, scope) => (!scope || scope === 'all' ? true : scope === 'academy' ? !e.cls && e.cat !== 'consult' : scope === 'consult' ? e.cat === 'consult' : e.cls === scope);
  const color = (e) => (e.cat === 'consult' ? '#A9532F' : (CATS[e.cat] || CATS.etc)[1]);
  const catName = (e) => (e.cat === 'consult' ? '상담' : (CATS[e.cat] || CATS.etc)[0]);
  AC.eventChip = (e) => el('span', { class: 'ev-cat', style: { background: color(e) } }, catName(e));

  async function form(e) {
    e = e || {};
    if (!AC.need('calendar')) return false;
    const f = {
      title: el('input', { type: 'text', maxlength: 60, value: e.title || '', placeholder: e.cls ? '예: 3단원 단원평가 · 보강 · 숙제 검사' : '예: 2학기 중간고사 (○○중)' }),
      cat: el('select', {}, Object.entries(CATS).map(([k, [n]]) => el('option', { value: k, selected: k === (e.cat || 'etc') }, n))),
      date: el('input', { type: 'date', value: e.date || ymd(new Date()) }), end: el('input', { type: 'date', value: e.end || '' }),
      time: el('input', { type: 'text', maxlength: 20, value: e.time || '', placeholder: '14:00 (선택)' }),
      cls: el('select', {}, el('option', { value: '' }, '학원 전체 (학사 일정)'), AC.classList().map((c) => el('option', { value: c.id, selected: c.id === e.cls }, '반 일정 · ' + c.name))),
      memo: el('textarea', { rows: 2, maxlength: 500 }, e.memo || ''),
      rep: el('select', {}, el('option', { value: '' }, '반복 안 함'), el('option', { value: 'w1' }, '매주'), el('option', { value: 'w2' }, '2주마다'), el('option', { value: 'm1' }, '매달')),
      cnt: el('input', { type: 'number', min: 2, max: 52, value: 4 }),
    };
    const btns = [{ label: '취소' }];
    if (e.id) btns.unshift({ label: '삭제', danger: true });
    if (e.id && e.rep) btns.unshift({ label: '반복 모두 삭제', danger: true });
    btns.push({ label: '저장', primary: true, onclick: async () => {
      if (!f.title.value.trim()) { toast('일정 이름을 적어 주세요', 'err'); return false; }
      if (!f.date.value) { toast('날짜를 골라 주세요', 'err'); return false; }
      const rec = { title: f.title.value.trim(), cat: f.cat.value, date: f.date.value, end: f.end.value && f.end.value > f.date.value ? f.end.value : '', time: f.time.value.trim(), cls: f.cls.value, memo: f.memo.value.trim(), by: by(), updatedAt: Date.now() };
      if (e.rep) rec.rep = e.rep;
      if (!e.id && f.rep.value) {
        const n = Math.max(2, Math.min(52, Number(f.cnt.value) || 4)); const grp = AC.rid(8); const up = {};
        const span = rec.end ? Math.round((new Date(rec.end + 'T00:00') - new Date(rec.date + 'T00:00')) / 864e5) : 0;
        for (let k = 0; k < n; k++) {
          const d = new Date(rec.date + 'T00:00'); if (f.rep.value === 'm1') d.setMonth(d.getMonth() + k); else d.setDate(d.getDate() + k * (f.rep.value === 'w2' ? 14 : 7));
          const en = span ? new Date(d.getTime() + span * 864e5) : null;
          up[AC.rid(10)] = Object.assign({}, rec, { date: ymd(d), end: en ? ymd(en) : '', rep: grp });
        }
        await db().update(P('events'), up); return;
      }
      await db().set(P('events/' + (e.id || AC.rid(10))), rec);
    } });
    const v = await modal(e.id ? '일정 고치기' : e.cls ? (S.classes[e.cls] ? S.classes[e.cls].name + ' 일정 추가' : '반 일정 추가') : '일정 추가', el('div', {}, fld('일정', f.title), el('div', { class: 'grid g2' }, fld('대상', f.cls), fld('종류', f.cat), fld('시작일', f.date), fld('끝나는 날 (여러 날일 때)', f.end), fld('시간', f.time), e.id ? el('div') : el('div', { class: 'fld' }, el('span', {}, '반복'), el('div', { class: 'ev-rep' }, f.rep, f.cnt, el('span', { class: 'faint' }, '번')))), fld('메모', f.memo), e.id && e.rep ? el('p', { class: 'faint', style: 'font-size:.82rem;margin:4px 0 0' }, '반복 일정이에요. 고치면 이 날짜 일정만 바뀌어요.') : null), btns, { wide: true });
    if (v === '반복 모두 삭제') { if (await confirmBox('반복 일정 삭제', `"${e.title}" 반복 일정을 모두 삭제할까요?`, '삭제', true)) { const evs = AC.list(await db().get(P('events'))).filter((x) => x.rep === e.rep); const up = {}; evs.forEach((x) => { up[x.id] = null; }); await db().update(P('events'), up); return true; } return false; }
    if (v === '삭제') { if (await confirmBox('일정 삭제', `"${e.title}" 일정을 삭제할까요?`, '삭제', true)) { await db().remove(P('events/' + e.id)); return true; } return false; }
    return v === '저장';
  }
  AC.eventForm = form;

  AC.route('calendar', async (main) => {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    let cur = /^\d{4}-\d{2}-\d{2}$/.test(q.get('d') || '') ? q.get('d') : /^\d{4}-\d{2}$/.test(q.get('m') || '') ? q.get('m') + '-01' : ymd(new Date());
    let all = await loadAll(); let only = ''; let scope = q.get('c') || 'academy'; let kw = '';
    let mode = q.get('v') || localStorage.getItem('palacademy:calv') || 'month'; let showHol = localStorage.getItem('palacademy:calhol') !== '0';
    const view = el('div', { class: 'cal-view' }), side = el('div', { class: 'card sec cal-side' }), title = el('h2', { class: 'cal-title' });
    const D = (k) => new Date(k + 'T00:00'); const addDays = (k, n) => { const d = D(k); d.setDate(d.getDate() + n); return ymd(d); };
    const today = () => ymd(new Date());
    const url = () => history.replaceState(null, '', '#/calendar?d=' + cur + (scope !== 'academy' ? '&c=' + scope : '') + (mode !== 'month' ? '&v=' + mode : ''));
    const refresh = async () => { all = await loadAll(); draw(); };
    const open = async (e) => { if (e.lead) { AC.go('#/leads'); return; } if (await form(e)) refresh(); };
    const add = async (date) => { if (await form({ date, cls: S.classes[scope] ? scope : '' })) refresh(); };
    const visible = () => all.filter((e) => (!only || e.cat === only) && inScope(e, scope) && (!kw || [e.title, e.memo, e.cls && S.classes[e.cls] ? S.classes[e.cls].name : ''].join(' ').toLowerCase().includes(kw)));
    const label = (e, k) => (e.time && (!k || e.date === k) ? e.time + ' ' : '') + (e.cls && scope !== e.cls && S.classes[e.cls] ? '[' + S.classes[e.cls].name + '] ' : '') + e.title;
    const tip = (e) => [catName(e), e.cls && S.classes[e.cls] ? S.classes[e.cls].name : '학원 전체', e.time, e.title, e.memo].filter(Boolean).join(' · ');
    const lessons = (k) => { if (scope === 'academy' || scope === 'consult') return []; const dw = D(k).getDay(); const out = []; AC.classList().forEach((c) => { if (scope !== 'all' && c.id !== scope) return; (c.sched || []).forEach((x) => { if (Number(x.d) === dw) out.push({ c, s: x.s, e: x.e }); }); }); return out.sort((a, b) => AC.toMin(a.s) - AC.toMin(b.s)); };
    // 끌어서 옮기기
    let dragEv = null;
    const dragAttrs = (e) => (e.lead ? {} : { draggable: 'true', ondragstart: (ev) => { dragEv = e; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', e.id); ev.stopPropagation(); }, ondragend: () => { dragEv = null; view.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop')); } });
    const dropAttrs = (k) => ({ ondragover: (ev) => { if (dragEv) { ev.preventDefault(); ev.currentTarget.classList.add('drop'); } }, ondragleave: (ev) => ev.currentTarget.classList.remove('drop'),
      ondrop: async (ev) => { ev.preventDefault(); ev.currentTarget.classList.remove('drop'); const e = dragEv; dragEv = null; if (!e || e.date === k || !AC.need('calendar')) return;
        const n = Math.round((D(k) - D(e.date)) / 864e5); const up = { date: k, end: e.end ? addDays(e.end, n) : '', updatedAt: Date.now() };
        Object.assign(e, up); draw(); await db().update(P('events/' + e.id), up); toast(`"${e.title}"을(를) ${AC.fmtDate(D(k))}(으)로 옮겼어요`, 'ok'); } });
    // 하루 보기
    const dayPop = async (k) => {
      const evs = visible().filter((e) => e.date <= k && (e.end || e.date) >= k).sort((a, b) => (a.time || '').localeCompare(b.time || '')); const ls = lessons(k); const h = holiday(k);
      let mp = null; mp = modal(D(k).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }), el('div', {},
        h ? el('p', { class: 'cal-hol-line' }, '공휴일 · ' + h) : null,
        evs.length ? evs.map((e) => el('a', { class: 'list-row', href: '#', onclick: (x) => { x.preventDefault(); mp.close(); setTimeout(() => open(e), 0); } }, AC.eventChip(e), el('span', { class: 'grow' }, label(e, k), e.memo ? el('span', { class: 'faint' }, ' · ' + e.memo) : null), e.end ? el('span', { class: 'faint' }, `${AC.fmtDate(D(e.date))}~${AC.fmtDate(D(e.end))}`) : null)) : el('p', { class: 'muted' }, '일정이 없어요.'),
        ls.length ? el('div', { style: 'margin-top:10px' }, el('b', { style: 'font-size:.85rem' }, '정규 수업'), ls.map((x) => el('a', { class: 'list-row', href: '#/class/' + x.c.id }, el('span', { class: 'dot', style: { background: x.c.color } }), el('span', { class: 'grow' }, x.c.name), el('span', { class: 'muted' }, `${x.s}~${x.e}`)))) : null),
        [{ label: '닫기' }, { label: '이 날 일정 추가', primary: true }]);
      if ((await mp) === '이 날 일정 추가') add(k);
    };
    const showDay = (k) => dayPop(k);

    /* ----- 월 ----- */
    const month = () => {
      const [y, m] = cur.split('-').map(Number); const first = new Date(y, m - 1, 1); const start = new Date(first); start.setDate(1 - first.getDay());
      title.textContent = `${y}년 ${m}월`;
      const evs = visible().slice().sort((a, b) => a.date.localeCompare(b.date) || (b.end || b.date).localeCompare(a.end || a.date) || (a.time || '').localeCompare(b.time || '') || String(a.title).localeCompare(String(b.title), 'ko'));
      const weeks = []; const MAXL = 4;
      for (let w = 0; w < 6; w++) {
        const w0 = ymd(new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7)); const w6 = addDays(w0, 6);
        if (w === 5 && D(w0).getMonth() !== m - 1) break;
        const lanes = []; const bars = []; const hidden = [0, 0, 0, 0, 0, 0, 0];
        evs.filter((e) => e.date <= w6 && (e.end || e.date) >= w0).forEach((e) => {
          const s = Math.max(0, Math.round((D(e.date) - D(w0)) / 864e5)), en = Math.min(6, Math.round((D(e.end || e.date) - D(w0)) / 864e5));
          let l = 0; while (lanes[l] && lanes[l].some((r) => !(en < r[0] || s > r[1]))) l++;
          if (l >= MAXL) { for (let c = s; c <= en; c++) hidden[c]++; return; }
          (lanes[l] = lanes[l] || []).push([s, en]);
          bars.push(el('button', Object.assign({ type: 'button', class: 'cal-evb' + (e.date < w0 ? ' cont-l' : '') + ((e.end || e.date) > w6 ? ' cont-r' : '') + (e.cls ? ' cls' : ''), title: tip(e), style: { gridColumn: `${s + 1} / ${en + 2}`, gridRow: String(l + 2), background: color(e), borderLeftColor: e.cls && S.classes[e.cls] ? S.classes[e.cls].color : undefined }, onclick: (x) => { x.stopPropagation(); open(e); } }, dragAttrs(e)), label(e)));
        });
        const cells = []; const nums = [];
        for (let c = 0; c < 7; c++) {
          const k = addDays(w0, c); const d = D(k); const h = showHol ? holiday(k) : '';
          cells.push(el('div', Object.assign({ class: 'cal-bg' + (d.getMonth() !== m - 1 ? ' out' : '') + (k === today() ? ' today' : ''), onclick: () => add(k) }, dropAttrs(k))));
          nums.push(el('div', { class: 'cal-num' + (c === 0 || h ? ' sun' : c === 6 ? ' sat' : '') + (d.getMonth() !== m - 1 ? ' out' : '') + (k === today() ? ' today' : ''), style: { gridColumn: String(c + 1), gridRow: '1' } },
            el('button', { type: 'button', class: 'cal-n', title: '이 날 보기', onclick: (x) => { x.stopPropagation(); showDay(k); } }, d.getDate()), h ? el('span', { class: 'cal-hol' }, h) : null));
          if (hidden[c]) nums.push(el('button', { type: 'button', class: 'cal-more', style: { gridColumn: String(c + 1), gridRow: String(MAXL + 2) }, onclick: (x) => { x.stopPropagation(); showDay(k); } }, `+${hidden[c]}개 더`));
        }
        weeks.push(el('div', { class: 'cal-wk' }, el('div', { class: 'cal-bgs' }, cells), el('div', { class: 'cal-fg' }, nums, bars)));
      }
      mount(view, el('div', { class: 'cal-hd' }, ['일', '월', '화', '수', '목', '금', '토'].map((d, i) => el('div', { class: i === 0 ? 'sun' : i === 6 ? 'sat' : '' }, d))), weeks);
    };
    /* ----- 주 ----- */
    const week = () => {
      const w0 = addDays(cur, -D(cur).getDay()); const w6 = addDays(w0, 6);
      title.textContent = `${AC.fmtDate(D(w0))} ~ ${AC.fmtDate(D(w6))}`;
      const evs = visible();
      mount(view, el('div', { class: 'cal-week' }, Array.from({ length: 7 }, (_, c) => {
        const k = addDays(w0, c); const d = D(k); const h = showHol ? holiday(k) : '';
        const de = evs.filter((e) => e.date <= k && (e.end || e.date) >= k).sort((a, b) => (a.time || '').localeCompare(b.time || '')); const ls = lessons(k);
        const items = de.map((e) => ({ t: e.time || '', n: el('button', Object.assign({ type: 'button', class: 'cw-ev', title: tip(e), style: { borderLeftColor: color(e) }, onclick: () => open(e) }, dragAttrs(e)), el('b', {}, e.time || (e.end ? `${AC.fmtDate(D(e.date))}~` : '하루 종일')), el('span', {}, label(e, '-'))) }))
          .concat(ls.map((x) => ({ t: x.s, n: el('a', { class: 'cw-les', href: '#/class/' + x.c.id, style: { borderLeftColor: x.c.color } }, el('b', {}, `${x.s}~${x.e}`), el('span', {}, x.c.name, x.c.room ? ' · ' + x.c.room : '')) })))
          .sort((a, b) => (a.t ? AC.toMin(a.t) || 0 : -1) - (b.t ? AC.toMin(b.t) || 0 : -1));
        return el('div', Object.assign({ class: 'cw-day' + (k === today() ? ' today' : '') + (c === 0 || h ? ' sun' : c === 6 ? ' sat' : '') }, dropAttrs(k)),
          el('div', { class: 'cw-h', onclick: () => showDay(k) }, el('span', {}, ['일', '월', '화', '수', '목', '금', '토'][c]), el('b', {}, d.getDate()), h ? el('i', {}, h) : null),
          el('div', { class: 'cw-list' }, items.map((x) => x.n), el('button', { type: 'button', class: 'cw-add', onclick: () => add(k) }, '+ 일정')));
      })), scope === 'academy' ? el('p', { class: 'faint', style: 'font-size:.82rem;margin-top:8px' }, '위쪽에서 "학사 일정 + 모든 반 일정"이나 반을 고르면 정규 수업 시간도 같이 보여요.') : null);
    };
    /* ----- 목록 ----- */
    const listV = () => {
      const [y, m] = cur.split('-').map(Number);
      const from = kw ? '0000' : `${y}-${String(m).padStart(2, '0')}-01`, to = kw ? '9999' : ymd(new Date(y, m, 0));
      title.textContent = kw ? '찾은 일정' : `${y}년 ${m}월`;
      const evs = visible().filter((e) => e.date <= to && (e.end || e.date) >= from).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
      const hols = !kw && showHol ? Object.keys(HOL).filter((k) => k >= from && k <= to) : [];
      const rows = evs.map((e) => ({ k: e.date, n: el('tr', { class: 'click', onclick: () => open(e) }, el('td', { class: 'nowrap' }, AC.fmtDate(D(e.date)), e.end ? ' ~ ' + AC.fmtDate(D(e.end)) : ''), el('td', { class: 'muted nowrap' }, e.time || ''), el('td', {}, AC.eventChip(e)), el('td', {}, el('b', {}, e.title), e.memo ? el('div', { class: 'faint', style: 'font-size:.8rem' }, e.memo) : null), el('td', { class: 'muted' }, e.cls && S.classes[e.cls] ? S.classes[e.cls].name : e.cat === 'consult' ? '상담' : '학원 전체'), el('td', { class: 'nowrap' }, el('span', { class: 'dd' }, dday(e)))) }))
        .concat(hols.map((k) => ({ k, n: el('tr', { class: 'hol' }, el('td', { class: 'nowrap' }, AC.fmtDate(D(k))), el('td'), el('td', {}, el('span', { class: 'ev-cat', style: { background: '#D0453A' } }, '공휴일')), el('td', {}, HOL[k]), el('td'), el('td')) })))
        .sort((a, b) => a.k.localeCompare(b.k));
      mount(view, rows.length ? el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['날짜', '시간', '종류', '일정', '대상', ''].map((h) => el('th', {}, h)))), el('tbody', {}, rows.map((r) => r.n)))) : el('div', { class: 'card empty' }, kw ? '찾는 일정이 없어요.' : '이 달에는 일정이 없어요.'));
    };
    const draw = () => {
      if (mode === 'week') week(); else if (mode === 'list') listV(); else month();
      viewBtns.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === mode));
      const from = today(); const next = visible().filter((e) => (e.end || e.date) >= from).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 12);
      const nh = Object.keys(HOL).filter((k) => k >= from).slice(0, 3);
      mount(side, el('h2', {}, scope === 'academy' ? '다가오는 학사 일정' : scope === 'all' ? '다가오는 일정' : S.classes[scope] ? S.classes[scope].name + ' 일정' : '다가오는 일정'),
        next.length ? next.map((e) => el('a', { class: 'list-row', href: '#', onclick: (ev) => { ev.preventDefault(); open(e); } }, AC.eventChip(e), el('span', { class: 'grow' }, e.title, e.cls && S.classes[e.cls] && scope !== e.cls ? el('span', { class: 'faint' }, ' · ' + S.classes[e.cls].name) : null, el('div', { class: 'faint', style: 'font-size:.78rem' }, AC.fmtDate(D(e.date)), e.end ? ' ~ ' + AC.fmtDate(D(e.end)) : '', e.time ? ' ' + e.time : '')), el('span', { class: 'dd' }, dday(e))))
          : el('p', { class: 'muted' }, '예정된 일정이 없어요.'),
        showHol && nh.length ? el('div', { class: 'cal-nexthol' }, el('b', {}, '다가오는 공휴일'), nh.map((k) => el('div', {}, el('span', {}, HOL[k]), el('span', { class: 'faint' }, AC.fmtDate(D(k)))))) : null);
    };
    const move = (n) => { if (mode === 'week') cur = addDays(cur, n * 7); else { const [y, m] = cur.split('-').map(Number); cur = ymd(new Date(y, m - 1 + n, 1)); } url(); draw(); };
    const scopeSel = el('select', { 'aria-label': '보기 범위', onchange: (e) => { scope = e.target.value; url(); draw(); } },
      el('option', { value: 'academy', selected: scope === 'academy' }, '학사 일정 (학원 전체)'), el('option', { value: 'all', selected: scope === 'all' }, '학사 일정 + 모든 반 일정'),
      AC.classList().map((c) => el('option', { value: c.id, selected: scope === c.id }, '반 일정 · ' + c.name)), el('option', { value: 'consult', selected: scope === 'consult' }, '상담 예약'));
    const filt = el('select', { 'aria-label': '종류', onchange: (e) => { only = e.target.value; draw(); } }, el('option', { value: '' }, '모든 종류'), Object.entries(CATS).map(([k, [n]]) => el('option', { value: k }, n)));
    const viewBtns = el('div', { class: 'seg' }, [['month', '월'], ['week', '주'], ['list', '목록']].map(([v, t]) => el('button', { type: 'button', 'data-v': v, onclick: () => { mode = v; localStorage.setItem('palacademy:calv', v); url(); draw(); } }, t)));
    const search = el('input', { type: 'search', class: 'cal-search', placeholder: '일정 찾기', oninput: (e) => { kw = e.target.value.trim().toLowerCase(); if (kw && mode !== 'list') { mode = 'list'; } draw(); } });
    const hol = el('label', { class: 'chk cal-holchk' }, el('input', { type: 'checkbox', checked: showHol, onchange: (e) => { showHol = e.target.checked; localStorage.setItem('palacademy:calhol', showHol ? '1' : '0'); draw(); } }), '공휴일');
    const exportCsv = () => { const ym = cur.slice(0, 7); const rows = visible().filter((e) => e.date.slice(0, 7) <= ym && (e.end || e.date).slice(0, 7) >= ym).sort((a, b) => a.date.localeCompare(b.date)); AC.csv(`학사일정_${ym}.csv`, [['날짜', '끝나는 날', '시간', '종류', '일정', '대상', '메모']].concat(rows.map((e) => [e.date, e.end || '', e.time || '', catName(e), e.title, e.cls && S.classes[e.cls] ? S.classes[e.cls].name : '학원 전체', e.memo || '']))); };
    const printMonth = () => {
      const [y, m] = cur.split('-').map(Number); const first = new Date(y, m - 1, 1); const start = new Date(first); start.setDate(1 - first.getDay());
      const E = AC.esc; const evs = visible(); let rows = '';
      for (let w = 0; w < 6; w++) {
        const w0 = ymd(new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7)); if (w === 5 && D(w0).getMonth() !== m - 1) break;
        rows += '<tr>' + Array.from({ length: 7 }, (_, c) => { const k = addDays(w0, c); const d = D(k); const h = showHol ? holiday(k) : ''; const de = evs.filter((e) => e.date <= k && (e.end || e.date) >= k);
          return `<td class="${d.getMonth() !== m - 1 ? 'o' : ''}"><div class="n ${c === 0 || h ? 'r' : c === 6 ? 'b' : ''}">${d.getDate()}${h ? ` <small>${E(h)}</small>` : ''}</div>${de.map((e) => `<div class="e" style="border-color:${color(e)}">${E(label(e, k))}</div>`).join('')}</td>`; }).join('') + '</tr>';
      }
      AC.printHtml(`${S.academy.name} ${y}년 ${m}월 일정`, `<h1>${E(S.academy.name)} <span>${y}년 ${m}월 ${scope === 'academy' ? '학사 일정' : S.classes[scope] ? E(S.classes[scope].name) + ' 일정' : '일정'}</span></h1><table><thead><tr>${['일', '월', '화', '수', '목', '금', '토'].map((d, i) => `<th class="${i === 0 ? 'r' : i === 6 ? 'b' : ''}">${d}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table><p class="f">${E(S.academy.phone || '')}</p>`,
        '@page{size:A4 landscape;margin:10mm}h1{font-size:22px;margin:0 0 8px}h1 span{font-weight:400;color:#444;margin-left:6px}table{width:100%;border-collapse:collapse;table-layout:fixed}th{font-size:12px;padding:4px;border:1px solid #999;background:#f2f2f2}td{border:1px solid #999;vertical-align:top;height:92px;padding:3px 4px;font-size:11px}td.o{background:#fafafa;color:#aaa}.n{font-weight:700;margin-bottom:2px}.n small{font-weight:400;font-size:9.5px}.r{color:#c0392b}.b{color:#2f5f9e}.e{border-left:3px solid;padding:0 0 0 4px;margin:1px 0;line-height:1.3;word-break:keep-all}.f{text-align:right;color:#555;font-size:12px;margin:6px 0 0}');
    };
    mount(main,
      AC.head('', '학사 일정', el('button', { class: 'btn btn-ghost', onclick: printMonth }, '인쇄 · PDF'), el('button', { class: 'btn btn-ghost', onclick: exportCsv }, '엑셀(CSV)'), el('button', { class: 'btn btn-primary', onclick: () => add(cur.slice(0, 7) === today().slice(0, 7) ? today() : cur) }, '일정 추가')),
      el('p', { class: 'faint', style: 'margin:-6px 0 10px;font-size:.85rem' }, '학원 전체 일정은 학사 일정(홈에 보여요), 반을 정한 일정은 반 일정(각 반 화면에 보여요)이에요. 일정을 끌어서 다른 날로 옮길 수 있어요.'),
      el('div', { class: 'cal-wrap' },
        el('div', { class: 'card sec' },
          el('div', { class: 'cal-bar' },
            el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => move(-1), 'aria-label': '이전' }, '‹'), title, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => move(1), 'aria-label': '다음' }, '›'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { cur = today(); url(); draw(); } }, '오늘'), viewBtns),
            el('div', { class: 'row' }, search, scopeSel, filt, hol)),
          view, el('div', { class: 'cal-legend' }, Object.values(CATS).concat([['상담 예약', '#A9532F']]).map(([n, c]) => el('span', {}, el('i', { style: { background: c } }), n)))),
        side));
    draw();
  });
})(window);

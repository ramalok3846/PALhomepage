/* PAL 아카데미 — 학사 일정 (달력): 시험 · 방학/휴원 · 특강 · 행사 · 보강 · 기타 + 상담 예약(문의에서)
 * 저장: data/{aid}/events/{id} = { date:'YYYY-MM-DD', end:'YYYY-MM-DD'|'', title, cat, time, cls, memo, by, updatedAt } */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, db, P, S } = AC;
  const CATS = { exam: ['시험', '#C0392B'], break: ['방학 · 휴원', '#7A4E8C'], special: ['특강', '#B88A1E'], event: ['행사', '#2E7F86'], makeup: ['보강', '#3B7D57'], pay: ['수납', '#5B6B7F'], etc: ['기타', '#2F5F9E'] };
  const by = () => S.user.displayName || S.user.email || '';
  const ymd = AC.ymd;
  const dayList = (e) => { const out = []; const a = new Date(e.date + 'T00:00'), b = new Date((e.end && e.end >= e.date ? e.end : e.date) + 'T00:00'); for (let d = new Date(a), n = 0; d <= b && n < 100; d.setDate(d.getDate() + 1), n++) out.push(ymd(d)); return out; };

  async function loadAll() {
    const [ev, leads] = await Promise.all([db().get(P('events')), db().get(P('leads')).catch(() => null)]);
    const list = AC.list(ev);
    AC.list(leads).filter((x) => x.at && (x.status === 'booked' || x.status === 'trial')).forEach((x) => list.push({ id: 'L' + x.id, lead: x.id, date: String(x.at).slice(0, 10), time: String(x.at).slice(11, 16), title: `${(AC.LEAD_STATUS || {})[x.status] || '상담'} · ${x.name || x.phone || ''}`, cat: 'consult' }));
    return list;
  }
  AC.upcomingEvents = async (days) => {
    const from = ymd(new Date()), to = ymd(new Date(Date.now() + (days || 14) * 864e5));
    return (await loadAll()).filter((e) => (e.end || e.date) >= from && e.date <= to).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  };
  const color = (e) => (e.cat === 'consult' ? '#A9532F' : (CATS[e.cat] || CATS.etc)[1]);
  const catName = (e) => (e.cat === 'consult' ? '상담' : (CATS[e.cat] || CATS.etc)[0]);
  AC.eventChip = (e) => el('span', { class: 'ev-cat', style: { background: color(e) } }, catName(e));

  async function form(e) {
    e = e || {};
    const f = {
      title: el('input', { type: 'text', maxlength: 60, value: e.title || '', placeholder: '예: 2학기 중간고사 (○○중)' }),
      cat: el('select', {}, Object.entries(CATS).map(([k, [n]]) => el('option', { value: k, selected: k === (e.cat || 'etc') }, n))),
      date: el('input', { type: 'date', value: e.date || ymd(new Date()) }), end: el('input', { type: 'date', value: e.end || '' }),
      time: el('input', { type: 'text', maxlength: 20, value: e.time || '', placeholder: '14:00 (선택)' }),
      cls: el('select', {}, el('option', { value: '' }, '전체'), AC.classList().map((c) => el('option', { value: c.id, selected: c.id === e.cls }, c.name))),
      memo: el('textarea', { rows: 2, maxlength: 500 }, e.memo || ''),
    };
    const btns = [{ label: '취소' }];
    if (e.id) btns.unshift({ label: '삭제', danger: true });
    btns.push({ label: '저장', primary: true, onclick: async () => {
      if (!f.title.value.trim()) { toast('일정 이름을 적어 주세요', 'err'); return false; }
      if (!f.date.value) { toast('날짜를 골라 주세요', 'err'); return false; }
      const rec = { title: f.title.value.trim(), cat: f.cat.value, date: f.date.value, end: f.end.value && f.end.value > f.date.value ? f.end.value : '', time: f.time.value.trim(), cls: f.cls.value, memo: f.memo.value.trim(), by: by(), updatedAt: Date.now() };
      await db().set(P('events/' + (e.id || AC.rid(10))), rec);
    } });
    const v = await modal(e.id ? '일정 고치기' : '일정 추가', el('div', {}, fld('일정', f.title), el('div', { class: 'grid g2' }, fld('종류', f.cat), fld('반', f.cls), fld('시작일', f.date), fld('끝나는 날 (여러 날일 때)', f.end), fld('시간', f.time)), fld('메모', f.memo)), btns, { wide: true });
    if (v === '삭제') { if (await confirmBox('일정 삭제', `"${e.title}" 일정을 삭제할까요?`, '삭제', true)) { await db().remove(P('events/' + e.id)); return true; } return false; }
    return v === '저장';
  }

  AC.route('calendar', async (main) => {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    let cur = /^\d{4}-\d{2}$/.test(q.get('m') || '') ? q.get('m') : AC.ym();
    let all = await loadAll(); let only = '';
    const grid = el('div', { class: 'cal' }), side = el('div', { class: 'card sec cal-side' }), title = el('h2', { class: 'cal-title' });
    const open = async (e) => { if (e.lead) { AC.go('#/leads'); return; } if (await form(e)) { all = await loadAll(); draw(); } };
    const add = async (date) => { if (await form({ date })) { all = await loadAll(); draw(); } };
    const draw = () => {
      const [y, m] = cur.split('-').map(Number); const first = new Date(y, m - 1, 1); const start = new Date(first); start.setDate(1 - first.getDay());
      title.textContent = `${y}년 ${m}월`;
      const byDay = {}; all.filter((e) => !only || e.cat === only).forEach((e) => dayList(e).forEach((d) => { (byDay[d] = byDay[d] || []).push(e); }));
      Object.values(byDay).forEach((l) => l.sort((a, b) => (a.time || '').localeCompare(b.time || '')));
      const today = ymd(new Date()); const cells = [];
      for (let i = 0; i < 42; i++) {
        const d = new Date(start); d.setDate(start.getDate() + i); const k = ymd(d); const evs = byDay[k] || [];
        if (i === 35 && d.getMonth() !== m - 1) break;
        cells.push(el('div', { class: 'cal-d' + (d.getMonth() !== m - 1 ? ' out' : '') + (k === today ? ' today' : '') + (d.getDay() === 0 ? ' sun' : d.getDay() === 6 ? ' sat' : ''), onclick: (ev) => { if (!ev.target.closest('.cal-ev')) add(k); } },
          el('span', { class: 'cal-n' }, d.getDate()),
          evs.slice(0, 4).map((e) => el('button', { type: 'button', class: 'cal-ev', style: { background: color(e) }, title: [e.time, e.title, e.memo].filter(Boolean).join(' · '), onclick: () => open(e) }, (e.time && e.date === k ? e.time + ' ' : '') + e.title)),
          evs.length > 4 ? el('span', { class: 'cal-more' }, `+${evs.length - 4}`) : null));
      }
      mount(grid, ['일', '월', '화', '수', '목', '금', '토'].map((d, i) => el('div', { class: 'cal-h' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') }, d)), cells);
      const from = ymd(new Date()); const next = all.filter((e) => (e.end || e.date) >= from).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 12);
      mount(side, el('h2', {}, '다가오는 일정'), next.length ? next.map((e) => el('a', { class: 'list-row', href: '#', onclick: (ev) => { ev.preventDefault(); open(e); } }, AC.eventChip(e), el('span', { class: 'grow' }, e.title, e.cls && S.classes[e.cls] ? el('span', { class: 'faint' }, ' · ' + S.classes[e.cls].name) : null), el('span', { class: 'muted' }, AC.fmtDate(new Date(e.date + 'T00:00')), e.end ? '~' : '')))
        : el('p', { class: 'muted' }, '예정된 일정이 없어요.'));
    };
    const move = (n) => { const [y, m] = cur.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); cur = AC.ym(d); history.replaceState(null, '', '#/calendar?m=' + cur); draw(); };
    const filt = el('select', { onchange: (e) => { only = e.target.value; draw(); } }, el('option', { value: '' }, '모든 일정'), Object.entries(CATS).map(([k, [n]]) => el('option', { value: k }, n)), el('option', { value: 'consult' }, '상담 예약'));
    const exportCsv = () => { const [y, m] = cur.split('-'); const rows = all.filter((e) => e.date.slice(0, 7) === cur || (e.end || '').slice(0, 7) === cur).sort((a, b) => a.date.localeCompare(b.date)); AC.csv(`학사일정_${y}-${m}.csv`, [['날짜', '끝나는 날', '시간', '종류', '일정', '반', '메모']].concat(rows.map((e) => [e.date, e.end || '', e.time || '', catName(e), e.title, e.cls && S.classes[e.cls] ? S.classes[e.cls].name : '', e.memo || '']))); };
    mount(main,
      AC.head('', '학사 일정', el('button', { class: 'btn btn-ghost', onclick: exportCsv }, '이번 달 엑셀(CSV)'), el('button', { class: 'btn btn-primary', onclick: () => add(cur === AC.ym() ? ymd(new Date()) : cur + '-01') }, '일정 추가')),
      el('div', { class: 'cal-wrap' },
        el('div', { class: 'card sec' }, el('div', { class: 'row between cal-bar' }, el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => move(-1), 'aria-label': '이전 달' }, '‹'), title, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => move(1), 'aria-label': '다음 달' }, '›'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { cur = AC.ym(); draw(); } }, '오늘')), filt),
          grid, el('div', { class: 'cal-legend' }, Object.values(CATS).concat([['상담 예약', '#A9532F']]).map(([n, c]) => el('span', {}, el('i', { style: { background: c } }), n)))),
        side));
    draw();
  });
})(window);

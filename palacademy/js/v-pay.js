/* PAL 아카데미 — 수납: 월별 청구 · 납부 기록 · 미납 · 매출 통계 (원장·실장만)
 * 납부를 기록할 때마다 fin/{aid}/log 에 한 줄씩 쌓여요(지우지 않아요). 취소도 "취소" 기록으로 남아요. */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, busy, db, F, S } = AC;
  const METHODS = ['카드', '계좌이체', '현금', '지역화폐·바우처', '기타'];

  const feeOf = (s) => Object.keys(s.classes || {}).filter((c) => S.classes[c] && !S.classes[c].archived).map((c) => ({ cid: c, name: S.classes[c].name, fee: Number(S.classes[c].fee) || 0 }));
  async function payForm(bill, ymKey) {
    const amount = el('input', { type: 'number', min: 0, step: 1000, value: bill.amount - (bill.paid || 0) });
    const method = el('select', {}, METHODS.map((m) => el('option', {}, m)));
    const date = el('input', { type: 'date', value: AC.ymd(new Date()) });
    const memo = el('input', { type: 'text', maxlength: 100, placeholder: '메모 (승인번호, 입금자명 등)' });
    let done = false;
    await modal(`${bill.name} — 납부 기록`, el('div', {}, el('p', { class: 'muted' }, `${ymKey} 청구 ${AC.won(bill.amount)}${bill.paid ? ` · 이미 받은 금액 ${AC.won(bill.paid)}` : ''}`), el('div', { class: 'grid g2' }, fld('받은 금액', amount), fld('방법', method), fld('날짜', date), fld('메모', memo))),
      [{ label: '취소' }, { label: '기록하기', primary: true, onclick: async () => {
        const a = Math.max(0, Math.round(Number(amount.value) || 0)); if (!a) { toast('금액을 넣어 주세요', 'err'); return false; }
        const paid = (bill.paid || 0) + a, at = new Date(date.value + 'T12:00:00').getTime() || Date.now();
        const patch = { paid, status: paid >= bill.amount ? 'paid' : 'partial', paidAt: at, method: method.value, memo: memo.value.trim() };
        await db().update(F(`bills/${ymKey}/${bill.id}`), patch);
        await db().push(F('log'), { at, ym: ymKey, sid: bill.sid, name: bill.name, amount: a, method: method.value, bill: bill.id, memo: memo.value.trim(), by: S.user.displayName || S.user.email, rec: Date.now() });
        Object.assign(bill, patch); done = true;
      } }]);
    return done;
  }
  async function cancelPay(bill, ymKey) {
    if (!bill.paid || !(await confirmBox('납부 취소', `${bill.name} 학생의 ${ymKey} 납부(${AC.won(bill.paid)})를 취소할까요? 취소 기록이 남아요.`, '납부 취소', true))) return false;
    await db().push(F('log'), { at: Date.now(), ym: ymKey, sid: bill.sid, name: bill.name, amount: -bill.paid, method: '취소', bill: bill.id, by: S.user.displayName || S.user.email, rec: Date.now() });
    await db().update(F(`bills/${ymKey}/${bill.id}`), { paid: 0, status: 'unpaid', paidAt: null, method: null });
    return true;
  }

  AC.route('pay', async (main, [ymKey]) => {
    if (!AC.canFin()) return mount(main, el('div', { class: 'card empty' }, '수납은 원장·실장만 볼 수 있어요.'));
    ymKey = /^\d{4}-\d{2}$/.test(ymKey || '') ? ymKey : AC.ym();
    const [billsRaw, logRaw] = await Promise.all([db().get(F('bills/' + ymKey)), db().get(F('log'))]);
    let bills = AC.list(billsRaw);
    let filter = 'all';
    const log = AC.list(logRaw);
    const shift = (k) => { const [y, m] = ymKey.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return AC.ym(d); };
    // 최근 6개월 수납액 (기록 기준)
    const months = []; for (let i = 5; i >= 0; i--) { const k = shift(-i); months.push({ label: k.slice(5) + '월', v: log.filter((r) => r.ym === k).reduce((a, r) => a + (Number(r.amount) || 0), 0) }); }
    const statBox = el('div'), body = el('tbody');
    const draw = () => {
      const tot = bills.reduce((a, b) => a + (b.amount || 0), 0), paid = bills.reduce((a, b) => a + Math.min(b.amount || 0, b.paid || 0), 0);
      mount(statBox, el('div', { class: 'grid g4' }, AC.stat(AC.won(tot), '청구'), AC.stat(AC.won(paid), '수납', 'good'), AC.stat(AC.won(tot - paid), '미납', tot - paid > 0 ? 'bad' : ''), AC.stat(tot ? Math.round((paid / tot) * 100) + '%' : '-', '수납률')));
      const rows = bills.filter((b) => filter === 'all' || (filter === 'unpaid' ? b.status !== 'paid' : b.status === 'paid')).sort((a, b) => AC.byName(a, b));
      mount(body, rows.length ? rows.map((b) => el('tr', {},
        el('td', {}, el('a', { href: `#/student/${b.sid}/pay` }, b.name)), el('td', { class: 'faint' }, (b.items || []).map((i) => i.name).join(', ')), el('td', {}, AC.won(b.amount)),
        el('td', {}, el('span', { class: 'pill pay-' + (b.status || 'unpaid') }, b.status === 'paid' ? '완납' : b.status === 'partial' ? `일부 ${AC.won(b.paid)}` : '미납')),
        el('td', { class: 'faint' }, b.paidAt ? AC.fmtDate(b.paidAt) + ' · ' + (b.method || '') : ''),
        el('td', {}, b.status !== 'paid' ? el('button', { class: 'btn btn-primary btn-xs', onclick: async () => { if (await payForm(b, ymKey)) { toast('납부를 기록했어요', 'ok'); draw(); } } }, '납부') : null, ' ',
          b.paid ? el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (await cancelPay(b, ymKey)) { b.paid = 0; b.status = 'unpaid'; b.paidAt = null; draw(); } } }, '취소') : null, ' ',
          el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '청구 수정', onclick: () => editBill(b) }, '수정')))) : el('tr', {}, el('td', { colspan: 6, class: 'empty' }, bills.length ? '조건에 맞는 청구가 없어요.' : '이번 달 청구가 없어요. "청구서 만들기"를 눌러 반 수강료로 한 번에 만들어요.')));
    };
    async function editBill(b) {
      const amount = el('input', { type: 'number', min: 0, step: 1000, value: b.amount }), memo = el('input', { type: 'text', maxlength: 100, value: b.memo || '', placeholder: '할인·형제 할인 등' });
      await modal(`${b.name} 청구 수정`, el('div', {}, fld('청구 금액', amount), fld('메모', memo)), [{ label: '청구 삭제', danger: true, onclick: async () => { if (b.paid) { toast('납부 기록이 있으면 먼저 납부를 취소해 주세요', 'err'); return false; } await db().remove(F(`bills/${ymKey}/${b.id}`)); bills = bills.filter((x) => x !== b); draw(); } }, { label: '취소' }, { label: '저장', primary: true, onclick: async () => { const a = Math.max(0, Math.round(Number(amount.value) || 0)); const patch = { amount: a, memo: memo.value.trim(), status: (b.paid || 0) >= a && a > 0 ? 'paid' : b.paid ? 'partial' : 'unpaid' }; await db().update(F(`bills/${ymKey}/${b.id}`), patch); Object.assign(b, patch); draw(); } }]);
    }
    async function makeBills(e) {
      const btn = e.currentTarget;
      const have = new Set(bills.map((b) => b.sid));
      const targets = AC.list(S.students).filter((s) => (s.status || 'active') === 'active' && !have.has(s.id)).map((s) => ({ s, items: feeOf(s) })).filter((x) => x.items.length);
      const zero = targets.filter((x) => !x.items.reduce((a, i) => a + i.fee, 0));
      if (!targets.length) return toast(bills.length ? '이미 모든 재원생의 청구가 있어요.' : '청구할 학생이 없어요. 반에 수강료를 넣고 학생을 배정해 주세요.', 'err');
      if (!(await confirmBox('청구서 만들기', `${ymKey} 학원비를 재원생 ${targets.length}명에게 청구할까요? 금액은 수강 반의 월 수강료 합계예요.${zero.length ? ` (수강료가 0원인 학생 ${zero.length}명 포함)` : ''} 만든 뒤 학생별로 금액을 고칠 수 있어요.`, '청구하기'))) return;
      await busy(btn, async () => {
        const up = {}; targets.forEach(({ s, items }) => { up[AC.rid(8)] = { sid: s.id, name: s.name, items, amount: items.reduce((a, i) => a + i.fee, 0), status: 'unpaid', paid: 0, createdAt: Date.now() }; });
        await db().update(F('bills/' + ymKey), up); bills = bills.concat(AC.list(up)); toast(`${targets.length}명에게 청구했어요`, 'ok'); draw();
      });
    }
    function unpaidText() {
      const un = bills.filter((b) => b.status !== 'paid');
      const txt = un.map((b) => `[${S.academy.name}] ${b.name} 학생 ${ymKey.slice(5)}월 학원비 ${AC.won(b.amount - (b.paid || 0))} 납부 부탁드립니다.`).join('\n');
      const ta = el('textarea', { rows: 10 }, txt);
      modal(`미납 안내 문구 (${un.length}명)`, el('div', {}, el('p', { class: 'muted' }, '문자·알림톡에 붙여 넣어 쓰세요. 학부모 연락처는 학생 정보에 있어요.'), ta), [{ label: '복사', onclick: async () => { try { await navigator.clipboard.writeText(ta.value); toast('복사했어요', 'ok'); } catch (e) { toast('복사하지 못했어요', 'err'); } return false; } }, { label: '닫기', primary: true }], { wide: true });
    }
    const tabBox = el('div');
    const drawTabs = () => mount(tabBox, AC.tabs([['all', '전체'], ['unpaid', '미납'], ['paid', '완납']], filter, (k) => { filter = k; drawTabs(); draw(); }));
    drawTabs();
    mount(main, AC.head('PAYMENTS', '수납', el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.go('#/pay/' + shift(-1)) }, '◀'), el('b', { class: 'ym' }, ymKey.replace('-', '년 ') + '월'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.go('#/pay/' + shift(1)) }, '▶')),
      statBox,
      el('div', { class: 'row between toolbar sec' }, tabBox,
        el('div', { class: 'row' }, el('button', { class: 'btn btn-primary btn-sm', onclick: makeBills }, '청구서 만들기'), el('button', { class: 'btn btn-ghost btn-sm', onclick: unpaidText }, '미납 안내 문구'),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.csv(`수납_${ymKey}.csv`, [['학생', '반', '청구', '받은 금액', '상태', '납부일', '방법', '메모']].concat(bills.map((b) => [b.name, (b.items || []).map((i) => i.name).join('/'), b.amount, b.paid || 0, b.status === 'paid' ? '완납' : b.status === 'partial' ? '일부' : '미납', b.paidAt ? AC.ymd(b.paidAt) : '', b.method || '', b.memo || '']))) }, 'CSV'))),
      el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['학생', '반', '청구', '상태', '납부', ''].map((h) => el('th', {}, h)))), body)),
      el('div', { class: 'grid g2 sec' },
        el('div', { class: 'card' }, el('h3', {}, '월별 수납액 (최근 6개월)'), AC.barChart(months, { label: '월별 수납액', fmt: AC.won, short: (v) => (v >= 10000 ? Math.round(v / 10000) + '만' : v) })),
        el('div', { class: 'card' }, el('h3', {}, '최근 수납 기록'), log.sort((a, b) => (b.rec || b.at) - (a.rec || a.at)).slice(0, 12).map((r) => el('div', { class: 'list-row' }, el('span', { class: 'grow' }, r.name, el('span', { class: 'faint' }, ` ${r.ym} · ${r.method}`)), el('b', { class: r.amount < 0 ? 'c-neg' : '' }, AC.won(r.amount)), el('span', { class: 'faint' }, AC.fmtDate(r.at)))), !log.length ? el('div', { class: 'empty' }, '아직 수납 기록이 없어요.') : null,
          log.length ? el('button', { class: 'btn btn-ghost btn-sm', style: 'margin-top:8px', onclick: () => AC.csv(`수납기록_전체_${AC.ymd(new Date())}.csv`, [['날짜', '청구월', '학생', '금액', '방법', '메모', '기록한 사람']].concat(log.sort((a, b) => a.at - b.at).map((r) => [AC.ymd(r.at), r.ym, r.name, r.amount, r.method, r.memo || '', r.by || '']))) }, '전체 기록 CSV') : null)),
      el('p', { class: 'faint', style: 'font-size:.84rem;margin-top:10px' }, '온라인 카드 결제(학부모가 직접 결제)는 PAL 결제 연동이 열리면 이 화면에 붙어요. 지금은 받은 학원비를 기록해 수납 데이터를 쌓아요.'));
    draw();
  });

  /* 학생 상세 > 수납 */
  AC.studentPay = async (pane, s) => {
    const [log] = await Promise.all([db().get(F('log'))]);
    const rows = AC.list(log).filter((r) => r.sid === s.id).sort((a, b) => b.at - a.at);
    const cur = AC.ym(); const bill = AC.list(await db().get(F('bills/' + cur))).find((b) => b.sid === s.id);
    const fees = feeOf(s);
    mount(pane, el('div', { class: 'grid g3' }, AC.stat(AC.won(fees.reduce((a, i) => a + i.fee, 0)), '월 수강료 합계'), AC.stat(bill ? (bill.status === 'paid' ? '완납' : bill.status === 'partial' ? '일부 납부' : '미납') : '청구 없음', cur + ' 상태', bill && bill.status === 'paid' ? 'good' : bill ? 'bad' : ''), AC.stat(AC.won(rows.reduce((a, r) => a + (Number(r.amount) || 0), 0)), '누적 수납')),
      bill && bill.status !== 'paid' ? el('div', { class: 'row sec' }, el('button', { class: 'btn btn-primary btn-sm', onclick: async () => { if (await payForm(bill, cur)) AC.render(); } }, `${cur} 납부 기록`)) : null,
      el('div', { class: 'card sec' }, el('h3', {}, '수납 기록'), rows.length ? rows.map((r) => el('div', { class: 'list-row' }, el('span', { class: 'grow' }, r.ym + '월분', el('span', { class: 'faint' }, ' · ' + r.method + (r.memo ? ' · ' + r.memo : ''))), el('b', { class: r.amount < 0 ? 'c-neg' : '' }, AC.won(r.amount)), el('span', { class: 'faint' }, AC.ymd(r.at)))) : el('div', { class: 'empty' }, '수납 기록이 없어요.'),
        el('a', { class: 'btn btn-ghost btn-sm', href: '#/pay', style: 'margin-top:8px' }, '수납 화면으로')));
  };
})(window);

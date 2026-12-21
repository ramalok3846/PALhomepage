// 메일 발송 통계 — 어드민 > 메일에서 보낸 기록(mailLog)과 발송 작업(mailJobs)을 보여줘요.
// 열람·클릭 수는 메일 서비스(Resend 등) 쪽에서 알려줘야 해서 아직 없어요 (보낸 수 · 실패 수 · 대상 수만 보여요).
import { h, n, fmtTime, dayKey, dayLabel, lastDays, lineChart, rankList, stat, page } from './util.js';

const CATS = { notice: '서비스 공지 · 업데이트', event: '이벤트 · 혜택', tips: '새 기능 · 사용 팁' };

export function mailModule(ctx) {
  const { db, rtdb } = ctx;
  const { ref, get, query, limitToLast } = rtdb;

  async function mail(root) {
    const st = ctx.state.mail || (ctx.state.mail = { days: 30 });
    const sel = h('select', { onchange: () => { st.days = Number(sel.value); ctx.rerender(); } }, [7, 14, 30, 60].map((d) => h('option', { value: d, text: `지난 ${d}일`, selected: d === st.days })));
    root.append(page('메일', '어드민 > 메일에서 보낸 메일의 발송 수와 진행 상황이에요. (보내는 곳: 어드민 > 메일)', sel));
    let logs = {}, jobs = {};
    try {
      logs = (await get(query(ref(db, 'mailLog'), limitToLast(500)))).val() || {};
      jobs = (await get(query(ref(db, 'mailJobs'), limitToLast(30)))).val() || {};
    } catch (e) { return root.appendChild(h('div', { class: 'warnbox', text: '메일 기록을 읽을 수 없어요. Firebase 규칙(mailLog · mailJobs 읽기)을 다시 게시했는지 확인해 주세요.' })); }

    const since = Date.now() - st.days * 86400e3;
    const rows = Object.values(logs).filter((r) => r && r.ts >= since).sort((a, b) => b.ts - a.ts);
    const sent = rows.reduce((s, r) => s + (r.sent || 0), 0), failed = rows.reduce((s, r) => s + (r.failed || 0), 0), elig = rows.reduce((s, r) => s + (r.eligible || 0), 0);
    const running = Object.entries(jobs).filter(([, j]) => j && j.status === 'running');

    if (running.length) root.appendChild(h('div', { class: 'warnbox', text: '끝나지 않은 발송이 ' + running.length + '건 있어요: ' + running.map(([, j]) => `${j.subject} (${j.next}/${j.total}명)`).join(', ') + ' — 어드민 > 메일 > "이어 보내기"로 마저 보낼 수 있어요.' }));
    if (!rows.length) root.appendChild(h('div', { class: 'warnbox', text: '이 기간에 보낸 메일이 아직 없어요.' }));

    const keys = lastDays(st.days);
    const perDay = Object.fromEntries(keys.map((k) => [k, 0]));
    rows.forEach((r) => { const k = dayKey(r.ts); if (k in perDay) perDay[k] += r.sent || 0; });
    const byCat = {};
    rows.forEach((r) => { byCat[r.cat] = (byCat[r.cat] || 0) + (r.sent || 0); });

    root.append(
      h('div', { class: 'card', style: 'margin-bottom:16px' },
        h('div', { class: 'stats' }, stat('보낸 메일', n(sent), '명'), stat('발송 건수', n(rows.length), '번'), stat('실패', n(failed), '건', failed ? 'warn' : 'ok'), stat('성공률', elig ? Math.round((sent / elig) * 100) + '%' : '-', '', 'ok')),
        lineChart(keys.map(dayLabel), [{ label: '하루 발송 수', values: keys.map((k) => perDay[k]) }])),
      h('div', { class: 'grid g2' },
        h('section', { class: 'card' }, h('h3', { text: '종류별 보낸 수' }), rankList(Object.keys(CATS).map((c) => ({ name: CATS[c], value: byCat[c] || 0 })), { total: sent })),
        h('section', { class: 'card' }, h('h3', { text: '받는 사람이 빠진 이유 (최근 발송)' }), skipList(jobs))),
      h('section', { class: 'card', style: 'margin-top:16px' }, h('h3', { text: '최근 발송' }),
        rows.length ? h('div', { class: 'scroll-x' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['시각', '종류', '제목', '대상', '보냄', '실패', '보낸 사람'].map((t) => h('th', { text: t })))),
          h('tbody', null, rows.slice(0, 50).map((r) => h('tr', null, h('td', { text: fmtTime(r.ts) }), h('td', { text: CATS[r.cat] || r.cat }), h('td', { text: r.subject || '' }), h('td', { text: n(r.eligible) }), h('td', { text: n(r.sent) }),
            h('td', null, r.failed ? h('span', { class: 'pill bad', text: n(r.failed) }) : '0'), h('td', { text: r.by || '' })))))) : h('p', { class: 'note', text: '기록이 없어요.' })));
  }

  function skipList(jobs) {
    const list = Object.values(jobs).filter((j) => j && j.skipped).sort((a, b) => b.ts - a.ts);
    if (!list.length) return h('p', { class: 'note', text: '아직 기록이 없어요.' });
    const t = { prefOff: '알림을 꺼 둠', noConsent: '수신 동의 없음', minor: '만 14세 미만', unverified: '이메일 미인증', noEmail: '이메일 없음' };
    const sum = {}; list.slice(0, 10).forEach((j) => Object.keys(j.skipped).forEach((k) => { sum[k] = (sum[k] || 0) + (j.skipped[k] || 0); }));
    return rankList(Object.keys(t).map((k) => ({ name: t[k], value: sum[k] || 0 })), { total: Object.values(sum).reduce((a, b) => a + b, 0) || 1 });
  }

  return { mail };
}

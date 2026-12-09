// 광고 노출 화면 — js/pal-ads.js 가 남기는 analytics/ev 기록(app="ad", path="/@ad:이름")을 세어 보여줘요.
import { h, n, dayLabel, lineChart, rankList, stat, page } from './util.js';

const NAMES = [
  { id: 'web-left', t: '웹 사이드 · 왼쪽' },
  { id: 'web-right', t: '웹 사이드 · 오른쪽' },
  { id: 'bbald-full', t: '빨드 AI 전체화면 · 열림' },
  { id: 'bbald-done', t: '빨드 AI 전체화면 · 30초 끝까지 봄' },
];

export function adsModule(ctx, analytics) {
  async function ads(root) {
    const st = ctx.state.ads || (ctx.state.ads = { days: 14 });
    const sel = h('select', { onchange: () => { st.days = Number(sel.value); ctx.rerender(); } }, [7, 14, 28].map((d) => h('option', { value: d, text: `지난 ${d}일`, selected: d === st.days })));
    root.append(page('광고 노출', '웹 사이드 광고와 빨드 AI 전체화면 광고가 실제로 뜬 횟수예요. (광고를 끄거나 켜는 곳은 관리자 > 광고)', sel, h('button', { class: 'btn btn-sm', text: '새로고침', onclick: () => ctx.rerender(true) })));
    let D;
    try { D = await analytics.rawDays(st.days, ctx.force); } catch (e) { return root.appendChild(h('div', { class: 'warnbox', text: /permission/i.test(String(e && e.message)) ? '읽기 권한이 없어요. Firebase 규칙을 콘솔에 게시했는지 확인해 주세요.' : '불러오지 못했어요: ' + (e.message || e) })); }
    const per = D.lists.map((l) => l.filter((e) => e.app === 'ad'));
    const all = per.flat();
    const count = (name, list) => list.filter((e) => e.path === '/@ad:' + name).length;
    const total = (name) => count(name, all);
    const uniq = (name) => new Set(all.filter((e) => e.path === '/@ad:' + name).map((e) => e.sid)).size;
    const web = total('web-left') + total('web-right'), full = total('bbald-full'), done = total('bbald-done');
    if (!all.length) root.appendChild(h('div', { class: 'warnbox', text: '아직 기록이 없어요. AdSense 를 연결(js/pal-ads.js 의 CLIENT)해 광고가 운영 화면에 뜨기 시작하면 쌓여요.' }));
    root.append(
      h('div', { class: 'card', style: 'margin-bottom:16px' },
        h('div', { class: 'stats' }, stat('웹 사이드 노출', n(web), '왼쪽+오른쪽'), stat('빨드 AI 전체화면', n(full), '열린 횟수'), stat('30초 끝까지', n(done), full ? Math.round((done / full) * 100) + '%' : ''), stat('고유 세션', n(new Set(all.map((e) => e.sid)).size))),
        lineChart(D.keys.map(dayLabel), [{ label: '웹 사이드', values: per.map((l) => count('web-left', l) + count('web-right', l)) }, { label: '빨드 AI 전체화면', values: per.map((l) => count('bbald-full', l)) }], { height: 240 })),
      h('div', { class: 'grid g2' },
        h('section', { class: 'card' }, h('h3', { text: '자리별 노출' }), rankList(NAMES.map((x) => ({ name: x.t, value: total(x.id) })))),
        h('section', { class: 'card' }, h('h3', { text: '자리별 고유 세션' }), rankList(NAMES.map((x) => ({ name: x.t, value: uniq(x.id) }))))));
  }
  return { ads };
}

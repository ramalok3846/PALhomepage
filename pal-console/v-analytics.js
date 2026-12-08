// 개요 · Analytics · 실시간 · 앱 연결 화면
import { ico, ICON_NAMES } from './icons.js';
import { h, n, ago, fmtTime, dayKey, dayLabel, lastDays, lineChart, barChart, rankList, stat, page, modal, toast, copy } from './util.js';

const ICON_LABEL = { home: '집', chart: '차트', bolt: '번개', plug: '플러그', users: '사람들', db: '데이터', flame: '불꽃', folder: '폴더', key: '열쇠', log: '문서', gear: '톱니', box: '상자', monitor: '모니터', pen: '연필', palette: '팔레트', timer: '타이머', utensils: '식사', puzzle: '퍼즐', bot: '로봇', receipt: '영수증' };
// 기본 앱 목록 (config/site.json 의 서비스 폴더와 같아요). 콘솔 > 앱 연결에서 더 추가할 수 있어요 (consoleApps).
export const DEFAULT_APPS = [
  { id: 'home', name: 'PAL 홈페이지', path: '/', icon: 'home' },
  { id: 'pal_monitor', name: 'PAL 모니터', path: '/pal_monitor', icon: 'monitor' },
  { id: 'pal_browser', name: 'PAL 브라우저', path: '/pal_browser', icon: 'box' },
  { id: 'poland-quiz', name: '폴란드 퀴즈', path: '/poland-quiz', icon: 'pen' },
  { id: 'pal-canva', name: 'PAL 캔바', path: '/pal-canva', icon: 'palette' },
  { id: 'doraksil', name: '도락실', path: '/doraksil', icon: 'timer' },
  { id: 'birye-sikdang', name: '비례식당', path: '/birye-sikdang', icon: 'utensils' },
  { id: 'palmath', name: 'PALMath', path: '/palmath', icon: 'chart' },
  { id: 'jjedu-ms-canva', name: '쩨듀 MS 캔바', path: '/jjedu-ms-canva', icon: 'puzzle' },
  { id: 'bbald_ai', name: '빨드 AI', path: '/bbald_ai', icon: 'bot', external: true },
  { id: 'putreceipt', name: '푸트리시트', path: '/putreceipt', icon: 'receipt', external: true },
];

export function analyticsModule(ctx) {
  const { db, rtdb, token } = ctx;
  const { ref, get, query, orderByChild, startAt, limitToLast } = rtdb;
  const cache = new Map(); // 날짜 → { at, list }

  // 하루치 이벤트 (최대 6000건 — 이보다 많아지면 서버 집계로 옮기세요)
  async function loadDay(k, force) {
    const c = cache.get(k);
    const today = k === dayKey(Date.now());
    if (c && !force && Date.now() - c.at < (today ? 30e3 : 10 * 60e3)) return c.list;
    let list = [];
    try {
      const s = await get(query(ref(db, 'analytics/ev/' + k), orderByChild('t'), limitToLast(6000)));
      s.forEach((x) => { list.push(x.val()); });
    } catch (e) { if (/permission/i.test(String(e && e.message))) throw e; }
    cache.set(k, { at: Date.now(), list });
    return list;
  }
  async function load(days, force) {
    const keys = lastDays(days);
    const lists = await Promise.all(keys.map((k) => loadDay(k, force)));
    return { keys, lists };
  }
  const uniq = (arr, f) => new Set(arr.map(f)).size;

  function summarize({ keys, lists }, appFilter) {
    const filt = lists.map((l) => l.filter((e) => e.app !== 'ad' && (!appFilter || e.app === appFilter))); // 광고 노출 기록(app=ad)은 접속 통계에서 빼요 (콘솔 > 광고에서 봐요)
    const all = filt.flat();
    const by = (f) => { const m = new Map(); all.forEach((e) => { const k = f(e) || '(직접 입력·알 수 없음)'; m.set(k, (m.get(k) || 0) + 1); }); return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value); };
    const hours = new Array(24).fill(0); all.forEach((e) => { hours[new Date(e.t + 9 * 3600e3).getUTCHours()]++; });
    return {
      views: filt.map((l) => l.length), visitors: filt.map((l) => uniq(l, (e) => e.sid)),
      all, total: all.length, uniq: uniq(all, (e) => e.sid), loggedIn: uniq(all.filter((e) => e.uid), (e) => e.uid),
      apps: by((e) => e.app), paths: by((e) => e.app + '  ' + e.path).filter((r) => !/\s\/@/.test(r.name)), events: by((e) => e.path).filter((r) => r.name.startsWith('/@')),
      refs: by((e) => e.ref), devs: by((e) => e.dev), langs: by((e) => e.lang), hours, keys,
    };
  }

  const permErr = (e) => h('div', { class: 'warnbox', text: /permission/i.test(String(e && e.message)) ? '읽기 권한이 없어요. 수정한 Firebase 규칙(database.rules.all.json)을 콘솔에 다시 게시했는지 확인해 주세요.' : '불러오지 못했어요: ' + (e.message || e) });
  const noData = () => h('div', { class: 'warnbox' }, '아직 쌓인 접속 기록이 없어요. 서비스 페이지에 ', h('code', { text: '<script src="/js/pal-analytics.js" defer></script>' }), ' 가 들어가 있어야 기록돼요. (앱 연결 화면에서 확인)');

  // ============ 개요 ============
  async function overview(root, apps) {
    root.append(page('프로젝트 개요', 'PAL 전체 서비스의 최근 28일 접속 현황이에요.', h('button', { class: 'btn btn-sm', text: '새로고침', onclick: () => ctx.rerender(true) })));
    const body = h('div', { class: 'grid' }); root.appendChild(body);
    let S, rt;
    try { S = summarize(await load(28, ctx.force)); } catch (e) { return body.replaceWith(permErr(e)); }
    const today = S.views[S.views.length - 1], yest = S.views[S.views.length - 2] || 0;
    const w7 = S.visitors.slice(-7).reduce((a, b) => a + b, 0);
    const live = new Set(S.all.filter((e) => Date.now() - e.t < 30 * 60e3).map((e) => e.sid)).size;
    body.append(
      h('section', { class: 'card', style: 'grid-column:1/-1' }, h('h3', { text: 'Firebase 개요 · PAL' }),
        h('div', { class: 'stats' }, stat('지난 30분 활성 방문자', live, '', live ? 'ok' : ''), stat('오늘 조회', n(today), yest ? `어제 ${n(yest)}` : ''), stat('최근 7일 방문(일별 합)', n(w7)), stat('28일 조회', n(S.total)), stat('28일 방문(세션)', n(S.uniq)), stat('로그인 회원', n(S.loggedIn), '28일 접속')),
        S.total ? lineChart(S.keys.map(dayLabel), [{ label: '조회수', values: S.views }, { label: '방문자(세션)', values: S.visitors }]) : noData()),
      h('section', { class: 'card' }, h('h3', { text: '앱별 조회 (28일)' }), rankList(S.apps.map((a) => ({ name: (apps.find((x) => x.id === a.name) || {}).name || a.name, value: a.value })))),
      h('section', { class: 'card' }, h('h3', { text: '인기 화면 (28일)' }), rankList(S.paths.slice(0, 8))),
      h('section', { class: 'card' }, h('h3', { text: '기기' }), rankList(S.devs)),
      h('section', { class: 'card' }, h('h3', { text: '시간대별 조회 (한국 시간)' }), barChart([...Array(24).keys()].map((i) => i + '시'), S.hours)));
  }

  // ============ Analytics ============
  async function analytics(root, apps) {
    const st = ctx.state.analytics || (ctx.state.analytics = { days: 14, app: '' });
    const sel = h('select', { onchange: () => { st.days = Number(sel.value); ctx.rerender(); } }, [7, 14, 28].map((d) => h('option', { value: d, text: `지난 ${d}일`, selected: d === st.days })));
    const asel = h('select', { onchange: () => { st.app = asel.value; ctx.rerender(); } }, h('option', { value: '', text: '모든 앱' }), apps.map((a) => h('option', { value: a.id, text: a.name, selected: a.id === st.app })));
    root.append(page('Analytics', '서비스를 이용한 사람들의 추이예요. 이름·이메일·IP 같은 개인정보는 기록하지 않아요.', sel, asel, h('button', { class: 'btn btn-sm', text: '새로고침', onclick: () => ctx.rerender(true) })));
    let S; try { S = summarize(await load(st.days, ctx.force), st.app); } catch (e) { return root.appendChild(permErr(e)); }
    if (!S.total) root.appendChild(noData());
    const first = S.visitors.reduce((a, b) => a + b, 0);
    root.append(
      h('div', { class: 'card', style: 'margin-bottom:16px' }, h('div', { class: 'stats' }, stat('조회수', n(S.total)), stat('방문자(일별 합)', n(first)), stat('고유 세션', n(S.uniq)), stat('로그인 회원', n(S.loggedIn)), stat('일평균 조회', n(Math.round(S.total / st.days)))), lineChart(S.keys.map(dayLabel), [{ label: '조회수', values: S.views }, { label: '방문자', values: S.visitors }], { height: 240 })),
      h('div', { class: 'grid g2' },
        h('section', { class: 'card' }, h('h3', { text: '앱별' }), rankList(S.apps.map((a) => ({ name: (apps.find((x) => x.id === a.name) || {}).name || a.name, value: a.value })))),
        h('section', { class: 'card' }, h('h3', { text: '페이지 · 화면' }), rankList(S.paths.slice(0, 12))),
        h('section', { class: 'card' }, h('h3', { text: '유입 경로 (도메인)' }), rankList(S.refs.slice(0, 10))),
        h('section', { class: 'card' }, h('h3', { text: '앱 안 행동 (PalAnalytics.event)' }), rankList(S.events.slice(0, 10), { empty: '아직 없어요. 앱에서 PalAnalytics.event("퀴즈시작") 처럼 부르면 여기 나와요.' })),
        h('section', { class: 'card' }, h('h3', { text: '기기' }), rankList(S.devs)),
        h('section', { class: 'card' }, h('h3', { text: '언어' }), rankList(S.langs.slice(0, 8))),
        h('section', { class: 'card', style: 'grid-column:1/-1' }, h('h3', { text: '시간대별 (한국 시간)' }), barChart([...Array(24).keys()].map((i) => i + '시'), S.hours))));
  }

  // ============ 실시간 ============
  let rtTimer = null;
  async function realtime(root, apps) {
    root.append(page('실시간', '지난 30분 동안의 접속이에요. 15초마다 자동으로 갱신돼요.'));
    const box = h('div'); root.appendChild(box);
    const draw = async () => {
      let list; try { const k = dayKey(Date.now()); list = (await loadDay(k, true)).slice(); if (new Date(Date.now() + 9 * 3600e3).getUTCHours() === 0) list = list.concat(await loadDay(dayKey(Date.now() - 86400e3), true)); } catch (e) { box.replaceChildren(permErr(e)); return; }
      const now = Date.now(), recent = list.filter((e) => now - e.t < 30 * 60e3).sort((a, b) => b.t - a.t);
      const mins = new Array(30).fill(0); recent.forEach((e) => { mins[29 - Math.min(29, Math.floor((now - e.t) / 60e3))]++; });
      const live = new Set(recent.map((e) => e.sid)).size, last5 = new Set(recent.filter((e) => now - e.t < 5 * 60e3).map((e) => e.sid)).size;
      const byApp = new Map(); recent.forEach((e) => byApp.set(e.app, (byApp.get(e.app) || 0) + 1));
      box.replaceChildren(
        h('div', { class: 'grid g2' },
          h('section', { class: 'card' }, h('h3', { text: '지금 이용 중' }), h('div', { class: 'stats' }, stat('30분 활성', live, '', live ? 'ok' : ''), stat('5분 활성', last5), stat('30분 조회', recent.length)), barChart([...Array(30).keys()].map((i) => (i === 29 ? '지금' : `-${29 - i}분`)), mins, { color: 'var(--c2)' })),
          h('section', { class: 'card' }, h('h3', { text: '앱별' }), rankList([...byApp].map(([id, value]) => ({ name: (apps.find((x) => x.id === id) || {}).name || id, value })).sort((a, b) => b.value - a.value)))),
        h('section', { class: 'card', style: 'margin-top:16px' }, h('h3', { text: '최근 이동' }), recent.length ? h('div', { class: 'scroll-x' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['시간', '앱', '화면', '기기', '유입', '회원'].map((x) => h('th', { text: x })))), h('tbody', null, recent.slice(0, 40).map((e) => h('tr', null, h('td', { text: ago(e.t) }), h('td', { text: (apps.find((x) => x.id === e.app) || {}).name || e.app }), h('td', { class: 'mono', text: e.path }), h('td', { text: e.dev || '' }), h('td', { text: e.ref || '-' }), h('td', { text: e.uid ? '로그인' : '-' })))))) : h('p', { class: 'empty', text: '최근 30분 동안 접속이 없어요.' })));
    };
    await draw();
    clearInterval(rtTimer); rtTimer = setInterval(() => { if (!document.body.contains(box)) return clearInterval(rtTimer); draw(); }, 15000);
  }

  // ============ 앱 연결 ============
  async function appsView(root, apps) {
    root.append(page('앱 연결', 'PAL 서비스(앱)를 콘솔에 연결해요. 접속 기록 스크립트가 들어간 앱만 통계가 쌓여요.', h('button', { class: 'btn btn-primary btn-sm', text: '+ 앱 추가', onclick: () => addApp() })));
    let S = null; try { S = summarize(await load(7, ctx.force)); } catch (e) { /* 표시만 비움 */ }
    const grid = h('div', { class: 'grid' }); root.appendChild(grid);
    apps.forEach((a) => {
      const v = S ? (S.apps.find((x) => x.name === a.id) || { value: 0 }).value : null;
      const last = S ? S.all.filter((e) => e.app === a.id).reduce((m, e) => Math.max(m, e.t), 0) : 0;
      grid.appendChild(h('section', { class: 'card' },
        h('h3', null, h('span', { class: 'app-ic' }, ico(a.icon)), h('span', { text: a.name }), h('span', { class: 'grow' }), h('span', { class: 'pill ' + (v ? 'ok' : 'warn'), text: v ? '연결됨' : '기록 없음' })),
        h('p', { class: 'note' }, h('code', { text: a.id }), ' · ', h('a', { href: a.path, target: '_blank', rel: 'noopener', text: a.path }), a.external ? ' · 외부 서비스' : ''),
        h('div', { class: 'stats' }, stat('7일 조회', v == null ? '-' : n(v)), stat('마지막 기록', last ? ago(last) : '-')),
        a.custom ? h('div', { style: 'margin-top:10px' }, h('button', { class: 'btn btn-sm', text: '연결 해제', onclick: async () => { await ctx.rtdb.remove(ref(db, 'consoleApps/' + a.id)); ctx.audit('console.app.remove', a.id); toast('해제했어요'); ctx.rerender(); } })) : null));
    });
    const snip = '<script src="/js/pal-analytics.js" defer></script>';
    root.appendChild(h('section', { class: 'card', style: 'margin-top:16px' }, h('h3', { text: '새 앱을 연결하는 방법' }),
      h('p', { class: 'note', text: '① 앱 폴더의 index.html 의 </head> 앞에 아래 한 줄을 넣어요. ② 여기서 "+ 앱 추가"로 이름·주소를 등록해요. 외부 서비스(프록시)는 해당 서비스 코드에 같은 한 줄을 넣거나 PalAnalytics 를 직접 호출해요.' }),
      h('div', { class: 'keybox', text: snip }), h('div', { style: 'margin-top:8px' }, h('button', { class: 'btn btn-sm', text: '복사', onclick: () => copy(snip) })),
      h('p', { class: 'note', style: 'margin-top:12px', text: '앱 안의 중요한 행동은 PalAnalytics.event("행동이름") 으로 남길 수 있어요. 서비스 폴더 이름이 앱 ID 가 돼요 (예: /doraksil → doraksil).' })));
  }
  function addApp() {
    const id = h('input', { type: 'text', placeholder: '예: my-app (영문·숫자·-·_)' }), name = h('input', { type: 'text', placeholder: '표시 이름' }), path = h('input', { type: 'text', placeholder: '/my-app' }), icon = h('select', null, ...ICON_NAMES.map((n) => h('option', { value: n, text: ICON_LABEL[n] || n })));
    const body = h('div', { style: 'display:grid;gap:10px' }, h('label', { class: 'fld' }, '앱 ID', id), h('label', { class: 'fld' }, '이름', name), h('label', { class: 'fld' }, '주소', path), h('label', { class: 'fld' }, '아이콘', icon));
    modal({ title: '앱 추가', body, actions: [{ text: '취소' }, { text: '추가', primary: true, onclick: async (close) => {
      const i = id.value.trim(); if (!/^[a-z0-9_-]{2,40}$/.test(i)) return toast('앱 ID 는 영문 소문자·숫자·-·_ 2~40자예요', 'err');
      if (!name.value.trim()) return toast('이름을 입력해 주세요', 'err');
      try { await ctx.rtdb.set(ref(db, 'consoleApps/' + i), { name: name.value.trim().slice(0, 40), path: path.value.trim().slice(0, 100) || '/' + i, icon: ICON_NAMES.includes(icon.value) ? icon.value : 'box', addedAt: Date.now() }); ctx.audit('console.app.add', i); close(); toast('추가했어요'); ctx.rerender(); } catch (e) { toast(e.message, 'err'); }
    } }] });
  }

  return { overview, analytics, realtime, apps: appsView, summarizeAll: async (days) => summarize(await load(days)), rawDays: (days, force) => load(days, force) };
}

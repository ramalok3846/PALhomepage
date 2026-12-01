// PurpleTalk 관리자 — PAL 관리자(admins/{uid})만. 로그인은 PAL SSO 팝업.
// 대화 내용 열람 범위: 팀 채널 · 오픈채팅(안전 점검용). 1:1 · 그룹채팅은 읽지 않고, 신고된 내용(스냅샷)만 봐요.
import { h, $, icon, avatar, roomIcon, mount, toast, dialog, confirmBox, fmtAgo, fmtTime, num, norm } from './ui.js';
import { DEFAULT_BADWORDS } from './env.js';
import { R, TS, get, set, update, remove, newKey, query, limitToLast, orderByChild, startAt, endAt, equalTo, limitToFirst, token, restUrl, shallowKeys, currentUser, login, isPalAdmin, logout } from './db.js';
import { detect } from './mod.js';
import { isPurpleTalkPlan } from './plan.js';

const app = $('#app'); let me = null, tab = 'overview'; const cache = {};
const ago = (t) => (t ? fmtAgo(t) : '-');
const audit = (act, target, extra) => set(R('audit/' + newKey('audit')), Object.assign({ by: me.uid, act, target: String(target || '').slice(0, 120), ts: TS() }, extra ? { note: String(extra).slice(0, 200) } : {})).catch(() => {});
const safe = async (p, d) => { try { return await p; } catch (e) { return d; } };
const val = async (path) => (await get(R(path))).val();
const shallow = async (path) => (await shallowKeys(path)) || [];
async function userMap(uids) { const out = {}; await Promise.all(uids.map(async (u) => { if (cache[u]) { out[u] = cache[u]; return; } const v = await safe(val('users/' + u), null); cache[u] = v || { name: '(알 수 없음)' }; out[u] = cache[u]; })); return out; }

async function boot() {
  const u = await currentUser();
  if (!u) return gate('PAL 관리자 계정으로 로그인해 주세요.', true);
  if (!(await isPalAdmin(u.uid))) return gate('관리자 권한이 없는 계정이에요. (PAL 관리자에서 권한을 받아야 해요)', false);
  me = u; draw();
}
function gate(msg, canLogin) {
  mount(app, h('div', { class: 'gate' }, h('img', { src: '/purpletalk/img/icon.svg', alt: '', width: 64, height: 64 }), h('h1', { text: 'PurpleTalk 관리' }), h('p', { class: 'muted', text: msg }),
    canLogin ? h('button', { type: 'button', class: 'btn pri lg', onclick: async () => { const r = await login(location.href); if (r && r.user) location.reload(); } }, 'PAL 로그인') : h('button', { type: 'button', class: 'btn', onclick: async () => { await logout(); location.reload(); } }, '다른 계정으로 로그인')));
}
const TABS = [['overview', 'grid', '개요'], ['reports', 'flag', '신고함'], ['users', 'users', '사용자'], ['grants', 'star', '멤버십'], ['spaces', 'hash', '팀 공간'], ['groups', 'chat', '그룹채팅'], ['open', 'globe', '오픈채팅'], ['scan', 'shield', '메시지 점검'], ['cleanup', 'refresh', '데이터 정리'], ['site', 'settings', '공지 · 설정'], ['audit', 'list', '감사 로그']];
let newReports = 0;
function draw() {
  const side = h('aside', { class: 'adm-side' }, h('div', { class: 'adm-brand' }, h('img', { src: '/purpletalk/img/icon.svg', alt: '', width: 34, height: 34 }), h('div', null, 'PurpleTalk', h('small', { text: '관리자' }))),
    ...TABS.map(([k, ic, t]) => h('button', { type: 'button', class: 'adm-nav' + (tab === k ? ' on' : ''), onclick: () => { tab = k; draw(); } }, icon(ic, 18), t, k === 'reports' && newReports ? h('span', { class: 'cnt', text: newReports }) : null)),
    h('div', { class: 'grow' }), h('a', { class: 'adm-nav', href: '/console' }, icon('coin', 18), 'PAL 콘솔·분석'), h('a', { class: 'adm-nav', href: '/purpletalk/app/' }, icon('chat', 18), '앱 열기'));
  const main = h('main', { class: 'adm-main' }, h('div', { class: 'stat', style: { visibility: 'hidden', height: 0, padding: 0, border: 0 } })); app.replaceChildren(h('div', { class: 'adm-wrap' }, side, main));
  ({ overview, reports, users, grants, spaces, groups, open, scan, cleanup, site, audit: auditLog }[tab])(main);
}
const head = (t, s) => [h('h1', { text: t }), h('p', { class: 'sub', text: s || '' })];

// ---------- 개요 ----------
async function overview(el) {
  el.replaceChildren(...head('개요', '지금 PurpleTalk 의 상태예요.'), h('div', { class: 'stats', id: 'st' }, h('div', { class: 'empty-s', text: '집계 중…' })));
  const [users, spaces, groups, opens, reports, bans] = await Promise.all([shallow('users'), shallow('spaces'), shallow('groups'), shallow('open'), safe(get(query(R('reports'), orderByChild('st'), equalTo('new'))), null), shallow('bans')]);
  const online = await safe(get(query(R('users'), orderByChild('online'), equalTo(true))), null);
  newReports = reports ? Object.keys(reports.val() || {}).length : 0;
  const st = (n, l) => h('div', { class: 'stat' }, h('b', { text: num(n) }), h('span', { text: l }));
  $('#st', el).replaceChildren(st(users.length, '가입한 사용자'), st(online ? Object.keys(online.val() || {}).length : 0, '지금 접속 중'), st(spaces.length, '팀 공간'), st(groups.length, '그룹채팅'), st(opens.length, '오픈채팅방'), st(newReports, '처리할 신고'), st(bans.length, '이용 제한 중'));
  el.append(h('div', { class: 'card' }, h('h2', { text: 'PAL 콘솔 · 애널리틱스 연결' }), h('p', { class: 'muted', text: '접속·행동 기록은 PAL 공용 분석(pal-analytics)에 앱 이름 purpletalk 로 쌓여요. 콘솔 → Analytics 에서 앱별·화면별·이벤트를 볼 수 있고, 콘솔 → 앱 연결에서 「PurpleTalk」(주소 /purpletalk/)을 한 번 등록하면 연결 상태가 표시돼요.' }),
    h('p', { class: 'muted small', text: '주요 이벤트: pt-open · pt-send-dm/ch/gr/open · pt-call-voice/video-dm/gr/ch · pt-space-create · pt-group-create · pt-open-create · pt-cta-*' }), h('div', { class: 'links' }, h('a', { class: 'btn pri', href: '/console' }, 'PAL 콘솔 열기'), h('a', { class: 'btn', href: '/billing' }, '요금제 관리'))));
  const sp = await safe(get(R('site/pub')), null); const pub = (sp && sp.val()) || {};
  if (pub.maintenance && pub.maintenance.on) el.prepend(h('div', { class: 'banner' }, icon('info', 16), ' 점검 모드가 켜져 있어요. 관리자 외에는 앱에 들어올 수 없어요.'));
}

// ---------- 신고함 ----------
async function reports(el) {
  el.replaceChildren(...head('신고함', '사용자가 신고한 메시지·사용자예요. 1:1 대화는 신고된 내용만 보여요.'));
  const box = h('div', null, h('div', { class: 'empty-s', text: '불러오는 중…' })); el.append(box);
  const snap = await safe(get(query(R('reports'), orderByChild('ts'), limitToLast(100))), null); const list = []; snap && snap.forEach((c) => { list.push(Object.assign({ id: c.key }, c.val())); }); list.reverse();
  newReports = list.filter((r) => r.st === 'new').length;
  const KIND = { channel: '팀/그룹', open: '오픈채팅', dm: '1:1', user: '사용자' };
  box.replaceChildren(...(list.length ? list.map((r) => h('div', { class: 'rep' + (r.st === 'done' ? ' done' : '') },
    h('div', { class: 'row-end', style: { justifyContent: 'space-between' } }, h('div', null, h('span', { class: 'pill', text: KIND[r.kind] || r.kind }), ' ', h('b', { text: (r.byName || '익명') + ' → ' + (r.n || '') }), ' ', h('small', { class: 'muted', text: ago(r.ts) })), h('span', { class: 'pill ' + (r.st === 'done' ? '' : 'bad'), text: r.st === 'done' ? '처리됨' : '새 신고' })),
    h('div', { class: 'q', text: r.text || '(내용 없음)' }), h('div', { class: 'muted small', text: '사유: ' + (r.why || '') + (r.note ? ' · 메모: ' + r.note : '') }),
    h('div', { class: 'row-end' },
      r.mid && r.ref ? h('button', { type: 'button', class: 'btn sm danger', onclick: async () => { if (!(await confirmBox('신고된 메시지를 삭제할까요?', '', '삭제', true))) return; try { await remove(R(r.ref + '/' + r.mid)); await audit('report-delete-msg', r.ref + '/' + r.mid); toast('삭제했어요.'); } catch (_) { toast('삭제하지 못했어요.', 'err'); } } }, '메시지 삭제') : null,
      r.u ? h('button', { type: 'button', class: 'btn sm', onclick: () => banDialog(r.u, r.n).then((ok) => ok && toast('이용을 제한했어요.')) }, '사용자 정지') : null,
      r.st !== 'done' ? h('button', { type: 'button', class: 'btn sm pri', onclick: async () => { const memo = h('input', { class: 'inp', placeholder: '처리 메모 (선택)' }); if (!(await dialog({ title: '처리 완료로 표시', body: memo, ok: '완료' }))) return; await update(R('reports/' + r.id), { st: 'done', note: memo.value.slice(0, 280) }); await audit('report-done', r.id); reports(el); } }, '처리 완료') : null))) : [h('div', { class: 'empty-s', text: '신고가 없어요' })]));
}

// ---------- 사용자 ----------
async function banDialog(uid, name) {
  const why = h('input', { class: 'inp', placeholder: '사유 (본인에게 보여요)', maxlength: 200 }), days = h('select', { class: 'inp' }, [[0, '무기한'], [1, '1일'], [7, '7일'], [30, '30일']].map(([v, t]) => h('option', { value: v, text: t })));
  if (!(await dialog({ title: (name || '사용자') + ' 이용 제한', body: h('div', { class: 'stack' }, why, days), ok: '제한하기', danger: true, validate: () => (why.value.trim().length < 2 ? '사유를 적어 주세요.' : '') }))) return false;
  const until = Number(days.value) ? Date.now() + Number(days.value) * 864e5 : 0;
  await set(R('bans/' + uid), Object.assign({ ts: TS(), reason: why.value.trim().slice(0, 200), by: me.uid }, until ? { until } : {})); await audit('ban', uid, why.value); return true;
}
async function users(el) {
  const q = h('input', { class: 'inp', type: 'search', placeholder: '이름으로 검색 (앞부분)', 'aria-label': '이름 검색' }), out = h('div', null);
  el.replaceChildren(...head('사용자', '이름 앞부분으로 찾고, 이용 제한(정지)을 관리해요.'), h('div', { class: 'toolbar' }, q, h('button', { type: 'button', class: 'btn', onclick: () => find() }, '검색'), h('button', { type: 'button', class: 'btn', onclick: () => showBans() }, '이용 제한 목록'), h('button', { type: 'button', class: 'btn', onclick: () => showOnline() }, '접속 중')), out);
  const render = (list) => out.replaceChildren(list.length ? h('div', { class: 'tw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['사용자', '상태', '요금제', '가입', ''].map((t) => h('th', { text: t })))), h('tbody', null, list.map((u) => h('tr', null,
    h('td', null, h('div', { class: 'nm' }, avatar(u, 36), h('div', null, h('b', { text: u.name }), h('div', { class: 'muted small', text: u.uid.slice(0, 10) + '…' })))), h('td', { text: u.online ? '접속 중' : '마지막 ' + ago(u.last) }), h('td', { text: u.plus ? '유료' : '무료' }), h('td', { text: ago(u.ts) }),
    h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn sm', onclick: () => banDialog(u.uid, u.name).then((ok) => ok && (toast('이용을 제한했어요.'), find())) }, '정지'),
      h('button', { type: 'button', class: 'btn sm', onclick: () => resetProfile(u) }, '프로필 초기화'))))))) : h('div', { class: 'empty-s', text: '결과가 없어요' }));
  async function find() { const k = norm(q.value); if (!k) return; const s = await get(query(R('users'), orderByChild('nameKey'), startAt(k), endAt(k + ''), limitToFirst(50))); const l = []; s.forEach((c) => { l.push(Object.assign({ uid: c.key }, c.val())); }); render(l); }
  async function showOnline() { const s = await get(query(R('users'), orderByChild('online'), equalTo(true))); const l = []; s.forEach((c) => { l.push(Object.assign({ uid: c.key }, c.val())); }); render(l); }
  async function showBans() {
    const b = (await safe(val('bans'), null)) || {}, ids = Object.keys(b), m = await userMap(ids);
    out.replaceChildren(ids.length ? h('div', { class: 'tw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['사용자', '사유', '기간', ''].map((t) => h('th', { text: t })))), h('tbody', null, ids.map((id) => h('tr', null, h('td', { text: (m[id] && m[id].name) || id }), h('td', { text: b[id].reason || '' }), h('td', { text: b[id].until ? new Date(b[id].until).toLocaleDateString('ko-KR') + '까지' : '무기한' }),
      h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn sm', onclick: async () => { await remove(R('bans/' + id)); await audit('unban', id); showBans(); } }, '해제'))))))) : h('div', { class: 'empty-s', text: '이용 제한 중인 사용자가 없어요' }));
  }
  async function resetProfile(u) { if (!(await confirmBox(u.name + '님의 프로필을 초기화할까요?', '사진·소개·상태 메시지가 지워져요.', '초기화', true))) return; try { await update(R('users/' + u.uid), { photo: '', bio: '', status: '' }); await audit('reset-profile', u.uid); toast('초기화했어요. (본인만 수정할 수 있어 본인 접속 때 되돌릴 수 있어요)'); } catch (_) { toast('초기화하지 못했어요. 사용자 본인만 프로필을 바꿀 수 있어요. 정지를 이용해 주세요.', 'err'); } }
}


// ---------- 멤버십 부여 ----------
const copy = (t) => { try { navigator.clipboard.writeText(t); toast('UID 를 복사했어요.'); } catch (_) { window.prompt('UID', t); } };
async function grants(el) {
  el.replaceChildren(...head('멤버십', '사람을 직접 골라 PurpleTalk 멤버십(유료 요금제와 같은 한도·노랑 테마·별 배지)을 부여해요. UID 와 계정 이름이 함께 보여요.'), h('div', { class: 'empty-s', text: '불러오는 중…' }));
  const [gs, pl] = await Promise.all([safe(val('grants'), null), safe(fetch(restUrl('plans')).then((r) => r.json()), {})]);
  const granted = gs || {}, gIds = Object.keys(granted), names = await userMap(gIds);
  const plans = pl && !pl.error ? pl : {}, okPlans = Object.keys(plans).filter((k) => plans[k] && isPurpleTalkPlan(plans[k])), noPlans = Object.keys(plans).filter((k) => plans[k] && !isPurpleTalkPlan(plans[k]));
  const picked = new Map(); // uid → 이름
  const q = h('input', { class: 'inp', type: 'search', placeholder: '이름으로 찾기 (앞부분)', 'aria-label': '이름 검색' }), uidIn = h('input', { class: 'inp', placeholder: 'UID 직접 입력', 'aria-label': 'UID 직접 입력' });
  const found = h('div', { class: 'tw' }), basket = h('div', { class: 'chips' }), list = h('div', { class: 'tw' });
  const note = h('input', { class: 'inp', maxlength: 80, placeholder: '메모 (선택)', 'aria-label': '메모' }), dur = h('select', { class: 'inp', 'aria-label': '기간' }, [[0, '기간 없음(해제할 때까지)'], [30, '30일'], [90, '90일'], [180, '180일'], [365, '1년']].map(([v, t]) => h('option', { value: v, text: t })));
  const go = h('button', { type: 'button', class: 'btn pri', disabled: true }, '선택한 사람에게 멤버십 부여');
  const paintBasket = () => { basket.replaceChildren(...Array.from(picked, ([uid, n]) => h('button', { type: 'button', class: 'chip', onclick: () => { picked.delete(uid); paintBasket(); } }, n + ' · ' + uid.slice(0, 8) + '…', ' ', icon('x', 12)))); go.disabled = !picked.size; go.textContent = picked.size ? `선택한 ${picked.size}명에게 멤버십 부여` : '선택한 사람에게 멤버십 부여'; };
  const row = (u) => h('tr', null, h('td', null, h('button', { type: 'button', class: 'btn sm' + (picked.has(u.uid) ? ' pri' : ''), onclick: (e) => { picked.has(u.uid) ? picked.delete(u.uid) : picked.set(u.uid, u.name || '(이름 없음)'); e.currentTarget.classList.toggle('pri', picked.has(u.uid)); paintBasket(); } }, '선택')),
    h('td', null, h('div', { class: 'nm' }, avatar(u, 32), h('b', { text: u.name || '(이름 없음)' }))), h('td', null, h('code', { class: 'uid', text: u.uid }), ' ', h('button', { type: 'button', class: 'btn sm', onclick: () => copy(u.uid) }, '복사')), h('td', { text: granted[u.uid] ? '부여됨' : (u.plus ? '유료' : '무료') }));
  const showFound = (arr) => found.replaceChildren(arr.length ? h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['', '계정 이름', 'UID', '현재'].map((t) => h('th', { text: t })))), h('tbody', null, arr.map(row))) : h('div', { class: 'empty-s', text: '결과가 없어요' }));
  const search = async () => { const k = norm(q.value); if (!k) return; const s2 = await get(query(R('users'), orderByChild('nameKey'), startAt(k), endAt(k + ''), limitToFirst(40))); const arr = []; s2.forEach((c) => { arr.push(Object.assign({ uid: c.key }, c.val())); }); showFound(arr); };
  const byUid = async () => { const uid = uidIn.value.trim(); if (!/^[A-Za-z0-9_-]{6,128}$/.test(uid)) { toast('UID 형식이 올바르지 않아요.', 'err'); return; } const u = await safe(val('users/' + uid), null); showFound([Object.assign({ uid, name: u ? u.name : '(PurpleTalk 프로필 없음)' }, u || {})]); };
  go.addEventListener('click', async () => {
    const until = Number(dur.value) ? Date.now() + Number(dur.value) * 864e5 : 0;
    if (!(await confirmBox(picked.size + '명에게 멤버십을 부여할까요?', Array.from(picked, ([uid, n]) => n + ' (' + uid + ')').slice(0, 8).join('\n') + (picked.size > 8 ? '\n…' : ''), '부여'))) return;
    go.disabled = true; let okN = 0;
    for (const [uid, n] of picked) { try { await set(R('grants/' + uid), Object.assign({ ts: TS(), by: me.uid, n: String(n).slice(0, 30) }, note.value.trim() ? { note: note.value.trim().slice(0, 80) } : {}, until ? { until } : {})); await audit('grant-membership', uid, n); okN++; } catch (_) {} }
    toast(okN + '명에게 부여했어요.'); grants(el);
  });
  const paintGranted = () => list.replaceChildren(gIds.length ? h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['계정 이름', 'UID', '부여일', '기간', '메모', ''].map((t) => h('th', { text: t })))), h('tbody', null, gIds.map((uid) => { const g = granted[uid], nm = (names[uid] && names[uid].name) || g.n || '(알 수 없음)';
    return h('tr', null, h('td', null, h('b', { text: nm }), g.n && g.n !== nm ? h('div', { class: 'muted small', text: '부여 당시 ' + g.n }) : null), h('td', null, h('code', { class: 'uid', text: uid }), ' ', h('button', { type: 'button', class: 'btn sm', onclick: () => copy(uid) }, '복사')), h('td', { text: ago(g.ts) }), h('td', { text: g.until ? new Date(g.until).toLocaleDateString('ko-KR') + '까지' + (g.until < Date.now() ? ' (만료)' : '') : '무기한' }), h('td', { text: g.note || '' }),
      h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn sm danger', onclick: async () => { if (!(await confirmBox(nm + ' 님의 멤버십을 해제할까요?', 'UID: ' + uid, '해제', true))) return; await remove(R('grants/' + uid)); await audit('revoke-membership', uid, nm); toast('해제했어요.'); grants(el); } }, '해제'))); }))) : h('div', { class: 'empty-s', text: '직접 부여한 멤버십이 없어요' }));
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); }); uidIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') byUid(); });
  paintGranted(); paintBasket();
  el.replaceChildren(...head('멤버십', '사람을 직접 골라 PurpleTalk 멤버십(유료 요금제와 같은 한도·노랑 테마·별 배지)을 부여해요. UID 와 계정 이름이 함께 보여요.'),
    h('div', { class: 'card' }, h('h2', { text: '1. 사람 고르기' }), h('div', { class: 'toolbar' }, q, h('button', { type: 'button', class: 'btn', onclick: search }, '이름 검색'), uidIn, h('button', { type: 'button', class: 'btn', onclick: byUid }, 'UID 조회')), found, h('div', { class: 'lbl', text: '선택한 사람' }), basket),
    h('div', { class: 'card' }, h('h2', { text: '2. 부여' }), h('div', { class: 'toolbar' }, dur, note, go)),
    h('div', { class: 'card' }, h('h2', { text: '부여된 멤버십 ' + gIds.length + '명' }), list),
    h('div', { class: 'card' }, h('h2', { text: 'PurpleTalk 인정 요금제' }), h('p', { class: 'muted small', text: '요금제의 혜택 문구 중 한 줄에 「PurpleTalk」 과 「혜택」 두 단어가 모두 들어 있어야 PurpleTalk 포함 요금제로 인정돼요. 인정되지 않는 요금제는 PurpleTalk 화면에서 숨겨지고 한도도 늘지 않아요.' }),
      h('div', { class: 'stack' }, h('b', { text: '인정되는 요금제 ' + okPlans.length + '개' }), ...(okPlans.length ? okPlans.map((k) => h('div', { class: 'srow' }, h('span', null, h('b', { text: plans[k].name || k }), ' ', h('small', { class: 'muted', text: k + (plans[k].visible === false ? ' · 판매 중지(보유자는 인정)' : '') })), h('small', { class: 'muted', text: (plans[k].perks || []).filter((l) => /purpletalk/i.test(l) && l.includes('혜택')).join(' / ') }))) : [h('small', { class: 'muted', text: '아직 없어요. PAL 관리자 > 요금제에서 혜택 문구에 「PurpleTalk 혜택: …」 처럼 넣어 주세요.' })]),
        h('b', { text: '인정되지 않는 요금제 ' + noPlans.length + '개 (PurpleTalk 에서 숨김)' }), ...noPlans.map((k) => h('div', { class: 'srow' }, h('span', null, h('b', { text: plans[k].name || k }), ' ', h('small', { class: 'muted', text: k })), h('small', { class: 'muted', text: '혜택 문구에 PurpleTalk · 혜택 없음' }))))));
}

// ---------- 팀 공간 ----------
async function spaces(el) {
  el.replaceChildren(...head('팀 공간', '모든 팀 공간이에요. 채널 글을 열어 보고 삭제할 수 있어요(안전 점검용).'), h('div', { class: 'empty-s', text: '불러오는 중…' }));
  const sp = (await safe(val('spaces'), null)) || {}, ids = Object.keys(sp).sort((a, b) => (sp[b].ts || 0) - (sp[a].ts || 0));
  const owners = await userMap([...new Set(ids.map((i) => sp[i].owner))]);
  const counts = await Promise.all(ids.map((i) => shallow('members/' + i).then((x) => x.length)));
  el.replaceChildren(...head('팀 공간', ids.length + '개'), ids.length ? h('div', { class: 'tw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['공간', '소유자', '멤버', '만든 때', ''].map((t) => h('th', { text: t })))), h('tbody', null, ids.map((id, i) => h('tr', null,
    h('td', null, h('div', { class: 'nm' }, roomIcon(sp[id], 34), h('b', { text: sp[id].name }))), h('td', { text: (owners[sp[id].owner] || {}).name || '-' }), h('td', { text: String(counts[i]) }), h('td', { text: ago(sp[id].ts) }),
    h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { scanTarget = { kind: 'ch', sid: id, name: sp[id].name }; tab = 'scan'; draw(); } }, '채널 글 보기'), h('button', { type: 'button', class: 'btn sm danger', onclick: () => delSpace(id, sp[id], el) }, '삭제'))))))) : h('div', { class: 'empty-s', text: '팀 공간이 없어요' }));
}
async function delSpace(sid, s, el) {
  if (!(await confirmBox('"' + s.name + '" 공간을 삭제할까요?', '채널·메시지가 모두 영구 삭제돼요.', '삭제', true))) return;
  try {
    const ch = (await val('channels/' + sid)) || {}; for (const c of Object.keys(ch)) await remove(R('cm/' + sid + '/' + c)).catch(() => {});
    await remove(R('channels/' + sid)).catch(() => {}); if (s.code) await remove(R('codes/' + s.code)).catch(() => {});
    const mem = (await shallow('members/' + sid)); for (const u of mem) await remove(R('members/' + sid + '/' + u)).catch(() => {});
    await remove(R('spaces/' + sid)); await audit('delete-space', sid, s.name); toast('삭제했어요.'); spaces(el);
  } catch (e) { console.warn(e); toast('일부만 삭제됐어요.', 'err'); }
}

// ---------- 그룹채팅 ----------
async function groups(el) {
  el.replaceChildren(...head('그룹채팅', '그룹 대화 내용은 읽을 수 없어요(비공개). 신고가 들어오면 신고함에서 확인해요.'), h('div', { class: 'empty-s', text: '불러오는 중…' }));
  const g = (await safe(val('groups'), null)) || {}, ids = Object.keys(g).sort((a, b) => (g[b].ts || 0) - (g[a].ts || 0)); const owners = await userMap([...new Set(ids.map((i) => g[i].owner))]); const counts = await Promise.all(ids.map((i) => shallow('gm/' + i).then((x) => x.length)));
  el.replaceChildren(...head('그룹채팅', ids.length + '개'), ids.length ? h('div', { class: 'tw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['그룹', '방장', '인원', '만든 때', ''].map((t) => h('th', { text: t })))), h('tbody', null, ids.map((id, i) => h('tr', null, h('td', null, h('div', { class: 'nm' }, roomIcon(g[id], 34), h('b', { text: g[id].name }))), h('td', { text: (owners[g[id].owner] || {}).name || '-' }), h('td', { text: String(counts[i]) }), h('td', { text: ago(g[id].ts) }),
    h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn sm danger', onclick: async () => { if (!(await confirmBox('"' + g[id].name + '" 그룹을 삭제할까요?', '', '삭제', true))) return; await remove(R('gmsg/' + id)).catch(() => {}); for (const u of await shallow('gm/' + id)) await remove(R('gm/' + id + '/' + u)).catch(() => {}); await remove(R('groups/' + id)).catch(() => toast('삭제하지 못했어요.', 'err')); await audit('delete-group', id, g[id].name); groups(el); } }, '삭제'))))))) : h('div', { class: 'empty-s', text: '그룹채팅이 없어요' }));
}

// ---------- 오픈채팅 ----------
async function open(el) {
  el.replaceChildren(...head('오픈채팅', '공개 대화방이에요.'), h('div', { class: 'empty-s', text: '불러오는 중…' }));
  const o = (await safe(val('open'), null)) || {}, ids = Object.keys(o).sort((a, b) => (o[b].ts || 0) - (o[a].ts || 0)); const owners = await userMap([...new Set(ids.map((i) => o[i].owner))]); const counts = await Promise.all(ids.map((i) => shallow('openMembers/' + i).then((x) => x.length)));
  el.replaceChildren(...head('오픈채팅', ids.length + '개'), ids.length ? h('div', { class: 'tw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['방', '방장', '참여', '마지막 글', ''].map((t) => h('th', { text: t })))), h('tbody', null, ids.map((id, i) => h('tr', null, h('td', null, h('div', { class: 'nm' }, roomIcon(o[id], 34), h('div', null, h('b', { text: o[id].name }), h('div', { class: 'muted small', text: o[id].tags ? '#' + o[id].tags.split(' ').join(' #') : '' })))), h('td', { text: (owners[o[id].owner] || {}).name || '-' }), h('td', { text: String(counts[i]) }), h('td', { text: o[id].last ? ago(o[id].last.ts) : '-' }),
    h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { scanTarget = { kind: 'open', oid: id, name: o[id].name }; tab = 'scan'; draw(); } }, '대화 보기'), h('button', { type: 'button', class: 'btn sm danger', onclick: async () => { if (!(await confirmBox('"' + o[id].name + '" 방을 삭제할까요?', '', '삭제', true))) return; await remove(R('om/' + id)).catch(() => {}); await remove(R('openMembers/' + id)).catch(() => {}); await remove(R('obans/' + id)).catch(() => {}); await remove(R('open/' + id)).catch(() => toast('삭제하지 못했어요.', 'err')); await audit('delete-open', id, o[id].name); open(el); } }, '삭제'))))))) : h('div', { class: 'empty-s', text: '오픈채팅방이 없어요' }));
}

// ---------- 메시지 점검 ----------
let scanTarget = null;
async function scan(el) {
  el.replaceChildren(...head('메시지 점검', '팀 채널·오픈채팅의 최근 300개 메시지에서 검색하고, 유해 단어·도배를 찾아 삭제해요.'));
  const kind = h('select', { class: 'inp', 'aria-label': '종류' }, [['ch', '팀 채널'], ['open', '오픈채팅']].map(([v, t]) => h('option', { value: v, text: t, selected: scanTarget && scanTarget.kind === v }))), pick = h('select', { class: 'inp', 'aria-label': '대상' }), kw = h('input', { class: 'inp', type: 'search', placeholder: '검색어 또는 이름' }), out = h('div', { class: 'mod-list' });
  let msgs = [], words = DEFAULT_BADWORDS; const pub = (await safe(val('site/pub'), null)) || {}; if (Array.isArray(pub.badwords) && pub.badwords.length) words = pub.badwords;
  const fillPick = async () => {
    pick.replaceChildren(h('option', { text: '불러오는 중…' }));
    if (kind.value === 'ch') { const sp = (await safe(val('spaces'), null)) || {}; const opts = []; for (const sid of Object.keys(sp)) { const ch = (await safe(val('channels/' + sid), null)) || {}; for (const cid of Object.keys(ch)) opts.push([sid + '/' + cid, sp[sid].name + ' · # ' + ch[cid].name]); } pick.replaceChildren(...opts.map(([v, t]) => h('option', { value: v, text: t }))); if (scanTarget && scanTarget.sid) { const f = opts.find(([v]) => v.startsWith(scanTarget.sid + '/')); if (f) pick.value = f[0]; } }
    else { const o = (await safe(val('open'), null)) || {}; pick.replaceChildren(...Object.keys(o).map((id) => h('option', { value: id, text: o[id].name }))); if (scanTarget && scanTarget.oid) pick.value = scanTarget.oid; }
    if (pick.value) load();
  };
  const path = () => (kind.value === 'ch' ? 'cm/' + pick.value : 'om/' + pick.value);
  async function load() { const s = await get(query(R(path()), limitToLast(300))); msgs = []; s.forEach((c) => { msgs.push(Object.assign({ id: c.key }, c.val())); }); msgs.sort((a, b) => (a.ts || 0) - (b.ts || 0)); show(msgs.slice(-60)); }
  function show(list, spam) {
    out.replaceChildren(...(list.length ? list.slice().reverse().map((m) => h('div', { class: 'mod-i' + (m.why ? ' spam' : '') }, h('div', { class: 'mi-h' }, h('b', { text: m.n || '?' }), h('small', { class: 'muted', text: fmtTime(m.ts || 0) + ' · ' + (m.u || '').slice(0, 8) }), (m.why || []).map((w) => h('span', { class: 'pill bad', text: w }))),
      h('div', { class: 'mi-t', text: m.t || (m.img ? '[사진]' : m.file ? '[파일] ' + m.file.name : '') }),
      h('div', { class: 'row-end' }, h('button', { type: 'button', class: 'btn sm danger', onclick: async () => { await remove(R(path() + '/' + m.id)).catch(() => toast('삭제하지 못했어요.', 'err')); await audit('delete-msg', path() + '/' + m.id); msgs = msgs.filter((x) => x.id !== m.id); show(list.filter((x) => x.id !== m.id), spam); } }, '삭제'),
        h('button', { type: 'button', class: 'btn sm', onclick: () => banDialog(m.u, m.n) }, '사용자 정지')))) : [h('div', { class: 'empty-s', text: spam ? '감지된 내역이 없어요' : '결과가 없어요' })]));
  }
  kind.addEventListener('change', () => { scanTarget = null; fillPick(); }); pick.addEventListener('change', load);
  el.append(h('div', { class: 'toolbar' }, kind, pick), h('div', { class: 'toolbar' }, kw, h('button', { type: 'button', class: 'btn', onclick: () => { const k = norm(kw.value); show(k ? msgs.filter((m) => norm((m.t || '') + ' ' + (m.n || '')).includes(k)) : msgs.slice(-60)); } }, '검색'), h('button', { type: 'button', class: 'btn warn', onclick: () => show(detect(msgs, words), true) }, '유해 단어 · 도배 찾기')), out);
  if (scanTarget && scanTarget.kind) kind.value = scanTarget.kind; fillPick();
}


// ---------- 데이터 정리 (삭제된 방에 남은 기록) ----------
async function cleanup(el) {
  el.replaceChildren(...head('데이터 정리', '삭제된 공간·그룹·오픈채팅에 남은 메시지·게시판·멤버 기록과 오래된 임시 기록을 찾아 정리해요.'), h('div', { class: 'empty-s', text: '검사하는 중…' }));
  const keys = async (p) => (await shallowKeys(p)) || [], ex = { spaces: new Set(await keys('spaces')), groups: new Set(await keys('groups')), open: new Set(await keys('open')) };
  const CATS = [['삭제된 공간의 채널 메시지', 'cm', 'spaces'], ['삭제된 공간의 톡게시판', 'bd/ch', 'spaces'], ['삭제된 공간의 채널 기록', 'channels', 'spaces'], ['삭제된 공간의 멤버 기록', 'members', 'spaces'],
    ['삭제된 그룹의 메시지', 'gmsg', 'groups'], ['삭제된 그룹의 톡게시판', 'bd/gr', 'groups'], ['삭제된 그룹의 멤버 기록', 'gm', 'groups'],
    ['삭제된 오픈채팅의 메시지', 'om', 'open'], ['삭제된 오픈채팅의 톡게시판', 'bd/op', 'open'], ['삭제된 오픈채팅의 참여자 기록', 'openMembers', 'open'], ['삭제된 오픈채팅의 강퇴 기록', 'obans', 'open']];
  const rows = [];
  for (const [label, root, set_] of CATS) for (const k of await keys(root)) if (!ex[set_].has(k)) rows.push({ label, path: root + '/' + k, id: k });
  const rest = async (p) => { try { const t = await token(); const r = await fetch(restUrl('pt/' + p, 'auth=' + encodeURIComponent(t))); const j = await r.json(); return j && !j.error ? j : {}; } catch (_) { return {}; } };
  const day = Date.now() - 864e5, hour = Date.now() - 36e5;
  const ty = await rest('typing'); Object.entries(ty || {}).forEach(([room, u]) => { if (Object.values(u || {}).every((v) => Number(v) < day)) rows.push({ label: '오래된 입력 중 표시', path: 'typing/' + room, id: room }); });
  const rg = await rest('ring'); Object.entries(rg || {}).forEach(([uid, m]) => Object.entries(m || {}).forEach(([k, v]) => { if (v && v.ts && v.ts < hour) rows.push({ label: '오래된 걸려 온 전화 알림', path: 'ring/' + uid + '/' + k, id: k }); }));
  const checked = new Set(rows.map((_, i) => i));
  const draw = () => {
    el.replaceChildren(...head('데이터 정리', rows.length ? `정리할 기록 ${rows.length}건을 찾았어요.` : '정리할 기록이 없어요. 깨끗해요.'),
      rows.length ? h('div', { class: 'tw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['', '종류', '위치'].map((t) => h('th', { text: t })))), h('tbody', null, rows.map((r, i) => h('tr', null,
        h('td', null, h('input', { type: 'checkbox', checked: checked.has(i), 'aria-label': r.label, onchange: (e) => { e.target.checked ? checked.add(i) : checked.delete(i); btn.disabled = !checked.size; btn.textContent = `선택한 ${checked.size}건 정리`; } })), h('td', { text: r.label }), h('td', { class: 'muted small', text: r.path })))))) : null,
      rows.length ? h('div', { class: 'row-end' }, btn) : null, h('p', { class: 'muted small', text: '살아 있는 공간·그룹·오픈채팅의 데이터는 건드리지 않아요. 삭제한 내용은 복구할 수 없어요.' }), h('div', { class: 'row-end' }, h('button', { type: 'button', class: 'btn', onclick: () => cleanup(el) }, icon('refresh', 14), ' 다시 검사')));
  };
  const btn = h('button', { type: 'button', class: 'btn danger', onclick: async () => {
    const pick = rows.filter((_, i) => checked.has(i)); if (!pick.length) return;
    const w = h('input', { class: 'inp', placeholder: '정리', 'aria-label': '확인 문구' });
    if (!(await dialog({ title: pick.length + '건을 정리할까요?', text: '선택한 기록을 영구 삭제해요. 되돌릴 수 없어요. 확인을 위해 「정리」를 입력해 주세요.', body: w, ok: '정리', danger: true, validate: () => (w.value.trim() !== '정리' ? '「정리」를 입력해 주세요.' : '') }))) return;
    btn.disabled = true; let okN = 0, fail = 0; for (const r of pick) { try { await remove(R(r.path)); okN++; } catch (_) { fail++; } }
    await audit('cleanup', okN + '건', pick.map((r) => r.path).slice(0, 5).join(', ')); toast(fail ? `${okN}건 정리, ${fail}건은 권한이 없어 남겼어요.` : `${okN}건을 정리했어요.`, fail ? 'err' : ''); cleanup(el);
  } }, `선택한 ${rows.length}건 정리`);
  draw();
}

// ---------- 공지 · 설정 ----------
async function site(el) {
  const pub = (await safe(val('site/pub'), null)) || {}; const n = pub.notice || {}, mt = pub.maintenance || {};
  const nText = h('input', { class: 'inp', maxlength: 160, value: n.text || '', placeholder: '앱 맨 위에 보여 줄 공지 (비우면 숨김)' }), nLevel = h('select', { class: 'inp' }, [['info', '안내'], ['warn', '주의'], ['danger', '긴급']].map(([v, t]) => h('option', { value: v, text: t, selected: n.level === v })));
  const mOn = h('input', { type: 'checkbox', class: 'switch', checked: !!mt.on }), mMsg = h('input', { class: 'inp', maxlength: 160, value: mt.msg || '', placeholder: '점검 안내 문구' });
  const bw = h('textarea', { class: 'inp', rows: 4, placeholder: '쉼표나 줄바꿈으로 구분' }); bw.value = (Array.isArray(pub.badwords) ? pub.badwords : DEFAULT_BADWORDS).join(', ');
  el.replaceChildren(...head('공지 · 설정', '모든 사용자에게 바로 적용돼요.'),
    h('div', { class: 'card' }, h('h2', { text: '상단 공지' }), nText, nLevel),
    h('div', { class: 'card' }, h('h2', { text: '점검 모드' }), h('label', { class: 'check' }, mOn, h('span', { text: '켜면 관리자를 뺀 모두가 앱에 들어올 수 없어요' })), mMsg),
    h('div', { class: 'card' }, h('h2', { text: '금칙어' }), h('p', { class: 'muted small', text: '채팅에서 * 로 가려지고, 메시지 점검의 감지에도 쓰여요.' }), bw),
    h('div', { class: 'card' }, h('h2', { text: '통화 방식' }), h('p', { class: 'muted small', text: '통화는 WebRTC·중계 서버 없이 Firebase DB 로 소리·영상 조각을 주고받아요. 참가자가 많거나 오래 통화하면 Firebase 다운로드 사용량이 늘어요(콘솔 → 사용량에서 확인). 인원 한도는 요금제별로 앱에 정해져 있어요.' })),
    h('div', { class: 'row-end' }, h('button', { type: 'button', class: 'btn pri', onclick: async () => {
      const words = bw.value.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 200);
      const v = { notice: nText.value.trim() ? { text: nText.value.trim(), level: nLevel.value } : null, maintenance: mOn.checked ? { on: true, msg: mMsg.value.trim() } : null, badwords: words.length ? words : null };
      try { await set(R('site/pub'), Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null))); await audit('site-settings', 'site/pub', mOn.checked ? '점검 모드 켬' : ''); toast('저장했어요.'); } catch (_) { toast('저장하지 못했어요.', 'err'); }
    } }, '저장')));
}

// ---------- 감사 로그 ----------
async function auditLog(el) {
  el.replaceChildren(...head('감사 로그', '관리자 작업 기록이에요 (최근 100건).'), h('div', { class: 'empty-s', text: '불러오는 중…' }));
  const s = await safe(get(query(R('audit'), orderByChild('ts'), limitToLast(100))), null), l = []; s && s.forEach((c) => { l.push(c.val()); }); l.reverse(); const m = await userMap([...new Set(l.map((x) => x.by))]);
  el.replaceChildren(...head('감사 로그', l.length + '건'), l.length ? h('div', { class: 'tw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['시각', '관리자', '작업', '대상', '메모'].map((t) => h('th', { text: t })))), h('tbody', null, l.map((x) => h('tr', null, h('td', { text: new Date(x.ts).toLocaleString('ko-KR') }), h('td', { text: (m[x.by] || {}).name || x.by }), h('td', { text: x.act }), h('td', { text: x.target || '' }), h('td', { text: x.note || '' })))))) : h('div', { class: 'empty-s', text: '기록이 없어요' }));
}
boot();

// PAL PurpleTalk — 앱 본체: 부팅 · PAL 로그인(SSO) · 라우팅 · PC/모바일 배치 · 목록 · 알림 · 공유 받기 · 서비스 워커
import { h, $, icon, iconBtn, avatar, roomIcon, mount, toast, menu, fmtAgo, ding, norm, debounce } from './ui.js';
import { BASE, viewMode } from './env.js';
import { S, on, emit, userOf, nameOf, trackUser, trackUsers, presenceText, isOnline, presenceState, ensureProfile, startPresence, loadPlan, loadMinor, siteWatch } from './session.js';
import { currentUser, login, val, get, R, remove } from './db.js';
import * as St from './store.js';
import { D } from './store.js';
import { createChat } from './chat.js';
import { Calls } from './calls.js';
import * as P from './panels.js';
import * as T from './teams.js';

let countOff = null, countOid = '', chat = null, chatKey = '', explorer = null, settings = null, route = { name: 'chats' }, lastSection = '#/', notifs = [], rootEl, ui = {}, installDismissed = false;
const go = P.go;

// ================= 부팅 =================
async function boot() {
  rootEl = $('#app');
  P.applyTheme(P.getThemeMode()); layoutMode(); matchMedia('(max-width: 820px)').addEventListener('change', () => { layoutMode(); if (ui.shell) { buildShell(); render(); } });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (P.getThemeMode() === 'auto') P.applyTheme('auto'); });
  registerSW();
  mount(rootEl, splash('PAL PurpleTalk 을 불러오는 중…'));
  let user = null; try { user = await currentUser(); } catch (_) {}
  if (!user && window.PalSSO) { // 같은 사이트의 다른 주소(m ↔ www)에서 로그인했다면 이어받기를 잠깐 기다려요
    user = await new Promise((res) => { const t = setTimeout(() => res(null), 1500); window.addEventListener('pal-sso-signed-in', () => { clearTimeout(t); res(window.palAuth && window.palAuth.currentUser()); }, { once: true }); });
  }
  if (!user) return loginGate();
  await start(user);
}
async function start(user) {
  S.user = user; S.me = user.uid;
  try { S.prof = await ensureProfile(user); } catch (e) { console.error(e); return fatal('프로필을 불러오지 못했어요. 인터넷 연결과 로그인 상태를 확인해 주세요.'); }
  try { const pr = P.prefs(); S.sound = pr.sound !== false; } catch (_) {}
  try { const ban = await val('bans/' + S.me); if (ban && (!ban.until || ban.until > Date.now())) return fatal('이용이 제한된 계정이에요.' + (ban.reason ? ' (' + ban.reason + ')' : '') + ' 문의는 고객지원으로 해 주세요.', true); } catch (_) {}
  await Promise.all([loadMinor().catch(() => {}), new Promise((r) => { siteWatch(r); setTimeout(r, 1500); })]);
  if (S.site && S.site.maintenance && S.site.maintenance.on && !(await import('./db.js').then((m) => m.isPalAdmin(S.me)))) return fatal(S.site.maintenance.msg || '지금은 서비스 점검 중이에요. 잠시 후 다시 들어와 주세요.', true);
  startPresence(); loadPlan().catch(() => {});
  St.start(); St.setNotifier(onNotify);
  Calls.hooks.target = St.targetFor; Calls.listenRing(); Calls.onMissed = (r, busy) => addNotif({ title: '부재중 통화', body: (r.n || '누군가') + '님의 ' + (r.kind === 'video' ? '영상' : '음성') + ' 통화' + (busy ? ' (통화 중이라 받지 못했어요)' : ''), nav: r.type === 'dm' ? '#/dm/' + r.from : '#/g/' + r.id });
  Calls.onChange = (active) => { document.body.classList.toggle('in-call', !!active); };
  on('data', () => { renderLists(); badge(); if (phShown && ['group', 'space', 'openroom'].includes(route.name)) renderMain(); }); on('users', () => { renderLists(); }); on('prof', () => { P.applyAccent(); renderSelf(); settings && settings.redraw(); }); on('plan', () => { P.applyAccent(); settings && settings.redraw(); });
  on('site', () => paintSiteNotice()); on('installable', () => renderLists()); on('blocks', () => renderLists());
  buildShell(); P.applyAccent(); handleShareTarget();
  window.addEventListener('hashchange', render); window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) badge(); });
  if (window.PalAnalytics) try { window.PalAnalytics.event('pt-open'); } catch (_) {}
  render();
}
const splash = (t) => h('div', { class: 'splash' }, h('img', { src: BASE + 'img/icon.svg', alt: '', width: 72, height: 72 }), h('b', { text: 'PAL PurpleTalk' }), h('span', { class: 'muted', text: t }));
function fatal(msg, noRetry) {
  mount(rootEl, h('div', { class: 'gate' }, h('img', { src: BASE + 'img/icon.svg', alt: '', width: 64, height: 64 }), h('h1', { text: '앗, 잠깐만요' }), h('p', { class: 'muted', text: msg }), noRetry ? h('a', { class: 'btn', href: '/support' }, '고객지원') : h('button', { type: 'button', class: 'btn pri', onclick: () => location.reload() }, '다시 시도')));
}
function loginGate() {
  const q = new URLSearchParams(location.search), joinCode = (/#\/join\/([A-Z0-9]+)/i.exec(location.hash) || [])[1];
  const doLogin = async () => { try { const r = await login(location.href); if (r && r.user) location.reload(); } catch (e) { toast('로그인하지 못했어요. 팝업 차단을 확인해 주세요.', 'err'); } };
  if (window.PalSSO) window.PalSSO.onChange((u) => { if (u && !S.me) location.reload(); });
  mount(rootEl, h('div', { class: 'gate' }, h('img', { src: BASE + 'img/icon.svg', alt: '', width: 80, height: 80 }), h('h1', { text: 'PAL PurpleTalk' }),
    h('p', { class: 'muted', text: joinCode ? '초대를 받았어요! PAL 계정으로 로그인하면 바로 참여할 수 있어요.' : '친구·팀·오픈채팅, 음성·영상 통화까지 한곳에서. PAL 계정 하나로 시작해요.' }),
    h('button', { type: 'button', class: 'btn pri lg', onclick: doLogin }, 'PAL 계정으로 로그인'),
    h('a', { class: 'btn lg', href: (window.PalSSO ? window.PalSSO.hub : '') + '/signup?redirect=' + encodeURIComponent(location.href) }, '처음이에요 · 가입하기'),
    h('small', { class: 'muted' }, 'PAL 통합 로그인(SSO) · ', h('a', { href: BASE }, '서비스 소개'))));
}

// ================= 화면 배치 (PC / 모바일) =================
function layoutMode() { const v = viewMode(); document.documentElement.dataset.layout = v.mobile ? 'm' : 'pc'; return v.mobile; }
const isM = () => document.documentElement.dataset.layout === 'm';

function buildShell() {
  const rail = h('nav', { class: 'rail', 'aria-label': '주요 메뉴' }), side = h('aside', { class: 'side' }), main = h('main', { class: 'main', id: 'main' }), tabs = h('nav', { class: 'tabs-b', 'aria-label': '주요 메뉴' });
  const banner = h('div', { class: 'site-notice', hidden: true });
  const app = h('div', { class: 'app' }, rail, side, main, tabs);
  mount(rootEl, banner, app); ui = { shell: true, rail, side, main, tabs, app, banner };
  paintSiteNotice(); renderLists();
}
function paintSiteNotice() {
  if (!ui.banner) return; const n = S.site && S.site.notice;
  const show = n && n.text && (!n.until || n.until > Date.now());
  ui.banner.hidden = !show; ui.banner.className = 'site-notice ' + ((n && n.level) || 'info'); ui.banner.replaceChildren(...(show ? [icon('megaphone', 16), ' ', n.text] : []));
}
function badge() {
  const n = notifs.filter((x) => !x.read).length;
  const any = St.unreadChats() || St.unreadTeams() || St.unreadOpens();
  document.title = (n || any ? '• ' : '') + 'PAL PurpleTalk'; try { navigator.setAppBadge && (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()); } catch (_) {}
}
function renderSelf() { renderLists(); }

// ================= 라우팅 =================
function parse() {
  const raw = (location.hash || '#/').replace(/^#/, '') || '/'; const [path, qs] = raw.split('?'); const seg = path.split('/').filter(Boolean);
  const r = { name: 'chats', q: new URLSearchParams(qs || '') };
  if (!seg.length) return r;
  switch (seg[0]) {
    case 'friends': r.name = 'chats'; r.tab = 'friends'; break;
    case 'dm': r.name = 'dm'; r.id = seg[1]; break;
    case 'g': r.name = 'group'; r.id = seg[1]; break;
    case 'teams': r.name = 'teams'; break;
    case 's': r.name = 'space'; r.sid = seg[1]; r.cid = seg[2]; break;
    case 'open': r.name = 'open'; break;
    case 'o': r.name = 'openroom'; r.id = seg[1]; break;
    case 'me': r.name = 'me'; break;
    case 'join': r.name = 'join'; r.code = seg[1]; break;
    case 'u': r.name = 'user'; r.id = seg[1]; break;
    default: break;
  }
  return r;
}
const hasMain = (r) => ['dm', 'group', 'openroom', 'me'].includes(r.name) || (r.name === 'space' && r.cid);
function render() {
  route = parse();
  if (route.name !== 'openroom' && countOff) { countOff(); countOff = null; countOid = ''; }
  if (route.name === 'join') { T.joinByCode(route.code).then((ok) => { if (!ok) go('#/teams'); }); history.replaceState(null, '', '#/teams'); return; }
  if (route.name === 'user') { P.profileCard(route.id); history.replaceState(null, '', '#/'); return; }
  if (route.name === 'space' && !route.cid) { // PC 는 마지막으로 본 채널로, 모바일은 채널 목록 화면
    const chans = St.channelList(route.sid);
    if (!isM() && chans.length) { const last = localStorage.getItem('pt_last_' + route.sid); const pick = chans.find((c) => c.cid === last) || chans.find((c) => c.kind !== 'announce') || chans[0]; history.replaceState(null, '', '#/s/' + route.sid + '/' + pick.cid); route.cid = pick.cid; }
  }
  if (route.name === 'space' && route.cid) try { localStorage.setItem('pt_last_' + route.sid, route.cid); } catch (_) {}
  if (!['me'].includes(route.name)) lastSection = ['dm', 'group'].includes(route.name) ? '#/' : route.name === 'openroom' ? '#/open' : route.name === 'space' ? '#/s/' + route.sid : '#/' + (route.name === 'chats' ? (route.tab === 'friends' ? 'friends' : '') : route.name);
  if (route.name === 'chats') chatTab = route.tab || 'chats'; // 탭 버튼을 눌러 다시 그릴 때는 고른 탭을 그대로 둬요
  ui.app.dataset.route = route.name; ui.app.classList.toggle('in-main', hasMain(route));
  renderLists(); renderMain();
  if (isM() && !hasMain(route)) window.scrollTo(0, 0);
}
function back() { go(lastSection === '#/' ? '#/' : lastSection); }

// ================= 목록(레일 · 하단 탭 · 사이드) =================
function renderLists() {
  if (!ui.shell) return; renderRail(); renderTabs(); renderSide();
}
function badgeDot(show) { return show ? h('i', { class: 'ubadge' }) : null; }
function renderRail() {
  const r = route.name; const item = (name, label, to, active, dot, ico) => h('a', { class: 'rail-i' + (active ? ' on' : ''), href: to, title: label, 'aria-label': label, 'aria-current': active ? 'page' : null }, ico || icon(name, 22), dot ? badgeDot(true) : null);
  const spaces = St.spaceList().map((sp) => h('a', { class: 'rail-i sp' + (route.sid === sp.sid ? ' on' : ''), href: '#/s/' + sp.sid, title: sp.name, 'aria-label': sp.name }, roomIcon(sp, 40), badgeDot(St.unreadSpace(sp.sid))));
  mount(ui.rail, h('a', { class: 'rail-logo', href: BASE, title: 'PurpleTalk 소개', 'aria-label': 'PurpleTalk 소개' }, h('img', { src: BASE + 'img/icon.svg', alt: '', width: 30, height: 30 })),
    item('chat', '채팅', '#/', ['chats', 'dm', 'group'].includes(r), St.unreadChats()), h('div', { class: 'rail-sep' }), ...spaces,
    h('button', { type: 'button', class: 'rail-i add', title: '공간 만들기 · 참여', 'aria-label': '공간 만들기 또는 참여', onclick: (e) => menu(e.currentTarget, [{ label: '새 팀 공간 만들기', icon: 'plus', onclick: T.createSpace }, { label: '초대 코드로 참여', icon: 'link', onclick: T.joinDialog }]) }, icon('plus', 20)),
    item('globe', '오픈채팅', '#/open', ['open', 'openroom'].includes(r), St.unreadOpens()), h('div', { class: 'grow' }),
    h('button', { type: 'button', class: 'rail-i', title: '알림', 'aria-label': '알림', onclick: openNotifs }, icon('bell', 22), notifs.some((n) => !n.read) ? badgeDot(true) : null),
    h('a', { class: 'rail-i me' + (r === 'me' ? ' on' : ''), href: '#/me', title: '설정', 'aria-label': '내 설정' }, avatar(S.prof, 36, { dot: S.prof.presence !== 'invisible' })));
}
function renderTabs() {
  const r = route.name; const tab = (label, ico, to, on_, dot) => h('a', { class: 'tab' + (on_ ? ' on' : ''), href: to, 'aria-current': on_ ? 'page' : null }, h('span', { class: 'tab-i' }, icon(ico, 22), badgeDot(dot)), h('span', { text: label }));
  mount(ui.tabs, tab('채팅', 'chat', '#/', ['chats', 'dm', 'group'].includes(r), St.unreadChats()), tab('팀', 'users', '#/teams', ['teams', 'space'].includes(r), St.unreadTeams()), tab('오픈채팅', 'globe', '#/open', ['open', 'openroom'].includes(r), St.unreadOpens()),
    tab('내 정보', 'user', '#/me', r === 'me', notifs.some((n) => !n.read)));
}
const unum = (n) => (n == null ? h('i', { class: 'ubadge big' }) : (n > 0 ? h('span', { class: 'unum', 'aria-label': '안 읽은 메시지 ' + n + '개', text: n >= 99 ? '99+' : String(n) }) : null));
const lastOf = (key) => (key.type === 'dm' ? D.dms[key.id] : key.type === 'gr' ? (D.groups[key.id] || {}).last : null);
function renderSide() {
  const r = route.name; const side = ui.side; if (explorer && r !== 'open' && r !== 'openroom') { explorer.destroy(); explorer = null; }
  if (['chats', 'dm', 'group', 'me'].includes(r)) return renderChatsSide();
  if (r === 'teams') return renderTeamsSide();
  if (r === 'space') return renderSpaceSide(route.sid);
  if (r === 'open' || r === 'openroom') return renderOpenSide();
}
const head = (title, ...acts) => h('div', { class: 'side-h' }, h('h1', { text: title }), h('div', { class: 'side-act' }, ...acts));
let chatTab = 'chats', filterQ = '';
function renderChatsSide() {
  const q = h('input', { type: 'search', class: 'inp search', placeholder: chatTab === 'friends' ? '친구 검색' : '대화 검색', value: filterQ, 'aria-label': '검색', oninput: debounce((e) => { filterQ = e.target.value; renderChatsSide(); }, 120) });
  const seg = h('div', { class: 'seg' }, [['chats', '채팅'], ['friends', '친구']].map(([k, t]) => h('button', { type: 'button', class: chatTab === k ? 'on' : '', onclick: () => { chatTab = k; filterQ = ''; renderChatsSide(); } }, t)));
  let body;
  if (chatTab === 'friends') body = friendsList(); else body = chatList();
  const inst = (P.canInstall() && !P.isStandalone() && !installDismissed) ? h('div', { class: 'install-card' }, icon('install', 18), h('span', { text: '앱으로 설치하면 더 빠르고 알림도 받아요' }), h('button', { type: 'button', class: 'btn sm pri', onclick: P.installApp }, '설치'), iconBtn('x', '닫기', () => { installDismissed = true; renderChatsSide(); }, 'sm')) : null;
  mount(ui.side, head('PurpleTalk', iconBtn('userPlus', '새 채팅', newChatMenu, 'act'), iconBtn('bell', '알림', openNotifs, 'act', 20)), h('div', { class: 'side-pad' }, q, seg), inst, h('div', { class: 'list', role: 'list' }, body));
  const f = $('input.search', ui.side); if (f && filterQ && document.activeElement === document.body) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
}
function newChatMenu(e) { menu(e.currentTarget, [{ label: '1:1 채팅', icon: 'user', onclick: async () => { const p = await P.pickPeople({ title: '누구와 대화할까요?' }); if (p && p[0]) go('#/dm/' + p[0]); } }, { label: '그룹채팅 만들기', icon: 'users', onclick: () => T.createGroup() }]); }
function chatList() {
  const k = norm(filterQ); const items = [];
  Object.keys(D.dms).forEach((uid) => { const l = D.dms[uid]; items.push({ type: 'dm', id: uid, ts: l.ts || 0, last: l, title: nameOf(uid), user: userOf(uid), unread: St.unreadDm(uid), num: St.unreadNum('dm', uid, l), nav: '#/dm/' + uid }); });
  St.groupList().forEach((g) => items.push({ type: 'gr', id: g.gid, ts: (g.last && g.last.ts) || g.ts || 0, last: g.last, title: g.name, g, unread: St.unreadGroup(g.gid), num: St.unreadNum('gr', g.gid, g.last), nav: '#/g/' + g.gid }));
  const cur = route.name === 'dm' && route.id; if (cur && !D.dms[cur]) items.push({ type: 'dm', id: cur, ts: Date.now(), last: null, title: nameOf(cur), user: userOf(cur), unread: false, nav: '#/dm/' + cur }); // 새 대화
  const list = items.filter((x) => !k || norm(x.title).includes(k)).sort((a, b) => b.ts - a.ts);
  if (!list.length) return [h('div', { class: 'empty-s' }, h('p', { text: k ? '검색 결과가 없어요' : '아직 대화가 없어요' }), !k ? h('button', { type: 'button', class: 'btn pri', onclick: newChatMenu }, '새 대화 시작') : null)];
  return list.map((x) => {
    const active = (x.type === 'dm' && route.name === 'dm' && route.id === x.id) || (x.type === 'gr' && route.name === 'group' && route.id === x.id);
    return h('a', { class: 'li' + (active ? ' on' : '') + (x.unread ? ' unread' : ''), href: x.nav, role: 'listitem' },
      x.type === 'dm' ? avatar(x.user || { name: x.title, uid: x.id }, 46, { dot: presenceState(x.user) }) : roomIcon(x.g, 46),
      h('span', { class: 'li-b' }, h('b', { text: x.title + (x.type === 'gr' ? ' · ' + Object.keys(x.g.members || {}).length : '') }), h('small', { class: 'muted', text: x.last ? ((x.last.u === S.me ? '나: ' : (x.type === 'gr' ? x.last.n + ': ' : '')) + (x.last.t || '')) : '새 대화를 시작해 보세요' })),
      h('span', { class: 'li-r' }, x.ts ? h('small', { class: 'muted', text: fmtAgo(x.ts) }) : null, x.unread ? unum(x.num) : null));
  });
}
let spaceMembersLoaded = false;
function friendsList() {
  const k = norm(filterQ); const favs = Object.keys(D.friends || {}), seen = new Set(favs);
  if (!spaceMembersLoaded) { spaceMembersLoaded = true; St.spaceList().slice(0, 12).forEach(async (sp) => { try { const m = (await get(R('members/' + sp.sid))).val() || {}; D.members[sp.sid] = m; trackUsers(Object.keys(m)); emit('users'); } catch (_) {} }); }
  const together = []; Object.entries(D.members).forEach(([sid, m]) => Object.keys(m || {}).forEach((uid) => { if (uid !== S.me && !seen.has(uid)) { seen.add(uid); together.push(uid); } }));
  Object.keys(D.dms).forEach((uid) => { if (!seen.has(uid)) { seen.add(uid); together.push(uid); } });
  const row = (uid) => { const u = userOf(uid) || { uid, name: '…' }; return h('button', { type: 'button', class: 'li', onclick: () => P.profileCard(uid) }, avatar(u, 44, { dot: presenceState(u), star: u.plus }), h('span', { class: 'li-b' }, h('b', { text: u.name }), h('small', { class: 'muted', text: u.status || presenceText(u) })), h('span', { class: 'li-r' }, iconBtn('chat', '대화', (e) => { e.stopPropagation(); go('#/dm/' + uid); }, 'sm')));
  };
  const f = (ids) => ids.filter((uid) => !k || norm(nameOf(uid)).includes(k)).sort((a, b) => (isOnline(userOf(b)) - isOnline(userOf(a))) || nameOf(a).localeCompare(nameOf(b)));
  const me = h('button', { type: 'button', class: 'li me-row', onclick: P.editProfile }, avatar(S.prof, 50, { dot: true, star: S.plus }), h('span', { class: 'li-b' }, h('b', { text: S.prof.name }), h('small', { class: 'muted', text: S.prof.status || '상태 메시지를 남겨 보세요' })), h('span', { class: 'li-r' }, icon('edit', 16)));
  const A = f(favs), B = f(together);
  return [me, h('button', { type: 'button', class: 'li find', onclick: async () => { const p = await P.pickPeople({ title: '친구 찾기' }); if (p && p[0]) P.profileCard(p[0]); } }, h('span', { class: 'ric' }, icon('search', 20)), h('span', { class: 'li-b' }, h('b', { text: '이름으로 사람 찾기' }))),
    A.length ? h('div', { class: 'lbl', text: '친구 ' + A.length }) : null, ...A.map(row), B.length ? h('div', { class: 'lbl', text: '함께하는 사람 ' + B.length }) : null, ...B.slice(0, 200).map(row),
    !A.length && !B.length ? h('div', { class: 'empty-s', text: '공간에 참여하거나 이름으로 찾아 친구를 추가해 보세요' }) : null];
}
function renderTeamsSide() {
  const sps = St.spaceList();
  mount(ui.side, head('팀', iconBtn('link', '초대 코드로 참여', T.joinDialog, 'act'), iconBtn('plus', '새 공간', T.createSpace, 'act')),
    h('div', { class: 'list' }, sps.length ? sps.map((sp) => h('a', { class: 'li' + (St.unreadSpace(sp.sid) ? ' unread' : ''), href: '#/s/' + sp.sid }, roomIcon(sp, 46), h('span', { class: 'li-b' }, h('b', { text: sp.name }), h('small', { class: 'muted', text: St.channelList(sp.sid).length + '개 채널' + (sp.me && sp.me.role === 'owner' ? ' · 소유자' : '') })), St.unreadSpace(sp.sid) ? h('i', { class: 'ubadge big' }) : null))
      : [h('div', { class: 'empty-s' }, h('p', { text: '아직 참여한 팀 공간이 없어요' }), h('button', { type: 'button', class: 'btn pri', onclick: T.createSpace }, '새 공간 만들기'), h('button', { type: 'button', class: 'btn', onclick: T.joinDialog }, '초대 코드로 참여'))]));
}
function renderSpaceSide(sid) {
  const sp = D.spaces[sid];
  if (!sp) { mount(ui.side, head('팀', iconBtn('back', '팀 목록', () => go('#/teams'), 'act only-m')), h('div', { class: 'empty-s' }, h('p', { text: '공간을 불러오는 중이에요…' }), h('a', { class: 'btn', href: '#/teams' }, '팀 목록'))); return; }
  const chans = St.channelList(sid), mod = St.isSpaceMod(sid);
  const row = (c) => h('a', { class: 'li ch' + (route.cid === c.cid ? ' on' : '') + (St.unreadCh(sid, c.cid) ? ' unread' : ''), href: '#/s/' + sid + '/' + c.cid }, h('span', { class: 'ric sm' }, icon(c.kind === 'announce' ? 'megaphone' : 'hash', 18)), h('span', { class: 'li-b' }, h('b', { text: c.name })), St.unreadCh(sid, c.cid) ? unum(St.unreadNum('ch', sid + '/' + c.cid, c.last)) : null);
  mount(ui.side, h('div', { class: 'side-h space-h' }, iconBtn('back', '팀 목록', () => go('#/teams'), 'act only-m'), roomIcon(sp, 36), h('h1', { text: sp.name }), h('div', { class: 'side-act' }, iconBtn('userPlus', '초대', () => T.spaceInfo(sid, 'invite'), 'act'), iconBtn('settings', '공간 설정', () => T.spaceInfo(sid, 'members'), 'act'))),
    sp.notice ? h('div', { class: 'space-notice' }, icon('megaphone', 14), ' ', sp.notice) : null,
    h('div', { class: 'list' }, h('div', { class: 'lbl', text: '채널' }), ...chans.map(row), mod ? h('button', { type: 'button', class: 'li add-ch', onclick: () => T.spaceInfo(sid, 'channels') }, h('span', { class: 'ric sm' }, icon('plus', 16)), h('span', { class: 'li-b' }, h('b', { text: '채널 관리' }))) : null,
      h('div', { class: 'lbl', text: '멤버' }), h('button', { type: 'button', class: 'li', onclick: () => T.spaceInfo(sid, 'members') }, h('span', { class: 'ric sm' }, icon('users', 18)), h('span', { class: 'li-b' }, h('b', { text: '멤버 보기' })))));
}
function renderOpenSide() {
  if (!explorer) { explorer = T.openExplorer(); }
  mount(ui.side, head('오픈채팅', iconBtn('plus', '방 열기', T.createOpen, 'act')), h('div', { class: 'side-pad' }, explorer.el));
  explorer.repaint();
}

// ================= 메인 영역 =================
const ctx = { leave: (r) => T.leaveRoom(r), invite: (r) => T.inviteToRoom(r), back, openInfo: (room) => openInfo(room), toggleBlock: P.toggleBlock, reportMsg: P.reportMsg, reportRoom: P.reportRoom, pickRoom: P.pickRoom, openProfile: P.profileCard };
function openInfo(room) {
  if (room.type === 'dm') return P.profileCard(room.other);
  if (room.type === 'ch') return T.spaceInfo(room.sid, 'members');
  if (room.type === 'gr') return T.groupInfo(room.id);
  if (room.type === 'open') return T.openInfo(room.id);
}
let phShown = false; // 「불러오는 중」 화면이 떠 있으면 데이터가 도착했을 때 다시 그려요
function mountChat(room, key) {
  phShown = false;
  if (chat && chatKey === key) { chat.repaint(); return; }
  if (chat) chat.destroy(); settings = null;
  chat = createChat(room, ctx); chatKey = key; mount(ui.main, chat.el); chat.focus();
}
function placeholder(text, sub) { phShown = /불러오는 중/.test(text); if (chat) { chat.destroy(); chat = null; chatKey = ''; } mount(ui.main, h('div', { class: 'ph-main' }, h('img', { src: BASE + 'img/icon.svg', alt: '', width: 88, height: 88 }), h('h2', { text }), sub ? h('p', { class: 'muted', text: sub }) : null)); }
async function renderMain() {
  const r = route;
  if (r.name === 'dm') { if (r.id === S.me) { go('#/'); return; } trackUser(r.id); const room = St.dmRoom(r.id); return mountChat(room, 'dm:' + r.id); }
  if (r.name === 'group') { const room = St.groupRoom(r.id); if (!room) return placeholder('그룹을 불러오는 중이에요…'); return mountChat(room, 'gr:' + r.id + ':' + room.canPost + ':' + room.canModerate + ':' + room.canPoll + room.canMedia + room.canBoard + room.call + room.canPin); }
  if (r.name === 'space' && r.cid) { const room = St.channelRoom(r.sid, r.cid); if (!room) return placeholder('채널을 불러오는 중이에요…'); return mountChat(room, 'ch:' + r.sid + '/' + r.cid + ':' + room.canPost + ':' + room.canModerate + ':' + room.canPoll + room.canMedia + room.canBoard + room.call + room.canPin); }
  if (r.name === 'openroom') {
    if (!D.open[r.id]) { // 아직 참여하지 않은 방: 미리보기
      placeholder('오픈채팅방을 불러오는 중이에요…');
      try { const o = await val('open/' + r.id); if (o && route.id === r.id && !D.open[r.id]) { go('#/open'); T.openPreview(r.id, o); } else if (!o) { toast('없어진 방이에요.', 'err'); go('#/open'); } } catch (_) { go('#/open'); }
      return;
    }
    const room = St.openRoom(r.id); if (countOid !== r.id) { countOff && countOff(); countOid = r.id; countOff = St.countWatch(r.id, () => chat && chat.repaint()); } return mountChat(room, 'o:' + r.id + ':' + room.canPost + ':' + room.canModerate + ':' + room.canPoll + room.canMedia + room.canBoard + room.canPin);
  }
  if (r.name === 'me') { if (chat) { chat.destroy(); chat = null; chatKey = ''; } settings = P.settingsView(); return mount(ui.main, h('div', { class: 'page' }, h('div', { class: 'page-h' }, iconBtn('back', '뒤로', back, 'only-m'), h('h1', { text: '내 정보' })), settings.el)); }
  if (r.name === 'space') return placeholder('채널을 골라 주세요');
  if (r.name === 'teams') return placeholder('팀 공간', '학급·동아리·팀을 만들고, 채널별로 이야기해요.');
  if (r.name === 'open') return placeholder('오픈채팅', '관심사가 같은 사람들과 자유롭게 이야기해 보세요.');
  placeholder('대화를 시작해 보세요', '왼쪽에서 대화를 고르거나 새 대화를 시작해요.');
}

// ================= 알림 =================
function addNotif(n) { n.id = Date.now() + Math.random(); n.ts = Date.now(); n.read = false; notifs.unshift(n); notifs = notifs.slice(0, 50); renderRail(); renderTabs(); badge(); }
function openNotifs() { P.notifPanel(notifs.slice(), () => { notifs = []; renderLists(); badge(); }); notifs.forEach((n) => { n.read = true; }); renderRail(); renderTabs(); badge(); }
function viewing(nav) { return !document.hidden && location.hash.startsWith(nav); }
function onNotify({ key, last, nav, title, kind }) {
  if (viewing(nav)) return;
  const mention = last.t && S.prof.name && last.t.includes('@' + S.prof.name.replace(/\s+/g, ''));
  const n = { title: kind === 'dm' ? last.n : title, body: (kind === 'dm' ? '' : last.n + ': ') + (last.t || ''), nav };
  if (S.prof.presence === 'dnd') { addNotif(n); return; }
  addNotif(n);
  const t = h('button', { type: 'button', class: 'toast-msg', onclick: () => { go(nav); t.remove(); } }, h('b', { text: (mention ? '[멘션] ' : '') + n.title }), h('span', { text: n.body }));
  document.body.appendChild(t); setTimeout(() => t.classList.add('on'), 20); setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 300); }, 4200);
  if (S.sound !== false) ding();
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try { const no = new Notification(n.title + ' · PurpleTalk', { body: n.body, tag: key, icon: BASE + 'img/icon-192.png' }); no.onclick = () => { window.focus(); go(nav); no.close(); }; } catch (_) {}
  }
}

// ================= 공유 받기(Web Share Target) · 단축키 =================
function handleShareTarget() {
  const q = new URLSearchParams(location.search); const text = [q.get('title'), q.get('text'), q.get('url')].filter(Boolean).join('\n').trim();
  if (!text) return; history.replaceState(null, '', location.pathname + location.hash);
  P.pickRoom().then(async (room) => { if (!room) return; const { postMessage } = await import('./rooms.js'); try { await postMessage(room, { t: text.slice(0, 2000) }); toast('공유한 내용을 보냈어요.'); go(room.type === 'dm' ? '#/dm/' + room.other : room.type === 'gr' ? '#/g/' + room.id : room.type === 'ch' ? '#/s/' + room.sid + '/' + room.cid : '#/o/' + room.id); } catch (_) { toast('보내지 못했어요.', 'err'); } });
}
function onKey(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); const f = $('input.search', ui.side) || $('input[type=search]', ui.side); f && f.focus(); }
}

// ================= 서비스 워커 =================
function registerSW() {
  if (!('serviceWorker' in navigator) || !/^https:|^http:\/\/localhost/.test(location.origin)) return;
  navigator.serviceWorker.register(BASE + 'sw.js', { scope: BASE }).then((reg) => {
    reg.addEventListener('updatefound', () => { const nw = reg.installing; if (nw) nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) { const b = h('button', { type: 'button', class: 'toast-msg on', onclick: () => location.reload() }, h('b', { text: '새 버전이 준비됐어요' }), h('span', { text: '눌러서 새로고침' })); document.body.appendChild(b); } }); });
  }).catch(() => {});
}
window.addEventListener('error', (e) => { if (window.PalAnalytics && e && e.message && !/ResizeObserver/.test(e.message)) try { window.PalAnalytics.event('pt-error'); } catch (_) {} });
boot();

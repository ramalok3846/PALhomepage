// PAL 콘솔 — 진입점: 로그인(PAL SSO 팝업) · 관리자 확인 · 사이드바 · 화면 전환
// 권한: Realtime Database admins/{uid} === true 인 계정만 (관리자 화면과 같은 기준). 등급은 adminRoles/{uid} (window.PalRoles)
import { app } from '/js/firebase-init.js?v=20261214b';
import * as rtdb from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { $, $$, h, toast } from './util.js';
import { ico } from './icons.js';
import { analyticsModule, DEFAULT_APPS } from './v-analytics.js';
import { dataModule } from './v-data.js';
import { keysModule } from './v-keys.js';
import { adsModule } from './v-ads.js';
import { mailModule } from './v-mail.js';

const P = window.palAuth;
const db = rtdb.getDatabase(app);
const DB_URL = (app.options || {}).databaseURL;
const ctx = { P, app, db, rtdb, DB_URL, state: {}, me: null, force: false, myEmail: () => (P.currentUser() && P.currentUser().email) || '' };
ctx.audit = (action, target, detail) => {
  try { rtdb.push(rtdb.ref(db, 'auditLog'), { ts: Date.now(), by: ctx.myEmail(), uid: P.currentUser().uid, action, target: String(target || '').slice(0, 120), detail: String(detail || '').slice(0, 200), src: 'console' }).catch(() => {}); } catch (e) {}
};

const NAV = [
  { h: '프로젝트 바로가기' },
  { id: 'overview', t: '프로젝트 개요', ic: 'home' },
  { id: 'analytics', t: 'Analytics', ic: 'chart' },
  { id: 'realtime', t: '실시간', ic: 'bolt' },
  { id: 'apps', t: '앱 연결', ic: 'plug' },
  { id: 'ads', t: '광고', ic: 'chart' },
  { id: 'mail', t: '메일', ic: 'log' },
  { h: '빌드' },
  { id: 'auth', t: 'Authentication', ic: 'users' },
  { id: 'rtdb', t: 'Realtime Database', ic: 'db' },
  { id: 'firestore', t: 'Firestore', ic: 'flame' },
  { id: 'storage', t: 'Storage', ic: 'folder' },
  { h: '보안 · 운영' },
  { id: 'keys', t: '키 관리', ic: 'key' },
  { id: 'audit', t: '활동 로그', ic: 'log' },
  { id: 'settings', t: '설정', ic: 'gear' },
];

let route = 'overview', modules = null, apps = DEFAULT_APPS, started = false;
const show = (id) => { ['view-loading', 'view-gate', 'view-app'].forEach((v) => { $('#' + v).hidden = v !== id; }); };
const gateErr = (m) => { const e = $('#gate-err'); e.textContent = m || ''; e.hidden = !m; };

// ---- 테마 (관리자 화면과 같은 저장 키) ----
function applyTheme(m) {
  if (m === 'light' || m === 'dark') document.documentElement.setAttribute('data-theme', m); else document.documentElement.removeAttribute('data-theme');
  try { m === 'system' ? localStorage.removeItem('pal_admin_theme') : localStorage.setItem('pal_admin_theme', m); } catch (e) {}
  $$('[data-theme-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeBtn === m)));
}
(function () {
  let m = 'system'; try { m = localStorage.getItem('pal_admin_theme') || 'system'; } catch (e) {}
  $$('[data-theme-btn]').forEach((b) => b.addEventListener('click', () => applyTheme(b.dataset.themeBtn)));
  applyTheme(m);
})();

// ---- 로그인 / 관리자 확인 ----
async function checkAdmin(user) {
  const snap = await rtdb.get(rtdb.ref(db, 'admins/' + user.uid));
  if (snap.val() !== true) return null;
  let role = null; try { role = (await rtdb.get(rtdb.ref(db, 'adminRoles/' + user.uid))).val(); } catch (e) {}
  const r = window.PalRoles.resolve(role);
  return { ...r, owner: r.grade === 'owner' };
}
async function onUser(user) {
  if (!user) { show('view-gate'); $('#btn-switch').hidden = true; return; }
  show('view-loading');
  try {
    const me = await checkAdmin(user);
    if (!me) { gateErr(`${user.email || '이 계정'} 은(는) 관리자로 등록되어 있지 않아요. 관리자 계정으로 다시 로그인해 주세요.`); $('#btn-switch').hidden = false; show('view-gate'); return; }
    gateErr(''); ctx.me = me; start(user);
  } catch (e) { gateErr('권한을 확인하지 못했어요. 잠시 후 다시 시도해 주세요. (' + (e.code || e.message) + ')'); $('#btn-switch').hidden = false; show('view-gate'); }
}
async function ssoLogin(prompt) {
  gateErr(''); const b = $('#btn-login'); b.disabled = true;
  try { await window.PalSSO.login({ popup: true, prompt }); } catch (e) { gateErr('로그인에 실패했어요. 다시 시도해 주세요.'); }
  b.disabled = false;
}
$('#btn-login').addEventListener('click', () => ssoLogin());
$('#btn-switch').addEventListener('click', async () => { await window.PalSSO.logout(); ssoLogin('login'); });
$('#btn-logout').addEventListener('click', () => { window.PalSSO.logout({ page: true, service: 'console' }); });

// ---- 화면 ----
const closeMenu = () => { $('#side').classList.remove('open'); $('#scrim').hidden = true; };
function buildNav() {
  const nav = $('#nav'); nav.textContent = '';
  NAV.forEach((i) => nav.appendChild(i.h
    ? h('div', { class: 'nav-h', text: i.h })
    : h('button', { type: 'button', class: 'nav-i', 'data-id': i.id, onclick: () => { location.hash = '#/' + i.id; closeMenu(); } }, h('span', { class: 'ic' }, ico(i.ic)), h('span', { text: i.t }))));
}
$('#btn-menu').addEventListener('click', () => { $('#side').classList.add('open'); $('#scrim').hidden = false; });
$('#scrim').addEventListener('click', closeMenu);

async function loadApps() {
  try {
    const v = (await rtdb.get(rtdb.ref(db, 'consoleApps'))).val() || {};
    apps = DEFAULT_APPS.concat(Object.entries(v).filter(([id]) => !DEFAULT_APPS.some((a) => a.id === id)).map(([id, a]) => ({ id, custom: true, name: a.name || id, path: a.path || '/' + id, icon: a.icon || 'box' })));
  } catch (e) { apps = DEFAULT_APPS; }
}

let renderSeq = 0;
async function render(force) {
  const seq = ++renderSeq;
  ctx.force = !!force;
  $$('.nav-i').forEach((b) => b.setAttribute('aria-current', b.dataset.id === route ? 'page' : 'false'));
  const root = $('#main'); root.textContent = ''; root.scrollTop = 0;
  const views = { overview: modules.a.overview, analytics: modules.a.analytics, realtime: modules.a.realtime, apps: modules.a.apps, ads: modules.ad.ads, mail: modules.m.mail, auth: modules.d.auth, rtdb: modules.d.rtdb, firestore: modules.d.firestore, storage: modules.d.storage, keys: modules.k.keys, audit: modules.k.audit, settings: modules.k.settings };
  const fn = views[route] || views.overview;
  root.appendChild(h('div', { class: 'spinner', style: 'margin:60px auto' }));
  const holder = h('div');
  try { await fn(holder, apps); } catch (e) { console.error(e); holder.appendChild(h('div', { class: 'warnbox', text: '화면을 불러오지 못했어요: ' + (e.message || e) })); }
  if (seq !== renderSeq) return; // 그 사이 다른 화면으로 이동했으면 버려요
  root.textContent = ''; root.appendChild(holder);
}
ctx.rerender = (force) => render(force);

function onHash() {
  const r = (location.hash.replace(/^#\/?/, '') || 'overview').split('/')[0];
  route = NAV.some((i) => i.id === r) ? r : 'overview';
  if (modules) render();
}
window.addEventListener('hashchange', onHash);

async function start(user) {
  $('#who').textContent = (user.email || user.displayName || '') + ' · ' + ctx.me.label;
  $('#proj-id').textContent = (app.options || {}).projectId || 'pal-inte-db';
  if (!started) {
    started = true; buildNav();
    modules = { a: analyticsModule(ctx), d: dataModule(ctx), k: keysModule(ctx) }; modules.ad = adsModule(ctx, modules.a); modules.m = mailModule(ctx);
  }
  show('view-app'); await loadApps();
  route = (location.hash.replace(/^#\/?/, '') || 'overview').split('/')[0];
  if (!NAV.some((i) => i.id === route)) route = 'overview';
  render();
}

// 로그인 상태는 홈페이지와 같은 Firebase Auth·PAL SSO 세션을 그대로 써요 (같은 주소에서 이미 로그인했다면 바로 들어와요)
P.onAuthStateChanged((user) => { if (user && started && ctx.me) return; if (!user) { ctx.me = null; started = false; } onUser(user); });
window.addEventListener('pal-idle-logout', () => { ctx.me = null; started = false; show('view-gate'); toast('활동이 없어 로그아웃됐어요'); });

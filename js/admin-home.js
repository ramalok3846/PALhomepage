// PAL 관리자 — 홈페이지(인덱스) 편집기
// - 로그인: 홈페이지와 같은 Firebase Auth (이메일/비밀번호, Google)
// - 권한: Realtime Database의 admins/{uid} === true 인 계정만 편집 가능
// - 저장: settings/home (게시본), settings/homeHistory (이전 버전 최근 20개)
// 렌더링은 메인 페이지와 같은 js/home-render.js를 써서 미리보기가 실제 화면과 같습니다.
import { app } from './firebase-init.js?v=20261214b';
import * as Photo from './profile-photo.js?v=20261129d';
import { getDatabase, ref, get, set, push, update, query, limitToLast } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const P = window.palAuth;

// 새 버전 알림: 열어 둔 관리자 화면이 예전 코드면(배포 뒤 새로고침 전, 앱 안 브라우저가 화면을 그대로 되살린 경우 등)
// 위에 '새로고침' 막대를 띄워요. 편집 중인 내용은 임시저장되니 새로고침해도 이어서 고칠 수 있어요.
(function watchNewVersion() {
  const tag = document.querySelector('script[src*="admin-home.js"]');
  const mine = tag && (tag.getAttribute('src').match(/[?&]v=([\w.-]+)/) || [])[1];
  if (!mine) return;
  let shown = false;
  const check = () => {
    if (shown || document.hidden) return;
    fetch(location.pathname + '?_=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' })
      .then((r) => (r.ok ? r.text() : ''))
      .then((html) => {
        const live = (html.match(/admin-home\.js\?v=([\w.-]+)/) || [])[1];
        if (!live || live === mine || shown) return;
        shown = true;
        const bar = document.createElement('div');
        bar.className = 'newver';
        bar.setAttribute('role', 'alert');
        const t = document.createElement('span');
        t.textContent = '관리자 화면이 새 버전으로 바뀌었어요. 새로고침해야 새 기능이 보여요.';
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = '새로고침';
        b.addEventListener('click', () => { location.replace(location.pathname + '?r=' + Date.now() + location.hash); });
        bar.append(t, b);
        document.body.prepend(bar);
      })
      .catch(() => {});
  };
  setTimeout(check, 4000);
  setInterval(check, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
})();
const db = getDatabase(app);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

// admin 서브도메인이 아닌 주소(미리보기·개발)에서 열렸는지 — 이때도 저장 대상은 실제 서비스 데이터입니다.
const ON_ADMIN_HOST = window.PalHosts ? window.PalHosts.isAdmin(location.hostname) : /^(admin\.|adminpalhomepage)/i.test(location.hostname);
if (!ON_ADMIN_HOST) $('#envbar').hidden = false;

const HOME_PATH = 'settings/home';
const HIST_PATH = 'settings/homeHistory';
const DRAFT_PATH = 'adminDrafts/home';   // 임시저장(관리자만 읽고 쓰는 곳)
const STATE_PATH = 'settings/homeState'; // 숨김/공개 상태(방문자 화면이 읽어요)
const HIST_KEEP = 20;
const DEFAULT_URL = '/js/home-default.json';

// ============================================================
// 공통 도우미
// ============================================================
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  (function add(list) {
    for (const c of list) {
      if (c == null || c === false) continue;
      if (Array.isArray(c)) add(c);
      else el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
  })(kids);
  return el;
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const uid8 = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const fmtTime = (ts) => {
  try { return new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ts)); }
  catch (e) { return String(ts); }
};

let toastTimer;
function toast(msg, kind) {
  const t = $('#toast');
  t.textContent = msg;
  t.dataset.k = kind || '';
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), kind === 'err' ? 5200 : 2600);
}


// 한 번 더 확인 창 (인덱스 불러오기 · 이전 버전 · 게시 · 로그아웃 · 계정 변경/삭제 등)
let confirmOpen = false;
function askConfirm({ title = '확인', message = '', okText = '확인', danger = false, requireText = '', noteLabel = '' } = {}) {
  if (confirmOpen) return Promise.resolve(false);
  confirmOpen = true;
  const root = $('#modal-confirm'), ok = $('#cf-ok'), cancel = $('#cf-cancel');
  const typeWrap = $('#cf-type-wrap'), typeIn = $('#cf-type');
  $('#cf-title').textContent = title;
  $('#cf-msg').textContent = message;
  ok.textContent = okText;
  ok.classList.toggle('danger', !!danger);
  ok.classList.toggle('btn-primary', !danger);
  typeWrap.hidden = !(requireText || noteLabel);
  typeIn.value = '';
  $('#cf-type-label').textContent = requireText ? `확인을 위해 "${requireText}" 를 그대로 입력해 주세요` : noteLabel;
  const prev = document.activeElement;
  ok.disabled = !!requireText;
  root.hidden = false;
  (requireText || noteLabel ? typeIn : cancel).focus();
  return new Promise((resolve) => {
    const done = (v) => {
      const noteVal = typeIn.value.trim().slice(0, 80);
      root.hidden = true; confirmOpen = false;
      ok.removeEventListener('click', onOk); cancel.removeEventListener('click', onNo);
      root.removeEventListener('mousedown', onBg); document.removeEventListener('keydown', onKey, true); typeIn.removeEventListener('input', onType);
      if (prev && prev.focus) try { prev.focus(); } catch (e) {}
      resolve(v && noteLabel ? { note: noteVal } : v);
    };
    const onOk = () => { if (!ok.disabled) done(true); };
    const onNo = () => done(false);
    const onBg = (e) => { if (e.target === root) done(false); };
    const onType = () => { if (requireText) ok.disabled = typeIn.value.trim() !== requireText; };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); done(false); }
      if (e.key === 'Enter' && document.activeElement !== cancel && document.activeElement.tagName !== 'TEXTAREA') { e.preventDefault(); onOk(); }
    };
    ok.addEventListener('click', onOk); cancel.addEventListener('click', onNo);
    root.addEventListener('mousedown', onBg); document.addEventListener('keydown', onKey, true); typeIn.addEventListener('input', onType);
  });
}

async function confirmLogout() {
  const unsaved = state && isDirtyAfterEdit && isDirty();
  if (await askConfirm({ title: '로그아웃할까요?', message: unsaved ? '게시하지 않은 변경사항이 있어요. 로그아웃하면 사라져요.' : '관리자 화면에서 로그아웃해요.', okText: '로그아웃', danger: unsaved })) P.signOut();
}

function authMessage(err) {
  const c = (err && err.code) || '';
  const map = {
    'auth/invalid-email': '이메일 형식이 올바르지 않아요.',
    'auth/missing-password': '비밀번호를 입력해 주세요.',
    'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않아요.',
    'auth/wrong-password': '이메일 또는 비밀번호가 맞지 않아요.',
    'auth/user-not-found': '이메일 또는 비밀번호가 맞지 않아요.',
    'auth/too-many-requests': '시도가 너무 많아요. 잠시 후 다시 해 주세요.',
    'auth/network-request-failed': '네트워크 연결을 확인해 주세요.',
    'auth/popup-closed-by-user': '로그인 창이 닫혔어요.',
    'auth/cancelled-popup-request': '로그인 창이 닫혔어요.',
    'auth/popup-blocked': '팝업이 차단됐어요. 팝업을 허용하고 다시 눌러 주세요.',
    'auth/unauthorized-domain': '이 주소는 Firebase 승인된 도메인에 등록되어 있지 않아요.',
    'auth/operation-not-allowed': 'Firebase 콘솔에서 이 로그인 방식이 꺼져 있어요.',
    'auth/user-disabled': '사용이 중지된 계정이에요.'
  };
  return map[c] || ('로그인 중 문제가 생겼어요' + (c ? ' (' + c + ')' : '') + '.');
}


// ============================================================
// 관리자 화면 테마 (시스템 / 라이트 / 다크)
// - 직접 고르면 이 브라우저에 저장되고(우선), 고른 적이 없으면 사이트의 기본 테마를 따라갑니다.
// ============================================================
const ADMIN_THEME_KEY = 'pal_admin_theme';
const ADMIN_SITE_THEME_KEY = 'pal_admin_site_theme';
let siteDefaultTheme = 'system';
const isMode = (v) => v === 'system' || v === 'light' || v === 'dark';
function getStoredAdminTheme() {
  try { const v = localStorage.getItem(ADMIN_THEME_KEY); return isMode(v) ? v : null; } catch (e) { return null; }
}
function paintAdminTheme(mode) {
  const de = document.documentElement;
  if (mode === 'light' || mode === 'dark') de.setAttribute('data-theme', mode); else de.removeAttribute('data-theme');
  $$('[data-admin-theme]').forEach((b) => {
    const on = b.dataset.adminTheme === mode;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  const L = { system: '시스템', light: '라이트', dark: '다크' };
  const note = $('#ma-theme-note');
  if (note) note.textContent = getStoredAdminTheme()
    ? `직접 고른 "${L[mode]}" 테마를 쓰고 있어요 (이 브라우저에만 저장).`
    : `사이트 기본 테마("${L[mode]}")를 따르고 있어요. 위에서 고르면 그 선택이 우선해요.`;
}
function setAdminTheme(mode) {
  try { localStorage.setItem(ADMIN_THEME_KEY, mode); } catch (e) {}
  paintAdminTheme(mode);
}
function followSiteTheme() {
  try { localStorage.removeItem(ADMIN_THEME_KEY); } catch (e) {}
  paintAdminTheme(siteDefaultTheme);
}
$$('[data-admin-theme]').forEach((b) => b.addEventListener('click', () => setAdminTheme(b.dataset.adminTheme)));
try { const v = localStorage.getItem(ADMIN_SITE_THEME_KEY); if (isMode(v)) siteDefaultTheme = v; } catch (e) {}
paintAdminTheme(getStoredAdminTheme() || siteDefaultTheme);

// ============================================================
// 사이트 설정(로고 · 이름 · 파비콘 · 기본 테마)을 관리자 화면에도 적용
// ============================================================
// 미리보기·편집 화면에서는 사이트 안 이미지(/css/..)를 실제 사이트 주소로 불러와서 보여줍니다.
// 미리보기의 사이트 안 이미지(/css/..)는 짝이 되는 일반 도메인에서 가져와요. (admin.ramalok.kr → ramalok.kr · adminpalhomepage.vercel.app → palhomepage.vercel.app)
const ASSET_BASE = 'https://' + ((window.PalHosts && window.PalHosts.generalFor(location.hostname)) || 'ramalok.kr');
const abs = (u) => { const v = window.PalHome.safeUrl(u); return v && v.charAt(0) === '/' ? ASSET_BASE + v : v; };
const SITE_CACHE_KEY = 'pal_admin_site_cache';
const SITE_URL = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/home.json';
function setMark(el, brand) {
  el.textContent = '';
  const logo = abs(brand.logo);
  el.classList.toggle('mark-img', !!logo);
  if (logo) el.appendChild(h('img', { src: logo, alt: '' }));
  else el.textContent = brand.mark || 'P';
}
// persist=true 는 "실제로 게시된 값"일 때만 — 다음 접속 때 바로 쓰는 캐시가 됩니다.
function applySiteBranding(raw, persist) {
  const n = window.PalHome.normalize(raw);
  const name = n.brand.name || 'PAL';
  $$('.js-brand-mark').forEach((el) => setMark(el, n.brand));
  $$('.js-brand-name').forEach((el) => (el.textContent = `${name} 관리자`));
  $$('.js-brand-name-up').forEach((el) => (el.textContent = `${name.toUpperCase()} ADMIN`));
  document.title = `${name} 관리자`;
  window.PalHome.setFavicon(n.meta.favicon);
  siteDefaultTheme = n.theme.mode;
  if (!getStoredAdminTheme()) paintAdminTheme(siteDefaultTheme);
  if (persist) {
    try { localStorage.setItem(ADMIN_SITE_THEME_KEY, siteDefaultTheme); localStorage.setItem(SITE_CACHE_KEY, JSON.stringify(raw)); } catch (e) {}
  }
}
// 로그인 전에도 공개 데이터(settings/home)로 로고·이름·파비콘·기본 테마를 보여줍니다.
(async function preloadBranding() {
  try { const c = JSON.parse(localStorage.getItem(SITE_CACHE_KEY) || 'null'); if (c) applySiteBranding(c, false); } catch (e) {}
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(SITE_URL, { cache: 'no-store', signal: ctrl.signal }); clearTimeout(t);
    const d = r.ok ? await r.json() : null;
    if (d && typeof d === 'object' && !state) applySiteBranding(d, true);
  } catch (e) { /* 공개 데이터를 못 읽어도 기본 모양으로 계속합니다 */ }
})();

// ============================================================
// 화면 전환
// ============================================================
const views = { loading: $('#view-loading'), gate: $('#view-gate'), denied: $('#view-denied'), app: $('#view-app') };
function show(name) {
  for (const [k, el] of Object.entries(views)) el.hidden = k !== name;
}

// ============================================================
// 로그인 게이트 (관리자 전용: 로그인만 있고 회원가입은 없습니다)
// ============================================================
const gMsg = $('#g-msg');
$('#host-chip').textContent = location.host || 'admin';

function gateNote(text, kind) {
  gMsg.hidden = !text;
  gMsg.textContent = text || '';
  gMsg.dataset.k = kind || 'err';
}
function gateBusy(on) {
  $$('#gate-card button').forEach((b) => (b.disabled = on));
}
// PAL 통합 로그인(SSO): 허브(www)의 /login 에서 로그인하면 이 화면이 로그인을 이어받아요.
//   팝업(기본) · 새 탭 · 이 창에서 이동(리다이렉트) 모두 같은 로그인 정보를 이어받고, 못 이어받으면 허브에서 직접 끌어와요(pull).
async function ssoLogin(how) {
  gateNote('');
  if (!window.PalSSO) return gateNote('통합 로그인을 불러오지 못했어요. 페이지를 새로고침해 주세요.');
  const opt = { service: 'admin', redirect: location.origin + location.pathname };
  if (how === 'go') { window.PalSSO.login(opt); return; } // 이 창에서 이동 — 돌아오면 #pal_sso 로 로그인을 이어받아요
  gateBusy(true);
  try {
    const r = await window.PalSSO.login(Object.assign({}, opt, how === 'tab' ? { tab: true } : { popup: true }));
    if (!r && !P.currentUser()) gateNote('로그인 창이 닫혔어요. 로그인하지 않았다면 다시 눌러 주세요.', 'info');
    else if (!P.currentUser()) gateNote('로그인은 됐지만 이 화면에 이어지지 못했어요. "로그인 상태 다시 확인"을 눌러 주세요.');
  } catch (err) {
    console.error(err);
    gateNote(err && err.message === 'session_not_connected' ? '로그인은 됐지만 이 화면에 이어지지 못했어요. "로그인 상태 다시 확인"을 눌러 주세요.' : authMessage(err));
  } finally { gateBusy(false); }
}
$('#g-sso').addEventListener('click', () => ssoLogin('popup'));
$('#g-sso-tab').addEventListener('click', () => ssoLogin('tab'));
$('#g-sso-go').addEventListener('click', () => ssoLogin('go'));
$('#g-pull').addEventListener('click', async () => {
  gateNote(''); gateBusy(true);
  try { const u = window.PalSSO && (await window.PalSSO.pull()); if (!u) gateNote('아직 PAL 로그인이 확인되지 않아요. 로그인 창에서 로그인을 끝낸 뒤 다시 눌러 주세요.', 'info'); }
  catch (e) { gateNote('확인하지 못했어요. 잠시 후 다시 시도해 주세요.'); }
  finally { gateBusy(false); }
});

// ============================================================
// 권한 확인
// ============================================================
let currentUser = null;
let appReady = false;

function showDenied(user, err) {
  $('#d-email').textContent = user.email || user.displayName || '이 계정';
  $('#d-uid').textContent = user.uid;
  const m = $('#d-msg');
  m.hidden = !err;
  m.dataset.k = 'err';
  m.textContent = err ? '권한을 확인하지 못했어요: ' + (err.message || err) : '';
  show('denied');
}
$('#d-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#d-uid').textContent); toast('UID를 복사했어요'); }
  catch (e) { toast('복사하지 못했어요. 직접 선택해서 복사해 주세요.', 'err'); }
});
$('#d-logout').addEventListener('click', () => confirmLogout());
$('#d-retry').addEventListener('click', () => { if (currentUser) check(currentUser); });

async function check(user) {
  show('loading');
  try {
    const snap = await get(ref(db, 'admins/' + user.uid));
    if (snap.val() === true) {
      let role = null;
      try { role = (await get(ref(db, 'adminRoles/' + user.uid))).val() || null; } catch (e) { role = null; } // 규칙 배포 전에는 읽을 수 없어요 → 기존처럼 최고관리자로 봅니다(실제 권한은 서버 규칙이 판단)
      me = window.PalRoles.resolve(role);
      await enterApp(user);
    }
    else showDenied(user);
  } catch (err) {
    console.error(err);
    showDenied(user, err);
  }
}

P.onAuthStateChanged((user) => {
  currentUser = user;
  if (!user) { appReady = false; show('gate'); return; }
  check(user);
});

// ============================================================
// 편집 상태
// ============================================================
let me = window.PalRoles.resolve(null); // 내 관리자 등급·권한
let activePage = 'live';  // 편집 중인 홈페이지: 'live'(공개 화면) 또는 시안 id
let activeName = '';
let pageStamp = 0;
let siteHidden = false;    // 홈페이지 숨김 중인지
let draftStamp = 0;        // 마지막 임시저장 시각
let state = null;          // 지금 편집 중인 내용(normalize 된 모양)
let savedStr = '';         // 마지막으로 게시된(또는 불러온) 내용의 JSON
let remoteStamp = 0;       // 불러올 때 서버에 있던 updatedAt (동시 수정 감지용)
let published = false;     // 서버에 게시본이 있는지
let busy = false;
let isDirtyAfterEdit = false; // 이 세션에서 사용자가 실제로 편집했는지

const N = (d) => window.PalHome.normalize(d, true); // 편집 상태에는 자동 추가 카드를 섞지 않아요
const clean = (s) => { const c = clone(N(s)); if (c.landing && window.PalLanding) c.landing = window.PalLanding.normalize(c.landing); return c; };
const isDirty = () => !published || JSON.stringify(clean(state)) !== savedStr;

function setStatus() {
  const chip = $('#status-chip');
  if (activePage !== 'live') {
    if (isDirty()) { chip.dataset.s = 'dirty'; chip.textContent = `시안 “${activeName}” · 저장 안 된 변경사항`; }
    else { chip.dataset.s = 'clean'; chip.textContent = `시안 “${activeName}” · 저장됨${pageStamp ? ' · ' + fmtTime(pageStamp) : ''}`; }
    $('#btn-publish').textContent = busy ? '저장 중…' : '저장';
    $('#btn-publish').disabled = busy || !isDirty() || !me.perms.edit;
    $('#btn-publish').title = '시안 저장 (공개 화면에는 영향이 없어요)';
    paintPagebar();
    return;
  }
  $('#btn-publish').textContent = busy ? '게시 중…' : '게시하기';
  paintPagebar();
  if (!published && !isDirtyAfterEdit) {
    chip.dataset.s = 'draft'; chip.textContent = '게시 전 (현재 인덱스 내용)';
  } else if (isDirty()) {
    chip.dataset.s = 'dirty'; chip.textContent = '게시되지 않은 변경사항' + (draftStamp ? ' · 임시저장 ' + new Date(draftStamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '');
  } else {
    chip.dataset.s = 'clean'; chip.textContent = '게시됨 · ' + (remoteStamp ? fmtTime(remoteStamp) : '');
  }
  if (siteHidden) chip.textContent += ' · 숨김 중';
  $('#btn-publish').disabled = busy || (published && !isDirty()) || !me.perms.publish;
  $('#btn-publish').title = me.perms.publish ? '' : '게시 권한이 없어요. 최고관리자에게 등급 변경을 요청하세요.';
}

// ============================================================
// 미리보기 (iframe)
// ============================================================
const frame = $('#pv-frame');
let frameReady = false;
// 미리보기 화면은 CSS/JS를 <style>/<script>로 직접 넣어서 만듭니다.
// (sandbox 안의 iframe은 쿠키 없이 다시 요청하므로, Vercel 미리보기 보호나 캐시 때문에 외부 파일을 못 받아 빈 화면이 되는 문제를 피합니다.)
let frameDocPromise = null;
async function fetchAsset(url, kind) {
  const r = await fetch(url, { credentials: 'same-origin', cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url} (${r.status})`);
  const text = await r.text();
  if (/^\s*<(!doctype|html)/i.test(text)) throw new Error(`${url} 대신 다른 페이지가 내려왔어요`);
  return text;
}
function loadFrameDoc() {
  if (!frameDocPromise) {
    frameDocPromise = Promise.all([fetchAsset('/css/home.css'), fetchAsset('/js/home-render.js'), fetchAsset('/css/auth.css').catch(() => ''), fetchAsset('/css/widgets.css').catch(() => ''), fetchAsset('/css/landing.css').catch(() => ''), fetchAsset('/js/landing-render.js').catch(() => '')]).then(([css, js, authCss, wCss, ldCss, ldJs]) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css">
<style>${css}
${wCss}
${authCss}
${ldCss}</style><style id="ld-style"></style></head><body class="is-preview"><div id="app"></div>
<script>${js.replace(/<\/script/gi, '<\\/script')}<\/script>
<script>${ldJs.replace(/<\/script/gi, '<\\/script')}<\/script>
<script>
var app = document.getElementById('app');
addEventListener('message', function (e) {
  var m = e.data;
  if (m && m.type === 'pal-home' && window.PalLanding) {
    var c = PalLanding.normalize(m.data && m.data.landing), L = PalLanding;
    document.body.className = 'ld is-preview';
    document.getElementById('ld-style').textContent = L.styleCss(c) + '.is-preview .banner{position:static}';
    var nav = '<a href="#">' + L.esc(c.nav.aboutLabel) + '</a>' + (c.nav.servicesLabel ? '<a href="#">' + L.esc(c.nav.servicesLabel) + '</a>' : '') + '<a href="#">' + L.esc(c.nav.newsLabel) + '</a>' + c.nav.links.map(function (l) { return '<a href="#">' + L.esc(l.label) + '</a>'; }).join('');
    var mark = c.brand.logo ? '<img src="' + L.esc(c.brand.logo.charAt(0) === '/' ? m.base + c.brand.logo : c.brand.logo) + '" alt="" style="width:100%;height:100%;object-fit:contain">' : L.esc(c.brand.mark);
    app.innerHTML = '<div class="bg" aria-hidden="true"><i class="b1"></i><i class="b2"></i><i class="b3"></i></div>' + L.bannerHtml(c) +
      '<header class="top" style="position:static"><div class="top-in"><a class="brand" href="#"><span class="mark">' + mark + '</span><span class="brand-name">' + L.esc(c.brand.name) + '</span></a><div class="top-r"><nav class="ld-nav">' + nav + '</nav><div class="auth-slot"><button type="button" class="auth-btn">로그인</button></div></div></div></header>' +
      '<main>' + L.mainHtml(c) + '</main>' + L.footerHtml(c);
    [].forEach.call(app.querySelectorAll('.rv'), function (x) { x.classList.add('in'); });
    try { if (window.PalHome && m.data) { var pb = document.createElement('div'); pb.className = 'ld-promo'; if (PalHome.promo(m.data, pb)) { var pm = app.querySelector('main'), pp = (m.data.promo && m.data.promo.position) || 'top', hs = pm.querySelector('.ld-hero'); if (pp === 'bottom') pm.appendChild(pb); else if (pp === 'middle' && hs) hs.after(pb); else pm.prepend(pb); } } } catch (e) {}
    return;
  }
  if (m && m.type === 'pal-home') {
    PalHome.mount(app, m.data, { preview: true, assetBase: m.base, onEdit: function (p) { parent.postMessage({ type: 'pal-edit', path: p }, '*'); } });
  }
  if (m && m.type === 'pal-theme') PalHome.applyTheme(m.mode);
});
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a,button,summary'); if (a) e.preventDefault();
  var t = e.target.closest && e.target.closest('[data-edit]');
  if (t) parent.postMessage({ type: 'pal-edit', path: 'lp:' + t.getAttribute('data-edit') }, '*');
}, true);
parent.postMessage({ type: 'pal-ready' }, '*');
<\/script></body></html>`).catch((err) => { frameDocPromise = null; throw err; });
  }
  return frameDocPromise;
}

let pvWatch = 0;
function pvError(msg) {
  $('#pv-error-msg').textContent = msg || '';
  $('#pv-error').hidden = false;
}
async function mountPreview() {
  frameReady = false;
  $('#pv-error').hidden = true;
  clearTimeout(pvWatch);
  try {
    frame.srcdoc = await loadFrameDoc();
    pvWatch = setTimeout(() => { if (!frameReady) pvError('미리보기 화면이 응답하지 않아요.'); }, 6000);
  } catch (err) {
    console.error(err);
    pvError('미리보기에 필요한 파일을 불러오지 못했어요: ' + (err.message || err));
  }
}
$('#pv-retry').addEventListener('click', mountPreview);

window.addEventListener('message', (e) => {
  if (e.source !== frame.contentWindow || !e.data) return;
  if (e.data.type === 'pal-ready') { frameReady = true; clearTimeout(pvWatch); $('#pv-error').hidden = true; pushPreview(); sendPreviewTheme(); }
  if (e.data.type === 'pal-edit') focusPath(String(e.data.path || ''));
});

let pvTheme = 'system';
function sendPreviewTheme() {
  if (frameReady) frame.contentWindow.postMessage({ type: 'pal-theme', mode: pvTheme }, '*');
}
$$('[data-pvtheme]').forEach((b) => b.addEventListener('click', () => {
  pvTheme = b.dataset.pvtheme;
  $$('[data-pvtheme]').forEach((x) => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
  sendPreviewTheme();
}));

let pvQueued = false;
function pushPreview() {
  if (!frameReady || !state || pvQueued) return;
  pvQueued = true;
  requestAnimationFrame(() => {
    pvQueued = false;
    frame.contentWindow.postMessage({ type: 'pal-home', data: clean(state), base: ASSET_BASE }, '*');
    sendPreviewTheme();
  });
}

function touch() {
  isDirtyAfterEdit = true;
  applySiteBranding(clean(state), false);
  pushPreview();
  setStatus();
  scheduleDraft();
}

// 임시저장: 편집을 멈추고 1.5초 뒤 adminDrafts/home 에 저장해요 (게시 전 내용은 방문자에게 보이지 않아요).
// 활동 기록(누가 무엇을 했는지): 중요한 작업마다 auditLog 에 한 줄 남겨요. 실패해도 작업은 막지 않아요.
function audit(action, target, detail) {
  try {
    if (!currentUser) return;
    set(push(ref(db, 'auditLog')), { ts: Date.now(), by: currentUser.email || currentUser.uid, uid: currentUser.uid, action, target: String(target || '').slice(0, 120), detail: String(detail || '').slice(0, 200), src: 'client' }).catch(() => {});
  } catch (e) { /* 기록 실패는 무시 */ }
}

let draftTimer = 0, draftOff = false;
function scheduleDraft() {
  if (!me.perms.edit || !state) return;
  if (activePage !== 'live') { clearTimeout(draftTimer); draftTimer = setTimeout(() => { if (isDirty()) savePage(true); }, 1500); return; } // 시안은 자동으로 시안 자체에 저장돼요
  if (draftOff) return;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(async () => {
    if (!isDirty()) return;
    try {
      const ts = Date.now();
      await set(ref(db, DRAFT_PATH), { ts, by: { uid: currentUser.uid, email: currentUser.email || '' }, data: clean(state) });
      draftStamp = ts; setStatus();
    } catch (e) { if (/permission|PERMISSION/i.test(String(e && (e.code || e.message)))) draftOff = true; /* 규칙이 아직 배포 전이면 임시저장만 건너뜁니다 */ }
  }, 1500);
}

// ============================================================
// 입력 도우미
// ============================================================
const urlOk = (u) => !u || !!window.PalHome.safeUrl(u);
const URL_HINT = '/ 로 시작하는 사이트 안 주소이거나 https:// 로 시작하는 주소여야 해요.';

function field(label, get_, set_, o = {}) {
  const input = o.rows
    ? h('textarea', { rows: o.rows, placeholder: o.ph || '' })
    : h('input', { type: o.type || 'text', placeholder: o.ph || '', maxlength: o.max, inputmode: o.mode });
  input.value = get_() || '';
  const hint = h('small', { class: 'hint', hidden: true });
  const upd = () => {
    if (o.url) {
      const bad = !urlOk(input.value.trim());
      hint.hidden = !bad;
      hint.textContent = bad ? URL_HINT : '';
      input.classList.toggle('is-bad', bad);
    }
  };
  input.addEventListener('input', () => { set_(input.value); upd(); if (o.onInput) o.onInput(input.value); touch(); });
  upd();
  return h('label', { class: 'fld' + (o.cls ? ' ' + o.cls : '') }, h('span', null, label), input,
    o.help ? h('small', { class: 'help', text: o.help }) : null, hint);
}

// 연결된 서비스 중 카드에 없는 것을 찾아 페이지의 제목·설명·아이콘을 읽어 와요 (읽지 못하면 기본 목록 값을 써요)
async function fetchConnectedServices(items) {
  const urlKey = (u) => String(u || '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
  const have = new Set(items.map((it) => urlKey(it.url)));
  const ids = new Set(items.map((it) => it.id));
  const miss = (window.PalConnected || []).filter((c) => c && c.url && !have.has(urlKey(c.url)) && !ids.has(c.id));
  const read = async (c) => {
    const out = { id: c.id, url: c.url, name: c.name, desc: c.desc || '', image: c.image || '', ok: false, why: '' };
    try {
      const r = await (await fetch('/_pal/route-check?path=' + encodeURIComponent(c.url), { cache: 'no-store' })).json();
      out.ok = !!r.ok; out.why = r.ok ? '' : (r.status || r.error || '연결 실패');
      if (r.ok) {
        if (!out.name && r.title) out.name = r.title.split(/\s[—–|·-]\s/)[0].slice(0, 40);
        if (!out.desc && r.desc) out.desc = r.desc.slice(0, 60);
        if (!out.image && /^(\/|https:)/.test(r.icon || '') && !/^\/\//.test(r.icon || '')) out.image = r.icon;
      }
    } catch (e) { out.why = '확인 실패'; }
    return out;
  };
  const all = await Promise.all(miss.map(read));
  all.skipped = all.filter((x) => !x.ok);
  const good = all.filter((x) => x.ok); good.skipped = all.skipped;
  return good;
}

function toggle(label, get_, set_) {
  const cb = h('input', { type: 'checkbox' });
  cb.checked = !!get_();
  cb.addEventListener('change', () => { set_(cb.checked); touch(); });
  return h('label', { class: 'sw' }, cb, h('i', { 'aria-hidden': 'true' }), h('span', { text: label }));
}

// 섹션 아이콘: 이모지는 기기·글꼴에 따라 깨져 보여서 SVG로 그립니다 (고정 문자열만 사용)
const SEC_ICONS = {
  banner: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
  brand: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M10 16V8h3a2.5 2.5 0 0 1 0 5h-3"/>',
  hero: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  services: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  footer: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 15h18"/>',
  meta: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.2-4.2"/>',
  theme: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor"/>',
  gate: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  auth: '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.2-4.2"/>',
  features: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  faq: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
  consult: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  promo: '<rect x="2.5" y="5" width="19" height="12" rx="3"/><path d="M6 20.5h.01M10 20.5h4M18 20.5h.01"/>'
};
function secIcon(id) {
  const sp = h('span', { class: 'ci', 'aria-hidden': 'true' });
  sp.innerHTML = '<svg viewBox="0 0 24 24">' + (SEC_ICONS[id] || SEC_ICONS.hero) + '</svg>';
  return sp;
}

// ---------- 자동 요약 (서버·AI 없이 브라우저에서 바로 동작하는 문장 추출 방식) ----------
function plainText(t) { return String(t || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim(); }
function summarize(text, max) {
  const t = plainText(text);
  if (t.length <= max) return t;
  const sents = t.match(/[^.!?。]+(?:[.!?。]+|$)/g) || [t];
  let out = '';
  for (const raw of sents) {
    const sn = raw.trim();
    if (!sn) continue;
    if (!out) {
      if (sn.length <= max) out = sn; else break;
    } else if ((out + ' ' + sn).length <= max) out += ' ' + sn;
    else break;
  }
  if (out) return out;
  // 첫 문장부터 너무 길면: 쉼표/공백 기준으로 자르고 말줄임
  const cut = t.slice(0, max - 1);
  const k = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(' '));
  return (k > max * 0.5 ? cut.slice(0, k) : cut).replace(/[,\s]+$/, '') + '…';
}
function setFieldValue(root, label, value) {
  const f = $$('label.fld', root).find((l) => l.firstChild && l.firstChild.textContent === label);
  const inp = f && $('input,textarea', f);
  if (!inp) return false;
  inp.value = value;
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

function section(id, icon, title, body, open) {
  const d = h('details', { class: 'card', 'data-sec': id },
    h('summary', null, secIcon(id), h('b', { text: title }), h('i', { class: 'chev', 'aria-hidden': 'true' })),
    h('div', { class: 'card-body' }, body));
  if (open) d.open = true;
  return d;
}

function moveIn(list, i, dir) {
  const j = i + dir;
  if (j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j], list[i]];
  return true;
}

// 선택 상자 (options: [[값, 글자], ...])
function choice(label, options, get_, set_, o = {}) {
  const sel = h('select', null, options.map(([v, t]) => h('option', { value: v, text: t })));
  sel.value = get_();
  sel.addEventListener('change', () => { set_(sel.value); if (o.onChange) o.onChange(sel.value); touch(); });
  return h('label', { class: 'fld' }, h('span', null, label), sel, o.help ? h('small', { class: 'help', text: o.help }) : null);
}
// 색 고르기 (색 상자 + #코드 입력)
function colorField(label, get_, set_) {
  const pick = h('input', { type: 'color', class: 'clr-pick', 'aria-label': label + ' 고르기' });
  const txt = h('input', { type: 'text', maxlength: 7, placeholder: '#6C5BD0', 'aria-label': label + ' 코드' });
  pick.value = txt.value = get_();
  pick.addEventListener('input', () => { txt.value = pick.value.toUpperCase(); set_(txt.value); touch(); });
  txt.addEventListener('input', () => { const v = txt.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) { pick.value = v; set_(v); touch(); } });
  return h('div', { class: 'fld' }, h('span', null, label), h('div', { class: 'clr-row' }, pick, txt));
}

// ============================================================
// 편집 폼
// ============================================================
const openItems = new Set();

// 목록 편집기: 항목마다 입력 칸(spec)을 보여주고 위·아래·삭제·추가를 지원해요.
function listEditor(arr, specs, addLabel, blank) {
  const box = h('div', { class: 'list' });
  const render = () => {
    box.textContent = '';
    arr.forEach((it, i) => {
      const row = h('div', { class: 'row le-row' },
        h('div', { class: 'le-fields' }, specs.map((sp) => field(sp.label, () => it[sp.key], (v) => (it[sp.key] = v), { rows: sp.rows, ph: sp.ph, url: sp.url, max: sp.max }))),
        h('div', { class: 'row-btns' },
          h('button', { type: 'button', class: 'ib', title: '위로', 'aria-label': '위로', text: '↑', disabled: i === 0, onclick: () => { moveIn(arr, i, -1); render(); touch(); } }),
          h('button', { type: 'button', class: 'ib', title: '아래로', 'aria-label': '아래로', text: '↓', disabled: i === arr.length - 1, onclick: () => { moveIn(arr, i, 1); render(); touch(); } }),
          h('button', { type: 'button', class: 'ib ib-danger', title: '삭제', 'aria-label': '삭제', text: '✕', onclick: () => { arr.splice(i, 1); render(); touch(); } })));
      box.appendChild(row);
    });
    box.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: addLabel, onclick: () => { arr.push(Object.assign({}, blank)); render(); touch(); const f = $$('input,textarea', box).slice(-specs.length)[0]; if (f) f.focus(); } }));
  };
  render();
  return box;
}


// 코드 페이지 편집기: HTML · CSS · JS 를 직접 작성해요. 방문자 화면에서는 보안 샌드박스 안에서만 실행돼요.
function codeCard() {
  const s = state;
  const canCode = !!me.perms.code;
  let tab = 'html';
  const ta = h('textarea', { spellcheck: 'false', 'aria-label': '코드 입력', disabled: !canCode });
  const tabs = h('div', { class: 'code-tabs', role: 'tablist' });
  let t = 0;
  const soon = () => { clearTimeout(t); t = setTimeout(() => touch(), 350); }; // 입력할 때마다 미리보기를 새로 그리지 않도록 잠깐 기다려요
  const paint = () => {
    ta.value = s.code[tab] || '';
    tabs.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.t === tab); b.setAttribute('aria-selected', String(b.dataset.t === tab)); });
  };
  [['html', 'HTML'], ['css', 'CSS'], ['js', 'JavaScript']].forEach(([k, label]) => tabs.appendChild(h('button', { type: 'button', 'data-t': k, role: 'tab', text: label, onclick: () => { tab = k; paint(); } })));
  ta.addEventListener('input', () => { s.code[tab] = ta.value; soon(); });
  ta.addEventListener('keydown', (e) => { // Tab 키로 들여쓰기
    if (e.key === 'Tab' && !e.shiftKey && canCode) { e.preventDefault(); const a = ta.selectionStart, b = ta.selectionEnd; ta.setRangeText('  ', a, b, 'end'); s.code[tab] = ta.value; soon(); }
  });
  paint();
  return section('code', '', '코드 (HTML · CSS · JS)', [
    h('div', { class: 'code-warn', text: canCode ? '이 코드는 방문자 화면의 보안 샌드박스(iframe) 안에서 실행돼요. 이 사이트의 로그인 정보·저장소에는 접근할 수 없지만, 외부로 요청을 보내거나 화면을 마음대로 꾸밀 수 있어요. 신뢰할 수 있는 코드만 넣고, 서비스 링크는 <a href="/주소" target="_top"> 처럼 target="_top" 으로 열어 주세요.' : '코드 페이지를 고치려면 "코드 페이지 작성" 권한이 필요해요. (보기만 할 수 있어요)' }),
    tabs, h('div', { class: 'code-ed' }, ta)
  ], true);
}

// 큰 배너(슬라이드) 편집: 배너마다 문구·버튼·그림·배경 색을 정하고, 전체 위치·높이·자동 넘김을 정해요.
const openSlides = new Set();
function promoCard() {
  const STY = window.PalHome.PROMO_STYLES;
  // 브라우저에 예전 렌더러(home-render.js)가 남아 있으면 배너 정보를 몰라요 → 편집기 전체가 멈추지 않게 안내만 보여줘요
  if (!STY || !state.promo) {
    return section('promo', '', '큰 배너 (슬라이드)', [h('p', { class: 'hint', text: '화면 파일이 예전 버전이에요. 새로고침(Ctrl+Shift+R, 휴대폰은 새로고침)한 뒤 다시 열어 주세요.' })]);
  }
  const p = state.promo;
  const box = h('div', { class: 'list' });
  const render = () => {
    box.textContent = '';
    p.slides.forEach((x, i) => {
      if (!x.__k) Object.defineProperty(x, '__k', { value: uid8(), enumerable: false });
      const sw = h('span', { class: 'pm-sw' });
      const paintSw = () => { sw.style.background = `linear-gradient(${x.angle}deg, ${x.c1}, ${x.c2})`; };
      paintSw();
      const nameEl = h('b', { class: 'it-name', text: x.title || '(제목 없음)' });
      const vis = h('input', { type: 'checkbox' });
      vis.checked = x.visible !== false;
      vis.addEventListener('change', () => { x.visible = vis.checked; d.classList.toggle('is-off', !x.visible); touch(); });
      const stop = (e) => e.stopPropagation();
      const btn = (txt, title, fn, extra) => h('button', { type: 'button', class: 'ib' + (extra ? ' ' + extra : ''), title, 'aria-label': title, text: txt, onclick: (e) => { e.preventDefault(); e.stopPropagation(); fn(); } });
      const custom = h('div', { class: 'grid2', hidden: x.style !== 'custom' },
        colorField('시작 색', () => x.c1, (v) => { x.c1 = v; paintSw(); }),
        colorField('끝 색', () => x.c2, (v) => { x.c2 = v; paintSw(); }));
      const d = h('details', { class: 'item' + (x.visible === false ? ' is-off' : '') },
        h('summary', null, sw, nameEl, h('span', { class: 'it-tools', onclick: stop },
          h('label', { class: 'sw sw-sm', title: '홈페이지에 표시', onclick: stop }, vis, h('i', { 'aria-hidden': 'true' })),
          btn('↑', '위로', () => { if (moveIn(p.slides, i, -1)) { render(); touch(); } }),
          btn('↓', '아래로', () => { if (moveIn(p.slides, i, 1)) { render(); touch(); } }),
          btn('🗑', '삭제', () => { if (confirm(`"${x.title || '이 배너'}" 배너를 삭제할까요?`)) { p.slides.splice(i, 1); render(); touch(); } }, 'ib-danger'))),
        h('div', { class: 'item-body' },
          h('div', { class: 'grid2' },
            field('작은 라벨 (선택)', () => x.tag, (v) => (x.tag = v), { max: 20, ph: '신규 · 이벤트' }),
            field('큰 제목', () => x.title, (v) => (x.title = v), { max: 60, onInput: (v) => (nameEl.textContent = v || '(제목 없음)') })),
          field('설명 (선택)', () => x.text, (v) => (x.text = v), { rows: 2 }),
          h('div', { class: 'grid2' },
            field('버튼 글자 (선택)', () => x.btnLabel, (v) => (x.btnLabel = v), { max: 20, ph: '바로가기' }),
            field('누르면 이동할 주소 (선택)', () => x.url, (v) => (x.url = v), { url: true, ph: '/bbald_ai', help: '주소만 넣고 버튼 글자를 비우면 배너 전체가 링크가 돼요.' })),
          h('div', { class: 'sub-h', text: '통이미지 배너 (선택)' }),
          field('배너 이미지 주소', () => x.full, (v) => (x.full = v), { url: true, ph: 'https://…/banner.png', help: '넣으면 아래 문구·색 대신 이 이미지 한 장이 배너 전체를 채워요(가장자리는 잘릴 수 있어요). 권장: 가운데·아래 위치 2160×560, 맨 위 위치 2560×560. 위의 "누르면 이동할 주소"로 링크돼요. 큰 제목은 화면 낭독용 설명으로 쓰여요.' }),
          field('휴대폰용 배너 이미지 주소 (선택)', () => x.fullMobile, (v) => (x.fullMobile = v), { url: true, ph: 'https://…/banner-m.png', help: '휴대폰 화면(560px 이하)에서 대신 보여줄 이미지. 권장 1080×660.' }),
          h('div', { class: 'sub-h', text: '디자인' }),
          h('div', { class: 'grid2' },
            choice('배경 색', Object.keys(STY).map((k) => [k, STY[k].label]), () => x.style, (v) => {
              x.style = v;
              if (v !== 'custom') { x.c1 = STY[v].c1; x.c2 = STY[v].c2; x.ink = STY[v].ink; render(); return; }
              custom.hidden = false; paintSw();
            }),
            choice('글자 색', [['light', '흰 글자'], ['dark', '어두운 글자']], () => x.ink, (v) => (x.ink = v))),
          custom,
          h('div', { class: 'grid2' },
            choice('그라데이션 방향', [['90', '왼쪽 → 오른쪽'], ['120', '대각선 ↘'], ['180', '위 → 아래'], ['45', '대각선 ↗']], () => String(x.angle), (v) => { x.angle = Number(v); paintSw(); }),
            choice('글자 정렬', [['left', '왼쪽 (그림은 오른쪽)'], ['center', '가운데 (그림 숨김)']], () => x.align, (v) => (x.align = v))),
          field('오른쪽 그림 주소 (선택)', () => x.image, (v) => (x.image = v), { url: true, ph: '/css/bbald-icon.png', help: '서비스 아이콘·일러스트 등. 정사각형 PNG가 잘 어울려요.' }),
          field('배경 사진 주소 (선택)', () => x.bgImage, (v) => (x.bgImage = v), { url: true, ph: 'https://…/photo.jpg', help: '넣으면 색 대신 사진이 깔리고, 글자가 잘 보이게 살짝 어둡게(또는 밝게) 덮어요.' })));
      d.open = openSlides.has(x.__k);
      d.addEventListener('toggle', () => { d.open ? openSlides.add(x.__k) : openSlides.delete(x.__k); });
      box.appendChild(d);
    });
    box.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '+ 배너 추가', onclick: () => {
      const x = { visible: true, tag: '', title: '새 배너', text: '', btnLabel: '', url: '', image: '', bgImage: '', full: '', fullMobile: '', style: 'indigo', c1: STY.indigo.c1, c2: STY.indigo.c2, angle: 120, ink: 'light', align: 'left' };
      p.slides.push(x); render(); touch();
      const last = box.querySelectorAll(':scope > details'); const el = last[last.length - 1]; if (el) { el.open = true; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    } }));
  };
  render();
  return section('promo', '', '큰 배너 (슬라이드)', [
    toggle('큰 배너 표시', () => p.enabled, (v) => (p.enabled = v)),
    h('div', { class: 'grid2' },
      choice('위치', [['top', '맨 위 (헤더 바로 아래, 화면 너비 가득)'], ['middle', '가운데 (메인 안내 아래)'], ['bottom', '바로가기 아래']], () => p.position, (v) => (p.position = v)),
      choice('높이', [['s', '낮게'], ['m', '보통'], ['l', '높게']], () => p.height, (v) => (p.height = v))),
    h('div', { class: 'grid2' },
      toggle('자동으로 넘기기', () => p.autoplay, (v) => (p.autoplay = v)),
      choice('넘기는 간격', [3, 4, 5, 6, 8, 10, 15].map((n) => [String(n), n + '초']), () => String(p.interval), (v) => (p.interval = Number(v)))),
    h('small', { class: 'help', style: 'display:block;margin:-4px 0 12px', text: '배너가 2개 이상이면 화살표·점·밀어서 넘기기가 생겨요. 방문자가 마우스를 올리면 자동 넘김이 잠시 멈춰요.' }),
    box
  ], true);
}

// ============================================================
// 새 첫 화면(랜딩) 편집기 — settings/home/landing 에 저장돼요
// ============================================================
['banner', 'brand', 'hero', 'footer', 'theme', 'services', 'faq', 'meta'].forEach((k) => { SEC_ICONS['lp-' + k] = SEC_ICONS[k]; });
SEC_ICONS['lp-sec'] = SEC_ICONS.features;
SEC_ICONS['lp-nav'] = SEC_ICONS.services;

function lpRows(arr, renderRow, addLabel, blank, max) {
  const box = h('div', { class: 'list' });
  const render = () => {
    box.textContent = '';
    arr.forEach((it, i) => {
      box.appendChild(h('div', { class: 'row le-row' },
        h('div', { class: 'le-fields' }, renderRow(it, i)),
        h('div', { class: 'row-btns' },
          h('button', { type: 'button', class: 'ib', title: '위로', 'aria-label': '위로', text: '↑', disabled: i === 0, onclick: () => { moveIn(arr, i, -1); render(); touch(); } }),
          h('button', { type: 'button', class: 'ib', title: '아래로', 'aria-label': '아래로', text: '↓', disabled: i === arr.length - 1, onclick: () => { moveIn(arr, i, 1); render(); touch(); } }),
          h('button', { type: 'button', class: 'ib ib-danger', title: '삭제', 'aria-label': '삭제', text: '✕', onclick: () => { arr.splice(i, 1); render(); touch(); } }))));
    });
    if (!max || arr.length < max) box.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: addLabel, onclick: () => { arr.push(JSON.parse(JSON.stringify(blank))); render(); touch(); } }));
  };
  render();
  return box;
}
const lpIcons = () => window.PalLanding.ICON_LIST.map((k) => [k, k === 'none' ? '없음' : k]);
const lpBtns = (arr) => lpRows(arr, (b) => [
  h('div', { class: 'grid2' },
    field('버튼 글자', () => b.label, (v) => (b.label = v), { max: 40 }),
    choice('모양', [['primary', '진하게'], ['ghost', '테두리']], () => b.style, (v) => (b.style = v))),
  field('이동 주소', () => b.url, (v) => (b.url = v), { ph: '/support · #about · login(로그인 창)', help: '로그인 창을 열려면 login 이라고 적어요.' })
], '버튼 추가', { label: '새 버튼', url: '/', style: 'primary' }, 3);

function lpSectionBody(sec, rerender) {
  if (['hero', 'promo', 'video'].includes(sec.type)) return [toggle('화면에 표시', () => sec.on, (v) => (sec.on = v)), h('p', { class: 'help', text: sec.type === 'hero' ? '맨 위 큰 화면(제목·설명·버튼)이 나오는 자리예요. 위아래로 옮기면 화면 순서가 바뀌어요. 내용은 위 "맨 위 큰 화면"에서 고쳐요.' : sec.type === 'promo' ? '큰 배너(슬라이드)가 나오는 자리예요. 위아래로 옮기면 그 순서에 나와요. 배너 내용은 "큰 배너" 설정에서 고쳐요. (이 자리를 넣지 않으면 기존 "위치" 설정을 따라요)' : '소개 영상이 나오는 자리예요. 위아래로 옮기면 그 순서에 나와요. 켜기·끄기는 광고 설정의 "소개 영상"에서 해요.' })];
  const out = [
    h('div', { class: 'grid2' },
      toggle('화면에 표시', () => sec.on, (v) => (sec.on = v)),
      toggle('배경 띠 넣기', () => sec.alt, (v) => (sec.alt = v))),
    field('제목', () => sec.title, (v) => (sec.title = v), { rows: 2, help: '줄을 바꾸면 화면에서도 줄이 바뀌어요.' }),
    field('본문 (빈 줄로 문단 나누기)', () => sec.paragraphs.join('\n\n'), (v) => (sec.paragraphs = v.split(/\n{2,}/)), { rows: 4, help: '**굵게**, [글자](/주소) 를 쓸 수 있어요.' }),
    h('div', { class: 'grid2' },
      colorField('배경색', () => sec.bg || '#FFFFFF', (v) => (sec.bg = v)),
      colorField('글자색', () => sec.color || '#1B2030', (v) => (sec.color = v))),
    h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '구역 색을 기본으로', onclick: () => { sec.bg = ''; sec.color = ''; if (rerender) rerender(); touch(); } }),
    h('div', { class: 'grid2' },
      choice('글 정렬', [['', '기본'], ['left', '왼쪽'], ['center', '가운데']], () => sec.align, (v) => (sec.align = v)),
      choice('카드 줄 수', [['0', '자동'], ['2', '2칸'], ['3', '3칸'], ['4', '4칸']], () => String(sec.cols), (v) => (sec.cols = Number(v)))),
    rangeField('위아래 여백 (0=기본)', () => sec.pad, (v) => (sec.pad = v), 0, 200, 'px'),
    h('div', { class: 'grid2' },
      toggle('폰에서 숨기기', () => sec.hideM, (v) => (sec.hideM = v)),
      toggle('컴퓨터에서 숨기기', () => sec.hideD, (v) => (sec.hideD = v))),
    field('주소 이름 (#이동용, 영문·숫자)', () => sec.id, (v) => (sec.id = v.replace(/[^\w-]/g, '')), { max: 30 })
  ];
  if (sec.type === 'cards') out.push(h('div', { class: 'fld' }, h('span', { text: '카드' })), lpRows(sec.items, (c) => [
    h('div', { class: 'grid2' },
      choice('아이콘', lpIcons(), () => c.icon, (v) => (c.icon = v)),
      field('제목', () => c.title, (v) => (c.title = v), { max: 80 })),
    field('설명', () => c.text, (v) => (c.text = v), { rows: 3 }),
    field('카드 전체 링크 (선택)', () => c.url, (v) => (c.url = v), { url: true, ph: '/pal-canva' })
  ], '카드 추가', { icon: 'star', title: '새 카드', text: '', url: '' }, 12));
  if (sec.type === 'steps') out.push(h('div', { class: 'fld' }, h('span', { text: '단계' })), lpRows(sec.items, (c) => [
    field('제목', () => c.title, (v) => (c.title = v), { max: 120 }), field('설명', () => c.text, (v) => (c.text = v), { rows: 2 })
  ], '단계 추가', { title: '새 단계', text: '' }, 20));
  if (sec.type === 'faq') out.push(h('div', { class: 'fld' }, h('span', { text: '질문과 답' })), lpRows(sec.items, (c) => [
    field('질문', () => c.title, (v) => (c.title = v), { max: 120 }), field('답', () => c.text, (v) => (c.text = v), { rows: 3 })
  ], '질문 추가', { title: '새 질문', text: '' }, 20));
  if (sec.type === 'cta') out.push(h('div', { class: 'fld' }, h('span', { text: '버튼' })), lpBtns(sec.buttons));
  return out;
}

function buildLanding(ed) {
  const s = state;
  if (!s.landing) {
    ed.appendChild(h('div', { class: 'card', 'data-sec': 'lp-start' }, h('div', { class: 'card-body' },
      h('b', { text: '새 첫 화면 편집' }),
      h('p', { class: 'help', text: '지금 홈페이지의 첫 화면(배너·소개·카드·질문·하단·색)을 이 화면에서 모두 고칠 수 있어요. 시작하면 현재 화면 내용이 그대로 채워져요. 게시하기 전에는 방문자에게 보이지 않아요.' }),
      h('button', { type: 'button', class: 'btn btn-primary', text: '현재 첫 화면으로 편집 시작', onclick: () => { s.landing = window.PalLanding.clone(window.PalLanding.DEFAULT); touch(); buildForm(); } }))));
    return;
  }
  const L = s.landing = window.PalLanding.normalize(s.landing);
  const P = window.PalLanding;

  ed.appendChild(h('div', { class: 'card', 'data-sec': 'lp-top' }, h('div', { class: 'card-body' },
    toggle('편집한 첫 화면 사용 (끄면 기본 화면)', () => L.on, (v) => (L.on = v)),
    h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '리셋 (기본 화면으로 되돌리기)', onclick: () => { if (confirm('첫 화면 편집 내용을 모두 지우고 기본값으로 되돌릴까요? (게시 전까지는 되돌릴 수 있어요)')) { s.landing = window.PalLanding.clone(window.PalLanding.DEFAULT); touch(); buildForm(); } } }))));

  ed.appendChild(section('lp-banner', '', '상단 공지 배너', [
    toggle('배너 표시', () => L.banner.on, (v) => (L.banner.on = v)),
    toggle('방문자가 닫을 수 있게', () => L.banner.closable, (v) => (L.banner.closable = v)),
    field('굵은 제목', () => L.banner.title, (v) => (L.banner.title = v), { max: 80 }),
    field('안내 문구', () => L.banner.text, (v) => (L.banner.text = v), { rows: 3 }),
    h('div', { class: 'grid2' },
      field('링크 글자', () => L.banner.linkLabel, (v) => (L.banner.linkLabel = v), { max: 30 }),
      field('링크 주소', () => L.banner.linkUrl, (v) => (L.banner.linkUrl = v), { url: true, ph: '/integration' })),
    h('div', { class: 'grid2' },
      colorField('배너 배경색', () => L.banner.bg || '#6C5BD0', (v) => (L.banner.bg = v)),
      colorField('배너 글자색', () => L.banner.color || '#FFFFFF', (v) => (L.banner.color = v))),
    h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '배너 색을 기본으로', onclick: () => { L.banner.bg = ''; L.banner.color = ''; buildForm(); touch(); } }),
    field('배너 번호', () => L.banner.id, (v) => (L.banner.id = v.replace(/[^\w-]/g, '')), { help: '내용을 바꾸고 이 번호도 바꾸면, 전에 닫았던 방문자에게도 다시 보여요.' })
  ]));

  ed.appendChild(section('lp-brand', '', '로고 · 위쪽 메뉴', [
    h('div', { class: 'grid2' },
      field('로고 이름', () => L.brand.name, (v) => (L.brand.name = v), { max: 30 }),
      field('로고 글자(1~2자)', () => L.brand.mark, (v) => (L.brand.mark = v), { max: 3 })),
    field('로고 이미지 주소 (선택)', () => L.brand.logo, (v) => (L.brand.logo = v), { url: true, ph: '/css/로고.png', help: '넣으면 글자 대신 이미지를 써요.' }),
    h('div', { class: 'grid2' },
      field('소개 메뉴 글자', () => L.nav.aboutLabel, (v) => (L.nav.aboutLabel = v), { max: 20, help: '비우면 메뉴에서 빠져요.' }),
      field('소개 메뉴 주소', () => L.nav.aboutUrl, (v) => (L.nav.aboutUrl = v), { ph: '#about' })),
    h('div', { class: 'grid2' },
      field('서비스 메뉴 글자', () => L.nav.servicesLabel, (v) => (L.nav.servicesLabel = v), { max: 20 }),
      field('소식 메뉴 글자', () => L.nav.newsLabel, (v) => (L.nav.newsLabel = v), { max: 20 })),
    field('소식 메뉴 주소', () => L.nav.newsUrl, (v) => (L.nav.newsUrl = v), { ph: '/notice' }),
    h('div', { class: 'fld' }, h('span', { text: '메뉴 더하기' })),
    lpRows(L.nav.links, (l) => [h('div', { class: 'grid2' }, field('글자', () => l.label, (v) => (l.label = v), { max: 20 }), field('주소', () => l.url, (v) => (l.url = v), { ph: '/support' }))], '메뉴 추가', { label: '새 메뉴', url: '/' }, 8),
    h('div', { class: 'fld' }, h('span', { text: '서비스 메뉴 목록 (비워 두면 기본 목록)' })),
    lpRows(L.nav.services, (l) => [
      h('div', { class: 'grid2' }, field('이름', () => l.name, (v) => (l.name = v), { max: 30 }), field('주소', () => l.url, (v) => (l.url = v), { ph: '/pal-canva' })),
      field('한 줄 설명', () => l.desc, (v) => (l.desc = v), { max: 60 })], '서비스 추가', { name: '새 서비스', url: '/', desc: '' }, 12)
  ]));

  ed.appendChild(section('lp-hero', '', '맨 위 큰 화면', [
    toggle('표시', () => L.hero.on, (v) => (L.hero.on = v)),
    field('고정 문구 (큰 글씨 첫 줄)', () => L.hero.fixed, (v) => (L.hero.fixed = v), { max: 40 }),
    field('돌아가며 바뀌는 문구 (한 줄에 하나)', () => L.hero.words.join('\n'), (v) => (L.hero.words = v.split('\n').map((x) => x.trim()).filter(Boolean)), { rows: 4, help: '비우면 고정 문구만 보여요.' }),
    field('설명', () => L.hero.lead, (v) => (L.hero.lead = v), { rows: 3 }),
    h('div', { class: 'fld' }, h('span', { text: '버튼' })), lpBtns(L.hero.buttons)
  ]));

  const secBox = h('div', { class: 'list lp-secs' });
  const renderSecs = () => {
    secBox.textContent = '';
    L.sections.forEach((sec, i) => {
      const d = h('details', { class: 'item', 'data-sec': 'lp-sec-' + i, 'data-item-id': 'lp-sec-' + i },
        h('summary', null, h('b', { text: (P.TYPES[sec.type] || '글') + (['hero', 'promo', 'video'].includes(sec.type) ? '' : ' · ' + (String(sec.title).replace(/\s+/g, ' ').slice(0, 24) || '(제목 없음)')) + (sec.on ? '' : ' (숨김)') })),
        h('div', { class: 'item-body' },
          lpSectionBody(sec, renderSecs),
          h('div', { class: 'row-btns' },
            h('button', { type: 'button', class: 'ib', text: '↑', title: '위로', disabled: i === 0, onclick: () => { moveIn(L.sections, i, -1); renderSecs(); touch(); } }),
            h('button', { type: 'button', class: 'ib', text: '↓', title: '아래로', disabled: i === L.sections.length - 1, onclick: () => { moveIn(L.sections, i, 1); renderSecs(); touch(); } }),
            h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '복제', onclick: () => { const c = JSON.parse(JSON.stringify(sec)); c.id = ''; L.sections.splice(i + 1, 0, c); renderSecs(); touch(); } }),
            h('button', { type: 'button', class: 'ib ib-danger', text: '✕', title: '삭제', onclick: () => { if (confirm('이 구역을 삭제할까요?')) { L.sections.splice(i, 1); renderSecs(); touch(); } } }))));
      if (openItems.has('lp-sec-' + i)) d.open = true;
      d.addEventListener('toggle', () => { d.open ? openItems.add('lp-sec-' + i) : openItems.delete('lp-sec-' + i); });
      secBox.appendChild(d);
    });
    const add = h('div', { class: 'ai-row' });
    Object.keys(P.TYPES).forEach((t) => add.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '+ ' + P.TYPES[t], onclick: () => {
      const base = { type: t, on: true, id: '', alt: false, title: ['hero', 'promo', 'video'].includes(t) ? (P.TYPES[t] || '') : '새 구역', paragraphs: [] };
      if (t === 'cards') base.items = [{ icon: 'star', title: '새 카드', text: '', url: '' }];
      if (t === 'steps' || t === 'faq') base.items = [{ title: '새 항목', text: '' }];
      if (t === 'cta') base.buttons = [{ label: '시작하기', url: 'login', style: 'primary' }];
      L.sections.push(base); openItems.add('lp-sec-' + (L.sections.length - 1)); renderSecs(); touch();
    } })));
    secBox.appendChild(add);
  };
  renderSecs();
  ed.appendChild(section('lp-sec', '', '구역 · 화면 순서 (글 · 카드 · 단계 · 질문 · 버튼 · 큰 화면/배너/영상 자리)', [h('p', { class: 'help', text: '구역을 추가·삭제·복제하고 순서를 바꿀 수 있어요. 오른쪽 미리보기에서 구역을 누르면 여기로 와요.' }), secBox]));

  ed.appendChild(section('lp-footer', '', '하단', [
    toggle('하단 표시', () => L.footer.on, (v) => (L.footer.on = v)),
    field('저작권 문구', () => L.footer.text, (v) => (L.footer.text = v), { max: 200, help: '{year} 자리에 올해 연도가 들어가요.' }),
    lpRows(L.footer.links, (l) => [h('div', { class: 'grid2' }, field('글자', () => l.label, (v) => (l.label = v), { max: 30 }), field('주소', () => l.url, (v) => (l.url = v), { ph: '/terms' }))], '링크 추가', { label: '새 링크', url: '/' }, 10)
  ]));

  ed.appendChild(section('lp-theme', '', '색 · 모양', [
    colorField('대표 색 (비우면 기본)', () => L.style.primary || '#6C5BD0', (v) => (L.style.primary = v)),
    colorField('그라데이션 끝 색', () => L.style.accent || L.style.primary || '#6C5BD0', (v) => (L.style.accent = v)),
    h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '색을 기본으로', onclick: () => { L.style.primary = ''; L.style.accent = ''; buildForm(); touch(); } }),
    rangeField('카드 둥글기', () => L.style.radius, (v) => (L.style.radius = v), 0, 40, 'px'),
    rangeField('본문 최대 너비', () => L.style.width, (v) => (L.style.width = v), 720, 1200, 'px'),
    rangeField('구역 위아래 여백', () => L.style.pad, (v) => (L.style.pad = v), 32, 160, 'px'),
    rangeField('맨 위 화면 높이', () => L.style.heroHeight, (v) => (L.style.heroHeight = v), 30, 100, '%'),
    choice('맨 위 글 정렬', [['center', '가운데'], ['left', '왼쪽']], () => L.style.heroAlign, (v) => (L.style.heroAlign = v)),
    choice('카드 모양', [['soft', '그림자'], ['line', '테두리만'], ['flat', '평평하게']], () => L.style.cardStyle, (v) => (L.style.cardStyle = v)),
    rangeField('전체 글자 크기', () => L.style.font, (v) => (L.style.font = v), 85, 125, '%'),
    field('직접 CSS (고급, 선택)', () => L.style.css, (v) => (L.style.css = v), { rows: 5, ph: '.ld-card { border-width: 2px }', help: '화면 전체에 덮어쓰는 CSS예요. 꺾쇠(<>)와 @import 는 지워져요.' }),
    toggle('배경 은은한 색 번짐', () => L.style.blobs, (v) => (L.style.blobs = v))
  ]));

  ed.appendChild(section('lp-dock', '', '폰 아래 바로가기 (선택)', [
    toggle('직접 정한 탭 사용 (끄면 홈·서비스·소식·마이)', () => L.dock.on, (v) => (L.dock.on = v)),
    lpRows(L.dock.items, (it) => [
      h('div', { class: 'grid2' }, field('글자(4자 안쪽)', () => it.label, (v) => (it.label = v), { max: 8 }), choice('아이콘', lpIcons().filter((x) => x[0] !== 'none'), () => it.icon, (v) => (it.icon = v))),
      field('주소', () => it.url, (v) => (it.url = v), { ph: '/services' })], '탭 추가', { label: '새 탭', url: '/', icon: 'grid' }, 5)
  ]));
}
function rangeField(label, get_, set_, min, max, unit) {
  const r = h('input', { type: 'range', min, max, step: 1 });
  const out = h('b', { class: 'rng-v' });
  r.value = get_(); out.textContent = r.value + unit;
  r.addEventListener('input', () => { out.textContent = r.value + unit; set_(Number(r.value)); touch(); });
  return h('label', { class: 'fld' }, h('span', null, label, ' ', out), r);
}

function buildForm() {
  const ed = $('#editor');
  ed.textContent = '';
  const s = state;
  buildLanding(ed);

  ed.appendChild(section('banner', '📣', '상단 공지 배너', [
    toggle('배너 표시', () => s.banner.enabled, (v) => (s.banner.enabled = v)),
    h('div', { class: 'grid2' },
      field('아이콘(이모지)', () => s.banner.icon, (v) => (s.banner.icon = v), { max: 8, ph: '🔧' }),
      field('굵은 제목', () => s.banner.title, (v) => (s.banner.title = v))),
    field('안내 문구', () => s.banner.text, (v) => (s.banner.text = v), { rows: 3 }),
    h('div', { class: 'ai-row' },
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '안내 문구 줄이기', title: '지금 문구를 80자 안쪽 핵심만 남겨요',
        onclick: () => { const r = summarize(s.banner.text, 80); if (!r) return toast('줄일 문구가 없어요.', 'err'); setFieldValue(ed, '안내 문구', r); toast('핵심만 남겼어요. 마음에 안 들면 다시 고쳐 쓰세요.'); } }),
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '메인 안내로 자동 요약', title: '메인 안내의 제목·본문을 요약해 배너에 채워요',
        onclick: () => {
          const body = s.hero.paragraphs.filter(Boolean).join(' ');
          if (!plainText(s.hero.title) && !body) return toast('메인 안내가 비어 있어요.', 'err');
          setFieldValue(ed, '굵은 제목', summarize(s.hero.title, 28));
          setFieldValue(ed, '안내 문구', summarize(body, 90));
          toast('메인 안내를 요약해 배너에 넣었어요.');
        } })),
    h('div', { class: 'grid2' },
      field('링크 글자 (선택)', () => s.banner.linkLabel, (v) => (s.banner.linkLabel = v), { ph: '자세히 보기' }),
      field('링크 주소 (선택)', () => s.banner.linkUrl, (v) => (s.banner.linkUrl = v), { url: true, ph: '/pal_monitor/changelog' }))
  ]));

  ed.appendChild(section('brand', '🅿️', '로고', [
    h('div', { class: 'grid2' },
      field('로고 이름', () => s.brand.name, (v) => (s.brand.name = v), { max: 30 }),
      field('로고 글자(1~2자)', () => s.brand.mark, (v) => (s.brand.mark = v), { max: 2 })),
    field('로고 이미지 주소 (선택)', () => s.brand.logo, (v) => (s.brand.logo = v), {
      url: true, ph: '/css/로고.png', help: '넣으면 로고 글자 대신 이미지가 홈페이지와 이 관리자 화면에 표시돼요.'
    })
  ]));

  const paraBox = h('div', { class: 'list' });
  const renderParas = () => {
    paraBox.textContent = '';
    s.hero.paragraphs.forEach((p, i) => {
      const ta = h('textarea', { rows: 3 });
      ta.value = p;
      ta.addEventListener('input', () => { s.hero.paragraphs[i] = ta.value; touch(); });
      paraBox.appendChild(h('div', { class: 'row' }, ta,
        h('div', { class: 'row-btns' },
          h('button', { type: 'button', class: 'ib', title: '위로', 'aria-label': '위로', text: '↑', disabled: i === 0, onclick: () => { moveIn(s.hero.paragraphs, i, -1); renderParas(); touch(); } }),
          h('button', { type: 'button', class: 'ib', title: '아래로', 'aria-label': '아래로', text: '↓', disabled: i === s.hero.paragraphs.length - 1, onclick: () => { moveIn(s.hero.paragraphs, i, 1); renderParas(); touch(); } }),
          h('button', { type: 'button', class: 'ib ib-danger', title: '삭제', 'aria-label': '문단 삭제', text: '✕', onclick: () => { s.hero.paragraphs.splice(i, 1); renderParas(); touch(); } }))));
    });
    paraBox.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '+ 문단 추가', onclick: () => { s.hero.paragraphs.push(''); renderParas(); touch(); const t = $$('textarea', paraBox).pop(); if (t) t.focus(); } }));
  };
  renderParas();

  ed.appendChild(section('hero', '✨', '메인 안내', [
    field('작은 라벨', () => s.hero.badge, (v) => (s.hero.badge = v), { ph: '긴급 안내', max: 30 }),
    field('큰 제목', () => s.hero.title, (v) => (s.hero.title = v), { help: '**이렇게** 감싸면 그 부분이 파란 그라데이션 글자로 강조돼요.' }),
    h('div', { class: 'sub-h', text: '설명 문단' }), paraBox,
    h('div', { class: 'ai-row' },
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '본문 자동 요약', title: '모든 문단을 한 문단(120자 안쪽)으로 요약해요',
        onclick: () => {
          const all = s.hero.paragraphs.filter(Boolean).join(' ');
          if (!plainText(all)) return toast('요약할 본문이 없어요.', 'err');
          s.hero.paragraphs = [summarize(all, 120)]; renderParas(); touch(); toast('본문을 한 문단으로 요약했어요. 마음에 안 들면 직접 고쳐 쓰세요.');
        } })),
    h('div', { class: 'sub-h', text: '버튼 (둘 다 비워 두면 표시되지 않아요)' }),
    h('div', { class: 'grid2' },
      field('메인 버튼 글자', () => s.hero.primary.label, (v) => (s.hero.primary.label = v)),
      field('메인 버튼 주소', () => s.hero.primary.url, (v) => (s.hero.primary.url = v), { url: true })),
    h('div', { class: 'grid2' },
      field('보조 버튼 글자', () => s.hero.secondary.label, (v) => (s.hero.secondary.label = v)),
      field('보조 버튼 주소', () => s.hero.secondary.url, (v) => (s.hero.secondary.url = v), { url: true }))
  ], true));

  ed.appendChild(promoCard());

  const listBox = h('div', { class: 'list' });
  const renderItems = () => {
    listBox.textContent = '';
    const items = s.services.items;
    items.forEach((it, i) => listBox.appendChild(itemCard(it, i, items, renderItems)));
    listBox.appendChild(h('button', {
      type: 'button', class: 'btn btn-ghost btn-sm', text: '+ 바로가기 카드 추가',
      onclick: () => {
        const it = { id: uid8(), icon: '✨', image: '', name: '새 서비스', desc: '', url: '/', visible: true };
        items.push(it); openItems.add(it.id); renderItems(); touch();
        const d = $(`[data-item-id="${it.id}"]`, listBox); if (d) d.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }));
  };
  renderItems();
  // 연결된 서비스(주소) 자동 가져오기: 카드에 없는 서비스를 찾아 이름·설명·아이콘을 읽어 카드로 넣어요
  const importBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '연결된 서비스 가져오기' });
  const importMsg = h('p', { class: 'hint', text: '' });
  importBtn.addEventListener('click', async () => {
    importBtn.disabled = true; importMsg.textContent = '서비스 페이지를 읽는 중이에요…';
    try {
      const found = await fetchConnectedServices(s.services.items);
      if (!found.length) { importMsg.textContent = '새로 넣을 서비스가 없어요.' + (found.skipped && found.skipped.length ? ' (열리지 않아 제외: ' + found.skipped.map((x) => x.url).join(', ') + ')' : ' 모두 카드에 있어요.'); return; }
      const ok = await askConfirm({ title: `서비스 ${found.length}개를 카드에 추가할까요?`, message: found.map((x) => `· ${x.name} (${x.url})`).join('\n') + (found.skipped && found.skipped.length ? '\n\n열리지 않아 제외: ' + found.skipped.map((x) => `${x.url} (${x.why})`).join(', ') : '') + '\n\n추가한 뒤 "게시"를 눌러야 방문자에게 보여요. (자동 추가가 켜져 있으면 게시 전에도 기본으로 보여요)', okText: '추가' });
      if (!ok) { importMsg.textContent = ''; return; }
      found.forEach((x) => s.services.items.push({ id: x.id || uid8(), icon: '', image: x.image, name: x.name, desc: x.desc, detail: '', url: x.url, visible: true, badge: '', category: '' }));
      renderItems(); touch();
      importMsg.textContent = `${found.length}개를 추가했어요. 확인하고 게시하세요.`;
    } catch (e) { console.error(e); importMsg.textContent = '가져오지 못했어요: ' + (e.message || e); }
    finally { importBtn.disabled = false; }
  });
  ed.appendChild(section('services', '🧩', '바로가기 카드', [
    h('div', { class: 'grid2' },
      field('섹션 제목', () => s.services.title, (v) => (s.services.title = v), { ph: '바로가기' }),
      field('섹션 설명 (선택)', () => s.services.subtitle, (v) => (s.services.subtitle = v))),
    toggle('새로 연결된 서비스를 카드에 자동으로 넣기', () => s.services.auto !== false, (v) => (s.services.auto = v)),
    h('p', { class: 'hint', text: '켜 두면 새 서비스 폴더·주소가 생길 때 카드가 자동으로 보여요. 카드를 "숨김"으로 두면 다시 나타나지 않아요. 직접 정리하려면 끄세요.' }),
    h('div', { class: 'row' }, importBtn), importMsg,
    listBox
  ], true));

  ed.appendChild(section('search', '', '검색 칸', [
    toggle('검색 칸 표시 (메인 안내 아래)', () => s.search.enabled, (v) => (s.search.enabled = v)),
    field('안내 글자', () => s.search.placeholder, (v) => (s.search.placeholder = v), { ph: '서비스·메뉴 검색', max: 40, help: '방문자가 입력하면 바로가기 카드와 아래 "추가 검색 항목"을 걸러 보여줘요. 키보드의 / 를 누르면 검색 칸으로 이동해요.' }),
    h('div', { class: 'sub-h', text: '추가 검색 항목 (약관·고객지원 등 카드가 아닌 바로가기)' }),
    listEditor(s.search.extra, [{ key: 'name', label: '이름' }, { key: 'desc', label: '설명 (선택)' }, { key: 'url', label: '이동할 주소', url: true, ph: '/support' }], '+ 검색 항목 추가', { name: '', desc: '', url: '' })
  ]));
  // 공식 템플릿의 자주 묻는 질문·특징 소개만 지금 바로 게시 (다른 내용·임시저장본은 건드리지 않아요)
  const restoreBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '공식 기본 질문·특징을 지금 바로 게시' });
  restoreBtn.addEventListener('click', async () => {
    if (!me.perms.publish) return toast('게시 권한이 없어요. 최고관리자에게 등급 변경을 요청하세요.', 'err');
    const ok = await askConfirm({ title: '자주 묻는 질문·특징 소개를 게시할까요?', message: '공식 홈페이지 템플릿의 기본 질문(통합 질문 포함)과 특징 소개를 공개 중인 홈페이지에 바로 올려요. 공개 중인 다른 내용(서비스·문구·디자인)과 지금 편집 중인 내용은 건드리지 않아요. 이미 이 두 섹션에 직접 쓴 항목이 있으면 그 섹션은 그대로 둬요.' });
    if (!ok) return;
    restoreBtn.disabled = true;
    try {
      const off = window.PalHome.official();
      const live = (await get(ref(db, 'settings/home'))).val() || {};
      const done = [];
      if (!((live.faq && live.faq.items) || []).some((x) => x && x.q && x.a)) { await set(ref(db, 'settings/home/faq'), { title: (live.faq && live.faq.title) || off.faq.title, off: false, items: off.faq.items }); done.push('자주 묻는 질문'); }
      if (!((live.features && live.features.items) || []).some((x) => x && x.title)) { await set(ref(db, 'settings/home/features'), { title: (live.features && live.features.title) || off.features.title, subtitle: (live.features && live.features.subtitle) || off.features.subtitle, off: false, items: off.features.items }); done.push('특징 소개'); }
      if (!done.length) toast('두 섹션에 이미 내용이 게시돼 있어요. 그대로 뒀어요.');
      else { audit('site.restoreSections', 'home', done.join('·') + ' (공식 기본 내용)'); toast(done.join('·') + '을(를) 게시했어요. 공개 페이지에 바로 반영돼요. 이 화면은 새로고침할게요.'); setTimeout(() => location.reload(), 1500); }
    } catch (e) { console.error(e); toast('게시하지 못했어요: ' + (e.message || e), 'err'); }
    restoreBtn.disabled = false;
  });
  ed.appendChild(section('features', '', '특징 소개', [
    toggle('이 섹션 숨기기', () => s.features.off, (v) => (s.features.off = v)),
    h('div', { class: 'grid2' }, field('섹션 제목', () => s.features.title, (v) => (s.features.title = v)), field('섹션 설명 (선택)', () => s.features.subtitle, (v) => (s.features.subtitle = v))),
    h('p', { class: 'hint', text: '항목이 하나도 없으면 공식 템플릿의 기본 내용이 대신 보여요. 이 화면에 보이는 내용을 확인하고 게시하면 실제 내용으로 저장돼요. 아예 없애려면 "이 섹션 숨기기"를 켜세요.' }),
    listEditor(s.features.items, [{ key: 'icon', label: '아이콘 글자 (선택, 비우면 번호)', max: 8 }, { key: 'title', label: '제목' }, { key: 'desc', label: '설명', rows: 2 }], '+ 특징 추가', { icon: '', title: '', desc: '' })
  ]));
  ed.appendChild(section('faq', '', '자주 묻는 질문', [
    h('div', { class: 'sub-h', text: '기본 질문 한 번에 게시' }), h('p', { class: 'hint', text: '질문·특징이 비어 있다면 아래 버튼으로 공식 기본 내용만 따로 게시할 수 있어요. (공개 중인 다른 내용은 건드리지 않아요)' }), restoreBtn,
    toggle('이 섹션 숨기기', () => s.faq.off, (v) => (s.faq.off = v)),
    field('섹션 제목', () => s.faq.title, (v) => (s.faq.title = v), { ph: '자주 묻는 질문', help: '상담 창의 빠른 질문 버튼에도 같은 질문이 나와요. 항목이 하나도 없으면 공식 템플릿의 기본 질문이 대신 보여요(확인하고 게시하면 실제 내용으로 저장). 아예 없애려면 위 "이 섹션 숨기기"를 켜세요.' }),
    listEditor(s.faq.items, [{ key: 'q', label: '질문' }, { key: 'a', label: '답변', rows: 3 }], '+ 질문 추가', { q: '', a: '' })
  ]));
  ed.appendChild(section('consult', '', '상담 창', [
    toggle('상담 창 표시 (왼쪽 아래 버튼)', () => s.consult.enabled, (v) => (s.consult.enabled = v)),
    h('div', { class: 'grid2' }, field('버튼·창 이름', () => s.consult.title, (v) => (s.consult.title = v), { max: 12, ph: '상담' }), field('안내 문구(첫 말풍선)', () => s.consult.greeting, (v) => (s.consult.greeting = v), { rows: 2 })),
    field('추가 안내 (선택)', () => s.consult.notice, (v) => (s.consult.notice = v), { help: '예: 평일 10~18시에 답변드려요. 방문자가 남긴 문의는 관리자 "상담" 탭에서 확인하고 답변해요.' })
  ]));

  ed.appendChild(themeCard());
  ed.appendChild(gateCard());
  ed.appendChild(authCard());

  ed.appendChild(section('footer', '🔻', '하단', [
    h('div', { class: 'sub-h', text: '하단 링크 (약관·개인정보처리방침 등)' }),
    listEditor(s.footer.links, [{ key: 'label', label: '글자' }, { key: 'url', label: '이동할 주소', url: true, ph: '/privacy' }], '+ 링크 추가', { label: '', url: '' }),
    field('저작권 문구', () => s.footer.text, (v) => (s.footer.text = v), { help: '앞에 "© 올해 연도"가 자동으로 붙어요.' })
  ]));

  const favImg = h('img', { alt: '', class: 'fav-img' });
  const paintFav = () => { favImg.src = abs(s.meta.favicon) || abs('/favicon.svg?v=20261217'); };
  paintFav();
  ed.appendChild(section('meta', '🔎', '탭 제목 · 파비콘 · 검색', [
    field('브라우저 탭 제목', () => s.meta.title, (v) => (s.meta.title = v)),
    field('검색 설명', () => s.meta.description, (v) => (s.meta.description = v), { rows: 2 }),
    h('div', { class: 'fav-row' }, favImg,
      field('파비콘 주소 (선택)', () => s.meta.favicon, (v) => (s.meta.favicon = v), {
        url: true, ph: '/favicon.svg?v=20261217', onInput: paintFav, cls: 'fav-fld',
        help: '비워 두면 사이트의 새 로고 아이콘(/favicon.svg)을 그대로 써요.'
      }))
  ]));

  // 코드 페이지: 코드 + 탭 제목/파비콘만 보여줘요. 시안 편집 중에는 공개 설정(테마·관리자 진입·로그인)을 숨겨요(공개할 때 지금 공개 중인 설정을 이어받아요).
  const hideIds = [];
  if (s.kind !== 'code') hideIds.push('banner', 'brand', 'hero', 'services', 'search', 'features', 'faq', 'footer'); // 새 첫 화면에서는 쓰지 않는 예전 칸
  if (s.kind === 'code') hideIds.push('banner', 'brand', 'hero', 'promo', 'services', 'search', 'features', 'faq', 'consult', 'footer');
  if (activePage !== 'live') hideIds.push('theme', 'gate', 'auth');
  hideIds.forEach((id) => { const el = ed.querySelector(`:scope > details[data-sec="${id}"]`); if (el) el.remove(); });
  if (s.kind === 'code') ed.prepend(codeCard());
  if (activePage !== 'live') ed.appendChild(h('p', { class: 'ac-note', text: '테마 · 관리자 진입 · 로그인 설정은 "지금 공개 중인 설정"을 그대로 이어받아요. (공개 화면 편집에서 바꿀 수 있어요)' }));
}


const THEME_LABEL = { system: '시스템', light: '라이트', dark: '다크' };
function themeCard() {
  const t = state.theme;
  const body = h('div');
  const summary = h('p', { class: 'summary' });

  const radios = (name, values, isOn, onPick, isDisabled) => h('div', { class: 'opts', role: 'radiogroup' }, values.map((m) => {
    const inp = h('input', { type: 'radio', name, value: m });
    inp.checked = isOn(m);
    inp.disabled = !!(isDisabled && isDisabled(m));
    inp.addEventListener('change', () => { if (inp.checked) onPick(m); });
    return h('label', { class: 'opt' }, inp, h('span', { text: THEME_LABEL[m] }));
  }));

  const render = () => {
    body.textContent = '';
    const switchable = t.allowSwitch;
    body.appendChild(h('p', { class: 'help', text: '홈페이지의 밝기(테마)를 정해요. "시스템"은 방문자 기기의 라이트/다크 설정을 그대로 따라가요.' }));
    body.appendChild(toggle('방문자가 직접 테마를 고를 수 있게 하기 (홈페이지 상단 버튼)', () => t.allowSwitch, (v) => { t.allowSwitch = v; render(); }));

    body.appendChild(h('div', { class: 'sub-h', text: '방문자가 고를 수 있는 범위' }));
    body.appendChild(h('div', { class: 'opts' + (switchable ? '' : ' is-off') }, window.PalHome.THEMES.map((m) => {
      const cb = h('input', { type: 'checkbox', value: m });
      cb.checked = t.allowed.includes(m);
      cb.disabled = !switchable;
      cb.addEventListener('change', () => {
        const next = window.PalHome.THEMES.filter((x) => (x === m ? cb.checked : t.allowed.includes(x)));
        if (!next.length) { cb.checked = true; toast('테마는 최소 한 가지는 선택해야 해요.', 'err'); return; }
        t.allowed = next;
        if (!t.allowed.includes(t.mode)) t.mode = t.allowed[0];
        render(); touch();
      });
      return h('label', { class: 'opt' }, cb, h('span', { text: THEME_LABEL[m] }));
    })));

    body.appendChild(h('div', { class: 'sub-h', text: switchable ? '처음 보여줄 기본 테마' : '모든 방문자에게 적용할 테마' }));
    body.appendChild(radios('theme-default', window.PalHome.THEMES, (m) => t.mode === m,
      (m) => { t.mode = m; render(); touch(); },
      (m) => switchable && !t.allowed.includes(m)));

    summary.textContent = switchable
      ? `방문자는 ${t.allowed.map((m) => THEME_LABEL[m]).join(' · ')} 중에서 고를 수 있고, 처음에는 "${THEME_LABEL[t.mode]}"로 보여요.`
      : `방문자는 테마를 바꿀 수 없고, 모두에게 "${THEME_LABEL[t.mode]}"로 보여요.`;
    body.appendChild(summary);
  };
  render();
  return section('theme', '🌗', '테마 (라이트 · 다크 · 시스템)', body);
}

const GATE_MODES = [['none', '확인만'], ['password', '비밀번호'], ['photo', '사진 암호']];
function gateCard() {
  const gt = state.gate;
  const body = h('div');

  const secretOk = () => !!(gt.secret.hash && gt.secret.kind === gt.mode);

  const render = () => {
    body.textContent = '';
    body.appendChild(h('p', { class: 'help', text: '홈페이지 오른쪽 아래 모서리를 5번 연달아 누르면, 관리자 화면(admin 서브도메인)으로 갈지 물어본 뒤 이동해요.' }));
    body.appendChild(toggle('5번 터치로 관리자 진입 허용', () => gt.enabled, (v) => { gt.enabled = v; render(); }));
    if (!gt.enabled) return;

    body.appendChild(h('div', { class: 'sub-h', text: '이동 전 추가 인증' }));
    body.appendChild(h('div', { class: 'opts', role: 'radiogroup' }, GATE_MODES.map(([m, label]) => {
      const inp = h('input', { type: 'radio', name: 'gate-mode', value: m });
      inp.checked = gt.mode === m;
      inp.addEventListener('change', () => { if (inp.checked) { gt.mode = m; render(); touch(); } });
      return h('label', { class: 'opt' }, inp, h('span', { text: label }));
    })));

    if (gt.mode === 'password') {
      body.appendChild(h('p', { class: 'stat ' + (secretOk() ? 'ok' : 'no'), text: secretOk() ? '✓ 비밀번호가 설정돼 있어요 (원문은 저장되지 않아요)' : '아직 비밀번호가 설정되지 않았어요' }));
      const pw1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: `새 비밀번호 (${window.PalGate.MIN_PASSWORD}자 이상)` });
      const pw2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: '새 비밀번호 한 번 더' });
      const apply = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: secretOk() ? '비밀번호 바꾸기' : '비밀번호 설정' });
      apply.addEventListener('click', async () => {
        if (pw1.value.length < window.PalGate.MIN_PASSWORD) return toast(`비밀번호는 ${window.PalGate.MIN_PASSWORD}자 이상으로 해 주세요.`, 'err');
        if (pw1.value !== pw2.value) return toast('두 비밀번호가 달라요.', 'err');
        apply.disabled = true;
        try {
          gt.secret = await window.PalGate.hashSecret('password', pw1.value);
          pw1.value = pw2.value = '';
          toast('비밀번호를 적용했어요. 게시해야 홈페이지에 반영돼요.');
          render(); touch();
        } catch (e) { toast('비밀번호를 만들지 못했어요. https 주소에서 열었는지 확인해 주세요.', 'err'); apply.disabled = false; }
      });
      body.appendChild(h('div', { class: 'pwrow' }, pw1, pw2, apply));
    }

    if (gt.mode === 'photo') {
      body.appendChild(h('p', { class: 'stat ' + (secretOk() ? 'ok' : 'no'), text: secretOk() ? '✓ 사진 암호가 설정돼 있어요 (원문은 저장되지 않아요)' : '아직 사진 암호가 설정되지 않았어요' }));
      body.appendChild(field('사진 주소 (선택)', () => gt.photoUrl, (v) => (gt.photoUrl = v), {
        url: true, ph: '/css/사진.jpg',
        help: '비워 두면 기본 그림 12개가 나와요. 사진을 넣으면 그 사진이 4×3칸으로 잘려 나오고, 칸을 순서대로 누르는 게 암호가 돼요. (사진을 바꾸면 사진 암호를 다시 정해야 해요)'
      }));
      const setBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: secretOk() ? '사진 암호 바꾸기' : '사진 암호 정하기' });
      setBtn.addEventListener('click', async () => {
        const seq = await window.PalGate.setupPhoto(gt);
        if (!seq) return;
        try {
          gt.secret = await window.PalGate.hashSecret('photo', seq);
          toast(seq.length < 5 ? '적용했어요. 다만 5번 이상 누르는 편이 더 안전해요. 게시해야 반영돼요.' : '사진 암호를 적용했어요. 게시해야 홈페이지에 반영돼요.');
          render(); touch();
        } catch (e) { toast('사진 암호를 만들지 못했어요. https 주소에서 열었는지 확인해 주세요.', 'err'); }
      });
      body.appendChild(setBtn);
    }

    body.appendChild(field('이동할 주소 (선택)', () => gt.adminUrl, (v) => (gt.adminUrl = v), {
      url: true, ph: 'https://admin.ramalok.kr/', help: '비워 두면 ramalok.kr에서는 admin.ramalok.kr 로, 미리보기 주소에서는 /admin 으로 가요.'
    }));

    const test = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '지금 설정으로 테스트' });
    test.addEventListener('click', () => {
      if (gt.mode !== 'none' && !secretOk()) return toast('먼저 ' + (gt.mode === 'password' ? '비밀번호' : '사진 암호') + '를 설정해 주세요.', 'err');
      window.PalGate.start(clone(gt), { test: true, onSuccess: () => toast('통과! (테스트라 이동하지 않아요)') });
    });
    body.appendChild(h('div', { class: 'sub-h', text: ' ' }));
    body.appendChild(test);
    body.appendChild(h('p', { class: 'summary warn', text: '이 잠금은 관리자 주소로 가기 전의 "문"이에요. 설정값이 공개 홈페이지 데이터에 들어 있어서 보안 경계는 아니고, 실제 보호는 admin 로그인과 관리자 등록(admins)이 맡아요.' }));
  };
  render();
  return section('gate', '🔐', '관리자 진입 (오른쪽 아래 5번 터치)', body);
}

function authCard() {
  const a = state.auth;
  const body = h('div', null,
    h('p', { class: 'help', text: '홈페이지 상단의 로그인 버튼과 회원가입 페이지(/signup)를 켜고 끌 수 있어요. 가입할 때는 이용약관·개인정보 수집 동의가 필요해요.' }),
    toggle('상단에 로그인 버튼 표시', () => a.enabled, (v) => { a.enabled = v; }),
    toggle('새 회원가입 받기', () => a.signup, (v) => { a.signup = v; }),
    h('p', { class: 'summary warn', text: '"새 회원가입 받기"를 끄면 가입 페이지가 닫히고 로그인 창의 가입 링크가 사라져요. 다만 Firebase 계정 생성 자체를 막는 건 아니라서, 완전히 막으려면 Firebase 콘솔의 Authentication 설정에서 따로 제한해야 해요.' }));
  return section('auth', '👤', '회원 로그인 · 가입', body);
}

function itemCard(it, i, items, rerender) {
  const nameEl = h('b', { class: 'it-name', text: it.name || '(이름 없음)' });
  const iconEl = h('span', { class: 'it-ico' });
  const paintIcon = () => {
    iconEl.textContent = '';
    if (it.image && urlOk(it.image) && it.image.trim()) iconEl.appendChild(h('img', { src: abs(it.image), alt: '' }));
    else iconEl.textContent = it.icon || '✨';
  };
  paintIcon();

  const vis = h('input', { type: 'checkbox' });
  vis.checked = it.visible !== false;
  vis.addEventListener('change', () => { it.visible = vis.checked; d.classList.toggle('is-off', !it.visible); touch(); });
  const stop = (e) => { e.stopPropagation(); };
  const btn = (txt, title, fn, extra) => h('button', {
    type: 'button', class: 'ib' + (extra ? ' ' + extra : ''), title, 'aria-label': title, text: txt,
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); fn(); }
  });

  const head = h('summary', null, iconEl, nameEl,
    h('span', { class: 'it-tools', onclick: stop },
      h('label', { class: 'sw sw-sm', title: '홈페이지에 표시', onclick: stop }, vis, h('i', { 'aria-hidden': 'true' })),
      btn('↑', '위로', () => { if (moveIn(items, i, -1)) { rerender(); touch(); } }),
      btn('↓', '아래로', () => { if (moveIn(items, i, 1)) { rerender(); touch(); } }),
      btn('🗑', '삭제', () => { if (confirm(`"${it.name || '이 카드'}" 카드를 삭제할까요?`)) { items.splice(i, 1); rerender(); touch(); } }, 'ib-danger')));

  const d = h('details', { class: 'item' + (it.visible === false ? ' is-off' : ''), 'data-item-id': it.id }, head,
    h('div', { class: 'item-body' },
      h('div', { class: 'grid2' },
        field('이름', () => it.name, (v) => (it.name = v), { onInput: (v) => (nameEl.textContent = v || '(이름 없음)') }),
        field('이모지 아이콘', () => it.icon, (v) => (it.icon = v), { max: 8, onInput: paintIcon })),
      field('설명', () => it.desc, (v) => (it.desc = v)),
      field('자세한 설명 (선택)', () => it.detail, (v) => (it.detail = v), { rows: 3, ph: '예: Windows용 모니터링 프로그램이에요. 설치 파일과 업데이트 기록을 받을 수 있어요.', help: '방문자가 카드에 마우스를 올리면(키보드로 고르면) 카드 아래에 말풍선으로 보여요. 줄바꿈도 그대로 보여요. 휴대폰에서는 보이지 않아요.' }),
      h('div', { class: 'grid2' },
        field('배지 (선택)', () => it.badge, (v) => (it.badge = v), { max: 10, ph: '신규 · 준비 중' }),
        field('분류 (선택)', () => it.category, (v) => (it.category = v), { max: 12, ph: '프로그램 · 웹앱 · AI', help: '분류가 2개 이상이면 카드 위에 분류 버튼이 생겨요.' })),
      field('이동할 주소', () => it.url, (v) => (it.url = v), { url: true, ph: '/pal_monitor 또는 https://…' }),
      field('이미지 아이콘 주소 (선택)', () => it.image, (v) => (it.image = v), { url: true, ph: '/css/아이콘.png', help: '입력하면 이모지 대신 이미지가 표시돼요.', onInput: paintIcon })));
  d.open = openItems.has(it.id);
  d.addEventListener('toggle', () => { d.open ? openItems.add(it.id) : openItems.delete(it.id); });
  return d;
}

// 미리보기에서 요소를 눌렀을 때 해당 편집 칸으로 이동
function focusPath(path) {
  if (path.startsWith('lp:')) {
    const p = path.slice(3);
    let id = 'lp-sec';
    const m = /^sections\.(\d+)/.exec(p);
    if (m) { id = 'lp-sec-' + m[1]; openItems.add(id); const par = $('[data-sec="lp-sec"]'); if (par) par.open = true; }
    else if (p.startsWith('banner')) id = 'lp-banner';
    else if (p.startsWith('hero')) id = 'lp-hero';
    else if (p.startsWith('footer')) id = 'lp-footer';
    const card = $(`[data-sec="${id}"]`);
    if (!card) return;
    setPane('edit');
    if (card.tagName === 'DETAILS') card.open = true;
    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 1400);
    return;
  }
  let sec = path, itemIdx = -1;
  if (path.startsWith('service:')) { sec = 'services'; itemIdx = parseInt(path.slice(8), 10); }
  const card = $(`[data-sec="${sec}"]`);
  if (!card) return;
  setPane('edit');
  card.open = true;
  let target = card;
  if (itemIdx >= 0 && state.services.items[itemIdx]) {
    const id = state.services.items[itemIdx].id;
    const d = $(`[data-item-id="${id}"]`);
    if (d) { d.open = true; openItems.add(id); target = d; }
  }
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  target.classList.add('flash');
  setTimeout(() => target.classList.remove('flash'), 1400);
  const inp = $('input, textarea', target.querySelector('.card-body, .item-body') || target);
  if (inp && matchMedia('(min-width: 900px)').matches) inp.focus({ preventScroll: true });
}

// ============================================================
// 불러오기 / 게시
// ============================================================
async function fetchDefault() {
  const r = await fetch(DEFAULT_URL, { cache: 'no-store' });
  if (!r.ok) throw new Error('기본 내용을 불러오지 못했어요 (' + r.status + ')');
  return r.json();
}

function loadState(data, opts = {}) {
  state = clean(data);
  if (!state.landing && state.kind !== 'code' && window.PalLanding) state.landing = window.PalLanding.clone(window.PalLanding.DEFAULT);
  applySiteBranding(state, !opts.dirty && !!opts.published);
  openItems.clear();
  buildForm();
  pushPreview();
  isDirtyAfterEdit = !!opts.dirty;
  setStatus();
}

async function loadLive() {
  activePage = 'live'; activeName = '';
  try {
    const snap = await get(ref(db, HOME_PATH));
    if (snap.exists() && snap.val() && typeof snap.val() === 'object') {
      const val = snap.val();
      published = true;
      remoteStamp = Number(val.updatedAt) || 0;
      loadState(val, { published: true });
      savedStr = JSON.stringify(clean(state));
      setStatus();
      offerDraft();
    } else {
      published = false;
      remoteStamp = 0;
      loadState(await fetchDefault());
      savedStr = '';
      setStatus();
      toast('아직 게시된 내용이 없어서, 현재 인덱스 화면의 내용을 불러왔어요.');
      offerDraft();
    }
  } catch (err) {
    console.error(err);
    toast('내용을 불러오지 못했어요: ' + (err.message || err), 'err');
    try { published = false; loadState(await fetchDefault()); savedStr = ''; setStatus(); } catch (e2) { console.error(e2); }
  }
}

// ---------- 등급(권한)에 맞게 화면 정리 ----------
function applyPerms() {
  const p = me.perms;
  $('#btn-default').hidden = !p.edit;
  $('#btn-history').hidden = !p.history;
  $('#btn-hide').hidden = !p.hide;
  const acc = $('#navtabs [data-section="accounts"]');
  if (acc) acc.hidden = !(p.accounts || p.roles);
  const bil = $('#navtabs [data-section="billing"]');
  if (bil) bil.hidden = !p.billing;
  const cst = $('#navtabs [data-section="consult"]'), aut = $('#navtabs [data-section="audit"]');
  if (cst) cst.hidden = !p.consult;
  if (aut) aut.hidden = !p.roles;
  const scb = $('#navtabs [data-section="security"]');
  if (scb) scb.hidden = !p.security;
  const adb = $('#navtabs [data-section="ads"]');
  if (adb) adb.hidden = !p.publish;
  const lgb = $('#navtabs [data-section="legal"]');
  if (lgb) lgb.hidden = !p.legal;
  const ntb = $('#navtabs [data-section="notice"]');
  if (ntb) ntb.hidden = !p.notice;
  const mlb = $('#navtabs [data-section="mail"]');
  if (mlb) mlb.hidden = !p.notice;
  const acb = $('#navtabs [data-section="academy"]');
  if (acb) acb.hidden = !p.roles;
  const bkb = $('#navtabs [data-section="books"]');
  if (bkb) bkb.hidden = !p.roles;
  const smb = $('#navtabs [data-section="sitemgr"]');
  if (smb) smb.hidden = !p.roles;
  const svb = $('#navtabs [data-section="services"]');
  if (svb) svb.hidden = !p.roles;
  const ed = $('#editor');
  ed.inert = !p.edit;
  ed.classList.toggle('is-readonly', !p.edit);
  const g = $('#menu-grade');
  g.hidden = false; g.textContent = '내 등급: ' + me.label + (p.edit ? '' : ' (보기 전용)');
  const canAccount = $('#navtabs [data-section="accounts"]');
  const sec = $('#view-app').dataset.section;
  if ((sec === 'accounts' && canAccount && canAccount.hidden) || (sec === 'billing' && bil && bil.hidden) || (sec === 'security' && scb && scb.hidden) || (sec === 'ads' && adb && adb.hidden) || (sec === 'legal' && lgb && lgb.hidden) || (sec === 'notice' && ntb && ntb.hidden) || (sec === 'academy' && acb && acb.hidden) || (sec === 'books' && bkb && bkb.hidden) || (sec === 'sitemgr' && smb && smb.hidden) || (sec === 'services' && svb && svb.hidden) || (sec === 'consult' && cst && cst.hidden) || (sec === 'audit' && aut && aut.hidden)) setSection('site');
}

// ---------- 임시저장본 안내 ----------
async function offerDraft() {
  if (!me.perms.edit) return;
  try {
    const snap = await get(ref(db, DRAFT_PATH));
    const d = snap.val();
    if (!d || !d.data || Number(d.ts) <= remoteStamp) return;
    if (JSON.stringify(clean(d.data)) === savedStr) return;
    if (await askConfirm({
      title: '임시저장본이 있어요',
      message: `${fmtTime(d.ts)}${d.by && d.by.email ? ' · ' + d.by.email : ''} 님이 저장해 둔 게시 전 내용이에요. 이어서 편집할까요? (아니요를 누르면 게시본 그대로 시작해요)`,
      okText: '이어서 편집'
    })) { draftStamp = Number(d.ts) || 0; loadState(d.data, { dirty: true }); }
  } catch (e) { /* 규칙 배포 전이거나 권한이 없으면 건너뜁니다 */ }
}

// ---------- 홈페이지 숨김 / 공개 ----------
async function loadSiteState() {
  try {
    const v = (await get(ref(db, STATE_PATH))).val();
    siteHidden = !!(v && v.hidden === true);
  } catch (e) { siteHidden = false; }
  paintHide();
}
function paintHide() {
  const b = $('#btn-hide');
  if (b) b.textContent = siteHidden ? '홈페이지 다시 공개하기' : '홈페이지 숨기기';
  if (state) setStatus();
}
async function toggleHide() {
  if (!me.perms.hide) return;
  const next = !siteHidden;
  const r = await askConfirm({
    title: next ? '홈페이지를 숨길까요?' : '홈페이지를 다시 공개할까요?',
    message: next ? '방문자에게는 "점검 중" 화면만 보여요. 게시한 내용은 그대로 남아 있고, 언제든 다시 공개할 수 있어요. 관리자 화면은 계속 쓸 수 있어요.' : '게시된 홈페이지가 방문자에게 다시 보여요.',
    okText: next ? '숨기기' : '공개하기', danger: next,
    noteLabel: next ? '방문자에게 보여줄 안내 문구 (선택, 80자까지)' : ''
  });
  if (!r) return;
  try {
    await set(ref(db, STATE_PATH), { hidden: next, message: next && r.note ? r.note : '', ts: Date.now(), by: currentUser.email || currentUser.uid });
    siteHidden = next; paintHide();
    audit(next ? 'site.hide' : 'site.show', 'home', next && r.note ? r.note : '');
    toast(next ? '홈페이지를 숨겼어요.' : '홈페이지를 다시 공개했어요.');
  } catch (e) { toast(/permission/i.test(String(e && (e.code || e.message))) ? '숨김·공개 권한이 없거나 Firebase 규칙이 아직 배포되지 않았어요.' : '바꾸지 못했어요: ' + (e.message || e), 'err'); }
}
$('#btn-hide').addEventListener('click', toggleHide);

async function enterApp(user) {
  try { localStorage.setItem('pal_dev_ok', String(Date.now())); } catch (e) {} // 관리자는 개발자 도구 차단에서 제외 (12시간)
  avatarData = null;
  try {
    const av = await get(ref(db, 'users/' + user.uid + '/adminAvatar'));
    if (isAvatarData(av.val())) avatarData = av.val();
  } catch (e) { /* 사진을 못 읽어도 계속합니다 */ }
  paintProfile(user);

  show('app');
  applyPerms();
  loadSiteState();
  if (!appReady) { appReady = true; mountPreview(); }

  await loadLive();
}

function validate() {
  const bad = [];
  const s = state;
  const chk = (label, v) => { if (v && !urlOk(String(v).trim())) bad.push(`${label}: ${URL_HINT}`); };
  chk('배너 링크 주소', s.banner.linkUrl);
  chk('메인 버튼 주소', s.hero.primary.url);
  chk('보조 버튼 주소', s.hero.secondary.url);
  chk('파비콘 주소', s.meta.favicon);
  chk('로고 이미지 주소', s.brand.logo);
  const gt = s.gate;
  if (gt.enabled && gt.mode !== 'none' && !(gt.secret.hash && gt.secret.kind === gt.mode)) {
    bad.push('관리자 진입: ' + (gt.mode === 'password' ? '비밀번호' : '사진 암호') + '를 먼저 설정해 주세요.');
  }
  chk('관리자 진입 이동 주소', gt.adminUrl);
  chk('사진 암호용 사진 주소', gt.photoUrl);
  s.search.extra.forEach((x, i) => { if (x.name && !x.url.trim()) bad.push(`추가 검색 항목 ${i + 1}: 이동할 주소가 비어 있어요.`); chk(`추가 검색 항목 ${i + 1} 주소`, x.url); });
  s.footer.links.forEach((l, i) => chk(`하단 링크 ${i + 1} 주소`, l.url));
  s.services.items.forEach((it, i) => {
    const nm = it.name || `${i + 1}번째 카드`;
    if (it.visible !== false && !it.name.trim()) bad.push(`${i + 1}번째 카드: 이름을 입력하거나 표시를 꺼 주세요.`);
    if (it.visible !== false && !it.url.trim()) bad.push(`${nm}: 이동할 주소가 비어 있어요.`);
    chk(`${nm} 주소`, it.url);
    chk(`${nm} 이미지 주소`, it.image);
  });
  return bad;
}

async function publish() {
  if (activePage !== 'live') return savePage(false);
  if (busy || !state) return;
  const bad = validate();
  if (bad.length) { toast(bad[0], 'err'); return; }
  if (!me.perms.publish) { toast('게시 권한이 없어요. 최고관리자에게 등급 변경을 요청하세요.', 'err'); return; }
  const conf = await askConfirm({
    title: '게시할까요?',
    message: (ON_ADMIN_HOST ? '지금 편집한 내용이 홈페이지에 바로 반영돼요.' : '지금은 미리보기 주소예요. 게시하면 실제 홈페이지(www.ramalok.kr)에 바로 반영돼요.') + (siteHidden ? ' (지금 홈페이지는 숨김 상태라 방문자에게는 아직 보이지 않아요.)' : ''),
    okText: '게시하기', noteLabel: '이번 게시 메모 (선택, 버전 목록에 표시돼요)'
  });
  if (!conf) return;
  const note = conf.note || '';
  busy = true; setStatus();
  $('#btn-publish').textContent = '게시 중…';
  try {
    const cur = await get(ref(db, HOME_PATH));
    const serverStamp = cur.exists() && cur.val() ? Number(cur.val().updatedAt) || 0 : 0;
    if (serverStamp !== remoteStamp && !confirm('다른 곳에서 먼저 수정·게시한 내용이 있어요.\n그래도 내 내용으로 덮어쓸까요?')) return;

    const data = clean(state);
    const stamp = Date.now();
    await set(ref(db, HOME_PATH), { ...data, updatedAt: stamp });
    await set(push(ref(db, HIST_PATH)), { ts: stamp, data, note, by: currentUser.email || currentUser.uid });
    set(ref(db, DRAFT_PATH), null).catch(() => {});
    draftStamp = 0;
    audit('site.publish', 'home', note || '게시');
    pruneHistory().catch(() => {});

    published = true;
    remoteStamp = stamp;
    savedStr = JSON.stringify(data);
    isDirtyAfterEdit = false;
    applySiteBranding(data, true);
    toast('게시했어요. 홈페이지에 바로 반영돼요 ✨');
  } catch (err) {
    console.error(err);
    const denied = /permission|PERMISSION/.test(String(err && (err.code || err.message)));
    toast(denied ? '게시 권한이 없어요. Firebase 규칙과 admins 등록을 확인해 주세요.' : '게시하지 못했어요: ' + (err.message || err), 'err');
  } finally {
    busy = false;
    setStatus();
  }
}

async function pruneHistory() {
  const snap = await get(ref(db, HIST_PATH));
  const val = snap.val() || {};
  const keys = Object.keys(val).sort();
  const drop = keys.slice(0, Math.max(0, keys.length - HIST_KEEP));
  if (!drop.length) return;
  const upd = {};
  drop.forEach((k) => (upd[k] = null));
  await update(ref(db, HIST_PATH), upd);
}

// ============================================================
// 이전 버전
// ============================================================
const modal = $('#modal-history');
function closeModal() { modal.hidden = true; }
modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

async function openHistory() {
  const box = $('#hist-list');
  box.textContent = '';
  box.appendChild(h('div', { class: 'empty', text: '불러오는 중…' }));
  modal.hidden = false;
  try {
    const snap = await get(ref(db, HIST_PATH));
    const val = snap.val() || {};
    const rows = Object.keys(val).sort().reverse().map((k) => ({ k, ...val[k] }));
    box.textContent = '';
    if (!rows.length) { box.appendChild(h('div', { class: 'empty', text: '아직 저장된 이전 버전이 없어요. 게시하면 여기에 쌓여요.' })); return; }
    rows.forEach((r, idx) => {
      const n = N(r.data);
      const title = n.hero.title || n.banner.title || '(제목 없음)';
      box.appendChild(h('div', { class: 'hist-row' },
        h('div', { class: 'hist-main' },
          h('b', { text: fmtTime(r.ts) }), idx === 0 ? h('span', { class: 'tag', text: '최신' }) : null,
          h('small', { text: `${title} · 카드 ${n.services.items.length}개${r.by ? ' · ' + r.by : ''}` }),
          r.note ? h('small', { class: 'hist-note', text: '메모: ' + r.note }) : null),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '불러오기', onclick: () => restore(r.data) })));
    });
  } catch (err) {
    box.textContent = '';
    box.appendChild(h('div', { class: 'empty', text: '이전 버전을 불러오지 못했어요: ' + (err.message || err) }));
  }
}

async function restore(data) {
  if (!(await askConfirm({
    title: '이 버전을 불러올까요?',
    message: '선택한 이전 버전이 편집 화면으로 올라와요.' + (isDirty() && published ? ' 지금 편집 중인 게시 전 변경사항은 사라져요.' : '') + ' 게시하기를 눌러야 홈페이지에 반영돼요.',
    okText: '불러오기'
  }))) return;
  loadState(data, { dirty: true });
  audit('site.restore', 'home', '이전 버전 불러오기');
  closeModal();
  toast('편집 화면에 불러왔어요. "게시하기"를 눌러야 홈페이지에 반영돼요.');
}

async function resetToDefault() {
  if (!(await askConfirm({
    title: '현재 인덱스 내용을 불러올까요?',
    message: '편집 화면이 현재 인덱스 화면의 기본 내용으로 바뀌어요.' + (isDirtyAfterEdit ? ' 지금 편집 중인 내용은 사라져요.' : '') + ' 게시하기를 누르기 전에는 홈페이지에 반영되지 않아요.',
    okText: '불러오기'
  }))) return;
  try {
    loadState(await fetchDefault(), { dirty: true });
    toast('현재 인덱스 내용을 불러왔어요. "게시하기"를 눌러야 반영돼요.');
  } catch (err) { toast(err.message || String(err), 'err'); }
}


// ============================================================
// 계정 · 프로필 (이름, 사진, 비밀번호)
// ============================================================
let avatarData = null; // users/{uid}/adminAvatar — 이 관리자 화면에서만 쓰는 업로드 사진(작은 JPEG data URL)
const isAvatarData = (v) => typeof v === 'string' && v.length < 40000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v);

function paintProfile(user) {
  user = user || P.currentUser();
  if (!user) return;
  const name = user.displayName || (user.email || '').split('@')[0] || '관리자';
  const ini = (user.displayName || user.email || 'A').trim().charAt(0).toUpperCase();
  const src = user.photoURL || avatarData || ''; // 계정의 프로필 사진(PAL 공통)이 우선, 예전 관리자 전용 사진은 계정 사진이 없을 때만
  $('#user-name').textContent = name;
  $('#user-mail').textContent = user.email || '';
  [['#user-img', '#user-ini'], ['#ma-avatar-img', '#ma-avatar-ini']].forEach(([imgSel, iniSel]) => {
    const img = $(imgSel), ini_ = $(iniSel);
    ini_.textContent = ini;
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => { img.hidden = true; ini_.hidden = false; };
    if (src) { img.src = src; img.hidden = false; ini_.hidden = true; }
    else { img.removeAttribute('src'); img.hidden = true; ini_.hidden = false; }
  });
}

async function fileToAvatar(file) {
  if (!/^image\//.test(file.type)) throw new Error('이미지 파일을 골라 주세요.');
  if (file.size > 10 * 1024 * 1024) throw new Error('10MB 이하의 이미지를 골라 주세요.');
  let bmp;
  if (window.createImageBitmap) bmp = await createImageBitmap(file);
  else {
    bmp = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('이미지를 읽지 못했어요.')); im.src = URL.createObjectURL(file); });
  }
  const S = 160, c = document.createElement('canvas');
  c.width = c.height = S;
  const side = Math.min(bmp.width, bmp.height);
  c.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, S, S);
  let q = 0.85, url = c.toDataURL('image/jpeg', q);
  while (url.length > 30000 && q > 0.4) { q -= 0.15; url = c.toDataURL('image/jpeg', q); }
  if (!isAvatarData(url)) throw new Error('이 이미지는 사진으로 만들 수 없어요. 다른 이미지를 골라 주세요.');
  return url;
}

const modalAcct = $('#modal-account');
function closeAcct() { modalAcct.hidden = true; }
modalAcct.addEventListener('click', (e) => { if (e.target === modalAcct || e.target.closest('[data-close]')) closeAcct(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modalAcct.hidden) closeAcct(); });

function openAccount() {
  const u = P.currentUser();
  if (!u) return;
  pop.hidden = true; userBtn.setAttribute('aria-expanded', 'false');
  paintProfile(u);
  const ids = (u.providerData || []).map((x) => x.providerId);
  const hasPw = !ids.length || ids.includes('password');
  const L = { password: '이메일/비밀번호', 'google.com': 'Google' };
  $('#ma-name').value = u.displayName || '';
  $('#ma-photo-url').value = /^https?:\/\//i.test(u.photoURL || '') ? u.photoURL : '';
  $('#ma-email').textContent = u.email || '(이메일 없음)';
  $('#ma-provider').textContent = (ids.length ? ids.map((i) => L[i] || i) : ['이메일/비밀번호']).join(' · ');
  $('#ma-last').textContent = u.metadata && u.metadata.lastSignInTime ? fmtTime(u.metadata.lastSignInTime) : '-';
  $('#ma-uid').textContent = u.uid;
  $('#ma-pw-form').hidden = !hasPw;
  $('#ma-pw-note').hidden = hasPw;
  ['#ma-pw-cur', '#ma-pw-new', '#ma-pw-new2'].forEach((sel) => ($(sel).value = ''));
  paintAdminTheme(getStoredAdminTheme() || siteDefaultTheme);
  modalAcct.hidden = false;
}
$('#btn-account').addEventListener('click', openAccount);
// 내 권한 점검: 내 등급·권한과, 관리자 화면이 읽는 데이터 중 어디가 막혀 있는지 보여 줘요 ("권한 거부"가 왜 뜨는지 알 수 있어요)
async function permCheck() {
  const p = me.perms, u = currentUser;
  const PERM = [['edit', '홈페이지 편집'], ['publish', '게시'], ['hide', '숨김·공개'], ['history', '버전 관리'], ['accounts', '계정 관리'], ['consult', '상담'], ['billing', '요금·쿠폰'], ['notice', '통합 공지·메일'], ['legal', '약관·정책'], ['security', '보안'], ['roles', '관리자 등급(최고관리자)'], ['apikeys', '콘솔 키']];
  const lines = [`등급: ${me.label}`, '', '권한'].concat(PERM.map(([k, t]) => `  ${p[k] ? '✓' : '✗'} ${t}`));
  const reads = [['admins/' + u.uid, '내 관리자 등록', null], ['adminRoles/' + u.uid, '내 등급 기록', null], ['homePages', '페이지 편집본', 'edit'], ['consults', '상담', 'consult'], ['coupons', '쿠폰', 'billing'], ['benefitEvents', '혜택 이벤트', 'billing'], ['auditLog', '활동 기록', 'roles'], ['analytics', '방문 통계', null], ['legalHistory', '약관 이력', null], ['mailLog', '메일 기록', null]];
  lines.push('', '데이터 읽기 점검');
  for (const [path, label, need] of reads) {
    try { await get(query(ref(db, path), limitToLast(1))); lines.push(`  ✓ ${label}`); }
    catch (e) {
      const denied = /permission/i.test(String((e && (e.code || e.message)) || ''));
      const why = need ? (p[need] ? '내 등급에는 권한이 있는데도 거부돼요 → Firebase 규칙이 최신으로 게시됐는지 확인해 주세요' : `내 등급에 "${PERM.find((x) => x[0] === need)[1]}" 권한이 없어요`) : '규칙이 최신으로 게시됐는지 확인해 주세요';
      lines.push(`  ✗ ${label} — ${denied ? '권한 거부: ' + why : '읽지 못했어요'}`);
    }
  }
  // 쓰기 점검: 내 계정 설정(알림·환경설정)이 저장되는 경로 — 규칙이 최신으로 게시되지 않으면 여기서 막혀요 ("PERMISSION_DENIED" 가 이유 없이 뜨는 대표 원인)
  lines.push('', '데이터 쓰기 점검 (내 계정 설정)');
  try { await set(ref(db, `profiles/${u.uid}/prefs/_probe`), true); await set(ref(db, `profiles/${u.uid}/prefs/_probe`), null); lines.push('  ✓ 알림·환경설정 저장 (profiles/내 아이디/prefs)'); }
  catch (e) { lines.push('  ✗ 알림·환경설정 저장 — 권한 거부: Firebase 규칙(database.rules.all.json)이 콘솔에 최신으로 게시되지 않았어요. 콘솔 > Realtime Database > 규칙에 파일 내용을 붙여넣고 "게시"해 주세요.'); }
  lines.push('', '※ 권한은 최고관리자가 "계정 설정 > 관리자 등급"에서 바꿔요. 규칙은 database.rules.all.json 을 Firebase 콘솔에 게시해야 적용돼요.');
  await askConfirm({ title: '내 권한 점검', message: lines.join('\n'), okText: '닫기' });
}
$('#btn-perm').addEventListener('click', () => { $('#user-pop').hidden = true; permCheck().catch((e) => toast('점검하지 못했어요: ' + (e.message || e), 'err')); });


async function guard(btn, fn) {
  btn.disabled = true;
  try { await fn(); }
  catch (err) { console.error(err); toast(accountMessage(err), 'err'); }
  finally { btn.disabled = false; }
}
function accountMessage(err) {
  const c = (err && err.code) || '';
  if (c === 'auth/wrong-password' || c === 'auth/invalid-credential') return '현재 비밀번호가 맞지 않아요.';
  if (c === 'auth/requires-recent-login') return '보안을 위해 다시 로그인한 뒤 시도해 주세요.';
  if (c === 'auth/weak-password') return '새 비밀번호가 너무 약해요. 6자 이상으로 해 주세요.';
  if (/PERMISSION/i.test(c + (err && err.message))) return '저장 권한이 없어요. Firebase 규칙(users)을 확인해 주세요.';
  if (c) return authMessage(err);
  return (err && err.message) || '처리하지 못했어요.';
}

$('#ma-name-save').addEventListener('click', (e) => guard(e.currentTarget, async () => {
  await P.updateDisplayName($('#ma-name').value.trim());
  paintProfile(); toast('이름을 저장했어요.');
}));

// 프로필 사진·이름은 PAL 모든 서비스가 같이 쓰는 계정 정보예요 (js/profile-photo.js)
$('#ma-file').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    await Photo.uploadPhoto({ P, db, ref, set }, f);
    if (avatarData) { await set(ref(db, 'users/' + P.currentUser().uid + '/adminAvatar'), null).catch(() => {}); avatarData = null; }
    paintProfile(); toast('프로필 사진을 바꿨어요. PAL 모든 서비스에 같이 적용돼요.');
  } catch (err) { console.error(err); toast(accountMessage(err), 'err'); }
});

$('#ma-photo-clear').addEventListener('click', (e) => guard(e.currentTarget, async () => {
  const u = P.currentUser();
  await Photo.resetPhoto({ P, db, ref, set });
  await set(ref(db, 'users/' + u.uid + '/adminAvatar'), null).catch(() => {}); avatarData = null;
  $('#ma-photo-url').value = '';
  paintProfile(); toast(Photo.googlePhoto(u) ? 'Google 프로필 사진으로 되돌렸어요.' : '프로필 사진을 지웠어요.');
}));

$('#ma-photo-url-save').addEventListener('click', (e) => guard(e.currentTarget, async () => {
  await Photo.useImageUrl({ P, db, ref, set }, $('#ma-photo-url').value);
  if (avatarData) { await set(ref(db, 'users/' + P.currentUser().uid + '/adminAvatar'), null).catch(() => {}); avatarData = null; }
  paintProfile(); toast('사진 주소를 적용했어요. PAL 모든 서비스에 같이 적용돼요.');
}));

$('#ma-pw-save').addEventListener('click', (e) => guard(e.currentTarget, async () => {
  const cur = $('#ma-pw-cur').value, n1 = $('#ma-pw-new').value, n2 = $('#ma-pw-new2').value;
  if (!cur) throw new Error('현재 비밀번호를 입력해 주세요.');
  if (n1.length < 6) throw new Error('새 비밀번호는 6자 이상으로 해 주세요.');
  if (n1 !== n2) throw new Error('새 비밀번호 두 칸이 달라요.');
  if (n1 === cur) throw new Error('현재와 다른 비밀번호로 정해 주세요.');
  await P.changePassword(cur, n1);
  ['#ma-pw-cur', '#ma-pw-new', '#ma-pw-new2'].forEach((sel) => ($(sel).value = ''));
  toast('비밀번호를 바꿨어요.');
}));

$('#ma-pw-reset').addEventListener('click', (e) => guard(e.currentTarget, async () => {
  const u = P.currentUser();
  if (!u || !u.email) throw new Error('이메일이 없는 계정이에요.');
  await P.resetPassword(u.email);
  toast(`${u.email} 로 재설정 메일을 보냈어요. 스팸함도 확인해 주세요.`);
}));

$('#ma-uid-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#ma-uid').textContent); toast('UID를 복사했어요'); }
  catch (e) { toast('복사하지 못했어요. 직접 선택해서 복사해 주세요.', 'err'); }
});
$('#ma-theme-reset').addEventListener('click', followSiteTheme);
$('#btn-logout-top').addEventListener('click', () => confirmLogout());



// ============================================================
// 여러 홈페이지(시안): 편집 · 저장 · 공개로 지정
// ============================================================
const pageContent = (pg) => ({ ...(pg.data || {}), kind: pg.kind === 'code' ? 'code' : 'data', code: pg.code || {} });

async function leaveGuard() {
  if (!(state && isDirtyAfterEdit && isDirty())) return true;
  if (activePage !== 'live') { await savePage(true); return true; }
  return askConfirm({ title: '편집 중인 내용이 있어요', message: '게시하지 않은 변경사항은 임시저장돼 있지만, 화면을 바꾸면 이 편집 화면에서는 사라져요. 계속할까요?', okText: '계속', danger: true });
}

async function editPage(id) {
  if (!(await leaveGuard())) return;
  const pg = (await get(ref(db, 'homePages/' + id))).val();
  if (!pg) { toast('그 홈페이지를 찾을 수 없어요.', 'err'); return; }
  activePage = id; activeName = pg.name || id; published = true; remoteStamp = 0; pageStamp = Number(pg.updatedAt) || 0;
  loadState(pageContent(pg), {});
  savedStr = JSON.stringify(clean(state));
  isDirtyAfterEdit = false;
  setStatus();
  setSection('site');
}

async function editLive() {
  if (!(await leaveGuard())) return;
  await loadLive();
}

async function savePage(silent) {
  if (busy || !state || activePage === 'live') return;
  if (!me.perms.edit) { if (!silent) toast('편집 권한이 없어요.', 'err'); return; }
  const data = clean(state);
  if (data.kind === 'code' && !me.perms.code) { if (!silent) toast('코드 페이지는 "코드 페이지 작성" 권한이 필요해요.', 'err'); return; }
  if (!silent) { const bad = validate(); if (bad.length) { toast(bad[0], 'err'); return; } }
  busy = true; setStatus();
  try {
    const ts = Date.now();
    const { code, ...rest } = data;
    const rec = { kind: data.kind, data: rest, updatedAt: ts, by: currentUser.email || currentUser.uid };
    if (data.kind === 'code') rec.code = code; else rec.code = null;
    await update(ref(db, 'homePages/' + activePage), rec);
    savedStr = JSON.stringify(data); pageStamp = ts; isDirtyAfterEdit = false;
    if (!silent) toast('시안을 저장했어요. (공개 화면에는 영향이 없어요)');
  } catch (e) {
    console.error(e);
    if (!silent) toast(/permission/i.test(String(e && (e.code || e.message))) ? '저장 권한이 없거나 Firebase 규칙이 아직 배포되지 않았어요.' : '저장하지 못했어요: ' + (e.message || e), 'err');
  } finally { busy = false; setStatus(); }
}

// 시안을 공개 화면으로. 로그인 보안(관리자 진입)·테마·로그인 설정은 지금 공개 중인 설정을 그대로 이어받아요.
async function goLive(id) {
  if (!me.perms.publish) { toast('게시 권한이 없어요.', 'err'); return false; }
  if (id === activePage && isDirty()) await savePage(true);
  const pg = (await get(ref(db, 'homePages/' + id))).val();
  if (!pg) { toast('그 홈페이지를 찾을 수 없어요.', 'err'); return false; }
  if (pg.kind === 'code' && !me.perms.code) { toast('코드 페이지를 공개하려면 "코드 페이지 작성" 권한이 필요해요.', 'err'); return false; }
  const conf = await askConfirm({
    title: '이 홈페이지를 공개할까요?',
    message: `"${pg.name || id}"${pg.kind === 'code' ? ' (코드 페이지)' : ''}가 지금 바로 실제 홈페이지가 돼요. 지금 공개 중인 화면은 "이전 버전"에 남아서 언제든 되돌릴 수 있어요.${siteHidden ? ' (홈페이지가 숨김 상태라 방문자에게는 아직 보이지 않아요.)' : ''}`,
    okText: '공개하기', noteLabel: '메모 (선택, 버전 목록에 표시돼요)'
  });
  if (!conf) return false;
  const live = N((await get(ref(db, HOME_PATH))).val());
  const out = clean(pageContent(pg));
  out.gate = clone(live.gate); out.theme = clone(live.theme); out.auth = clone(live.auth);
  if (!out.meta.favicon) out.meta.favicon = live.meta.favicon;
  if (out.kind !== 'code') delete out.code;
  const stamp = Date.now(), who = currentUser.email || currentUser.uid;
  await set(ref(db, HOME_PATH), { ...out, updatedAt: stamp });
  await set(push(ref(db, HIST_PATH)), { ts: stamp, data: out, note: conf.note || `공개 화면 변경: ${pg.name || id}`, by: who });
  set(ref(db, 'settings/homeLive'), { pageId: id, name: pg.name || id, ts: stamp, by: who }).catch(() => {});
  pruneHistory().catch(() => {});
  applySiteBranding(out, true);
  audit('site.golive', id, `${pg.name || id}${conf.note ? ' · ' + conf.note : ''}`);
  toast('공개했어요. 홈페이지에 바로 반영돼요 ✨');
  if (activePage === 'live') await loadLive(); else setStatus();
  return true;
}

function paintPagebar() {
  const lab = $('#pb-label');
  if (!lab) return;
  const pg = activePage !== 'live';
  lab.textContent = '';
  lab.appendChild(document.createTextNode(pg ? '시안 편집 중: ' : '공개 중인 화면을 편집하고 있어요'));
  if (pg) lab.appendChild(h('b', { text: activeName + (state && state.kind === 'code' ? ' (코드 페이지)' : '') }));
  $('#btn-backlive').hidden = !pg;
  $('#btn-golive').hidden = !pg || !me.perms.publish;
  $('#btn-pages').hidden = !(me.perms.edit || me.perms.publish);
}

let pagesMod = null;
function openPages() {
  if (!pagesMod) pagesMod = import('./admin-pages.js?v=20261104d').then((m) => m.init({ h, $, toast, askConfirm, P, fmtTime, audit, rtdb: { db, ref, get, set, update }, getMe: () => me, getActive: () => activePage, editPage, editLive, goLive }));
  pagesMod.then((api) => api.show()).catch((err) => { console.error(err); toast('홈페이지 관리 화면을 불러오지 못했어요.', 'err'); });
}
$('#btn-pages').addEventListener('click', openPages);
$('#btn-backlive').addEventListener('click', () => editLive().catch((e) => toast(e.message || String(e), 'err')));
$('#btn-golive').addEventListener('click', () => goLive(activePage).catch((e) => toast(e.message || String(e), 'err')));

// ============================================================
// 큰 영역 탭: 사이트 설정 / 계정 설정
// ============================================================
$('#view-app').appendChild($('#accounts-view'));
$('#view-app').appendChild($('#billing-view'));
$('#view-app').appendChild($('#security-view'));
$('#view-app').appendChild($('#ads-view'));
$('#view-app').appendChild($('#legal-view'));
$('#view-app').appendChild($('#notice-view'));
$('#view-app').appendChild($('#mail-view'));
$('#view-app').appendChild($('#academy-view'));
$('#view-app').appendChild($('#books-view'));
$('#view-app').appendChild($('#sitemgr-view'));
['overview', 'consult', 'audit'].forEach((n) => $('#view-app').appendChild($('#' + n + '-view')));
let consoleMod = null;
let securityMod = null;
let adsMod = null;
let legalMod = null;
let noticeMod = null;
let academyMod = null;
let mailMod = null;
let servicesMod = null;
let booksMod = null;
let siteMod = null;
let billingMod = null;
$('#view-app').dataset.section = 'site';
let accountsMod = null;
function setSection(sec) {
  $('#view-app').dataset.section = sec;
  $('#accounts-view').hidden = sec !== 'accounts';
  $('#billing-view').hidden = sec !== 'billing';
  $('#security-view').hidden = sec !== 'security';
  $('#ads-view').hidden = sec !== 'ads';
  $('#legal-view').hidden = sec !== 'legal';
  $('#notice-view').hidden = sec !== 'notice';
  $('#mail-view').hidden = sec !== 'mail';
  $('#academy-view').hidden = sec !== 'academy';
  $('#books-view').hidden = sec !== 'books';
  $('#sitemgr-view').hidden = sec !== 'sitemgr';
  $('#services-view').hidden = sec !== 'services';
  if (sec === 'services') {
    if (!servicesMod) servicesMod = import('./admin-services.js?v=20261231c').then((m) => m.init({ h, $, toast, audit, rtdb: { db, ref, get, set } }));
    servicesMod.then((api) => api.show()).catch((err) => { console.error(err); toast('서비스 관리 화면을 불러오지 못했어요.', 'err'); });
  }
  ['overview', 'consult', 'audit'].forEach((n) => { $('#' + n + '-view').hidden = sec !== n; });
  $$('#navtabs button').forEach((b) => {
    const on = b.dataset.section === sec;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  if (['overview', 'consult', 'audit'].includes(sec)) {
    if (!consoleMod) consoleMod = import('./admin-console.js?v=20261201a').then((m) => m.init({ h, $, toast, askConfirm, P, fmtTime, rtdb: { db, ref, get, set, update }, go: setSection, getMe: () => me, audit, Roles: window.PalRoles }));
    consoleMod.then((api) => api[sec].show()).catch((err) => { console.error(err); toast('화면을 불러오지 못했어요.', 'err'); });
  }
  if (sec === 'security') {
    if (!securityMod) securityMod = import('./admin-security.js?v=20261214b').then((m) => m.init({ h, $, toast, askConfirm, P, audit, rtdb: { db, ref, get, set } }));
    securityMod.then((api) => api.show()).catch((err) => { console.error(err); toast('보안 화면을 불러오지 못했어요.', 'err'); });
  }
  if (sec === 'ads') {
    if (!adsMod) adsMod = import('./admin-ads.js?v=20261225a').then((m) => m.init({ h, $, toast, audit, P, rtdb: { db, ref, get, set } }));
    adsMod.then((api) => api.show()).catch((err) => { console.error(err); toast('광고 화면을 불러오지 못했어요.', 'err'); });
  }
  if (sec === 'notice') {
    if (!noticeMod) noticeMod = import('./admin-integration.js?v=20261214a').then((m) => m.init({ h, $, toast, askConfirm, P, audit, rtdb: { db, ref, get, set } }));
    noticeMod.then((api) => api.show()).catch((err) => { console.error(err); toast('통합 공지 화면을 불러오지 못했어요.', 'err'); });
  }
  if (sec === 'mail') {
    if (!mailMod) mailMod = import('./admin-mail.js?v=20261225c').then((m) => m.init({ h, $, toast, askConfirm, P, audit, rtdb: { db, ref, get, set, query, limitToLast } }));
    mailMod.then((api) => api.show()).catch((err) => { console.error(err); toast('메일 화면을 불러오지 못했어요.', 'err'); });
  }
  if (sec === 'academy') {
    if (!academyMod) academyMod = import('./admin-academy.js?v=20261215b').then((m) => m.init({ h, $, toast, P }));
    academyMod.then((api) => api.show()).catch((err) => { console.error(err); toast('PAL 아카데미 화면을 불러오지 못했어요.', 'err'); });
  }
  if (sec === 'sitemgr') {
    if (!siteMod) siteMod = import('./admin-site.js?v=20261228b').then((m) => m.init({ h, $, toast, askConfirm, P, audit, rtdb: { db, ref, get, set } }));
    siteMod.then((api) => api.show()).catch((err) => { console.error(err); toast('사이트 관리 화면을 불러오지 못했어요.', 'err'); });
  }
  if (sec === 'books') {
    if (!booksMod) booksMod = import('./admin-books.js?v=20261214a').then((m) => m.init({ h, $, toast, askConfirm, P, audit, rtdb: { db, ref, get, set } }));
    booksMod.then((api) => api.show()).catch((err) => { console.error(err); toast('공용 교재 화면을 불러오지 못했어요.', 'err'); });
  }
  if (sec === 'legal') {
    if (!legalMod) legalMod = import('./admin-legal.js?v=20261124a').then((m) => m.init({ h, $, toast, askConfirm, P, audit, rtdb: { db, ref, get, set } }));
    legalMod.then((api) => api.show()).catch((err) => { console.error(err); toast('약관 화면을 불러오지 못했어요.', 'err'); });
  }
  if (sec === 'billing') {
    if (!billingMod) billingMod = import('./admin-billing.js?v=20261201b').then((m) => m.init({ h, $, toast, askConfirm, P, audit, rtdb: { db, ref, get, set } }));
    billingMod.then((api) => api.show()).catch((err) => { console.error(err); toast('요금 화면을 불러오지 못했어요.', 'err'); });
  }
  if (sec === 'accounts') {
    if (!accountsMod) {
      accountsMod = import('./admin-accounts.js?v=20261215a').then((m) => m.init({
        h, $, $$, toast, askConfirm, fmtTime, P, abs,
        openMine: () => openAccount(), getMe: () => me, Roles: window.PalRoles,
        confirmWord: (u) => u.email || u.uid
      }));
    }
    accountsMod.then((api) => api.show()).catch((err) => { console.error(err); toast('계정 관리 화면을 불러오지 못했어요.', 'err'); });
  }
}
$$('#navtabs button').forEach((b) => b.addEventListener('click', () => setSection(b.dataset.section)));

// ============================================================
// 상단 버튼 · 메뉴 · 화면 전환
// ============================================================
$('#btn-publish').addEventListener('click', publish);
$('#btn-history').addEventListener('click', async () => {
  if (await askConfirm({ title: '이전 버전을 열까요?', message: '게시할 때마다 저장된 이전 버전 목록을 보여줘요. 불러오기를 누르기 전에는 아무것도 바뀌지 않아요.', okText: '열기' })) openHistory();
});
$('#btn-default').addEventListener('click', resetToDefault);
$('#btn-logout').addEventListener('click', () => confirmLogout());

const pop = $('#user-pop'), userBtn = $('#user-btn');
userBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  pop.hidden = !pop.hidden;
  userBtn.setAttribute('aria-expanded', String(!pop.hidden));
});
document.addEventListener('click', (e) => { if (!pop.hidden && !e.target.closest('#user-menu')) { pop.hidden = true; userBtn.setAttribute('aria-expanded', 'false'); } });

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    if (views.app.hidden) return;
    e.preventDefault();
    publish();
  }
});

window.addEventListener('beforeunload', (e) => {
  if (!views.app.hidden && state && isDirtyAfterEdit && isDirty()) { e.preventDefault(); e.returnValue = ''; }
});

function setPane(p) {
  $('#view-app').dataset.pane = p;
  $$('#mtabs button').forEach((b) => b.classList.toggle('is-on', b.dataset.pane === p));
}
$$('#mtabs button').forEach((b) => b.addEventListener('click', () => setPane(b.dataset.pane)));
setPane('edit');

$$('[data-dev]').forEach((b) => b.addEventListener('click', () => {
  $('#pv-stage').dataset.dev = b.dataset.dev;
  $$('[data-dev]').forEach((x) => x.classList.toggle('is-on', x === b));
}));


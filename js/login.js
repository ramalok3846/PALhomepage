// PAL 통합 로그인 화면: 홈페이지·서비스가 모두 여기로 와서 로그인하고, 로그인 정보를 받아 돌아갑니다.
//   /login?redirect=<돌아갈 주소>            → 로그인 후 그 주소로 이동 (같은 사이트 또는 *.ramalok.kr 만 허용)
//   /login?mode=popup&origin=<호출한 주소>    → 팝업: 결과를 호출한 창에 postMessage 로 전달하고 닫음
//   handoff=1                                → 다른 서브도메인이 로그인을 이어받을 수 있게 커스텀 토큰도 발급(/api/sso-exchange)
//   prompt=login                             → 이미 로그인돼 있어도 계정을 다시 고르게 함
import { app } from '/js/firebase-init.js?v=20261214b';
import { getDatabase, ref, set, get } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

// 로그인·가입은 항상 허브(www)에서만 해요. 다른 서브도메인(m.·admin.)에서 열렸으면 허브로 보내고, 끝나면 이 주소로 돌려받아요(커스텀 토큰으로 이어받기).
(function () {
  const S = window.PalSSO; if (!S || S.hub === location.origin) return;
  const q = new URLSearchParams(location.search);
  if (!q.has('redirect')) q.set('redirect', location.origin + '/');
  if (!q.has('handoff')) q.set('handoff', '1');
  location.replace(S.hub + '/login?' + q.toString());
})();
const P = window.palAuth;
const db = getDatabase(app);
const $ = (s) => document.querySelector(s);
// 주소창에는 /login 까지만 보이게: ?뒤의 요청 정보(돌아갈 주소·요청 서비스 등)는 읽어서 메모리에 두고 주소에서 지워요.
// 새로고침해도 이어지도록 이 탭(sessionStorage)에 10분만 보관하고, 일부러 /login 만 연 경우에는 쓰지 않아요.
const CTX_KEY = 'pal_login_ctx';
const q = (() => {
  let raw = location.search;
  if (raw.length > 1) {
    try { sessionStorage.setItem(CTX_KEY, JSON.stringify({ s: raw, t: Date.now() })); } catch (e) {}
    try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) {}
  } else {
    const nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
    if (nav.type === 'reload' || nav.type === 'back_forward') { try { const c = JSON.parse(sessionStorage.getItem(CTX_KEY) || 'null'); if (c && Date.now() - c.t < 10 * 60 * 1000) raw = c.s; } catch (e) {} }
    else { try { sessionStorage.removeItem(CTX_KEY); } catch (e) {} }
  }
  return new URLSearchParams(raw);
})();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PID = window.PalId;
const ID_ERR = {
  invalid_credentials: '아이디 또는 비밀번호가 맞지 않아요.',
  no_password_login: '아직 비밀번호가 없는 계정이에요. Google 로 로그인한 뒤 내 계정의 "PAL 아이디"에서 비밀번호를 정하면 아이디로도 로그인할 수 있어요.',
  too_many_attempts: '시도가 너무 많아요. 10분쯤 뒤에 다시 해 주세요.',
  user_disabled: '사용이 중지된 계정이에요. 문의해 주세요.',
  guardian_consent_required: '법정대리인의 동의가 아직 없어요. 보호자가 메일의 링크로 동의하면 로그인할 수 있어요.',
  server_error: '아이디 로그인을 처리하지 못했어요. 잠시 후 다시 해 주세요. (이메일로는 로그인할 수 있어요)'
};

const popupMode = q.get('mode') === 'popup' || q.get('mode') === 'tab'; // 팝업 · 새 탭 (결과를 연 창에 전달하고 닫음. 연 창을 못 찾으면 원래 화면으로 이동)
const target = window.PalSSO.safeTarget(q.get('redirect') || '/') || new URL('/', location.origin);
const popupOrigin = (() => { const u = window.PalSSO.safeTarget(q.get('origin') || ''); return u ? u.origin : null; })();
const handoff = q.get('handoff') === '1';
const silent = q.get('silent') === '1'; // 다른 주소가 "여기 로그인돼 있나요?" 하고 조용히 확인하는 경우
if (silent) document.documentElement.style.visibility = 'hidden';

const err = (c) => ({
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
  'auth/unauthorized-domain': '이 주소에서는 Google 로그인을 쓸 수 없어요. (Firebase 승인된 도메인에 없어요)',
  'auth/user-disabled': '사용이 중지된 계정이에요. 문의해 주세요.',
  'auth/web-storage-unsupported': '이 브라우저는 로그인 저장(쿠키·저장소)이 꺼져 있어요. 쿠키를 허용하거나 Chrome·Safari 에서 열어 주세요.',
  'auth/operation-not-supported-in-this-environment': '이 화면에서는 Google 로그인을 열 수 없어요. Chrome·Safari 에서 열어 주세요.',
  'auth/internal-error': 'Google 로그인 창을 열지 못했어요. 새로고침한 뒤 다시 하거나, 아이디·이메일로 로그인해 주세요.',
  'auth/account-exists-with-different-credential': '이 이메일은 다른 방법(이메일·비밀번호)으로 가입된 계정이에요.'
}[c] || '문제가 생겼어요. 잠시 후 다시 시도해 주세요.' + (c ? ` (${c})` : ''));

const msg = $('#lg-msg');
const say = (t, ok) => { msg.textContent = t || ''; msg.className = 'au-msg' + (ok ? ' ok' : ''); };
const show = (id) => { if (id === '#lg-consent') document.documentElement.style.visibility = ''; return showOnly(id); };
const showOnly = (id) => ['#lg-form', '#lg-have', '#lg-consent', '#lg-minor', '#lg-done'].forEach((s) => { $(s).hidden = s !== id; });
const label = (u) => u.email || u.displayName || '현재 계정';

// 어디로 돌아가는지 / 안내: 서비스 이름 + 돌아갈 주소(? 앞까지)를 화면에 보여 줘요. (주소창에는 /login 만 남아요)
const S2 = window.PalServices;
const ctxQs = S2 ? S2.ctxQuery(q) : '?redirect=' + encodeURIComponent(target.href);
if (S2) S2.paint($('#lg-to'), S2.describe(q, target, popupMode, popupOrigin, location.origin));
$('#lg-signup').href = '/signup' + ctxQs;
$('#lg-gl').href = '/login-g' + ctxQs;
$('#lg-google').innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Google로 로그인</span>';

window.addEventListener('pal-idle-logout', () => { const n = $('#lg-note'); n.hidden = false; n.textContent = '활동이 없어 안전을 위해 로그아웃했어요. 다시 로그인해 주세요.'; });

// ---------- 로그인 완료 → 호출한 곳으로 ----------
async function exchange(user) {
  if (!handoff && !popupMode) return null;
  try {
    const idToken = await user.getIdToken();
    const r = await fetch('/api/sso-exchange', { method: 'POST', headers: { Authorization: 'Bearer ' + idToken, 'Content-Type': 'application/json' }, body: '{}', cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.customToken ? j.customToken : null;
  } catch (e) { return null; }
}

async function complete(user) {
  try { sessionStorage.removeItem(CTX_KEY); } catch (e) {}
  try { localStorage.setItem('pal_auth_hint', '1'); } catch (e) {} // 홈페이지가 돌아왔을 때 바로 로그인 상태를 표시하도록
  if (PID) PID.get().catch(() => {}); // 아이디가 없으면 서버가 자동으로 만들어요 (기다리지 않아요)
  show('#lg-done');
  // 돌아갈 곳 버튼: 무슨 일이 생겨도 "원래 요청한 주소"로 돌아가는 길을 남겨 둬요 (이동이 안 되거나 창이 안 닫힐 때 누르는 버튼)
  const addr = window.PalServices ? window.PalServices.shown(target) : target.host;
  const back = $('#lg-back');
  const setBack = (url, text) => { back.href = url; back.textContent = text; back.hidden = false; };
  setBack(target.href, `원래 화면으로 돌아가기 (${addr})`);
  try {
    const idToken = await user.getIdToken();
    const customToken = await exchange(user);
    const pub = { uid: user.uid, email: user.email || '', displayName: user.displayName || '', photoURL: user.photoURL || '' };
    let url = target.href;
    if (customToken && target.origin !== location.origin) url += (url.includes('#') ? '&' : '#') + 'pal_sso=' + encodeURIComponent(customToken);
    setBack(url, `원래 화면으로 돌아가기 (${addr})`);
    if (popupMode && window.opener && popupOrigin) {
      window.opener.postMessage({ type: 'pal-sso', ok: true, user: pub, idToken, customToken }, popupOrigin);
      $('#lg-done-msg').textContent = '로그인됐어요. 이 창은 곧 닫혀요.';
      setTimeout(() => {
        try { window.close(); } catch (e) {}
        // 브라우저가 창을 못 닫게 하면(스크립트로 연 창이 아닌 경우 등) 버튼으로 원래 화면으로 돌아가요
        setTimeout(() => { if (!window.closed) $('#lg-done-msg').textContent = '로그인됐어요. 창이 닫히지 않으면 아래 버튼을 눌러 원래 화면으로 돌아가세요.'; }, 900);
      }, 400);
      return;
    }
    $('#lg-done-msg').textContent = `${label(user)} 로 로그인됐어요. 돌아가는 중…`;
    location.replace(url);
    // 이동이 안 되면 안내를 바꿔요 (버튼은 위에서 이미 원래 주소로 맞춰 뒀어요)
    setTimeout(() => { if (!document.hidden) $('#lg-done-msg').textContent = '로그인됐어요. 자동으로 이동하지 않으면 아래 버튼을 눌러 주세요.'; }, 4000);
  } catch (e) {
    console.error(e);
    $('#lg-done-msg').textContent = '로그인은 됐지만 자동 이동에 실패했어요. 아래 버튼을 눌러 원래 화면으로 돌아가세요.';
  }
}

// ---------- 약관 ----------
async function needConsent(user) {
  try {
    const cur = (await get(ref(db, `users/${user.uid}/consent`))).val();
    return !window.PalConsent.isCurrent(cur);
  } catch (e) { return false; } // 읽지 못하면 다음 접속 때 홈페이지에서 다시 확인
}
function buildConsent(onChange) {
  const state = {}, wrap = $('#lg-consent-list'); wrap.textContent = '';
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const list = mk('div', 'cs-list'), boxes = {};
  const allRow = mk('div', 'cs-item all'), allLab = mk('label'), all = document.createElement('input'); all.type = 'checkbox';
  allLab.append(all, mk('span', '', '전체 동의')); allRow.append(allLab); list.append(allRow);
  window.PalConsent.ITEMS.forEach((it) => {
    const row = mk('div', 'cs-item'), lab = mk('label'), cb = document.createElement('input'); cb.type = 'checkbox'; boxes[it.id] = cb;
    const txt = mk('span'); txt.append(mk('span', 'cs-tag ' + (it.required ? 'req' : 'opt'), it.required ? '필수' : '선택'), it.label);
    lab.append(cb, txt); row.append(lab);
    if (it.link) { const a = mk('a', 'cs-more', it.linkLabel || '자세히 보기'); a.href = it.link; a.target = '_blank'; a.rel = 'noopener'; row.append(a); }
    list.append(row);
  });
  const sync = () => { Object.keys(boxes).forEach((k) => (state[k] = boxes[k].checked)); all.checked = Object.keys(boxes).every((k) => boxes[k].checked); onChange(window.PalConsent.requiredOk(state)); };
  all.addEventListener('change', () => { Object.keys(boxes).forEach((k) => (boxes[k].checked = all.checked)); sync(); });
  Object.keys(boxes).forEach((k) => boxes[k].addEventListener('change', sync));
  wrap.append(list);
  return state;
}

let pendingUser = null;
const M = { ref, get, set };

// ---------- 만 14세 미만: 법정대리인 동의 대기 ----------
function showMinor(user, rec) {
  show('#lg-minor');
  const pending = rec.status === 'pending';
  const maskd = window.PalMinor.maskEmail(rec.guardian && rec.guardian.email);
  $('#lg-minor-title').textContent = pending ? '법정대리인 동의를 기다리고 있어요' : '법정대리인이 동의하지 않았어요';
  $('#lg-minor-text').textContent = pending
    ? `만 14세 미만은 법정대리인의 동의가 있어야 서비스를 쓸 수 있어요. 보호자 이메일(${maskd})로 동의 요청을 보냈어요. 보호자가 메일의 링크를 열어 동의하면 다시 로그인해 주세요. 메일이 안 보이면 스팸함도 확인해 주세요.`
    : '이 계정은 법정대리인의 동의를 받지 못해 이용할 수 없어요. 궁금한 점은 고객지원으로 문의해 주세요.';
  $('#lg-minor-resend').hidden = !pending; $('#lg-minor-edit').hidden = !pending;
  $('#lg-g-name').value = (rec.guardian && rec.guardian.name) || ''; $('#lg-g-mail').value = '';
  const mm = $('#lg-minor-msg'); const say2 = (t, ok) => { mm.textContent = t || ''; mm.className = 'au-msg' + (ok ? ' ok' : ''); };
  say2('');
  $('#lg-minor-resend').onclick = async () => {
    $('#lg-minor-resend').disabled = true;
    try { await window.PalMinor.resend(P, M, db, user); say2('동의 요청을 다시 보냈어요.', true); }
    catch (e) { say2(e && e.code === 'too_soon' ? '조금 뒤에 다시 눌러 주세요. (1분에 한 번만 보낼 수 있어요)' : '요청을 보내지 못했어요. 잠시 후 다시 시도해 주세요.'); }
    setTimeout(() => ($('#lg-minor-resend').disabled = false), 4000);
  };
  $('#lg-g-save').onclick = async () => {
    const name = $('#lg-g-name').value.trim(), email = $('#lg-g-mail').value.trim().toLowerCase();
    if (name.length < 2) return say2('보호자 이름을 적어 주세요.');
    if (!EMAIL_RE.test(email)) return say2('보호자 이메일 형식이 올바르지 않아요.');
    if (user.email && email === user.email.toLowerCase()) return say2('보호자 이메일은 본인 이메일과 달라야 해요.');
    $('#lg-g-save').disabled = true;
    try { const next = await window.PalMinor.changeGuardian(P, M, db, user, { name, relation: (rec.guardian && rec.guardian.relation) || 'parent', email }); showMinor(user, next); say2('보호자 정보를 바꾸고 동의 요청을 보냈어요.', true); }
    catch (e) { say2('바꾸지 못했어요. 잠시 후 다시 시도해 주세요.'); }
    $('#lg-g-save').disabled = false;
  };
  $('#lg-minor-out').onclick = async () => { try { await P.signOut(); } catch (e) {} show('#lg-form'); };
}

async function afterLogin(user, via) {
  pendingUser = user;
  // 만 14세 미만이면 법정대리인이 동의하기 전까지는 여기서 멈춰요 (통합 로그인 이어받기도 서버가 막아요)
  try {
    const mi = await window.PalMinor.get(M, db, user.uid);
    if (mi && mi.status !== 'approved') return showMinor(user, mi);
  } catch (e) { /* 읽지 못하면 아래로 진행 — 서버가 한 번 더 확인해요 */ }
  if (await needConsent(user)) {
    show('#lg-consent');
    const agree = $('#lg-agree'), cmsg = $('#lg-consent-msg');
    const gate = window.PalAgeGate.build((() => { const w = $('#lg-age'); w.textContent = ''; return w; })(), { ownEmail: () => user.email || '', onChange: () => refresh() });
    const state = buildConsent(() => refresh());
    function refresh() { agree.disabled = !(window.PalConsent.requiredOk(state) && gate.valid()); }
    refresh();
    agree.onclick = async () => {
      agree.disabled = true; cmsg.textContent = '';
      const av = gate.value();
      try {
        await set(ref(db, `users/${user.uid}/consent`), window.PalConsent.record(state, via || 'sso', av));
      } catch (e) { /* 저장 실패해도 로그인은 진행, 다음 접속 때 다시 확인 */ }
      if (av.minor) {
        try {
          const rec = await window.PalMinor.request(P, M, db, user, av);
          await P.signOut();
          showMinor({ uid: user.uid, email: user.email }, rec);
          $('#lg-minor-resend').hidden = true; $('#lg-minor-edit').hidden = true;
          $('#lg-minor-title').textContent = '보호자에게 동의 요청을 보냈어요';
          $('#lg-minor-out').onclick = () => show('#lg-form');
        } catch (e) { console.error(e); try { await P.signOut(); } catch (e2) {} cmsg.textContent = '동의 요청을 보내지 못해 로그아웃했어요. 다시 로그인해서 시도해 주세요.'; }
        return;
      }
      complete(user);
    };
    return;
  }
  complete(user);
}

// ---------- 로그인 통제 예외 ----------
// 로그인을 막아 둔 동안에도 최고관리자와 '로그인 통제 예외' 권한을 받은 관리자는 로그인할 수 있어요.
// 막힌 화면의 "관리자 로그인"을 누르면 입력칸이 열리고, 로그인한 뒤 예외 계정이 아니면 바로 로그아웃돼요.
let adminMode = q.get('service') === 'admin'; // 관리자 화면(SSO)에서 열린 로그인은 통제 중에도 입력할 수 있어요 (예외 계정이 아니면 로그인 직후 로그아웃)
async function isExempt(user) {
  try {
    if ((await get(ref(db, 'admins/' + user.uid))).val() !== true) return false;
    const role = (await get(ref(db, 'adminRoles/' + user.uid))).val();
    if (!role || role.grade === 'owner') return true;
    return !!(role.perms && role.perms.loginBypass === true);
  } catch (e) { return false; }
}
// 막힌 상태에서 로그인한 계정이 예외가 아니면 로그아웃하고 안내를 보여요 (true 면 여기서 멈춰요)
async function stopIfBlocked(user, kind) {
  if (!(emailOff || googleOff || !loginAllowed)) return false;
  if (await isExempt(user)) return false;
  try { await P.signOut(); } catch (e) {}
  const b = window.palSecurity.block(kind);
  say((b && b.text) || '지금은 로그인을 사용할 수 없어요.');
  return true;
}

// ---------- 동작 ----------
let busyNow = false;
let pendingGoogle = null; // 이메일 가입 계정과 같은 이메일로 Google 로그인을 시도했을 때, 이메일 로그인 뒤에 연결할 Google 자격
const busy = (on) => { busyNow = on; $('#lg-submit').disabled = on || (emailOff && !adminMode); $('#lg-google').disabled = on || googleOff; };

// 입력칸 하나를 "PAL 아이디(@ramalok.kr)" 와 "이메일" 이 같이 써요. 마지막에 쓴 방법을 이 브라우저에 기억해요.
const MODE_KEY = 'pal_login_mode';
let palMode = false;
function setMode(pal, keep) {
  palMode = pal;
  $('#lg-m-pal').setAttribute('aria-pressed', String(pal)); $('#lg-m-mail').setAttribute('aria-pressed', String(!pal));
  $('#lg-email-t').textContent = pal ? 'PAL 아이디' : '이메일'; $('#lg-sfx').hidden = !pal; $('#lg-email').placeholder = pal ? '아이디' : 'name@example.com';
  $('#lg-email').closest('.au-fld').classList.toggle('fic-user', pal); $('#lg-email').closest('.au-fld').classList.toggle('fic-mail', !pal);
  const v = $('#lg-email').value;
  if (pal) $('#lg-email').value = v.includes('@') && !PID.isAddr(v) ? '' : PID.norm(v);
  if (!keep) { say(''); try { localStorage.setItem(MODE_KEY, pal ? 'pal' : 'mail'); } catch (e) {} $('#lg-email').focus(); }
}
$('#lg-m-pal').addEventListener('click', () => setMode(true)); $('#lg-m-mail').addEventListener('click', () => setMode(false));
// 저장된 값·자동 완성이 채운 값에 맞춰 칸을 바꿔요 (이메일이면 이메일, @ramalok.kr 이나 아이디면 PAL 아이디)
function fitMode() {
  const v = $('#lg-email').value.trim(); let last = ''; try { last = localStorage.getItem(MODE_KEY) || ''; } catch (e) {}
  setMode(v ? !v.includes('@') || PID.isAddr(v) : last === 'pal', true);
}
fitMode(); document.addEventListener('pal-login-filled', fitMode);
$('#lg-email').addEventListener('change', () => { const v = $('#lg-email').value.trim(); if (v.includes('@') && PID.isAddr(v) !== palMode) setMode(PID.isAddr(v), true); else if (palMode) $('#lg-email').value = PID.norm(v); });

$('#lg-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ((!loginAllowed || emailOff) && !adminMode) return say(window.palSecurity.block('email').text);
  const email = $('#lg-email').value.trim(), pw = $('#lg-pw').value;
  const asId = !email.includes('@') || PID.isAddr(email); // '@' 가 없거나 @ramalok.kr 이면 PAL 아이디로 로그인해요
  if (asId ? !PID.RE.test(PID.norm(email)) && !PID.isAddr(email) : !EMAIL_RE.test(email)) return say(asId ? '아이디는 영문 소문자로 시작하는 4~20자(소문자·숫자·밑줄)예요. 다른 이메일이라면 "이메일"을 눌러 주세요.' : '이메일 형식이 올바르지 않아요.');
  if (!pw) return say('비밀번호를 입력해 주세요.');
  if (busyNow) return;
  busy(true); say('');
  try {
    let c;
    if (asId) { // 아이디 로그인: 서버가 아이디 → 이메일을 찾아 비밀번호를 확인하고, 커스텀 토큰을 줘요
      const j = await PID.login(email, pw).catch(() => ({}));
      if (j.customToken) c = await P.signInWithCustomToken(j.customToken);
      else {
        // @ramalok.kr 주소를 "이메일"로 가입해 둔 예전 계정은 이메일 로그인으로 한 번 더 확인해요
        if (j.error === 'invalid_credentials' && PID.isAddr(email)) { try { c = await P.signIn(email, pw); } catch (e) { c = null; } }
        if (!c) { busy(false); return say(ID_ERR[j.error] || ID_ERR.server_error); }
      }
    } else c = await P.signIn(email, pw);
    // Google 로 로그인하려다 "이 이메일은 이메일 가입 계정"이라고 막혔던 경우: 이메일로 로그인한 지금 그 Google 로그인도 같은 계정에 연결해요
    if (pendingGoogle) { try { await P.linkCredential(pendingGoogle); } catch (le) { console.warn('Google 연결 실패', le && le.code); } pendingGoogle = null; }
    if (await stopIfBlocked((c && c.user) || P.currentUser(), 'email')) { busy(false); return; }
    await afterLogin((c && c.user) || P.currentUser(), 'email');
  }
  catch (er) {
    console.error(er);
    const bad = er && (er.code === 'auth/invalid-credential' || er.code === 'auth/wrong-password' || er.code === 'auth/user-not-found');
    say(err(er && er.code) + (bad ? (googleOff ? ' Google 로 가입한 이메일이라면 아래 "비밀번호를 잊었어요"로 메일을 받아 비밀번호를 정해 주세요. 그러면 같은 계정으로 이메일 로그인을 쓸 수 있어요.' : ' Google 로 가입한 계정이라면 "Google 로 계속하기"로 로그인하거나, 아래 "비밀번호를 잊었어요"로 메일을 받아 비밀번호를 정해 주세요. (같은 이메일이면 같은 계정이에요)') : ''));
  }
  busy(false);
});
// 앱 안 브라우저(카카오톡·네이버·인스타그램 등)에서는 Google 이 로그인을 막아요 → 미리 알려 줘요
const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|; wv\)/i.test(navigator.userAgent || '');
$('#lg-google').addEventListener('click', async () => {
  if (busyNow || googleOff || (!loginAllowed && !adminMode)) return; // Google 이 막혀 있으면 관리자 화면에서 열어도 Google 로그인은 열지 않아요 (이메일로 로그인)
  if (inApp) return say('앱 안 브라우저(카카오톡 등)에서는 Google 로그인이 막혀요. 오른쪽 위 메뉴의 "다른 브라우저로 열기"를 누르거나, 아이디·이메일로 로그인해 주세요.');
  busy(true); say('');
  try { const c = await P.signInWithGoogle(); if (await stopIfBlocked((c && c.user) || P.currentUser(), 'google')) { busy(false); return; } await afterLogin((c && c.user) || P.currentUser(), 'google'); }
  catch (er) {
    console.error(er);
    if (er && er.code === 'auth/account-exists-with-different-credential') {
      // 이메일·비밀번호로 먼저 가입한 계정: 이메일로 로그인하면 Google 로그인도 함께 연결돼요
      try { pendingGoogle = P.credentialFromError(er); } catch (e) { pendingGoogle = null; }
      const em = (er.customData && er.customData.email) || ''; setMode(false, true); if (em) $('#lg-email').value = em;
      say('이 이메일은 이메일·비밀번호로 가입된 계정이에요. 아래에 이메일과 비밀번호로 로그인하면 Google 로그인도 같은 계정에 연결돼요.');
      try { $('#lg-pw').focus(); } catch (e) {}
    } else say(err(er && er.code));
  }
  busy(false);
});
$('#lg-reset').addEventListener('click', async () => {
  const email = $('#lg-email').value.trim();
  if (palMode || !EMAIL_RE.test(email) || PID.isAddr(email)) { setMode(false, true); $('#lg-email').value = ''; $('#lg-email').focus(); return say('비밀번호 재설정은 가입한 이메일로만 할 수 있어요. 위 칸에 가입한 이메일을 적고 다시 눌러 주세요. (PAL 아이디 주소로는 보낼 수 없어요)'); }
  try { await P.resetPassword(email); } catch (er) { /* 가입 여부를 알려주지 않으려고 항상 같은 안내 */ }
  say('비밀번호 재설정 메일을 보냈어요. (가입된 이메일이라면 곧 도착해요) Google 로 가입했던 이메일이라면, 메일의 링크에서 비밀번호를 정하면 같은 계정으로 이메일 로그인이 돼요.', true);
});
$('#lg-go').addEventListener('click', () => afterLogin(P.currentUser(), 'sso'));
$('#lg-other').addEventListener('click', async () => { await P.signOut(); $('#lg-have').hidden = true; show('#lg-form'); });
$('#lg-decline').addEventListener('click', async () => { await P.signOut(); show('#lg-form'); });

// ---------- 보안 설정(관리자 > 보안): 로그인 허용 · 로그인 방식 ----------
// 꺼져 있는 방식은 숨기지 않고 "비활성화된 버튼 + 이유(관리자가 적은 안내·공지 연결)"로 보여 줘요.
let loginAllowed = true, emailOff = false, googleOff = false;
function applySecurity(sec) {
  const S = window.palSecurity, L = sec.login;
  const bE = S.block('email'), bG = S.block('google');
  loginAllowed = L.enabled !== false; emailOff = !!bE; googleOff = !!bG;
  const form = $('#lg-form');
  const eo = emailOff && !adminMode, go = googleOff; // 관리자 화면(service=admin)에서는 이메일 입력만 열고, 막아 둔 Google 버튼은 그대로 잠가요
  ['#lg-email', '#lg-pw'].forEach((id) => { $(id).disabled = eo; });
  $('#lg-submit').disabled = eo || busyNow; $('#lg-reset').disabled = eo;
  $('#lg-google').disabled = go || busyNow;
  S.paintBlock($('#lg-block-email'), bE);
  // 둘 다 같은 이유(회원 로그인 전체 중지)면 안내 상자를 한 번만 보여요
  S.paintBlock($('#lg-block-google'), bG && !(bE && bG.all) ? bG : null);
  const or = form.querySelector('.au-or'); if (or) or.hidden = false;
  const idn = $('#lg-idle-note'), I = sec.session.idle, m = I.minutes;
  idn.hidden = !loginAllowed || I.enabled === false;
  idn.textContent = `${m % 60 === 0 ? m / 60 + '시간' : m + '분'} 동안 아무 활동이 없으면 안전을 위해 자동으로 로그아웃될 수 있어요.`;
  const n = $('#lg-note'); if (n.textContent.startsWith('지금은')) n.hidden = true;
}
// 개발자 도구 등으로 Google 버튼의 비활성(disabled)을 풀어도 다시 잠가요 (클릭 처리도 위에서 상태를 한 번 더 확인해요)
try {
  const gb = $('#lg-google');
  new MutationObserver(() => { if (googleOff && !gb.disabled) gb.disabled = true; }).observe(gb, { attributes: true, attributeFilter: ['disabled'] });
} catch (e) { /* 무시 */ }
window.palSecurity.ready.then(applySecurity);
window.palSecurity.onChange(applySecurity);

// ---------- 시작: 이미 로그인돼 있으면 바로 이어줌 ----------
let started = false;
P.onAuthStateChanged((u) => {
  if (started) return;
  started = true;
  if (silent && !u) { location.replace(target.href + (target.href.includes('#') ? '&' : '#') + 'pal_sso=none'); return; }
  if (u && q.get('prompt') !== 'login') {
    $('#lg-who').textContent = label(u);
    show('#lg-have');
    afterLogin(u, 'sso'); // 로그인돼 있으면 묻지 않고 바로 이어서 이동
  } else show('#lg-form');
});

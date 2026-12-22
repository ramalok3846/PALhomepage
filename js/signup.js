// 회원가입 페이지: 이메일/비밀번호 또는 Google + 약관 동의(필수 항목을 모두 체크해야 가입 가능)
import { app } from '/js/firebase-init.js?v=20261214b';
import { getDatabase, ref, set, get } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

// 로그인·가입은 항상 허브(www)에서만 해요. 다른 서브도메인(m.·admin.)에서 열렸으면 허브로 보내고, 끝나면 이 주소로 돌려받아요(커스텀 토큰으로 이어받기).
(function () {
  const S = window.PalSSO; if (!S || S.hub === location.origin) return;
  const q = new URLSearchParams(location.search);
  if (!q.has('redirect')) q.set('redirect', location.origin + '/');
  if (!q.has('handoff')) q.set('handoff', '1');
  location.replace(S.hub + '/signup?' + q.toString());
})();
const P = window.palAuth;
const db = getDatabase(app);
const $ = (s) => document.querySelector(s);
const state = {};
let blockE = false, blockG = false; // 관리자가 이메일·Google 로그인을 꺼 둔 경우: 숨기지 않고 비활성화 + 이유 표시
const M = { ref, get, set };
let gate = null;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 이미 가입된 이메일: 이전에 Google 로 가입했을 수 있어요. 같은 이메일의 Google 계정으로 이어서 이 비밀번호를 추가할 수 있게 안내해요.
function offerGoogleLink(email, pw) {
  document.querySelectorAll('.su-glink').forEach((n) => n.remove());
  const box = document.createElement('div'); box.className = 'au-msg su-glink'; box.style.marginTop = '6px';
  box.append('이전에 Google 로 가입한 이메일이라면, 같은 계정으로 이메일 로그인을 쓸 수 있어요. ');
  const row = document.createElement('div'); row.className = 'au-row'; row.style.marginTop = '8px';
  // 1) Google 없이: 이메일 주인 확인(메일)으로 비밀번호를 정해요 — Google 로그인이 중지돼도 쓸 수 있어요
  const mail = document.createElement('button'); mail.type = 'button'; mail.className = 'au-btn pri'; mail.textContent = '메일로 인증하고 비밀번호 정하기';
  mail.addEventListener('click', async () => {
    mail.disabled = true;
    try { await P.resetPassword(email); } catch (e) { /* 가입 여부를 알려주지 않으려고 항상 같은 안내 */ }
    say(`${email} 로 메일을 보냈어요. 메일의 링크에서 비밀번호를 정하면, Google 로 가입했던 같은 계정으로 이메일 로그인이 돼요.`, true); box.remove();
  });
  row.appendChild(mail);
  // 2) Google 로그인이 켜져 있을 때만: Google 로 로그인하고 방금 적은 비밀번호를 바로 추가
  if (!blockG) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'au-btn'; b.textContent = 'Google 로 계속하고 비밀번호 추가';
    b.addEventListener('click', () => { box.remove(); if (pw.length < 6) return say('비밀번호는 6자 이상으로 해 주세요.'); googleSignup({ email, pw }); });
    row.appendChild(b);
  }
  box.appendChild(row); $('#su-msg').after(box);
}
function errText(err) {
  const c = (err && err.code) || '';
  const map = {
    'auth/email-already-in-use': '이미 가입된 이메일이에요. 로그인해 주세요. (Google 로 가입한 이메일이라면 아래 버튼으로 이메일 로그인을 설정할 수 있어요)',
    'auth/account-exists-with-different-credential': '이 이메일은 이메일·비밀번호로 가입된 계정이에요. 로그인 화면에서 이메일로 로그인하면 Google 로그인도 함께 연결돼요.',
    'auth/invalid-email': '이메일 형식이 올바르지 않아요.',
    'auth/weak-password': '비밀번호가 너무 약해요. 6자 이상으로 해 주세요.',
    'auth/network-request-failed': '네트워크 연결을 확인해 주세요.',
    'auth/popup-closed-by-user': '가입 창이 닫혔어요.',
    'auth/cancelled-popup-request': '가입 창이 닫혔어요.',
    'auth/popup-blocked': '팝업이 차단됐어요. 팝업을 허용하고 다시 눌러 주세요.',
    'auth/unauthorized-domain': '이 주소에서는 Google 가입을 쓸 수 없어요. (Firebase 승인된 도메인에 없어요)',
    'auth/operation-not-allowed': '이 가입 방식은 지금 사용할 수 없어요.',
    'auth/too-many-requests': '시도가 너무 많아요. 잠시 후 다시 해 주세요.',
    'auth/user-disabled': '사용이 중지된 계정이에요.'
  };
  return map[c] || '문제가 생겼어요. 잠시 후 다시 시도해 주세요.' + (c ? ` (${c})` : '');
}

const msg = $('#su-msg');
const say = (t, ok) => { msg.textContent = t || ''; msg.className = 'au-msg' + (ok ? ' ok' : ''); };

// ---------- 약관 동의 UI ----------
function buildConsent() {
  const wrap = $('#su-consent');
  const list = document.createElement('div');
  list.className = 'cs-list';
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  const allRow = mk('div', 'cs-item all');
  const allLab = mk('label'); const all = document.createElement('input'); all.type = 'checkbox';
  allLab.append(all, mk('span', '', '전체 동의')); allRow.append(allLab); list.append(allRow);

  const boxes = {};
  window.PalConsent.ITEMS.forEach((it) => {
    const row = mk('div', 'cs-item');
    const lab = mk('label'); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.setAttribute('data-consent', it.id); boxes[it.id] = cb;
    const txt = mk('span'); txt.append(mk('span', 'cs-tag ' + (it.required ? 'req' : 'opt'), it.required ? '필수' : '선택'), it.label);
    lab.append(cb, txt); row.append(lab);
    if (it.link) { const a = mk('a', 'cs-more', it.linkLabel || '자세히 보기'); a.href = it.link; a.target = '_blank'; a.rel = 'noopener'; row.append(a); }
    if (it.detail) {
      const ul = mk('ul', 'cs-detail'); ul.hidden = true; it.detail.forEach((d) => ul.append(mk('li', '', d)));
      const more = mk('button', 'cs-more', '내용 보기'); more.type = 'button';
      more.addEventListener('click', () => { ul.hidden = !ul.hidden; more.textContent = ul.hidden ? '내용 보기' : '내용 접기'; });
      row.append(more, ul);
    }
    list.append(row);
  });
  const sync = () => {
    Object.keys(boxes).forEach((k) => (state[k] = boxes[k].checked));
    all.checked = Object.keys(boxes).every((k) => boxes[k].checked);
    refreshBtns();
  };
  all.addEventListener('change', () => { Object.keys(boxes).forEach((k) => (boxes[k].checked = all.checked)); sync(); });
  Object.keys(boxes).forEach((k) => boxes[k].addEventListener('change', sync));
  wrap.append(list);
}
function refreshBtns() {
  const okc = window.PalConsent.requiredOk(state) && !!gate && gate.valid();
  $('#su-submit').disabled = !okc || blockE; $('#su-google').disabled = !okc || blockG;
}
gate = window.PalAgeGate.build($('#su-age'), { ownEmail: () => $('#su-email').value, onChange: () => refreshBtns() });
$('#su-email').addEventListener('input', () => { gate.recheck(); refreshBtns(); });
buildConsent();

$('#su-google').innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Google로 가입하기</span>';

// ---------- 가입 처리 ----------
async function saveConsent(uid, via, av) {
  await set(ref(db, `users/${uid}/consent`), window.PalConsent.record(state, via, av));
}
const qs = new URLSearchParams(location.search);
const S2 = window.PalServices;
const backTo = (() => { const u = window.PalSSO && window.PalSSO.safeTarget(qs.get('redirect') || ''); return u ? u.href : null; })();
const popupMode = qs.get('mode') === 'popup';
const popupOrigin = (() => { const u = window.PalSSO && window.PalSSO.safeTarget(qs.get('origin') || ''); return u ? u.origin : null; })();
// 로그인 화면에서 넘어온 요청 정보(돌아갈 주소·요청 서비스·팝업·이어받기)를 가입 후에도 이어 가요
const ctxQs = S2 ? S2.ctxQuery(qs) : '';
const loginBack = '/login' + ctxQs; // 로그인 화면으로 돌아가면 이미 로그인돼 있어서 바로 이어서 처리돼요 (팝업이면 결과를 보내고 닫아요)
if (backTo && S2) { const to = document.querySelector('#su-to'); if (to) S2.paint(to, S2.describe(qs, new URL(backTo), popupMode, popupOrigin, location.origin)); }
{ const l = document.querySelector('#su-login'); if (l) l.href = loginBack; }
function finish(text) {
  $('#su-done-title').textContent = '가입이 완료됐어요';
  $('#su-form').hidden = true; $('#su-signed').hidden = true; $('#su-done').hidden = false; $('#su-done-msg').textContent = text;
  try { localStorage.setItem('pal_auth_hint', '1'); } catch (e) {}
  if (backTo) {
    const a = document.querySelector('#su-done a.au-btn'); if (a) { a.href = loginBack; a.textContent = '계속하기'; }
    setTimeout(() => { location.replace(loginBack); }, 1400); // 가입이 끝나면 요청한 서비스로 이어서 돌아가요
  }
}
function busy(on) { [['#su-submit', blockE], ['#su-google', blockG]].forEach(([s, off]) => { $(s).disabled = on || off || !(window.PalConsent.requiredOk(state) && gate.valid()); }); }
// 만 14세 미만: 법정대리인에게 동의 요청을 보내고, 동의 전에는 로그인 상태를 두지 않아요
async function startMinor(user, av, via) {
  await saveConsent(user.uid, via, av);
  const rec = await window.PalMinor.request(P, M, db, user, av);
  try { await P.signOut(); } catch (e) {}
  $('#su-form').hidden = true; $('#su-signed').hidden = true; $('#su-done').hidden = false;
  $('#su-done-title').textContent = '보호자에게 동의 요청을 보냈어요';
  $('#su-done-msg').textContent = `만 14세 미만은 법정대리인의 동의가 필요해요. 보호자 이메일(${window.PalMinor.maskEmail(rec.guardian.email)})로 동의 요청을 보냈어요. 보호자가 메일의 링크에서 동의하면 로그인해서 쓸 수 있어요. 메일이 안 보이면 스팸함도 확인해 주세요.`;
  const a = document.querySelector('#su-done a.au-btn'); if (a) { a.href = '/login' + ctxQs; a.textContent = '로그인 화면으로'; }
}

$('#su-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#su-email').value.trim(), pw = $('#su-pw').value, pw2 = $('#su-pw2').value, name = $('#su-name').value.trim();
  if (blockE) return say(window.palSecurity.block('email').text);
  if (!window.PalConsent.requiredOk(state)) return say('필수 약관에 모두 동의해 주세요.');
  if (!gate.valid()) return say('생년월일(만 14세 미만이면 보호자 정보)을 확인해 주세요.');
  if (!EMAIL_RE.test(email)) return say('이메일 형식이 올바르지 않아요.');
  if (window.PalId && window.PalId.isAddr(email)) return say('@ramalok.kr 주소로는 가입할 수 없어요. 다른 이메일을 적고, PAL 아이디는 아래 칸에 적어 주세요.');
  { const w = window.PalId ? window.PalId.norm(($('#su-id') || {}).value) : ''; if (w && !window.PalId.RE.test(w)) return say(window.PalId.MSG.format); }
  if (pw.length < 6) return say('비밀번호는 6자 이상으로 해 주세요.');
  if (pw !== pw2) return say('비밀번호 두 칸이 달라요.');
  busy(true); say('');
  try {
    const av = gate.value();
    const cred = await P.signUp(email, pw, name);
    if (av.minor) {
      try { await P.sendVerificationEmail(); } catch (err) {}
      try { await startMinor(cred.user, av, 'email'); }
      catch (err) {
        console.error(err);
        // 동의 요청을 못 보냈으면 이 아동 계정이 그대로 쓰이지 않게 방금 만든 계정을 지워요 (지우지 못하면 로그아웃)
        try { await P.deleteCurrentUser(); } catch (e2) { try { await P.signOut(); } catch (e3) {} }
        say('보호자에게 동의 요청을 보내지 못해 가입을 마치지 못했어요. 잠시 후 다시 시도해 주세요. 계속 안 되면 고객지원으로 문의해 주세요.'); busy(false);
      }
      return;
    }
    let warn = '';
    const wantId = window.PalId ? window.PalId.norm(($('#su-id') || {}).value) : '';
    if (wantId) { try { const ij = await window.PalId.set(wantId); if (!ij.ok) warn += ' (아이디는 만들지 못했어요: ' + window.PalId.err(ij) + ' 내 계정에서 다시 만들 수 있어요.)'; } catch (err) { warn += ' (아이디는 만들지 못했어요. 내 계정에서 다시 만들 수 있어요.)'; } }
    try { await saveConsent(cred.user.uid, 'email', av); } catch (err) { warn = ' (동의 기록은 다음 로그인 때 다시 확인해요)'; }
    if (!wantId) warn += await autoId();
    let mailed = true;
    try { await P.sendVerificationEmail(); } catch (err) { mailed = false; }
    finish((mailed ? `${email} 로 인증 메일을 보냈어요. 메일의 링크를 눌러 인증을 마쳐 주세요.` : '가입이 완료됐어요.') + warn);
  } catch (err) {
    console.error(err); say(errText(err)); busy(false);
    if (err && err.code === 'auth/email-already-in-use') offerGoogleLink(email, pw);
  }
});

// 아이디를 적지 않았으면 서버가 이메일 앞부분으로 만들어 줘요 (동의 기록을 저장한 뒤에 불러야 해요)
async function autoId() { try { const j = await window.PalId.get(); return j.ok && j.id ? ` PAL 아이디는 ${window.PalId.addr(j.id)} 이에요. 내 계정에서 바꿀 수 있어요.` : ''; } catch (e) { return ''; } }

async function googleSignup(linkPw) {
  if (blockG) return say(window.palSecurity.block('google').text);
  if (!window.PalConsent.requiredOk(state)) return say('필수 약관에 모두 동의해 주세요.');
  if (!gate.valid()) return say('생년월일(만 14세 미만이면 보호자 정보)을 확인해 주세요.');
  busy(true); say('');
  try {
    const av = gate.value();
    const cred = await P.signInWithGoogle(linkPw ? linkPw.email : undefined);
    // 같은 이메일로 이미 Google 가입이 돼 있던 경우: 방금 적은 비밀번호를 이 계정에 추가해, 이메일로도 로그인되게 해요
    if (linkPw) {
      if ((cred.user.email || '').toLowerCase() !== linkPw.email.toLowerCase()) { try { await P.signOut(); } catch (e) {} busy(false); return say('Google 계정의 이메일이 달라요. 가입한 이메일과 같은 Google 계정을 골라 주세요.'); }
      if (!P.providerIds().includes('password')) { try { await P.linkPassword(linkPw.pw); } catch (le) { console.warn('비밀번호 연결 실패', le && le.code); say('Google 로그인은 됐지만 이메일 비밀번호를 연결하지 못했어요. 내 계정에서 다시 설정할 수 있어요.'); } }
    }
    // 이미 법정대리인 동의 대기·거절 상태인 아동 계정이면 그 안내로
    try { const mi = await window.PalMinor.get(M, db, cred.user.uid); if (mi && mi.status !== 'approved') { try { await P.signOut(); } catch (e) {} return say(mi.status === 'pending' ? '이 계정은 보호자의 동의를 기다리고 있어요. 보호자 메일의 링크에서 동의가 끝나면 로그인해 주세요.' : '이 계정은 법정대리인의 동의를 받지 못해 이용할 수 없어요.'); } } catch (e) {}
    if (av.minor) {
      try {
        const cur0 = (await get(ref(db, `users/${cred.user.uid}/consent`))).val();
        if (window.PalConsent.isCurrent(cur0) && cur0.age14 === true) { /* 이미 만 14세 이상으로 확인된 계정: 아래 일반 흐름 */ }
        else { await startMinor(cred.user, av, 'google'); return; }
      } catch (err) { console.error(err); try { await P.signOut(); } catch (e2) {} say('보호자에게 동의 요청을 보내지 못했어요. 잠시 후 다시 시도해 주세요.'); busy(false); return; }
    }
    let warn = '';
    try {
      const cur = (await get(ref(db, `users/${cred.user.uid}/consent`))).val();
      if (!window.PalConsent.isCurrent(cur)) await saveConsent(cred.user.uid, 'google', av);
    } catch (err) { warn = ' (동의 기록은 다음 로그인 때 다시 확인해요)'; }
    warn += await autoId();
    finish(`${cred.user.email || 'Google 계정'} 으로 가입·로그인했어요.` + (linkPw ? ' 이제 이메일과 비밀번호로도 로그인할 수 있어요.' : '') + warn);
  } catch (err) { console.error(err); say(errText(err)); busy(false); }
}
$('#su-google').addEventListener('click', () => googleSignup(null));

// ---------- 시작: 가입 허용 여부 · 이미 로그인한 경우 ----------
fetch('https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/home/auth/signup.json', { cache: 'no-store' })
  .then((r) => (r.ok ? r.json() : null))
  .then((v) => { if (v === false) { $('#su-closed').hidden = false; $('#su-form').hidden = true; } })
  .catch(() => {});

P.onAuthStateChanged((u) => {
  if (!u || !$('#su-done').hidden) return;
  $('#su-who').textContent = u.email || u.displayName || '현재 계정';
  $('#su-signed').hidden = false; $('#su-form').hidden = true;
  if (backTo) { const g = document.querySelector('#su-signed a.au-btn'); if (g) { g.href = loginBack; g.textContent = '계속하기'; } }
});
$('#su-logout').addEventListener('click', async () => { await P.signOut(); location.reload(); });

// ---------- 로그인 방식이 꺼져 있으면 가입 버튼도 비활성화하고 이유를 보여 줘요 (관리자 > 보안) ----------
function applyBlocks() {
  const S = window.palSecurity; if (!S) return;
  const bE = S.block('email'), bG = S.block('google');
  blockE = !!bE; blockG = !!bG;
  S.paintBlock($('#su-block-email'), bE);
  S.paintBlock($('#su-block-google'), bG && !(bE && bG.all) ? bG : null);
  refreshBtns();
}
if (window.palSecurity) { window.palSecurity.ready.then(applyBlocks); window.palSecurity.onChange(applyBlocks); applyBlocks(); }

// /login-g 에서 넘어온 이메일 미리 채우기 (pre-email)
try { const pe = qs.get('email'); const inp = document.querySelector('#su-email'); if (pe && inp && !inp.value && EMAIL_RE.test(pe)) inp.value = pe; } catch (e) { /* 무시 */ }

// 아이디 입력칸: 쓸 수 있는지 바로 알려 줘요
try { const si = document.querySelector('#su-id'), so = document.querySelector('#su-id-msg'); if (si && so && window.PalId) window.PalId.hint(si, so); } catch (e) { /* 무시 */ }

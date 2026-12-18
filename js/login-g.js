// PAL 계정 찾기 · 이메일 로그인 (/login-g) — 구글 가입과 이메일 가입이 섞여 헷갈릴 때 쓰는 전용 화면
//   · 이메일 로그인 / 비밀번호 설정·재설정 링크 / 가입 방법 찾기 / 이메일 가입(중복 방지)
//   · /login 에서 넘어온 요청 정보(돌아갈 주소·서비스·팝업 여부)는 그대로 가지고 있다가, 끝나면 /login 으로 돌려보내 이어서 처리해요.
import '/js/firebase-init.js?v=20261214b';

// 로그인·가입은 허브(www)에서만 해요. 다른 서브도메인에서 열렸으면 허브로 보내요.
(function () {
  const S = window.PalSSO; if (!S || S.hub === location.origin) return;
  const q = new URLSearchParams(location.search);
  if (!q.has('redirect')) q.set('redirect', location.origin + '/');
  if (!q.has('handoff')) q.set('handoff', '1');
  location.replace(S.hub + '/login-g?' + q.toString());
})();

const P = window.palAuth;
const $ = (s) => document.querySelector(s);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CTX_KEY = 'pal_login_ctx';

// 요청 정보 보관 (주소에는 /login-g 만 남겨요)
const raw = (() => {
  let r = location.search;
  if (r.length > 1) { try { sessionStorage.setItem(CTX_KEY, JSON.stringify({ s: r, t: Date.now() })); } catch (e) {} try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) {} }
  else { try { const c = JSON.parse(sessionStorage.getItem(CTX_KEY) || 'null'); if (c && Date.now() - c.t < 10 * 60 * 1000) r = c.s; } catch (e) {} }
  return r.length > 1 ? r : '';
})();
const ctx = new URLSearchParams(raw);
const ctxQs = (() => { const o = new URLSearchParams(); ['redirect', 'service', 'mode', 'origin', 'handoff'].forEach((k) => { if (ctx.get(k)) o.set(k, ctx.get(k)); }); const s = o.toString(); return s ? '?' + s : ''; })();
$('#g-back').href = '/login' + ctxQs;
const toLogin = () => { location.href = '/login' + ctxQs; }; // 로그인된 채로 /login 으로 가면 거기서 약관 확인·돌아가기를 이어서 처리해요

const msg = $('#g-msg');
const say = (t, ok) => { msg.hidden = !t; msg.textContent = t || ''; msg.className = 'au-msg' + (ok ? ' ok' : ''); };
const tabs = [...document.querySelectorAll('.lgg-tabs [role=tab]')];
function go(t) {
  say('');
  tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === t)));
  document.querySelectorAll('section[data-p]').forEach((s) => { s.hidden = s.dataset.p !== t; });
}
tabs.forEach((b) => b.addEventListener('click', () => go(b.dataset.t)));
document.querySelectorAll('[data-goto]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); const em = $('#l-email').value.trim(); if (em) $('#r-email').value = em; go(a.dataset.goto); }));
if (new URLSearchParams(location.hash.slice(1)).get('t')) go(new URLSearchParams(location.hash.slice(1)).get('t'));

const ERR = {
  'auth/invalid-email': '이메일 형식이 올바르지 않아요.',
  'auth/missing-password': '비밀번호를 입력해 주세요.',
  'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않아요.',
  'auth/wrong-password': '이메일 또는 비밀번호가 맞지 않아요.',
  'auth/user-not-found': '이메일 또는 비밀번호가 맞지 않아요.',
  'auth/too-many-requests': '시도가 너무 많아요. 잠시 후 다시 해 주세요.',
  'auth/network-request-failed': '네트워크 연결을 확인해 주세요.',
  'auth/popup-closed-by-user': '구글 창이 닫혔어요.',
  'auth/cancelled-popup-request': '구글 창이 닫혔어요.',
  'auth/popup-blocked': '팝업이 차단됐어요. 팝업을 허용하고 다시 눌러 주세요.',
  'auth/unauthorized-domain': '이 주소에서는 구글 로그인을 쓸 수 없어요.',
  'auth/user-disabled': '사용이 중지된 계정이에요. 고객지원에 문의해 주세요.'
};
const errText = (e) => ERR[e && e.code] || ('문제가 생겼어요. 잠시 후 다시 시도해 주세요.' + (e && e.code ? ` (${e.code})` : ''));
const busy = (b, on) => { b.disabled = on; };
const mk = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };

// 1) 이메일 로그인
$('#l-go').addEventListener('click', async () => {
  const email = $('#l-email').value.trim(), pw = $('#l-pw').value, b = $('#l-go');
  if (!EMAIL_RE.test(email)) return say('이메일 형식이 올바르지 않아요.');
  if (!pw) return say('비밀번호를 입력해 주세요.');
  busy(b, true); say('');
  try { await P.signIn(email, pw); say('로그인됐어요. 이어서 이동해요…', true); toLogin(); return; }
  catch (e) {
    const bad = e && ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(e.code);
    say(errText(e) + (bad ? ' 구글로 가입한 계정이면 아직 비밀번호가 없을 수 있어요. 위 "비밀번호 설정" 탭에서 링크를 받아 비밀번호를 정해 주세요.' : ''));
    if (bad) { $('#r-email').value = email; }
  }
  busy(b, false);
});
['#l-email', '#l-pw'].forEach((s) => $(s).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#l-go').click(); }));

// 2) 비밀번호 설정·재설정 링크 (가입 여부는 알려 주지 않고 항상 같은 안내)
let lastReset = 0;
$('#r-go').addEventListener('click', async () => {
  const email = $('#r-email').value.trim(), b = $('#r-go');
  if (!EMAIL_RE.test(email)) return say('이메일 형식이 올바르지 않아요.');
  if (Date.now() - lastReset < 60000) return say('방금 보냈어요. 1분 뒤에 다시 눌러 주세요.');
  busy(b, true); say('');
  try { await P.resetPassword(email); lastReset = Date.now(); }
  catch (e) { if (e && e.code === 'auth/network-request-failed') { say(errText(e)); busy(b, false); return; } lastReset = Date.now(); }
  say(`${email} 로 링크를 보냈어요(가입된 이메일일 때). 메일의 링크에서 비밀번호를 정한 뒤 "이메일 로그인"에서 로그인해 주세요.`, true);
  setTimeout(() => busy(b, false), 4000);
});

// 3) 가입 방법 찾기
const METHOD = { 'google.com': '구글 로그인', password: '이메일·비밀번호' };
function showFound(email, methods) {
  const out = $('#f-out'); out.hidden = false; out.textContent = '';
  const has = methods.map((m) => METHOD[m]).filter(Boolean);
  if (has.length) {
    out.append(mk('b', `${email} 은(는) ${has.join(' · ')}(으)로 가입돼 있어요.`));
    const row = mk('div', '', 'au-row');
    if (methods.includes('password')) { const a = mk('button', '이메일로 로그인', 'au-btn pri'); a.type = 'button'; a.onclick = () => { $('#l-email').value = email; go('login'); }; row.append(a); }
    if (methods.includes('google.com')) { const a = mk('button', '구글로 로그인 (로그인 화면)', 'au-btn'); a.type = 'button'; a.onclick = toLogin; row.append(a); }
    if (!methods.includes('password')) { const a = mk('button', '이메일 로그인도 쓰기', 'au-btn'); a.type = 'button'; a.onclick = () => { $('#r-email').value = email; go('reset'); }; row.append(a); }
    out.append(row);
  } else {
    out.append(mk('b', '이 이메일로 가입한 기록을 확인하지 못했어요.'));
    out.append(mk('p', '가입하지 않았거나, 보안 설정 때문에 가입 방법이 표시되지 않을 수 있어요. 비밀번호 설정 링크를 받거나, 아래 "구글 계정으로 확인하기"를 써 보세요.', 'au-sub ax-small'));
    const row = mk('div', '', 'au-row');
    const a = mk('button', '비밀번호 설정 링크 받기', 'au-btn pri'); a.type = 'button'; a.onclick = () => { $('#r-email').value = email; go('reset'); };
    const j = mk('button', '이 이메일로 새로 가입', 'au-btn'); j.type = 'button'; j.onclick = () => { $('#j-email').value = email; go('join'); };
    row.append(a, j); out.append(row);
  }
}
$('#f-go').addEventListener('click', async () => {
  const email = $('#f-email').value.trim(), b = $('#f-go');
  if (!EMAIL_RE.test(email)) return say('이메일 형식이 올바르지 않아요.');
  busy(b, true); say('');
  try { showFound(email, await P.fetchSignInMethods(email)); } catch (e) { say(errText(e)); }
  busy(b, false);
});
// Google 로그인이 막혀 있으면(관리자 > 보안) 이 버튼도 잠가요
function paintGoogle() { const b = $('#f-google'), blk = window.palSecurity && window.palSecurity.block('google'); b.disabled = !!blk; b.title = blk ? blk.text : ''; }
if (window.palSecurity) { window.palSecurity.ready.then(paintGoogle); window.palSecurity.onChange(paintGoogle); paintGoogle(); }
new MutationObserver(() => { const blk = window.palSecurity && window.palSecurity.block('google'); if (blk && !$('#f-google').disabled) $('#f-google').disabled = true; }).observe($('#f-google'), { attributes: true, attributeFilter: ['disabled'] });
$('#f-google').addEventListener('click', async () => {
  const b = $('#f-google');
  { const blk = window.palSecurity && window.palSecurity.block('google'); if (blk) return say(blk.text); }
  busy(b, true); say('');
  try {
    const c = await P.signInWithGoogle();
    const u = (c && c.user) || P.currentUser();
    const out = $('#f-out'); out.hidden = false; out.textContent = '';
    out.append(mk('b', `구글 계정 ${u.email || ''} 로 로그인됐어요.`));
    out.append(mk('p', '이 계정으로 계속하면 PAL 서비스에서 이 구글 계정으로 쓸 수 있어요. 이메일 로그인도 쓰려면 "비밀번호 설정"에서 같은 이메일로 링크를 받으세요.', 'au-sub ax-small'));
    const row = mk('div', '', 'au-row');
    const go1 = mk('button', '이 계정으로 계속하기', 'au-btn pri go'); go1.type = 'button'; go1.onclick = toLogin;
    const go2 = mk('button', '이메일 로그인도 설정', 'au-btn'); go2.type = 'button'; go2.onclick = () => { $('#r-email').value = u.email || ''; go('reset'); };
    row.append(go1, go2); out.append(row);
  } catch (e) { say(errText(e)); }
  busy(b, false);
});

// 4) 이메일 가입: 이미 있는 이메일이면 새로 만들지 않고 안내, 없으면 가입 화면(약관·나이 확인 포함)으로
$('#j-go').addEventListener('click', async () => {
  const email = $('#j-email').value.trim(), b = $('#j-go');
  if (!EMAIL_RE.test(email)) return say('이메일 형식이 올바르지 않아요.');
  busy(b, true); say('');
  let methods = [];
  try { methods = await P.fetchSignInMethods(email); } catch (e) { methods = []; }
  if (methods.length) {
    busy(b, false);
    $('#f-email').value = email; go('find'); showFound(email, methods);
    say('이미 가입된 이메일이에요. 새로 가입하지 않고 아래 방법으로 로그인해 주세요.');
    return;
  }
  const p = new URLSearchParams(ctxQs.replace(/^\?/, '')); p.set('email', email);
  location.href = '/signup?' + p.toString(); // 가입 화면에서도 이미 있는 이메일이면 로그인·비밀번호 설정으로 안내해요
});

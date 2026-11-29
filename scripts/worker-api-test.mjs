// Cloudflare Worker 의 서버 기능 API 테스트: 가짜 Google/Firebase 서버(OAuth · 공개키 · Identity Toolkit · Realtime Database)를 만들어
// worker/index.js 를 통해 /api/admin-accounts · /api/billing · /api/sso-exchange 가 Vercel 과 같은 결과를 내는지 확인해요.
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const worker = (await import(pathToFileURL(path.join(root, 'worker/index.js')).href)).default;
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };

// ---------- 테스트용 키 ----------
const sa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }); // 서비스 계정 키
const gk = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }); // "Google 이 ID 토큰에 서명하는 키"
const saPem = sa.privateKey.export({ type: 'pkcs8', format: 'pem' });
const gJwk = { ...gk.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const PID = 'test-proj', EMAIL = 'svc@test-proj.iam.gserviceaccount.com';
const b64u = (b) => Buffer.from(b).toString('base64url');
const mintIdToken = (uid, extra) => {
  const now = Math.floor(Date.now() / 1000);
  const h = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' }));
  const p = b64u(JSON.stringify({ iss: 'https://securetoken.google.com/' + PID, aud: PID, sub: uid, iat: now - 10, auth_time: now - 10, exp: now + 3600, email: uid.toLowerCase() + '@x.com', ...(extra || {}) }));
  const sig = crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), gk.privateKey);
  return h + '.' + p + '.' + b64u(sig);
};

// ---------- 가짜 서버 ----------
const users = new Map(); // uid → ITK user
const addUser = (uid, o) => users.set(uid, { localId: uid, email: uid.toLowerCase() + '@x.com', emailVerified: true, createdAt: String(Date.now() - 864e5), lastLoginAt: String(Date.now() - 36e5), providerUserInfo: [{ providerId: 'password' }], ...o });
['OWN', 'ED', 'M1', 'M2', 'M3'].forEach((u) => addUser(u, {}));
let tree = { admins: { OWN: true, ED: true }, adminRoles: { ED: { grade: 'editor' } }, plans: { pro: { name: '프로', price: 9900, credits: 500 } }, coupons: { WELCOME1: { type: 'credits', credits: 100, maxUses: 5, used: 0, active: true } }, users: { M1: { x: 1 } } };
const calls = [];
let forceConflictOnce = false;
const getAt = (p) => p.split('/').filter(Boolean).reduce((n, k) => (n == null ? n : n[k]), tree);
const setAt = (p, v) => { const ks = p.split('/').filter(Boolean); if (!ks.length) { tree = v || {}; return; } let n = tree; ks.slice(0, -1).forEach((k) => (n = n[k] = n[k] && typeof n[k] === 'object' ? n[k] : {})); if (v === null || v === undefined) delete n[ks[ks.length - 1]]; else n[ks[ks.length - 1]] = v; };
const etagOf = (v) => 'etag-' + crypto.createHash('md5').update(JSON.stringify(v === undefined ? null : v)).digest('hex').slice(0, 8);
const json = (o, status = 200, headers) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...(headers || {}) } });

async function fakeFetch(input, init) {
  const req = input instanceof Request ? input : new Request(input, init);
  const u = new URL(req.url); const method = req.method; const bodyText = ['GET', 'HEAD'].includes(method) ? '' : await req.text();
  calls.push(method + ' ' + u.host + u.pathname);
  if (u.host === 'oauth2.googleapis.com') {
    const assertion = new URLSearchParams(bodyText).get('assertion') || ''; const [h, p, s] = assertion.split('.');
    const verified = crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), sa.publicKey, Buffer.from(s, 'base64url'));
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (!verified || claims.iss !== EMAIL) return json({ error: 'invalid_grant' }, 400);
    return json({ access_token: 'AT-OK', expires_in: 3600 });
  }
  if (u.host === 'www.googleapis.com' && u.pathname.includes('/jwk/')) return json({ keys: [gJwk] });
  if (req.headers.get('authorization') !== 'Bearer AT-OK' && u.searchParams.get('access_token') !== 'AT-OK') return json({ error: { message: 'unauth' } }, 401);
  if (u.host === 'identitytoolkit.googleapis.com') {
    const body = bodyText ? JSON.parse(bodyText) : {};
    if (u.pathname.endsWith('/accounts:batchGet')) { const all = [...users.values()]; const max = Number(u.searchParams.get('maxResults') || 1000); const start = Number(u.searchParams.get('nextPageToken') || 0); const page = all.slice(start, start + max); return json({ users: page, nextPageToken: start + max < all.length ? String(start + max) : undefined }); }
    if (u.pathname.endsWith('/accounts:lookup')) { const found = body.localId ? body.localId.map((i) => users.get(i)).filter(Boolean) : [...users.values()].filter((x) => (body.email || []).includes(x.email)); return found.length ? json({ users: found }) : json({}); }
    if (u.pathname.endsWith('/accounts:update')) { const x = users.get(body.localId); if (!x) return json({ error: { message: 'USER_NOT_FOUND' } }, 400); if (body.displayName !== undefined) x.displayName = body.displayName; if (body.email) { if ([...users.values()].some((o) => o.email === body.email && o !== x)) return json({ error: { message: 'EMAIL_EXISTS' } }, 400); x.email = body.email; } if ('disableUser' in body) x.disabled = body.disableUser; if (body.password) x.pw = body.password; if ('emailVerified' in body) x.emailVerified = body.emailVerified; if (body.validSince) x.validSince = body.validSince; (body.deleteAttribute || []).forEach((d) => { if (d === 'PHOTO_URL') delete x.photoUrl; if (d === 'DISPLAY_NAME') delete x.displayName; }); return json({ localId: x.localId }); }
    if (u.pathname.endsWith('/accounts:delete')) { users.delete(body.localId); return json({}); }
    if (u.pathname.endsWith('/accounts')) { if ([...users.values()].some((o) => o.email === body.email)) return json({ error: { message: 'EMAIL_EXISTS' } }, 400); const uid = 'N' + users.size; addUser(uid, { email: body.email, displayName: body.displayName, emailVerified: !!body.emailVerified, createdAt: String(Date.now()) }); return json({ localId: uid }); }
    return json({ error: { message: 'unknown' } }, 404);
  }
  if (u.host.endsWith('firebasedatabase.app')) {
    const p = u.pathname.replace(/\.json$/, '').replace(/^\//, '');
    if (method === 'GET') {
      const cur = getAt(p);
      if (u.searchParams.get('shallow') === 'true') return json(cur && typeof cur === 'object' ? Object.fromEntries(Object.keys(cur).map((k) => [k, true])) : cur === undefined ? null : cur);
      if (u.searchParams.get('orderBy') === '"$key"' && u.searchParams.get('limitToLast')) { const o = cur || {}; const ks = Object.keys(o).sort().slice(-Number(u.searchParams.get('limitToLast'))); return json(Object.fromEntries(ks.map((k) => [k, o[k]]))); }
      if (u.searchParams.get('orderBy') && u.searchParams.get('equalTo')) { const c = JSON.parse(u.searchParams.get('orderBy')), v = JSON.parse(u.searchParams.get('equalTo')); const o = cur || {}; return json(Object.fromEntries(Object.keys(o).filter((k) => o[k] && o[k][c] === v).map((k) => [k, o[k]]))); }
      return json(cur === undefined ? null : cur, 200, req.headers.get('x-firebase-etag') ? { ETag: etagOf(cur) } : {});
    }
    if (method === 'PUT') {
      const im = req.headers.get('if-match');
      if (im && (forceConflictOnce || im !== etagOf(getAt(p)))) { forceConflictOnce = false; return json(getAt(p) === undefined ? null : getAt(p), 412, { ETag: etagOf(getAt(p)) }); }
      setAt(p, JSON.parse(bodyText)); return json(JSON.parse(bodyText));
    }
    if (method === 'PATCH') { const o = JSON.parse(bodyText); Object.entries(o).forEach(([k, v]) => setAt((p ? p + '/' : '') + k, v)); return json(o); }
    if (method === 'DELETE') { setAt(p, null); return json(null); }
    if (method === 'POST') { const key = '-K' + String(Date.now()) + Math.random().toString(36).slice(2, 6); setAt(p + '/' + key, JSON.parse(bodyText)); return json({ name: key }); }
  }
  return json({ error: 'unhandled ' + u.host }, 500);
}
globalThis.fetch = fakeFetch; // worker 안의 fetch 도 가짜 서버로

// ---------- 호출 도우미 ----------
const ENV = { FIREBASE_PROJECT_ID: PID, FIREBASE_CLIENT_EMAIL: EMAIL, FIREBASE_PRIVATE_KEY: saPem.replace(/\n/g, '\\n'), ASSETS: { fetch: async () => new Response('x') } };
const api = async (pathname, token, body, env) => {
  const r = await worker.fetch(new Request('https://admin.ramalok.kr' + pathname, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) }), env || ENV);
  return { status: r.status, body: await r.json() };
};
const OWN = mintIdToken('OWN');

// 1) 설정/인증
let r = await api('/api/admin-accounts', OWN, { action: 'list' }, { ASSETS: ENV.ASSETS });
ok(r.status === 500 && r.body.error === 'server_misconfigured', '환경변수가 없으면 500 server_misconfigured');
r = await api('/api/admin-accounts', null, { action: 'list' });
ok(r.status === 401 && r.body.error === 'missing_token', '토큰 없음 → 401');
r = await api('/api/admin-accounts', 'a.b.c', { action: 'list' });
ok(r.status === 401, '엉터리 토큰 → 401');
const tampered = OWN.split('.'); tampered[1] = b64u(JSON.stringify({ ...JSON.parse(Buffer.from(tampered[1], 'base64url')), sub: 'ED' }));
r = await api('/api/admin-accounts', tampered.join('.'), { action: 'list' });
ok(r.status === 401, '위조한 토큰(서명 불일치) → 401');
r = await api('/api/admin-accounts', mintIdToken('OWN', { exp: Math.floor(Date.now() / 1000) - 100 }), { action: 'list' });
ok(r.status === 401, '만료된 토큰 → 401');
const wrongAud = mintIdToken('OWN', { aud: 'other-proj' }); r = await api('/api/admin-accounts', wrongAud, { action: 'list' }); ok(r.status === 401, '다른 프로젝트용 토큰 → 401');

// 2) 목록/권한
r = await api('/api/admin-accounts', OWN, { action: 'list' });
ok(r.status === 200 && r.body.users.length === 5 && r.body.users[0].uid && typeof r.body.users[0].createdAt === 'number' && r.body.users.find((x) => x.uid === 'ED').role.grade === 'editor', '최고관리자 list: 사용자 5명 + 등급 정보');
r = await api('/api/admin-accounts', mintIdToken('ED'), { action: 'list' });
ok(r.status === 403 && r.body.error === 'forbidden', '편집 담당 등급은 계정 목록 403');
r = await api('/api/admin-accounts', mintIdToken('M1'), { action: 'list' });
ok(r.status === 403 && r.body.error === 'not_admin', '일반 회원 → not_admin');
// 토큰 폐기
users.get('OWN').validSince = String(Math.floor(Date.now() / 1000) + 5);
r = await api('/api/admin-accounts', OWN, { action: 'list' }); ok(r.status === 401, '폐기(revoke)된 로그인 토큰 → 401');
delete users.get('OWN').validSince;
users.get('OWN').disabled = true; r = await api('/api/admin-accounts', OWN, { action: 'list' }); ok(r.status === 401, '비활성 계정 → 401'); users.get('OWN').disabled = false;

// 3) 계정 수정 · 관리자 · 삭제
r = await api('/api/admin-accounts', OWN, { action: 'update', uid: 'M1', displayName: '새이름', disabled: true });
ok(r.status === 200 && r.body.user.displayName === '새이름' && r.body.user.disabled === true, 'update: 이름·비활성 반영');
r = await api('/api/admin-accounts', OWN, { action: 'update', uid: 'M2', email: 'm1@x.com' });
ok(r.status === 409 && r.body.error === 'email_exists', 'update: 중복 이메일 → 409 email_exists');
r = await api('/api/admin-accounts', OWN, { action: 'create', email: 'new@x.com', password: 'secret12', displayName: '신규' });
ok(r.status === 200 && r.body.user.email === 'new@x.com', 'create: 새 계정');
r = await api('/api/admin-accounts', OWN, { action: 'setAdmin', uid: 'M2', admin: true });
ok(r.status === 200 && tree.admins.M2 === true && tree.adminRoles.M2.grade === 'editor', 'setAdmin: 관리자 지정 + 기본 등급 editor');
r = await api('/api/admin-accounts', OWN, { action: 'setRole', uid: 'M2', role: { grade: 'support' } });
ok(r.status === 200 && tree.adminRoles.M2.grade === 'support', 'setRole: 등급 변경');
r = await api('/api/admin-accounts', mintIdToken('M2'), { action: 'update', uid: 'OWN', password: 'hacked1' });
ok(r.status === 403 && r.body.error === 'protected_admin', '계정 관리 권한만으로 최고관리자 계정은 못 바꿈');
r = await api('/api/admin-accounts', OWN, { action: 'revoke', uid: 'M3' });
ok(r.status === 200 && Number(users.get('M3').validSince) > 0, 'revoke: 모든 기기 로그아웃(validSince)');
r = await api('/api/admin-accounts', OWN, { action: 'delete', uid: 'M1' });
ok(r.status === 200 && !users.has('M1') && !tree.users.M1, 'delete: Auth 삭제 + DB 기록 정리(여러 경로 PATCH)');
r = await api('/api/admin-accounts', OWN, { action: 'stats' });
ok(r.status === 200 && r.body.total === users.size && r.body.admins === 3, 'stats: 회원 통계');
r = await api('/api/admin-accounts', OWN, { action: 'revokeAll' });
ok(r.status === 200 && r.body.count === users.size - 1, 'revokeAll: 요청한 관리자를 뺀 전원 로그아웃');
const logs = Object.values(tree.auditLog || {});
ok(logs.some((l) => l.action === 'admin.grant') && logs.some((l) => l.action === 'account.delete') && logs.every((l) => l.by), '서버 활동 기록(auditLog)이 남음');
r = await api('/api/admin-accounts', OWN, { action: 'audit' });
ok(r.status === 200 && Array.isArray(r.body.orphans), 'audit(동기화 점검): shallow 조회 동작');

// 4) 요금 (ETag 트랜잭션)
const U = mintIdToken('M2', { auth_time: Math.floor(Date.now() / 1000) + 5 }); // revokeAll 이후 다시 로그인한 토큰
r = await api('/api/billing', U, { action: 'me' });
ok(r.status === 200 && r.body.billing.plan === 'free' && r.body.billing.credits === 0, 'billing me: 기본 free');
r = await api('/api/billing', U, { action: 'redeem', code: 'welcome1' });
ok(r.status === 200 && r.body.billing.credits === 100 && tree.coupons.WELCOME1.used === 1, 'redeem: 크레딧 쿠폰 +100, 사용 횟수 증가');
r = await api('/api/billing', U, { action: 'redeem', code: 'WELCOME1' });
ok(r.status === 409 && r.body.error === 'already_used', 'redeem: 같은 사용자 재사용 막힘');
forceConflictOnce = true;
r = await api('/api/billing', U, { action: 'spend', amount: 30, service: '테스트' });
ok(r.status === 200 && r.body.credits === 70, '동시 수정(412) 충돌이 나도 다시 계산해서 정확히 차감');
r = await api('/api/billing', U, { action: 'spend', amount: 999 });
ok(r.status === 402 && tree.billing.M2.credits === 70, '잔액 부족은 차감 안 됨');
r = await api('/api/billing', U, { action: 'me' });
ok(r.body.ledger.length >= 2 && r.body.ledger[0].delta === -30, '내역(limitToLast) 최신순');
r = await api('/api/billing', mintIdToken('OWN'), { action: 'grant', email: 'm3@x.com', credits: 1000 });
ok(r.status === 200 && tree.billing.M3.credits === 1000, '관리자 크레딧 지급(이메일 조회)');
r = await api('/api/billing', mintIdToken('OWN'), { action: 'pay', plan: 'pro', token: 'exampleToken', test: true });
ok(r.status === 200 && r.body.charged === false && r.body.billing.plan === 'pro', '테스트 결제: 청구 없이 요금제 적용');
r = await api('/api/billing', U, { action: 'pay', plan: 'pro', token: 'tok' });
ok(r.status === 409 && r.body.error === 'live_disabled', '실제 결제는 설정 전까지 닫힘');

// 5) SSO 커스텀 토큰
r = await api('/api/sso-exchange', U, {});
const parts = (r.body.customToken || '').split('.');
const claims = parts.length === 3 ? JSON.parse(Buffer.from(parts[1], 'base64url')) : {};
const verified = parts.length === 3 && crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), sa.publicKey, Buffer.from(parts[2], 'base64url'));
ok(r.status === 200 && verified && claims.uid === 'M2' && claims.iss === EMAIL && claims.aud.includes('identitytoolkit'), 'sso-exchange: 서비스 계정으로 서명한 커스텀 토큰(uid, iss, aud)');
ok(calls.filter((c) => c.startsWith('POST oauth2.googleapis.com')).length === 1, 'OAuth 액세스 토큰은 캐시해서 한 번만 받음');

// 6) 만 14세 미만 회원(법정대리인 동의)
setAt('minors/M2', { status: 'pending', birth: '2016-05-05', guardian: { name: '부모', relation: 'parent', email: 'p@x.y' } });
r = await api('/api/sso-exchange', U, {});
ok(r.status === 403 && r.body.error === 'guardian_consent_required' && !r.body.customToken, '아동 계정은 법정대리인 동의 전에 통합 로그인 이어받기가 막힘');
r = await api('/api/billing', U, { action: 'pay', plan: 'pro', token: 'tok' });
ok(r.status === 403 && r.body.error === 'minor_payment_blocked', '아동(동의 전) 계정은 유료 결제 불가');
setAt('minors/M2/status', 'approved');
r = await api('/api/sso-exchange', U, {});
ok(r.status === 200 && !!r.body.customToken, '법정대리인이 동의(approved)하면 통합 로그인 이어받기 가능');
r = await api('/api/billing', U, { action: 'pay', plan: 'pro', token: 'tok' });
ok(r.status === 403 && r.body.error === 'minor_payment_blocked', '동의를 받았어도 만 14세 미만은 유료 결제 불가');
setAt('minors/M2/birth', '2000-01-01');
r = await api('/api/billing', U, { action: 'pay', plan: 'pro', token: 'tok' });
ok(r.status === 409 && r.body.error === 'live_disabled', '만 14세가 지나면(승인 상태) 결제 검사를 통과');
setAt('minors/M2', null);
setAt('users/M2/consent', { minor: true, age14: false, terms: true, privacy: true });
r = await api('/api/sso-exchange', U, {});
ok(r.status === 403 && r.body.error === 'guardian_consent_required', '가입 때 만 14세 미만으로 기록됐는데 동의 요청 기록이 없으면(저장 실패 등) 안전하게 막음');
setAt('users/M2/consent', null);


// ---- 7) 생일·가입 기념일 혜택 ----
{
  const kst = (n) => new Date(n + 9 * 3600e3);
  const md = (n) => { const d = kst(n); return String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
  addUser('BD', {}); addUser('BD2', {});
  const tk = mintIdToken('BD');
  setAt('benefitConfig', { birthday: { enabled: true, credits: 50, windowDays: 7 }, anniversary: { enabled: true, credits: 20, windowDays: 7 } });
  let r7 = await api('/api/billing', tk, { action: 'benefits' });
  ok(r7.status === 200 && r7.body.benefits.kinds.birthday.why === 'no_birthday' && !r7.body.benefits.kinds.birthday.available, '혜택: 생일을 등록하지 않으면 받을 수 없음');
  setAt('profiles/BD/birthday', { md: md(Date.now() - 2 * 864e5), agreed: false });
  r7 = await api('/api/billing', tk, { action: 'claimBenefit', kind: 'birthday' });
  ok(r7.status === 409 && r7.body.error === 'birthday_required', '혜택: 동의(agreed)가 없으면 생일 혜택 불가');
  setAt('profiles/BD/birthday', { md: md(Date.now() - 2 * 864e5), agreed: true });
  r7 = await api('/api/billing', tk, { action: 'claimBenefit', kind: 'birthday' });
  ok(r7.status === 200 && r7.body.credits === 50 && tree.billing.BD.credits === 50, '혜택: 생일 이틀 뒤에도 기간 안이면 크레딧 +50');
  r7 = await api('/api/billing', tk, { action: 'claimBenefit', kind: 'birthday' });
  ok(r7.status === 409 && r7.body.error === 'already_claimed' && tree.billing.BD.credits === 50, '혜택: 같은 해에는 한 번만');
  setAt('profiles/BD/birthday', { md: md(Date.now() - 20 * 864e5), agreed: true });
  r7 = await api('/api/billing', mintIdToken('BD2'), { action: 'claimBenefit', kind: 'birthday' });
  ok(r7.status === 409, '혜택: 등록 없는 다른 회원은 받을 수 없음');
  setAt('profiles/BD2/birthday', { md: md(Date.now() - 20 * 864e5), agreed: true });
  r7 = await api('/api/billing', mintIdToken('BD2'), { action: 'claimBenefit', kind: 'birthday' });
  ok(r7.status === 409 && r7.body.error === 'not_in_window', '혜택: 생일이 20일 지났으면 기간 밖');
  r7 = await api('/api/billing', tk, { action: 'claimBenefit', kind: 'anniversary' });
  ok(r7.status === 409, '혜택: 가입한 지 1년이 안 됐으면 가입 기념일 아님');
  users.get('BD').createdAt = String(Date.UTC(new Date().getUTCFullYear() - 2, new Date().getUTCMonth(), new Date().getUTCDate()) - 864e5);
  r7 = await api('/api/billing', tk, { action: 'claimBenefit', kind: 'anniversary' });
  ok(r7.status === 200 && r7.body.credits === 20, '혜택: 가입 2주년(어제 기준 기간 안) 기념일 크레딧 +20');
  setAt('benefitConfig/birthday/enabled', false); setAt('benefits/BD', null);
  r7 = await api('/api/billing', tk, { action: 'claimBenefit', kind: 'birthday' });
  ok(r7.status === 409 && r7.body.error === 'benefit_closed', '혜택: 관리자가 끄면 받을 수 없음');
  setAt('benefitConfig/birthday/enabled', true); setAt('minors/BD', { status: 'pending', birth: '2016-01-01', guardian: { email: 'g@x.com' } });
  r7 = await api('/api/billing', tk, { action: 'claimBenefit', kind: 'birthday' });
  ok(r7.status === 403 && r7.body.error === 'minor_benefit_blocked', '혜택: 만 14세 미만은 받을 수 없음');
}
console.log(fail ? `\n${fail}건 실패` : '\nWorker API 테스트 모두 통과');
process.exit(fail ? 1 : 0);

// Cloudflare Worker 의 서버 기능 API 테스트: 가짜 Google/Firebase 서버(OAuth · 공개키 · Identity Toolkit · Realtime Database)를 만들어
// worker/index.js 를 통해 /api/admin-accounts · /api/billing · /api/sso-exchange · /api/pal-parents 등이 Vercel 과 같은 결과를 내는지 확인해요.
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
const storageObjs = new Map([['releases/PALbrowserSetup.exe', 2800000]]);
let forceConflictOnce = false;
const getAt = (p) => p.split('/').filter(Boolean).reduce((n, k) => (n == null ? n : n[k]), tree);
const setAt = (p, v) => { const ks = p.split('/').filter(Boolean); if (!ks.length) { tree = v || {}; return; } let n = tree; ks.slice(0, -1).forEach((k) => (n = n[k] = n[k] && typeof n[k] === 'object' ? n[k] : {})); if (v === null || v === undefined) delete n[ks[ks.length - 1]]; else n[ks[ks.length - 1]] = v; };
const etagOf = (v) => 'etag-' + crypto.createHash('md5').update(JSON.stringify(v === undefined ? null : v)).digest('hex').slice(0, 8);
const json = (o, status = 200, headers) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...(headers || {}) } });

async function fakeFetch(input, init) {
  const req = input instanceof Request ? input : new Request(input, init);
  const u = new URL(req.url); const method = req.method; const bodyText = ['GET', 'HEAD'].includes(method) ? '' : await req.text();
  calls.push(method + ' ' + u.host + u.pathname);
  if (u.host === 'storage.googleapis.com') { // 가짜 Firebase Storage: 파일이 있으면 206(서명이 있어야 함), 없으면 404
    const obj = decodeURIComponent(u.pathname.split('/').slice(2).join('/'));
    if (!u.searchParams.get('X-Goog-Signature')) return new Response('', { status: 403 });
    if (!storageObjs.has(obj)) return new Response('', { status: 404 });
    return new Response('x', { status: 206, headers: { 'content-range': 'bytes 0-0/' + storageObjs.get(obj) } });
  }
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

// ---- 8) 회원 탈퇴 검증 · 프로필 사진 · 기념일 이벤트 · 한꺼번에 지급 ----
{
  const nowS = Math.floor(Date.now() / 1000), prov = (...p) => ({ providerUserInfo: p.map((x) => ({ providerId: x })) });
  const tok = (uid, sp, ago = 10) => mintIdToken(uid, { auth_time: nowS - ago, firebase: { sign_in_provider: sp } });
  const del = (t, confirm = '탈퇴') => api('/api/account', t, { action: 'delete', confirm });
  addUser('GG', prov('google.com')); addUser('PW', prov('password')); addUser('BOTH', prov('google.com', 'password')); addUser('ADM', prov('google.com'));
  tree.admins.ADM = true;
  const seed = (u) => { setAt('users/' + u, { consent: { terms: true } }); setAt('profiles/' + u, { photo: 'data:image/png;base64,AAAA', birthday: { md: '01-02', agreed: true, at: 1 } }); setAt('minors/' + u, { status: 'approved', birth: '2015-01-01', guardian: { email: 'g@x.com' } }); setAt('billing/' + u, { plan: 'free', credits: 5 }); setAt('billingLedger/' + u + '/k1', { ts: 1, delta: 5 }); };
  let r8 = await del(null);
  ok(r8.status === 401, '탈퇴: 토큰 없으면 거절');
  seed('GG');
  r8 = await del(tok('GG', 'google.com'), '');
  ok(r8.status === 400 && r8.body.error === 'confirm_required' && users.has('GG'), '탈퇴: 확인 문구 없으면 거절');
  r8 = await del(tok('GG', 'google.com', 900));
  ok(r8.status === 401 && r8.body.error === 'reauth_required' && users.has('GG'), '탈퇴: 5분 넘게 지난 로그인은 다시 인증하라고 거절');
  r8 = await del(tok('GG', 'custom'));
  ok(r8.status === 403 && r8.body.error === 'google_reauth_required' && users.has('GG'), '탈퇴: Google 계정은 통합 로그인 이어받기 토큰으로 못 지움');
  r8 = await del(tok('GG', 'password'));
  ok(r8.status === 403 && r8.body.error === 'google_reauth_required', '탈퇴: Google 계정은 비밀번호 인증으로 못 지움');
  seed('BOTH'); r8 = await del(tok('BOTH', 'password'));
  ok(r8.status === 403 && r8.body.error === 'google_reauth_required' && users.has('BOTH'), '탈퇴: Google 과 비밀번호가 둘 다 있어도 Google 재인증이 필요');
  seed('PW'); r8 = await del(tok('PW', 'google.com'));
  ok(r8.status === 403 && r8.body.error === 'password_reauth_required', '탈퇴: 비밀번호 계정은 비밀번호로 다시 인증해야 함');
  r8 = await del(tok('ADM', 'google.com'));
  ok(r8.status === 403 && r8.body.error === 'admin_account' && users.has('ADM'), '탈퇴: 관리자 계정은 권한을 먼저 풀어야 함');
  r8 = await del(tok('GG', 'google.com'));
  ok(r8.status === 200 && !users.has('GG') && !getAt('users/GG') && !getAt('profiles/GG') && !getAt('minors/GG') && !getAt('benefits/GG'), '탈퇴: Google 재인증을 거치면 개인정보(users·profiles·minors)와 로그인 계정이 지워짐');
  ok(getAt('billing/GG') && getAt('billingLedger/GG'), '탈퇴: 결제·환불 기록(billing·ledger)은 법정 보관으로 남김');
  r8 = await del(tok('PW', 'password'));
  ok(r8.status === 200 && !users.has('PW') && !getAt('profiles/PW'), '탈퇴: 비밀번호 계정은 비밀번호 재인증으로 탈퇴');

  // 프로필 사진 이미지
  setAt('profiles/AV', { photo: 'data:image/png;base64,iVBORw0KGgo=' });
  const g1 = await worker.fetch(new Request('https://www.ramalok.kr/api/avatar?u=AV&v=1'), ENV);
  ok(g1.status === 200 && g1.headers.get('content-type') === 'image/png' && g1.headers.get('x-content-type-options') === 'nosniff' && (await g1.arrayBuffer()).byteLength === 8, '프로필 사진: /api/avatar 가 저장된 이미지를 그대로 내보냄');
  const g2 = await worker.fetch(new Request('https://www.ramalok.kr/api/avatar?u=NOPE'), ENV); ok(g2.status === 404, '프로필 사진: 없으면 404');
  const g3 = await worker.fetch(new Request('https://www.ramalok.kr/api/avatar?u=../users'), ENV); ok(g3.status === 400, '프로필 사진: 이상한 uid 는 400');
  setAt('profiles/AV', { photo: 'data:text/html;base64,PHNjcmlwdD4=' }); const g4 = await worker.fetch(new Request('https://www.ramalok.kr/api/avatar?u=AV'), ENV); ok(g4.status === 404, '프로필 사진: 이미지가 아닌 데이터는 내보내지 않음');

  // 기념일 이벤트(관리자 지정)
  addUser('EV1', {}); addUser('EV2', {}); addUser('EVK', {});
  const day = (n) => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  setAt('benefitEvents', {
    open: { name: '창립 기념', enabled: true, from: day(-1), to: day(1), yearly: false, credits: 30, audience: 'all', excludeMinors: true },
    only: { name: '선택 회원 선물', enabled: true, from: day(0), to: day(0), yearly: false, credits: 70, audience: 'selected', uids: { EV1: true } },
    past: { name: '지난 이벤트', enabled: true, from: day(-10), to: day(-5), credits: 10, audience: 'all' },
    off: { name: '꺼진 이벤트', enabled: false, from: day(0), to: day(0), credits: 10, audience: 'all' },
    yr: { name: '해마다', enabled: true, from: day(0).slice(5).padStart(10, '2000-'), to: day(0).slice(5).padStart(10, '2000-'), yearly: true, credits: 5, audience: 'all' },
  });
  let e = await api('/api/billing', mintIdToken('EV1'), { action: 'benefits' });
  const ids = e.body.benefits.events.map((x) => x.id).sort().join();
  ok(ids === 'only,open,yr', '이벤트: 기간 안·대상인 것만 보임(지난·꺼진 이벤트 제외): ' + ids);
  e = await api('/api/billing', mintIdToken('EV2'), { action: 'benefits' });
  ok(!e.body.benefits.events.some((x) => x.id === 'only'), '이벤트: 선택 대상이 아닌 회원에게는 안 보임');
  e = await api('/api/billing', mintIdToken('EV2'), { action: 'claimBenefit', kind: 'event', id: 'only' });
  ok(e.status === 409, '이벤트: 대상이 아니면 받을 수 없음');
  e = await api('/api/billing', mintIdToken('EV1'), { action: 'claimBenefit', kind: 'event', id: 'only' });
  ok(e.status === 200 && e.body.credits === 70 && getAt('billing/EV1').credits === 70, '이벤트: 대상 회원이 받으면 크레딧 +70');
  e = await api('/api/billing', mintIdToken('EV1'), { action: 'claimBenefit', kind: 'event', id: 'only' });
  ok(e.status === 409 && e.body.error === 'already_claimed' && getAt('billing/EV1').credits === 70, '이벤트: 한 번만 받음');
  e = await api('/api/billing', mintIdToken('EV1'), { action: 'claimBenefit', kind: 'event', id: 'yr' }); e = await api('/api/billing', mintIdToken('EV1'), { action: 'claimBenefit', kind: 'event', id: 'yr' });
  ok(e.status === 409 && getAt('benefits/EV1/events/yr/' + new Date().getFullYear()), '이벤트: 해마다 반복 이벤트는 그해 한 번만');
  setAt('minors/EVK', { status: 'approved', birth: '2016-01-01', guardian: { email: 'g@x.com' } });
  e = await api('/api/billing', mintIdToken('EVK'), { action: 'claimBenefit', kind: 'event', id: 'open' });
  ok(e.status === 403 && e.body.error === 'minor_benefit_blocked', '이벤트: 만 14세 미만 제외(옵션)');

  // 한꺼번에 지급
  addUser('NB', {}); addUser('T1', {}); addUser('T2', {});
  const ADM = mintIdToken('OWN'), N = (u) => (getAt('billing/' + u) || {}).credits || 0;
  let bgr = await api('/api/billing', mintIdToken('NB'), { action: 'bulkGrant', audience: { type: 'list', emails: ['t1@x.com'] }, credits: 10, reason: 't', batchId: 'batch-0001' });
  ok(bgr.status === 403, '일괄 지급: 요금 담당이 아니면 거절 ' + JSON.stringify(bgr));
  bgr = await api('/api/billing', ADM, { action: 'bulkGrant', audience: { type: 'list', emails: ['t1@x.com', 't2@x.com', 'nobody@x.com'] }, credits: 25, reason: '테스트 지급', batchId: 'batch-0002' });
  ok(bgr.status === 200 && bgr.body.granted === 2 && bgr.body.missing.length === 1 && N('T1') === 25 && N('T2') === 25, '일괄 지급: 선택한 회원(이메일)에게 즉시 지급, 없는 이메일은 알려 줌');
  const before = N('T1');
  bgr = await api('/api/billing', ADM, { action: 'bulkGrant', audience: { type: 'list', emails: ['t1@x.com'] }, credits: 25, reason: '테스트 지급', batchId: 'batch-0002' });
  ok(bgr.body.skippedDone === 1 && N('T1') === before, '일괄 지급: 같은 batchId 로 다시 보내도 두 번 지급되지 않음');
  bgr = await api('/api/billing', ADM, { action: 'bulkGrant', dryRun: true, audience: { type: 'all' }, credits: 5, reason: '미리보기' });
  const total = users.size; ok(bgr.status === 200 && bgr.body.dryRun === true && bgr.body.processed === total && bgr.body.skippedMinor >= 1 && !getAt('benefitGrants/batch-0003'), '일괄 지급: 미리보기는 대상 수만 세고 지급하지 않음(만 14세 미만 제외)', JSON.stringify(bgr) + users.size);
  bgr = await api('/api/billing', ADM, { action: 'bulkGrant', audience: { type: 'all' }, credits: 5, reason: '전체', batchId: 'batch-0003' });
  ok(bgr.status === 400 && bgr.body.error === 'confirm_required', '일괄 지급: 전체 지급은 확인 문구가 있어야 함');
  const m3 = N('T2');
  bgr = await api('/api/billing', ADM, { action: 'bulkGrant', audience: { type: 'all' }, credits: 5, reason: '전체', batchId: 'batch-0003', confirm: '전체지급' });
  ok(bgr.status === 200 && bgr.body.done === true && bgr.body.granted >= 5 && N('T2') === m3 + 5 && N('EVK') === 0, '일괄 지급: 전체 회원 지급(만 14세 미만 제외)');
  bgr = await api('/api/billing', ADM, { action: 'bulkGrant', audience: { type: 'list', emails: ['t2@x.com'] }, planId: 'pro', planDays: 30, reason: '요금제 선물', batchId: 'batch-0004' });
  ok(bgr.status === 200 && getAt('billing/T2').plan === 'pro', '일괄 지급: 요금제도 지급 가능');
  bgr = await api('/api/billing', ADM, { action: 'bulkGrant', audience: { type: 'list', emails: ['t2@x.com'] }, reason: '빈', batchId: 'batch-0005' });
  ok(bgr.status === 400 && bgr.body.error === 'nothing_to_grant', '일괄 지급: 지급할 것이 없으면 거절');
}

// ---- 9) 요금제에는 크레딧이 같이 오고, 크레딧에는 유효기간(기본 1년)이 있음 ----
{
  addUser('CX', {}); addUser('CY', {}); addUser('CZ', {});
  const tk = mintIdToken('CX'), ADM = mintIdToken('OWN'), B = (u) => getAt('billing/' + u) || {}, lots = (u) => Object.values(getAt('billingLots/' + u) || {});
  const DAYMS = 86400000;
  setAt('plans/pro', { name: '프로', price: 9900, credits: 500 });
  setAt('plans/plus', { name: '플러스', price: 4900, credits: 200, creditDays: 30 });
  setAt('coupons/PLANCP', { type: 'plan', plan: 'pro', days: 30, active: true, maxUses: 5, used: 0 });
  let c9 = await api('/api/billing', tk, { action: 'redeem', code: 'plancp' });
  ok(c9.status === 200 && B('CX').plan === 'pro' && B('CX').credits === 500 && c9.body.applied.some((x) => x.includes('크레딧 500')), '요금제 쿠폰: 요금제와 함께 그 요금제의 크레딧(500)도 지급');
  const l0 = lots('CX')[0]; ok(l0 && l0.remaining === 500 && Math.abs(l0.exp - (Date.now() + 365 * DAYMS)) < 60000, '크레딧 유효기간: 기본 1년(365일)');
  c9 = await api('/api/billing', tk, { action: 'me' });
  ok(c9.body.billing.lots.length === 1 && c9.body.billing.lots[0].remaining === 500 && c9.body.billing.lots[0].exp > Date.now(), '내 정보: 크레딧 묶음과 만료일을 알려 줌');
  // 요금제 구매(테스트 결제)도 크레딧이 같이 옴
  let t9 = await api('/api/billing', ADM, { action: 'pay', plan: 'pro', token: 'x', test: true });
  ok(t9.status === 200 && t9.body.billing.credits >= 500, '요금제 결제(테스트): 크레딧 함께 지급');
  // 관리자 요금제 변경
  c9 = await api('/api/billing', ADM, { action: 'setPlan', email: 'cy@x.com', plan: 'pro', days: 30 });
  ok(c9.status === 200 && B('CY').credits === 500, '관리자 요금제 변경: 요금제 크레딧도 함께 지급(기본)');
  c9 = await api('/api/billing', ADM, { action: 'setPlan', email: 'cz@x.com', plan: 'pro', days: 30, withCredits: false });
  ok(c9.status === 200 && B('CZ').plan === 'pro' && !B('CZ').credits, '관리자 요금제 변경: "크레딧 제외" 선택 가능');
  // 요금제별 유효기간 · 지급별 유효기간 · 전체 설정
  c9 = await api('/api/billing', ADM, { action: 'setPlan', email: 'cz@x.com', plan: 'plus', days: 30 });
  ok(Math.abs(lots('CZ')[0].exp - (Date.now() + 30 * DAYMS)) < 60000, '요금제 크레딧 유효기간: 요금제에 정한 값(30일)을 따름');
  c9 = await api('/api/billing', ADM, { action: 'grant', email: 'cz@x.com', credits: 10, reason: '단기', creditDays: 7 });
  ok(Math.abs(lots('CZ').find((l) => l.amount === 10).exp - (Date.now() + 7 * DAYMS)) < 60000, '지급별 유효기간: 관리자가 정한 7일');
  c9 = await api('/api/billing', ADM, { action: 'grant', email: 'cz@x.com', credits: 11, reason: '무기한', creditDays: 0 });
  ok(lots('CZ').find((l) => l.amount === 11).exp === 0, '유효기간 0 = 만료 없음');
  setAt('creditConfig', { expiryDays: 90 });
  await api('/api/billing', ADM, { action: 'grant', email: 'cy@x.com', credits: 12, reason: '전체 설정' });
  ok(Math.abs(lots('CY').find((l) => l.amount === 12).exp - (Date.now() + 90 * DAYMS)) < 60000, '전체 설정: 관리자가 바꾼 기본 유효기간(90일)이 적용됨');
  // 사용: 먼저 만료되는 것부터 차감 / 만료 소멸
  setAt('creditConfig', null); const cx = Object.keys(getAt('billingLots/CZ'));
  const lotKeyShort = cx.find((k) => getAt('billingLots/CZ/' + k).amount === 10), lotKeyNever = cx.find((k) => getAt('billingLots/CZ/' + k).amount === 11);
  const zt = mintIdToken('CZ'); const before = B('CZ').credits;
  c9 = await api('/api/billing', zt, { action: 'spend', amount: 5, service: 't' });
  ok(c9.status === 200 && getAt('billingLots/CZ/' + lotKeyShort).remaining === 5 && getAt('billingLots/CZ/' + lotKeyNever).remaining === 11, '사용: 먼저 만료되는 묶음부터 차감, 만료 없는 크레딧은 마지막');
  setAt('billingLots/CZ/' + lotKeyShort + '/exp', Date.now() - 1000);
  c9 = await api('/api/billing', zt, { action: 'me' });
  ok(c9.body.billing.credits === before - 5 - 5 && getAt('billingLots/CZ/' + lotKeyShort).remaining === 0 && Object.values(getAt('billingLedger/CZ')).some((l) => l.reason === '크레딧 유효기간 만료' && l.delta === -5), '만료: 기간이 지난 크레딧은 소멸하고 내역에 남음 (' + c9.body.billing.credits + ')');
  c9 = await api('/api/billing', zt, { action: 'spend', amount: 99999 }); ok(c9.status === 402, '만료된 크레딧은 쓸 수 없음');
  // 기존(묶음 없는) 잔액은 기본 유효기간이 붙은 묶음으로 바뀜
  setAt('billing/CY', { plan: 'free', planUntil: 0, credits: 40, updatedAt: 1 }); setAt('billingLots/CY', null);
  c9 = await api('/api/billing', mintIdToken('CY'), { action: 'me' });
  ok(c9.body.billing.credits === 40 && c9.body.billing.lots.length === 1 && c9.body.billing.lots[0].remaining === 40 && c9.body.billing.lots[0].exp > Date.now(), '기존 크레딧: 묶음으로 옮기고 기본 유효기간 적용');
  // 한꺼번에 요금제 지급도 크레딧 포함
  addUser('CW', {});
  c9 = await api('/api/billing', ADM, { action: 'bulkGrant', audience: { type: 'list', emails: ['cw@x.com'] }, planId: 'pro', planDays: 30, reason: '요금제 선물', batchId: 'batch-cw-1' });
  ok(c9.status === 200 && B('CW').plan === 'pro' && B('CW').credits === 500, '일괄 지급: 요금제를 주면 요금제 크레딧도 함께');
}

// ---- 10) 동의가 끝난 아동이 만 14세가 되면 제한이 풀림 ----
{
  addUser('AG', {}); addUser('AY', {});
  const bd = (yrs) => new Date(Date.now() + 9 * 3600e3 - yrs * 365.25 * 864e5 - 5 * 864e5).toISOString().slice(0, 10);
  const day = (n) => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  setAt('benefitEvents/ageTest', { name: '연령 테스트', enabled: true, from: day(-1), to: day(1), credits: 9, audience: 'all', excludeMinors: true });
  setAt('minors/AG', { status: 'approved', birth: bd(15), guardian: { email: 'g@x.com' } });
  setAt('minors/AY', { status: 'approved', birth: bd(10), guardian: { email: 'g@x.com' } });
  let a10 = await api('/api/billing', mintIdToken('AG'), { action: 'claimBenefit', kind: 'event', id: 'ageTest' });
  ok(a10.status === 200 && a10.body.credits === 9, '아동 → 만 14세 이상이 되면(동의 완료) 혜택을 받을 수 있음');
  a10 = await api('/api/billing', mintIdToken('AY'), { action: 'claimBenefit', kind: 'event', id: 'ageTest' });
  ok(a10.status === 403 && a10.body.error === 'minor_benefit_blocked', '아직 만 14세 미만이면 동의가 끝났어도 혜택 불가');
}
// ---- 11) 다운로드 링크 (/api/download): 로그인·약관 동의·파일 존재·유효시간 ----
{
  addUser('DL1', {});
  const ENVD = { ...ENV, FIREBASE_STORAGE_BUCKET: 'test-proj.appspot.com' };
  const get = async (q, token, env) => { const r = await worker.fetch(new Request('https://www.ramalok.kr/api/download' + q, { headers: token ? { authorization: 'Bearer ' + token } : {} }), env || ENVD); return { status: r.status, body: await r.json() }; };
  let d = await get('?file=PALbrowserSetup.exe');
  ok(d.status === 401, '다운로드: 로그인 없이는 401');
  d = await get('?file=hack.exe', mintIdToken('DL1'));
  ok(d.status === 400 && d.body.error === 'invalid_file', '다운로드: 목록에 없는 파일은 400');
  d = await get('?file=PALbrowserSetup.exe', mintIdToken('DL1'));
  ok(d.status === 403 && d.body.error === 'consent_required', '다운로드: 약관 동의 기록이 없으면 403');
  setAt('users/DL1/downloadConsent/pal_browser', { v: '2000-01-01', at: 1 });
  d = await get('?file=PALbrowserSetup.exe', mintIdToken('DL1'));
  ok(d.status === 403, '다운로드: 옛 버전 동의는 인정되지 않음');
  setAt('users/DL1/downloadConsent/pal_browser', { v: '2026-12-01', at: Date.now() });
  d = await get('?file=PALbrowserSetup.exe', mintIdToken('DL1'));
  ok(d.status === 200 && d.body.ttl === 60 && /X-Goog-Signature=/.test(d.body.url) && /attachment/.test(decodeURIComponent(d.body.url)) && d.body.expiresAt > Date.now(), '다운로드: 동의 후 기본 60초 서명 링크 발급');
  ok(/X-Goog-Expires=60&/.test(d.body.url), '다운로드: 링크 유효시간이 서명에 60초로 들어감');
  setAt('downloadConfig/ttlSec', 120);
  d = await get('?file=PALbrowserSetup.exe', mintIdToken('DL1'));
  ok(d.status === 200 && d.body.ttl === 120 && /X-Goog-Expires=120&/.test(d.body.url), '다운로드: 관리자가 정한 유효시간(120초) 적용');
  setAt('downloadConfig/ttlSec', 99999);
  d = await get('?file=PALbrowserSetup.exe', mintIdToken('DL1'));
  ok(d.body.ttl === 600, '다운로드: 유효시간은 10~600초로 맞춰짐');
  d = await get('?file=PALbrowserSetup.apk', mintIdToken('DL1'));
  ok(d.status === 404 && d.body.error === 'file_not_found', '다운로드: 저장소에 파일이 없으면 링크 대신 404(준비 중)');
  d = await get('?status=pal_browser');
  ok(d.status === 200 && d.body.files['PALbrowserSetup.exe'].ready === true && d.body.files['PALbrowserSetup.apk'].ready === false, '다운로드: 상태 조회(로그인 없이) — 있는 파일만 ready');
  d = await get('?file=PALbrowserSetup.exe', mintIdToken('DL1'), ENV);
  ok(d.status === 500 && d.body.error === 'server_misconfigured', '다운로드: 저장소 이름 환경변수가 없으면 500 안내');
}
// 9) PAL edu 패런츠 (학부모 앱 API): 학생번호 발급 → 학생번호 로그인 → 요약 · 메시지 → 번호 바꾸기 · 지우기
{
  const { createRequire } = await import('node:module');
  const pp = createRequire(import.meta.url)(path.join(root, 'lib/pal-parents-core.js'));
  const AID = 'ACAD0001', D = 'palacademy/data/' + AID;
  const kst = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
  const today = kst(Date.now());
  ['PT1', 'PS1', 'PX1'].forEach((u) => addUser(u, {}));
  setAt('palacademy/academies/' + AID, { name: '테스트학원', phone: '02-000-0000', owner: 'PT1' });
  setAt('palacademy/members/' + AID, { PT1: { role: 'teacher' }, PS1: { role: 'staff', perm: { students: false } } });
  setAt(D + '/students', { st1: { name: '김학생', grade: '고2', school: '한빛고', phone: '010-1111-2222', pphone: '010-3333-4444', fee: 300000, memo: '내부 메모', classes: { c1: true }, pt: 5 }, st2: { name: '이학생', grade: '고1' } });
  setAt(D + '/classes/c1', { name: '수학A', room: '1관', sched: [{ d: 1, s: '16:00', e: '18:00' }] });
  setAt(D + '/progress/c1/p1', { ord: 1, date: today, unit: '수열', content: '등차수열', hw: '쎈 p.10~12' });
  setAt(D + '/points/st1/k1', { k: 'good', name: '칭찬', pts: 2, cid: 'c1', at: Date.now() });
  setAt(D + '/attend/st1/' + today, { c1: { st: 'late', min: 5 } });
  setAt(D + '/tests/t1', { name: '단원평가', date: today, cid: 'c1', max: 100 });
  setAt(D + '/scores/t1/st1', { score: 88 });
  const PU = '/api/pal-parents';
  const call = async (body, token, headers) => { const r = await worker.fetch(new Request('https://www.ramalok.kr' + PU, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(headers || {}) }, body: JSON.stringify(body || {}) }), ENV); return { status: r.status, body: await r.json(), cors: r.headers.get('access-control-allow-origin') }; };
  let q = await worker.fetch(new Request('https://www.ramalok.kr' + PU, { method: 'OPTIONS' }), ENV);
  ok(q.status === 200 && q.headers.get('access-control-allow-origin') === '*', '패런츠: 앱용 CORS(OPTIONS) 허용');
  q = await call({ action: 'summary' });
  ok(q.status === 401 && q.body.error === 'bad_token' && q.cors === '*', '패런츠: 토큰 없이 요약 → 401');
  q = await call({ action: 'issue', aid: AID, sids: ['st1'] });
  ok(q.status === 401 && q.body.error === 'missing_token', '패런츠: 학원 로그인 없이 학생번호 발급 → 401');
  q = await call({ action: 'issue', aid: AID, sids: ['st1'] }, mintIdToken('PX1'));
  ok(q.status === 403 && q.body.error === 'not_member', '패런츠: 학원 구성원이 아니면 발급 403');
  q = await call({ action: 'issue', aid: AID, sids: ['st1'] }, mintIdToken('PS1'));
  ok(q.status === 403 && q.body.error === 'no_permission', "패런츠: '학생 관리' 권한이 꺼진 직원은 발급 403");
  q = await call({ action: 'issue', aid: AID, sids: ['st1', 'st2', 'nobody', '../x'] }, mintIdToken('PT1'));
  const code1 = q.body.codes && q.body.codes.st1;
  ok(q.status === 200 && pp.CODE_RE.test(code1 || '') && pp.CODE_RE.test(q.body.codes.st2 || '') && Object.keys(q.body.codes).length === 2, '패런츠: 선생님이 학생번호 발급(영숫자 8자, 없는 학생은 건너뜀)');
  ok(getAt(D + '/students/st1/palNo') === code1 && getAt('palacademy/palno/' + code1).sid === 'st1' && getAt('palacademy/palno/' + code1).aid === AID, '패런츠: 학생 정보와 번호표(palno)에 함께 저장');
  q = await call({ action: 'login', code: 'abc' });
  ok(q.status === 400 && q.body.error === 'bad_code', '패런츠: 8자리가 아니면 400');
  q = await call({ action: 'login', code: 'ZZZZ2222' });
  ok(q.status === 404 && q.body.error === 'not_found', '패런츠: 없는 학생번호 → 404');
  q = await call({ action: 'login', code: code1.toLowerCase().slice(0, 4) + '-' + code1.toLowerCase().slice(4) });
  const tok1 = q.body.token;
  ok(q.status === 200 && tok1 && q.body.child.name === '김학생' && q.body.academy.name === '테스트학원' && q.body.exp > Date.now() + 50 * 864e5, '패런츠: 소문자 · 하이픈을 섞어도 학생번호로 로그인');
  q = await call({ action: 'summary', token: tok1 });
  const sj = JSON.stringify(q.body);
  ok(q.status === 200 && q.body.child.school === '한빛고' && q.body.classes[0].name === '수학A' && q.body.points.total === 5 && q.body.points.recent[0].cls === '수학A', '패런츠: 요약 — 학생 · 반 · 포인트');
  ok(q.body.homework.length === 1 && q.body.homework[0].hw === '쎈 p.10~12' && q.body.attend[0].items[0].st === 'late' && q.body.tests[0].score === 88, '패런츠: 요약 — 숙제 · 출결 · 시험 점수');
  ok(!/010-1111|010-3333|300000|내부 메모/.test(sj), '패런츠: 연락처 · 수강료 · 내부 메모는 학부모에게 보내지 않음');
  q = await call({ action: 'send', token: tok1, text: '  오늘 조금 늦어요  ' });
  ok(q.status === 200 && q.body.sent.text === '오늘 조금 늦어요' && getAt(D + '/msgMeta/st1').unreadA === 1 && getAt(D + '/msgMeta/st1').lastFrom === 'parent', '패런츠: 학부모 메시지 보내기 → 학원 안 읽음 1');
  q = await call({ action: 'send', token: tok1, text: '또' });
  ok(q.status === 429 && q.body.error === 'too_fast', '패런츠: 너무 빨리 이어 보내면 429');
  q = await call({ action: 'send', token: tok1, text: '   ' });
  ok(q.status === 400, '패런츠: 빈 메시지는 400');
  setAt(D + '/msgs/st1/-Zreply', { from: 'academy', text: '네, 알겠습니다', at: Date.now() + 1, by: '김선생' });
  setAt(D + '/msgMeta/st1/unreadP', 1);
  q = await call({ action: 'messages', token: tok1 });
  ok(q.status === 200 && q.body.messages.length === 2 && q.body.messages[1].from === 'academy' && q.body.messages[1].by === '김선생' && getAt(D + '/msgMeta/st1/unreadP') === 0, '패런츠: 메시지 목록 + 읽음 처리');
  const parts = tok1.split('.'); const forged = Buffer.from(JSON.stringify({ a: AID, s: 'st2', c: code1, i: 1, e: Date.now() + 1e9 })).toString('base64url') + '.' + parts[1];
  q = await call({ action: 'summary', token: forged });
  ok(q.status === 401 && q.body.error === 'bad_token', '패런츠: 다른 학생으로 바꾼(위조한) 토큰 → 401');
  const expired = await pp.signToken(ENV, globalThis.crypto.subtle, { a: AID, s: 'st1', c: code1, i: 1, e: Date.now() - 1000 });
  q = await call({ action: 'summary', token: expired });
  ok(q.status === 401 && q.body.error === 'token_expired', '패런츠: 기간이 끝난 토큰 → 401');
  q = await call({ action: 'issue', aid: AID, sids: ['st1'] }, mintIdToken('PT1'));
  const code2 = q.body.codes && q.body.codes.st1;
  ok(q.status === 200 && code2 && code2 !== code1 && !getAt('palacademy/palno/' + code1) && getAt('palacademy/palno/' + code2).sid === 'st1', '패런츠: 다시 발급하면 옛 번호는 지워짐');
  q = await call({ action: 'summary', token: tok1 });
  ok(q.status === 401 && q.body.error === 'revoked', '패런츠: 옛 번호로 받은 토큰은 바로 못 씀');
  q = await call({ action: 'login', code: code2 });
  const tok2 = q.body.token;
  q = await call({ action: 'revoke', aid: AID, sid: 'st1' }, mintIdToken('PT1'));
  ok(q.status === 200 && getAt(D + '/students/st1/palNo') === undefined && !getAt('palacademy/palno/' + code2), '패런츠: 학생번호 지우기');
  q = await call({ action: 'summary', token: tok2 });
  ok(q.status === 401 && q.body.error === 'revoked', '패런츠: 지운 번호의 토큰 → 401');
  const ip = { 'cf-connecting-ip': '203.0.113.9' };
  for (const x of 'ABC') await call({ action: 'login', code: 'ZZZZ333' + x }, null, ip);
  const pf = getAt('palacademy/pfail') || {}; const pk = Object.keys(pf)[0];
  ok(pk && pf[pk].n === 3 && pf[pk].d === today && !pk.includes('203'), '패런츠: 틀린 번호 횟수를 IP 해시로 셈');
  setAt('palacademy/pfail/' + pk, { d: today, n: 40 });
  q = await call({ action: 'login', code: getAt(D + '/students/st2/palNo') }, null, ip);
  ok(q.status === 429 && q.body.error === 'too_many_tries', '패런츠: 하루 40번 넘게 틀리면 그날은 429');
  q = await call({ action: 'login', code: getAt(D + '/students/st2/palNo') }, null, { 'cf-connecting-ip': '198.51.100.7' });
  ok(q.status === 200 && q.body.child.name === '이학생', '패런츠: 다른 곳에서는 정상 로그인');
  q = await worker.fetch(new Request('https://www.ramalok.kr' + PU, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"action":"login","code":"AAAA2222"}' }), { ASSETS: ENV.ASSETS });
  ok(q.status === 500 && (await q.json()).error === 'server_misconfigured', '패런츠: 환경변수가 없으면 500 안내');
}
// 10) PAL 출결 시스템 (테스트용 /api/pal-attend): 이용권(Google Pay 테스트 1000원) → 키오스크 출결 → 부모 알림 → 통화 신호 · ARS · 폭언 대응 · 시스템 관리자
{
  const { createRequire } = await import('node:module');
  const rq = createRequire(import.meta.url);
  const pp = rq(path.join(root, 'lib/pal-parents-core.js'));
  const AID = 'ACAD0002', D = 'palacademy/data/' + AID, L = 'palacademy/lab/' + AID, AU = '/api/pal-attend';
  const kst = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
  const nowK = new Date(Date.now() + 9 * 3600e3), dow = nowK.getUTCDay(), mm = nowK.getUTCHours() * 60 + nowK.getUTCMinutes();
  const hhmm = (m) => String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0') + ':' + String(((m % 60) + 60) % 60).padStart(2, '0');
  ['AO', 'AT', 'AX', 'AADM'].forEach((u) => addUser(u, {}));
  tree.admins.AADM = true;
  setAt('palacademy/academies/' + AID, { name: '출결학원', phone: '02-111-1111', owner: 'AO' });
  setAt('palacademy/members/' + AID, { AO: { role: 'owner', name: '원장' }, AT: { role: 'teacher', name: '박선생' } });
  setAt(D + '/students', { s1: { name: '김학생', grade: '고1', phone: '010-1234-5678', parentPhone: '010-4444-9021', classes: { c1: true } }, s2: { name: '이학생', phone: '010-9999-5678' } });
  setAt(D + '/classes/c1', { name: '수학A', sched: [{ d: dow, s: hhmm(mm - 20), e: hhmm(mm + 60) }] });
  const call = async (body, token) => { const r = await worker.fetch(new Request('https://www.ramalok.kr' + AU, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) }), ENV); return { status: r.status, body: await r.json() }; };
  const TO = mintIdToken('AO'), TT = mintIdToken('AT'), TX = mintIdToken('AX'), TA = mintIdToken('AADM');
  let q = await call({ action: 'roster', aid: AID });
  ok(q.status === 401, '출결: 로그인 없이 → 401');
  q = await call({ action: 'roster', aid: AID }, TX);
  ok(q.status === 403 && q.body.error === 'not_member', '출결: 다른 학원 직원 → 403');
  q = await call({ action: 'roster', aid: AID }, TT);
  ok(q.status === 402 && q.body.error === 'subscription_required', '출결: 이용권이 없으면 → 402');
  q = await call({ action: 'status', aid: AID }, TT);
  ok(q.status === 200 && q.body.price === 1000 && q.body.mode === 'test' && q.body.sub.active === false, '출결: 이용권 기본 가격 1000원 · 테스트 환경');
  q = await call({ action: 'pay', aid: AID, token: 'gpay-token', test: true }, TT);
  ok(q.status === 403 && q.body.error === 'owner_only', '출결: 결제는 학원 대표만');
  q = await call({ action: 'pay', aid: AID, token: 'gpay-token', test: false }, TO);
  ok(q.status === 409 && q.body.error === 'live_disabled', '출결: 실제 결제는 아직 막힘');
  q = await call({ action: 'pay', aid: AID, token: 'gpay-token', test: true }, TO);
  ok(q.status === 200 && q.body.charged === false && q.body.sub.active && getAt('palacademy/laborders/' + AID) && getAt('palacademy/labsub/' + AID).until > Date.now() + 29 * 864e5, '출결: Google Pay 테스트 결제 → 30일 이용권 (청구 없음)');
  q = await call({ action: 'roster', aid: AID }, TT);
  ok(q.status === 200 && q.body.students.length === 2 && q.body.classes[0].name === '수학A' && !JSON.stringify(q.body).includes('010-1234'), '출결: 명단 (전화번호는 안 보냄)');
  q = await call({ action: 'issue', aid: AID, sids: ['s1'] }, TO); // 학생번호는 기존 /api/pal-parents 가 발급
  q = await worker.fetch(new Request('https://www.ramalok.kr/api/pal-parents', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + TO }, body: JSON.stringify({ action: 'issue', aid: AID, sids: ['s1'] }) }), ENV);
  const code = (await q.json()).codes.s1;
  q = await call({ action: 'kiosk', aid: AID, code: 'ZZZZ2222' }, TT);
  ok(q.status === 404, '출결: 없는 학생번호 → 404');
  q = await call({ action: 'kiosk', aid: AID, code: code.toLowerCase() }, TT);
  ok(q.status === 200 && q.body.kind === 'in' && q.body.marks[0].st === 'late' && q.body.marks[0].cls === '수학A' && getAt(L + '/checkins/' + kst(Date.now()) + '/s1').in, '출결: 키오스크 등원 → 지각 20분 기록');
  ok(!getAt(D + '/attend') && !getAt(D + '/pfeed'), '출결: 기본은 테스트 데이터만 (기존 출결에는 안 씀)');
  q = await call({ action: 'kiosk', aid: AID, code }, TT);
  ok(q.body.kind === 'again', '출결: 곧바로 다시 찍으면 중복 안내');
  q = await call({ action: 'kiosk', aid: AID, phone4: '5678' }, TT);
  ok(q.status === 200 && q.body.candidates && q.body.candidates.length === 2, '출결: 전화 뒤 4자리가 겹치면 후보 목록');
  q = await call({ action: 'setSettings', aid: AID, settings: { mirror: true } }, TO);
  q = await call({ action: 'mark', aid: AID, sid: 's2', cid: 'c1', st: 'absent', note: '감기' }, TT);
  ok(q.status === 200 && getAt(L + '/attend/' + kst(Date.now()) + '/s2/c1').st === 'absent' && getAt(D + '/attend/s2/' + kst(Date.now()) + '/c1').st === 'absent', '출결: 직원이 결석 처리 (연동 켜면 기존 출결에도 기록)');
  // 학부모
  q = await worker.fetch(new Request('https://www.ramalok.kr/api/pal-parents', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'login', code }) }), ENV);
  const ptok = (await q.json()).token;
  q = await call({ action: 'config', token: ptok });
  ok(q.status === 200 && q.body.academy.name === '출결학원' && q.body.ars.legal.on === true && /폭언/.test(q.body.ars.legal.notice) && q.body.ice[0].urls[0].startsWith('stun:') && q.body.child.name === '김학생', '부모: 설정 — ARS 기본 문구에 산업안전보건법 안내 포함');
  q = await call({ action: 'poll', token: ptok, since: 0 });
  ok(q.status === 200 && q.body.feed.some((f) => f.t === 'late' && /등원/.test(f.text)) && getAt(L + '/hb/s1').at, '부모: 등원 알림을 받음 + 접속 표시');
  const lastAt = q.body.feed[q.body.feed.length - 1].at;
  q = await call({ action: 'poll', token: ptok, since: lastAt });
  ok(q.body.feed.length === 0, '부모: 이미 받은 알림은 다시 안 옴');
  q = await call({ action: 'kiosk', aid: AID, code, force: 'out' }, TT);
  ok(q.body.kind === 'out' && q.body.marks.some((m) => m.st === 'early'), '출결: 하원(수업 중 → 조퇴)');
  q = await call({ action: 'poll', token: ptok, since: lastAt, today: true });
  ok(q.body.feed.some((f) => f.t === 'out') && q.body.today.out > 0 && q.body.today.items[0].st === 'early', '부모: 하원 알림 + 오늘 출결');

  // 학부모 로그인: 자녀 이름 + 학부모 전화번호 뒤 4자리
  q = await call({ action: 'login', aid: AID, name: '김 학생', phone4: '9999' });
  ok(q.status === 404 && q.body.error === 'not_found', '부모 로그인: 번호가 틀리면 404');
  q = await call({ action: 'login', aid: AID, name: '박없음', phone4: '9021' });
  ok(q.status === 404, '부모 로그인: 없는 이름 404');
  q = await call({ action: 'login', aid: AID, name: '김학생', phone4: '90' });
  ok(q.status === 400 && q.body.error === 'bad_phone4', '부모 로그인: 4자리가 아니면 400');
  q = await call({ action: 'login', aid: AID, name: ' 김 학생 ', phone4: '9021' });
  const ptok3 = q.body.token;
  ok(q.status === 200 && ptok3 && q.body.child.name === '김학생' && q.body.academy.name === '출결학원', '부모 로그인: 이름(띄어쓰기 무시) + 학부모 번호 뒤 4자리로 로그인');
  q = await call({ action: 'poll', token: ptok3, since: 0 });
  ok(q.status === 200 && q.body.feed.length > 0, '부모 로그인: 이 토큰으로 알림 받기');
  q = await call({ action: 'login', aid: AID, name: '이학생', phone4: '5678' });
  ok(q.status === 200, '부모 로그인: 학부모 번호가 없으면 학생 연락처 뒤 4자리로');
  for (let i = 0; i < 10; i++) await call({ action: 'login', aid: AID, name: '김학생', phone4: '000' + (i % 10) });
  q = await call({ action: 'login', aid: AID, name: '김학생', phone4: '9021' });
  ok(q.status === 429 && q.body.error === 'locked', '부모 로그인: 같은 학생에게 하루 10번 틀리면 잠김(맞는 번호도 막음)');
  setAt('palacademy/labfail', {});
  setAt(D + '/students/s1/parentPhone', '010-4444-7777');
  q = await call({ action: 'poll', token: ptok3, since: 0 });
  ok(q.status === 401 && q.body.error === 'revoked', '부모 로그인: 등록 번호가 바뀌면 옛 토큰은 못 씀');
  const forged = ptok3.split('.')[0] + '.' + 'AAAA';
  q = await call({ action: 'poll', token: forged, since: 0 });
  ok(q.status === 401, '부모 로그인: 위조 토큰 401');
  setAt(D + '/students/s1/parentPhone', '010-4444-9021');
  // ARS
  q = await call({ action: 'arsSet', aid: AID, ars: { greeting: '안녕하세요', nodes: { root: { say: '1번 상담', keys: { '1': { label: '연결', a: { t: 'connect', dept: '상담' } }, '5': { label: 'x', a: { t: 'evil' } }, 'a': { label: 'y', a: { t: 'hangup' } } } } }, legal: { notice: '폭언 삼가 주세요' } } }, TT);
  ok(q.status === 200 && Object.keys(q.body.ars.nodes.root.keys).join() === '1' && q.body.ars.legal.notice === '폭언 삼가 주세요' && q.body.ars.legal.warn1, '출결: ARS 저장 — 허용 안 된 키 · 동작은 걸러냄, 빈 문구는 기본값');
  // 통화: 학부모 → 상담원
  q = await call({ action: 'callStart', token: ptok, kind: 'voice', dept: '상담' });
  ok(q.status === 200 && q.body.queued === false && q.body.reason === 'no_staff', '통화: 상담원이 없으면 대기열에 안 넣음 → ARS 가 메시지 남기기 안내');
  q = await call({ action: 'staffPoll', aid: AID }, TT);
  q = await call({ action: 'callStart', token: ptok, kind: 'video', dept: '상담' });
  const cid = q.body.id; ok(q.body.queued === true && cid, '통화: 상담원이 있으면 대기열에 들어감');
  q = await call({ action: 'staffPoll', aid: AID }, TT);
  ok(q.body.queue.length === 1 && q.body.queue[0].kind === 'video' && q.body.queue[0].name === '김학생 학부모', '통화: 직원 화면에 수신 전화');
  q = await call({ action: 'signal', token: ptok, id: cid, type: 'offer', data: { seq: 0, sdp: 'v=0 offer' } });
  q = await call({ action: 'signal', token: ptok, id: cid, type: 'cand', data: { candidate: 'cand1' } });
  q = await call({ action: 'callAccept', aid: AID, id: cid }, TT);
  ok(q.status === 200 && q.body.accepted, '통화: 직원이 받음');
  q = await call({ action: 'signal', aid: AID, id: cid, type: 'answer', data: { seq: 0, sdp: 'v=0 answer' } }, TT);
  q = await call({ action: 'callPoll', aid: AID, id: cid }, TT);
  ok(q.body.state === 'active' && q.body.offer.sdp === 'v=0 offer' && q.body.cands.length === 1 && q.body.mine === 'b', '통화: 직원은 offer · 후보를 받음');
  q = await call({ action: 'callPoll', token: ptok, id: cid });
  ok(q.body.answer.sdp === 'v=0 answer' && q.body.mine === 'a' && q.body.staff === '박선생', '통화: 학부모는 answer 를 받음');
  const other = await worker.fetch(new Request('https://www.ramalok.kr/api/pal-parents', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + TO }, body: JSON.stringify({ action: 'issue', aid: AID, sids: ['s2'] }) }), ENV); const code2 = (await other.json()).codes.s2;
  const ptok2 = (await (await worker.fetch(new Request('https://www.ramalok.kr/api/pal-parents', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'login', code: code2 }) }), ENV)).json()).token;
  q = await call({ action: 'callPoll', token: ptok2, id: cid });
  ok(q.status === 403, '통화: 남의 통화는 못 봄');
  // 폭언 대응 (산업안전보건법 제41조)
  q = await call({ action: 'warn', aid: AID, id: cid }, TT);
  ok(q.body.step === 1 && !q.body.ended, '폭언 대응: 1차 경고');
  q = await call({ action: 'callPoll', token: ptok, id: cid });
  ok(q.body.warn === 1 && q.body.state === 'active', '폭언 대응: 학부모 쪽에 경고 안내가 가도록 표시');
  q = await call({ action: 'warn', aid: AID, id: cid, note: '욕설' }, TT);
  ok(q.body.step === 2 && q.body.ended === true, '폭언 대응: 2차 경고 → 통화 종료');
  q = await call({ action: 'callPoll', token: ptok, id: cid });
  ok(q.body.state === 'ended' && q.body.reason === 'abuse', '폭언 대응: 종료 사유 전달');
  q = await call({ action: 'incidents', aid: AID }, TT);
  ok(q.body.items.length === 2 && q.body.items[0].note === '욕설' && q.body.items[0].by === '박선생', '폭언 대응: 기록이 남음');
  // 직원 → 학부모
  q = await call({ action: 'callStart', aid: AID, sid: 's1', kind: 'voice' }, TT);
  const cid2 = q.body.id; ok(q.status === 200 && cid2 && q.body.parentOnline === true, '통화: 직원이 학부모에게 걸기');
  q = await call({ action: 'poll', token: ptok, since: Date.now() });
  ok(q.body.incoming && q.body.incoming.id === cid2 && q.body.incoming.name === '박선생', '통화: 학부모 앱에 수신 전화');
  q = await call({ action: 'callEnd', token: ptok, id: cid2, reason: 'rejected' });
  q = await call({ action: 'poll', token: ptok, since: Date.now() });
  ok(!q.body.incoming, '통화: 거절하면 수신 전화 사라짐');
  // 휴식(업무 일시 중단)
  q = await call({ action: 'staffPoll', aid: AID, rest: 10 }, TT);
  ok(q.body.rest > Date.now() && q.body.queue.length === 0, '폭언 대응: 휴식 중에는 수신 전화가 안 옴');
  q = await call({ action: 'callStart', token: ptok, kind: 'voice' });
  ok(q.body.queued === false, '폭언 대응: 휴식 중이면 상담원 연결 안 됨 (ARS 안내)');
  // 메시지 남기기
  q = await call({ action: 'vm', token: ptok, text: '내일 결석합니다', secs: 0 });
  q = await call({ action: 'vmList', aid: AID }, TT);
  ok(q.body.items.length === 1 && q.body.items[0].text === '내일 결석합니다' && q.body.items[0].name === '김학생 학부모', 'ARS: 남긴 메시지가 직원에게 보임');
  q = await call({ action: 'vm', token: ptok, audio: 'data:text/html;base64,AAAA' });
  ok(q.status === 400, 'ARS: 음성이 아닌 파일은 거부');
  // 시스템 관리자
  q = await call({ action: 'adminList' }, TT);
  ok(q.status === 403, '관리자: 일반 직원은 관리자 기능 못 씀');
  q = await call({ action: 'adminList' }, TA);
  ok(q.status === 200 && q.body.academies.some((a) => a.id === AID && a.active) && q.body.cfg.price === 1000, '관리자: 학원 목록 · 이용권 상태');
  q = await call({ action: 'adminSetConfig', price: 1500, periodDays: 30, ice: [{ urls: 'turn:turn.example.com:3478', username: 'u', credential: 'c' }, { urls: 'http://bad' }] }, TA);
  ok(q.status === 200 && q.body.cfg.price === 1500 && q.body.cfg.ice.length === 1, '관리자: 이용권 가격 · TURN 서버 설정');
  q = await call({ action: 'status', aid: AID }, TO);
  ok(q.body.price === 1500, '관리자: 바꾼 가격이 학원 화면에 반영');
  q = await call({ action: 'adminGrant', aid: AID, days: 0 }, TA);
  q = await call({ action: 'roster', aid: AID }, TT);
  ok(q.status === 402, '관리자: 이용권 회수');
  q = await call({ action: 'roster', aid: AID }, TA);
  ok(q.status === 200 && q.body.isAdmin === true, '관리자: 이용권이 없어도 어느 학원이든 열어서 관리');
  q = await call({ action: 'poll', token: ptok, since: 0 });
  ok(q.status === 402, '부모: 이용권이 없는 학원은 알림 서비스 꺼짐');
  q = await call({ action: 'mark', aid: AID, sid: 's2', st: 'in', cid: 'c1' }, TA);
  ok(q.status === 200, '관리자: 출결 직접 수정');
}
console.log(fail ? `\n${fail}건 실패` : '\nWorker API 테스트 모두 통과');
process.exit(fail ? 1 : 0);

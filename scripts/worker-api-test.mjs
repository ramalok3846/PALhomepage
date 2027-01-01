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

const ttsCalls = [];
async function fakeFetch(input, init) {
  const req = input instanceof Request ? input : new Request(input, init);
  const u = new URL(req.url); const method = req.method; const bodyText = ['GET', 'HEAD'].includes(method) ? '' : await req.text();
  calls.push(method + ' ' + u.host + u.pathname);
  if (u.host === 'storage.googleapis.com') { // 가짜 Firebase Storage: 파일이 있으면 206(서명이 있어야 함), 없으면 404
    const obj = decodeURIComponent(u.pathname.split('/').slice(2).join('/'));
    if (!u.searchParams.get('X-Goog-Signature')) return new Response('', { status: 403 });
    if (!storageObjs.has(obj)) return new Response('', { status: 404 });
    if (typeof storageObjs.get(obj) === 'string') return new Response(storageObjs.get(obj), { status: 200 }); // 작은 텍스트 파일(latest.yml)
    return new Response('x', { status: 206, headers: { 'content-range': 'bytes 0-0/' + storageObjs.get(obj) } });
  }
  if (u.host === 'oauth2.googleapis.com') {
    const assertion = new URLSearchParams(bodyText).get('assertion') || ''; const [h, p, s] = assertion.split('.');
    const verified = crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), sa.publicKey, Buffer.from(s, 'base64url'));
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (!verified || claims.iss !== EMAIL) return json({ error: 'invalid_grant' }, 400);
    return json({ access_token: 'AT-OK', expires_in: 3600 });
  }
  if (u.host === 'rtc.live.cloudflare.com') { // 가짜 Cloudflare TURN: 토큰이 맞으면 STUN + TURN(자격증명) 목록을 줘요
    if (req.headers.get('authorization') !== 'Bearer tok1' || !/\/turn\/keys\/key1\/credentials\/generate-ice-servers$/.test(u.pathname)) return new Response('{}', { status: 401 });
    return json({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:5349?transport=tcp'], username: 'cfuser', credential: 'cfpass' }] });
  }
  if (u.host === 'texttospeech.googleapis.com') { // 가짜 Cloud Text-to-Speech: 서비스 계정 토큰이 있어야 하고, 문장을 그대로 담은 가짜 MP3 를 돌려줘요
    if (req.headers.get('authorization') !== 'Bearer AT-OK') return json({ error: { message: 'unauth' } }, 401);
    const body = JSON.parse(bodyText); ttsCalls.push(body);
    if (/\[실패\]/.test(body.input.text)) return json({ error: { message: 'quota' } }, 429);
    return json({ audioContent: Buffer.from('MP3:' + body.voice.name + ':' + body.audioConfig.speakingRate + ':' + body.input.text).toString('base64') });
  }
  if (u.host === 'www.googleapis.com' && u.pathname.includes('/jwk/')) return json({ keys: [gJwk] });
  if (req.headers.get('authorization') !== 'Bearer AT-OK' && u.searchParams.get('access_token') !== 'AT-OK') return json({ error: { message: 'unauth' } }, 401);
  if (u.host === 'identitytoolkit.googleapis.com') {
    const body = bodyText ? JSON.parse(bodyText) : {};
    if (u.pathname.endsWith('/accounts:batchGet')) { const all = [...users.values()]; const max = Number(u.searchParams.get('maxResults') || 1000); const start = Number(u.searchParams.get('nextPageToken') || 0); const page = all.slice(start, start + max); return json({ users: page, nextPageToken: start + max < all.length ? String(start + max) : undefined }); }
    if (u.pathname.endsWith('/accounts:lookup')) { const found = body.localId ? body.localId.map((i) => users.get(i)).filter(Boolean) : [...users.values()].filter((x) => (body.email || []).includes(x.email)); return found.length ? json({ users: found }) : json({}); }
    if (u.pathname.endsWith('/accounts:update')) { const x = users.get(body.localId); if (!x) return json({ error: { message: 'USER_NOT_FOUND' } }, 400); if (body.displayName !== undefined) x.displayName = body.displayName; if (body.email) { if ([...users.values()].some((o) => o.email === body.email && o !== x)) return json({ error: { message: 'EMAIL_EXISTS' } }, 400); x.email = body.email; } if ('disableUser' in body) x.disabled = body.disableUser; if (body.linkProviderUserInfo) { const l = body.linkProviderUserInfo; if ([...users.values()].some((o) => o !== x && (o.providerUserInfo || []).some((p) => p.providerId === l.providerId && p.rawId === l.rawId))) return json({ error: { message: 'FEDERATED_USER_ID_ALREADY_LINKED' } }, 400); x.providerUserInfo = [...(x.providerUserInfo || []), { providerId: l.providerId, rawId: l.rawId }]; } if (body.photoUrl) x.photoUrl = body.photoUrl; if (body.password) x.pw = body.password; if ('emailVerified' in body) x.emailVerified = body.emailVerified; if (body.validSince) x.validSince = body.validSince; (body.deleteAttribute || []).forEach((d) => { if (d === 'PHOTO_URL') delete x.photoUrl; if (d === 'DISPLAY_NAME') delete x.displayName; }); return json({ localId: x.localId }); }
    if (u.pathname.endsWith('/accounts:delete')) { users.delete(body.localId); return json({}); }
    if (u.pathname.endsWith('/accounts')) { if ([...users.values()].some((o) => o.email === body.email)) return json({ error: { message: 'EMAIL_EXISTS' } }, 400); const uid = 'N' + users.size; addUser(uid, { email: body.email, displayName: body.displayName, emailVerified: !!body.emailVerified, createdAt: String(Date.now()) }); return json({ localId: uid }); }
    return json({ error: { message: 'unknown' } }, 404);
  }
  if (u.host.endsWith('firebasedatabase.app')) {
    if (['PUT', 'PATCH', 'POST'].includes(method) && bodyText) { // 진짜 Realtime Database 처럼: 키에 / . $ # [ ] 가 있으면 거절 (PATCH 의 최상위 키는 경로라서 / 허용)
      const bad = (v, top) => v && typeof v === 'object' && Object.keys(v).some((k) => (/[.$#\[\]]/.test(k) || (!top && k.includes('/'))) || bad(v[k], false));
      let parsed = null; try { parsed = JSON.parse(bodyText); } catch (e) {}
      if (bad(parsed, method === 'PATCH')) { return json({ error: 'Invalid data; keys must not contain / . $ # [ ]' }, 400); }
    }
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
  ok(e.status === 409 && getAt('benefits/EV1/events/yr/' + new Date(Date.now() + 9 * 3600e3).getUTCFullYear() /* 서버는 한국 시간 연도를 써요 */), '이벤트: 해마다 반복 이벤트는 그해 한 번만');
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
  setAt('users/DL1/downloadConsent/pal_browser', { v: '2026-12-22', at: Date.now() });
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
  // PAL 윈도우 앱 자동 업데이트 (electron-updater generic): /api/app-update/<종류>/latest.yml · 설치 파일 이동
  storageObjs.set('releases/apps/update/attend/latest.yml', 'version: 1.0.9\nfiles:\n  - url: PAL-attend-setup-1.0.9.exe\n    sha512: abc\n    size: 123\npath: PAL-attend-setup-1.0.9.exe\nsha512: abc\nreleaseDate: \'2026-12-14T00:00:00.000Z\'\n');
  storageObjs.set('releases/apps/update/attend/PAL-attend-setup-1.0.9.exe', 90000000);
  const up = async (path) => { const r = await worker.fetch(new Request('https://www.ramalok.kr/api/app-update/' + path, { redirect: 'manual' }), ENVD); return { status: r.status, text: await r.text(), loc: r.headers.get('location'), type: r.headers.get('content-type'), cache: r.headers.get('cache-control') }; };
  d = await up('attend/latest.yml');
  ok(d.status === 200 && /^version: 1\.0\.9/.test(d.text) && /yaml/.test(d.type) && /no-store/.test(d.cache), '자동 업데이트: latest.yml 을 그대로 돌려줘요 (캐시 안 함)');
  d = await up('attend/PAL-attend-setup-1.0.9.exe');
  ok(d.status === 302 && /^https:\/\/storage\.googleapis\.com\/.*releases%2Fapps%2Fupdate%2Fattend%2FPAL-attend-setup-1\.0\.9\.exe/.test(decodeURIComponent(d.loc || '') .replace(/\//g, '%2F').replace('storage.googleapis.com%2F', 'storage.googleapis.com/')) || (d.status === 302 && /storage\.googleapis\.com/.test(d.loc || '') && /PAL-attend-setup-1\.0\.9\.exe/.test(d.loc || '')), '자동 업데이트: 설치 파일은 잠깐 유효한 저장소 링크로 이동(302)');
  storageObjs.set('releases/apps/update/attend/latest-android.json', '{"versionCode":14,"versionName":"1.0.0","file":"PAL-attend-14.apk","sha256":"x"}');
  storageObjs.set('releases/apps/update/attend/PAL-attend-14.apk', 30000000);
  d = await up('attend/latest-android.json');
  ok(d.status === 200 && /json/.test(d.type) && JSON.parse(d.text).versionCode === 14, '안드로이드 자동 업데이트: latest-android.json 을 돌려줘요');
  d = await up('attend/PAL-attend-14.apk');
  ok(d.status === 302 && /PAL-attend-14\.apk/.test(decodeURIComponent(d.loc || '')), '안드로이드 자동 업데이트: APK 는 저장소 링크로 이동');
  d = await up('parent/latest.yml');
  ok(d.status === 404, '자동 업데이트: 아직 올라오지 않은 종류는 404');
  d = await up('other/latest.yml');
  ok(d.status === 404 || d.status === 400, '자동 업데이트: 모르는 앱 이름은 거부');
  d = await up('attend/..%2Fsecret.exe');
  ok(d.status !== 302 && d.status !== 200, '자동 업데이트: 경로를 벗어나는 이름은 거부');
  d = await up('attend/evil.sh');
  ok(d.status === 400, '자동 업데이트: 정해진 확장자(exe · blockmap · latest.yml)만 허용');
  // PAL 앱(학부모 · 출결) 설치 파일: GitHub Actions 가 올린 것을 로그인 없이 (앱 이용 약관 버전과 함께) 받아요
  storageObjs.set('releases/apps/PAL-parents.apk', 18000000);
  d = await get('?status=pal_apps');
  ok(d.status === 200 && d.body.files['PAL-parents.apk'].ready === true && d.body.files['PAL-attend.apk'].ready === false && d.body.files['PAL-parents-setup.exe'].ready === false, 'PAL 앱 다운로드: 사이트에 올라온 파일만 ready (로그인 없이 확인)');
  d = await get('?file=PAL-parents.apk');
  ok(d.status === 403 && d.body.error === 'consent_required', 'PAL 앱 다운로드: 약관 동의 버전 없이는 403');
  d = await get('?file=PAL-parents.apk&consent=2020-01-01');
  ok(d.status === 403, 'PAL 앱 다운로드: 옛 약관 버전이면 403');
  d = await get('?file=PAL-parents.apk&consent=2026-12-15');
  ok(d.status === 200 && /^https:\/\/storage\.googleapis\.com\//.test(d.body.url) && d.body.size === 18000000, 'PAL 앱 다운로드: 로그인 없이 약관 동의 버전만 맞으면 임시 서명 링크');
  d = await get('?file=PAL-attend.apk&consent=2026-12-15');
  ok(d.status === 404 && d.body.error === 'file_not_found', 'PAL 앱 다운로드: 아직 안 올라온 파일은 404(준비 중)');
  // PAL플레이스 앱(EXE · APK)과 자동 업데이트 주소
  storageObjs.set('releases/apps/PAL-place-setup.exe', 80000000);
  d = await get('?status=pal_apps');
  ok(d.status === 200 && d.body.files['PAL-place-setup.exe'].ready === true && d.body.files['PAL-place.apk'].ready === false, 'PAL플레이스 앱 다운로드: EXE 는 올라온 것만 ready, APK 는 준비 중');
  d = await get('?file=PAL-place-setup.exe&consent=2026-12-15');
  ok(d.status === 200 && /PAL-place-setup\.exe/.test(decodeURIComponent(d.body.url)), 'PAL플레이스 앱 다운로드: EXE 는 약관 동의 버전이 맞으면 임시 링크');
  d = await get('?file=PAL-place.apk&consent=2026-12-15');
  ok(d.status === 404 && d.body.error === 'file_not_found', 'PAL플레이스 앱 다운로드: 아직 없는 APK 는 404(준비 중)');
  storageObjs.set('releases/apps/update/place/latest.yml', 'version: 1.0.3\nfiles:\n  - url: PAL-place-setup-1.0.3.exe\n    sha512: ab\n    size: 1\npath: PAL-place-setup-1.0.3.exe\nsha512: ab\nreleaseDate: 2026-12-16T00:00:00.000Z\n');
  d = await up('place/latest.yml');
  ok(d.status === 200 && /version: 1\.0\.3/.test(d.text || d.body || ''), 'PAL플레이스 자동 업데이트: latest.yml 제공');
  d = await get('?file=PALbrowserSetup.exe&consent=2026-12-15');
  ok(d.status === 401, 'PAL 앱 다운로드: 다른 상품 파일은 여전히 로그인 필요');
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
  q = await call({ action: 'notif', token: tok1 });
  ok(q.status === 200 && q.body.name === '김학생' && q.body.academy === '테스트학원' && Array.isArray(q.body.feed) && typeof q.body.unread === 'number' && !q.body.homework && !q.body.points && q.body.now > 0, '패런츠: 알림용 가벼운 조회(notif) — 이름 · 최근 소식 · 안 읽은 수만');
  q = await call({ action: 'notif' });
  ok(q.status === 401 || q.status === 400, '패런츠: 알림 조회도 토큰이 있어야 해요');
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
  // 학원 찾기 + 학생 이름 + 학부모 전화번호 뒤 4자리 로그인
  setAt(D + '/students/st3', { name: '박 하 나', grade: '중3', parentPhone: '010-5555-7788', status: 'active', classes: { c1: true } });
  setAt(D + '/students/st4', { name: '최퇴원', parentPhone: '010-1212-9999', status: 'left' });
  const ip2 = { 'cf-connecting-ip': '192.0.2.44' };
  q = await call({ action: 'academies', q: '테스트' }, null, ip2);
  ok(q.status === 200 && q.body.academies.length === 1 && q.body.academies[0].id === AID && q.body.academies[0].name === '테스트학원' && !('owner' in q.body.academies[0]), '패런츠: 학원 이름으로 찾기 (이름만 보냄)');
  q = await call({ action: 'academies', id: AID }, null, ip2);
  ok(q.status === 200 && q.body.academies.length === 1 && q.body.academies[0].name === '테스트학원', '패런츠: 학원 QR(aid)로 학원 찾기');
  q = await call({ action: 'academies', id: 'nope/../x' }, null, ip2);
  ok(q.status === 200 && q.body.academies.length === 0, '패런츠: 이상한 학원 id 는 빈 목록');
  q = await call({ action: 'academies', q: '테' }, null, ip2);
  ok(q.status === 400, '패런츠: 학원 찾기는 2글자 이상');
  q = await call({ action: 'login2', aid: AID, name: '박하나', tail: '7788' }, null, ip2);
  const tokP = q.body.token;
  ok(q.status === 200 && tokP && q.body.child.name === '박 하 나', '패런츠: 이름(띄어쓰기 무시) + 학부모 전화 뒤 4자리로 로그인');
  q = await call({ action: 'summary', token: tokP });
  ok(q.status === 200 && q.body.child.name === '박 하 나', '패런츠: 전화번호 토큰으로 요약 보기');
  q = await call({ action: 'login2', aid: AID, name: '박하나', tail: '0000' }, null, ip2);
  ok(q.status === 404 && q.body.error === 'not_found', '패런츠: 뒤 4자리가 틀리면 404');
  q = await call({ action: 'login2', aid: AID, name: '최퇴원', tail: '9999' }, null, ip2);
  ok(q.status === 404, '패런츠: 퇴원한 학생은 로그인 안 됨');
  q = await call({ action: 'login2', aid: AID, name: '김학생', tail: '2222' }, null, ip2);
  ok(q.status === 200, '패런츠: 학생 본인 번호 뒤 4자리도 됨');
  setAt(D + '/students/st3/parentPhone', '010-5555-1111');
  q = await call({ action: 'summary', token: tokP });
  ok(q.status === 401 && q.body.error === 'revoked', '패런츠: 학원이 학부모 번호를 바꾸면 예전 로그인은 끝남');
  const ip = { 'cf-connecting-ip': '203.0.113.9' };
  for (const x of 'ABC') await call({ action: 'login', code: 'ZZZZ333' + x }, null, ip);
  const pf = getAt('palacademy/pfail') || {}; const pk = Object.keys(pf).find((k) => pf[k].n === 3);
  ok(pk && pf[pk].n === 3 && pf[pk].d === today && !pk.includes('203'), '패런츠: 틀린 번호 횟수를 IP 해시로 셈');
  setAt('palacademy/pfail/' + pk, { d: today, n: 40 });
  q = await call({ action: 'login', code: getAt(D + '/students/st2/palNo') }, null, ip);
  ok(q.status === 429 && q.body.error === 'too_many_tries', '패런츠: 하루 40번 넘게 틀리면 그날은 429');
  q = await call({ action: 'login', code: getAt(D + '/students/st2/palNo') }, null, { 'cf-connecting-ip': '198.51.100.7' });
  ok(q.status === 200 && q.body.child.name === '이학생', '패런츠: 다른 곳에서는 정상 로그인');
  q = await worker.fetch(new Request('https://www.ramalok.kr' + PU, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"action":"login","code":"AAAA2222"}' }), { ASSETS: ENV.ASSETS });
  ok(q.status === 500 && (await q.json()).error === 'server_misconfigured', '패런츠: 환경변수가 없으면 500 안내');
}
// 10) PALAttend (/api/pal-attend): 앱 전화(학원이 설정에서 켬) · ARS · 폭언 대응 · 시스템 관리자 (유료/결제 없음) — 출결/알림은 PAL 아카데미 기존 데이터(attend · checkins · pfeed · msgs)를 써요
{
  const AID = 'ACAD0002', D = 'palacademy/data/' + AID, L = 'palacademy/att/' + AID, AU = '/api/pal-attend', PU = '/api/pal-parents';
  const kst = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
  const day = kst(Date.now());
  ['AO', 'AT', 'AX', 'AADM'].forEach((u) => addUser(u, {}));
  tree.admins.AADM = true;
  setAt('palacademy/academies/' + AID, { name: '출결학원', phone: '02-111-1111', owner: 'AO' });
  setAt('palacademy/members/' + AID, { AO: { role: 'owner', name: '원장' }, AT: { role: 'teacher', name: '박선생' } });
  setAt(D + '/students', { s1: { name: '김학생', grade: '고1', phone: '010-1234-5678', parentPhone: '010-4444-9021', classes: { c1: true } }, s2: { name: '이학생', phone: '010-9999-5678' } });
  setAt(D + '/classes/c1', { name: '수학A' });
  const post = async (url, body, token) => { const r = await worker.fetch(new Request('https://www.ramalok.kr' + url, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) }), ENV); return { status: r.status, body: await r.json() }; };
  const call = (body, token) => post(AU, body, token);
  const TO = mintIdToken('AO'), TT = mintIdToken('AT'), TX = mintIdToken('AX'), TA = mintIdToken('AADM');
  let q = await call({ action: 'roster', aid: AID });
  ok(q.status === 401, '출결: 로그인 없이 → 401');
  q = await call({ action: 'roster', aid: AID }, TX);
  ok(q.status === 403 && q.body.error === 'not_member', '출결: 다른 학원 직원 → 403');
  q = await call({ action: 'callStart', aid: AID, sid: 's1', kind: 'voice' }, TT);
  ok(q.status === 409 && q.body.error === 'calls_off', 'PALAttend: 학원이 앱 전화를 켜기 전에는 전화가 안 걸려요 (409)');
  q = await call({ action: 'status', aid: AID }, TT);
  ok(q.status === 200 && q.body.calls === false && q.body.isAdmin === false && !('price' in q.body) && !('sub' in q.body), 'PALAttend: 상태에는 가격 · 이용권이 없어요 (유료 기능 없음)');
  q = await call({ action: 'pay', aid: AID, token: 'x', test: true }, TO);
  ok(q.status === 400 && q.body.error === 'unknown_action', 'PALAttend: 결제 기능은 없어요');
  setAt(D + '/ui', { calls: true }); // 설정 › 출결 · 전화 › 앱 전화 사용 (학원 화면이 data/{aid}/ui 에 저장)
  // 학부모 로그인 (전화번호 뒤 4자리) — /api/pal-parents login2 (main 의 방식), 이 토큰으로 앱 전화 API 도 써요
  q = await post(PU, { action: 'login2', aid: AID, name: '박없음', tail: '9021' });
  ok(q.status === 404, '학부모 로그인: 없는 이름 404');
  q = await post(PU, { action: 'login2', aid: AID, name: ' 김 학생 ', tail: '9021' });
  const ptok = q.body.token;
  ok(q.status === 200 && ptok && q.body.child.name === '김학생' && q.body.academy.name === '출결학원', '학부모 로그인: 이름(띄어쓰기 무시) + 학부모 번호 뒤 4자리');
  q = await post(PU, { action: 'summary', token: ptok });
  ok(q.status === 200 && q.body.child.name === '김학생', '학부모 로그인: 이 토큰으로 기존 학부모 앱 요약도 열려요');
  q = await post(PU, { action: 'login2', aid: AID, name: '이학생', tail: '5678' });
  ok(q.status === 200, '학부모 로그인: 학생 연락처 뒤 4자리로도');
  const ptok2 = ptok;
  q = await call({ action: 'poll', token: ptok2, since: 0 });
  ok(q.status === 200 && getAt(L + '/hb/s1').at, '학부모: 앱 연결 표시(poll)');
  q = await call({ action: 'config', token: ptok2 });
  ok(q.status === 200 && q.body.academy.name === '출결학원' && q.body.ars.legal.on === true && /폭언/.test(q.body.ars.legal.notice) && q.body.ice[0].urls[0].startsWith('stun:') && q.body.child.name === '김학생' && q.body.enabled === true, '학부모: 설정 — ARS 기본 문구에 산업안전보건법 안내 포함');
  // 출결은 PAL 아카데미 데이터 — 오늘 등하원 · 출결을 부모가 확인 (ARS 1번)
  setAt(D + '/checkins/' + day + '/s1', { in: Date.now() - 3600e3, n: 1, by: '키오스크' });
  setAt(D + '/attend/s1/' + day + '/c1', { st: 'late', min: 7, at: Date.now() });
  q = await call({ action: 'today', token: ptok2 });
  ok(q.body.today.in > 0 && q.body.today.out === 0 && q.body.today.items[0].cls === '수학A' && q.body.today.items[0].st === 'late' && q.body.today.items[0].min === 7, '학부모: 오늘 출결(기존 출석 데이터)을 확인');
  // 관리자 출결 수정 → 기존 출결 · 학부모 소식
  q = await call({ action: 'mark', aid: AID, sid: 's2', cid: 'c1', st: 'absent', note: '감기' }, TT);
  ok(q.status === 200 && getAt(D + '/attend/s2/' + day + '/c1').st === 'absent' && Object.values(getAt(D + '/pfeed/s2') || {}).some((f) => /결석/.test(f.text)), '출결: 결석 처리는 PAL 아카데미 출결과 학부모 앱 소식에 바로 기록');
  q = await call({ action: 'roster', aid: AID }, TT);
  ok(q.status === 200 && q.body.students.length === 2 && q.body.today.s1.in > 0 && !JSON.stringify(q.body).includes('010-'), '출결: 명단 · 오늘 등원 (전화번호는 안 보냄)');
  // ARS
  q = await call({ action: 'arsSet', aid: AID, ars: { greeting: '안녕하세요', nodes: { root: { say: '1번 상담', keys: { '1': { label: '연결', a: { t: 'connect', dept: '상담' } }, '5': { label: 'x', a: { t: 'evil' } }, 'a': { label: 'y', a: { t: 'hangup' } } } } }, legal: { notice: '폭언 삼가 주세요' } } }, TT);
  ok(q.status === 200 && Object.keys(q.body.ars.nodes.root.keys).join() === '1' && q.body.ars.legal.notice === '폭언 삼가 주세요' && q.body.ars.legal.warn1, 'ARS: 저장 — 허용 안 된 키 · 동작은 걸러냄, 빈 문구는 기본값');
  // 통화: 학부모 → 상담원
  q = await call({ action: 'callStart', token: ptok2, kind: 'voice', dept: '상담' });
  ok(q.status === 200 && q.body.queued === false && q.body.reason === 'no_staff', '통화: 상담원이 없으면 대기열에 안 넣음 → ARS 가 메시지 남기기 안내');
  q = await call({ action: 'staffPoll', aid: AID }, TT);
  q = await call({ action: 'callStart', token: ptok2, kind: 'video', dept: '상담' });
  const cid = q.body.id; ok(q.body.queued === true && cid, '통화: 상담원이 있으면 대기열에 들어감');
  q = await call({ action: 'staffPoll', aid: AID }, TT);
  ok(q.body.queue.length === 1 && q.body.queue[0].kind === 'video' && q.body.queue[0].name === '김학생 학부모', '통화: 직원 화면에 수신 전화');
  q = await call({ action: 'signal', token: ptok2, id: cid, type: 'offer', data: { seq: 0, sdp: 'v=0 offer' } });
  q = await call({ action: 'signal', token: ptok2, id: cid, type: 'cand', data: { candidate: 'cand1' } });
  q = await call({ action: 'callAccept', aid: AID, id: cid }, TT);
  ok(q.status === 200 && q.body.accepted, '통화: 직원이 받음');
  q = await call({ action: 'signal', aid: AID, id: cid, type: 'answer', data: { seq: 0, sdp: 'v=0 answer' } }, TT);
  q = await call({ action: 'callPoll', aid: AID, id: cid }, TT);
  ok(q.body.state === 'active' && q.body.offer.sdp === 'v=0 offer' && q.body.cands.length === 1 && q.body.mine === 'b', '통화: 직원은 offer · 후보를 받음');
  q = await call({ action: 'callPoll', token: ptok2, id: cid });
  ok(q.body.answer.sdp === 'v=0 answer' && q.body.mine === 'a' && q.body.staff === '박선생', '통화: 학부모는 answer 를 받음');
  q = await post(PU, { action: 'login2', aid: AID, name: '이학생', tail: '5678' }); const ptokB = q.body.token;
  q = await call({ action: 'callPoll', token: ptokB, id: cid });
  ok(q.status === 403, '통화: 남의 통화는 못 봄');
  // 데이터 통화(중계): 직접 연결(WebRTC)이 안 될 때 소리 조각을 서버로 주고받아요
  q = await call({ action: 'callPoll', token: ptok2, id: cid }); ok(q.body.rt === false, '데이터 통화: 처음에는 꺼져 있어요');
  q = await call({ action: 'rtStart', token: ptok2, id: cid }); ok(q.status === 200 && q.body.rt === true, '데이터 통화: 한쪽이 켜면');
  q = await call({ action: 'callPoll', aid: AID, id: cid }, TT); ok(q.body.rt === true, '데이터 통화: 상대도 폴링에서 알게 돼요');
  q = await call({ action: 'rtSync', token: ptok2, id: cid, seq: 0, data: 'AAAA', since: -1 }); ok(q.status === 200 && q.body.items.length === 0 && q.body.state === 'active', '데이터 통화: 소리 조각 올리기 (상대 조각이 아직 없으면 빈 목록)');
  q = await call({ action: 'rtSync', aid: AID, id: cid, seq: 0, data: 'BBBB', since: -1 }, TT); ok(q.body.items.length === 1 && q.body.items[0][0] === 0 && q.body.items[0][1] === 'AAAA', '데이터 통화: 직원이 학부모의 조각을 받아요');
  q = await call({ action: 'rtSync', aid: AID, id: cid, since: 0 }, TT); ok(q.body.items.length === 0, '데이터 통화: 이미 받은 조각은 다시 안 줘요 (since)');
  q = await call({ action: 'rtSync', token: ptok2, id: cid, seq: 1, data: 'CCCC', since: -1 }); ok(q.body.items.length === 1 && q.body.items[0][1] === 'BBBB', '데이터 통화: 학부모도 직원의 조각을 받아요');
  q = await call({ action: 'rtSync', token: ptok2, id: cid, seq: 2, data: '<script>', since: 0 }); ok(q.status === 400, '데이터 통화: 이상한 데이터는 거부');
  q = await call({ action: 'rtSync', token: ptok2, id: cid, seq: 3, data: 'A'.repeat(8001), since: 0 }); ok(q.status === 400, '데이터 통화: 너무 큰 조각은 거부');
  q = await call({ action: 'rtSync', token: ptokB, id: cid, since: -1 }); ok(q.status === 403, '데이터 통화: 남의 통화에는 못 끼어들어요');
  for (let i = 4; i < 20; i++) await call({ action: 'rtSync', token: ptok2, id: cid, seq: i, data: 'DDDD', since: 99 });
  ok(Object.keys(getAt('palacademy/att/' + AID + '/calls/' + cid + '/rtd/a') || {}).length <= 13, '데이터 통화: 서버에는 최근 조각만 남겨요');
  // 폭언 대응 (산업안전보건법 제41조)
  q = await call({ action: 'warn', aid: AID, id: cid }, TT);
  ok(q.body.step === 1 && !q.body.ended, '폭언 대응: 1차 경고');
  q = await call({ action: 'callPoll', token: ptok2, id: cid });
  ok(q.body.warn === 1 && q.body.state === 'active', '폭언 대응: 학부모 쪽에 경고 안내가 가도록 표시');
  q = await call({ action: 'warn', aid: AID, id: cid, note: '욕설' }, TT);
  ok(q.body.step === 2 && q.body.ended === true, '폭언 대응: 2차 경고 → 통화 종료');
  q = await call({ action: 'callPoll', token: ptok2, id: cid });
  ok(q.body.state === 'ended' && q.body.reason === 'abuse', '폭언 대응: 종료 사유 전달');
  q = await call({ action: 'incidents', aid: AID }, TT);
  ok(q.body.items.length === 2 && q.body.items[0].note === '욕설' && q.body.items[0].by === '박선생', '폭언 대응: 기록이 남음');
  // 직원 → 학부모
  q = await call({ action: 'callStart', aid: AID, sid: 's1', kind: 'voice' }, TT);
  const cid2 = q.body.id; ok(q.status === 200 && cid2 && q.body.parentOnline === true, '통화: 직원이 학부모에게 걸기');
  q = await call({ action: 'poll', token: ptok2, since: 0 });
  ok(q.body.incoming && q.body.incoming.id === cid2 && q.body.incoming.name === '박선생', '통화: 학부모 앱에 수신 전화');
  q = await call({ action: 'callEnd', token: ptok2, id: cid2, reason: 'rejected' });
  q = await call({ action: 'poll', token: ptok2, since: 0 });
  ok(!q.body.incoming, '통화: 거절하면 수신 전화 사라짐');
  // 휴식(업무 일시 중단)
  q = await call({ action: 'staffPoll', aid: AID, rest: 10 }, TT);
  ok(q.body.rest > Date.now() && q.body.queue.length === 0, '폭언 대응: 휴식 중에는 수신 전화가 안 옴');
  q = await call({ action: 'callStart', token: ptok2, kind: 'voice' });
  ok(q.body.queued === false, '폭언 대응: 휴식 중이면 상담원 연결 안 됨 (ARS 안내)');
  // 메시지 남기기 → 전화 탭 + 기존 메시지함
  q = await call({ action: 'vm', token: ptok2, text: '내일 결석합니다', secs: 0 });
  q = await call({ action: 'vmList', aid: AID }, TT);
  ok(q.body.items.length === 1 && q.body.items[0].text === '내일 결석합니다' && q.body.items[0].name === '김학생 학부모', 'ARS: 남긴 메시지가 직원에게 보임');
  ok(Object.values(getAt(D + '/msgs/s1') || {}).some((m) => m.from === 'parent' && /\[전화 메시지\] 내일 결석합니다/.test(m.text)) && getAt(D + '/msgMeta/s1').unreadA === 1, 'ARS: 남긴 글은 PAL 아카데미 메시지함에도 (안 읽음 +1)');
  q = await call({ action: 'vm', token: ptok2, audio: 'data:text/html;base64,AAAA' });
  ok(q.status === 400, 'ARS: 음성이 아닌 파일은 거부');
  q = await call({ action: 'arsGet', aid: AID }, TO);
  ok(q.status === 200 && /출결학원에 전화 주셔서 감사합니다/.test(q.body.defaults.greeting), 'ARS: 저장한 적이 없는 학원도 기본 첫 인사말(학원 이름 포함)이 나가요');
  q = await call({ action: 'arsGet', aid: AID }, TO);
  ok(['PAL 학생 카드가 아니에요. 학생 카드의 QR을 대 주세요.', '전화번호 뒤 네 자리를 모두 눌러 주세요.', '어서 오세요.', '안녕히 가세요.', '이미 등원했어요.', '다시 확인해 주세요.', '학생을 찾지 못했어요. 선생님께 말씀해 주세요.', '잠금 번호가 맞지 않아요.'].every((x) => q.body.pack.some((p) => p.t === x)), '키오스크 안내 문구(이름 뺀 문장)도 음성 팩에 들어가요');
  setAt(D + '/kiosk/say', { in: '{이름}님 반가워요!' });
  q = await call({ action: 'arsGet', aid: AID }, TO);
  ok(q.body.pack.some((p) => p.t === '반가워요!') && !q.body.pack.some((p) => p.t === '어서 오세요.'), '학원이 바꾼 멘트가 음성 팩에 반영돼요');
  q = await call({ action: 'time' });
  ok(q.status === 200 && Math.abs(q.body.t - Date.now()) < 5000, '서버 시간: 로그인 없이 서버 시각(ms)을 알려줘요 (앱이 컴퓨터 시계 대신 써요)');
  q = await call({ action: 'arsGet', aid: AID }, TO);
  ok(q.body.pack.some((x) => x.t === '상담 직원을 연결합니다. 잠시만 기다려 주세요.') && !q.body.pack.some((x) => /상담 상담/.test(x.t)), 'ARS: “상담” 부서 연결 안내가 “상담 상담 직원”처럼 겹치지 않아요');
  { // Cloudflare TURN (선택): 환경변수가 있을 때만 TURN 자격증명을 ice 에 더해요
    q = await call({ action: 'config', token: ptok2 }); ok(!q.body.ice.some((x) => x.username), 'TURN: 환경변수가 없으면 STUN 만 써요');
    ENV.CF_TURN_KEY_ID = 'key1'; ENV.CF_TURN_API_TOKEN = 'tok1';
    q = await call({ action: 'config', token: ptok2 }); ok(q.body.ice.some((x) => x.username === 'cfuser' && x.credential === 'cfpass' && x.urls.some((u) => u.startsWith('turn:'))) && q.body.ice[0].urls[0].startsWith('stun:'), 'TURN: Cloudflare TURN 환경변수가 있으면 학부모 앱 연결 설정에 TURN 이 더해져요');
    q = await call({ action: 'roster', aid: AID }, TT); ok(q.body.ice.some((x) => x.username === 'cfuser'), 'TURN: 학원 직원 화면에도 TURN 이 더해져요');
    ENV.CF_TURN_API_TOKEN = 'bad';     delete ENV.CF_TURN_KEY_ID; delete ENV.CF_TURN_API_TOKEN;
  }
  // 통화 녹음 (기본 켜짐: 시작 안내에 "녹음됩니다" 포함, 원장 · 실장만 듣기)
  setAt(D + '/ui', { calls: true });
  q = await call({ action: 'config', token: ptok2 });
  q = await call({ action: 'arsGet', aid: AID }, TO);
  ok(/산업안전보건법에 따라 상담 직원은 폭언 등으로부터 보호됩니다/.test(q.body.defaults.legal.notice) && /통화는 녹음됩니다/.test(q.body.defaults.legal.notice) && q.body.ars.legal.record === true && q.body.ars.legal.recDays === 30, '녹음: 기본 시작 안내에 “산업안전보건법에 따라 … 보호되며 … 통화가 녹음됩니다” 포함 · 자동 녹음 켜짐 · 30일 보관');
  q = await call({ action: 'staffPoll', aid: AID, rest: 0 }, TT);
  q = await call({ action: 'callStart', token: ptok2, kind: 'voice' });
  const rid = q.body.id; ok(q.body.queued === true && q.body.rec === true, '녹음: 통화가 녹음 대상으로 표시돼요');
  q = await call({ action: 'callAccept', aid: AID, id: rid }, TT);
  q = await call({ action: 'callPoll', token: ptok2, id: rid });
  ok(q.body.rec === true, '녹음: 학부모 쪽에도 “녹음 중”이 전달돼요');
  const whole = Buffer.from('webm-part-0-' + 'x'.repeat(50) + 'webm-part-1').toString('base64'); const cutAt = 48; const part0 = whole.slice(0, cutAt), part1 = whole.slice(cutAt); // 실제 화면도 4글자 배수로 잘라 올려요
  q = await call({ action: 'recUpload', aid: AID, id: rid, part: 0, total: 2, data: part0 }, TT);
  ok(q.status === 200 && q.body.saved === false, '녹음: 조각 올리기(1/2)');
  q = await call({ action: 'recUpload', aid: AID, id: rid, part: 1, total: 2, data: part1, secs: 75 }, TT);
  ok(q.status === 200 && q.body.saved === true && getAt(L + '/rec/' + rid).secs === 75 && getAt(L + '/rec/' + rid).parts === 2, '녹음: 마지막 조각 → 녹음 기록 저장');
  q = await call({ action: 'recUpload', aid: AID, id: rid, part: 0, total: 1, data: '<script>' }, TT);
  ok(q.status === 400, '녹음: 올바르지 않은 파일은 거부');
  q = await call({ action: 'recUpload', aid: AID, id: rid, part: 0, total: 1, data: part0 }, mintIdToken('AO'));
  ok(q.status === 403 && q.body.error === 'not_your_call', '녹음: 그 통화를 받은 직원만 올릴 수 있어요');
  q = await call({ action: 'recList', aid: AID }, TT);
  ok(q.status === 403 && q.body.error === 'no_permission', '녹음: 선생님은 목록을 못 봄 (원장 · 실장만)');
  q = await call({ action: 'recList', aid: AID }, TO);
  ok(q.status === 200 && q.body.items.length === 1 && q.body.items[0].name === '김학생 학부모' && q.body.days === 30, '녹음: 원장은 목록을 봄');
  q = await call({ action: 'recGet', aid: AID, id: rid }, TO);
  ok(q.status === 200 && q.body.audio.startsWith('data:audio/webm;base64,') && Buffer.from(q.body.audio.split(',')[1], 'base64').toString() === 'webm-part-0-' + 'x'.repeat(50) + 'webm-part-1', '녹음: 조각을 이어 붙여 돌려줘요');
  setAt(L + '/rec/' + rid + '/at', Date.now() - 40 * 864e5);
  q = await call({ action: 'recList', aid: AID }, TO);
  ok(q.body.items.length === 0 && Object.keys(getAt(L + '/recData/' + rid) || {}).length === 0, '녹음: 보관 기간(30일)이 지나면 자동으로 지워짐');
  q = await call({ action: 'callEnd', aid: AID, id: rid }, TT);
  // 음성 팩 (신경망 음성 미리 만들기 → 기기에 저장)
  q = await call({ action: 'arsGet', aid: AID }, TO);
  ok(q.body.pack.length > 10 && q.body.ttsReady === 0 && q.body.pack.every((x) => /^[0-9a-f]{16}$/.test(x.h)) && q.body.ars.voice.gender === 'female', '음성 팩: ARS 문구 목록(인사 · 안내 · 경고 · 표준 멘트)과 준비 상태');
  q = await call({ action: 'ttsBuild', aid: AID }, TT);
  ok(q.status === 403, '음성 팩: 선생님은 만들 수 없음 (원장 · 실장)');
  let tb = await call({ action: 'ttsBuild', aid: AID, max: 4 }, TO);
  ok(tb.status === 200 && tb.body.built === 4 && tb.body.left > 0 && ttsCalls.length === 4 && ttsCalls[0].voice.name === 'ko-KR-Neural2-A' && ttsCalls[0].audioConfig.audioEncoding === 'MP3', '음성 팩: 한 번에 4개씩 신경망 음성(ko-KR Neural2)으로 만듦');
  for (let i = 0; i < 12 && tb.body.left > 0; i++) tb = await call({ action: 'ttsBuild', aid: AID, max: 8 }, TO);
  ok(tb.body.left === 0 && tb.body.ready === tb.body.total && tb.body.failed === 0, '음성 팩: 이어서 부르면 모두 준비됨');
  const before = ttsCalls.length; tb = await call({ action: 'ttsBuild', aid: AID }, TO);
  ok(tb.body.built === 0 && ttsCalls.length === before, '음성 팩: 이미 만든 것은 다시 만들지 않음');
  q = await call({ action: 'config', token: ptok2 });
  const hit = q.body.pack.find((x) => /녹음됩니다/.test(x.t)); ok(q.body.pack.every((x) => x.r === 1) && hit, '음성 팩: 학부모 앱 설정에 문구별 음성 목록이 전달됨');
  q = await call({ action: 'ttsGet', token: ptok2, hashes: [hit.h, 'zzzz', '0000000000000000'] });
  ok(q.status === 200 && Object.keys(q.body.audio).length === 1 && Buffer.from(q.body.audio[hit.h], 'base64').toString().includes('녹음됩니다'), '음성 팩: 학부모 기기가 음성 파일을 내려받음 (없는/엉뚱한 해시는 무시)');
  q = await call({ action: 'ttsSay', token: ptok2, text: '김학생 학생은 오늘 14시 5분에 등원했습니다.' });
  ok(q.status === 200 && /^[0-9a-f]{16}$/.test(q.body.h) && Buffer.from(q.body.a, 'base64').toString().includes('등원했습니다'), '음성 팩: 미리 만들 수 없는 문장은 즉석에서 만들어 줘요');
  const n1 = ttsCalls.length; q = await call({ action: 'ttsSay', token: ptok2, text: '김학생 학생은 오늘 14시 5분에 등원했습니다.' });
  ok(ttsCalls.length === n1, '음성 팩: 같은 문장은 저장해 둔 것을 다시 써요');
  q = await call({ action: 'ttsSay', token: ptok2, text: 'x'.repeat(201) });
  ok(q.status === 400, '음성 팩: 너무 긴 문장은 거부');
  { const av = await call({ action: 'arsGet', aid: AID }, TO); const v = av.body.ars.voice; const { createHash } = await import('node:crypto'); const mine = createHash('sha256').update(`${v.gender}|${Number(v.rate).toFixed(2)}|${hit.t}`).digest('hex').slice(0, 16); ok(mine === hit.h, '음성: 기기가 계산하는 음성 번호(해시)가 서버와 똑같아요 (인터넷 없이도 저장된 음성을 바로 찾아요)'); }
  q = await call({ action: 'ttsBatch', aid: AID, texts: ['박학생 학생', '이학생 학생', '', 'y'.repeat(50)] }, TO);
  ok(q.status === 200 && q.body.items.length === 2 && q.body.items.every((x) => /^[0-9a-f]{16}$/.test(x.h) && x.a), '음성 미리 만들기: 학생 이름 같은 짧은 문구를 한꺼번에 만들어 줘요 (빈 · 너무 긴 건 건너뜀)');
  const nb = ttsCalls.length; q = await call({ action: 'ttsBatch', aid: AID, texts: ['박학생 학생'] }, TO);
  ok(ttsCalls.length === nb && q.body.items.length === 1, '음성 미리 만들기: 이미 만든 이름은 다시 만들지 않아요');
  q = await call({ action: 'ttsBatch', token: ptok2, texts: ['박학생 학생'] });
  ok(q.status !== 200, '음성 미리 만들기: 학부모는 쓸 수 없어요 (직원만)');
  q = await call({ action: 'arsSet', aid: AID, ars: { voice: { gender: 'male', rate: 1.1 } } }, TO);
  ok(q.body.ars.voice.gender === 'male' && q.body.ars.voice.rate === 1.1, '음성 팩: 목소리(남/여) · 속도 설정');
  q = await call({ action: 'arsGet', aid: AID }, TO);
  ok(q.body.ttsReady < q.body.ttsTotal, '음성 팩: 목소리를 바꾸면 새로 만들어야 해요 (문구가 바뀐 것으로 봄)');
  q = await call({ action: 'ttsPreview', aid: AID, text: '미리 듣기 문장', gender: 'male', rate: 0.9 }, TT);
  ok(q.status === 200 && Buffer.from(q.body.a, 'base64').toString().startsWith('MP3:ko-KR-Neural2-C:0.9:'), '음성 팩: 저장 전 미리 듣기는 저장하지 않고 바로 만들어 줘요');
  setAt(L + '/ars/nodes/root/say', '[실패] 문구');
  let fails = 0, errMsg = ''; for (let i = 0; i < 6; i++) { q = await call({ action: 'ttsBuild', aid: AID, max: 8 }, TO); fails += q.body.failed; if (q.body.error) errMsg = q.body.error; if (q.body.built === 0 && !q.body.failed) break; }
  ok(fails >= 1 && /quota/.test(errMsg) && q.body.ready >= q.body.total - 1, '음성 팩: 음성 서버 오류는 실패로 알려 주고 다른 문구는 계속 만듦')
  // 시스템 관리자
  q = await call({ action: 'adminList' }, TT);
  ok(q.status === 403, '관리자: 일반 직원은 관리자 기능 못 씀');
  q = await call({ action: 'adminList' }, TA);
  ok(q.status === 200 && q.body.academies.some((a) => a.id === AID) && Array.isArray(q.body.cfg.ice) && !('price' in q.body.cfg), '관리자: 학원 목록 · 연결 설정 (가격 없음)');
  q = await call({ action: 'adminSetConfig', ice: [{ urls: 'turn:turn.example.com:3478', username: 'u', credential: 'c' }, { urls: 'http://bad' }], downloads: { parentApk: 'https://example.com/a.apk', attendExe: 'javascript:alert(1)', ios: '' } }, TA);
  ok(q.status === 200 && q.body.cfg.ice.length === 1 && q.body.cfg.downloads.parentApk === 'https://example.com/a.apk' && q.body.cfg.downloads.attendExe === '', '관리자: TURN 서버 · 설치 파일 주소 (https 만)');
  q = await call({ action: 'adminGrant', aid: AID, days: 30 }, TA);
  ok(q.status === 400 && q.body.error === 'unknown_action', '관리자: 이용권 지급 기능은 없어요');
  q = await call({ action: 'roster', aid: AID }, TA);
  ok(q.status === 200 && q.body.isAdmin === true, '관리자: 어느 학원이든 열어서 관리');
  setAt(D + '/ui', { calls: false });
  q = await call({ action: 'callStart', token: ptok2, kind: 'voice' });
  ok(q.status === 409 && q.body.error === 'calls_off', '학부모: 학원이 앱 전화를 끄면 전화가 안 걸려요');
  q = await call({ action: 'config', token: ptok2 });
  ok(q.body.enabled === false, '학부모: 설정에 앱 전화 꺼짐이 전달돼요 (전화 탭 숨김)');
  q = await post(PU, { action: 'summary', token: ptok2 });
  ok(q.status === 200, '학부모: 앱 전화가 꺼져 있어도 기존 학부모 앱(출결 · 소식)은 그대로');
  q = await call({ action: 'mark', aid: AID, sid: 's2', st: 'in', cid: 'c1' }, TA);
  ok(q.status === 200, '관리자: 출결 직접 수정');
  setAt(D + '/students/s1/parentPhone', '010-4444-7777');
  q = await post(PU, { action: 'summary', token: ptok2 });
  ok(q.status === 401 && q.body.error === 'revoked', '학부모 로그인: 등록 번호가 바뀌면 옛 토큰은 못 씀');
  q = await post(PU, { action: 'summary', token: ptok2.split('.')[0] + '.AAAA' });
  ok(q.status === 401, '학부모 로그인: 위조 토큰 401');
}
// ---- 12) 계정 통합(관리자): 구글 가입 계정 + 이메일 가입 계정 → 하나 ----
{
  addUser('GA', { email: 'same@x.com', displayName: '구글쪽', providerUserInfo: [{ providerId: 'google.com', rawId: 'g-777' }] }); // 구글로 먼저 가입
  addUser('EA', { email: 'same@x.com', displayName: '이메일쪽', providerUserInfo: [{ providerId: 'password' }] }); // 이메일로도 따로 가입(계정 2개)
  setAt('profiles/GA', { photo: 'g.png' }); setAt('profiles/EA', { photo: 'e.png', birthday: '2010-01-01' });
  setAt('billing/GA', { plan: 'free', credits: 10 }); setAt('billing/EA', { plan: 'pro', credits: 500 });
  setAt('users/GA/consent', { v: '2026-12', via: 'google' }); setAt('users/EA/consent', { v: '2026-11', via: 'email' });
  setAt('admins/EA', true); setAt('adminRoles/EA', { grade: 'manager' });
  setAt('pal_canva/shared/s1', { ownerUid: 'EA', title: '공유' });
  const OWNER = mintIdToken('OWN'); addUser('ED3', {}); setAt('admins/ED3', true); setAt('adminRoles/ED3', { grade: 'editor' }); const EDI = mintIdToken('ED3');
  let r = await api('/api/admin-accounts', OWNER, { action: 'compare', a: 'GA', b: 'EA' });
  ok(r.status === 200 && r.body.a.providers[0] === 'google.com' && r.body.b.admin === true && r.body.b.role.grade === 'manager', '통합 비교: 두 계정의 로그인 방법·관리자 여부');
  const ids = r.body.sections.map((x) => x.id);
  ok(['node.billing', 'node.profiles', 'roles', 'users.consent'].every((i) => ids.includes(i)), '통합 비교: 구역(요금제·프로필·역할·동의)이 나란히 나옴: ' + ids.join());
  const bill = r.body.sections.find((x) => x.id === 'node.billing');
  ok(bill.a.exists && bill.b.exists && !bill.identical && /500/.test(bill.b.text), '통합 비교: 구역별 값을 보여 줌(요금제 크레딧 500)');
  r = await api('/api/admin-accounts', EDI, { action: 'compare', a: 'GA', b: 'EA' });
  ok(r.status === 403, '통합: 계정 관리 권한이 없는 등급은 못 함');
  r = await api('/api/admin-accounts', OWNER, { action: 'merge', keep: 'GA', from: 'EA', choices: {} });
  ok(r.status === 400 && r.body.error === 'confirm_required', '통합: 확인 문구 없으면 실행 안 됨');
  r = await api('/api/admin-accounts', EDI, { action: 'merge', keep: 'GA', from: 'EA', choices: {}, confirm: 'MERGE' });
  ok(r.status === 403, '통합: 관리자 계정이 끼면 최고관리자만 가능(편집자 거절)');
  // 구글 계정(GA)을 남기고: 요금제·역할은 이메일 계정(EA)에서, 프로필·동의는 GA 그대로
  r = await api('/api/admin-accounts', OWNER, { action: 'merge', keep: 'GA', from: 'EA', choices: { 'node.billing': 'from', roles: 'from', 'node.profiles': 'keep', 'users.consent': 'keep', canva: 'from' }, confirm: 'MERGE' });
  ok(r.status === 200 && r.body.keep === 'GA' && r.body.copied.includes('node.billing') && r.body.copied.includes('roles'), '통합 실행: 고른 구역만 이동: ' + JSON.stringify(r.body));
  ok(tree.billing.GA.credits === 500 && tree.billing.GA.plan === 'pro' && !tree.billing.EA, '통합: 요금제·크레딧을 이메일 계정 것으로 가져오고 원본은 정리');
  ok(tree.profiles.GA.photo === 'g.png' && !tree.profiles.EA && tree.users.GA.consent.via === 'google' && !tree.users.EA, '통합: 안 고른 구역은 남길 계정 것 그대로');
  ok(tree.admins.GA === true && tree.adminRoles.GA.grade === 'manager' && !tree.admins.EA, '통합: 역할(관리자 등급)도 구역 선택대로 이동');
  ok(!users.has('EA') && users.has('GA') && users.get('GA').providerUserInfo.some((p) => p.providerId === 'google.com'), '통합: 합친 계정은 삭제되고 남긴 계정의 로그인 방법은 유지');
  ok(tree.accountMerges.EA.into === 'GA' && Object.values(tree.accountMergeBackups).some((b) => b.from === 'EA' && b.fromData.some((x) => x.path === 'billing/EA' && x.value.credits === 500) && b.keepData.some((x) => x.path === 'billing/GA' && x.value.credits === 10)), '통합: 되돌릴 수 있게 백업(경로·값 목록)과 흔적 기록 — 실제 DB 처럼 키에 / 가 있으면 거절하는 가짜 서버에서도 통과');
  ok(r.body.notes.includes('password_not_moved'), '통합: 이메일 비밀번호는 못 옮긴다고 알려 줌(비밀번호 재설정 안내)');
  ok(tree.pal_canva.shared.s1.ownerUid === 'GA', '통합: 공유 디자인 주인도 남긴 계정으로');
  // 로그인 방법 이어 붙이기: 이메일 계정을 남기고 구글 계정을 합치면 구글 로그인이 이메일 계정으로 옮겨 감
  addUser('GB', { email: 'two@x.com', providerUserInfo: [{ providerId: 'google.com', rawId: 'g-888' }] }); addUser('EB', { email: 'two@x.com', providerUserInfo: [{ providerId: 'password' }] });
  r = await api('/api/admin-accounts', OWNER, { action: 'merge', keep: 'EB', from: 'GB', choices: {}, confirm: 'MERGE' });
  ok(r.status === 200 && r.body.linked.includes('google.com') && users.get('EB').providerUserInfo.some((p) => p.providerId === 'google.com' && p.rawId === 'g-888') && users.get('EB').providerUserInfo.some((p) => p.providerId === 'password'), '통합: 구글 로그인이 이메일 계정에 이어 붙음 → 한 계정으로 구글·이메일 둘 다 로그인');
  // 마지막 최고관리자 보호
  addUser('O2', { email: 'o2@x.com' }); setAt('admins/O2', true);
  r = await api('/api/admin-accounts', OWNER, { action: 'merge', keep: 'M3', from: 'OWN', choices: {}, confirm: 'MERGE' });
  ok(r.status === 400, '통합: 본인 계정을 합쳐 없앨 수 없음');
  r = await api('/api/admin-accounts', OWNER, { action: 'merge', keep: 'M3', from: 'O2', choices: {}, confirm: 'MERGE' });
  ok(r.status === 200, '통합: 다른 최고관리자는 (나머지 최고관리자가 남으면) 합칠 수 있음');
}

// ---- 12) PALbrowser 앱 API (/api/download (POST)): 기기 연결 로그인 · 세션 · 이벤트 · 관리자 ----
{
  ['PB1', 'PB2', 'PB3', 'PBE'].forEach((u) => addUser(u, {})); setAt('admins/PBE', true); setAt('adminRoles/PBE', { grade: 'editor' }); // 앞 테스트에서 일부 계정을 지웠으니 이 구역 전용 회원을 새로 만들어요
  const pb = (body, token) => api('/api/download', token, body);
  let r = await pb({ action: 'link-start', app: 'paldrive' }); ok(new URL(r.body.verifyUrl).pathname === '/paldrive/link', '앱 연결: PAL Drive 앱은 드라이브 연결 화면으로');
  r = await pb({ action: 'link-start' });
  ok(r.status === 200 && /^[A-Z2-9]{8}$/.test(r.body.code) && r.body.secret.length >= 30 && r.body.verifyUrl.endsWith('/pal_browser/link?code=' + r.body.code), '앱 연결: 코드(8자)와 비밀값을 만들어 줌');
  const code = r.body.code, secret = r.body.secret;
  ok(tree.palBrowser.links[code].h && !JSON.stringify(tree.palBrowser.links[code]).includes(secret), '앱 연결: 비밀값은 해시로만 저장');
  r = await pb({ action: 'link-poll', code, secret }); ok(r.status === 200 && r.body.status === 'pending', '앱 연결: 승인 전에는 pending');
  r = await pb({ action: 'link-approve', code }); ok(r.status === 401, '앱 연결: 로그인 없이 승인 불가');
  r = await pb({ action: 'link-approve', code: 'ZZZZZZZZ' }, mintIdToken('PB1')); ok(r.status === 404, '앱 연결: 없는 코드는 404');
  r = await pb({ action: 'link-poll', code, secret: 'wrong-secret' }); ok(r.status === 403 && r.body.error === 'bad_secret', '앱 연결: 비밀값이 다르면 거절(코드만 알아서는 못 받음)');
  r = await pb({ action: 'link-approve', code }, mintIdToken('PB1')); ok(r.status === 200, '앱 연결: 로그인한 사람이 승인');
  r = await pb({ action: 'link-approve', code }, mintIdToken('PB2')); ok(r.status === 409, '앱 연결: 이미 승인된 코드는 다시 승인 불가');
  r = await pb({ action: 'link-poll', code, secret }); ok(r.status === 200 && r.body.status === 'approved' && r.body.customToken.split('.').length === 3, '앱 연결: 앱이 커스텀 토큰을 받음');
  r = await pb({ action: 'link-poll', code, secret }); ok(r.body.status === 'expired', '앱 연결: 토큰은 한 번만 받을 수 있음');
  r = await pb({ action: 'link-start' }); setAt('palBrowser/links/' + r.body.code + '/t', Date.now() - 11 * 60e3);
  r = await pb({ action: 'link-approve', code: r.body.code }, mintIdToken('PB1')); ok(r.status === 404, '앱 연결: 10분 지난 코드는 승인 불가');
  users.get('PB2').disabled = true; r = await pb({ action: 'link-start' }); r = await pb({ action: 'link-approve', code: r.body.code }, mintIdToken('PB2')); ok(r.status === 401, '앱 연결: 비활성 계정은 승인 불가'); users.get('PB2').disabled = false;

  r = await pb({ action: 'session' }); ok(r.status === 401, '세션: 로그인 필요');
  setAt('billing/PB1', { plan: 'pro', planUntil: Date.now() + 864e5 });
  r = await pb({ action: 'session' }, mintIdToken('PB1')); ok(r.status === 200 && r.body.uid === 'PB1' && r.body.plan === 'pro' && r.body.planName === '프로' && r.body.admin === false, '세션: 계정·요금제 확인(일반 회원은 관리자 아님)');
  r = await pb({ action: 'session' }, mintIdToken('OWN')); ok(r.body.admin === true, '세션: 최고관리자는 admin=true');
  r = await pb({ action: 'session' }, mintIdToken('PBE')); ok(r.body.admin === false, '세션: 편집 등급 관리자는 admin=false');

  r = await pb({ action: 'event', type: 'nope', version: '2.0.0' }, mintIdToken('PB1')); ok(r.status === 400, '이벤트: 목록에 없는 종류 거절');
  r = await pb({ action: 'event', type: 'tamper', version: '2.0.0', detail: { file: 'PALbrowser.exe', ['bad key']: 'x', note: 'y'.repeat(500) } }, mintIdToken('PB1'));
  const evs = Object.values((tree.palBrowser.events || {}).PB1 || {}); const alerts = Object.values(tree.palBrowser.alerts || {});
  ok(r.status === 200 && evs.length === 1 && evs[0].detail.file === 'PALbrowser.exe' && !('bad key' in evs[0].detail) && evs[0].detail.note.length === 120, '이벤트: 계정별 기록(키 이름·길이 정리)');
  ok(alerts.length === 1 && alerts[0].uid === 'PB1' && alerts[0].type === 'tamper', '이벤트: 무결성 경고는 경고 목록에도 모음');
  ok(tree.palBrowser.users.PB1.n.tamper === 1 && tree.palBrowser.users.PB1.version === '2.0.0', '이벤트: 이용자 요약(횟수·버전) 갱신');
  let last; for (let i = 0; i < 45; i++) last = await pb({ action: 'event', type: 'launch', version: '2.0.0' }, mintIdToken('PB1'));
  ok(last.status === 429, '이벤트: 한 시간 40건을 넘으면 429');
  await pb({ action: 'event', type: 'launch', version: '2.0.0' }, mintIdToken('PB3'));

  r = await pb({ action: 'config' }); ok(r.status === 200 && r.body.logos.length === 8 && r.body.logoDefault === '', '설정: 로그인 없이 읽기(기본 로고 없음)');
  r = await pb({ action: 'admin-config-set', logoDefault: 'night' }, mintIdToken('PB1')); ok(r.status === 403 && r.body.error === 'not_admin', '관리자: 일반 회원 거절');
  r = await pb({ action: 'admin-config-set', logoDefault: 'night' }, mintIdToken('PBE')); ok(r.status === 403, '관리자: 편집 등급 거절(최고관리자만)');
  r = await pb({ action: 'admin-config-set', logoDefault: 'Bad Id!' }, mintIdToken('OWN')); ok(r.status === 400, '관리자: 목록에 없는 로고 거절');
  r = await pb({ action: 'admin-config-set', logoDefault: 'night', notice: '점검 안내' }, mintIdToken('OWN')); ok(r.status === 200 && r.body.logoDefault === 'night', '관리자: 기본 로고 설정');
  r = await pb({ action: 'config' }); ok(r.body.logoDefault === 'night' && r.body.notice === '점검 안내', '설정: 앱이 바뀐 기본 로고를 읽음');
  r = await pb({ action: 'admin-users' }, mintIdToken('OWN')); ok(r.status === 200 && r.body.users.some((u) => u.uid === 'PB1' && u.email === 'pb1@x.com' && u.n.tamper === 1) && r.body.users.some((u) => u.uid === 'PB3'), '관리자: 이용자 목록(이메일·이벤트 횟수)');
  r = await pb({ action: 'admin-events', type: 'alerts' }, mintIdToken('OWN')); ok(r.status === 200 && r.body.events.length === 1 && r.body.events[0].type === 'tamper' && r.body.events[0].email === 'pb1@x.com', '관리자: 무결성 경고만 모아 보기');
  r = await pb({ action: 'admin-events', uid: 'PB3' }, mintIdToken('OWN')); ok(r.body.events.length === 1 && r.body.events[0].type === 'launch', '관리자: 이용자별 이벤트');
  r = await pb({ action: 'admin-events' }, mintIdToken('PBE')); ok(r.status === 403, '관리자: 이벤트 조회도 최고관리자만');
  ok(Object.values(tree.auditLog || {}).some((a) => a.action === 'palBrowser.config'), '관리자: 설정 변경은 감사 기록에 남음');
  // 앱 아이콘 정책: 기본값 · 고를 수 있는 목록 · 잠금
  r = await pb({ action: 'admin-config-set', logoAllowed: ['pal', 'night', 'Bad Id!'] }, mintIdToken('OWN')); ok(r.status === 400, '정책: 안전하지 않은 로고 이름이 든 허용 목록 거절');
  r = await pb({ action: 'admin-config-set', logoAllowed: ['pal', 'night'], logoLocked: false }, mintIdToken('OWN'));
  ok(r.status === 200 && r.body.logoAllowed.join() === 'pal,night' && r.body.logoLocked === false, '정책: 고를 수 있는 목록 저장');
  r = await pb({ action: 'config' }); ok(r.body.logoAllowed.join() === 'pal,night' && r.body.logoDefault === 'night', '정책: 앱이 목록·기본값을 읽음');
  r = await pb({ action: 'admin-config-set', logoLocked: true }, mintIdToken('OWN')); r = await pb({ action: 'config' }); ok(r.body.logoLocked === true, '정책: 잠금(이용자가 못 바꿈)');
  r = await pb({ action: 'admin-config-set', logoLocked: true }, mintIdToken('PBE')); ok(r.status === 403, '정책: 편집 등급은 바꿀 수 없음');
  // 자동 변경(시간별·일별·요일별·주별·월별)
  r = await pb({ action: 'admin-config-set', logoMode: 'hourly' }, mintIdToken('OWN')); ok(r.status === 400 && r.body.error === 'invalid_mode', '자동 변경: 모르는 방식 거절');
  r = await pb({ action: 'admin-config-set', logoMode: 'weekday' }, mintIdToken('PBE')); ok(r.status === 403, '자동 변경: 편집 등급은 바꿀 수 없음');
  r = await pb({ action: 'admin-config-set', logoMode: 'weekday' }, mintIdToken('OWN')); ok(r.status === 200 && r.body.logoMode === 'weekday', '자동 변경: 요일별 저장');
  r = await pb({ action: 'config' }); ok(r.body.logoMode === 'weekday' && r.body.logoAllowed.join() === 'pal,night', '자동 변경: 앱이 방식과 순환 목록을 읽음');
  for (const m of ['fixed', 'hour', 'day', 'week', 'month']) { r = await pb({ action: 'admin-config-set', logoMode: m }, mintIdToken('OWN')); ok(r.status === 200 && r.body.logoMode === m, '자동 변경: ' + m + ' 방식 저장'); }
  // 관리자가 올리는 아이콘
  {
    const png = (w, h) => { const b = Buffer.alloc(64); Buffer.from('89504e470d0a1a0a', 'hex').copy(b); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b.toString('base64'); };
    r = await pb({ action: 'admin-icon-upload', name: '새 로고', png: png(256, 256), apply: true }, mintIdToken('PBE')); ok(r.status === 403, '올리기: 편집 등급은 못 올림');
    r = await pb({ action: 'admin-icon-upload', png: Buffer.from('<svg onload=alert(1)>').toString('base64') }, mintIdToken('OWN')); ok(r.status === 400 && r.body.error === 'invalid_image', '올리기: PNG 가 아니면 거절');
    r = await pb({ action: 'admin-icon-upload', png: png(64, 64) }, mintIdToken('OWN')); ok(r.status === 400 && r.body.error === 'invalid_size', '올리기: 256×256 이 아니면 거절');
    r = await pb({ action: 'admin-icon-upload', name: '새 로고', png: png(256, 256), apply: true }, mintIdToken('OWN'));
    const id = r.body.id;
    ok(r.status === 200 && /^c[a-z0-9]{8}$/.test(id) && r.body.logoDefault === id && r.body.logoLocked === true && r.body.logoMode === 'fixed' && r.body.logoAllowed.includes(id), '올리기: 바로 적용하면 기본 아이콘 + 잠금');
    r = await pb({ action: 'config' }); ok(r.body.icons.length === 1 && r.body.icons[0].name === '새 로고' && r.body.icons[0].sha256.length === 64 && !JSON.stringify(r.body).includes(png(256, 256)), '올리기: 앱이 목록을 읽음(그림 데이터는 빼고)');
    r = await pb({ action: 'icon', id }); ok(r.status === 200 && r.body.png === png(256, 256) && r.body.sha256 === crypto.createHash('sha256').update(Buffer.from(r.body.png, 'base64')).digest('hex'), '올리기: 그림을 내려받고 해시가 맞음');
    r = await pb({ action: 'icon', id: 'cnothing1' }); ok(r.status === 404, '올리기: 없는 아이콘은 404');
    r = await pb({ action: 'admin-icon-delete', id }, mintIdToken('PBE')); ok(r.status === 403, '삭제: 편집 등급은 못 지움');
    r = await pb({ action: 'admin-icon-delete', id }, mintIdToken('OWN')); ok(r.status === 200 && r.body.logoDefault === '' && r.body.logoLocked === false && !r.body.logoAllowed.includes(id) && r.body.icons.length === 0, '삭제: 지우면 기본값·잠금·목록에서도 빠짐');
    r = await pb({ action: 'admin-icon-upload', png: png(256, 256) }, mintIdToken('OWN')); ok(r.status === 200 && r.body.logoDefault === '' && r.body.icons.length === 1, '올리기: 적용을 끄면 목록에만 추가');
    await pb({ action: 'admin-icon-delete', id: r.body.id }, mintIdToken('OWN'));
  }
  // 계정별 내역
  r = await pb({ action: 'admin-user', uid: 'PB1' }, mintIdToken('OWN'));
  ok(r.status === 200 && r.body.user.email === 'pb1@x.com' && r.body.user.planName === '프로' && r.body.user.disabled === false && r.body.events.some((e) => e.type === 'tamper') && r.body.user.n.tamper === 1, '관리자: 계정별 상세(요금제·이벤트·횟수)');
  r = await pb({ action: 'admin-user', uid: 'NOPE-X' }, mintIdToken('OWN')); ok(r.status === 404, '관리자: 없는 계정 404');
  r = await pb({ action: 'admin-user', uid: 'PB1' }, mintIdToken('PBE')); ok(r.status === 403, '관리자: 계정별 상세도 최고관리자만');
  r = await pb({ action: 'admin-events', uid: '../x' }, mintIdToken('OWN')); ok(r.status === 400, '관리자: 이상한 uid 거절');
}
console.log(fail ? `\n${fail}건 실패` : '\nWorker API 테스트 모두 통과');
process.exit(fail ? 1 : 0);

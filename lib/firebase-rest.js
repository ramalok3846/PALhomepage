// Cloudflare Workers(및 fetch + WebCrypto 가 있는 모든 런타임)용 "admin 객체" — firebase-admin SDK 없이 REST 로 같은 일을 해요.
// lib/admin-accounts-core.js · billing-core.js · sso-exchange-core.js 가 쓰는 부분만 구현했어요:
//   admin.auth():     verifyIdToken · listUsers · getUser · getUserByEmail · createUser · updateUser · deleteUser · revokeRefreshTokens · createCustomToken
//   admin.database(): ref(path).get/set/update/remove/push/transaction/orderByChild().equalTo().get/limitToLast().get
//   admin.app():      options.credential.getAccessToken()
// 필요한 환경변수: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY (선택: FIREBASE_DATABASE_URL)

const DEFAULT_DB_URL = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
const SCOPES = [
  'https://www.googleapis.com/auth/identitytoolkit',
  'https://www.googleapis.com/auth/firebase.database',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/cloud-platform', // ARS 음성 만들기(Cloud Text-to-Speech) 같은 Google 서비스 호출용
].join(' ');
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const CUSTOM_AUD = 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';

const enc = new TextEncoder();
const b64url = (buf) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64urlJson = (o) => b64url(enc.encode(JSON.stringify(o)));
const fromB64url = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const err = (code, message) => Object.assign(new Error(message || code), { code });

function pemToDer(pem) {
  const b = pem.replace(/-----BEGIN [^-]+-----/g, '').replace(/-----END [^-]+-----/g, '').replace(/\s+/g, '');
  return fromB64url(b.replace(/\+/g, '-').replace(/\//g, '_'));
}

function createRestAdmin(env, fetchImpl) {
  const f = fetchImpl || ((...a) => fetch(...a));
  const projectId = env.FIREBASE_PROJECT_ID, clientEmail = env.FIREBASE_CLIENT_EMAIL;
  const privateKeyPem = (env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  const dbUrl = (env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).replace(/\/$/, '');
  const now = () => Math.floor(Date.now() / 1000);

  let keyPromise = null;
  const signingKey = () => (keyPromise = keyPromise || crypto.subtle.importKey('pkcs8', pemToDer(privateKeyPem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']));
  async function signJwt(claims) {
    const input = b64urlJson({ alg: 'RS256', typ: 'JWT' }) + '.' + b64urlJson(claims);
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await signingKey(), enc.encode(input));
    return input + '.' + b64url(sig);
  }

  // ---- OAuth 액세스 토큰(서비스 계정) ----
  let cached = null;
  async function accessToken() {
    if (cached && cached.exp - 60 > now()) return cached;
    const iat = now();
    const assertion = await signJwt({ iss: clientEmail, scope: SCOPES, aud: TOKEN_URL, iat, exp: iat + 3600 });
    const r = await f(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + encodeURIComponent(assertion) });
    if (!r.ok) throw err('auth/internal-error', 'oauth_token_failed_' + r.status);
    const j = await r.json();
    cached = { access_token: j.access_token, exp: iat + (Number(j.expires_in) || 3600) };
    return cached;
  }
  const authHeaders = async () => ({ authorization: 'Bearer ' + (await accessToken()).access_token, 'content-type': 'application/json' });

  // ---- Identity Toolkit(관리자 REST) ----
  const ITK = 'https://identitytoolkit.googleapis.com/v1/projects/' + projectId;
  const mapError = (j, status) => {
    const m = String((j && j.error && j.error.message) || '');
    const map = { EMAIL_EXISTS: 'auth/email-already-exists', INVALID_EMAIL: 'auth/invalid-email', USER_NOT_FOUND: 'auth/user-not-found', INVALID_PHOTO_URL: 'auth/invalid-photo-url', WEAK_PASSWORD: 'auth/invalid-password', INVALID_PASSWORD: 'auth/invalid-password', PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'auth/invalid-password' };
    const key = Object.keys(map).find((k) => m.indexOf(k) === 0 || m.indexOf(k) > -1);
    return err(key ? map[key] : 'auth/internal-error', m || 'http_' + status);
  };
  async function itk(pathAndQuery, method, body) {
    const r = await f(ITK + pathAndQuery, { method, headers: await authHeaders(), body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw mapError(j, r.status);
    return j || {};
  }
  const ms = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? new Date(n).toUTCString() : ''; };
  const toRecord = (u) => ({
    uid: u.localId, email: u.email || undefined, displayName: u.displayName || undefined, photoURL: u.photoUrl || undefined,
    emailVerified: !!u.emailVerified, disabled: !!u.disabled,
    providerData: (u.providerUserInfo || []).map((p) => ({ providerId: p.providerId, uid: p.rawId || '', email: p.email || undefined })),
    metadata: { creationTime: ms(u.createdAt), lastSignInTime: ms(u.lastLoginAt), lastRefreshTime: ms(u.lastRefreshAt) },
    tokensValidAfterTime: u.validSince ? Number(u.validSince) : 0,
  });
  async function lookup(body) {
    const j = await itk('/accounts:lookup', 'POST', body);
    const u = (j.users || [])[0];
    if (!u) throw err('auth/user-not-found', 'USER_NOT_FOUND');
    return toRecord(u);
  }

  // ---- ID 토큰 검증(Google 공개키 JWK) ----
  let jwks = null, jwksAt = 0;
  async function getJwks() {
    if (jwks && Date.now() - jwksAt < 3600 * 1000) return jwks;
    const r = await f(JWK_URL); if (!r.ok) throw err('auth/internal-error', 'jwks_failed');
    jwks = (await r.json()).keys || []; jwksAt = Date.now(); return jwks;
  }
  async function verifyIdToken(token, checkRevoked) {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) throw err('auth/argument-error', 'bad_token');
    let header, payload;
    try { header = JSON.parse(new TextDecoder().decode(fromB64url(parts[0]))); payload = JSON.parse(new TextDecoder().decode(fromB64url(parts[1]))); } catch (e) { throw err('auth/argument-error', 'bad_token'); }
    if (header.alg !== 'RS256' || !header.kid) throw err('auth/argument-error', 'bad_alg');
    const jwk = (await getJwks()).find((k) => k.kid === header.kid);
    if (!jwk) throw err('auth/argument-error', 'unknown_kid');
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const okSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64url(parts[2]), enc.encode(parts[0] + '.' + parts[1]));
    const t = now();
    if (!okSig || payload.iss !== 'https://securetoken.google.com/' + projectId || payload.aud !== projectId || !payload.sub || payload.exp < t - 5 || payload.iat > t + 300) throw err('auth/id-token-expired', 'invalid_claims');
    const decoded = { ...payload, uid: payload.sub };
    if (checkRevoked) {
      const u = await lookup({ localId: [payload.sub] });
      if (u.disabled) throw err('auth/user-disabled', 'disabled');
      if (u.tokensValidAfterTime && (payload.auth_time || payload.iat) < u.tokensValidAfterTime) throw err('auth/id-token-revoked', 'revoked');
    }
    return decoded;
  }

  const auth = {
    verifyIdToken,
    getUser: (uid) => lookup({ localId: [uid] }),
    getUserByEmail: (email) => lookup({ email: [email] }),
    async listUsers(max, pageToken) {
      const q = '?maxResults=' + (max || 1000) + (pageToken ? '&nextPageToken=' + encodeURIComponent(pageToken) : '');
      const j = await itk('/accounts:batchGet' + q, 'GET');
      return { users: (j.users || []).map(toRecord), pageToken: j.nextPageToken || undefined };
    },
    async createUser(p) {
      const body = { email: p.email, password: p.password, emailVerified: !!p.emailVerified };
      if (p.displayName) body.displayName = p.displayName;
      const j = await itk('/accounts', 'POST', body);
      return lookup({ localId: [j.localId] });
    },
    async updateUser(uid, p) {
      const body = { localId: uid };
      if ('displayName' in p) { if (p.displayName) body.displayName = p.displayName; else (body.deleteAttribute = body.deleteAttribute || []).push('DISPLAY_NAME'); }
      if ('photoURL' in p) { if (p.photoURL) body.photoUrl = p.photoURL; else (body.deleteAttribute = body.deleteAttribute || []).push('PHOTO_URL'); }
      if ('email' in p) body.email = p.email;
      if ('password' in p) body.password = p.password;
      if ('emailVerified' in p) body.emailVerified = !!p.emailVerified;
      if ('disabled' in p) body.disableUser = !!p.disabled;
      if (p.providerToLink) body.linkProviderUserInfo = { providerId: p.providerToLink.providerId, rawId: p.providerToLink.uid }; // 계정 통합: 다른 계정에 있던 Google 등을 이 계정에 연결
      await itk('/accounts:update', 'POST', body);
      return lookup({ localId: [uid] });
    },
    async deleteUser(uid) { await itk('/accounts:delete', 'POST', { localId: uid }); },
    async revokeRefreshTokens(uid) { await itk('/accounts:update', 'POST', { localId: uid, validSince: String(now()) }); },
    async createCustomToken(uid) {
      const iat = now();
      return signJwt({ iss: clientEmail, sub: clientEmail, aud: CUSTOM_AUD, iat, exp: iat + 3600, uid });
    },
  };

  // ---- Realtime Database(REST) ----
  const snap = (v) => ({ val: () => (v === undefined ? null : v), exists: () => v !== undefined && v !== null });
  const url = (p, q) => dbUrl + '/' + String(p || '').replace(/^\/+|\/+$/g, '') + '.json' + (q ? '?' + q : '');
  async function dbFetch(method, p, body, q, extraHeaders) {
    const r = await f(url(p, q), { method, headers: { ...(await authHeaders()), ...(extraHeaders || {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return r;
  }
  async function dbOk(r) { if (!r.ok && r.status !== 412) { const t = await r.text().catch(() => ''); throw err(r.status === 401 || r.status === 403 ? 'PERMISSION_DENIED' : 'database/error', 'rtdb_' + r.status + ' ' + t.slice(0, 120)); } return r; }
  const ref = (p) => {
    const self = {
      async get() { const r = await dbOk(await dbFetch('GET', p)); return snap(await r.json()); },
      async set(v) { await dbOk(await dbFetch('PUT', p, v === undefined ? null : v)); },
      async update(obj) { await dbOk(await dbFetch('PATCH', p, obj)); },
      async remove() { await dbOk(await dbFetch('DELETE', p)); },
      async push(v) { const r = await dbOk(await dbFetch('POST', p, v)); const j = await r.json(); return { key: j.name }; },
      // 동시에 수정되면 ETag 가 달라 412 가 나고, 최신 값으로 다시 계산해요(최대 8번).
      async transaction(fn) {
        for (let i = 0; i < 8; i++) {
          const g = await dbOk(await dbFetch('GET', p, undefined, undefined, { 'x-firebase-etag': 'true' }));
          const etag = g.headers.get('etag') || 'null_etag';
          const cur = await g.json();
          const next = fn(cur === undefined ? null : JSON.parse(JSON.stringify(cur)));
          if (next === undefined) return { committed: false, snapshot: snap(cur) };
          const w = await dbFetch('PUT', p, next === null ? null : next, undefined, { 'if-match': etag });
          if (w.status === 412) continue;
          await dbOk(w);
          return { committed: true, snapshot: snap(next) };
        }
        throw err('database/overloaded', 'transaction_retries_exhausted');
      },
      orderByChild: (c) => ({
        equalTo: (v) => ({
          async get() {
            const q = 'orderBy=' + encodeURIComponent(JSON.stringify(c)) + '&equalTo=' + encodeURIComponent(JSON.stringify(v));
            const r = await dbFetch('GET', p, undefined, q);
            if (r.ok) { const j = await r.json(); return snap(j && Object.keys(j).length ? j : undefined); }
            // 인덱스(.indexOn)가 없으면 전체를 받아 걸러요
            const all = await (await dbOk(await dbFetch('GET', p))).json();
            const out = {}; Object.keys(all || {}).forEach((k) => { if (all[k] && all[k][c] === v) out[k] = all[k]; });
            return snap(Object.keys(out).length ? out : undefined);
          },
        }),
      }),
      limitToLast: (n) => ({
        async get() {
          const r = await dbOk(await dbFetch('GET', p, undefined, 'orderBy=' + encodeURIComponent('"$key"') + '&limitToLast=' + Number(n)));
          const j = await r.json(); return snap(j && Object.keys(j).length ? j : undefined);
        },
      }),
    };
    return self;
  };

  return {
    auth: () => auth,
    database: () => ({ ref }),
    app: () => ({ options: { credential: { getAccessToken: async () => accessToken() } } }),
  };
}

module.exports = { createRestAdmin };

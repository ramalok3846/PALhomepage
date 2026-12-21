// PAL 아이디(닉네임과 별개의 로그인용 아이디) 서버 기능 — Vercel Node 함수 · Cloudflare Worker 공용
//   POST /api/id   { action:'check', id }                                     → { ok, valid, available }       (누구나: 아이디를 쓸 수 있는지)
//   POST /api/id   Authorization: Bearer <ID 토큰>  { action:'get' }          → { ok, id }                      (내 아이디)
//   POST /api/id   Authorization: Bearer <ID 토큰>  { action:'set', id }      → { ok, id }                      (내 아이디 만들기·바꾸기)
//   POST /api/id   Authorization: Bearer <ID 토큰>  { action:'remove' }       → { ok }                          (내 아이디 지우기)
//   POST /api/id   { action:'login', id, password }                           → { ok, customToken }             (아이디 + 비밀번호로 로그인)
// 저장: usernames/{아이디} = uid · users/{uid}/username = 아이디 (서버만 써요 — 규칙에서 클라이언트 쓰기 없음)
// 아이디 로그인은 "아이디 → 그 계정의 이메일"을 서버가 찾고, 이메일·비밀번호가 맞는지 Firebase 에 확인한 뒤 커스텀 토큰을 줘요.
//  - 아이디가 없거나 비밀번호가 틀리면 똑같은 오류(invalid_credentials)라서 어떤 아이디가 있는지 알 수 없어요.
//  - 같은 주소(IP)·같은 아이디로 짧은 시간에 너무 많이 틀리면 잠시 막아요. 만 14세 미만 동의 대기 계정은 막아요.
const base = require('./admin-accounts-core.js');
const minor = require('./minor.js');

const ID_RE = /^[a-z][a-z0-9_]{3,19}$/; // 영문 소문자로 시작, 소문자·숫자·밑줄 4~20자
const RESERVED = new Set(['admin', 'administrator', 'root', 'system', 'support', 'pal', 'palhome', 'ramalok', 'staff', 'owner', 'null', 'undefined', 'test', 'api', 'login', 'logout', 'signup', 'account', 'billing', 'help', 'service', 'official']);
const WEB_KEY_DEFAULT = 'AIzaSyCEmf0KIiaF11nmS2CfBNA5yxZA9nrtmUU'; // Firebase 웹 API 키(공개 값이에요 — js/firebase-init.js 와 같아요)
const WINDOW_MS = 10 * 60 * 1000, MAX_FAIL = 8;

class HttpError extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const norm = (v) => String(v == null ? '' : v).trim().toLowerCase();
function validate(id) {
  if (!ID_RE.test(id)) return 'format';
  if (RESERVED.has(id)) return 'reserved';
  return '';
}
const okOrigin = (o) => {
  if (!o) return true;
  try { const u = new URL(o); return u.hostname === 'ramalok.kr' || /\.ramalok\.kr$/.test(u.hostname) || /^(localhost|127\.0\.0\.1)$/.test(u.hostname) || /\.vercel\.app$/.test(u.hostname); } catch (e) { return false; }
};

function createHandler(getAdmin, getEnv, now, opts) {
  const envOf = getEnv || (() => process.env);
  const clock = now || (() => Date.now());
  const doFetch = (opts && opts.fetch) || ((...a) => fetch(...a));
  const fails = new Map(); // 실패 횟수(이 서버 메모리 — 정확한 보호가 아니라 무차별 시도를 늦추는 용도예요)
  const tooMany = (k) => { const e = fails.get(k); if (!e) return false; if (clock() - e.t > WINDOW_MS) { fails.delete(k); return false; } return e.n >= MAX_FAIL; };
  const addFail = (k) => { const e = fails.get(k); if (!e || clock() - e.t > WINDOW_MS) fails.set(k, { n: 1, t: clock() }); else e.n++; if (fails.size > 5000) fails.clear(); };

  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (s, b) => res.status(s).json(b);
    try {
      if (req.method !== 'POST') return send(405, { error: 'method_not_allowed' });
      if (!okOrigin(req.headers && (req.headers.origin || req.headers.Origin))) return send(403, { error: 'bad_origin' });
      const env = envOf();
      const missing = base.missingEnv(env);
      if (missing.length) return send(500, { error: 'server_misconfigured', missing });
      const admin = getAdmin(env), db = admin.database();
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const action = String(body.action || '');

      if (action === 'check') {
        const id = norm(body.id), bad = validate(id);
        if (bad) return send(200, { ok: true, valid: false, reason: bad, available: false });
        const owner = (await db.ref(`usernames/${id}`).get()).val();
        let mine = false;
        const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
        if (m && owner) { try { mine = (await admin.auth().verifyIdToken(m[1])).uid === owner; } catch (e) { /* 로그인 안 한 요청 */ } }
        return send(200, { ok: true, valid: true, available: !owner || mine, mine });
      }

      if (action === 'login') {
        const id = norm(body.id), pw = String(body.password || '');
        const ip = String((req.headers && (req.headers['x-forwarded-for'] || req.headers['cf-connecting-ip'])) || '').split(',')[0].trim() || 'ip';
        if (tooMany('ip:' + ip) || tooMany('id:' + id)) return send(429, { error: 'too_many_attempts' });
        const bad = () => { addFail('ip:' + ip); addFail('id:' + id); return send(401, { error: 'invalid_credentials' }); };
        if (validate(id) || !pw || pw.length > 200) return bad();
        const uid = (await db.ref(`usernames/${id}`).get()).val();
        if (!uid) return bad();
        let rec; try { rec = await admin.auth().getUser(uid); } catch (e) { return bad(); }
        if (!rec || !rec.email || !(rec.providerData || []).some((p) => p.providerId === 'password')) return send(401, { error: 'no_password_login' }); // 아이디는 있지만 이메일 비밀번호 로그인이 없는 계정
        if (rec.disabled) return send(403, { error: 'user_disabled' });
        const key = env.FIREBASE_WEB_API_KEY || WEB_KEY_DEFAULT;
        const r = await doFetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(key), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: rec.email, password: pw, returnSecureToken: false }) });
        if (!r.ok) return bad();
        const mi = await minor.minorInfo(db, uid);
        if (mi && mi.status !== 'approved') return send(403, { error: 'guardian_consent_required', status: mi.status });
        fails.delete('id:' + id);
        return send(200, { ok: true, customToken: await admin.auth().createCustomToken(uid) });
      }

      // ---- 아래는 로그인한 사람만 ----
      const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
      if (!m) return send(401, { error: 'missing_token' });
      let decoded; try { decoded = await admin.auth().verifyIdToken(m[1], true); } catch (e) { return send(401, { error: 'invalid_token' }); }
      const uid = decoded.uid;
      const cur = (await db.ref(`users/${uid}/username`).get()).val();

      if (action === 'get') return send(200, { ok: true, id: cur || '' });

      if (action === 'remove') {
        if (cur && (await db.ref(`usernames/${cur}`).get()).val() === uid) await db.ref(`usernames/${cur}`).remove();
        await db.ref(`users/${uid}/username`).remove();
        return send(200, { ok: true });
      }

      if (action === 'set') {
        const id = norm(body.id), bad = validate(id);
        if (bad) return send(400, { error: bad === 'reserved' ? 'reserved' : 'invalid_id' });
        if (id === cur) return send(200, { ok: true, id });
        const tx = await db.ref(`usernames/${id}`).transaction((v) => (v === null || v === undefined || v === uid ? uid : undefined)); // 비어 있을 때만 차지해요 (동시에 같은 아이디를 만들어도 한 명만)
        if (!tx.committed) return send(409, { error: 'id_taken' });
        if (cur && cur !== id && (await db.ref(`usernames/${cur}`).get()).val() === uid) await db.ref(`usernames/${cur}`).remove();
        await db.ref(`users/${uid}/username`).set(id);
        return send(200, { ok: true, id });
      }
      return send(400, { error: 'bad_action' });
    } catch (err) {
      console.error('id error:', err && err.code, err && err.message);
      return send(500, { error: 'server_error' });
    }
  };
}

module.exports = { createHandler, validate, ID_RE };

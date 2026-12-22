// PAL 아이디(닉네임과 별개의 로그인용 아이디) 서버 기능 — Vercel Node 함수 · Cloudflare Worker 공용
//   POST /api/id   { action:'check', id }                                     → { ok, valid, available }       (누구나: 아이디를 쓸 수 있는지)
//   POST /api/id   Authorization: Bearer <ID 토큰>  { action:'get' }          → { ok, id, auto }                (내 아이디. 없으면 이메일 앞부분으로 자동으로 만들어요)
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
// 관리자(admins/{uid} === true)는 PAL 이름 그대로인 아이디(ramalok · pal · palhome · staff · owner)를 쓸 수 있어요. 그 밖의 예약어(admin · support · root …)는 누구도 못 써요.
const BRAND = new Set(['ramalok', 'pal', 'palhome', 'staff', 'owner']);
function validate(id, brandOk) {
  if (!ID_RE.test(id)) return 'format';
  if (RESERVED.has(id) && !(brandOk && BRAND.has(id))) return 'reserved';
  return '';
}
const isAdminUid = async (db, uid) => (await db.ref(`admins/${uid}`).get()).val() === true;
// 메일 주소 모양(아이디@ramalok.kr)으로 적어도 아이디로 알아들어요
const asId = (v) => norm(v).replace(/@ramalok\.kr$/, '');
const okOrigin = (o) => {
  if (!o) return true;
  try { const u = new URL(o); return u.hostname === 'ramalok.kr' || /\.ramalok\.kr$/.test(u.hostname) || /^(localhost|127\.0\.0\.1)$/.test(u.hostname) || /\.vercel\.app$/.test(u.hostname); } catch (e) { return false; }
};

// ---------- 아이디 자동 만들기 ----------
// 아이디가 없는 회원에게 이메일 앞부분으로 만들어 줘요(겹치면 숫자를 붙임). 본인이 지운 계정, 약관 동의 전, 만 14세 미만 동의 대기 계정은 만들지 않아요.
//  users/{uid}/usernameAuto = true  자동으로 만든 아이디 (직접 바꾸면 지워짐) · users/{uid}/usernameOff = true  본인이 지움
function baseOf(email, brandOk) {
  const s = norm(email).split('@')[0].split('+')[0].replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+/, '').replace(/_+$/, '').slice(0, 15).replace(/_+$/, '');
  return s.length >= 2 && !blocked(s, brandOk) ? s : 'user';
}
const blocked = (id, brandOk) => (RESERVED.has(id) && !(brandOk && BRAND.has(id))) || require('./palmail-core.js').RESERVED.has(id); // 메일 주소로 못 쓰는 이름도 피해요 (서로 부르는 파일이라 여기서 불러와요)
async function ensureId(admin, db, uid) {
  const read = async (p) => (await db.ref(p).get()).val();
  const cur = await read(`users/${uid}/username`);
  if (cur) return { id: cur, auto: (await read(`users/${uid}/usernameAuto`)) === true };
  const none = { id: '', auto: false };
  if ((await read(`users/${uid}/usernameOff`)) === true) return none;
  const c = await read(`users/${uid}/consent`);
  if (!c || c.terms !== true || c.privacy !== true) return none;
  const mi = await minor.minorInfo(db, uid);
  if (mi && mi.status !== 'approved') return none;
  const rec = await admin.auth().getUser(uid);
  if (!rec || rec.disabled) return none;
  const adm = await isAdminUid(db, uid); // 관리자는 ramalok 같은 PAL 이름도 쓸 수 있어요
  const base = baseOf(rec.email, adm), rnd = (n) => String(Math.floor(Math.random() * 9 * 10 ** (n - 1)) + 10 ** (n - 1));
  const tries = [...(base === 'user' ? [] : [base, base + '1', base + '2', base + '3']), ...[4, 4, 4, 5, 5, 5].map((n) => base + rnd(n))];
  for (const id of tries) {
    if (validate(id, adm)) continue;
    const mail = await read(`palmail/addresses/${id}`);
    if (mail && mail !== uid) continue; // 다른 회원이 쓰던 메일 주소
    const tx = await db.ref(`usernames/${id}`).transaction((v) => (v === null || v === undefined || v === uid ? uid : undefined));
    if (!tx.committed) continue;
    const mine = await db.ref(`users/${uid}/username`).transaction((v) => (v === null || v === undefined ? id : undefined)); // 동시에 두 번 불려도 하나만 남겨요
    if (!mine.committed) {
      const now = (await read(`users/${uid}/username`)) || '';
      if (now !== id) await db.ref(`usernames/${id}`).remove();
      return { id: now, auto: true };
    }
    await db.ref(`users/${uid}/usernameAuto`).set(true);
    return { id, auto: true };
  }
  return none;
}

// 탈퇴·계정 합치기: 사라지는 계정의 아이디를 비워요 (users/{uid} 를 지우기 전에 불러야 해요). keep 이 같은 아이디를 이어받았으면 그 계정으로 옮겨요.
async function releaseId(db, uid, keep) {
  const id = (await db.ref(`users/${uid}/username`).get()).val();
  if (!id || (await db.ref(`usernames/${id}`).get()).val() !== uid) return;
  if (keep && (await db.ref(`users/${keep}/username`).get()).val() === id) await db.ref(`usernames/${id}`).set(keep);
  else await db.ref(`usernames/${id}`).remove();
}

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
        const id = asId(body.id);
        let caller = null;
        const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
        if (m) { try { caller = (await admin.auth().verifyIdToken(m[1])).uid; } catch (e) { /* 로그인 안 한 요청 */ } }
        const bad = validate(id, caller ? await isAdminUid(db, caller) : false);
        if (bad) return send(200, { ok: true, valid: false, reason: bad, available: false });
        const owner = (await db.ref(`usernames/${id}`).get()).val();
        const mine = !!(caller && owner === caller);
        return send(200, { ok: true, valid: true, available: !owner || mine, mine });
      }

      if (action === 'login') {
        const id = asId(body.id), pw = String(body.password || '');
        const ip = String((req.headers && (req.headers['x-forwarded-for'] || req.headers['cf-connecting-ip'])) || '').split(',')[0].trim() || 'ip';
        if (tooMany('ip:' + ip) || tooMany('id:' + id)) return send(429, { error: 'too_many_attempts' });
        const bad = () => { addFail('ip:' + ip); addFail('id:' + id); return send(401, { error: 'invalid_credentials' }); };
        if (!ID_RE.test(id) || !pw || pw.length > 200) return bad(); // 이미 만들어진 아이디라서 예약어 검사는 하지 않아요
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

      if (action === 'get') return send(200, { ok: true, ...(await ensureId(admin, db, uid)) });

      if (action === 'remove') {
        if (cur && (await db.ref(`usernames/${cur}`).get()).val() === uid) await db.ref(`usernames/${cur}`).remove();
        await db.ref(`users/${uid}/usernameOff`).set(true); // 지운 뒤에 다시 자동으로 만들지 않아요
        await db.ref(`users/${uid}/username`).remove(); await db.ref(`users/${uid}/usernameAuto`).remove();
        return send(200, { ok: true });
      }

      if (action === 'set') {
        const id = asId(body.id), bad = validate(id, await isAdminUid(db, uid));
        if (bad) return send(400, { error: bad === 'reserved' ? 'reserved' : 'invalid_id' });
        if (id === cur) return send(200, { ok: true, id });
        const tx = await db.ref(`usernames/${id}`).transaction((v) => (v === null || v === undefined || v === uid ? uid : undefined)); // 비어 있을 때만 차지해요 (동시에 같은 아이디를 만들어도 한 명만)
        if (!tx.committed) return send(409, { error: 'id_taken' });
        if (cur && cur !== id && (await db.ref(`usernames/${cur}`).get()).val() === uid) await db.ref(`usernames/${cur}`).remove();
        await db.ref(`users/${uid}/username`).set(id);
        await db.ref(`users/${uid}/usernameAuto`).remove(); await db.ref(`users/${uid}/usernameOff`).remove();
        return send(200, { ok: true, id });
      }
      return send(400, { error: 'bad_action' });
    } catch (err) {
      console.error('id error:', err && err.code, err && err.message);
      return send(500, { error: 'server_error' });
    }
  };
}

module.exports = { createHandler, validate, isAdminUid, ensureId, releaseId, baseOf, ID_RE };

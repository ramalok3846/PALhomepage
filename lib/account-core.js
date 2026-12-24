// PAL 계정 서버 기능 (Vercel Node 함수 · Cloudflare Worker 공용)
//   POST /api/account  Authorization: Bearer <Firebase ID 토큰>  { action:'delete', confirm:'탈퇴' }   회원 탈퇴 (모든 개인정보 삭제 + 로그인 계정 삭제)
//   GET  /api/avatar?u=<uid>&v=<버전>                                                                   직접 올린 프로필 사진을 이미지로 내보내요 (로그인 계정의 photoURL 로 쓰여요)
//
// 탈퇴 검증 규칙 (화면이 아니라 "서버"가 확인해요):
//   1) 방금(5분 안에) 다시 인증한 토큰이어야 해요 (auth_time)
//   2) Google 이 연결된 계정은 Google 로 다시 인증한 토큰(sign_in_provider=google.com)이어야 해요. 비밀번호로는 탈퇴할 수 없어요.
//      Google 이 없고 비밀번호만 있는 계정은 비밀번호로 다시 인증한 토큰(password)이어야 해요.
//      (통합 로그인 이어받기로 들어온 토큰(custom)은 다시 인증하지 않은 것이라 거절해요)
//   3) 관리자 계정은 권한을 먼저 풀어야 해요
//   4) 개인정보(users · profiles · minors · benefits · PAL Canva 개인 데이터)를 지운 뒤 로그인 계정을 지워요.
//      결제·환불 기록(billing · billingLedger · orders)은 전자상거래법상 보관 의무가 있어 정해진 기간 동안 남겨요(로그인 계정과는 연결이 끊겨요).
//   5) 임시 보관·복구는 없어요 (처리방침의 "탈퇴 시 지체 없이 파기"와 같아요). 같은 이메일로 새로 가입은 할 수 있지만 이전 데이터는 돌아오지 않아요.
const base = require('./admin-accounts-core.js');
const palmail = require('./palmail-core.js');
const paldrive = require('./paldrive-core.js');

const REAUTH_SEC = 300;
const UID_RE = /^[A-Za-z0-9_-]{1,128}$/;
class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const WIPE = (uid) => [`users/${uid}`, `profiles/${uid}`, `minors/${uid}`, `benefits/${uid}`, `pal_canva/meta/${uid}`, `pal_canva/data/${uid}`, `pal_canva/billing/${uid}`, `palBrowser/users/${uid}`, `palBrowser/events/${uid}`];

function b64ToBytes(b64) {
  if (typeof Buffer !== 'undefined') return Buffer.from(b64, 'base64');
  const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u;
}

/** 탈퇴 가능 여부를 검사해요 (테스트하기 쉽게 따로 뒀어요). 통과하면 undefined, 안 되면 HttpError 를 던져요. */
function checkDeletable({ caller, record, isAdmin, nowSec, confirm }) {
  if (confirm !== '탈퇴') throw new HttpError(400, 'confirm_required', '"탈퇴"를 입력해 주세요.');
  const authTime = Number(caller.auth_time || 0);
  if (!authTime || nowSec - authTime > REAUTH_SEC) throw new HttpError(401, 'reauth_required', '보안을 위해 다시 인증한 뒤 탈퇴해 주세요.');
  const providers = (record.providerData || []).map((p) => p.providerId);
  const sp = caller.firebase && caller.firebase.sign_in_provider;
  if (providers.includes('google.com') && sp !== 'google.com') throw new HttpError(403, 'google_reauth_required', '이 계정은 Google 계정으로 다시 인증해야 탈퇴할 수 있어요.');
  if (!providers.includes('google.com') && providers.includes('password') && sp !== 'password') throw new HttpError(403, 'password_reauth_required', '비밀번호로 다시 인증해야 탈퇴할 수 있어요.');
  if (!providers.length && sp !== 'password' && sp !== 'google.com') throw new HttpError(403, 'reauth_required', '다시 인증해 주세요.');
  if (isAdmin) throw new HttpError(403, 'admin_account', '관리자 계정은 관리자 권한을 먼저 풀어야 탈퇴할 수 있어요.');
}

function createHandler(getAdmin, getEnv, now) {
  const envOf = getEnv || (() => process.env);
  const clock = now || (() => Date.now());
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (s, b) => res.status(s).json(b);
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const env = envOf(), missing = base.missingEnv(env);
      if (missing.length) return send(500, { error: 'server_misconfigured', missing });
      const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
      if (!m) throw new HttpError(401, 'missing_token');
      const admin = getAdmin(env), auth = admin.auth(), db = admin.database();
      let caller; try { caller = await auth.verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
      const b = (req.body && typeof req.body === 'object') ? req.body : {};
      if (String(b.action || '') !== 'delete') throw new HttpError(400, 'unknown_action');
      const uid = caller.uid;
      let record; try { record = await auth.getUser(uid); } catch (e) { throw new HttpError(404, 'user_not_found'); }
      const isAdmin = (await db.ref(`admins/${uid}`).get()).val() === true;
      checkDeletable({ caller, record, isAdmin, nowSec: Math.floor(clock() / 1000), confirm: b.confirm });
      await require('./id-core.js').releaseId(db, uid); // PAL 아이디 비우기
      await palmail.closeMailbox(db, uid); // PAL Mail 메일함 삭제 (주소는 다른 사람이 못 쓰게 닫아 둬요)
      await paldrive.closeDrive(db, env, uid); // PAL Drive 파일 삭제 (저장소 파일 먼저, 그다음 목록)
      for (const p of WIPE(uid)) await db.ref(p).remove(); // 하나라도 실패하면 여기서 멈추고(로그인 계정은 그대로) 다시 시도할 수 있어요
      await auth.deleteUser(uid);
      await base.logAudit(db, { uid, email: '' }, 'account.delete', uid, '회원 탈퇴(본인)');
      send(200, { ok: true });
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      console.error('account error:', err && err.code, err && err.message);
      send(500, { error: 'server_error' });
    }
  };
}

function createAvatarHandler(getAdmin, getEnv) {
  const envOf = getEnv || (() => process.env);
  return async function handler(req, res) {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Cache-Control', 'no-store'); return res.status(405).json({ error: 'method_not_allowed' }); }
      const env = envOf();
      if (base.missingEnv(env).length) { res.setHeader('Cache-Control', 'no-store'); return res.status(500).json({ error: 'server_misconfigured' }); }
      const uid = String((req.query && (req.query.u || req.query.avatar)) || '');
      if (!UID_RE.test(uid)) { res.setHeader('Cache-Control', 'no-store'); return res.status(400).json({ error: 'invalid_uid' }); }
      const photo = (await getAdmin(env).database().ref(`profiles/${uid}/photo`).get()).val();
      const mt = typeof photo === 'string' ? /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(photo) : null;
      if (!mt) { res.setHeader('Cache-Control', 'public, max-age=60'); return res.status(404).json({ error: 'no_photo' }); }
      res.setHeader('Content-Type', 'image/' + mt[1]);
      res.setHeader('Cache-Control', 'public, max-age=3600'); // 주소 뒤의 v=(바꾼 시각)가 달라지면 새로 받아요
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      res.status(200);
      return res.send(b64ToBytes(mt[2]));
    } catch (err) {
      console.error('avatar error:', err && err.code, err && err.message);
      try { res.setHeader('Cache-Control', 'no-store'); } catch (e) {}
      return res.status(500).json({ error: 'server_error' });
    }
  };
}

module.exports = { createHandler, createAvatarHandler, checkDeletable, REAUTH_SEC };

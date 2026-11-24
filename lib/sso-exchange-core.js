// PAL 통합 로그인: 로그인한 사람의 ID 토큰을 확인하고, 다른 주소(서브도메인)가 로그인을 이어받을 수 있는
// "커스텀 토큰"을 발급합니다. (같은 주소의 서비스는 브라우저가 로그인 정보를 그대로 공유하므로 필요 없어요.)
//
// 필요한 Vercel 환경변수는 api/admin-accounts.js 와 같습니다:
//   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
// 호출: POST /api/sso-exchange   헤더 Authorization: Bearer <Firebase ID 토큰>
// 응답: { ok:true, customToken } — 토큰은 1시간 유효하며, 받는 쪽이 signInWithCustomToken 으로 로그인합니다.
// 보안: 로그인 화면(/login)이 같은 주소에서만 부르도록 Origin 을 확인합니다. 비활성(disabled) 계정은 발급하지 않습니다.
const base = require('./admin-accounts-core.js');
const minor = require('./minor.js');

const okOrigin = (o) => {
  if (!o) return true; // 서버끼리 호출 등 Origin 없는 요청은 토큰 검증이 이미 보호
  try {
    const u = new URL(o);
    return u.hostname === 'ramalok.kr' || /\.ramalok\.kr$/.test(u.hostname) || /^(localhost|127\.0\.0\.1)$/.test(u.hostname) || /\.vercel\.app$/.test(u.hostname);
  } catch (e) { return false; }
};

function createHandler(getAdmin, getEnv) {
  const envOf = getEnv || (() => process.env);
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (s, b) => res.status(s).json(b);
    try {
      if (req.method !== 'POST') return send(405, { error: 'method_not_allowed' });
      if (!okOrigin(req.headers && (req.headers.origin || req.headers.Origin))) return send(403, { error: 'bad_origin' });
      const env = envOf();
      const missing = base.missingEnv(env);
      if (missing.length) return send(500, { error: 'server_misconfigured', missing });
      const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
      if (!m) return send(401, { error: 'missing_token' });
      const admin = getAdmin(env);
      let decoded;
      try { decoded = await admin.auth().verifyIdToken(m[1], true); } catch (e) { return send(401, { error: 'invalid_token' }); }
      const rec = await admin.auth().getUser(decoded.uid);
      if (rec.disabled) return send(403, { error: 'user_disabled' });
      // 만 14세 미만 회원은 법정대리인이 동의하기 전까지 통합 로그인을 이어받을 수 없어요
      const mi = await minor.minorInfo(admin.database(), decoded.uid);
      if (mi && mi.status !== 'approved') return send(403, { error: 'guardian_consent_required', status: mi.status });
      const customToken = await admin.auth().createCustomToken(decoded.uid);
      return send(200, { ok: true, customToken });
    } catch (err) {
      console.error('sso-exchange error:', err && err.code, err && err.message);
      return send(500, { error: 'server_error' });
    }
  };
}

module.exports = { createHandler };

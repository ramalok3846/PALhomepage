// 파일 다운로드 링크 발급 API (Vercel Node 함수 · Cloudflare Worker 공용)
//   GET /api/download?file=<이름>          Authorization: Bearer <Firebase ID 토큰>   → { ok, url, file, ttl, expiresAt, size }
//   GET /api/download?status=pal_browser                                              → { ok, ttlSec, files: { 이름: { ready, size } } }  (로그인 없이, 준비 상태만)
//
// 파일은 저장소가 아니라 Firebase Storage(releases/)에 있어요. 로그인한 사람에게만 "잠깐 동안만 유효한" 서명 링크를 줘요.
//  · 유효시간: 기본 60초. 관리자 > 보안 > 다운로드 링크 유효시간(downloadConfig/ttlSec, 10~600초)으로 바꿔요. 링크는 발급 시점부터 세고, 받기 시작한 뒤에는 끊기지 않아요.
//  · 존재 확인: 링크를 주기 전에 파일이 실제로 있는지 확인해서, 없으면 404(file_not_found)로 답해요. (없는 파일 링크를 내려받다 오류 화면이 나오는 일을 막아요)
//  · PALbrowser 는 서버가 "약관 동의 기록"(users/{uid}/downloadConsent/pal_browser)이 있는지도 확인해요. (화면의 버튼 상태는 안내일 뿐, 실제 차단은 여기서 해요)
//  · 요청 가능한 파일은 아래 FILE_MAP 에 있는 것만이에요.
// 필요한 환경변수: FIREBASE_PROJECT_ID · FIREBASE_CLIENT_EMAIL · FIREBASE_PRIVATE_KEY · FIREBASE_STORAGE_BUCKET
const base = require('./admin-accounts-core.js');
const { signV4Url } = require('./gcs-sign.js');

const FILE_MAP = {
  'auxiliary_server.exe': 'releases/auxiliary_server.exe',
  'auxiliary_server.apk': 'releases/auxiliary_server.apk',
  'pal_main.exe': 'releases/pal_main.exe',
  'pal_main.apk': 'releases/pal_main.apk',
  'PALbrowserSetup.exe': 'releases/PALbrowserSetup.exe',
  'PALbrowserSetup.apk': 'releases/PALbrowserSetup.apk',
  'PALbrowser-update.zip': 'releases/PALbrowser-update.zip',   // 앱·런처가 자동 업데이트/복구에 쓰는 패키지 (서명된 목록의 해시와 맞아야 쓰여요)
  // PAL 앱(학부모 · 출결): GitHub Actions(pal-parents-app · pal-attend-app · pal-desktop-app)가 main 에서 빌드해 올려요. 로그인 없이 받지만 앱 이용 약관 버전(consent)을 같이 보내야 해요.
  'PAL-parents.apk': 'releases/apps/PAL-parents.apk',
  'PAL-attend.apk': 'releases/apps/PAL-attend.apk',
  'PAL-parents-setup.exe': 'releases/apps/PAL-parents-setup.exe',
  'PAL-attend-setup.exe': 'releases/apps/PAL-attend-setup.exe',
  'PAL-place.apk': 'releases/apps/PAL-place.apk',            // PAL플레이스 (pal-place-app · pal-desktop-app)
  'PAL-place-setup.exe': 'releases/apps/PAL-place-setup.exe',
  'PALDriveSetup.exe': 'releases/apps/PALDriveSetup.exe',      // PAL Drive 데스크톱 (pal-drive-desktop). 로그인한 사람만
};
const PUBLIC_APPS = new Set(['PAL-parents.apk', 'PAL-attend.apk', 'PAL-parents-setup.exe', 'PAL-attend-setup.exe', 'PAL-place.apk', 'PAL-place-setup.exe']);
const APP_TERMS_VERSION = '2026-12-15'; // palattend/js/install.js 의 Lab.TERMS_VERSION 과 같이 올려요
// 약관 동의가 필요한 파일 → 상품 이름, 그리고 지금 유효한 약관 버전(약관이 바뀌면 올려서 다시 동의받아요)
const NEEDS_CONSENT = { 'PALbrowserSetup.exe': 'pal_browser', 'PALbrowserSetup.apk': 'pal_browser', 'PALbrowser-update.zip': 'pal_browser' };
const CONSENT_VERSION = { pal_browser: '2026-12-22' };
const PRODUCTS = { pal_browser: ['PALbrowserSetup.exe', 'PALbrowserSetup.apk', 'PALbrowser-update.zip'], pal_apps: Array.from(PUBLIC_APPS), paldrive: ['PALDriveSetup.exe'] };
const DEFAULT_TTL = 60, MIN_TTL = 10, MAX_TTL = 600;

class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }

async function ttlSeconds(db) {
  try { const v = Number((await db.ref('downloadConfig/ttlSec').get()).val()); if (Number.isFinite(v) && v > 0) return Math.min(MAX_TTL, Math.max(MIN_TTL, Math.floor(v))); } catch (e) {}
  return DEFAULT_TTL;
}

function createHandler(getAdmin, getEnv, now, deps) {
  const envOf = getEnv || (() => process.env);
  const clock = now || (() => Date.now());
  const d = deps || {};
  const subtle = () => d.subtle || (globalThis.crypto && globalThis.crypto.subtle);
  const doFetch = (...a) => (d.fetch || fetch)(...a);
  const statusCache = { at: 0, val: null };

  async function sign(env, key, ttl) {
    return signV4Url({ subtle: subtle(), bucket: env.FIREBASE_STORAGE_BUCKET, clientEmail: env.FIREBASE_CLIENT_EMAIL, privateKey: env.FIREBASE_PRIVATE_KEY, objectPath: FILE_MAP[key], expiresSeconds: ttl, filename: key, nowMs: clock() });
  }
  // 파일이 있는지(그리고 크기) 확인: 서명 링크로 첫 1바이트만 받아 봐요
  async function probe(env, key, ttl) {
    const url = await sign(env, key, Math.max(ttl, 30));
    const r = await doFetch(url, { headers: { Range: 'bytes=0-0' } });
    if (r.status === 404) return { exists: false };
    if (r.status === 200 || r.status === 206) {
      const m = /\/(\d+)$/.exec(r.headers.get('content-range') || ''); const len = Number(r.headers.get('content-length') || 0);
      try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) {}
      return { exists: true, size: m ? Number(m[1]) : len || 0 };
    }
    throw new HttpError(500, 'storage_error', 'probe_' + r.status);
  }

  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (s, b) => res.status(s).json(b);
    // PAL 앱 받기는 학부모 앱(웹 · 앱 안)에서도 불러서 CORS 를 열어 둬요
    if (req.query && (req.query.status === 'pal_apps' || PUBLIC_APPS.has(String(req.query.file || '')))) { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS'); }
    try {
      if (req.method === 'OPTIONS') return send(200, { ok: true });
      if (req.method !== 'GET') throw new HttpError(405, 'method_not_allowed');
      const env = envOf();
      const q = req.query || {};
      const missing = base.missingEnv(env);
      if (missing.length || !env.FIREBASE_STORAGE_BUCKET) return send(500, { error: 'server_misconfigured' });
      const admin = getAdmin(env), db = admin.database();

      // ---- 준비 상태 (로그인 없이) ----
      if (q.status) {
        const list = PRODUCTS[String(q.status)];
        if (!list) throw new HttpError(400, 'invalid_product');
        const t = clock();
        if (statusCache.val && statusCache.key === q.status && t - statusCache.at < 15000) return send(200, statusCache.val);
        const ttl = await ttlSeconds(db), files = {};
        for (const k of list) { try { const p = await probe(env, k, ttl); files[k] = p.exists ? { ready: true, size: p.size } : { ready: false }; } catch (e) { files[k] = { ready: false, error: true }; } }
        const out = { ok: true, ttlSec: ttl, files };
        statusCache.at = t; statusCache.key = q.status; statusCache.val = out;
        return send(200, out);
      }

      // ---- 링크 발급 ----
      const fileKey = String(q.file || '');
      if (!FILE_MAP[fileKey]) throw new HttpError(400, 'invalid_file');
      if (PUBLIC_APPS.has(fileKey)) { // PAL 앱: 로그인 없이, 앱 이용 약관 동의 버전이 맞을 때만
        if (String(q.consent || '') !== APP_TERMS_VERSION) throw new HttpError(403, 'consent_required', '앱 이용 약관에 동의해야 내려받을 수 있어요.');
        const ttl0 = await ttlSeconds(db); const p0 = await probe(env, fileKey, ttl0);
        if (!p0.exists) throw new HttpError(404, 'file_not_found', '아직 파일을 준비하고 있어요.');
        return send(200, { ok: true, url: await sign(env, fileKey, ttl0), file: fileKey, ttl: ttl0, expiresAt: clock() + ttl0 * 1000, size: p0.size });
      }
      const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
      if (!m) throw new HttpError(401, 'missing_token');
      let caller; try { caller = await admin.auth().verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
      const product = NEEDS_CONSENT[fileKey];
      if (product) {
        const rec = (await db.ref(`users/${caller.uid}/downloadConsent/${product}`).get()).val();
        if (!rec || rec.v !== CONSENT_VERSION[product]) throw new HttpError(403, 'consent_required', '약관에 동의해야 내려받을 수 있어요.');
      }
      const ttl = await ttlSeconds(db);
      const p = await probe(env, fileKey, ttl);
      if (!p.exists) throw new HttpError(404, 'file_not_found', '아직 파일을 준비하고 있어요.');
      const url = await sign(env, fileKey, ttl); // 존재 확인 직후 새로 서명 → 유효시간은 "지금부터"
      send(200, { ok: true, url, file: fileKey, ttl, expiresAt: clock() + ttl * 1000, size: p.size });
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      console.error('download error:', err && err.code, err && err.message);
      send(500, { error: 'storage_error' });
    }
  };
}

module.exports = { createHandler, FILE_MAP, CONSENT_VERSION, DEFAULT_TTL, APP_TERMS_VERSION };

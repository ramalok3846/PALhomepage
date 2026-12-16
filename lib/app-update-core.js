// PAL 윈도우 앱(EXE) 자동 업데이트 서버 — electron-updater 의 generic 방식  (Vercel Node 함수 · Cloudflare Worker 공용)
//   GET /api/app-update/<parent|attend|place>/latest.yml        → 최신 버전 정보(YAML)
//   GET /api/app-update/<parent|attend|place>/latest-android.json → 안드로이드 앱의 최신 버전 정보 (앱이 직접 확인해요)
//   GET /api/app-update/<parent|attend|place>/<설치 파일>.exe | .apk   → 설치 파일 (잠깐 유효한 저장소 링크로 이동 302)
//   GET /api/app-update/<parent|attend|place>/<설치 파일>.exe.blockmap → 변경분만 받기용 (없으면 앱이 전체를 받아요)
// 파일은 GitHub Actions(pal-desktop-app)가 main 에서 빌드해 Firebase Storage releases/apps/update/<종류>/ 에 올려요.
// 이미 앱을 설치한 사람(약관에 동의하고 받은 사람)만 쓰는 주소라 로그인은 없어요. 올릴 수 있는 파일 이름은 아래 FILE_RE 만 받아요.
// 필요한 환경변수: FIREBASE_PROJECT_ID · FIREBASE_CLIENT_EMAIL · FIREBASE_PRIVATE_KEY · FIREBASE_STORAGE_BUCKET
const base = require('./admin-accounts-core.js');
const { signV4Url } = require('./gcs-sign.js');

const APPS = new Set(['parent', 'attend', 'place']);
const FILE_RE = /^(latest\.yml|latest-android\.json|[A-Za-z0-9][A-Za-z0-9._-]{0,90}\.(exe|exe\.blockmap|apk))$/;

function createHandler(getAdmin, getEnv, now, deps) {
  const envOf = getEnv || (() => process.env);
  const clock = now || (() => Date.now());
  const d = deps || {};
  const subtle = () => d.subtle || (globalThis.crypto && globalThis.crypto.subtle);
  const doFetch = (...a) => (d.fetch || fetch)(...a);
  return async function handler(req, res) {
    const q = req.query || {};
    const app = String(q.app || ''), f = String(q.f || '');
    const text = (s, t, h) => { res.setHeader('Cache-Control', 'no-store, max-age=0'); res.setHeader('Content-Type', 'text/plain; charset=utf-8'); Object.keys(h || {}).forEach((k) => res.setHeader(k, h[k])); res.status(s).send(t); };
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return text(405, 'method_not_allowed');
      if (!APPS.has(app) || !FILE_RE.test(f)) return text(400, 'invalid_file');
      const env = envOf();
      if (base.missingEnv(env).length || !env.FIREBASE_STORAGE_BUCKET) return text(500, 'server_misconfigured');
      const sign = (ttl) => signV4Url({ subtle: subtle(), bucket: env.FIREBASE_STORAGE_BUCKET, clientEmail: env.FIREBASE_CLIENT_EMAIL, privateKey: env.FIREBASE_PRIVATE_KEY, objectPath: `releases/apps/update/${app}/${f}`, expiresSeconds: ttl, filename: f, nowMs: clock() });
      if (f === 'latest.yml' || f === 'latest-android.json') { // 작은 파일이라 서버가 읽어서 그대로 돌려줘요
        const r = await doFetch(await sign(60));
        if (r.status === 404) return text(404, 'not_found');
        if (!r.ok) return text(502, 'storage_error');
        return text(200, await r.text(), { 'Content-Type': f.endsWith('.json') ? 'application/json; charset=utf-8' : 'text/yaml; charset=utf-8' });
      }
      const url = await sign(300); // 설치 파일은 크니까 저장소가 직접 내려주게 이동시켜요
      return text(302, '', { Location: url });
    } catch (err) {
      console.error('app-update error:', err && err.message);
      return text(500, 'server_error');
    }
  };
}
module.exports = { createHandler, FILE_RE };

// Cloudflare Worker 에서 서버 기능 API(/api/admin-accounts · /api/billing · /api/account · /api/avatar · /api/sso-exchange · /api/academy-ai · /api/pal-parents · /api/edubook-ai)를 처리해요.
// Vercel 함수와 "똑같은 핵심 로직"(lib/*-core.js)을 쓰고, firebase-admin 대신 REST 어댑터(lib/firebase-rest.js)로 Firebase 를 호출해요.
import accountsCore from './admin-accounts-core.js';
import billingCore from './billing-core.js';
import accountCore from './account-core.js';
import downloadCore from './download-core.js';
import appApiCore from './app-api-core.js';
import ssoCore from './sso-exchange-core.js';
import accountIdCore from './account-id-dispatch.js';
import railNewsCore from './rail-news-core.js';
import academyAiCore from './academy-ai-core.js';
import palParentsCore from './pal-parents-core.js';
import palAttendCore from './pal-attend-core.js';
import appUpdateCore from './app-update-core.js';
import edubookAiCore from './edubook-ai-core.js';
import mailCore from './mail-core.js';
import palmailCore from './palmail-core.js';
import paldriveCore from './paldrive-core.js';
import rest from './firebase-rest.js';

const HANDLERS = {
  '/api/admin-accounts': mailCore.withMail(accountsCore.createHandler),
  '/api/billing': billingCore.createHandler,
  '/api/account': accountIdCore.createHandler, // 회원 탈퇴 + 아이디(action 이 id_ 로 시작)
  '/api/avatar': accountCore.createAvatarHandler,
  '/api/download': appApiCore.createHandler,   // GET: 다운로드 링크 · POST: PALbrowser 앱 API
  '/api/sso-exchange': ssoCore.createHandler,
  '/api/rail-news': railNewsCore.createHandler,
  '/api/academy-ai': academyAiCore.createHandler,
  '/api/pal-parents': palParentsCore.createHandler,
  '/api/pal-attend': palAttendCore.createHandler,
  '/api/edubook-ai': edubookAiCore.createHandler,
  '/api/palmail': palmailCore.createHandler,
  '/api/paldrive': paldriveCore.createHandler,
};
const adminCache = new Map();
function getAdmin(env, fetchImpl) {
  const key = [env.FIREBASE_PROJECT_ID, env.FIREBASE_CLIENT_EMAIL, env.FIREBASE_DATABASE_URL].join('|');
  if (!adminCache.has(key)) adminCache.set(key, rest.createRestAdmin(env, fetchImpl));
  return adminCache.get(key);
}

export async function handleApi(request, env, pathname, fetchImpl) {
  let make = HANDLERS[pathname]; let pathQuery = null;
  const um = /^\/api\/app-update\/(parent|attend|place)\/([A-Za-z0-9._-]+)$/.exec(pathname); // 자동 업데이트: 주소 안의 종류 · 파일 이름을 query 로 바꿔요 (Vercel 의 [app]/[f] 와 같은 모양)
  if (!make && um) { make = appUpdateCore.createHandler; pathQuery = { app: um[1], f: um[2] }; }
  if (!make && pathname.startsWith('/api/app-update/')) return new Response('invalid_file', { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  if (!make) return null;
  const handler = make(() => getAdmin(env, fetchImpl), () => env, undefined, fetchImpl ? { fetch: fetchImpl } : undefined);
  const headers = {}, query = {};
  try { new URL(request.url).searchParams.forEach((v, k) => { query[k] = v; }); } catch (e) {}
  if (pathQuery) Object.assign(query, pathQuery);
  request.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  let body = {};
  if (request.method === 'POST' && headers['content-type'] === 'application/octet-stream') body = new Uint8Array(await request.arrayBuffer()); // PAL Mail: 외부에서 온 메일 원문
  else if (request.method === 'POST') { try { body = await request.json(); } catch (e) { body = {}; } }
  return new Promise((resolve) => {
    const res = {
      _h: {}, _c: 200,
      setHeader(k, v) { this._h[k] = v; },
      status(c) { this._c = c; return this; },
      json(b) { resolve(new Response(JSON.stringify(b), { status: this._c, headers: { 'content-type': 'application/json; charset=utf-8', ...this._h } })); },
      send(b) { resolve(new Response(b, { status: this._c, headers: { ...this._h } })); },
    };
    Promise.resolve(handler({ method: request.method, headers, body, query }, res)).catch(() => resolve(new Response('{"error":"server_error"}', { status: 500, headers: { 'content-type': 'application/json' } })));
  });
}

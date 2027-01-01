// PAL Drive 를 진짜 Firebase 없이 돌려 보는 개발 서버: 화면 + 진짜 서버 코드(lib/paldrive-core.js) + 가짜 DB · 저장소 · 로그인
//   node scripts/paldrive-dev.mjs [포트=8770]      → http://localhost:8770/paldrive/?as=me   (?as=admin 이면 관리자)
//   데스크톱 앱 시험도 이 서버로 해요 (apps/pal-drive-desktop/tests/sync.mjs). 배포에는 쓰이지 않아요.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { generateKeyPairSync, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { fakeDb } from './palmail-fake-db.mjs';
const require = createRequire(import.meta.url);
const drive = require('../lib/paldrive-core.js'), link = require('../lib/pal-browser-core.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), GCS = 'https://storage.googleapis.com';
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', json: 'application/json' };
const PAGES = { '/paldrive/': 'index', '/paldrive': 'index', '/paldrive/link': 'link', '/paldrive/desktop': 'desktop', '/paldrive/share': 'share', '/paldrive/admin': 'admin' };

export async function start(port = 8770) {
  const db = fakeDb(), files = new Map(), stat = { puts: 0, lists: 0 };
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const env = { FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: 'svc@p.iam.gserviceaccount.com', FIREBASE_PRIVATE_KEY: privateKey, FIREBASE_STORAGE_BUCKET: 'b', FIREBASE_DATABASE_URL: 'http://fake' };
  const user = (u) => ({ uid: u, email: u + '@example.com', email_verified: true, auth_time: Math.floor(Date.now() / 1000), displayName: u });
  const admin = () => ({ database: () => db, auth: () => ({ verifyIdToken: async (t) => { if (!/^[a-z]+$/.test(t)) throw new Error('bad'); return user(t); }, getUser: async (u) => user(u), getUserByEmail: async (e) => user(e.split('@')[0]), createCustomToken: async (u) => 'custom-' + u }) });
  await db.ref('admins/admin').set(true);
  await db.ref('usernames').set({ alice: 'alice', me: 'me' }); await db.ref('users/me/username').set('me'); await db.ref('users/alice/username').set('alice');
  let gen = 1;
  const store = (method, key, range) => {
    if (method === 'DELETE') return { status: files.delete(key) ? 204 : 404 };
    const f = files.get(key); if (!f) return { status: 404 };
    return { status: 200, body: method === 'HEAD' ? null : range ? f.body.subarray(0, 1024) : f.body, headers: { 'content-length': String(range ? Math.min(1024, f.body.length) : f.body.length), 'x-goog-generation': f.gen, 'x-goog-hash': 'md5=' + createHash('md5').update(f.body).digest('base64') } };
  };
  const doFetch = async (url, o) => { const r = store(o.method, new URL(url).pathname, o.headers && o.headers.range); return new Response(r.body ?? null, { status: r.status, headers: r.headers }); };
  const api = { '/api/paldrive': drive.createHandler(admin, () => env, undefined, { fetch: doFetch }), '/api/download': link.createHandler(admin, () => env) };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost:' + port), p = decodeURIComponent(url.pathname);
    const json = (s, b) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(b).replaceAll(GCS, `http://localhost:${port}/_gcs`)); };
    const chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks);
    if (api[p]) {
      let b = {}; try { b = JSON.parse(body); } catch (e) { /* 빈 요청 */ } if (b.action === 'list') stat.lists++;
      const r = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(x) { json(this.code, x); } };
      return api[p]({ method: req.method, headers: req.headers, body: b, query: Object.fromEntries(url.searchParams) }, r);
    }
    if (p.startsWith('/_gcs/')) {
      const key = p.slice(5);
      if (req.method === 'PUT') { stat.puts++; files.set(key, { body, gen: String(++gen) }); res.writeHead(200); return res.end(); }
      const r = store(req.method, key); const t = url.searchParams.get('response-content-type');
      res.writeHead(r.status, { ...r.headers, ...(t ? { 'content-type': t } : {}), 'content-disposition': url.searchParams.get('response-content-disposition') || 'inline' }); return res.end(r.body);
    }
    if (p === '/v1/accounts:signInWithCustomToken') { const u = JSON.parse(body).token.replace('custom-', ''); return json(200, { idToken: u, refreshToken: 'refresh-' + u, expiresIn: '3600' }); }
    if (p === '/v1/token') { const u = (new URLSearchParams(body.toString()).get('refresh_token') || '').replace('refresh-', ''); return json(200, { id_token: u, refresh_token: 'refresh-' + u, expires_in: '3600', user_id: u }); }
    if (/^\/js\/(pal-sso|view-guard|pal-shield|pal-analytics|pal-move)\.js$/.test(p)) { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end('window.PalSSO={onChange:f=>f(window.palAuth&&window.palAuth.currentUser()),getIdToken:()=>window.palAuth.getIdToken(),login(){},logout(){}};'); }
    if (p === '/js/firebase-init.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(`const u=new URLSearchParams(location.search).get('as')||sessionStorage.as||'me';sessionStorage.as=u;const me={uid:u,email:u+'@example.com',displayName:u};window.palAuth={currentUser:()=>me,getIdToken:async()=>u,onAuthStateChanged:f=>f(me),sendEmailLink:async()=>{}};dispatchEvent(new Event('pal-firebase-ready'));`); }
    const f = path.join(root, PAGES[p] ? `paldrive/${PAGES[p]}.html` : p);
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
  });
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  return { db, files, stat, port, close: () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); }) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await start(Number(process.argv[2]) || 8770); console.log(`http://localhost:${s.port}/paldrive/?as=me`); }

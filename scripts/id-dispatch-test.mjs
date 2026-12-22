// /api/account 하나로 회원 탈퇴와 아이디를 함께 처리하는지 확인해요 (Vercel 무료 플랜 함수 12개 제한 때문에 합쳤어요).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const d = require('../lib/account-id-dispatch.js');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
const store = {}; const admin = { auth: () => ({ verifyIdToken: async () => ({ uid: 'U1' }) }), database: () => ({ ref: (p) => ({ get: async () => ({ val: () => (store[p] === undefined ? null : store[p]) }), set: async (v) => { store[p] = v; }, remove: async () => { delete store[p]; }, transaction: async (fn) => { const n = fn(store[p] === undefined ? null : store[p]); if (n === undefined) return { committed: false }; store[p] = n; return { committed: true }; } }) }) };
const env = { FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: 'e@p', FIREBASE_PRIVATE_KEY: 'k' };
const h = d.createHandler(() => admin, () => env);
const call = async (body, token) => { let out; await h({ method: 'POST', headers: token ? { authorization: 'Bearer ' + token } : {}, body }, { setHeader() {}, status(c) { this.c = c; return this; }, json(b) { out = { s: this.c, b }; } }); return out; };
let r = await call({ action: 'id_check', id: 'hello_1' }); ok(r.s === 200 && r.b.available, 'id_check 는 아이디 기능으로');
r = await call({ action: 'id_set', id: 'hello_1' }, 'T'); ok(r.s === 200 && store['usernames/hello_1'] === 'U1', 'id_set 으로 아이디 만들기');
r = await call({ action: 'delete', confirm: '탈퇴' }, 'T'); ok(r.b && r.b.error === 'user_not_found', '그 밖의 action 은 회원 탈퇴 기능이 처리 (회원 탈퇴 쪽 오류가 나와요)');
// 진짜 Node 요청 객체(Vercel 과 같음)로도 로그인 토큰이 전달되는지 — headers 는 { ...req } 로 복사되지 않아요
const http = await import('node:http');
const srv = http.createServer((q, s) => { let b = ''; q.on('data', (c) => { b += c; }).on('end', () => { q.body = JSON.parse(b); s.status = (c) => { s.statusCode = c; return s; }; s.json = (j) => s.end(JSON.stringify(j)); h(q, s); }); });
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const real = await (await fetch(`http://127.0.0.1:${srv.address().port}/api/account`, { method: 'POST', headers: { authorization: 'Bearer T' }, body: JSON.stringify({ action: 'id_set', id: 'real_req' }) })).json(); srv.close();
ok(real.ok && real.id === 'real_req', '실제 요청에서도 로그인 토큰이 전달돼요 ' + JSON.stringify(real));
console.log(fail ? fail + '건 실패' : '아이디 합치기 테스트 모두 통과'); process.exit(fail ? 1 : 0);

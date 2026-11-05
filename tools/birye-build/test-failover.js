#!/usr/bin/env node
// 원본 우선 / 장애 시 자체 백엔드 전환 로직 테스트.  node tools/birye-build/test-failover.js
const assert = require('assert');
const { createHandler } = require('../../api/_birye/handler.js');

function mkRes() {
  const o = { status: 200, headers: {}, body: null };
  const res = { setHeader(k, v) { o.headers[k.toLowerCase()] = v; }, getHeader(k) { return o.headers[k.toLowerCase()]; }, status(c) { o.status = c; return res; }, json(b) { o.body = b; return res; }, send(b) { o.body = Buffer.isBuffer(b) ? b.toString() : b; return res; } };
  return { o, res };
}
const hdrs = (obj, cookies = []) => ({ get: (k) => obj[k.toLowerCase()] || null, forEach: (fn) => Object.entries(obj).forEach(([k, v]) => fn(v, k)), getSetCookie: () => cookies });
const origin = (status, ct, body, cookies) => async () => ({ status, headers: hdrs({ 'content-type': ct }, cookies), arrayBuffer: async () => Buffer.from(body) });
let calls = 0, t = 1000, n = 0;
const ok = (m) => console.log('  ✓', m, ++n);

async function run(fetchImpl, env = {}, state = { downUntil: 0 }, path = '/api/birye/teacher-entry', method = 'GET', body) {
  const h = createHandler({ env: { BIRYE_STORE: 'memory', ...env }, fetch: async (...a) => { calls++; return fetchImpl(...a); }, now: () => t, state });
  const { o, res } = mkRes();
  await h({ method, url: path, headers: { cookie: 'a=b', authorization: 'Bearer secret', 'content-type': 'application/json' }, body }, res);
  return o;
}

(async () => {
  // 1) 원본 정상 → 원본 응답 그대로 (자체 백엔드 호출 안 함)
  let o = await run(origin(200, 'application/json', '{"allowed":false}', ['sid=1; Domain=x.dev; Path=/api/student; HttpOnly']));
  assert.strictEqual(o.headers['x-birye-backend'], 'origin'); assert.strictEqual(o.body, '{"allowed":false}');
  assert.deepStrictEqual(o.headers['set-cookie'], ['sid=1; Path=/api/birye/student; HttpOnly']); ok('origin first + cookie Domain/Path rewritten');

  // 2) 원본의 JSON 오류(401, D1 한도 등)는 그대로 전달 — 자체 백엔드로 넘기지 않음
  for (const [st, b] of [[401, '{"error":"x"}'], [500, '{"code":"D1_READ_LIMIT","error":"한도"}'], [429, '{"error":"slow"}']]) {
    o = await run(origin(st, 'application/json', b)); assert.strictEqual(o.headers['x-birye-backend'], 'origin'); assert.strictEqual(o.status, st);
  }
  ok('origin JSON errors passed through (no failover)');

  // 3) 요청 전달 확인: Authorization 은 원본으로 보내지 않고 Origin 을 원본으로 맞춤
  let seen; await run(async (url, init) => { seen = { url, init }; return origin(200, 'application/json', '{}')(); }, { BIRYE_ORIGIN: 'https://o.example' }, { downUntil: 0 }, '/api/birye/ranking?classId=Z', 'POST', { a: 1 });
  assert.strictEqual(seen.url, 'https://o.example/api/ranking?classId=Z'); assert.strictEqual(seen.init.headers.authorization, undefined);
  assert.strictEqual(seen.init.headers.origin, 'https://o.example'); assert.strictEqual(seen.init.headers.cookie, 'a=b'); assert.strictEqual(seen.init.body, '{"a":1}'); ok('request forwarded (no Authorization, Origin rewritten, body kept)');

  // 4) 원본 장애(연결 실패) → 자체 백엔드, 이후 failover 시간 동안은 원본을 다시 안 부름
  const st = { downUntil: 0 }; calls = 0;
  o = await run(async () => { throw new Error('ECONNREFUSED'); }, {}, st);
  assert.strictEqual(o.headers['x-birye-backend'], 'firebase'); assert.deepStrictEqual(o.body, { allowed: false }); assert.strictEqual(calls, 1); ok('origin unreachable -> firebase fallback');
  o = await run(async () => { throw new Error('should not be called'); }, {}, st); assert.strictEqual(calls, 1); assert.strictEqual(o.headers['x-birye-backend'], 'firebase'); ok('circuit open: origin not probed during failover window');
  t += 31000; o = await run(origin(200, 'application/json', '{"allowed":true}'), {}, st); assert.strictEqual(o.headers['x-birye-backend'], 'origin'); assert.strictEqual(st.downUntil, 0); ok('origin recovered -> origin again');

  // 5) Cloudflare 오류 페이지(520~530 / HTML 5xx) = 장애
  for (const [s2, ct] of [[530, 'text/html'], [502, 'text/html'], [500, 'text/html; charset=utf-8'], [503, 'text/plain']]) {
    o = await run(origin(s2, ct, 'error code: 1101'), {}, { downUntil: 0 }); assert.strictEqual(o.headers['x-birye-backend'], 'firebase', s2 + ' ' + ct);
  }
  ok('Cloudflare/HTML 5xx treated as outage');

  // 6) 시간 초과
  o = await run((url, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })))), { BIRYE_ORIGIN_TIMEOUT_MS: '1000' }, { downUntil: 0 });
  assert.strictEqual(o.headers['x-birye-backend'], 'firebase'); ok('timeout -> firebase');

  // 7) 모드 고정
  calls = 0; o = await run(async () => { throw new Error('x'); }, { BIRYE_MODE: 'origin' }, { downUntil: 0 });
  assert.strictEqual(o.status, 502); assert.strictEqual(o.body.code, 'ORIGIN_DOWN'); ok('BIRYE_MODE=origin never uses firebase');
  calls = 0; o = await run(origin(200, 'application/json', '{}'), { BIRYE_MODE: 'firebase' }, { downUntil: 0 }); assert.strictEqual(calls, 0); assert.strictEqual(o.headers['x-birye-backend'], 'firebase'); ok('BIRYE_MODE=firebase never calls origin');

  // 8) 잘못된 경로
  o = await run(origin(200, 'application/json', '{}'), {}, { downUntil: 0 }, '/api/birye/../x'); assert.strictEqual(o.status, 404); ok('bad path rejected');
  console.log(`\nALL ${n} FAILOVER CHECKS PASSED`);
})().catch((e) => { console.error('FAILED', e.stack || e); process.exit(1); });

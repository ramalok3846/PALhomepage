// Vercel 미들웨어 시뮬레이션: 요청마다 "어떤 파일을 가져오는지/어디로 이동하는지/그대로 통과하는지"를 확인해요.
// (루트 홈페이지 404 같은 문제가 다시 생기지 않게, 페이지가 미들웨어에서 직접 파일을 가져오는지 검사해요)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = path.join(os.tmpdir(), `pal-mw-${process.pid}.mjs`);
fs.writeFileSync(tmp, fs.readFileSync(path.join(root, 'middleware.js'), 'utf8'));
const mw = (await import(pathToFileURL(tmp).href)).default;
fs.rmSync(tmp, { force: true });
let fail = 0, fetched = [];
globalThis.fetch = async (u) => {
  const uu = new URL(u);
  // 관리자 '주소 이동' 목록(RTDB)은 가짜로 응답 (페이지 요청 기록에는 넣지 않아요)
  if (uu.hostname.endsWith('firebasedatabase.app')) return new Response(JSON.stringify([{ from: '/old-link', to: '/pal_browser', code: 301 }, { from: '/off-link', to: '/pal_browser', enabled: false }]), { status: 200 });
  fetched.push(uu.pathname); return new Response('page', { status: 200 });
};
const run = async (host, p, env) => {
  fetched = []; process.env.VERCEL_ENV = env || 'production';
  const r = await mw(new Request('https://' + host + p, { headers: { host } }));
  return { r, fetched: [...fetched] };
};
const t = async (host, p, exp, msg, env) => {
  const { r, fetched: f } = await run(host, p, env);
  let got;
  if (r === undefined) got = 'pass'; else if (f.length) got = 'fetch ' + f[0]; else got = (r.status >= 300 && r.status < 400 ? 'redirect ' + new URL(r.headers.get('location')).pathname + ' ' + r.status : 'response ' + r.status);
  const okk = got === exp;
  if (!okk) { fail++; console.log(`FAIL ${host}${p} → ${got} (기대 ${exp}) — ${msg}`); } else console.log(`PASS ${host}${p} → ${got} — ${msg}`);
};
for (const h of ['www.ramalok.kr', 'ramalok.kr', 'palhomepage.vercel.app']) {
  await t(h, '/', 'fetch /site/index.html', '루트 홈페이지는 site/index.html 을 가져와요 (404 방지)');
  await t(h, '/terms', 'fetch /site/terms.html', '이용약관');
  { const rc = await run(h, '/_pal/route-check?path=/doraksil/'); const j = rc.r && (await rc.r.json()); const okk = j && j.ok === true && j.status === 200; if (!okk) { fail++; console.log('FAIL route-check', JSON.stringify(j)); } else console.log('PASS 접속 확인 API'); }
  { const rc = await run(h, '/_pal/route-check?path=/../etc'); if (!rc.r || rc.r.status !== 400) { fail++; console.log('FAIL route-check 잘못된 주소는 400'); } else console.log('PASS 접속 확인 API: 잘못된 주소 거절'); }
  await t(h, '/old-link', 'redirect /pal_browser 301', '관리자 주소 이동(없는 주소일 때)');
  await t(h, '/off-link', 'redirect /404 302', '꺼 둔 주소 이동은 무시');
  await t(h, '/login', 'fetch /site/login.html', '로그인');
  await t(h, '/pal_monitor', 'fetch /pal_monitor/index.html', 'PAL모니터');
  await t(h, '/pal_monitor/guide', 'fetch /pal_monitor/guide.html', '사용설명서');
  await t(h, '/css/home.css', 'pass', '에셋 통과');
  await t(h, '/doraksil/', 'pass', '도락실 통과');
  await t(h, '/poland-quiz', 'redirect /poland-quiz/ 308', '슬래시 맞춤');
  await t(h, '/download', 'redirect /pal_monitor 308', '옛 주소');
  await t(h, '/admin', 'redirect /404 302', '일반 도메인 /admin 닫힘');
  await t(h, '/nope', 'redirect /404 302', '없는 주소');
}
for (const h of ['admin.ramalok.kr', 'adminpalhomepage.vercel.app']) {
  await t(h, '/', 'fetch /admin/index.html', '관리자 도메인 루트');
  await t(h, '/terms', 'redirect /terms 302', '일반 페이지는 일반 도메인으로');
  await t(h, '/js/admin-home.js', 'pass', '관리자 에셋');
}
await t('palhomepage-git-x-ramalok3846s-projects.vercel.app', '/admin', 'fetch /admin/index.html', '미리보기 주소에서 /admin 확인', 'preview');
// 빨드 AI 프록시: BBALD_PROXY_SECRET 이 없으면 vercel.json 리라이트에 맡기고(pass), 있으면 비밀 헤더를 붙여 원본으로 보내요.
{
  const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL ' + msg); } else console.log('PASS ' + msg); };
  const call = async (p, headers) => { process.env.VERCEL_ENV = 'production'; return mw(new Request('https://www.ramalok.kr' + p, { headers: { host: 'www.ramalok.kr', ...(headers || {}) } })); };
  delete process.env.BBALD_PROXY_SECRET;
  ok((await call('/bbald_ai/api/chat?q=1')) === undefined, '비밀값 없음 → 기존 리라이트에 맡겨요(pass)');
  process.env.BBALD_PROXY_SECRET = 'test-secret-value';
  const res = await call('/bbald_ai/api/chat?q=1', { 'x-bbald-proxy': 'spoofed', 'x-real-ip': '1.2.3.4', 'user-agent': 'ua-test' });
  ok(res && res.headers.get('x-middleware-rewrite') === 'https://bbald-origin.ramalok.kr/api/chat?q=1', '비밀값 있음 → 원본 주소로 리라이트(경로·쿼리 유지)');
  ok(res && res.headers.get('x-middleware-request-x-bbald-proxy') === 'test-secret-value', '요청이 보낸 가짜 x-bbald-proxy 는 덮어써요');
  ok(res && res.headers.get('x-middleware-request-x-bbald-client-ip') === '1.2.3.4', '방문자 IP 전달');
  ok(res && /(^|,)user-agent(,|$)/.test(res.headers.get('x-middleware-override-headers')) && !/(^|,)host(,|$)/.test(res.headers.get('x-middleware-override-headers')), '다른 헤더는 유지하고 host 는 빼요');
  ok((await call('/bbald_ai/')).headers.get('x-middleware-rewrite') === 'https://bbald-origin.ramalok.kr/', '/bbald_ai/ 루트');
  delete process.env.BBALD_PROXY_SECRET;
}
// 빨드 AI 화면(HTML 문서 요청)에는 광고 스크립트가 끼워져요. API 요청에는 끼우지 않아요.
{
  const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL ' + msg); } else console.log('PASS ' + msg); };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('<html><head><title>x</title></head><body>hi</body></html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  process.env.VERCEL_ENV = 'production';
  const doc = await mw(new Request('https://www.ramalok.kr/bbald_ai/', { headers: { host: 'www.ramalok.kr', accept: 'text/html' } }));
  ok(doc && (await doc.text()).includes('<script src="/js/pal-ads.js" defer></script></head>'), '빨드 AI 화면 HTML 에 광고 스크립트 삽입');
  const api = await mw(new Request('https://www.ramalok.kr/bbald_ai/api/chat', { headers: { host: 'www.ramalok.kr', accept: 'application/json' } }));
  ok(api === undefined, 'API 요청에는 끼우지 않아요');
  globalThis.fetch = realFetch;
}
console.log(fail ? `\n${fail}건 실패` : '\nVercel 미들웨어 시뮬레이션 모두 통과'); process.exit(fail ? 1 : 0);

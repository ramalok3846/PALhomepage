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
globalThis.fetch = async (u) => { fetched.push(new URL(u).pathname); return new Response('page', { status: 200 }); };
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
  await t(h, '/login', 'fetch /site/login.html', '로그인');
  await t(h, '/temp', 'fetch /ops/temp.html', '/temp');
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
console.log(fail ? `\n${fail}건 실패` : '\nVercel 미들웨어 시뮬레이션 모두 통과'); process.exit(fail ? 1 : 0);

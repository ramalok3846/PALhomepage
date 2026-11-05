// Cloudflare Worker 시뮬레이션 테스트: wrangler 없이 worker/index.js 를 불러와서, 가짜 ASSETS(정적 파일)로 주요 주소가 맞게 응답하는지 확인해요.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = path.join(os.tmpdir(), `pal-worker-${process.pid}.mjs`);
fs.writeFileSync(tmp, fs.readFileSync(path.join(root, 'worker/index.js'), 'utf8'));
const worker = (await import(pathToFileURL(tmp).href)).default;
fs.rmSync(tmp, { force: true });

// html_handling = "none" 과 같은 동작: 정확한 파일만 응답(디렉터리·확장자 생략 없음)
const ASSETS = { async fetch(req) {
  const u = new URL(req.url); const f = path.join(root, decodeURIComponent(u.pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('asset not found', { status: 404 });
  return new Response(fs.readFileSync(f), { status: 200, headers: { 'x-asset': u.pathname } });
} };
const env = { ASSETS };
let fail = 0;
const call = (host, p, init) => worker.fetch(new Request('https://' + host + p, { redirect: 'manual', ...(init || {}) }), env);
const t = async (host, p, exp, msg) => {
  const r = await call(host, p); const loc = r.headers.get('location'); const asset = r.headers.get('x-asset');
  const okk = r.status === exp.status && (exp.asset === undefined || asset === exp.asset) && (exp.loc === undefined || (loc || '').includes(exp.loc));
  if (!okk) { fail++; console.log(`FAIL ${host}${p} → ${r.status} ${asset || loc || ''} (기대 ${JSON.stringify(exp)}) — ${msg}`); } else console.log(`PASS ${host}${p} → ${r.status} ${asset || loc || ''} — ${msg}`);
};
for (const h of ['ramalok.kr', 'palhomepage.vercel.app']) {
  await t(h, '/', { status: 200, asset: '/site/index.html' }, '홈페이지');
  await t(h, '/terms', { status: 200, asset: '/site/terms.html' }, '이용약관');
  await t(h, '/pal_monitor', { status: 200, asset: '/pal_monitor/index.html' }, 'PAL모니터');
  await t(h, '/pal_monitor/guide.pdf', { status: 200, asset: '/pal_monitor/guide.pdf' }, '파일 그대로');
  await t(h, '/poland-quiz/', { status: 200, asset: '/poland-quiz/index.html' }, '폴더 index 자동 매핑');
  await t(h, '/pal-canva/editor/', { status: 200, asset: '/pal-canva/editor/index.html' }, '하위 폴더 index');
  await t(h, '/css/home.css', { status: 200, asset: '/css/home.css' }, '공용 CSS');
  await t(h, '/favicon.png', { status: 200, asset: '/favicon.png' }, '파비콘');
  await t(h, '/admin', { status: 302, loc: '/404' }, '일반 도메인 /admin 닫힘 (workers.dev 주소가 아닐 때)');
  await t(h, '/download', { status: 308, loc: '/pal_monitor' }, '옛 주소 이동');
  await t(h, '/worker/index.js', { status: 302, loc: '/404' }, '소스 파일 비공개');
  await t(h, '/config/site.json', { status: 302, loc: '/404' }, '설정 파일 비공개');
  await t(h, '/api/admin-accounts', { status: 501 }, 'API 는 아직 이식 전이면 501');
}
for (const h of ['admin.ramalok.kr', 'adminpalhomepage.vercel.app']) {
  await t(h, '/', { status: 200, asset: '/admin/index.html' }, '관리자 도메인 루트 = 관리자 화면');
  await t(h, '/terms', { status: 302, loc: '/terms' }, '일반 페이지는 일반 도메인으로');
  await t(h, '/js/admin-home.js', { status: 200, asset: '/js/admin-home.js' }, '관리자 스크립트');
}
console.log(fail ? `\n${fail}건 실패` : '\nWorker 시뮬레이션 모두 통과'); process.exit(fail ? 1 : 0);

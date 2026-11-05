// 라우터 단위 테스트: 4개 도메인의 역할과 주요 경로가 기대대로 동작하는지 확인해요. (npm run test:routes)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'config/site.json'), 'utf8'));
// middleware.js 와 worker/index.js 의 자동 생성 구간을 각각 꺼내 똑같은 결과가 나오는지도 봐요.
function loadRouter(file) {
  const src = fs.readFileSync(path.join(root, file), 'utf8');
  const a = src.indexOf('// <sync:router>'), b = src.indexOf('// </sync:router>');
  const code = src.slice(a, b) + '\n;palRoute;';
  return vm.runInNewContext(code, { URL });
}
const routers = { vercel: loadRouter('middleware.js'), worker: loadRouter('worker/index.js') };
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
const run = (r, host, p, env) => r({ url: new URL('https://' + host + p), host, env: env || { preview: false } });
const D = { general: 'ramalok.kr', general2: 'palhomepage.vercel.app', www: 'www.ramalok.kr', admin: 'admin.ramalok.kr', admin2: 'adminpalhomepage.vercel.app' };
for (const [name, r] of Object.entries(routers)) {
  const t = (host, p, exp, msg, env) => { const got = run(r, host, p, env); const okk = Object.entries(exp).every(([k, v]) => got[k] === v); ok(okk, `[${name}] ${host}${p} → ${JSON.stringify(got)} ${okk ? '' : '(기대 ' + JSON.stringify(exp) + ')'} — ${msg}`); };
  // 일반 도메인
  for (const h of [D.general, D.general2, D.www]) {
    t(h, '/', { kind: 'rewrite', path: '/site/index.html' }, '일반 도메인 루트는 홈페이지');
    t(h, '/terms', { kind: 'rewrite', path: '/site/terms.html' }, '이용약관');
    t(h, '/pal_monitor', { kind: 'rewrite', path: '/pal_monitor/index.html' }, 'PAL모니터');
    t(h, '/admin', { kind: 'notfound' }, '일반 도메인에서 /admin 은 닫힘');
    t(h, '/admin.html', { kind: 'notfound' }, '일반 도메인에서 /admin.html 도 닫힘');
    t(h, '/download', { kind: 'redirect', status: 308 }, '옛 /download 는 이동');
    t(h, '/guide', { kind: 'redirect' }, '옛 /guide 는 이동');
    t(h, '/secret.txt', { kind: 'notfound' }, '목록에 없는 파일은 404');
    t(h, '/js/home.js', { kind: 'pass' }, '공용 에셋 통과');
    t(h, '/api/billing', { kind: 'pass' }, 'API 통과');
    t(h, '/putreceipt', { kind: 'redirect' }, '프록시 슬래시 맞춤');
    t(h, '/putreceipt/main', { kind: 'redirect' }, '프록시 하위 페이지 슬래시');
    t(h, '/putreceipt/api/chat', { kind: 'proxy', name: 'putreceipt', path: '/api/chat' }, '프록시 API 는 슬래시 안 붙임');
    t(h, '/api/ai-chat', { kind: 'proxy', name: 'putreceipt' }, 'putreceipt 루트 API');
    t(h, '/bbald_ai/api/chat', { kind: 'proxy', name: 'bbald_ai', path: '/api/chat' }, '빨드 AI API');
    t(h, '/poland-quiz', { kind: 'redirect' }, '폴란드 퀴즈 슬래시');
    t(h, '/poland-quiz/', { kind: 'pass' }, '폴란드 퀴즈 통과');
    t(h, '/pal-canva/editor', { kind: 'redirect' }, 'PAL Canva 하위 슬래시');
    t(h, '/index.html', { kind: 'redirect', status: 308 }, '/index.html → /');
    t(h, '/doraksil', { kind: 'redirect' }, '도락실 슬래시');
    t(h, '/doraksil/sw.js', { kind: 'pass' }, '도락실 파일 통과');
    t(h, '/birye-sikdang/privacy', { kind: 'redirect' }, '비례식당 하위 페이지 슬래시');
    t(h, '/birye-sikdang/app/main.js', { kind: 'pass' }, '비례식당 파일 통과');
    t(h, '/api/birye/ranking', { kind: 'pass' }, '비례식당 API 통과');
  }
  // 관리자 도메인
  for (const h of [D.admin, D.admin2]) {
    t(h, '/', { kind: 'rewrite', path: '/admin/index.html', force: true }, '관리자 도메인 루트는 관리자 화면');
    t(h, '/admin', { kind: 'rewrite', path: '/admin/index.html' }, '/admin 도 관리자 화면');
    t(h, '/js/admin-home.js', { kind: 'pass' }, '관리자 에셋 통과');
    t(h, '/api/admin-accounts', { kind: 'pass' }, '관리자 API 통과');
    t(h, '/terms', { kind: 'redirect', status: 302 }, '관리자 도메인의 일반 페이지는 일반 도메인으로 이동');
    t(h, '/pal-canva/', { kind: 'redirect' }, '관리자 도메인에서 서비스 폴더도 일반으로 이동');
  }
  t(D.admin, '/terms', { to: 'https://ramalok.kr/terms' }, 'admin.ramalok.kr → ramalok.kr');
  t(D.admin2, '/support?x=1', { to: 'https://palhomepage.vercel.app/support?x=1' }, 'adminpalhomepage.vercel.app → palhomepage.vercel.app (쿼리 유지)');
  // 미리보기 배포 주소: /admin 확인용으로 열림
  t('palhomepage-git-feat-x-ramalok3846s-projects.vercel.app', '/admin', { kind: 'rewrite', path: '/admin/index.html' }, '미리보기 주소에서는 /admin 확인 가능', { preview: true });
  t('palhomepage-git-feat-x-ramalok3846s-projects.vercel.app', '/admin', { kind: 'notfound' }, '운영 환경에서는 같은 주소여도 닫힘', { preview: false });
  t('palhomepage.ramalok.workers.dev', '/admin', { kind: 'rewrite' }, 'workers.dev 주소 /admin 확인용', { preview: true });
  t('evil.example.com', '/admin', { kind: 'notfound' }, '모르는 도메인의 /admin 은 닫힘', { preview: true });
}
// 두 플랫폼의 결과가 모든 경로에서 같은지
const paths = ['/', '/login', '/admin', '/x', '/download', '/guide.pdf', '/pal_monitor/guide', '/pal_monitor/guide.pdf', '/css/home.css', '/favicon.png', '/putreceipt/', '/bbald_ai', '/temp', '/404'];
for (const h of Object.values(D)) for (const p of paths) {
  const a = JSON.stringify(run(routers.vercel, h, p)), b = JSON.stringify(run(routers.worker, h, p));
  if (a !== b) { fail++; console.log(`FAIL Vercel/Worker 결과 불일치 ${h}${p}: ${a} vs ${b}`); }
}
console.log(fail ? `\n${fail}건 실패` : '\n라우터 테스트 모두 통과'); process.exit(fail ? 1 : 0);

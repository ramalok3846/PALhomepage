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
  return vm.runInNewContext(code, { URL, URLSearchParams });
}
const routers = { vercel: loadRouter('middleware.js'), worker: loadRouter('worker/index.js') };
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
const run = (r, host, p, env) => r({ url: new URL('https://' + host + p), host, env: env || { preview: false } });
const D = { general: 'ramalok.kr', general2: 'palhomepage.vercel.app', www: 'www.ramalok.kr', admin: 'admin.ramalok.kr', admin2: 'adminpalhomepage.vercel.app' };
for (const [name, r] of Object.entries(routers)) {
  const t = (host, p, exp, msg, env) => { const got = run(r, host, p, env); const okk = Object.entries(exp).every(([k, v]) => got[k] === v); ok(okk, `[${name}] ${host}${p} → ${JSON.stringify(got)} ${okk ? '' : '(기대 ' + JSON.stringify(exp) + ')'} — ${msg}`); };
  // 서비스 전용 서브도메인
  t('drive.ramalok.kr', '/', { kind: 'rewrite', path: '/paldrive/index.html' }, '드라이브 첫 화면');
  t('drive.ramalok.kr', '/share', { kind: 'rewrite', path: '/paldrive/share.html' }, '공유 화면');
  t('drive.ramalok.kr', '/admin', { kind: 'rewrite', path: '/paldrive/admin.html' }, '드라이브 관리');
  t('drive.ramalok.kr', '/paldrive/admin', { kind: 'redirect', to: 'https://drive.ramalok.kr/admin' }, '짧은 주소로');
  t('drive.ramalok.kr', '/paldrive/js/app.js', { kind: 'pass' }, '에셋 통과');
  t('drive.ramalok.kr', '/api/paldrive', { kind: 'pass' }, 'API 통과');
  t('drive.ramalok.kr', '/login', { kind: 'redirect', to: 'https://www.ramalok.kr/login' }, '로그인은 대표 주소');
  t('drive.ramalok.kr', '/palmail/', { kind: 'redirect', to: 'https://www.ramalok.kr/palmail/' }, '다른 서비스는 대표 주소');
  t('mail.ramalok.kr', '/', { kind: 'rewrite', path: '/palmail/index.html' }, '메일 첫 화면');
  t('www.ramalok.kr', '/paldrive/', { kind: 'pass' }, 'move=false 면 기존 주소 유지');
  {
    const src = fs.readFileSync(path.join(root, name === 'vercel' ? 'middleware.js' : 'worker/index.js'), 'utf8');
    const code = src.slice(src.indexOf('// <sync:router>'), src.indexOf('// </sync:router>')).replace(/"move": false/g, '"move": true') + '\n;palRoute;';
    const on = vm.runInNewContext(code, { URL, URLSearchParams });
    const go = (p) => run(on, 'www.ramalok.kr', p).to;
    ok(go('/paldrive/') === 'https://drive.ramalok.kr/' && go('/paldrive/share') === 'https://drive.ramalok.kr/share' && go('/palmail/') === 'https://mail.ramalok.kr/' && !go('/paldrive/js/app.js'), `[${name}] move=true 면 화면만 새 주소로`);
  }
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
    t(h, '/reset-password/', { kind: 'redirect', status: 308, to: 'https://' + h + '/reset-password' }, '끝에 슬래시가 붙은 /reset-password/ 는 슬래시 없는 주소로');
    t(h, '/reset-password/?mode=resetPassword&oobCode=abc&apiKey=k&lang=ko', { kind: 'redirect', status: 308, to: 'https://' + h + '/reset-password?mode=resetPassword&oobCode=abc&apiKey=k&lang=ko' }, '메일 링크의 ?mode=…&oobCode=… 는 그대로 유지');
    t(h, '/verify-email/', { kind: 'redirect', to: 'https://' + h + '/verify-email' }, '/verify-email/ 도 같은 처리');
    t(h, '/login/', { kind: 'redirect', to: 'https://' + h + '/login' }, '/login/ 도 같은 처리');
    t(h, '/nope/', { kind: 'notfound' }, '없는 주소 + 슬래시는 그대로 404');
    t(h, '/js/', { kind: 'pass' }, '에셋 폴더 슬래시는 건드리지 않음');
    t(h, '/js/home.js', { kind: 'pass' }, '공용 에셋 통과');
    t(h, '/brand/pal-logo.svg', { kind: 'pass' }, '새 로고 SVG 통과');
    t(h, '/favicon.svg', { kind: 'pass' }, '새 파비콘 SVG 통과');
    t(h, '/brand/svc/palmath.svg', { kind: 'pass' }, '서비스별 새 아이콘 통과');
    t(h, '/brand/pal-180.png', { kind: 'pass' }, '새 홈 화면 아이콘 통과');
    t(h, '/favicon2.png', { kind: 'notfound' }, '삭제한 favicon2.png 는 404');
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

// ---- 모바일(m 주소) 자동 연결 ----
// 설정(enabled)과 상관없이 켠 상태로 확인하고, 꺼져 있을 땐 아무 영향이 없는지도 봐요.
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const ANDROID_TAB = 'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
function loadOn(file, on = true) {
  const src = fs.readFileSync(path.join(root, file), 'utf8');
  const a = src.indexOf('// <sync:router>'), b = src.indexOf('// </sync:router>');
  let code = src.slice(a, b);
  const i = code.indexOf('"mobile": {'); code = code.slice(0, i) + code.slice(i).replace(/"enabled": (true|false)/, '"enabled": ' + on);
  return vm.runInNewContext(code + '\n;palRoute;', { URL, URLSearchParams });
}
const mrun = (r, host, p, extra) => r({ url: new URL('https://' + host + p), host, env: { preview: false }, ...extra });
for (const [name, file] of [['vercel', 'middleware.js'], ['worker', 'worker/index.js']]) {
  const r = loadOn(file);
  const m = (host, p, extra, exp, msg) => { const got = mrun(r, host, p, extra); ok(Object.entries(exp).every(([k, v]) => got[k] === v), `[${name}·m] ${host}${p} ${msg} → ${JSON.stringify(got)}`); };
  m('www.ramalok.kr', '/', { ua: IPHONE }, { kind: 'redirect', status: 302, to: 'https://m.ramalok.kr/' }, '아이폰은 m 으로');
  m('www.ramalok.kr', '/terms?a=1', { ua: ANDROID }, { kind: 'redirect', to: 'https://m.ramalok.kr/terms?a=1' }, '안드로이드 폰은 m 으로(경로·쿼리 유지)');
  m('www.ramalok.kr', '/', { ua: IPAD }, { kind: 'rewrite', path: '/site/index.html' }, '아이패드는 PC 화면');
  m('www.ramalok.kr', '/', { ua: ANDROID_TAB }, { kind: 'rewrite', path: '/site/index.html' }, '안드로이드 태블릿은 PC 화면');
  m('www.ramalok.kr', '/', { ua: WIN }, { kind: 'rewrite', path: '/site/index.html' }, 'PC는 그대로');
  m('www.ramalok.kr', '/', { ua: WIN, chMobile: '?1' }, { kind: 'redirect', to: 'https://m.ramalok.kr/' }, 'Sec-CH-UA-Mobile 이 ?1 이면 m 으로');
  m('www.ramalok.kr', '/js/home.js', { ua: IPHONE }, { kind: 'pass' }, '파일은 건드리지 않음');
  m('www.ramalok.kr', '/api/billing', { ua: IPHONE, method: 'POST' }, { kind: 'pass' }, 'API 는 건드리지 않음');
  m('www.ramalok.kr', '/login', { ua: IPHONE }, { kind: 'rewrite', path: '/site/login.html' }, '로그인 허브는 폰이어도 www 에 그대로');
  m('www.ramalok.kr', '/signup', { ua: ANDROID }, { kind: 'rewrite', path: '/site/signup.html' }, '가입 화면도 www 에 그대로');
  m('www.ramalok.kr', '/guardian', { ua: IPHONE }, { kind: 'rewrite', path: '/site/guardian.html' }, '법정대리인 동의 페이지는 폰이어도 www 에 그대로');
m('www.ramalok.kr', '/account', { ua: IPHONE }, { kind: 'rewrite', path: '/site/account.html' }, '내 계정은 폰이어도 www 에 그대로');
m('www.ramalok.kr', '/billing', { ua: IPHONE }, { kind: 'rewrite', path: '/site/billing.html' }, '요금제·크레딧은 폰이어도 www 에 그대로');
m('www.ramalok.kr', '/notice', { ua: IPHONE }, { kind: 'redirect', to: 'https://m.ramalok.kr/notice', status: 302, vary: true }, '공지 전용 페이지는 폰이면 m 주소로 (통합 안내와 같음)');
m('www.ramalok.kr', '/notice', {}, { kind: 'rewrite', path: '/site/notice.html' }, '공지 전용 페이지(빨드 AI 오픈 등)');
  m('www.ramalok.kr', '/logout', { ua: IPHONE }, { kind: 'rewrite', path: '/site/logout.html' }, '통합 로그아웃 화면도 폰이어도 www 에 그대로 (허브)');
  m('www.ramalok.kr', '/sso-bridge', { ua: IPHONE }, { kind: 'rewrite', path: '/site/sso-bridge.html' }, '로그인 연결 숨은 창은 폰이어도 www 에 그대로');
  m('m.ramalok.kr', '/sso-bridge', { ua: IPHONE }, { kind: 'rewrite', path: '/site/sso-bridge.html' }, 'm 에서도 같은 파일');
  m('www.ramalok.kr', '/', { ua: IPHONE, method: 'POST' }, { kind: 'rewrite' }, 'POST 는 이동하지 않음');
  m('www.ramalok.kr', '/putreceipt/', { ua: IPHONE }, { kind: 'proxy' }, '프록시 서비스는 그대로');
  m('www.ramalok.kr', '/palplace/', { ua: IPHONE }, { kind: 'redirect', to: 'https://m.ramalok.kr/palplace/' }, 'PAL플레이스: 폰은 m 화면으로');
  m('www.ramalok.kr', '/palplace', { ua: IPHONE }, { kind: 'redirect', to: 'https://m.ramalok.kr/palplace' }, 'PAL플레이스: 슬래시 없는 주소도 폰은 m 으로');
  m('www.ramalok.kr', '/palplace/', { ua: WIN }, { kind: 'pass' }, 'PAL플레이스: PC 는 www 에 그대로');
  m('m.ramalok.kr', '/palplace/', { ua: WIN }, { kind: 'redirect', to: 'https://www.ramalok.kr/palplace/' }, 'PAL플레이스: PC 가 m 에 오면 www 로');
  m('m.ramalok.kr', '/palplace/', { ua: IPHONE }, { kind: 'pass' }, 'PAL플레이스: 폰은 m 에 그대로');
  m('m.ramalok.kr', '/palplace/js/app.js', { ua: IPHONE }, { kind: 'pass' }, 'PAL플레이스: m 에서도 파일은 그대로');
  m('www.ramalok.kr', '/poland-quiz/', { ua: IPHONE }, { kind: 'redirect', to: 'https://m.ramalok.kr/poland-quiz/' }, '서비스 폴더도 m 으로');
  m('ramalok.kr', '/', { ua: IPHONE }, { kind: 'redirect', to: 'https://m.ramalok.kr/' }, '루트 도메인도 m 으로');
  m('palhomepage.vercel.app', '/', { ua: IPHONE }, { kind: 'redirect', to: 'https://mpalhomepage.vercel.app/' }, 'vercel 기본 주소도 짝 주소로');
  m('m.ramalok.kr', '/', { ua: IPHONE }, { kind: 'rewrite', path: '/mobile/index.html' }, 'm 루트는 모바일 홈');
  m('m.ramalok.kr', '/terms', { ua: IPHONE }, { kind: 'rewrite', path: '/site/terms.html' }, 'm 의 다른 페이지는 공용 페이지');
  m('m.ramalok.kr', '/', { ua: WIN }, { kind: 'redirect', to: 'https://www.ramalok.kr/' }, 'PC 로 m 에 오면 일반 주소로');
  m('m.ramalok.kr', '/', { ua: IPAD }, { kind: 'redirect', to: 'https://www.ramalok.kr/' }, '태블릿이 m 에 오면 일반 주소로');
  // 이번 한 번만 고르는 보기(?view=): 저장하지 않고, 고른 화면이 있는 주소로 그대로 보내요 (파라미터 유지 → 넘어간 쪽이 되돌리지 않음)
  m('www.ramalok.kr', '/?view=pc', { ua: IPHONE }, { kind: 'rewrite', path: '/site/index.html' }, '폰에서 ?view=pc → PC 화면 그대로(이동 없음)');
  m('m.ramalok.kr', '/?view=pc', { ua: IPHONE }, { kind: 'redirect', to: 'https://www.ramalok.kr/?view=pc' }, 'm 에서 PC 버전 보기 → 일반 주소(?view 유지)');
  m('m.ramalok.kr', '/terms?view=pc', { ua: IPHONE }, { kind: 'redirect', to: 'https://www.ramalok.kr/terms?view=pc' }, '약관 페이지도 같은 방식');
  m('www.ramalok.kr', '/?view=m', { ua: WIN }, { kind: 'redirect', to: 'https://m.ramalok.kr/?view=m' }, 'PC 에서 ?view=m → m 으로');
  m('m.ramalok.kr', '/?view=m', { ua: WIN }, { kind: 'rewrite', path: '/mobile/index.html' }, 'PC 가 ?view=m 으로 m 에 있으면 모바일 홈 그대로');
  m('www.ramalok.kr', '/?view=zzz', { ua: IPHONE }, { kind: 'redirect', to: 'https://m.ramalok.kr/?view=zzz' }, '알 수 없는 view 값은 무시(기기 기준)');
  // 쿠키로는 아무것도 기억하지 않아요 (새로고침하면 원래대로)
  const nc = mrun(r, 'www.ramalok.kr', '/?view=pc', { ua: IPHONE });
  ok(!nc.cookies, `[${name}·m] ?view 선택은 쿠키를 심지 않음`);
  m('www.ramalok.kr', '/', { ua: IPHONE, cookie: 'pal_view=pc' }, { kind: 'redirect', to: 'https://m.ramalok.kr/' }, '예전에 심어진 pal_view 쿠키가 있어도 무시(새로고침하면 원래대로)');
  m('admin.ramalok.kr', '/', { ua: IPHONE }, { kind: 'rewrite', path: '/admin/index.html' }, '관리자 주소는 모바일 이동 없음');
  m('palhomepage-git-x-y.vercel.app', '/', { ua: IPHONE }, { kind: 'rewrite', path: '/site/index.html' }, '미리보기 주소는 이동 없음');
  // 무한 이동 방지: 어느 쪽에서 시작하든 최대 2번 안에 멈춰야 해요
  for (const [startHost, ua, q] of [['www.ramalok.kr', IPHONE, ''], ['www.ramalok.kr', WIN, ''], ['m.ramalok.kr', IPHONE, '?view=pc'], ['m.ramalok.kr', WIN, '?view=m'], ['www.ramalok.kr', IPHONE, '?view=pc'], ['www.ramalok.kr', WIN, '?view=m'], ['palhomepage.vercel.app', IPHONE, ''], ['mpalhomepage.vercel.app', IPHONE, '?view=pc'], ['mpalhomepage.vercel.app', WIN, '']]) {
    let u = new URL('https://' + startHost + '/' + q), hops = 0, last;
    for (; hops < 6; hops++) {
      last = mrun(r, u.hostname, u.pathname + u.search, { ua });
      if (last.kind !== 'redirect') break;
      u = new URL(last.to);
    }
    ok(last.kind !== 'redirect' && hops <= 2, `[${name}·m] 무한 이동 없음: ${startHost}${q} ${ua.slice(13, 22)} → ${hops}번 이동 후 ${u.hostname}`);
  }
  const redir = mrun(r, 'www.ramalok.kr', '/', { ua: IPHONE });
  ok(redir.vary === true, `[${name}·m] 이동 응답은 캐시하지 않도록 표시`);
}
// 설정이 꺼져 있으면 폰이어도 아무 영향 없음 (아래는 enabled=false 로 바꿔 확인)
for (const [name, file] of [['vercel', 'middleware.js'], ['worker', 'worker/index.js']]) {
  const r = loadOn(file, false);
  const got = mrun(r, 'www.ramalok.kr', '/', { ua: IPHONE });
  ok(got.kind === 'rewrite' && got.path === '/site/index.html', `[${name}] m 기능이 꺼져 있으면 폰도 그대로 홈 → ${JSON.stringify(got)}`);
}
// 두 플랫폼의 결과가 모든 경로에서 같은지
const paths = ['/', '/login', '/admin', '/x', '/download', '/guide.pdf', '/pal_monitor/guide', '/pal_monitor/guide.pdf', '/css/home.css', '/favicon.png', '/putreceipt/', '/bbald_ai', '/temp', '/404'];
for (const h of Object.values(D)) for (const p of paths) {
  const a = JSON.stringify(run(routers.vercel, h, p)), b = JSON.stringify(run(routers.worker, h, p));
  if (a !== b) { fail++; console.log(`FAIL Vercel/Worker 결과 불일치 ${h}${p}: ${a} vs ${b}`); }
}
console.log(fail ? `\n${fail}건 실패` : '\n라우터 테스트 모두 통과'); process.exit(fail ? 1 : 0);

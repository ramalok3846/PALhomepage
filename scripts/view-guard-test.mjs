// 화면 연결 확인 엔진(js/view-guard.js)의 판정 테스트: 정상인데 확인 창이 뜨는 일이 없는지, 진짜 이상할 때만 뜨는지 (npm run test:view)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'config/site.json'), 'utf8'));
const win = { __PAL_VG_TEST: true }; win.top = win;
vm.runInNewContext(fs.readFileSync(path.join(root, 'js/view-guard.js'), 'utf8'), { window: win, URL, URLSearchParams, RegExp }, {});
const G = win.PalViewGuard;
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', ATAB = 'Mozilla/5.0 (Linux; Android 14; SM-X900) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36', ANDROID_DESKTOP = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const D = (o) => G.decide({ host: 'www.ramalok.kr', path: '/', ua: WIN, picked: '', confirmed: false, top: true, ...o }).action;

ok(G.RULES.ua === cfg.mobile.uaRegex && JSON.stringify(G.RULES.skip) === JSON.stringify(cfg.mobile.skipPaths), '규칙이 config/site.json(서버 라우터와 같은 값)에서 생성됨');
// 정상인 경우: 아무것도 안 띄움
ok(D({ ua: WIN }) === 'none' && D({ host: 'm.ramalok.kr', ua: IPHONE }) === 'none' && D({ host: 'm.ramalok.kr', ua: ANDROID }) === 'none', '정상: PC↔일반 주소, 폰↔m 주소');
ok(D({ ua: IPAD }) === 'none' && D({ ua: ATAB }) === 'none', '정상: 태블릿은 PC 화면(서버 규칙과 같음) — 확인 창 없음');
ok(D({ ua: ANDROID_DESKTOP }) === 'none', '정상: 폰에서 "PC 사이트 보기"(데스크톱 UA)도 서버가 PC로 보므로 확인 창 없음');
ok(D({ ua: WIN, uaMobile: undefined, path: '/support' }) === 'none', '정상: PC 의 고객지원 페이지');
for (const p of cfg.mobile.skipPaths) ok(D({ ua: IPHONE, path: p }) === 'none' && D({ ua: IPHONE, path: p + '/x' }) === 'none', '한 주소만 쓰는 화면은 폰이어도 확인 창 없음: ' + p);
ok(D({ ua: IPHONE, path: '/login' }) === 'none' && D({ ua: IPHONE, path: '/account' }) === 'none' && D({ ua: IPHONE, path: '/logout' }) === 'none' && D({ ua: IPHONE, path: '/billing' }) === 'none', '로그인·계정·요금제는 폰에서 확인 창 없음');
ok(D({ host: 'evil.com', ua: IPHONE }) === 'none' && D({ ua: IPHONE, top: false }) === 'none', '남의 사이트·iframe 은 건드리지 않음');
ok(D({ host: 'palhomepage.vercel.app', ua: IPHONE }) === 'modal' && D({ host: 'mpalhomepage.vercel.app', ua: WIN }) === 'modal', 'vercel 주소도 같은 규칙');
// 일부러 고른 경우: 버튼만
ok(D({ ua: IPHONE, picked: 'pc' }) === 'pill' && D({ host: 'm.ramalok.kr', ua: WIN, picked: 'm' }) === 'pill', '?view= 로 이 화면을 일부러 골랐으면 버튼만');
ok(D({ ua: IPHONE, picked: 'm' }) === 'modal', '?view=m 인데 m 이 아닌 주소(서버가 안 옮겨 준 경우)는 확인 창');
ok(D({ ua: IPHONE, confirmed: true }) === 'pill', '"이 화면 그대로 보기"를 누른 탭은 버튼만');
// 진짜 이상한 경우: 확인 창
ok(D({ ua: IPHONE }) === 'modal' && D({ ua: ANDROID, path: '/pal_monitor/guide' }) === 'modal', '폰이 서버 정리 없이 PC 주소에 있으면(저장한 링크·캐시) 확인 창');
ok(D({ host: 'm.ramalok.kr', ua: WIN }) === 'modal', 'PC 가 m 주소에 있으면 확인 창');
ok(D({ ua: undefined, uaMobile: true }) === 'modal' && D({ host: 'm.ramalok.kr', ua: WIN, uaMobile: true }) === 'none', 'Client Hints(mobile)도 서버(chMobile)와 같이 폰으로 판단');
// 옮길 때 주소 보전
const u = G.goToUrl({ pathname: '/notice', search: '?id=bbald-open&tab=faq', hash: '#faq' }, 'm');
ok(u === '/notice?id=bbald-open&tab=faq&view=m#faq', '이동 주소: 경로·쿼리·# 보전, view 만 추가: ' + u);
ok(G.goToUrl({ pathname: '/', search: '', hash: '' }, 'pc') === '/?view=pc', '이동 주소: 쿼리가 없을 때');
console.log(fail ? `\n${fail}건 실패` : '\n화면 연결 확인 테스트 모두 통과'); process.exit(fail ? 1 : 0);

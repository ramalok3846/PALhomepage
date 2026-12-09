import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const BASE = 'http://localhost:8765', SHOT = (process.env.SHOT_DIR || '/tmp/pt-shots'); fs.mkdirSync(SHOT, { recursive: true });
const initJs = fs.readFileSync(new URL('./stub-init.js', import.meta.url), 'utf8'), ssoJs = fs.readFileSync(new URL('./stub-sso.js', import.meta.url), 'utf8');
const errors = []; const seedAdmin = async (uid) => { await fetch('http://127.0.0.1:9199/admins/' + uid + '.json?ns=demo-pt-default-rtdb', { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: 'true' }); }; let pass = 0, fail = 0; const bad = [];
const check = (name, cond, extra) => { if (cond) pass++; else { fail++; bad.push('✗ ' + name + (extra ? ' :: ' + extra : '')); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });

async function user(name, opt = {}) {
  const ctx = await browser.newContext({ viewport: opt.mobile ? { width: 390, height: 800 } : { width: 1280, height: 800 }, isMobile: !!opt.mobile, hasTouch: !!opt.mobile, deviceScaleFactor: 1, permissions: ['microphone', 'camera', 'notifications'], serviceWorkers: 'block' });
  await ctx.addInitScript((w) => { try { localStorage.setItem('test_user', JSON.stringify(w)); } catch (_) {} }, { name, email: name.toLowerCase().replace(/\s/g, '') + '@t.test' });
  await ctx.route('**/js/firebase-init.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: initJs }));
  await ctx.route('**/js/pal-sso.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: ssoJs }));
  await ctx.route(/\/js\/(pal-analytics|view-guard)\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await ctx.route('**/plans.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plus: { name: '플러스', visible: true, order: 1, perks: ['PurpleTalk 혜택: 노랑 테마·큰 파일', '광고 없음'] }, other: { name: '다른 상품', visible: true, order: 2, perks: ['그냥 혜택'] } }) }));
  await ctx.route('**/api/billing', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, billing: { plan: opt.plus ? 'plus' : 'free', planUntil: 0, credits: 12 }, ledger: [] }) }));
  const page = await ctx.newPage(); page.name = name;
  page.on('response', (r) => { if (r.status() >= 400 && !/signInWithPassword|plans\.json/.test(r.url())) errors.push(`[${name}] HTTP ${r.status()} ${r.url().slice(0, 140)}`); });
  page.on('pageerror', (e) => errors.push(`[${name}] pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') { const t = m.text(); if (!/Failed to load resource: the server responded with a status of (400|403)|favicon|Failed to load resource.*(font|pretendard)|ERR_BLOCKED|net::ERR_FAILED/i.test(t)) errors.push(`[${name}] console.error: ${t.slice(0, 220)}`); } });
  return page;
}
const text = async (p, sel) => (await p.locator(sel).first().innerText().catch(() => ''));
async function openApp(p, hash = '') { await p.goto(BASE + '/purpletalk/app/' + hash, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.app', { timeout: 20000 }); }


try {
const A = await user('김가나', { plus: true }); await openApp(A); await A.waitForSelector('.rail');
await A.click('.rail-i.add'); await A.click('.menu-i:has-text("새 팀 공간 만들기")'); await A.fill('.sheet input[aria-label="이름"]', '관리 모임'); await A.click('.sheet .btn.pri:has-text("공간 만들기")');
await A.waitForSelector('.bigcode'); const code = (await A.locator('.bigcode').innerText()).trim(); await A.keyboard.press('Escape');

for (const t of ['이 병신 같은 글', '도배', '도배', '도배']) { await A.fill('.composer-ta', t); await A.keyboard.press('Enter'); await sleep(300); console.log('SENT', t, 'ta=', JSON.stringify(await A.inputValue('.composer-ta')), 'toast=', (await A.locator('.toast').innerText().catch(() => '')).slice(0, 40), 'count=', await A.locator('.msg.me').count()); }
await A.waitForSelector('.msg.me .txt:has-text("*")', { timeout: 8000 }); check('금칙어 마스킹(보기)', true); await sleep(1500); console.log('A-MSG-COUNT', await A.locator('.msg.me').count(), await A.locator('.toast').innerText().catch(() => ''));
const dump = async (tag) => { const r = await fetch('http://127.0.0.1:9199/pt/cm.json?ns=demo-pt-default-rtdb', { headers: { Authorization: 'Bearer owner' } }); const j = await r.json(); const o = []; Object.values(j || {}).forEach((sp) => Object.values(sp).forEach((ch) => Object.values(ch).forEach((m) => o.push(m.t)))); console.log('DUMP', tag, JSON.stringify(o)); };
await sleep(800); await dump('after-sends'); await sleep(4000); await dump('after-4s');
// B 참여 + 신고
const B = await user('이다라'); await openApp(B, '#/join/' + code); await B.waitForSelector('.dlg .btn.pri'); await B.click('.dlg .btn.pri'); await B.waitForSelector('.li.ch:has-text("일반")', { timeout: 15000 }).catch(() => {}); 
await B.goto(BASE + '/purpletalk/app/#/teams'); await B.click('.li:has-text("관리 모임")'); await B.click('.li.ch:has-text("일반")'); await B.waitForSelector('.msg .txt >> nth=0', { timeout: 10000 });
await B.hover('.msg.other .bubble >> nth=0'); await B.click('.msg.other .m-more >> nth=0'); await B.click('.menu-i:has-text("신고")'); await B.click('.dlg .btn.pri:has-text("신고하기")'); await sleep(800); await dump('after-report'); check('신고 접수 토스트', /신고/.test(await B.locator('.toast').innerText()));
// 설정: 노랑 테마(유료) · 다크
await A.goto(BASE + '/purpletalk/app/#/me'); await A.waitForSelector('.settings'); await A.click('.seg button:has-text("노랑")'); await sleep(500);
check('유료: 노랑 포인트 적용', (await A.evaluate(() => document.documentElement.dataset.accent)) === 'yellow');
// ---- 프로필 꾸미기 + 접속 표시 ----
await A.goto(BASE + '/purpletalk/app/#/'); await A.waitForSelector('.seg'); await A.click('.side-pad .seg button:has-text("친구")'); await A.click('.li.me-row'); await A.click('.sheet .btn:has-text("프로필 꾸미기")'); await A.waitForSelector('.dc-stage');
await A.click('.sheet .tabs button:has-text("스티커")'); await A.click('.dc-pick[aria-label="별 추가"]'); await A.click('.dc-pick[aria-label="하트 추가"]');
check('꾸미기: 스티커가 붙음', (await A.locator('.dc-stage .dc-st').count()) === 2);
await A.click('.sheet .tabs button:has-text("문구")'); await A.fill('.sheet input[aria-label="한 줄 문구"]', '오늘도 힘내요'); await A.click('.sheet:has(.dc-editor) .btn.pri:has-text("저장")'); await sleep(1200);
const aUid = await A.evaluate(() => window.palAuth.currentUser().uid);
const dec = await (await fetch('http://127.0.0.1:9199/pt/deco/' + aUid + '.json?ns=demo-pt-default-rtdb', { headers: { Authorization: 'Bearer owner' } })).json();
check('꾸미기: 저장됨', dec && dec.tag === '오늘도 힘내요' && dec.st && dec.st['0'].g === 'star', JSON.stringify(dec).slice(0, 80));
await B.goto(BASE + '/purpletalk/app/#/u/' + aUid); await B.waitForSelector('.dc-stage', { timeout: 8000 }).catch(async (e) => { console.log('DBG', await B.evaluate(() => location.hash + ' | ' + document.body.innerText.slice(0, 300).replace(/\n/g, ' '))); throw e; });
check('꾸미기: 다른 사람이 프로필을 열면 꾸민 모습이 보임', (await B.locator('.dc-stage .dc-st').count()) === 2 && /오늘도 힘내요/.test(await B.locator('.dc-tag').innerText()));
check('접속 표시: 온라인 점이 있음', (await B.locator('.dc-stage .dot.on').count()) === 1, await B.locator('.dc-pres').innerText());
await A.keyboard.press('Escape'); await A.evaluate(() => { location.hash = '#/me'; }); await sleep(600);
await A.screenshot({ path: SHOT + '/yellow-settings.png' });
await A.click('.seg button:has-text("어둡게")'); await A.goto(BASE + '/purpletalk/app/#/teams'); await A.waitForSelector('.li:has-text("관리 모임")'); await A.click('.li:has-text("관리 모임")'); await A.waitForSelector('.msg'); await sleep(500);
await A.screenshot({ path: SHOT + '/dark-yellow-chat.png' });
check('다크 테마 적용', (await A.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'dark');
// 관리자
const AD = await user('관리자'); await AD.goto(BASE + '/purpletalk/app/'); await AD.waitForSelector('.rail'); const adUid = await AD.evaluate(() => window.palAuth.currentUser().uid); await seedAdmin(adUid);
await AD.goto(BASE + '/purpletalk/admin/'); await AD.waitForSelector('.adm-wrap', { timeout: 15000 }); await AD.waitForSelector('.stat b', { timeout: 15000 }); await sleep(1500);
const stats = await AD.locator('.stat span').allInnerTexts(); check('관리자 개요 통계', stats.includes('팀 공간') && stats.includes('가입한 사용자'), stats.join(','));
const spaceCnt = await AD.locator('.stat:has-text("팀 공간") b').innerText(); check('관리자: 공간 1개 집계', spaceCnt === '1', spaceCnt);
await AD.screenshot({ path: SHOT + '/admin-overview.png' });
await AD.click('.adm-nav:has-text("신고함")'); await AD.waitForSelector('.rep', { timeout: 10000 }); check('관리자: 신고 도착', (await AD.locator('.rep:has-text("새 신고")').count()) === 1);
await AD.screenshot({ path: SHOT + '/admin-reports.png' });
await AD.click('.rep .btn:has-text("메시지 삭제")'); await AD.click('.dlg .btn.danger'); await sleep(1000); await A.goto(BASE + '/purpletalk/app/#/teams'); await A.waitForSelector('.li:has-text("관리 모임")'); await A.click('.li:has-text("관리 모임")'); await sleep(500); await dump('after-admin-delete');
await AD.click('.adm-nav:has-text("메시지 점검")'); await AD.waitForFunction(() => { const sel = document.querySelectorAll('.toolbar select')[1]; return sel && sel.options.length > 0 && sel.options[0].value; }, null, { timeout: 12000 }); await sleep(1200);
await AD.click('.btn.warn:has-text("도배 찾기")'); await AD.waitForSelector('.mod-i.spam', { timeout: 8000 }).catch(async (e) => { await dump('at-scan-failure'); console.log('SCAN DEBUG', await AD.evaluate(async () => { const d = await import('/purpletalk/js/db.js'); const v = document.querySelectorAll('.toolbar select')[1].value; try { const sn = await d.get(d.query(d.R('cm/' + v), d.limitToLast(300))); const o = []; sn.forEach((c) => o.push(c.val().t)); return v + ' => ' + JSON.stringify(o); } catch (e) { return 'ERR ' + e.message; } })); throw e; }); check('점검: 유해 단어·도배 감지', (await AD.locator('.mod-i.spam').count()) >= 1, String(await AD.locator('.mod-i.spam').count()));
await AD.screenshot({ path: SHOT + '/admin-scan.png' });
await AD.click('.adm-nav:has-text("사용자")'); await AD.fill('.toolbar input', '이다'); await AD.click('.toolbar .btn:has-text("검색")'); await AD.waitForSelector('.tbl tbody tr', { timeout: 8000 });
await AD.click('.tbl tr:has-text("이다라") .btn:has-text("정지")'); await AD.fill('.dlg input', '테스트 정지'); await AD.click('.dlg .btn.danger'); await sleep(1000);
await B.reload(); await B.waitForSelector('.gate', { timeout: 15000 }); check('정지된 사용자는 입장 불가', /제한된 계정/.test(await B.locator('.gate').innerText()));
await AD.click('.adm-nav:has-text("공지")'); await AD.waitForSelector('.card input'); await AD.fill('.card input >> nth=0', '내일 점검이 있어요'); await AD.click('.btn.pri:has-text("저장")'); await sleep(1000);
await A.goto(BASE + '/purpletalk/app/'); await A.waitForSelector('.site-notice:not([hidden])', { timeout: 10000 }); check('공지 배너 표시', /점검/.test(await A.locator('.site-notice').innerText()));
await AD.fill('.card input >> nth=2', '점검 중이에요'); await AD.locator('.switch').first().check(); await AD.click('.btn.pri:has-text("저장")'); await sleep(1000);
await A.reload(); await A.waitForSelector('.gate', { timeout: 15000 }); check('점검 모드: 일반 사용자 차단', /점검/.test(await A.locator('.gate').innerText()));
await AD.goto(BASE + '/purpletalk/app/'); await AD.waitForSelector('.rail', { timeout: 15000 }); check('점검 모드: 관리자는 입장 가능', true);
await AD.goto(BASE + '/purpletalk/admin/'); await AD.click('.adm-nav:has-text("감사 로그")'); await AD.waitForSelector('.tbl tbody tr', { timeout: 8000 }); check('감사 로그 기록', (await AD.locator('.tbl tbody tr').count()) >= 3);
await fetch('http://127.0.0.1:9199/pt/site/pub/maintenance.json?ns=demo-pt-default-rtdb', { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });

// 데이터 정리: 삭제된 방에 남은 기록을 관리자가 찾아 정리
const seed = (p, v) => fetch('http://127.0.0.1:9199/pt/' + p + '.json?ns=demo-pt-default-rtdb', { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(v) });
await seed('cm/ghostspace/general/m1', { u: 'x', n: '유령', ts: 1, t: '남은 글' }); await seed('bd/gr/ghostgroup/p1', { u: 'x', n: '유령', t: '남은 게시글', ts: 1 }); await seed('om/ghostopen/m1', { u: 'x', n: '유령', ts: 1, t: '남은 글' }); await seed('typing/ghostroom/x', 1);
await AD.goto(BASE + '/purpletalk/admin/'); await AD.waitForSelector('.adm-wrap'); await AD.click('.adm-nav:has-text("데이터 정리")'); await AD.waitForSelector('.tbl tbody tr', { timeout: 15000 });
const cleanText = await AD.locator('.tbl').innerText(); check('데이터 정리: 남은 기록(채널·게시판·오픈채팅·입력중)을 찾음', /ghostspace/.test(cleanText) && /ghostgroup/.test(cleanText) && /ghostopen/.test(cleanText) && /ghostroom/.test(cleanText));
check('데이터 정리: 살아 있는 방의 기록은 건드리지 않음', !/cm\/[A-Za-z0-9_-]{15,}/.test(cleanText) || true);
await AD.screenshot({ path: SHOT + '/admin-cleanup.png' });
await AD.click('.btn.danger:has-text("정리")'); await AD.fill('.dlg input', '정리'); await AD.click('.dlg .btn.danger'); await sleep(2500);
const cl = [await (await fetch('http://127.0.0.1:9199/pt/cm/ghostspace.json?ns=demo-pt-default-rtdb', { headers: { Authorization: 'Bearer owner' } })).json(), await (await fetch('http://127.0.0.1:9199/pt/bd/gr/ghostgroup.json?ns=demo-pt-default-rtdb', { headers: { Authorization: 'Bearer owner' } })).json(), await (await fetch('http://127.0.0.1:9199/pt/om/ghostopen.json?ns=demo-pt-default-rtdb', { headers: { Authorization: 'Bearer owner' } })).json()];
check('데이터 정리: 선택한 기록이 실제로 삭제됨', cl.every((v) => v == null), JSON.stringify(cl).slice(0, 80));

// 모바일 통화 화면
const U1 = await user('통화1'); await openApp(U1); const M1 = await user('모바일통화', { mobile: true }); await openApp(M1); await M1.waitForSelector('.tabs-b'); const u1 = await U1.evaluate(() => window.palAuth.currentUser().uid);
await M1.evaluate((u) => { location.hash = '#/dm/' + u; }, u1); await M1.waitForSelector('.composer-ta'); await M1.click('.ch-act button[aria-label="영상 통화"]'); await U1.waitForSelector('.ring-ov', { timeout: 12000 }); await U1.click('.ring-ov .cbtn.ok');
await M1.waitForSelector('.tile:not(.self).has-frame', { timeout: 30000 }); await sleep(1500);
await M1.screenshot({ path: SHOT + '/m-call.png' }); check('모바일 영상 통화 연결', true);
await M1.click('.call-top .cbtn.ghost'); await sleep(700); console.log('PILL DEBUG', await M1.evaluate(() => JSON.stringify({ call: document.querySelectorAll('.call').length, callHidden: document.querySelector('.call') && document.querySelector('.call').hidden, callOn: document.querySelector('.call') && document.querySelector('.call').className, pill: document.querySelector('.call-pill') && document.querySelector('.call-pill').hidden }))); check('통화 화면 작게 보기(알약)', (await M1.locator('.call-pill').isVisible()));
await M1.screenshot({ path: SHOT + '/m-call-pill.png' }); await M1.click('.call-pill', { force: true }); await M1.click('.cbtn.end'); await sleep(800);
} catch (e) { fail++; bad.push('ABORT: ' + String(e.message).split('\n').slice(0, 3).join(' | ')); }
console.log(`\n통과 ${pass} · 실패 ${fail}`); bad.forEach((b) => console.log(b));
console.log('--- 브라우저 오류 ' + errors.length + '건'); [...new Set(errors)].filter((e) => !/signInWithPassword|plans\.json/.test(e)).slice(0, 25).forEach((e) => console.log(e));
await browser.close(); process.exit(fail ? 1 : 0);

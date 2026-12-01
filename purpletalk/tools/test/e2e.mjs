import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const BASE = 'http://localhost:8765', SHOT = (process.env.SHOT_DIR || '/tmp/pt-shots'); fs.mkdirSync(SHOT, { recursive: true });
const initJs = fs.readFileSync(new URL('./stub-init.js', import.meta.url), 'utf8'), ssoJs = fs.readFileSync(new URL('./stub-sso.js', import.meta.url), 'utf8');
const errors = []; let pass = 0, fail = 0; const bad = [];
const check = (name, cond, extra) => { if (cond) pass++; else { fail++; bad.push('✗ ' + name + (extra ? ' :: ' + extra : '')); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });

async function user(name, opt = {}) {
  const ctx = await browser.newContext({ viewport: opt.mobile ? { width: 390, height: 800 } : { width: 1280, height: 800 }, isMobile: !!opt.mobile, hasTouch: !!opt.mobile, deviceScaleFactor: 1, permissions: ['microphone', 'camera', 'notifications'], serviceWorkers: 'block' });
  await ctx.addInitScript((w) => { try { localStorage.setItem('test_user', JSON.stringify(w)); } catch (_) {} }, { name, email: name.toLowerCase().replace(/\s/g, '') + '@t.test' });
  await ctx.route('**/js/firebase-init.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: initJs }));
  await ctx.route('**/js/pal-sso.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: ssoJs }));
  await ctx.route(/\/js\/(pal-analytics|view-guard)\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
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
// ---- 1. 소개 페이지 ----
{
  const p = await user('guest'); await p.goto(BASE + '/purpletalk/', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#perks tbody tr', { timeout: 8000 });
  check('소개: 한도 표', (await p.locator('#perks tbody tr').count()) === 8);
  check('소개: 제목', /PurpleTalk/.test(await p.title()));
  await p.screenshot({ path: SHOT + '/landing-pc.png', fullPage: false }); await p.screenshot({ path: SHOT + '/landing-full.png', fullPage: true });
  await p.context().close();
  const m = await user('guest2', { mobile: true }); await m.goto(BASE + '/purpletalk/', { waitUntil: 'domcontentloaded' }); await sleep(600); await m.screenshot({ path: SHOT + '/landing-m.png' });
  const sw = await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); check('소개(모바일): 가로 스크롤 없음', sw);
  await m.context().close();
}
// ---- 2. 사용자 A: 부팅 · 공간 만들기 ----
const A = await user('가나다'); await openApp(A);
await A.waitForSelector('.rail', { timeout: 15000 });
check('앱 부팅(PC 3단)', (await A.evaluate(() => document.documentElement.dataset.layout)) === 'pc');
await A.screenshot({ path: SHOT + '/app-pc-empty.png' });
await A.click('.rail-i.add'); await A.click('.menu-i:has-text("새 팀 공간 만들기")');
await A.fill('.sheet input[aria-label="이름"]', '6학년 7반'); await A.click('.sheet .btn.pri:has-text("공간 만들기")');
await A.waitForSelector('.chat .composer-ta', { timeout: 15000 });
check('공간 만들기 → 일반 채널로 이동', /#\/s\/.+\/general/.test(await A.evaluate(() => location.hash)));
const code = await (async () => { await A.waitForSelector('.bigcode', { timeout: 8000 }); return (await A.locator('.bigcode').innerText()).trim(); })();
check('초대 코드 8자리', /^[A-Z0-9]{8}$/.test(code), code);
await A.keyboard.press('Escape');
await A.fill('.composer-ta', '안녕하세요! 첫 메시지예요 😀'); await A.keyboard.press('Enter');
await A.waitForSelector('.msg.me .txt:has-text("첫 메시지")', { timeout: 8000 }); check('메시지 전송·표시', true);
await A.screenshot({ path: SHOT + '/app-pc-chat.png' });

// ---- 3. 사용자 B: 초대 링크로 참여 ----
const B = await user('하예준'); await openApp(B, '#/join/' + code);
await B.waitForSelector('.dlg:has-text("공간에 참여할까요")', { timeout: 15000 }); await B.click('.dlg .btn.pri');
await B.waitForSelector('.rail-i.sp', { timeout: 15000 }); await B.goto(BASE + '/purpletalk/app/#/teams'); await B.waitForSelector('.li:has-text("6학년 7반")', { timeout: 10000 });
await B.click('.li:has-text("6학년 7반")'); await B.waitForSelector('.li.ch:has-text("일반")', { timeout: 8000 }); await B.click('.li.ch:has-text("일반")');
await B.waitForSelector('.msg .txt:has-text("첫 메시지")', { timeout: 10000 }); check('B: 공간 참여 + A 메시지 수신', true);
await B.fill('.composer-ta', '반가워요 @가나다 !'); await B.keyboard.press('Enter');
await A.waitForSelector('.msg.other .txt:has-text("반가워요")', { timeout: 8000 }); check('A: 실시간으로 B 메시지 수신', true);
check('멘션 강조', (await A.locator('.msg.other .mention.me').count()) === 1);
// 리액션 · 답장 · 수정 · 삭제
await A.hover('.msg.other .bubble'); await A.click('.msg.other .m-more'); await A.click('.menu-emojis .em >> nth=0');
await B.waitForSelector('.rx-i', { timeout: 8000 }); check('리액션 동기화', true);
await A.hover('.msg.other .bubble'); await A.click('.msg.other .m-more'); await A.click('.menu-i:has-text("답장")'); await A.fill('.composer-ta', '답장입니다'); await A.keyboard.press('Enter');
await B.waitForSelector('.msg.other .re', { timeout: 8000 }); check('답장 인용 표시', true);
await A.hover('.msg.me:has-text("답장입니다") .bubble'); await A.click('.msg.me:has-text("답장입니다") .m-more'); await A.click('.menu-i:has-text("수정")'); await A.fill('.composer-ta', '답장 수정됨'); await A.keyboard.press('Enter');
await B.waitForSelector('.msg.other .txt:has-text("답장 수정됨")', { timeout: 8000 }); check('수정 동기화', (await B.locator('.msg.other .meta em').count()) >= 1);
await A.hover('.msg.me:has-text("답장 수정됨") .bubble'); await A.click('.msg.me:has-text("답장 수정됨") .m-more'); await A.click('.menu-i:has-text("삭제")'); await A.click('.dlg .btn.danger');
await B.waitForFunction(() => !document.body.innerText.includes('답장 수정됨'), null, { timeout: 8000 }); check('삭제 동기화', true);
// 공지 채널: 일반 멤버는 쓸 수 없음
await B.click('.li.ch:has-text("공지")'); await B.waitForSelector('.composer.locked', { timeout: 5000 }); check('공지 채널은 멤버 글쓰기 잠금', (await B.locator('.composer-ta[disabled]').count()) === 1);
await B.click('.li.ch:has-text("일반")');
// 예약 메시지: 보낸 사람에게는 보이고 상대에게는 아직 안 보임
await A.click('.comp-btn >> nth=0'); await A.click('.menu-i:has-text("예약 전송")'); await A.click('.sheet .btn:has-text("10분 뒤")'); await A.fill('.composer-ta', '예약된 메시지'); await A.keyboard.press('Enter');
await A.waitForSelector('.msg.pending', { timeout: 8000 }); await sleep(800);
check('예약: 보낸 사람은 대기 표시', (await A.locator('.msg.pending .txt:has-text("예약된 메시지")').count()) === 1);
check('예약: 상대에게는 숨김', (await B.locator('.txt:has-text("예약된 메시지")').count()) === 0);
await A.screenshot({ path: SHOT + '/app-pc-chat2.png' });

// ---- 4. 1:1 ----
await A.goto(BASE + '/purpletalk/app/#/'); await A.waitForSelector('.side-h');
const bUid = await B.evaluate(() => window.palAuth.currentUser().uid);
await A.evaluate((u) => { location.hash = '#/dm/' + u; }, bUid); await A.waitForSelector('.chat .composer-ta'); await A.fill('.composer-ta', '1:1 인사'); await A.keyboard.press('Enter');
await B.goto(BASE + '/purpletalk/app/#/'); await B.waitForSelector('.li:has-text("가나다")', { timeout: 10000 }); check('B: 1:1 대화 목록 생성 + 안 읽음 표시', (await B.locator('.li.unread').count()) >= 1);

// ---- 5. 보이스톡 (A → B) ----
await A.click('.ch-act button[aria-label="음성 통화"]');
await B.waitForSelector('.ring-ov', { timeout: 12000 }); check('B: 전화 벨 화면', true);
await B.screenshot({ path: SHOT + '/ring.png' });
await B.click('.ring-ov .cbtn.ok');
await A.waitForSelector('.call .tile:not(.self)', { timeout: 12000 });
await A.waitForFunction(() => { const s = document.querySelector('.call-sub'); return s && /\d:\d\d/.test(s.textContent); }, null, { timeout: 25000 }).then(() => check('음성 통화 연결(타이머 동작)', true)).catch(async () => check('음성 통화 연결(타이머 동작)', false, await A.locator('.call-sub').innerText()));
await A.screenshot({ path: SHOT + '/call-voice.png' });
// 음소거 · 카메라 켜기(통화 중 영상 전환)
await A.click('.cbtn[aria-label="마이크"]'); await sleep(500); check('음소거 표시', (await A.locator('.cbtn.off[aria-label="마이크"]').count()) === 1);
await B.click('.cbtn[aria-label="카메라"]'); await sleep(2500);
const remoteVideo = await A.evaluate(() => { const v = document.querySelector('.tile:not(.self) video'); return !!(v && v.srcObject && v.srcObject.getVideoTracks().length); });
check('통화 중 카메라 켜기 → 상대에게 영상 도착', remoteVideo);
await A.screenshot({ path: SHOT + '/call-upgraded.png' });
await A.click('.cbtn.end'); await sleep(1500);
check('통화 종료 → 양쪽 화면 정리', (await A.locator('.call').count()) === 0 && (await B.locator('.call').count()) === 0);
await A.waitForSelector('.sysmsg:has-text("음성 통화")', { timeout: 8000 }).then(() => check('통화 기록이 대화방에 남음', true)).catch(() => check('통화 기록이 대화방에 남음', false));

// ---- 6. 그룹채팅 + 그룹 영상통화 (A, B, C) ----
const C = await user('마바사'); await openApp(C); await C.waitForSelector('.side-h');
const cUid = await C.evaluate(() => window.palAuth.currentUser().uid);
await A.goto(BASE + '/purpletalk/app/#/'); await A.waitForSelector('.side-h');
await A.click('.side-act button[aria-label="새 채팅"]'); await A.click('.menu-i:has-text("그룹채팅 만들기")');
await A.fill('.sheet input[type=search]', '하예'); await A.waitForSelector('.pick-row:has-text("하예준")', { timeout: 8000 }); await A.click('.pick-row:has-text("하예준")');
await A.fill('.sheet input[type=search]', '마바'); await A.waitForSelector('.pick-row:has-text("마바사")', { timeout: 8000 }).catch(async (e) => { console.log('PICK DEBUG', await A.evaluate(async () => { const m = await import('/purpletalk/js/panels.js'); try { return JSON.stringify((await m.searchUsers('마바')).map((u) => u.name)); } catch (e) { return 'ERR ' + e.message; } }), await C.evaluate(async () => { const m = await import('/purpletalk/js/db.js'); const v = await m.val('users/' + window.palAuth.currentUser().uid); return JSON.stringify(v); })); await A.screenshot({ path: SHOT + '/debug-pick.png' }); throw e; }); await A.click('.pick-row:has-text("마바사")');
await A.click('.sheet .btn.pri:has-text("다음")'); await A.fill('.sheet input[aria-label="이름"]', '모둠 토론'); await A.click('.sheet .btn.pri:has-text("그룹 만들기")');
await A.waitForSelector('.chat[data-type="gr"] .composer-ta', { timeout: 12000 }); check('그룹채팅 생성', true);
await A.fill('.composer-ta', '모둠 톡방입니다'); await A.keyboard.press('Enter');
await B.goto(BASE + '/purpletalk/app/#/'); await B.waitForSelector('.li:has-text("모둠 토론")', { timeout: 10000 }); await C.goto(BASE + '/purpletalk/app/#/'); await C.waitForSelector('.li:has-text("모둠 토론")', { timeout: 10000 });
check('초대받은 B·C 목록에 그룹 표시', true);
await B.click('.li:has-text("모둠 토론")'); await C.click('.li:has-text("모둠 토론")'); await B.waitForSelector('.msg .txt:has-text("모둠 톡방")', { timeout: 8000 });
await A.click('.ch-act button[aria-label="영상 통화"]');
await B.waitForSelector('.ring-ov', { timeout: 12000 }); await C.waitForSelector('.ring-ov', { timeout: 12000 }); check('그룹 통화: 모든 멤버에게 벨', true);
await B.click('.ring-ov .cbtn.ok'); await C.click('.ring-ov .cbtn.ok');
const allConnected = async (p, n) => p.waitForFunction((n) => { const vs = Array.from(document.querySelectorAll('.tile:not(.self) video')); return vs.length >= n && vs.every((v) => v.srcObject && v.srcObject.getTracks().length); }, n, { timeout: 30000 });
await allConnected(A, 2).then(() => check('그룹 영상 통화: A 가 B·C 영상 수신', true)).catch(() => check('그룹 영상 통화: A 가 B·C 영상 수신', false));
await allConnected(B, 2).then(() => check('그룹 영상 통화: B 가 A·C 수신(메시 연결)', true)).catch(() => check('그룹 영상 통화: B 가 A·C 수신(메시 연결)', false));
await allConnected(C, 2).then(() => check('그룹 영상 통화: C 가 A·B 수신(메시 연결)', true)).catch(() => check('그룹 영상 통화: C 가 A·B 수신(메시 연결)', false));
await sleep(1500); await A.screenshot({ path: SHOT + '/call-group.png' });
check('참가자 수 표시', /3명/.test(await text(A, '.call-n')));
await C.click('.cbtn.end'); await sleep(1200); check('한 명이 나가도 통화 유지', (await A.locator('.call').count()) === 1 && (await A.locator('.tile').count()) === 2);
await B.click('.cbtn.end'); await sleep(800); await A.click('.cbtn.end'); await sleep(1000);

// ---- 7. 오픈채팅 ----
await A.goto(BASE + '/purpletalk/app/#/open'); await A.waitForSelector('.side-h');
await A.click('.side-act button[aria-label="방 열기"]'); await A.fill('.sheet input[aria-label="이름"]', '독서 모임'); await A.click('.sheet .btn.pri:has-text("방 열기")');
await A.waitForSelector('.chat[data-type="open"] .composer-ta', { timeout: 12000 }); await A.fill('.composer-ta', '오픈채팅 첫 글'); await A.keyboard.press('Enter');
await B.goto(BASE + '/purpletalk/app/#/open'); await B.waitForSelector('.li:has-text("독서 모임")', { timeout: 10000 }); await B.click('.li:has-text("독서 모임")'); await B.click('.sheet .btn.pri'); 
await B.waitForSelector('.chat[data-type="open"] .msg .txt:has-text("오픈채팅 첫 글")', { timeout: 10000 }); check('오픈채팅: 목록→입장→글 확인', true);
await A.screenshot({ path: SHOT + '/open.png' });

// ---- 8. 설정/프로필 편집 ----
await A.goto(BASE + '/purpletalk/app/#/me'); await A.waitForSelector('.settings'); check('설정: 요금제 표', (await A.locator('.perks tr').count()) >= 8);
await A.click('.set-head .btn.pri'); await A.fill('.sheet input[aria-label="이름"]', '가나다 수정'); await A.fill('.sheet input[aria-label="상태 메시지"]', '공부 중 📚'); await A.click('.sheet .btn.pri:has-text("저장")');
await A.waitForSelector('.set-me h1:has-text("가나다 수정")', { timeout: 8000 }); check('프로필 편집 저장', true);
await A.screenshot({ path: SHOT + '/settings.png' });

// ---- 9. 모바일 배치 ----
const M = await user('모바일유저', { mobile: true }); await openApp(M); await M.waitForSelector('.tabs-b');
check('모바일 배치(하단 탭)', (await M.evaluate(() => document.documentElement.dataset.layout)) === 'm' && (await M.locator('.tabs-b .tab').count()) === 4);
await M.screenshot({ path: SHOT + '/m-home.png' });
await M.evaluate((u) => { location.hash = '#/dm/' + u; }, bUid); await M.waitForSelector('.chat .composer-ta'); check('모바일: 채팅은 전체 화면 + 하단 탭 숨김', (await M.locator('.tabs-b').isVisible()) === false);
await M.screenshot({ path: SHOT + '/m-chat.png' }); await M.click('.chat-head button[aria-label="뒤로"]'); await M.waitForSelector('.tabs-b'); check('모바일: 뒤로 → 목록', true);
await M.goto(BASE + '/purpletalk/app/#/me'); await M.waitForSelector('.settings'); await M.screenshot({ path: SHOT + '/m-settings.png' });

} catch (e) { fail++; bad.push('ABORT: ' + String(e.message).split('\n').slice(0, 3).join(' | ')); }
console.log(`\n통과 ${pass} · 실패 ${fail}`); bad.forEach((b) => console.log(b));
console.log('--- 브라우저 오류 ' + errors.length + '건'); [...new Set(errors)].slice(0, 25).forEach((e) => console.log(e));
await browser.close(); process.exit(fail || errors.length ? 1 : 0);

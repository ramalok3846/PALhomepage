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
  await ctx.addInitScript(() => { const re = /(^|[^\w가-힣])(null|undefined|NaN)([^\w가-힣]|$)/; const seen = new Set(); const scan = (n) => { if (!n) return; const w = document.createTreeWalker(n.nodeType === 3 ? n.parentNode || document : n, NodeFilter.SHOW_TEXT); let x; while ((x = w.nextNode())) { const v = x.nodeValue || ''; if (re.test(v) && !(x.parentElement && x.parentElement.closest('.bubble,.txt,.m-body'))) { const k = v.trim().slice(0, 60); if (!seen.has(k)) { seen.add(k); console.error('PT-JUNK 화면에 ' + k + ' 글자가 보여요 (' + location.hash + ')'); } } } }; new MutationObserver((ms) => ms.forEach((m) => { m.addedNodes.forEach(scan); if (m.type === 'characterData') scan(m.target); })).observe(document, { subtree: true, childList: true, characterData: true }); });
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

const acceptRing = async (p, who, caller) => {
  try { await p.click('.ring-ov .cbtn.ok', { timeout: 6000 }); }
  catch (e) {
    const ring = await fetch('http://127.0.0.1:9199/pt/ring.json?ns=demo-pt-default-rtdb', { headers: { Authorization: 'Bearer owner' } }).then((r) => r.text()).catch(() => '?');
    const callState = caller ? await caller.evaluate(async () => { const m = await import('/purpletalk/js/calls.js'); const s = m.Calls.debug(); return s ? JSON.stringify({ connected: s.connectedAt, peers: Object.keys(s.peerData), left: s.left, ringKeys: s.ringKeys }) : 'no-session'; }).catch(() => '?') : '';
    console.log('RING DEBUG', who, 'ov=', await p.locator('.ring-ov').count(), 'ringDB=', ring.slice(0, 300), 'caller=', callState, 'toast=', (await p.locator('.toast-msg').allInnerTexts().catch(() => [])).join('|'));
    throw e;
  }
};

const ownerGet = (p) => fetch('http://127.0.0.1:9199/pt/' + p + '.json?ns=demo-pt-default-rtdb', { headers: { Authorization: 'Bearer owner' } }).then((r) => r.json());
// 방 삭제 보호 흐름: 영향 범위 경고 → 확인 입력 → 비밀번호 재인증 → 삭제
async function destroyFlow(p, name, label) {
  await p.waitForSelector('.sheet[aria-label$="영구 삭제"]', { timeout: 8000 }); await sleep(700);
  const nxt = p.locator('.sheet[aria-label$="영구 삭제"] .btn.danger:has-text("다음")');
  check(label + ': 영향 범위(멤버·메시지)와 복구 불가 경고가 보임', /멤버|참여자/.test(await p.locator('.danger-list').innerText()) && /메시지/.test(await p.locator('.danger-list').innerText()) && /되돌릴 수 없/.test(await p.locator('.sheet[aria-label$="영구 삭제"]').innerText()));
  check(label + ': 확인 전에는 진행 불가', await nxt.isDisabled());
  await p.check('.sheet[aria-label$="영구 삭제"] .check input'); await p.fill('.sheet[aria-label$="영구 삭제"] input[aria-label="이름 확인"]', '다른 이름'); check(label + ': 이름이 다르면 진행 불가', await nxt.isDisabled());
  await p.fill('.sheet[aria-label$="영구 삭제"] input[aria-label="이름 확인"]', name); await nxt.click();
  await p.waitForSelector('.sheet[aria-label="본인 확인"]', { timeout: 10000 }).catch(async (e) => { console.log('DESTROY DEBUG', label, JSON.stringify(await p.evaluate(() => Array.from(document.querySelectorAll('.sheet,.dlg,.toast')).map((x) => (x.getAttribute('aria-label') || x.className) + '|' + x.innerText.replace(/\s+/g, ' ').slice(0, 90)))), 'hash=', await p.evaluate(() => location.hash)); throw e; }); await p.fill('.sheet input[aria-label="현재 비밀번호"]', 'wrong-password'); await p.click('.sheet .btn.pri:has-text("인증하기")');
  await p.waitForSelector('.err-line:has-text("맞지 않아요")', { timeout: 8000 }); check(label + ': 비밀번호가 틀리면 거부', true);
  await p.fill('.sheet input[aria-label="현재 비밀번호"]', 'pw123456'); await p.click('.sheet .btn.pri:has-text("인증하기")');
  await p.waitForSelector('.toast:has-text("삭제했어요")', { timeout: 20000 });
}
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
const A = await user('김가나'); await openApp(A);
await A.waitForSelector('.rail', { timeout: 15000 });
check('앱 부팅(PC 3단)', (await A.evaluate(() => document.documentElement.dataset.layout)) === 'pc');
await A.screenshot({ path: SHOT + '/app-pc-empty.png' });
await A.click('.rail-i.add'); await A.click('.menu-i:has-text("새 팀 공간 만들기")');
await A.fill('.sheet input[aria-label="이름"]', '우리 모임'); await A.click('.sheet .btn.pri:has-text("공간 만들기")');
await A.waitForSelector('.chat .composer-ta', { timeout: 15000 });
check('공간 만들기 → 일반 채널로 이동', /#\/s\/.+\/general/.test(await A.evaluate(() => location.hash)));
const code = await (async () => { await A.waitForSelector('.bigcode', { timeout: 8000 }); return (await A.locator('.bigcode').innerText()).trim(); })();
check('초대 코드 8자리', /^[A-Z0-9]{8}$/.test(code), code);
await A.keyboard.press('Escape');
await A.fill('.composer-ta', '안녕하세요! 첫 메시지예요 😀'); await A.keyboard.press('Enter');
await A.waitForSelector('.msg.me .txt:has-text("첫 메시지")', { timeout: 8000 }); check('메시지 전송·표시', true);
await A.screenshot({ path: SHOT + '/app-pc-chat.png' });

// ---- 3. 사용자 B: 초대 링크로 참여 ----
const B = await user('이다라'); await openApp(B, '#/join/' + code);
await B.waitForSelector('.dlg:has-text("공간에 참여할까요")', { timeout: 15000 }); await B.click('.dlg .btn.pri');
await B.waitForSelector('.rail-i.sp', { timeout: 15000 }); await B.goto(BASE + '/purpletalk/app/#/teams'); await B.waitForSelector('.li:has-text("우리 모임")', { timeout: 10000 });
await B.click('.li:has-text("우리 모임")'); await B.waitForSelector('.li.ch:has-text("일반")', { timeout: 8000 }); await B.click('.li.ch:has-text("일반")');
await B.waitForSelector('.msg .txt:has-text("첫 메시지")', { timeout: 10000 }); check('B: 공간 참여 + A 메시지 수신', true);
await B.fill('.composer-ta', '반가워요 @김가나 !'); await B.keyboard.press('Enter');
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


// ---- 투표 · 공지 · 톡게시판 · 예약 메시지 상세 ----
await A.click('.comp-btn >> nth=0'); await A.click('.menu-i:has-text("투표")'); await A.fill('.sheet input[aria-label="투표 질문"]', '점심 뭐 먹을까요'); await A.fill('.sheet input[aria-label="보기 1"]', '김밥'); await A.fill('.sheet input[aria-label="보기 2"]', '라면'); await A.click('.sheet .btn.pri:has-text("투표 올리기")');
await B.waitForSelector('.poll .poll-o:has-text("김밥")', { timeout: 8000 }); check('투표: 상대 화면에 표시', true);
await B.click('.poll .poll-o:has-text("라면")'); await A.waitForSelector('.poll .poll-o:has-text("라면"):has-text("1표")', { timeout: 8000 }); check('투표: 표가 실시간으로 집계됨', true);
await A.click('.poll .btn:has-text("투표 마감")'); await A.click('.dlg .btn.pri'); await B.waitForSelector('.poll.closed', { timeout: 8000 }); check('투표 마감 → 상대 화면에서 투표 불가', (await B.locator('.poll .poll-o:disabled').count()) === 2);
await A.hover('.msg.me .bubble >> nth=0'); await A.click('.msg.me .m-more >> nth=0'); await A.click('.menu-i:has-text("공지로 고정")');
await B.waitForSelector('.pinbar:not([hidden])', { timeout: 8000 }); check('공지: 상대 화면 상단에 표시', true);
await B.click('.pinbar .pin-t'); await B.waitForSelector('.sheet .notice-box'); check('공지 상세 보기', true); await B.keyboard.press('Escape');
await A.click('.ch-act button[aria-label="더보기"]'); await A.click('.menu-i:has-text("톡게시판")'); await A.click('.sheet .btn.pri:has-text("글쓰기")'); await A.fill('.sheet input[aria-label="제목"]', '모임 안내'); await A.fill('.sheet textarea[aria-label="내용"]', '이번 주 일정입니다'); await A.click('.sheet .btn.pri:has-text("올리기")'); await A.waitForSelector('.bd-post h3:has-text("모임 안내")'); check('톡게시판: 글 올리기', true);
await B.click('.ch-act button[aria-label="더보기"]'); await B.click('.menu-i:has-text("톡게시판")'); await B.click('.bd-i:has-text("모임 안내")'); await B.fill('.sheet input[aria-label="댓글"]', '확인했어요'); await B.click('.sheet .btn.pri:has-text("등록")');
await A.waitForSelector('.bd-c:has-text("확인했어요")', { timeout: 8000 }); check('톡게시판: 댓글 실시간 반영', true); await A.keyboard.press('Escape'); await B.keyboard.press('Escape');
await A.click('.ch-act button[aria-label="더보기"]'); await A.click('.menu-i:has-text("예약 메시지")'); await A.waitForSelector('.sch-i:has-text("예약된 메시지")'); check('예약 메시지 상세 목록(시각·남은 시간·내용)', /뒤 전송/.test(await A.locator('.sch-i').first().innerText()));
await A.click('.sch-i .btn:has-text("지금 보내기")'); await B.waitForSelector('.txt:has-text("예약된 메시지")', { timeout: 10000 }); check('예약 메시지 지금 보내기 → 상대에게 도착', true); await A.keyboard.press('Escape');

// ---- 화면 순회: 주요 화면을 모두 열어 봐요 (null/undefined 글자 감시기가 켜져 있어요) ----
await A.click('.side-act button[aria-label="공간 설정"]'); await A.waitForSelector('.tabs button');
for (const n of await A.locator('.tabs button').count().then((c) => Array.from({ length: c }, (_, i) => i))) { await A.locator('.tabs button').nth(n).click(); await sleep(350); }
await A.click('.tabs button:has-text("채널")'); await A.click('.sheet .btn:has-text("채널 추가")'); await sleep(300); await A.keyboard.press('Escape'); await A.keyboard.press('Escape');
await A.click('.rail-i[aria-label="알림"]'); await sleep(300); await A.keyboard.press('Escape');
await A.click('.m-av button >> nth=0').catch(() => {}); await sleep(400); await A.keyboard.press('Escape');
await A.goto(BASE + '/purpletalk/app/#/'); await A.waitForSelector('.seg'); await A.click('.side-pad .seg button:has-text("친구")'); await A.waitForSelector('.li.me-row', { timeout: 5000 }).then(() => check('친구 탭을 누르면 친구 목록이 열림', true)).catch(() => check('친구 탭을 누르면 친구 목록이 열림', false)); await A.click('.side-pad .seg button:has-text("채팅")'); await sleep(300); check('채팅 탭으로 돌아가기', (await A.locator('.li.me-row').count()) === 0); await A.goto(BASE + '/purpletalk/app/#/friends'); await A.waitForSelector('.li.me-row'); await sleep(600);
await A.click('.side-act button[aria-label="새 채팅"]'); await A.click('.menu-i:has-text("1:1 채팅")'); await A.fill('.sheet input[type=search]', '이'); await sleep(1000); await A.fill('.sheet input[type=search]', ''); await sleep(500); await A.keyboard.press('Escape');
await A.click('.side-act button[aria-label="새 채팅"]'); await A.click('.menu-i:has-text("그룹채팅 만들기")'); await sleep(600); await A.keyboard.press('Escape');
await A.goto(BASE + '/purpletalk/app/#/teams'); await A.waitForSelector('.li'); await sleep(400); await A.click('.side-act button[aria-label="초대 코드로 참여"]'); await sleep(300); await A.keyboard.press('Escape');
await A.goto(BASE + '/purpletalk/app/#/open'); await A.waitForSelector('.side-h'); await sleep(700); await A.click('.side-act button[aria-label="방 열기"]'); await sleep(300); await A.keyboard.press('Escape');
await A.goto(BASE + '/purpletalk/app/#/me'); await A.waitForSelector('.settings'); await sleep(500); await A.click('.set-head .btn.pri'); await sleep(300); await A.keyboard.press('Escape');
check('화면 순회 완료(공간 정보·채널·알림·프로필·친구·새 채팅·그룹·팀·오픈·설정)', true);

// ---- 4. 1:1 ----
await A.goto(BASE + '/purpletalk/app/#/'); await A.waitForSelector('.side-h');
const bUid = await B.evaluate(() => window.palAuth.currentUser().uid);
await A.evaluate((u) => { location.hash = '#/dm/' + u; }, bUid); await A.waitForSelector('.chat .composer-ta'); await A.fill('.composer-ta', '1:1 인사'); await A.keyboard.press('Enter');
await B.goto(BASE + '/purpletalk/app/#/'); await B.waitForSelector('.li:has-text("김가나")', { timeout: 10000 }); check('B: 1:1 대화 목록 생성 + 안 읽음 표시', (await B.locator('.li.unread').count()) >= 1);
// ---- 안 읽음 숫자 · 읽음 확인 (1:1) ----
await A.waitForSelector('.msg.me:has-text("1:1 인사") .unread-n:has-text("1")', { timeout: 8000 }); check('1:1: 상대가 안 읽은 내 메시지 옆에 안읽음 1 표시', true);
await B.waitForSelector('.li.unread .unum:has-text("1")', { timeout: 10000 }); check('목록: 안 읽은 메시지 개수가 숫자 배지로 보임', true);
await B.click('.li:has-text("김가나")'); await B.waitForSelector('.chat .composer-ta'); await sleep(1200);
await A.waitForFunction(() => !document.querySelector('.msg.me .unread-n'), null, { timeout: 8000 }).then(() => check('1:1: 상대가 읽으면 안읽음 숫자가 사라짐', true)).catch(() => check('1:1: 상대가 읽으면 안읽음 숫자가 사라짐', false));
await A.hover('.msg.me:has-text("1:1 인사") .bubble'); await A.click('.msg.me:has-text("1:1 인사") .m-more'); await A.click('.menu-i:has-text("읽음 확인")'); await A.waitForSelector('.sheet[aria-label="읽음 확인"]');
check('읽음 확인: 읽은 사람 목록에 상대가 보임', /읽은 사람 1명/.test(await A.locator('.sheet[aria-label="읽음 확인"]').innerText()) && /이다라/.test(await A.locator('.sheet[aria-label="읽음 확인"]').innerText())); await A.keyboard.press('Escape');


// ---- 5. 보이스톡 (A → B) : Firebase DB 로 소리 조각 송수신 + 삼성 스타일 기능 ----
const dbg = (p, fn) => p.evaluate(async (src) => { const m = await import('/purpletalk/js/calls.js'); const s = m.Calls.debug(); return (new Function('s', 'return (' + src + ')(s)'))(s); }, fn.toString());
await A.click('.ch-act button[aria-label="음성 통화"]');
await B.waitForSelector('.ring-ov', { timeout: 12000 }); check('B: 전화 벨 화면', true);
await B.screenshot({ path: SHOT + '/ring.png' });
await acceptRing(B, 'B-voice', A);
await A.waitForSelector('.call .tile:not(.self)', { timeout: 12000 });
await A.waitForFunction(() => { const s = document.querySelector('.call-sub'); return s && /\d:\d\d/.test(s.textContent); }, null, { timeout: 25000 }).then(() => check('음성 통화 연결(타이머 동작)', true)).catch(async () => check('음성 통화 연결(타이머 동작)', false, await A.locator('.call-sub').innerText()));
await sleep(6000);
const rxA = await dbg(A, (s) => s.media.rx), rxB = await dbg(B, (s) => s.media.rx);
check('A 가 B 의 목소리 조각을 받음 (rx>0)', rxA > 0, String(rxA)); check('B 가 A 의 목소리 조각을 받음 (rx>0)', rxB > 0, String(rxB));
const lat = await dbg(A, (s) => s.last && s.last.lat); check('소리 지연 측정(<3초)', lat > 0 && lat < 3000, String(lat));
check('9개 기능 버튼(스피커·볼륨·내 소리 차단·녹음·자막·어시스트·키패드·더보기·영상)', (await A.locator('.fn-grid .fn').count()) === 9);
await A.screenshot({ path: SHOT + '/call-voice.png' });
// 내 소리 차단 · 스피커 · 볼륨
await A.click('.fn:has-text("내 소리 차단")'); await sleep(400); check('내 소리 차단 켜짐(상대 화면에 마이크 꺼짐 표시)', (await A.locator('.fn.on:has-text("차단 중")').count()) === 1 && (await B.locator('.tile:not(.self) .tmic:not([hidden])').count()) === 1);
await A.click('.fn:has-text("내 소리 차단")');
await A.click('.fn:has-text("스피커")'); check('스피커 켜짐', (await dbg(A, (s) => s.media.speaker)) === true); await A.click('.fn:has-text("스피커")');
await A.click('.fn:has-text("볼륨")'); await A.waitForSelector('.sheet input[type=range]'); await A.evaluate(() => { const r = document.querySelector('.sheet input[type=range]'); r.value = 150; r.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200);
check('볼륨 150%', Math.abs((await dbg(A, (s) => s.media.volume)) - 1.5) < 0.01); await A.keyboard.press('Escape');
// 키패드
await A.click('.fn:has-text("키패드")'); await A.click('.kp-k:has-text("5")'); await A.click('.kp-k:has-text("#")');
await B.waitForSelector('.call-flash:not([hidden])', { timeout: 8000 }); check('키패드: 상대 화면에 눌린 숫자 표시', /키패드/.test(await B.locator('.call-flash').innerText()));
check('키패드: 내 화면에 입력 표시', /5#/.test(await A.locator('.kp-disp').innerText())); await A.click('.kp-close');
// 녹음 (모두에게 표시)
await A.click('.fn:has-text("녹음")'); await A.click('.dlg .btn.pri'); await sleep(1200);
check('녹음: 상대 화면에도 REC 표시', (await B.locator('.cb.rec').count()) === 1 && (await A.locator('.cb.rec').count()) === 1);
await sleep(2500); const dl = A.waitForEvent('download', { timeout: 10000 }); await A.click('.fn:has-text("녹음")'); const d = await dl.catch(() => null); console.log('REC DEBUG toast=', await A.locator('.toast').innerText().catch(() => ''), 'state=', await dbg(A, (s) => JSON.stringify({ rec: s.rec, chunks: s.media.recChunks && s.media.recChunks.length })));
check('녹음 파일 저장(다운로드)', !!d && /purpletalk-call/.test(d ? d.suggestedFilename() : ''), d ? d.suggestedFilename() : 'none');
// 통화 자막: 요청 → 상대가 허용 → 자막 도착
await A.click('.fn:has-text("통화 자막")'); await sleep(800);
const askShown = (await B.locator('.dlg:has-text("통화 자막 요청")').count()) === 1; check('자막: 상대에게 허용 요청이 뜸(음성 인식 지원 시)', askShown || !(await B.evaluate(() => !!(window.SpeechRecognition || window.webkitSpeechRecognition))));
if (askShown) await B.click('.dlg .btn:has-text("허용 안 함")');
await dbg(B, (s) => s.media.sendCaption('안녕하세요 자막 테스트', true)); await A.waitForSelector('.cap-l:has-text("자막 테스트")', { timeout: 8000 }); check('자막: 상대 말이 글자로 표시', true);
await A.click('.fn:has-text("자막 켜짐")');
// 통화 어시스트
await A.click('.fn:has-text("통화 어시스트")'); await A.waitForSelector('.sheet:has-text("소음 제거")'); check('어시스트: 소음·에코·자동 볼륨·메모 항목', (await A.locator('.sheet .switch').count()) >= 4 && (await A.locator('.sheet textarea').count()) === 1);
await A.keyboard.press('Escape');
// 더보기: 통화 정보 · 보류
await A.click('.fn:has-text("더보기")'); await A.click('.more-i:has-text("통화 정보")'); await A.waitForSelector('.sheet:has-text("소리 지연")'); await sleep(1200); check('더보기: 통화 정보(KB/s 표시)', /KB\/s/.test(await A.locator('.sheet').innerText())); await A.keyboard.press('Escape');
await A.click('.fn:has-text("더보기")'); await A.click('.more-i:has-text("보류")'); await sleep(900); check('보류: 상대 화면에 보류 표시', (await B.locator('.tile.held').count()) === 1); await A.click('.fn:has-text("더보기")'); await A.click('.more-i:has-text("보류 풀기")'); await sleep(500);
// 통화 중 영상 켜기 → 상대에게 프레임 도착
await B.click('.fn:has-text("영상 통화")'); await A.waitForSelector('.tile:not(.self).has-frame', { timeout: 15000 });
const src = await A.evaluate(() => document.querySelector('.tile:not(.self) img.vid').src.slice(0, 22)); check('통화 중 카메라 켜기 → 상대에게 영상 프레임 도착(JPEG)', src === 'data:image/jpeg;base64');
await A.screenshot({ path: SHOT + '/call-upgraded.png' });
await A.click('.cbtn.end'); await sleep(1500);
check('통화 종료 → 양쪽 화면 정리', (await A.locator('.call').count()) === 0 && (await B.locator('.call').count()) === 0);
await A.waitForSelector('.sysmsg:has-text("음성 통화")', { timeout: 8000 }).then(() => check('통화 기록이 대화방에 남음', true)).catch(() => check('통화 기록이 대화방에 남음', false));

// ---- 6. 그룹채팅 + 그룹 영상통화 (A, B, C) ----
const C = await user('박마바'); await openApp(C); await C.waitForSelector('.side-h');
const cUid = await C.evaluate(() => window.palAuth.currentUser().uid);
await A.goto(BASE + '/purpletalk/app/#/'); await A.waitForSelector('.side-h');
await A.click('.side-act button[aria-label="새 채팅"]'); await A.click('.menu-i:has-text("그룹채팅 만들기")');
await A.fill('.sheet input[type=search]', '이다'); await A.waitForSelector('.pick-row:has-text("이다라")', { timeout: 8000 }); await A.click('.pick-row:has-text("이다라")');
await A.fill('.sheet input[type=search]', '박마'); await A.waitForSelector('.pick-row:has-text("박마바")', { timeout: 8000 }).catch(async (e) => { console.log('PICK DEBUG', await A.evaluate(async () => { const m = await import('/purpletalk/js/panels.js'); try { return JSON.stringify((await m.searchUsers('박마')).map((u) => u.name)); } catch (e) { return 'ERR ' + e.message; } }), await C.evaluate(async () => { const m = await import('/purpletalk/js/db.js'); const v = await m.val('users/' + window.palAuth.currentUser().uid); return JSON.stringify(v); })); await A.screenshot({ path: SHOT + '/debug-pick.png' }); throw e; }); await A.click('.pick-row:has-text("박마바")');
await A.click('.sheet .btn.pri:has-text("다음")'); await A.fill('.sheet input[aria-label="이름"]', '모둠 토론'); await A.click('.sheet .btn.pri:has-text("그룹 만들기")');
await A.waitForSelector('.chat[data-type="gr"] .composer-ta', { timeout: 12000 }); check('그룹채팅 생성', true);
await A.fill('.composer-ta', '모둠 톡방입니다'); await A.keyboard.press('Enter');
await B.goto(BASE + '/purpletalk/app/#/'); await B.waitForSelector('.li:has-text("모둠 토론")', { timeout: 10000 }); await C.goto(BASE + '/purpletalk/app/#/'); await C.waitForSelector('.li:has-text("모둠 토론")', { timeout: 10000 });
check('초대받은 B·C 목록에 그룹 표시', true);
await B.click('.li:has-text("모둠 토론")'); await B.waitForSelector('.msg .txt:has-text("모둠 톡방")', { timeout: 8000 });
await A.waitForSelector('.msg.me:has-text("모둠 톡방입니다") .unread-n:has-text("1")', { timeout: 8000 }); check('그룹: 3명 중 한 명이 읽으면 안읽음 2 → 1', true); await A.screenshot({ path: SHOT + '/unread-count.png' });
await C.click('.li:has-text("모둠 토론")'); await C.waitForSelector('.msg .txt:has-text("모둠 톡방")', { timeout: 8000 });
await A.waitForFunction(() => !document.querySelector('.msg.me .unread-n'), null, { timeout: 8000 }).then(() => check('그룹: 모두 읽으면 안읽음 숫자가 사라짐', true)).catch(() => check('그룹: 모두 읽으면 안읽음 숫자가 사라짐', false));

await A.click('.ch-act button[aria-label="영상 통화"]');
await B.waitForSelector('.ring-ov', { timeout: 12000 }); await C.waitForSelector('.ring-ov', { timeout: 12000 }); check('그룹 통화: 모든 멤버에게 벨', true);
await acceptRing(B, 'B-group', A); await acceptRing(C, 'C-group', A);
const allConnected = async (p, n) => p.waitForFunction((n) => document.querySelectorAll('.tile:not(.self).has-frame').length >= n, n, { timeout: 40000 });
await allConnected(A, 2).then(() => check('그룹 영상 통화: A 가 B·C 영상 수신', true)).catch(() => check('그룹 영상 통화: A 가 B·C 영상 수신', false));
await allConnected(B, 2).then(() => check('그룹 영상 통화: B 가 A·C 영상 수신', true)).catch(() => check('그룹 영상 통화: B 가 A·C 영상 수신', false));
await allConnected(C, 2).then(() => check('그룹 영상 통화: C 가 A·B 영상 수신', true)).catch(() => check('그룹 영상 통화: C 가 A·B 영상 수신', false));
const rx3 = await dbg(A, (s) => s.media.rx); check('그룹 통화: 소리·영상 데이터 수신', rx3 > 0, String(rx3));
await sleep(1500); await A.screenshot({ path: SHOT + '/call-group.png' });
check('참가자 수 표시', /3명/.test(await text(A, '.call-n')));
await C.click('.cbtn.end'); await sleep(1200); check('한 명이 나가도 통화 유지', (await A.locator('.call').count()) === 1 && (await A.locator('.tile').count()) === 2);
await B.click('.cbtn.end'); await sleep(800); await A.click('.cbtn.end'); await sleep(1000);
// ---- 그룹: 나가기 · 다시 초대 안 받기 · 초대하기 ----
await B.click('.chat[data-type="gr"] .ch-act button[aria-label="더보기"]'); await B.click('.menu-i:has-text("채팅방 나가기")'); await B.click('.dlg label.check input'); await B.click('.dlg .btn.danger');
await B.waitForSelector('.side-h'); await sleep(900); check('그룹 나가기 → 내 목록에서 사라짐', (await B.locator('.li:has-text("모둠 토론")').count()) === 0);
const inviteB = async () => { await A.click('.chat[data-type="gr"] .ch-act button[aria-label="더보기"]'); await A.click('.menu-i:has-text("초대하기")'); await A.fill('.sheet input[type=search]', '이다'); await A.waitForSelector('.pick-row:has-text("이다라")', { timeout: 8000 }); await A.click('.pick-row:has-text("이다라")'); await A.click('.sheet .btn.pri:has-text("초대")'); };
await inviteB(); await A.waitForSelector('.toast.err', { timeout: 8000 }); check('다시 초대 안 받기: 초대가 거부됨', /초대할 수 없어요/.test(await A.locator('.toast').innerText()));
await B.goto(BASE + '/purpletalk/app/#/me'); await B.waitForSelector('.srow:has-text("모둠 토론")', { timeout: 8000 }); await B.click('.srow:has-text("모둠 토론") .btn:has-text("해제")'); await sleep(700);
await sleep(2800); await inviteB(); await sleep(1200);
await B.goto(BASE + '/purpletalk/app/#/'); await B.waitForSelector('.li:has-text("모둠 토론")', { timeout: 10000 }); check('초대 차단 해제 후 다시 초대하기 성공', true);
// ---- 방 관리: 등급 · 방 설정 · 채팅 금지 · 내보내기 구분 ----
{
  const gid0 = (await A.evaluate(() => location.hash)).split('/')[2];
  await A.click('.chat[data-type="gr"] .ch-act button[aria-label="정보"]'); await A.click('.sheet .btn:has-text("방 관리")'); await A.waitForSelector('.sheet:has-text("그룹 관리")');
  await A.click('.sheet .tabs button:has-text("등급·역할")'); await A.click('.sheet .btn:has-text("등급 만들기")'); await A.fill('.sheet input[aria-label="등급 이름"]', '진행자');
  await A.locator('.sheet label.perm:has-text("공지 등록") input').check(); await A.locator('.sheet label.perm:has-text("채팅 금지") input').check(); await A.click('.sheet .btn.pri:has-text("저장")'); await sleep(900);
  check('방 관리: 등급이 만들어짐', Object.values((await ownerGet('groups/' + gid0 + '/roles')) || {}).some((r) => r.n === '진행자' && r.p && r.p.notice && r.p.mute));
  await A.click('.sheet .tabs button:has-text("멤버")'); await A.locator('.sheet:has-text("그룹 관리") .mrow:has-text("이다라") button[aria-label="관리"]').click(); await A.click('.menu-i:has-text("등급 · 진행자")'); await sleep(900);
  const bUid = await B.evaluate(() => window.palAuth.currentUser().uid); const recB = await ownerGet('gm/' + gid0 + '/' + bUid);
  check('방 관리: 멤버에게 등급을 지정함', recB && recB.rid === 'r0' && recB.role === 'member', JSON.stringify(recB));
  await B.addInitScript(() => window.addEventListener('unhandledrejection', (e) => console.warn('UNH ' + (e.reason && (e.reason.stack || e.reason.message || e.reason))))); B.on('console', (m) => { if (/UNH/.test(m.text())) console.log(m.text().slice(0, 500)); }); B.on('pageerror', (e) => console.log('PAGEERR', e.message, (e.stack || '').split('\n').slice(0, 3).join(' | '))); await B.goto(BASE + '/purpletalk/app/#/g/' + gid0); await B.reload(); await sleep(4000); console.log('DBG', gid0, await B.evaluate(() => location.hash + ' | ' + document.body.innerText.slice(0, 200).replace(/\n/g, ' '))); await B.waitForSelector('.chat[data-type="gr"]'); await B.click('.chat[data-type="gr"] .ch-act button[aria-label="정보"]'); await B.waitForSelector('.sheet:has-text("그룹채팅 정보")');
  check('방 관리: 등급을 받은 사람에게 「방 관리」 버튼이 보임', (await B.locator('.sheet .btn:has-text("방 관리")').count()) === 1);
  await B.click('.sheet .btn:has-text("방 관리")'); await B.waitForSelector('.sheet:has-text("그룹 관리")');
  check('방 관리: 등급 담당자에게는 등급·방 설정 탭이 없음', (await B.locator('.sheet .tabs button:has-text("방 설정")').count()) === 0);
  await B.keyboard.press('Escape'); await B.keyboard.press('Escape');
  // 방 설정: 투표를 「권한 있는 사람만」 으로
  await A.click('.sheet .tabs button:has-text("방 설정")'); await A.locator('.sheet .row-fld:has-text("투표 만들기") select').selectOption('mod'); await A.click('.sheet .btn.pri:has-text("저장")'); await sleep(900);
  check('방 설정: 저장됨', (await ownerGet('groups/' + gid0 + '/cfg/poll')) === 'mod');
  await A.click('.sheet .tabs button:has-text("멤버")');
  // 내보내기 구분: 두 가지 선택지
  await A.locator('.sheet:has-text("그룹 관리") .mrow:has-text("이다라") button[aria-label="관리"]').click(); await A.click('.menu-i:has-text("내보내기…")'); await A.waitForSelector('.sheet:has-text("내보내기")');
  check('내보내기: 「그냥 내보내기」 와 「재진입 차단 내보내기」 가 구분됨', (await A.locator('.sheet .btn:has-text("그냥 내보내기")').count()) === 1 && (await A.locator('.sheet .btn:has-text("재진입 차단 내보내기")').count()) === 1);
  await A.keyboard.press('Escape');
  // 채팅 금지
  await A.locator('.sheet:has-text("그룹 관리") .mrow:has-text("이다라") button[aria-label="관리"]').click(); await A.click('.menu-i:has-text("채팅 금지…")'); await A.click('.sheet .btn:has-text("10분")'); await sleep(1200);
  check('채팅 금지: 기록됨', !!(await ownerGet('mute/gr/' + gid0 + '/' + bUid)));
  await B.reload(); await B.waitForSelector('.chat[data-type="gr"] .composer-ta'); await sleep(900);
  check('채팅 금지: 입력창이 잠김', await B.locator('.chat[data-type="gr"] .composer-ta').isDisabled());
  await A.click('.sheet .tabs button:has-text("차단·금지")'); await A.click('.sheet .btn:has-text("금지 해제")'); await sleep(900);
  check('채팅 금지: 해제됨', (await ownerGet('mute/gr/' + gid0 + '/' + bUid)) == null);
  await A.keyboard.press('Escape'); await B.goto(BASE + '/purpletalk/app/#/'); await sleep(600);
}
// ---- 그룹 삭제: 만든 사람만 · 경고 · 재인증 · 관련 기록 정리 ----
const gidNow = (await A.evaluate(() => location.hash)).split('/')[2];
await B.goto(BASE + '/purpletalk/app/#/g/' + gidNow); await B.waitForSelector('.chat[data-type="gr"]'); await B.click('.chat[data-type="gr"] .ch-act button[aria-label="정보"]'); await B.waitForSelector('.sheet:has-text("그룹채팅 정보")');
check('그룹 삭제: 만든 사람이 아니면 삭제 버튼이 없음', (await B.locator('.sheet .btn:has-text("그룹 삭제")').count()) === 0 && (await B.locator('.sheet .btn:has-text("그룹 나가기")').count()) === 1); await B.keyboard.press('Escape');
await A.click('.chat[data-type="gr"] .ch-act button[aria-label="정보"]'); await A.click('.sheet .btn:has-text("그룹 삭제")'); await destroyFlow(A, '모둠 토론', '그룹 삭제');
await sleep(1500); const gLeft = [await ownerGet('gmsg/' + gidNow), await ownerGet('bd/gr/' + gidNow), await ownerGet('groups/' + gidNow), await ownerGet('gm/' + gidNow)];
check('그룹 삭제: 메시지·게시판·멤버 기록이 모두 정리됨', gLeft.every((v) => v == null), JSON.stringify(gLeft).slice(0, 80));
await B.goto(BASE + '/purpletalk/app/#/'); await B.waitForSelector('.side-h'); await sleep(900); check('그룹 삭제: 다른 멤버 목록에서도 사라짐', (await B.locator('.li:has-text("모둠 토론")').count()) === 0);



// ---- 7. 오픈채팅 ----
await A.goto(BASE + '/purpletalk/app/#/open'); await A.waitForSelector('.side-h');
await A.click('.side-act button[aria-label="방 열기"]'); await A.fill('.sheet input[aria-label="이름"]', '독서 모임'); await A.click('.sheet .btn.pri:has-text("방 열기")');
await A.waitForSelector('.chat[data-type="open"] .composer-ta', { timeout: 12000 }); await A.fill('.composer-ta', '오픈채팅 첫 글'); await A.keyboard.press('Enter');
await B.goto(BASE + '/purpletalk/app/#/open'); await B.waitForSelector('.li:has-text("독서 모임")', { timeout: 10000 }); await B.click('.li:has-text("독서 모임")'); await B.click('.sheet .btn.pri'); 
await B.waitForSelector('.chat[data-type="open"] .msg .txt:has-text("오픈채팅 첫 글")', { timeout: 10000 }); check('오픈채팅: 목록→입장→글 확인', true);
await B.goto(BASE + '/purpletalk/app/#/open'); await B.waitForSelector('.side-h'); await sleep(800); check('오픈채팅 목록에 null 글자가 없음', !/null/.test(await B.locator('.side').innerText()));
await A.screenshot({ path: SHOT + '/open.png' });


// ---- 1:1 나가기 ----
await A.goto(BASE + '/purpletalk/app/#/dm/' + bUid); await A.waitForSelector('.chat .composer-ta'); await A.click('.ch-act button[aria-label="더보기"]'); await A.click('.menu-i:has-text("채팅방 나가기")'); await A.click('.dlg .btn.danger'); await A.waitForSelector('.side-h'); await sleep(900);
check('1:1 나가기 → 목록에서 사라짐', (await A.locator('.li:has-text("이다라")').count()) === 0);
await A.goto(BASE + '/purpletalk/app/#/dm/' + bUid); await A.waitForSelector('.chat .composer-ta'); await sleep(900); check('1:1 나가기 → 지난 대화가 내 화면에서 사라짐', (await A.locator('.msg').count()) === 0);

// ---- 오픈채팅·공간 삭제 ----
await A.goto(BASE + '/purpletalk/app/#/open'); await A.waitForSelector('.li:has-text("독서 모임")'); const oidNow = null; await A.click('.li:has-text("독서 모임")'); await A.waitForSelector('.chat[data-type="open"]');
const oid2 = (await A.evaluate(() => location.hash)).split('/')[2]; await A.click('.chat[data-type="open"] .ch-act button[aria-label="정보"]'); await A.click('.sheet .btn:has-text("방 삭제")'); await destroyFlow(A, '독서 모임', '오픈채팅 삭제');
await sleep(1500); const oLeft = [await ownerGet('om/' + oid2), await ownerGet('bd/op/' + oid2), await ownerGet('open/' + oid2), await ownerGet('openMembers/' + oid2)]; check('오픈채팅 삭제: 관련 기록이 모두 정리됨', oLeft.every((v) => v == null), JSON.stringify(oLeft).slice(0, 80));
await B.goto(BASE + '/purpletalk/app/#/teams'); await B.waitForSelector('.li:has-text("우리 모임")'); await B.click('.li:has-text("우리 모임")'); await B.click('.side-act button[aria-label="공간 설정"]'); await B.waitForSelector('.tabs button');
check('공간 삭제: 소유자가 아니면 공간 설정(삭제) 탭이 없음', (await B.locator('.tabs button:has-text("공간 설정")').count()) === 0); await B.keyboard.press('Escape');
await A.goto(BASE + '/purpletalk/app/#/teams'); await A.waitForSelector('.li:has-text("우리 모임")'); await A.click('.li:has-text("우리 모임")'); await A.waitForSelector('.li.ch'); const sidNow = (await A.evaluate(() => location.hash)).split('/')[2];
await A.click('.side-act button[aria-label="공간 설정"]'); await A.click('.tabs button:has-text("공간 설정")'); await A.click('.danger-zone .btn:has-text("공간 삭제")'); await destroyFlow(A, '우리 모임', '공간 삭제');
await sleep(2000); const sLeft = [await ownerGet('cm/' + sidNow), await ownerGet('bd/ch/' + sidNow), await ownerGet('spaces/' + sidNow), await ownerGet('members/' + sidNow), await ownerGet('channels/' + sidNow)];
check('공간 삭제: 채널 메시지·게시판·멤버·채널 기록이 모두 정리됨', sLeft.every((v) => v == null), JSON.stringify(sLeft).slice(0, 100));
await B.goto(BASE + '/purpletalk/app/#/teams'); await B.waitForSelector('.side-h'); await sleep(900); check('공간 삭제: 다른 멤버 목록에서도 사라짐', (await B.locator('.li:has-text("우리 모임")').count()) === 0);

// ---- 읽음 표시 설정 ----
await A.goto(BASE + '/purpletalk/app/#/me'); await A.waitForSelector('.settings'); await A.locator('.srow:has-text("읽음 표시") .switch').uncheck(); await sleep(900);
check('설정: 읽음 표시 끄기가 저장됨', (await ownerGet('users/' + (await A.evaluate(() => window.palAuth.currentUser().uid)) + '/rcpt')) === false); await A.locator('.srow:has-text("읽음 표시") .switch').check(); await sleep(700);

// ---- 8. 설정/프로필 편집 ----
await A.goto(BASE + '/purpletalk/app/#/me'); await A.waitForSelector('.settings'); check('설정: 요금제 표', (await A.locator('.perks tr').count()) >= 8);
await A.click('.set-head .btn.pri'); await A.fill('.sheet input[aria-label="이름"]', '김가나 수정'); await A.fill('.sheet input[aria-label="상태 메시지"]', '공부 중 📚'); await A.click('.sheet .btn.pri:has-text("저장")');
await A.waitForSelector('.set-me h1:has-text("김가나 수정")', { timeout: 8000 }); check('프로필 편집 저장', true);
await A.screenshot({ path: SHOT + '/settings.png' });

// ---- 9. 모바일 배치 ----
const M = await user('모바일유저', { mobile: true }); await openApp(M); await M.waitForSelector('.tabs-b');
check('모바일 배치(하단 탭)', (await M.evaluate(() => document.documentElement.dataset.layout)) === 'm' && (await M.locator('.tabs-b .tab').count()) === 4);
await M.screenshot({ path: SHOT + '/m-home.png' });
await M.evaluate((u) => { location.hash = '#/dm/' + u; }, bUid); await M.waitForSelector('.chat .composer-ta'); check('모바일: 채팅은 전체 화면 + 하단 탭 숨김', (await M.locator('.tabs-b').isVisible()) === false);
await M.screenshot({ path: SHOT + '/m-chat.png' }); await M.click('.chat-head button[aria-label="뒤로"]'); await M.waitForSelector('.tabs-b'); check('모바일: 뒤로 → 목록', true);
await M.goto(BASE + '/purpletalk/app/#/me'); await M.waitForSelector('.settings'); await M.screenshot({ path: SHOT + '/m-settings.png' });

} catch (e) { fail++; bad.push('ABORT: ' + String(e.message).split('\n').slice(0, 3).join(' | ') + ' @ ' + (String(e.stack).split('\n').find((l) => /e2e\.mjs:\d+/.test(l)) || '').trim()); }
console.log(`\n통과 ${pass} · 실패 ${fail}`); bad.forEach((b) => console.log(b));
console.log('--- 브라우저 오류 ' + errors.length + '건'); [...new Set(errors)].slice(0, 25).forEach((e) => console.log(e));
await browser.close(); process.exit(fail || errors.length ? 1 : 0);

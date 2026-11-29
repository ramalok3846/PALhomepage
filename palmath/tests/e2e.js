// 통합 테스트(홈페이지 개발 서버 필요: npm run dev → http://localhost:8765)
//  1) PAL 통합 로그인 화면: 주소창에서 ? 파라미터가 사라지고 요청 서비스가 표시되는지
//  2) 시험지 QR → 휴대폰 OMR 답안 제출 → 시험지 화면에서 원격 채점
// 사용: NODE_PATH=$(npm root -g) node palmath/tests/e2e.js [http://localhost:8765] [스크린샷 폴더]
const { chromium } = require('playwright');
const base = (process.argv[2] || 'http://localhost:8765').replace(/\/$/, '');
const out = process.argv[3] || '/tmp/shots-e2e';
require('fs').mkdirSync(out, { recursive: true });
let failed = 0;
const check = (n, c, d) => { if (!c) { failed++; console.log('  ✗', n, d === undefined ? '' : d); } else console.log('  ✓', n); };

// 가짜 DB: 같은 브라우저(localStorage)를 공유하는 두 화면(PC·휴대폰)이 주고받게 해요. 규칙처럼 첫 기록만 인정.
const MOCK = () => {
  window.__palDbMock = true;
  const K = 'mockdb';
  const rd = () => JSON.parse(localStorage.getItem(K) || '{}'), wr = (o) => localStorage.setItem(K, JSON.stringify(o));
  const seg = (p) => p.split('/').filter(Boolean);
  const getAt = (t, p) => { let n = t; for (const k of seg(p)) { if (n === null || typeof n !== 'object' || !(k in n)) return null; n = n[k]; } return n === undefined ? null : n; };
  const setAt = (t, p, v) => { const s = seg(p); let n = t; for (let i = 0; i < s.length - 1; i++) { if (typeof n[s[i]] !== 'object' || n[s[i]] === null) n[s[i]] = {}; n = n[s[i]]; } if (v === null) delete n[s[s.length - 1]]; else n[s[s.length - 1]] = v; };
  window.palDb = {
    get: async (p) => { const v = getAt(rd(), p); return v === null ? null : JSON.parse(JSON.stringify(v)); },
    set: async (p, v) => { const t = rd(); if (/\/omr\/[^/]+\/(meta|answers|result)$/.test(p) || /\/sub\/[^/]+\/[^/]+$/.test(p)) { if (getAt(t, p) !== null) throw new Error('PERMISSION_DENIED'); } setAt(t, p, v); wr(t); },
    update: async (p, v) => { const t = rd(); const cur = getAt(t, p) || {}; setAt(t, p, Object.assign(cur, v)); wr(t); },
    push: async (p, v) => { const t = rd(); const k = 'k' + Date.now() + Math.floor(Math.random() * 1000); setAt(t, p + '/' + k, v); wr(t); return { key: k }; }
  };
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await ctx.addInitScript(() => { localStorage.setItem('palmath:guest', '1'); });
  await ctx.addInitScript(MOCK);
  const errors = [];
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

  console.log('SSO 로그인 화면');
  const login = await ctx.newPage(); login.on('pageerror', (e) => errors.push('LOGIN PAGEERROR ' + e.message));
  const q = new URLSearchParams({ redirect: base + '/palmath/home/', service: 'palmath', handoff: '1' });
  await login.goto(base + '/login?' + q, { waitUntil: 'load' }); await login.waitForSelector('#lg-to:not([hidden])', { timeout: 15000 });
  await login.waitForTimeout(500);
  const u1 = new URL(login.url());
  check('주소창에 ? 파라미터 없음', u1.search === '' && u1.pathname === '/login', login.url());
  const to = await login.locator('#lg-to').innerText();
  check('요청 서비스 이름 표시', /PaLMath/.test(to), to);
  check('돌아갈 곳 표시', /localhost:8765\/palmath\/home\//.test(to), to);
  await login.screenshot({ path: out + '/login-service.png' });
  await login.reload({ waitUntil: 'load' }); await login.waitForSelector('#lg-to:not([hidden])'); await login.waitForTimeout(300);
  check('새로고침해도 요청 정보 유지', /PaLMath/.test(await login.locator('#lg-to').innerText()));
  await login.goto(base + '/login', { waitUntil: 'load' }); await login.waitForSelector('#lg-to:not([hidden])');
  check('직접 /login 을 열면 이전 요청 정보를 쓰지 않음', !/PaLMath/.test(await login.locator('#lg-to').innerText()), await login.locator('#lg-to').innerText());
  // 거짓 서비스 이름: 주소가 맞지 않으면 이름을 보여 주지 않음
  const q2 = new URLSearchParams({ redirect: 'https://evil.ramalok.kr/x', service: 'palmath' });
  await login.goto(base + '/login?' + q2, { waitUntil: 'load' }); await login.waitForSelector('#lg-to:not([hidden])');
  check('주소와 다른 서비스 이름은 표시하지 않음', !/PaLMath/.test(await login.locator('#lg-to').innerText()), await login.locator('#lg-to').innerText());
  await login.close();

  console.log('시험 만들기(복수 단원·상세 설정) → 인쇄 시험지 → QR OMR');
  const cfg = { v: 2, seed: 'OMRTEST', title: '통합 평가', items: [{ level: 'middle', grade: 2, semester: 1, revision: '2022', chapter: '4. 연립일차방정식', n: 6 }, { level: 'middle', grade: 3, semester: 1, revision: '2022', chapter: '3. 이차방정식', n: 6 }], kinds: { choice: 7, short: 3, essay: 2 }, tiers: { 1: 2, 2: 4, 3: 3, 4: 2, 5: 1 }, styles: { many: 2, multi: 1 }, points: { total: 100, mode: 'tier' }, order: 'tier', paper: { school: '테스트중학교', space: 'm', cols: 1, fs: 'm', wm: 'PaLMath', qr: true, key: 'full', fields: ['grade', 'class', 'no', 'name', 'score'] } };
  const enc = await page.evaluate((c) => { return btoa(unescape(encodeURIComponent(JSON.stringify(c)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, cfg).catch(() => null);
  const b64 = Buffer.from(JSON.stringify(cfg), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const exam = base + '/palmath/exam/?go=1&mode=print&code=OMRTEST1&cfg=' + b64;
  await page.goto(exam, { waitUntil: 'load' }); await page.waitForSelector('.omr-qr svg', { timeout: 20000 });
  check('QR 표시', (await page.locator('.omr-qr svg').count()) === 1);
  check('시험지 머리글 QR(작게)', (await page.locator('.paper-view .ph-qr svg').count()) === 1);
  check('워터마크', (await page.locator('.paper-view .wm svg').count()) === 1);
  check('학교명·이름 칸', /테스트중학교/.test(await page.locator('.exam-part .ph').innerText()) && (await page.locator('.exam-part .ph .meta .ln').count()) >= 4);
  check('12문항 + 서술형 줄', (await page.locator('.exam-part .pq').count()) === 12 && (await page.locator('.essay-lines').count()) === 2);
  check('필기 공간', (await page.locator('.exam-part .space').count()) >= 8);
  check('정답과 해설(구조화)', (await page.locator('.keybook .sol-h').count()) > 20 && /출제 의도/.test(await page.locator('.keybook').first().innerText()));
  check('정답 多/보기 多 표시', /정답을 모두 고르시오/.test(await page.locator('.exam-part').innerText()));
  check('최상·킬러 결합형', (await page.locator('.exam-part .sub').count()) >= 3);
  check('이모지/마스코트 없음', (await page.locator('img[src*="rago"]').count()) === 0);
  await page.screenshot({ path: out + '/exam-print-qr.png', fullPage: false });
  const url = await page.locator('.omr-qr').getAttribute('data-url');
  check('QR 주소는 코드만(짧음)', /\/palmath\/omr\/\?c=OMRTEST1$/.test(url), url);

  const phone = await ctx.newPage(); await phone.setViewportSize({ width: 390, height: 800 });
  phone.on('pageerror', (e) => errors.push('PHONE PAGEERROR ' + e.message));
  await phone.goto(url, { waitUntil: 'load' }); await phone.waitForSelector('.login-box', { timeout: 20000 });
  await phone.fill('input[aria-label=이름]', '테스트학생'); await phone.getByRole('button', { name: '이름만 입력하고 계속' }).click();
  await phone.waitForSelector('.info-card'); check('과제 확인 화면', /12문항/.test(await phone.locator('.info-card').innerText()));
  await phone.getByRole('button', { name: '답안 작성 시작' }).click(); await phone.waitForSelector('.orow');
  const n = await phone.locator('.orow').count(); check('OMR 문항 수 = 12', n === 12, String(n));
  // 번호를 누르면 문제가 펼쳐지고 다시 누르면 접힘
  await phone.locator('.orow .no').first().click(); check('번호 누르면 문제 펼침', (await phone.locator('.qview').count()) === 1);
  await phone.locator('.orow .no').first().click(); check('다시 누르면 접힘', (await phone.locator('.qview').count()) === 0);
  const plan = await phone.evaluate(() => { const cfg = PAL.examgen.defaults(JSON.parse(JSON.stringify(window.__cfg || {}))); return null; }).catch(() => null);
  const items = await phone.evaluate(async () => { const m = await PAL.omr.fetchMeta('OMRTEST1'); const cfg = PAL.examgen.defaults(JSON.parse(m.cfg)); return PAL.examgen.build(cfg).items.map((it) => ({ kind: it.q.kind, c: it.q.correct, set: it.q.correctSet, plain: it.q.answerPlain, nch: (it.q.choices || []).length, unit: it.q.unit })); });
  let want = 0;
  for (let i = 0; i < n; i++) {
    const p = items[i], good = i < 8, row = phone.locator('.orow').nth(i);
    if (p.kind === 'essay') continue;
    if (!good) want++;
    if (p.kind === 'short') { const fr = row.locator('.fracin'); const v = good ? p.plain : '99999'; if (await fr.count()) { const m = String(v).match(/^(?:(-?\d+) )?(-?\d+)(?:\/(\d+))?$/); const ins = fr.locator('input'); const cnt = await ins.count(); if (cnt === 3) { await ins.nth(0).fill(m[1] || ''); await ins.nth(1).fill(m[2]); await ins.nth(2).fill(m[3] || ''); } else { await ins.nth(0).fill(m[2]); await ins.nth(1).fill(m[3] || ''); } } else await row.locator('input.si').fill(v); }
    else if (p.kind === 'multi') { for (const k of good ? p.set : [0]) await row.locator('.bub').nth(k).click(); if (!good && p.set.length === 1 && p.set[0] === 0) await row.locator('.bub').nth(1).click(); }
    else await row.locator('.bub').nth(good ? p.c : (p.c + 1) % p.nch).click();
  }
  await phone.screenshot({ path: out + '/omr-phone.png' });
  phone.once('dialog', (d) => d.accept());
  await phone.click('#btnSubmit'); await phone.waitForSelector('.result-hero .score', { timeout: 20000 });
  const pscore = await phone.locator('.result-hero .score').innerText();
  console.log('   휴대폰 점수', pscore.replace(/\s+/g, ' '), '/ 유형', items.map((p) => p.kind[0]).join(''));
  await page.waitForSelector('#omrResult .score', { timeout: 15000 });
  const pcscore = await page.locator('#omrResult .score').innerText();
  check('PC 시험지 화면에서 원격 채점됨(서술형 제외)', pcscore.replace(/\s+/g, '') === pscore.replace(/\s+/g, ''), `${pcscore} vs ${pscore}`);
  check('서술형은 교사 채점으로 표시', /서술형 2문항/.test(await page.locator('#omrResult').innerText()));
  await phone.screenshot({ path: out + '/omr-phone-result.png', fullPage: true });
  await page.screenshot({ path: out + '/exam-remote-graded.png' });
  const dup = await phone.evaluate(async () => { try { await PAL.omr.submit('OMRTEST1', 'x', [1]); return 'accepted'; } catch (e) { return 'rejected'; } });
  check('두 번째 제출은 거부', dup === 'rejected', dup);

  console.log('단체: 학생 코드 로그인 → 과제 제출 → 성적(공개 설정)');
  const org = await ctx.newPage(); org.on('pageerror', (e) => errors.push('ORG PAGEERROR ' + e.message));
  await org.goto(base + '/palmath/student/', { waitUntil: 'load' }); await org.waitForSelector('.login-box');
  const made = await page.evaluate(async () => {
    const orgId = await PAL.org.create('uid1', '테스트학교', 'school');
    const [s] = await PAL.org.addStudents(orgId, [{ name: '김하늘', cls: '2학년 3반', no: 7 }]);
    const cfg = { v: 2, seed: 'ASSIGN01', items: [{ level: 'middle', grade: 2, semester: 1, revision: '2022', chapter: '4. 연립일차방정식', n: 4 }], kinds: { choice: 3, short: 1, essay: 0 }, tiers: { 1: 2, 2: 2, 3: 0, 4: 0, 5: 0 } };
    const items = PAL.examgen.build(cfg).items;
    await PAL.omr.publish('ASSIGN01', Object.assign(PAL.examgen.meta(items, '1단원 확인'), { rev: JSON.stringify({ marks: 'submit', answers: 'never', solutions: 'never' }), stu: true }), cfg);
    await PAL.org.createAssign('uid1', orgId, { title: '1단원 확인', code: 'ASSIGN01', due: 0, cls: '2학년 3반', rev: { marks: 'submit', answers: 'never', solutions: 'never' }, n: 4 });
    return { orgId, code: s.code, plain: items.map((it) => ({ kind: it.q.kind, c: it.q.correct, plain: it.q.answerPlain, nch: (it.q.choices || []).length })) };
  });
  await org.fill('input[aria-label="학생 코드"]', made.code); await org.getByRole('button', { name: '로그인', exact: true }).click();
  await org.waitForSelector('.list-row', { timeout: 15000 }); check('학생 대시보드에 과제 표시', /1단원 확인/.test(await org.locator('.list-row').first().innerText()));
  await org.getByRole('link', { name: '풀기' }).click(); await org.waitForSelector('.info-card');
  check('과제 확인: 정답·해설 비공개 안내', /정답 비공개/.test(await org.locator('.info-card').innerText()) && /해설 비공개/.test(await org.locator('.info-card').innerText()));
  await org.getByRole('button', { name: '답안 작성 시작' }).click(); await org.waitForSelector('.orow');
  for (let i = 0; i < made.plain.length; i++) { const p = made.plain[i], row = org.locator('.orow').nth(i); if (p.kind === 'short') { const ins = row.locator('input'); const m = String(p.plain).match(/^(?:(-?\d+) )?(-?\d+)(?:\/(\d+))?$/); if ((await ins.count()) >= 2) { await ins.nth(0).fill(m[2]); await ins.nth(1).fill(m[3] || ''); } else await ins.first().fill(p.plain); } else await row.locator('.bub').nth(p.c).click(); }
  org.once('dialog', (d) => d.accept()); await org.click('#btnSubmit'); await org.waitForSelector('.result-hero', { timeout: 15000 });
  check('만점 결과', /100|4/.test(await org.locator('.result-hero').innerText()));
  check('정답 비공개 설정 적용(정답 문구 없음)', !/정답: /.test(await org.locator('body').innerText()));
  await org.reload({ waitUntil: 'load' }); await org.waitForSelector('.result-hero', { timeout: 15000 }); check('다시 열어도 결과 화면', true);
  await browser.close();
  console.log(errors.length ? '\nERRORS:\n' + errors.join('\n') : '\nno page errors');
  process.exit(failed || errors.length ? 1 : 0);
})();

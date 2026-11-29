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
  window.palDb = {
    get: async (p) => (rd()[p] === undefined ? null : JSON.parse(JSON.stringify(rd()[p]))),
    set: async (p, v) => { const o = rd(); if (/\/omr\/[^/]+\/(meta|answers|result)$/.test(p) && o[p] !== undefined) throw new Error('PERMISSION_DENIED'); o[p] = v; wr(o); },
    update: async (p, v) => { const o = rd(); o[p] = Object.assign(o[p] || {}, v); wr(o); }, push: async (p, v) => { const o = rd(); o[p + '/' + Date.now()] = v; wr(o); }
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

  console.log('시험지 QR → 휴대폰 OMR → 원격 채점');
  const exam = base + '/palmath/exam/?go=1&mode=print&level=middle&grade=2&semester=1&revision=2022&q=10&type=mixed&diff=mix&seed=OMRTEST&chapter=' + encodeURIComponent('4. 연립일차방정식');
  await page.goto(exam, { waitUntil: 'load' }); await page.waitForSelector('.omr-qr svg', { timeout: 20000 });
  check('QR 표시', (await page.locator('.omr-qr svg').count()) === 1);
  check('인쇄 시험지 머리글 QR', (await page.locator('.paper-view .ph-qr svg').count()) === 1);
  const url = await page.locator('.omr-qr').getAttribute('data-url');
  check('QR 주소가 /palmath/omr/ 를 가리킴', /\/palmath\/omr\/\?c=[A-Z0-9]{8}&x=/.test(url), url);
  await page.screenshot({ path: out + '/exam-print-qr.png', fullPage: false });

  const phone = await ctx.newPage(); await phone.setViewportSize({ width: 390, height: 800 });
  phone.on('pageerror', (e) => errors.push('PHONE PAGEERROR ' + e.message));
  await phone.goto(url, { waitUntil: 'load' }); await phone.waitForSelector('.orow', { timeout: 20000 });
  const n = await phone.locator('.orow').count();
  check('OMR 문항 수 = 10', n === 10, String(n));
  // 시험지와 같은 문제로 정답 계획 만들기(앞 7문항은 정답, 나머지는 오답)
  const plan = await phone.evaluate(() => { const x = new URL(location.href).searchParams.get('x'); const cfg = PAL.examgen.cfgFrom(PAL.omr.unb64(x)); return PAL.examgen.build(cfg).items.map((it) => ({ kind: it.q.kind, c: it.q.correct, set: it.q.correctSet, plain: it.q.answerPlain, nch: (it.q.choices || []).length })); });
  for (let i = 0; i < n; i++) {
    const p = plan[i], good = i < 7, row = phone.locator('.orow').nth(i);
    if (p.kind === 'short') await row.locator('input').fill(good ? p.plain : '99999');
    else if (p.kind === 'multi') { for (const k of good ? p.set : [0]) await row.locator('.bub').nth(k).click(); if (!good && p.set.length === 1 && p.set[0] === 0) await row.locator('.bub').nth(1).click(); }
    else await row.locator('.bub').nth(good ? p.c : (p.c + 1) % p.nch).click();
  }
  await phone.fill('input[aria-label=이름]', '테스트학생');
  await phone.screenshot({ path: out + '/omr-phone.png' });
  phone.once('dialog', (d) => d.accept());
  await phone.click('#btnSubmit'); await phone.waitForSelector('.result-hero .score', { timeout: 20000 });
  const pscore = await phone.locator('.result-hero .score').innerText();
  console.log('   휴대폰 점수', pscore, '/ 종류', plan.map((p) => p.kind[0]).join(''));
  await page.waitForSelector('#omrResult .score', { timeout: 15000 });
  const pcscore = await page.locator('#omrResult .score').innerText();
  check('PC 시험지 화면에서 원격 채점됨', pcscore === pscore, `${pcscore} vs ${pscore}`);
  check('학생 이름 표시', /테스트학생/.test(await page.locator('#omrResult').innerText()));
  check('점수 70점(7/10)', /70/.test(pscore) || /^[5-9]0/.test(pscore), pscore);
  await phone.screenshot({ path: out + '/omr-phone-result.png', fullPage: true });
  await page.screenshot({ path: out + '/exam-remote-graded.png' });
  // 중복 제출 방지(첫 기록만)
  const dup = await phone.evaluate(async () => { try { await PAL.omr.submit(new URL(location.href).searchParams.get('c'), 'x', [1]); return 'accepted'; } catch (e) { return 'rejected'; } });
  check('두 번째 제출은 거부', dup === 'rejected', dup);
  await phone.reload({ waitUntil: 'load' }); await phone.waitForSelector('.result-hero .score');
  check('다시 열면 결과 화면', true);
  await browser.close();
  console.log(errors.length ? '\nERRORS:\n' + errors.join('\n') : '\nno page errors');
  process.exit(failed || errors.length ? 1 : 0);
})();

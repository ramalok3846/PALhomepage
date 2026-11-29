// Playwright 스모크 테스트: 게스트로 주요 화면을 열어 콘솔 에러·렌더링 문제를 확인하고 스크린샷을 남겨요.
// 사용: node tests/smoke.js [baseUrl] [outDir]
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8765/palmath/';
const out = process.argv[3] || '/tmp/shots';
require('fs').mkdirSync(out, { recursive: true });
const IGNORE = /gstatic|firebase|ramalok|pretendard|jsdelivr|net::ERR|Failed to load resource|favicon|identitytoolkit|ERR_(NAME|INTERNET|CONNECTION|TUNNEL|FAILED)/i;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { window.__palDbMock = true; window.palDb = { get: async () => null, set: async () => {}, push: async () => {}, update: async () => {} }; });
  await ctx.addInitScript(() => { localStorage.setItem('palmath:guest', '1'); });
  const errors = []; let failed = 0;
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push('CONSOLE ' + m.text()); });
  const check = async (name, cond, detail) => { if (!cond) { failed++; console.log('  ✗', name, detail || ''); } else console.log('  ✓', name); };
  const shot = (n) => page.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  const wait = (ms) => page.waitForTimeout(ms);

  console.log('landing'); await page.goto(base, { waitUntil: 'load' }); await page.waitForSelector('#sample .qcard', { timeout: 15000 }); await wait(5500);
  await check('sample question rendered', (await page.locator('#sample .qcard').count()) === 1);
  await check('katex rendered', (await page.locator('#sample .katex').count()) > 0);
  await shot('01-landing');

  console.log('home'); await page.goto(base + 'home/', { waitUntil: 'load' }); await page.waitForSelector('.chap', { timeout: 15000 });
  await check('chapters listed', (await page.locator('.chap').count()) > 0);
  await page.getByRole('button', { name: /초등/ }).click(); await page.getByRole('button', { name: '5학년' }).click();
  await check('elementary chapters', (await page.locator('#chapters .chap').count()) === 6, String(await page.locator('#chapters .chap').count()));
  await shot('02-home');

  console.log('study: concept → quiz → practice');
  const sp = new URLSearchParams({ level: 'middle', grade: 3, semester: 1, chapter: '4. 이차함수와 그 그래프 (최대·최소 포함)', revision: '2022' });
  await page.goto(base + 'study/?' + sp, { waitUntil: 'load' }); await page.waitForSelector('.slide', { timeout: 15000 }); await wait(500);
  await check('concept slide + figure', (await page.locator('.slide .figs svg').count()) > 0);
  await shot('03-study-concept');
  for (let i = 0; i < 6; i++) { const b = page.getByRole('button', { name: /확인 퀴즈|다음 개념/ }); if (await b.count()) { await b.first().click(); await wait(150); } if (await page.locator('.qcard').count()) break; }
  await page.waitForSelector('.qcard', { timeout: 5000 });
  async function answerOne(correct) {
    const card = page.locator('.qcard').first();
    if (await card.locator('input[type=text]').count()) await card.locator('input[type=text]').fill(correct ? 'ZZ' : '0');
    else if (await card.locator('input[type=checkbox]').count()) await card.locator('.choice').first().click();
    else await card.locator('.choice').first().click();
    await page.getByRole('button', { name: '정답 확인' }).click(); await wait(150);
    await check('feedback shown', (await page.locator('.feedback:visible').count()) === 1);
    const btn = page.getByRole('button', { name: /다음 문제|결과 보기/ }); await btn.click(); await wait(150);
  }
  await answerOne(); await shot('04-study-feedback-skip');
  await answerOne(); await answerOne();
  await page.getByRole('button', { name: /실전 연습 시작/ }).click(); await page.waitForSelector('.qcard');
  for (let i = 0; i < 10; i++) await answerOne();
  await page.waitForSelector('.result-hero', { timeout: 5000 }); await wait(300);
  await check('result shown', (await page.locator('.result-hero .score').count()) === 1);
  await shot('05-study-result');

  console.log('exam'); await page.goto(base + 'exam/?level=elementary&grade=6&semester=2&revision=2022&chapter=' + encodeURIComponent('6. 원기둥, 원뿔, 구'), { waitUntil: 'load' }); await page.waitForSelector('.card'); await shot('06-exam-setup');
  await page.getByRole('button', { name: /시험 시작/ }).click(); await page.waitForSelector('.qcard', { timeout: 10000 }); await wait(400);
  await check('exam questions', (await page.locator('.qcard').count()) >= 10, String(await page.locator('.qcard').count()));
  await check('exam figure', (await page.locator('.qcard svg').count()) > 0);
  await shot('07-exam-online');
  page.once('dialog', (d) => d.accept()); await page.getByRole('button', { name: /제출하고 채점/ }).click(); await page.waitForSelector('.result-hero'); await shot('08-exam-graded');
  await page.goto(base + 'exam/?go=1&mode=print&level=high&grade=2&semester=2&revision=2022&chapter=' + encodeURIComponent('[미적분Ⅰ] 3. 다항함수의 적분법') + '&q=10&seed=TEST1', { waitUntil: 'load' }); await page.waitForSelector('.paper-view'); await wait(400);
  await check('print view', (await page.locator('.paper-view .pq').count()) === 10);
  await shot('09-exam-print');

  console.log('review / streak / curriculum');
  await page.goto(base + 'review/', { waitUntil: 'load' }); await page.waitForSelector('#wrong'); await wait(500); await check('wrong list has cards', (await page.locator('#wrong .qcard').count()) > 0); await shot('10-review');
  await page.goto(base + 'streak/', { waitUntil: 'load' }); await page.waitForSelector('.badges'); await wait(300); await check('streak heat', (await page.locator('.heat i').count()) > 50); await shot('11-streak');
  await page.goto(base + 'curriculum-info/', { waitUntil: 'load' }); await page.waitForSelector('.chap'); await shot('12-curriculum');

  console.log('mobile'); await page.setViewportSize({ width: 390, height: 800 }); await page.goto(base + 'home/', { waitUntil: 'load' }); await page.waitForSelector('.chap'); await shot('13-mobile-home');
  const sw = await page.evaluate(() => document.documentElement.scrollWidth); await check('no horizontal scroll (mobile)', sw <= 392, String(sw));
  await browser.close();
  console.log(errors.length ? '\nERRORS:\n' + errors.join('\n') : '\nno page errors');
  process.exit(failed || errors.length ? 1 : 0);
})();

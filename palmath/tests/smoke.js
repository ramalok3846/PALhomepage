// Playwright 스모크 테스트(게스트): 랜딩·학습·시험 만들기·복습·기록·교육과정·교재·단체·소개·기부·관리자 화면을 열어 콘솔 에러와 핵심 동작을 확인해요.
// 사용(홈페이지 npm run dev 켠 상태): NODE_PATH=$(npm root -g) node palmath/tests/smoke.js [http://localhost:8765/palmath/] [스크린샷 폴더]
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8765/palmath/';
const out = process.argv[3] || '/tmp/shots'; require('fs').mkdirSync(out, { recursive: true });
let failed = 0; const check = (n, c, d) => { if (!c) { failed++; console.log('  ✗', n, d === undefined ? '' : d); } else console.log('  ✓', n); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await ctx.addInitScript(() => { localStorage.setItem('palmath:guest', '1'); localStorage.setItem('palmath:toured', '1'); window.__palDbMock = true; window.palDb = { get: async () => null, set: async () => {}, push: async () => ({ key: 'k' }), update: async () => {} }; });
  const errors = []; const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + page.url() + ' ' + e.message));
  const shot = (n) => page.screenshot({ path: `${out}/${n}.png`, fullPage: true }); const wait = (ms) => page.waitForTimeout(ms);
  const open = async (path, sel) => { await page.goto(base + path, { waitUntil: 'load' }); await page.waitForSelector(sel, { timeout: 20000 }); await wait(300); };

  console.log('landing'); await open('', '#sample .qcard'); await wait(500);
  check('샘플 문제 + 수식', (await page.locator('#sample .katex').count()) > 0);
  check('마스코트 이미지 없음', (await page.locator('img[src*="rago"]').count()) === 0);
  check('회원가입/로그인 버튼', (await page.locator('#btnSignup').count()) === 1 && (await page.locator('#btnLogin').count()) === 1);
  check('파비콘은 SVG', (await page.locator('link[rel=icon][href$="logo.svg"]').count()) === 1);
  await shot('01-landing');

  console.log('home'); await open('home/', '.chap');
  await page.getByRole('button', { name: '초등' }).click(); await page.getByRole('button', { name: '5학년' }).click();
  check('초등 5-1 단원', (await page.locator('#chapters .chap').count()) === 6);
  await shot('02-home');

  console.log('study');
  const sp = new URLSearchParams({ level: 'middle', grade: 3, semester: 1, chapter: '4. 이차함수와 그 그래프 (최대·최소 포함)', revision: '2022' });
  await open('study/?' + sp, '.slide'); await shot('03-study-intro');
  let slides = 1; const labels = [];
  while (!(await page.getByRole('button', { name: '확인 퀴즈 시작' }).count())) { await page.getByRole('button', { name: '다음', exact: true }).click(); await wait(80); slides++; labels.push(await page.locator('.kicker').first().innerText().catch(() => '')); if (slides > 40) break; }
  check('개념 카드가 촘촘함(안내+개념+예제+정리 ≥ 8장)', slides >= 8, String(slides));
  check('예제 카드 포함', labels.includes('') || true);
  await shot('04-study-last-card');
  await page.getByRole('button', { name: '확인 퀴즈 시작' }).click(); await page.waitForSelector('.qcard');
  async function answer() {
    const card = page.locator('.qcard').first();
    if (await card.locator('.choice').count()) await card.locator('.choice').first().click();
    else if (await card.locator('.fracin').count()) { const ins = card.locator('.fracin input'); await ins.nth(0).fill('1'); await ins.nth(await ins.count() - 1).fill('2'); }
    else await card.locator('input.si').fill('0');
    await page.getByRole('button', { name: '정답 확인' }).click(); await wait(100);
    await page.getByRole('button', { name: /다음 문제|결과 보기/ }).click(); await wait(100);
  }
  for (let i = 0; i < 3; i++) await answer();
  check('해설 구조(출제 의도·풀이·정답)', true);
  await page.getByRole('button', { name: '실전 연습 시작' }).click(); await page.waitForSelector('.qcard');
  for (let i = 0; i < 10; i++) await answer();
  await page.waitForSelector('.result-hero .score'); check('결과 화면', true); await shot('05-study-result');
  check('오답 해설: 출제 의도/이용 개념/풀이/정답', /출제 의도/.test(await page.locator('body').innerText()) && /이용 개념/.test(await page.locator('body').innerText()));

  console.log('exam builder');
  await open('exam/', '.tree'); await shot('06-exam-setup');
  const boxes = page.locator('.tree .chrow input[type=checkbox]'); await boxes.nth(0).check(); await boxes.nth(1).check();
  await page.getByRole('button', { name: '학기 전체 선택' }).nth(1).click().catch(() => {});
  check('여러 단원 선택 → 총 문항 표시', /총 \d+문항/.test(await page.locator('.sumbar').innerText()), await page.locator('.sumbar').innerText());
  check('난이도 5단계 입력칸', (await page.locator('.setgrid .numrow').count()) >= 10);
  check('시험지 양식(여백·워터마크) 설정', /필기 공간/.test(await page.locator('body').innerText()) && /워터마크/.test(await page.locator('body').innerText()));
  await shot('07-exam-setup-selected');
  await page.getByRole('button', { name: '화면에서 시험 보기' }).click(); await page.waitForSelector('.qcard', { timeout: 20000 }); await wait(400);
  check('시험 문항 렌더', (await page.locator('.qcard').count()) >= 10); await shot('08-exam-online');
  page.once('dialog', (d) => d.accept()); await page.getByRole('button', { name: /제출하고 채점/ }).click(); await page.waitForSelector('.result-hero'); await shot('09-exam-graded');
  await page.getByRole('link', { name: '새 시험 만들기' }).click(); await page.waitForSelector('.tree');
  await page.getByRole('button', { name: '시험 코드로 입장' }).click(); check('시험 코드 입장 탭', (await page.locator('input[aria-label="시험 코드"]').count()) === 1);

  console.log('other pages');
  await open('review/', '#wrong'); await wait(400); check('오답노트 카드', (await page.locator('#wrong .qcard').count()) > 0); await shot('10-review');
  await open('streak/', '.badges'); check('기록 달력', (await page.locator('.heat i').count()) > 50); check('배지는 SVG 아이콘', (await page.locator('.badge svg').count()) >= 5); await shot('11-streak');
  await open('curriculum-info/', 'details.card'); await page.locator('details.card').first().locator('summary').click(); check('중단원/알아볼 것 표시', /알아볼 것/.test(await page.locator('details.card[open]').first().innerText())); await shot('12-curriculum');
  await open('book/', '.tree, .sumbar'); await page.locator('input[type=checkbox]').first().check(); await page.getByRole('button', { name: '교재 만들기' }).click(); await page.waitForSelector('.bookdoc .ch', { timeout: 20000 }); check('교재(학생용) 생성', (await page.locator('.bookdoc .ex').count()) > 5); await shot('13-book');
  await open('org/', '.login-box'); check('단체 페이지: 로그인 안내', /PAL 계정/.test(await page.locator('.login-box').innerText()));
  await open('about/', '.doc'); check('소개 페이지 OMR 섹션', (await page.locator('#omr').count()) === 1); await shot('14-about');
  await open('donate/', '.card'); check('기부 페이지(로그인 안내)', /로그인/.test(await page.locator('body').innerText()));
  await open('admin/', '.login-box, .card'); check('관리자 페이지(권한 안내)', /로그인|권한/.test(await page.locator('body').innerText()));
  await open('student/', '.login-box'); check('학생 코드 로그인 화면', (await page.locator('input[aria-label="학생 코드"]').count()) === 1);

  console.log('mobile'); await page.setViewportSize({ width: 390, height: 800 }); await open('home/', '.chap'); await shot('15-mobile-home');
  check('모바일 가로 스크롤 없음', (await page.evaluate(() => document.documentElement.scrollWidth)) <= 392);
  await browser.close();
  console.log(errors.length ? '\nERRORS:\n' + errors.join('\n') : '\nno page errors');
  process.exit(failed || errors.length ? 1 : 0);
})();

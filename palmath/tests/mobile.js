// www/m 자동 연결 테스트(홈페이지 개발 서버 필요: npm run dev → localhost:8765 / m.localhost:8765)
//  PC → localhost(www 역할)에 머물며 상단 메뉴, 폰 → m.localhost 로 이동해 하단 탭 바 화면. 홈에는 PaLMath 바로가기 카드.
const { chromium, devices } = require('playwright');
const base = process.argv[2] || 'http://localhost:8765';
const out = process.argv[3] || '/tmp/shots-m'; require('fs').mkdirSync(out, { recursive: true });
let failed = 0; const check = (n, c, d) => { if (!c) { failed++; console.log('  ✗', n, d === undefined ? '' : d); } else console.log('  ✓', n); };
(async () => {
  const b = await chromium.launch();
  const stub = () => { window.__palDbMock = true; window.palDb = { get: async () => null, set: async () => {}, push: async () => {}, update: async () => {} }; localStorage.setItem('palmath:guest', '1'); };
  console.log('PC');
  const pc = await b.newContext({ viewport: { width: 1200, height: 800 } }); await pc.addInitScript(stub);
  const p1 = await pc.newPage(); await p1.goto(base + '/palmath/home/', { waitUntil: 'load' }); await p1.waitForSelector('.chap', { timeout: 20000 });
  check('PC는 일반 주소에 머묾', new URL(p1.url()).hostname === 'localhost', p1.url());
  check('PC: 하단 탭 바 없음', !(await p1.locator('.tabbar').isVisible()));
  check('PC: 상단 메뉴 보임', await p1.locator('.topbar .nav').isVisible());
  console.log('폰');
  const ph = await b.newContext({ ...devices['iPhone 13'] }); await ph.addInitScript(stub);
  const p2 = await ph.newPage(); await p2.goto(base + '/palmath/home/?x=1', { waitUntil: 'load' }); await p2.waitForSelector('.chap', { timeout: 20000 });
  const u = new URL(p2.url());
  check('폰은 m 주소로 자동 이동', u.hostname === 'm.localhost' && u.pathname === '/palmath/home/', p2.url());
  check('폰: html.is-m', await p2.evaluate(() => document.documentElement.classList.contains('is-m')));
  check('폰: 하단 탭 바 5개', (await p2.locator('.tabbar a').count()) === 5 && (await p2.locator('.tabbar').isVisible()));
  check('폰: 상단 메뉴 숨김', !(await p2.locator('.topbar .nav').isVisible()));
  check('폰: 가로 스크롤 없음', (await p2.evaluate(() => document.documentElement.scrollWidth)) <= 395);
  await p2.screenshot({ path: out + '/m-home.png' });
  await p2.locator('.tabbar a', { hasText: '시험' }).click(); await p2.waitForSelector('h1');
  check('탭으로 이동해도 m 주소 유지', new URL(p2.url()).hostname === 'm.localhost' && /\/palmath\/exam\//.test(p2.url()), p2.url());
  // QR 로 열리는 OMR 주소도 m 으로
  await p2.goto(base + '/palmath/omr/?c=ABCDEFGH', { waitUntil: 'load' }); await p2.waitForTimeout(500);
  check('OMR 답안지도 m 주소에서 열림(코드 유지)', new URL(p2.url()).hostname === 'm.localhost' && new URL(p2.url()).searchParams.get('c') === 'ABCDEFGH', p2.url());
  console.log('홈 바로가기');
  const p3 = await pc.newPage(); await p3.goto(base + '/', { waitUntil: 'load' }); await p3.waitForSelector('#services .svc', { timeout: 20000 });
  check('PC 홈에 PaLMath 카드', (await p3.locator('#services .svc[href="/palmath/"]').count()) === 1);
  // 모바일 홈의 서비스 목록은 관리자가 게시한 홈페이지(RTDB settings/home)가 있으면 그것을 따라가요 → 관리자 > 홈 화면 편집 > 바로가기에 PaLMath 를 추가해야 운영 화면에 보여요.
  const def = await (await fetch(base + '/js/home-default.json')).json();
  check('기본 서비스 목록(home-default.json)에 PaLMath', def.services.items.some((i) => i.id === 'palmath' && i.url === '/palmath/'));
  await b.close(); process.exit(failed ? 1 : 0);
})();

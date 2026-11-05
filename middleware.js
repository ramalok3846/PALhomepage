export const config = {
  matcher: ['/((?!_next|api).*)'],
};
export default function middleware(request) {
  const url = new URL(request.url);
  const host = request.headers.get('host') || '';
  const pathname = url.pathname;
  // 1. 서브도메인 처리: admin.ramalok.kr 접속 시 admin.html 서빙
  if (host.startsWith('admin.')) {
    // 서브도메인에서 루트(/) 또는 /admin으로 들어오면 admin.html로 Rewrite
    if (pathname === '/' || pathname === '/admin' || pathname === '/admin.html') {
      url.pathname = '/admin.html';
      url.search = ''; // 지저분한 URL 파라미터 완전 삭제
      return fetch(url);
    }
  }
  // 1.1. 실제 홈페이지(www.ramalok.kr 등)에서는 /admin 이 열리지 않고, admin 서브도메인으로만 들어올 수 있습니다.
  //      예외: Vercel "미리보기" 배포 주소(배포별 해시 주소·브랜치 주소)에서는 확인용으로 /admin 을 열어 둡니다.
  //      운영(production) 배포에서는 VERCEL_ENV 가 'production' 이라 이 예외가 꺼집니다.
  //      화면 자체는 Firebase 로그인 + admins 등록 계정만 쓸 수 있습니다.
  const vercelEnv = (typeof process !== 'undefined' && process.env && process.env.VERCEL_ENV) || '';
  const isPreviewHost = /^[a-z0-9-]+-(git-[a-z0-9-]+|[a-z0-9]{9})-[a-z0-9-]+\.vercel\.app$/.test(host);
  if (isPreviewHost && (vercelEnv ? vercelEnv === 'preview' : true) && (pathname === '/admin' || pathname === '/admin.html')) {
    return;
  }
  // 1.5. putreceipt는 하위 페이지들이 "login/", "main/" 같은 상대경로로
  //      이동합니다. 슬래시 없는 /putreceipt로 들어오면 그 상대경로가
  //      /putreceipt/login/이 아니라 엉뚱하게 /login/로 풀려버리므로,
  //      먼저 슬래시 있는 /putreceipt/로 리다이렉트해서 기준 경로를 맞춰줍니다.
  if (pathname === '/putreceipt') {
    url.pathname = '/putreceipt/';
    return Response.redirect(url, 308);
  }
  // 1.6. bbald_ai(빨드 AI)도 같은 이유로 슬래시 있는 경로로 기준을 맞춰줍니다.
  if (pathname === '/bbald_ai') {
    url.pathname = '/bbald_ai/';
    return Response.redirect(url, 308);
  }
  // 1.7. /putreceipt나 /bbald_ai 밑에서 한 단계 더 들어간 페이지(예: /putreceipt/main,
  //      /putreceipt/login)도 주소창에 직접 타이핑하면 같은 문제가 생깁니다 — 슬래시가
  //      없으면 그 안의 상대경로(login/, main/ 등)가 한 단계 위로 풀려서 404가 납니다.
  //      마지막 조각에 점(.)이 없는(=파일이 아니라 페이지로 보이는) 경우에만 슬래시를
  //      붙여 리다이렉트합니다. 점이 있으면(예: icons/icon-192.png, manifest.json)
  //      실제 파일이므로 건드리지 않습니다.
  //      단, /putreceipt/api/*, /bbald_ai/api/* 는 페이지가 아니라 fetch()로 호출하는
  //      API 엔드포인트라서 건드리면 안 됩니다 — 여기에 슬래시를 붙여 308 리다이렉트하면
  //      POST 바디는 유지된 채 .../api/chat/ 로 다시 요청이 가는데, bbald_ai Worker는
  //      "/api/chat"(슬래시 없음)만 정확히 매칭해서 결국 정적 자산 취급되어 404가 났습니다
  //      (실제로 이 버그 때문에 빨드 AI 채팅이 전부 404로 응답 못 하는 문제가 있었습니다).
  const isNestedApiCall = /^\/(putreceipt|bbald_ai)\/api\//.test(pathname);
  if (!isNestedApiCall && (pathname.startsWith('/putreceipt/') || pathname.startsWith('/bbald_ai/')) && !pathname.endsWith('/')) {
    const lastSegment = pathname.slice(pathname.lastIndexOf('/') + 1);
    if (lastSegment && !lastSegment.includes('.')) {
      url.pathname = `${pathname}/`;
      return Response.redirect(url, 308);
    }
  }

  // 1.8. 폴란드 퀴즈(세계박람회, /poland-quiz/): 오프라인 설치(서비스 워커)와 상대경로가
  //      /poland-quiz/ 기준으로 동작하므로 슬래시 없는 주소는 슬래시 있는 주소로 맞춰줍니다.
  if (pathname === '/poland-quiz') {
    url.pathname = '/poland-quiz/';
    return Response.redirect(url, 308);
  }

  // 1.8.1. 도락실(도서부 오락실 '초 맞추기', /doraksil/): 폴란드 퀴즈와 같은 방식(폴더형 앱 + 서비스 워커).
  //        슬래시 없는 주소는 슬래시 있는 주소로 맞춰줍니다. (?admin, ?board 같은 파라미터는 그대로 유지)
  if (pathname === '/doraksil') {
    url.pathname = '/doraksil/';
    return Response.redirect(url, 308);
  }

  // 1.9. PAL Canva(/pal-canva/): 페이지마다 폴더/index.html 구조라서 슬래시 없는
  //      주소(/pal-canva, /pal-canva/editor 등)는 슬래시 있는 주소로 맞춰줍니다.
  //      마지막 조각에 점(.)이 있으면(css/js 같은 실제 파일) 건드리지 않습니다.
  if (pathname === '/pal-canva') {
    url.pathname = '/pal-canva/';
    return Response.redirect(url, 308);
  }
  if (pathname.startsWith('/pal-canva/') && !pathname.endsWith('/')) {
    const lastSegment = pathname.slice(pathname.lastIndexOf('/') + 1);
    if (lastSegment && !lastSegment.includes('.')) {
      url.pathname = `${pathname}/`;
      return Response.redirect(url, 308);
    }
  }

  // 1.10. PAL 비례식당(/birye-sikdang/): 학급·제초장·랭킹이 있는 학습 게임. 경로 기준을 맞추기 위해
  //       슬래시 없는 주소(/birye-sikdang, /birye-sikdang/privacy 등)는 슬래시 있는 주소로 보냅니다.
  //       점(.)이 있는 마지막 조각(js/css/이미지)은 실제 파일이라 건드리지 않습니다. 서버 요청(/api/birye/*)은 matcher 가 제외합니다.
  if (pathname === '/birye-sikdang') {
    url.pathname = '/birye-sikdang/';
    return Response.redirect(url, 308);
  }
  if (pathname.startsWith('/birye-sikdang/') && !pathname.endsWith('/')) {
    const lastSegment = pathname.slice(pathname.lastIndexOf('/') + 1);
    if (lastSegment && !lastSegment.includes('.')) {
      url.pathname = `${pathname}/`;
      return Response.redirect(url, 308);
    }
  }

  // 2. 허용 경로(화이트리스트) 목록
  //    주의: auxiliary_server.exe / .apk, pal_main.exe / .apk 실제 설치 파일은
  //    더 이상 이 저장소에 두지 않습니다. 로그인한 사용자에게만 다운로드를
  //    허용하기 위해 파일은 Firebase Storage에 보관하고, /api/download가
  //    로그인 토큰을 검증한 뒤에만 임시 다운로드 링크를 내려줍니다
  //    (자세한 내용은 api/download.js 상단 주석 참고). 그래서 이 화이트
  //    리스트에는 더 이상 해당 4개 파일 경로가 없습니다 - 만약 다시 생기면
  //    로그인 없이도 직접 URL로 받을 수 있게 되어 보호가 깨집니다.
  const allowedPaths = [
    '/',
    '/pal_monitor',
    '/pal_monitor.html',
    '/pal_monitor_terms',
    '/pal_monitor_terms.html',
    '/privacy',
    '/privacy.html',
    '/refund',
    '/refund.html',
    '/download', // 옛 주소: vercel.json 이 /pal_monitor 로 보냅니다
    '/changelog',
    '/changelog.html',
    '/terms',
    '/terms.html',
    '/support',
    '/support.html',
    '/license',
    '/license.html',
    '/guide',
    '/guide.html',
    '/guide.pdf',
    '/reset-password',
    '/reset-password.html',
    '/verify-email',
    '/verify-email.html',
    '/temp',
    '/temp.html',
    '/signup',
    '/signup.html',
    '/login',
    '/login.html',
    '/404',
    '/404.html',
    '/oauth/callback/google',
    '/favicon.png',
    '/favicon2.png'
  ];
  // 3. 필수 에셋 허용 (css, js, favicon 세트) + putreceipt 리버스 프록시 경로
  //    (vercel.json의 "/putreceipt" 및 "/putreceipt/:path*" rewrite가 실제
  //    putreceipt 앱으로 넘겨주기 전에, 여기서 먼저 막히지 않도록 통과시켜야
  //    합니다. allowedPaths는 .includes()로 정확히 일치하는지만 보기 때문에
  //    "/putreceipt/*" 같은 와일드카드 문자열은 여기서 동작하지 않습니다 —
  //    반드시 이 startsWith 방식(또는 === 정확 비교)으로만 써야 합니다.)
  const isAllowedAsset =
    pathname.startsWith('/css/') ||
    pathname.startsWith('/js/') ||
    pathname === '/putreceipt' ||
    pathname.startsWith('/putreceipt/') ||
    pathname === '/bbald_ai' ||
    pathname.startsWith('/poland-quiz/') ||
    pathname.startsWith('/birye-sikdang/') ||
    pathname.startsWith('/doraksil/') ||
    pathname.startsWith('/pal-canva/') ||
    pathname.startsWith('/bbald_ai/') ||
    /^\/favicon(-16|-32|-192|-512|2)?\.(png|ico)$/.test(pathname);
  // 4. 허용되지 않은 파일 접근(예: /favicon.png, /임시페이지... 등) 차단 후 404 리다이렉트
  if (!allowedPaths.includes(pathname) && !isAllowedAsset) {
    url.pathname = '/404.html';
    url.search = ''; // 파라미터 삭제
    return Response.redirect(url, 302);
  }
}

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
  // 2. 허용 경로(화이트리스트) 목록
  //    보조/메인 exe·apk 4개 파일 모두 파일명을 고정형(버전 번호 없음)으로
  //    통일했습니다. 새 버전을 올릴 때는 아래 4개 경로는 그대로 두고,
  //    실제 파일 내용만 새 버전으로 덮어쓰면 됩니다 (경로/href/이 목록을
  //    다시 바꿀 필요 없음).
  const allowedPaths = [
    '/',
    '/download',
    '/download.html',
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
    '/auxiliary_server.exe',
    '/auxiliary_server.apk',
    '/pal_main.exe',
    '/pal_main.apk',
    '/404',
    '/404.html',
    '/oauth/callback/google',
    '/favicon.png',
    '/favicon2.png'
  ];
  // 3. 필수 에셋 허용 (css, js)
  const isAllowedAsset = pathname.startsWith('/css/') || pathname.startsWith('/js/');
  // 4. 허용되지 않은 파일 접근(예: /favicon.png, /임시페이지... 등) 차단 후 404 리다이렉트
  if (!allowedPaths.includes(pathname) && !isAllowedAsset) {
    url.pathname = '/404.html';
    url.search = ''; // 파라미터 삭제
    return Response.redirect(url, 302);
  }
}

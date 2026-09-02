export const config = {
  // 정적 에셋(_next 등)을 제외한 모든 경로 감시
  matcher: ['/((?!_next|api).*)'],
};

export default function middleware(request) {
  const url = new URL(request.url);
  const pathname = url.pathname;

  // 1. 직접 접근을 허용할 정상 경로 목록 (화이트리스트)
  const allowedPaths = [
    '/',
    '/download',
    '/download.html',
    '/admin',
    '/admin.html',
    '/404',
    '/404.html',
    '/oauth/callback/google',
    '/favicon.png',
    'favicon2.png'
  ];

  // 2. 사이트 동작에 필요한 필수 에셋 폴더 허용 (css, js 폴더 내부 파일)
  const isAllowedAsset = pathname.startsWith('/css/') || pathname.startsWith('/js/');

  // 3. 허용 목록에도 없고 필수 에셋 폴더도 아닌 파일 접근 (예: /favicon.png, /임시페이지... 등) 차단
  if (!allowedPaths.includes(pathname) && !isAllowedAsset) {
    // 404 페이지로 리다이렉트 (돌려보내기)
    url.pathname = '/404.html';
    return Response.redirect(url, 302);
  }
}

export const config = {
  matcher: ['/'],
};

export default function middleware(request) {
  const host = request.headers.get('host');
  const url = new URL(request.url);

  // admin.ramalok.kr 로 접근 시 주소창 변경 없이 admin.html 내용 반환
  if (host === 'admin.ramalok.kr' && url.pathname === '/') {
    url.pathname = '/admin.html';
    return fetch(url);
  }
}

export const config = {
  matcher: ['/'],
};

export default function middleware(request) {
  const host = request.headers.get('host') || '';
  const url = new URL(request.url);

  // admin 관련 서브도메인으로 접속 시 admin.html 서빙
  if (
    host.startsWith('admin.') || 
    host.includes('adminpalhomepage') || 
    url.searchParams.has('admin')
  ) {
    url.pathname = '/admin.html';
    return fetch(url);
  }
}

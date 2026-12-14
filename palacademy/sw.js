/* PALAttend 출결 앱(PWA) 서비스 워커 — 앱으로 설치할 수 있게 하고, 알림을 누르면 앱을 열어 줘요. 화면 · 데이터는 캐시하지 않고 항상 최신본을 받아요(출결은 실시간이라서). */
const SCOPE = new URL('./', self.location).pathname; // /palacademy/
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => { const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin || !new URL(r.url).pathname.startsWith(SCOPE)) return; e.respondWith(fetch(r).catch(() => new Response('오프라인이에요. 인터넷에 연결한 뒤 다시 열어 주세요.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil((async () => { const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); for (const c of all) if (c.url.includes(SCOPE) && 'focus' in c) return c.focus(); return self.clients.openWindow(SCOPE + '?mode=attend'); })()); });

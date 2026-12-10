/* PAL edu 패런츠 서비스 워커 — 홈 화면 앱(PWA) · 오프라인 첫 화면 · 알림 누르면 앱 열기
   · /palparents/ 안의 화면 · 스크립트 · 스타일: 인터넷이 되면 최신본 우선(4초), 느리거나 끊기면 저장본
   · 서버(/api/pal-parents)와 다른 사이트 요청은 건드리지 않아요 (항상 실시간) */
const V = 'pp-v20261210c';
const SCOPE = new URL('./', self.location).pathname; // /palparents/
const SHELL = ['', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest', 'img/icon.svg', 'img/icon-192.png'];
self.addEventListener('install', (e) => {
  e.waitUntil((async () => { const c = await caches.open(V); for (const a of SHELL) { try { const r = await fetch(new Request(SCOPE + a, { cache: 'no-store' })); if (r.ok) await c.put(SCOPE + a, r); } catch (_) {} } self.skipWaiting(); })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => { for (const k of await caches.keys()) if (/^pp-v/.test(k) && k !== V) await caches.delete(k); await self.clients.claim(); })());
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function networkFirst(req) {
  const c = await caches.open(V);
  try {
    const res = await Promise.race([fetch(req), sleep(4000).then(() => { throw new Error('slow'); })]);
    if (res && res.ok && res.type === 'basic') c.put(req.mode === 'navigate' ? SCOPE : req, res.clone()).catch(() => {});
    return res;
  } catch (_) {
    const hit = (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' && (await c.match(SCOPE)));
    if (hit) return hit;
    return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:sans-serif;text-align:center;padding:48px 20px;color:#1C2624;background:#F3F6F5"><h2>오프라인이에요</h2><p>인터넷에 연결한 뒤 다시 열어 주세요.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin || !u.pathname.startsWith(SCOPE)) return;
  e.respondWith(networkFirst(req));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => { const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); for (const c of all) if (c.url.includes(SCOPE) && 'focus' in c) return c.focus(); return self.clients.openWindow(SCOPE); })());
});

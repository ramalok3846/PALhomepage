/* PAL PurpleTalk 서비스 워커 — 설치형(PWA) · 오프라인 화면 · 알림 클릭
   · /purpletalk/ 안의 화면·스크립트·스타일: 인터넷이 되면 최신본 우선(4초), 느리거나 끊기면 저장본
   · /js/ · /css/ (PAL 공용 파일): 같은 방식
   · 채팅 데이터(Firebase)·API·다른 사이트 요청은 건드리지 않아요 (항상 실시간)
   · 새 빌드를 받으면 앱이 "새 버전이 준비됐어요" 안내를 띄워요 */
const BUILD = '20261201j';
const V = 'pt-v' + BUILD;
const SCOPE = new URL('./', self.location).pathname; // /purpletalk/
const SHELL = ['app/', 'index.html', 'manifest.webmanifest', 'img/icon.svg', 'img/favicon.svg', 'img/icon-192.png', 'css/pt.css', 'css/site.css',
  'js/env.js', 'js/ui.js', 'js/db.js', 'js/session.js', 'js/rooms.js', 'js/chat.js', 'js/calls.js', 'js/store.js', 'js/panels.js', 'js/teams.js', 'js/mod.js', 'js/callmedia.js', 'js/poll.js', 'js/extras.js', 'js/board.js', 'js/danger.js', 'js/plan.js', 'js/perms.js', 'js/roomadmin.js', 'js/deco.js', 'js/app.js'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    for (const a of SHELL) { for (let k = 0; k < 2; k++) { try { const res = await fetch(new Request(SCOPE + a, { cache: 'no-store' })); if (res.ok) { await c.put(SCOPE + a, res); break; } } catch (_) { await sleep(300); } } }
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (/^pt-v/.test(k) && k !== V) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

async function networkFirst(req, fallbackUrl) {
  const c = await caches.open(V);
  try {
    const res = await Promise.race([fetch(req), sleep(4000).then(() => { throw new Error('slow'); })]);
    if (res && res.ok && res.type === 'basic') c.put(req.mode === 'navigate' ? (fallbackUrl || req) : req, res.clone()).catch(() => {});
    return res; // 리다이렉트(폰 ↔ m 주소 자동 연결)도 그대로 돌려줘요
  } catch (_) {
    const hit = (await c.match(req, { ignoreSearch: true })) || (fallbackUrl && (await c.match(fallbackUrl, { ignoreSearch: true })));
    if (hit) return hit;
    return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:sans-serif;text-align:center;padding:48px 20px;color:#2A2440;background:#F6F4FF"><h2>오프라인이에요</h2><p>인터넷에 연결한 뒤 PurpleTalk 을 한 번 열어 주세요.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p.startsWith('/api/') || p.endsWith('/version.json') || p.endsWith('/sw.js')) return;
  if (req.mode === 'navigate') {
    if (p.startsWith(SCOPE + 'app')) return e.respondWith(networkFirst(req, SCOPE + 'app/'));
    if (p === SCOPE || p === SCOPE + 'index.html') return e.respondWith(networkFirst(req, SCOPE + 'index.html'));
    return;
  }
  if (p.startsWith(SCOPE) || p.startsWith('/js/') || p.startsWith('/css/')) return e.respondWith(networkFirst(req));
});

// 서버 푸시(웹 푸시)가 연결되면 쓰는 자리: 지금은 기기 안 알림(창이 가려졌을 때)만 써요
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || 'PurpleTalk', { body: d.body || '새 소식이 있어요', icon: SCOPE + 'img/icon-192.png', badge: SCOPE + 'img/icon-192.png', tag: d.tag || 'pt', data: { url: d.url || SCOPE + 'app/' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const to = (e.notification.data && e.notification.data.url) || SCOPE + 'app/';
  e.waitUntil((async () => { const all = await clients.matchAll({ type: 'window', includeUncontrolled: true }); for (const c of all) { if (c.url.includes(SCOPE)) { await c.focus(); return; } } await clients.openWindow(to); })());
});

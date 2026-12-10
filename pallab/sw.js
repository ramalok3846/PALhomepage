/* PALAttend(테스트) 서비스 워커 — 앱처럼 설치 · 알림 표시 · 알림을 누르면 앱 열기. 서버 요청(/api/)은 건드리지 않아요. */
const V = 'pl-v20261210a';
const SCOPE = new URL('./', self.location).pathname;
const SHELL = ['parent.html', 'css/lab.css', 'js/icons.js', 'js/lab.js', 'js/phone.js', 'js/ars.js', 'js/parent.js', 'img/icon.svg'];
self.addEventListener('install', (e) => { e.waitUntil((async () => { const c = await caches.open(V); for (const a of SHELL) { try { const r = await fetch(new Request(SCOPE + a, { cache: 'no-store' })); if (r.ok) await c.put(SCOPE + a, r); } catch (_) {} } self.skipWaiting(); })()); });
self.addEventListener('activate', (e) => { e.waitUntil((async () => { for (const k of await caches.keys()) if (/^pl-v/.test(k) && k !== V) await caches.delete(k); await self.clients.claim(); })()); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return; const u = new URL(req.url);
  if (u.origin !== self.location.origin || !u.pathname.startsWith(SCOPE)) return;
  e.respondWith((async () => { const c = await caches.open(V); try { const r = await Promise.race([fetch(req), sleep(4000).then(() => { throw new Error('slow'); })]); if (r && r.ok && r.type === 'basic') c.put(req, r.clone()).catch(() => {}); return r; } catch (_) { const hit = await c.match(req, { ignoreSearch: true }); if (hit) return hit; return new Response('오프라인이에요. 인터넷에 연결한 뒤 다시 열어 주세요.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); } })());
});
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil((async () => { const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); for (const c of all) if (c.url.includes(SCOPE) && 'focus' in c) return c.focus(); return self.clients.openWindow(SCOPE + 'parent.html'); })()); });

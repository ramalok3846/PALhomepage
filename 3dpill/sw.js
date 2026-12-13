/* 스마트 약통 3D 서비스 워커: 앱과 여성 음성 팩을 내려받아 두고 오프라인에서도 열려요. */
const V = '3dpill-v2', VOICE = '3dpill-voice-v1';
const SHELL = ['./', 'index.html', 'app.js', 'three.min.js', 'manifest.webmanifest', 'voice/manifest.json', 'fonts/Pretendard-SemiBold.subset.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== VOICE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/3dpill/')) return;
  if (/\/voice\/.+\.mp3$/.test(u.pathname)) {            // 음성 파일: 저장본 우선 (Range 요청도 통째로 응답)
    e.respondWith(caches.open(VOICE).then(c => c.match(u.href).then(hit => hit || fetch(u.href).then(res => { if (res.ok) c.put(u.href, res.clone()); return res; }))));
    return;
  }
  e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => caches.match(r, { ignoreSearch: true })));   // 온라인이면 최신, 오프라인이면 저장본
});

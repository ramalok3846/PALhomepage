/* 스마트 약통 3D 서비스 워커: 앱 화면·글꼴·여성 음성 팩을 내려받아 두고 오프라인에서도 열려요. */
const V = '3dpill-v6', VOICE = '3dpill-voice-v1';
const SHELL = ['./', 'index.html', 'app.js', 'three.min.js', 'manifest.webmanifest', 'voice/manifest.json', 'fonts/LGSmartUI-SemiBold.subset.woff2', 'terms.html'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== VOICE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/3dpill/') || u.pathname.startsWith('/3dpill/download/')) return;   // 설치 파일(.exe/.apk)은 저장하지 않아요
  if (/\/voice\/.+\.mp3$/.test(u.pathname)) {   // 음성 파일: 저장본 우선. iOS Safari 오디오는 Range(부분) 요청이 필요해서 206 으로 응답
    e.respondWith(caches.open(VOICE).then(c => c.match(u.href).then(hit => hit || fetch(u.href).then(res => { if (res.ok) c.put(u.href, res.clone()); return res; }))).then(res => ranged(r, res)));
    return;
  }
  // 온라인이면 최신, 오프라인이면 저장본 (페이지 이동은 저장된 index.html 로)
  e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(h => h || (r.mode === 'navigate' ? caches.match('index.html') : undefined))));
});
function ranged(req, res) {
  const h = req.headers.get('range');
  if (!h || !res || res.status !== 200) return res;
  const m = /bytes=(\d*)-(\d*)/.exec(h); if (!m) return res;
  return res.arrayBuffer().then(buf => {
    const n = buf.byteLength, s = m[1] === '' ? Math.max(0, n - +m[2]) : +m[1], en = m[1] !== '' && m[2] !== '' ? Math.min(+m[2], n - 1) : n - 1;
    if (s > en || s >= n) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + n } });
    return new Response(buf.slice(s, en + 1), { status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Content-Range': 'bytes ' + s + '-' + en + '/' + n, 'Content-Length': String(en - s + 1), 'Accept-Ranges': 'bytes' } });
  });
}

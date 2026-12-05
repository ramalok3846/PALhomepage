/* 온라인판 서비스 워커: 앱 설치와 오프라인 실행. tools/build_web.py 가 202612051937 · ["app.js", "app.js?v=202612051937", "assets/app_icon.ico", "assets/app_icon_1024.png", "assets/app_icon_192.png", "assets/app_icon_256.png", "assets/app_icon_256.png?v=6", "assets/app_icon_512.png", "assets/app_icon_apple.png", "assets/app_icon_apple.png?v=6", "assets/app_icon_maskable.png", "assets/ci/itx-cheongchun-white.svg", "assets/ci/itx-cheongchun.svg", "assets/ci/itx-maum-white.svg", "assets/ci/itx-maum.svg", "assets/ci/itx-saemaeul-white.svg", "assets/ci/itx-saemaeul.svg", "assets/ci/jeongseon-white.svg", "assets/ci/jeongseon.svg", "assets/ci/korail-white.svg", "assets/ci/korail.svg", "assets/ci/ktx-cheongryong-white.svg", "assets/ci/ktx-cheongryong.svg", "assets/ci/ktx-eum-white.svg", "assets/ci/ktx-eum.svg", "assets/ci/ktx-sancheon-white.svg", "assets/ci/ktx-sancheon.svg", "assets/ci/ktx-white.svg", "assets/ci/ktx.svg", "assets/ci/mugunghwa-white.svg", "assets/ci/mugunghwa.svg", "assets/ci/nuriro-white.svg", "assets/ci/nuriro.svg", "assets/ci/saemaeul-white.svg", "assets/ci/saemaeul.svg", "assets/ci/santa-white.svg", "assets/ci/santa.svg", "assets/ci/south-coast-white.svg", "assets/ci/south-coast.svg", "assets/ci/v-train-white.svg", "assets/ci/v-train.svg", "assets/ci/west-gold-white.svg", "assets/ci/west-gold.svg", "assets/fonts/korail-B.woff2", "assets/fonts/korail-L.woff2", "assets/fonts/korail-M.woff2", "blocked.html", "check.js", "check.js?v=202612051937", "clock.js", "clock.js?v=202612051937", "common.js", "common.js?v=202612051937", "data/geo.json", "data/lines.json", "data/stations.js", "data/stations.js?v=202612051937", "data/timetable.json", "data/tracks.json", "data/voicepack/manifest.json", "extras.js", "extras.js?v=202612051937", "favicon.ico", "favicon.ico?v=6", "fonts.css", "fonts.css?v=202612051937", "guard.js", "guard.js?v=202612051937", "icons.js", "icons.js?v=202612051937", "index.html", "install.js", "install.js?v=202612051937", "localmusic.js", "localmusic.js?v=202612051937", "logos.js", "logos.js?v=202612051937", "manifest.webmanifest", "settings.html", "share.js", "share.js?v=202612051937", "style.css", "style.css?v=202612051937", "texts.js", "texts.js?v=202612051937", "timetable.html"] 를 채웁니다. */
const VER = '202612051937', CACHE = 'korail-lcd-' + VER, DATA = 'korail-lcd-data', MUSIC = 'korail-lcd-music';
const FILES = ["app.js", "app.js?v=202612051937", "assets/app_icon.ico", "assets/app_icon_1024.png", "assets/app_icon_192.png", "assets/app_icon_256.png", "assets/app_icon_256.png?v=6", "assets/app_icon_512.png", "assets/app_icon_apple.png", "assets/app_icon_apple.png?v=6", "assets/app_icon_maskable.png", "assets/ci/itx-cheongchun-white.svg", "assets/ci/itx-cheongchun.svg", "assets/ci/itx-maum-white.svg", "assets/ci/itx-maum.svg", "assets/ci/itx-saemaeul-white.svg", "assets/ci/itx-saemaeul.svg", "assets/ci/jeongseon-white.svg", "assets/ci/jeongseon.svg", "assets/ci/korail-white.svg", "assets/ci/korail.svg", "assets/ci/ktx-cheongryong-white.svg", "assets/ci/ktx-cheongryong.svg", "assets/ci/ktx-eum-white.svg", "assets/ci/ktx-eum.svg", "assets/ci/ktx-sancheon-white.svg", "assets/ci/ktx-sancheon.svg", "assets/ci/ktx-white.svg", "assets/ci/ktx.svg", "assets/ci/mugunghwa-white.svg", "assets/ci/mugunghwa.svg", "assets/ci/nuriro-white.svg", "assets/ci/nuriro.svg", "assets/ci/saemaeul-white.svg", "assets/ci/saemaeul.svg", "assets/ci/santa-white.svg", "assets/ci/santa.svg", "assets/ci/south-coast-white.svg", "assets/ci/south-coast.svg", "assets/ci/v-train-white.svg", "assets/ci/v-train.svg", "assets/ci/west-gold-white.svg", "assets/ci/west-gold.svg", "assets/fonts/korail-B.woff2", "assets/fonts/korail-L.woff2", "assets/fonts/korail-M.woff2", "blocked.html", "check.js", "check.js?v=202612051937", "clock.js", "clock.js?v=202612051937", "common.js", "common.js?v=202612051937", "data/geo.json", "data/lines.json", "data/stations.js", "data/stations.js?v=202612051937", "data/timetable.json", "data/tracks.json", "data/voicepack/manifest.json", "extras.js", "extras.js?v=202612051937", "favicon.ico", "favicon.ico?v=6", "fonts.css", "fonts.css?v=202612051937", "guard.js", "guard.js?v=202612051937", "icons.js", "icons.js?v=202612051937", "index.html", "install.js", "install.js?v=202612051937", "localmusic.js", "localmusic.js?v=202612051937", "logos.js", "logos.js?v=202612051937", "manifest.webmanifest", "settings.html", "share.js", "share.js?v=202612051937", "style.css", "style.css?v=202612051937", "texts.js", "texts.js?v=202612051937", "timetable.html"];
const abs = u => new URL(u, self.registration.scope).href;
// 주소 정리(.html 이 없는 주소로 이동)를 거친 응답은 화면 이동에 그대로 쓸 수 없어서 새 응답으로 감쌈
const plain = async r => r.redirected ? new Response(await r.blob(), { status: r.status, headers: r.headers }) : r;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(FILES.map(async f => { const r = await fetch(abs(f), { cache: 'reload' }); if (!r.ok) throw new Error(f + ' ' + r.status); await c.put(abs(f), await plain(r)); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('korail-lcd-') && k !== CACHE && k !== DATA && k !== MUSIC) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function networkFirst(req, key) {
  const c = await caches.open(DATA);
  try { const r = await fetch(req); if (r.ok) c.put(key, r.clone()); return r; }
  catch (e) { const hit = await c.match(key); if (hit) return hit; throw e; }
}

const filling = new Set();
async function keepMusic(url, etag) {   // 전체 파일을 한 번 받아 둠(바뀌었으면 다시)
  const c = await caches.open(MUSIC), old = await c.match(url);
  if ((old && (!etag || old.headers.get('etag') === etag)) || filling.has(url)) return;
  filling.add(url);
  try { const r = await fetch(url); if (r.status === 200 && !/text\/html/.test(r.headers.get('content-type') || '')) await c.put(url, r); } catch (e) { } finally { filling.delete(url); }
}
async function slice(req, full) {
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || ''); if (!m) return full;
  const b = await full.blob(), start = m[1] ? +m[1] : Math.max(0, b.size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], b.size - 1) : b.size - 1;
  return new Response(b.slice(start, end + 1), { status: 206, headers: { 'Content-Type': full.headers.get('content-type') || 'audio/mpeg', 'Content-Range': `bytes ${start}-${end}/${b.size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}
function music(e) {
  const req = e.request, net = fetch(req);
  e.waitUntil(net.then(r => r.ok ? keepMusic(req.url, r.headers.get('etag')) : null).catch(() => { }));
  e.respondWith(net.then(r => r.clone()).catch(async err => { const hit = await (await caches.open(MUSIC)).match(req.url); if (hit) return slice(req, hit); throw err; }));
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url), scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin) {   // 날씨: 연결되면 새로 받고, 끊기면 마지막 값
    if (url.hostname.endsWith('open-meteo.com')) e.respondWith(networkFirst(req, req.url));
    return;
  }
  if (url.pathname === '/api/rail-news') { e.respondWith(networkFirst(req, req.url)); return; }
  if (!url.pathname.startsWith(scope.pathname)) return;
  // 파일 주소를 직접 여는 접근은 차단 화면으로(서버에서도 막음)
  if (req.mode === 'navigate' && /\.(js|json|css|txt|md|webmanifest|mp3|m4a|woff2|svg|png|ico)$/i.test(url.pathname)) { e.respondWith(Response.redirect(abs('blocked.html') + '#file', 302)); return; }
  if ((url.pathname.startsWith(scope.pathname + 'audio/') || url.pathname.startsWith(scope.pathname + 'data/voicepack/')) && /\.(mp3|m4a)$/i.test(url.pathname)) { music(e); return; }
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try { return await fetch(req); } catch (err) {
        const name = url.pathname.slice(scope.pathname.length).replace(/\.html$/, '') || 'index';
        const c = await caches.open(CACHE);
        return (await c.match(abs(name + '.html'))) || (await c.match(abs('index.html')));
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(req.url);
    if (hit) return hit;
    try { return await fetch(req); } catch (err) { const old = await c.match(req.url, { ignoreSearch: true }); if (old) return old; throw err; }
  })());
});

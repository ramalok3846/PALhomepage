/* PAL플레이스 서비스 워커 — 인터넷이 없어도(비행기 모드) 앱 화면과 저장된 내 기록을 볼 수 있게 해요.
   원리: 설치할 때 앱 화면 파일을 기기에 저장 → 끊겨도 주소 입력·새로고침·앱 아이콘 실행이 동작.
         인터넷이 되면 '서버 최신본 우선'(최대 4초) → 느리거나 끊기면 저장본으로 즉시 보여줘요.
         내 리뷰·저장·방문 기록은 원래 이 기기(localStorage)에 있어서 오프라인에서도 그대로 보여요.
   새 버전을 받으면 화면에 알려 줘요(postMessage 'updated'). 버전을 올리려면 아래 V 를 바꿔요. */
const V = 'pp-v5';
const SCOPE = new URL('./', self.location).pathname;
// 이 폴더의 화면 파일
const ASSETS = ['./', 'manifest.webmanifest', 'css/tokens.css', 'css/place.css', 'js/data.js', 'js/store.js', 'js/app.js', 'assets/logo.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
// PAL 홈페이지 공용 파일(있을 때만 저장해요. 없어도 앱은 동작해요)
const SHARED = ['/brand/pal-logo.svg', '/brand/pal-logo-white.svg', '/favicon.svg?v=20261217', '/js/pal-sso.js', '/js/pal-analytics.js', '/js/pal-brand.js', '/css/pal-brand.css', '/js/view-guard.js'];
const FONT_CSS = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = async (res) => (res && res.redirected ? new Response(await res.blob(), { status: 200, statusText: 'OK', headers: res.headers }) : res);

async function put(c, url, tries) {
  for (let k = 0; k < tries; k++) {
    try { const res = await fetch(new Request(url, { cache: 'no-store' })); if (!res.ok) throw new Error('HTTP ' + res.status); await c.put(url, await clean(res)); return true; }
    catch (e) { await sleep(300 * (k + 1)); }
  }
  return false;
}
async function precache() {
  const c = await caches.open(V), rep = { v: V, t: Date.now(), ok: [], fail: [] };
  for (const a of ASSETS) (await put(c, a, 3)) ? rep.ok.push(a) : rep.fail.push(a);
  for (const a of SHARED) (await put(c, a, 1)) ? rep.ok.push(a) : rep.fail.push(a); // 공용 파일은 한 번만 시도
  try { await c.put('__report.json', new Response(JSON.stringify(rep), { headers: { 'Content-Type': 'application/json' } })); } catch (e) {}
}
self.addEventListener('install', (e) => { e.waitUntil((async () => { try { await precache(); } catch (err) {} self.skipWaiting(); })()); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter((k) => k !== V && /^pp-/.test(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const OFFLINE_HTML = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PAL플레이스</title><body style="font-family:sans-serif;text-align:center;padding:48px 20px;color:#2A2440"><h2>오프라인이에요</h2><p>이 기기에 저장된 앱이 아직 없어요.<br>인터넷에 연결해서 한 번만 열어 주세요.</p>';
const stamp = (t) => /name="pp-build" content="([^"]+)"/.exec(t || '');

async function doc(e) {
  const c = await caches.open(V), hit = await c.match('./', { ignoreSearch: true });
  const net = fetch(SCOPE, { cache: 'no-store' }).then(async (res) => {
    if (res && res.ok) {
      const copy = await clean(res.clone());
      try { if (hit) { const [x, y] = await Promise.all([hit.clone().text(), copy.clone().text()]); if (x !== y) (await self.clients.matchAll()).forEach((cl) => cl.postMessage({ type: 'updated' })); } } catch (err) {}
      await c.put('./', copy);
    }
    return res;
  }).catch(() => null);
  const first = await Promise.race([net, new Promise((r) => setTimeout(() => r('t'), 4000))]);
  if (first && first !== 't' && first.ok) return first;
  if (hit) return hit;                       // 느리거나 끊기면 저장본
  const late = await net; if (late && late.ok) return late;
  return new Response(OFFLINE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
// 정적 파일: 저장본을 바로 보여주고 뒤에서 새로 받아 둬요(stale-while-revalidate)
async function swr(req) {
  const c = await caches.open(V), hit = await c.match(req, { ignoreSearch: true });
  const net = fetch(req).then((res) => { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || new Response('', { status: 504 });
}
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (r.mode === 'navigate' && u.origin === location.origin && u.pathname.indexOf(SCOPE) === 0) return e.respondWith(doc(e));
  if (u.pathname.indexOf('/api/') === 0) return;                         // 서버 API 는 저장하지 않아요
  if (u.origin === location.origin && (u.pathname.indexOf(SCOPE) === 0 || SHARED.indexOf(u.pathname) > -1 || /^\/(js|css|brand)\//.test(u.pathname))) return e.respondWith(swr(r));
  if (r.url.indexOf('cdn.jsdelivr.net/gh/orioncactus/pretendard') > -1) return e.respondWith(swr(r)); // 글꼴
});
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });

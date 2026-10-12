/* 폴란드 퀴즈 · 오프라인 우선 서비스 워커 (이 폴더 안에서만 동작)
   - 설치할 때 앱 전체를 기기에 저장 → 인터넷이 없어도 주소 입력·새로고침·앱 아이콘 실행 모두 동작
   - 인터넷이 있으면 뒤에서 조용히 새 버전을 확인(변경 없으면 거의 0바이트)
   - 리다이렉트(/index.html -> /poland-quiz/ 등)된 응답은 복사본으로 바꿔 저장해야 오프라인에서 열려요 */
const V='pq-v2';
const ASSETS=['./','manifest.webmanifest','icon-192.png','icon-512.png'];
const clean=async res=>(res&&res.redirected)?new Response(await res.blob(),{status:200,statusText:'OK',headers:res.headers}):res;
self.addEventListener('install',e=>{e.waitUntil((async()=>{
  const c=await caches.open(V);
  for(const a of ASSETS){const res=await fetch(new Request(a,{cache:'reload'}));if(!res.ok)throw new Error('precache '+a);await c.put(a,await clean(res))}
  await self.skipWaiting();
})())});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.origin!==location.origin)return;
  const nav=r.mode==='navigate';
  e.respondWith((async()=>{
    const c=await caches.open(V);
    const key=nav?'./':r;
    const hit=await c.match(key,{ignoreSearch:true});
    const net=fetch(nav?'./':r,{cache:'no-cache'}).then(async res=>{
      if(res&&res.ok){
        const a=hit&&hit.headers.get('etag'),b=res.headers.get('etag');
        await c.put(key,await clean(res.clone()));
        if(a&&b&&a!==b){(await self.clients.matchAll()).forEach(x=>x.postMessage({type:'updated'}))}
      }
      return res;
    }).catch(()=>null);
    if(hit){e.waitUntil(net);return hit}
    const res=await net;
    if(res)return clean(res);
    return new Response('오프라인 상태이고 이 기기에 저장된 앱이 아직 없어요. 인터넷에 연결해서 한 번만 열어 주세요.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  })());
});

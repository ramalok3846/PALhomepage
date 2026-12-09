/* 온라인판 전용 배경음악
   1) 사이트의 audio/ 폴더에 원래 이름의 파일이 있으면 그것을 기본 음원으로 재생
   2) 방문자가 자기 PC의 파일을 불러오면 이 브라우저(IndexedDB)에만 저장해 두고 그것을 우선 재생(어디로도 전송하지 않음) */
(function () {
  // 예전 파일 경로 → 새 경로 (예전 이름으로 저장해 둔 파일과 예전 이름의 파일도 알아봄)
  const ALIAS = {"audio/1_wait.mp3": "audio/고속열차_KTX/KTX1_시발역대기_몽금포타령_가야금.mp3", "audio/2_wait_old.mp3": "audio/고속열차_KTX/KTX2_시발역대기_구버전_Kiss_the_Rain.mp3", "audio/3_start.mp3": "audio/고속열차_KTX/KTX3_시발역출발_Jesu_Joy_of_Mans_Desiring.mp3", "audio/4_mid.mp3": "audio/고속열차_KTX/KTX4_정차역_California_Vibes.mp3", "audio/5_term.mp3": "audio/고속열차_KTX/KTX5_종착역진입_Same_Road_Same_Reason.mp3", "audio/6_after.mp3": "audio/고속열차_KTX/KTX6_종착후_Happiness.mp3", "audio/7_after_old.mp3": "audio/고속열차_KTX/KTX7_종착후_구버전_Happiness.mp3", "audio/pack/ktx_1.m4a": "audio/고속열차_KTX/통합본/KTX통합본1_몽금포타령.m4a", "audio/pack/ktx_2.m4a": "audio/고속열차_KTX/통합본/KTX통합본2_California_Vibes.m4a", "audio/pack/ktx_3.m4a": "audio/고속열차_KTX/통합본/KTX통합본3_Happiness.m4a", "audio/pack/ktx_all.m4a": "audio/고속열차_KTX/통합본/KTX통합본_전체_3곡.m4a", "audio/gen/1_wait.m4a": "audio/일반열차/일반1_시발역대기_봄소나기.m4a", "audio/gen/2_mid.m4a": "audio/일반열차/일반2_정차역_어린달.m4a", "audio/gen/3_mid_old.m4a": "audio/일반열차/일반3_정차역_구버전_브란덴부르크협주곡4번.m4a", "audio/gen/4_term.m4a": "audio/일반열차/일반4_종착역진입_날자꾸나.m4a", "audio/gen/5_term_old.m4a": "audio/일반열차/일반5_종착역진입_구버전_Let_it_Be_가야금.m4a", "audio/gen/6_safety.m4a": "audio/일반열차/일반6_출발안전안내_Off_to_the_Beach.m4a", "audio/pack/gen_1.m4a": "audio/일반열차/통합본/일반통합본1_봄소나기.m4a", "audio/pack/gen_2.m4a": "audio/일반열차/통합본/일반통합본2_어린달.m4a", "audio/pack/gen_3.m4a": "audio/일반열차/통합본/일반통합본3_날자꾸나.m4a", "audio/pack/gen_all.m4a": "audio/일반열차/통합본/일반통합본_전체_3곡.m4a"};
  const PATHS = Object.values(ALIAS);
  const urls = {}, site = {};   // urls: 이 브라우저에 저장한 파일, site: 사이트에 올라와 있는 파일
  const open = () => new Promise((ok, no) => { const r = indexedDB.open('korailMusic', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (mode, run) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('f', mode), q = run(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
  const setUrl = (path, blob) => { if (urls[path]) URL.revokeObjectURL(urls[path]); urls[path] = URL.createObjectURL(blob); };
  async function load() {
    try { for (const [old, p] of Object.entries(ALIAS)) { const b = await tx('readonly', s => s.get(old)); if (b) { await tx('readwrite', s => s.put(b, p)); await tx('readwrite', s => s.delete(old)); } } } catch (e) { }
    try { for (const p of PATHS) { const b = await tx('readonly', s => s.get(p)); if (b) setUrl(p, b); } } catch (e) { }
    await findSite();
  }
  // audio/gen/x.m4a 를 audio/x.m4a 처럼 폴더 없이 올려도 찾음
  async function findSite() {
    let old = {}; try { old = JSON.parse(localStorage.korailSiteMusic || '{}'); } catch (e) { }
    await Promise.all(PATHS.map(async p => {
      for (const u of [...new Set([p, 'audio/' + p.split('/').pop()])]) {
        try { const r = await fetch(u, { method: 'HEAD', cache: 'no-cache' }); if (r.ok && !/text\/html/.test(r.headers.get('content-type') || '')) { site[p] = u; return; } }
        catch (e) { if (old[p]) site[p] = old[p]; return; }   // 연결이 없으면 지난번에 확인한 목록
      }
    }));
    try { localStorage.korailSiteMusic = JSON.stringify(site); } catch (e) { }
  }
  // 파일 이름(과 일반열차 폴더)으로 어느 곡인지 알아냄
  function match(file) {
    const rel = (file.webkitRelativePath || file.name).replace(/\\/g, '/').toLowerCase(), name = rel.split('/').pop();
    const old = Object.keys(ALIAS).find(o => o === rel || (o.split('/').length === rel.split('/').length ? false : rel.endsWith('/' + o)) || (!rel.includes('/') && o.split('/').pop() === name));
    return PATHS.find(p => p.split('/').pop().toLowerCase() === name) || ALIAS[old];
  }
  async function add(files) {
    let n = 0;
    for (const f of files) { const p = match(f); if (!p) continue; const b = f.slice(0, f.size, /\.mp3$/i.test(f.name) ? 'audio/mpeg' : 'audio/mp4'); await tx('readwrite', s => s.put(b, p)); setUrl(p, b); n++; }
    if (n && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    return n;
  }
  async function clear() { await tx('readwrite', s => s.clear()); for (const p of Object.keys(urls)) { URL.revokeObjectURL(urls[p]); delete urls[p]; } }
  window.WebMusic = { paths: () => PATHS, have: () => PATHS.filter(p => urls[p] || site[p]), saved: () => PATHS.filter(p => urls[p]), onSite: () => PATHS.filter(p => site[p]), url: p => urls[p] || site[p] || null, add, clear, ready: load() };

  // 설정의 '음악' 화면 맨 위에 넣는 상자
  window.WebMusic.panel = function (done) {
    const box = document.createElement('div'); box.className = 'box';
    box.innerHTML = '<h3>배경음악 (기본 음원 · 내 파일)</h3><div class="sub" style="margin-bottom:10px">사이트에 올라온 기본 음원은 자동으로 재생됩니다. PC 프로그램의 <code>audio</code> 폴더를 한 번 선택하면 이 브라우저에만 저장되어 그 파일이 우선 재생됩니다. 어느 쪽도 없는 곡은 합성 멜로디가 나옵니다.</div><div class="row"><label class="b pri">audio 폴더 선택<input type="file" webkitdirectory multiple hidden></label><label class="b">파일 직접 선택<input type="file" accept="audio/*,.m4a" multiple hidden></label><button class="b red">저장한 음악 지우기</button></div><div class="sub" style="margin-top:8px;font-weight:700"></div>';
    const [dir, pick] = box.querySelectorAll('input'), rm = box.querySelector('button'), msg = box.lastElementChild;
    const show = extra => { msg.textContent = `재생 가능한 곡 파일 ${window.WebMusic.have().length} / ${PATHS.length} (사이트 기본 ${window.WebMusic.onSite().length}, 이 브라우저에 저장 ${window.WebMusic.saved().length})${extra || ''}`; };
    const take = async input => { msg.textContent = '저장하는 중…'; try { const n = await add([...input.files]); if (!n) { show(' · 알아볼 수 있는 파일이 없습니다(audio 폴더의 원래 파일 이름 그대로여야 합니다)'); return; } done(); } catch (e) { msg.textContent = '저장하지 못했습니다: ' + (e && e.message || e); } };
    dir.onchange = () => take(dir); pick.onchange = () => take(pick);
    rm.onclick = async () => { if (confirm('이 브라우저에 저장한 음악을 지울까요?')) { await clear(); done(); } };
    window.WebMusic.ready.then(() => show());
    return box;
  };
})();

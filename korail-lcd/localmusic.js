/* 온라인판 전용 배경음악
   1) 사이트의 audio/ 폴더에 원래 이름의 파일이 있으면 그것을 기본 음원으로 재생
   2) 방문자가 자기 PC의 파일을 불러오면 이 브라우저(IndexedDB)에만 저장해 두고 그것을 우선 재생(어디로도 전송하지 않음) */
(function () {
  const PATHS = ['1_wait.mp3', '2_wait_old.mp3', '3_start.mp3', '4_mid.mp3', '5_term.mp3', '6_after.mp3', '7_after_old.mp3'].map(n => 'audio/' + n)
    .concat(['1_wait', '2_mid', '3_mid_old', '4_term', '5_term_old', '6_safety'].map(n => 'audio/gen/' + n + '.m4a'))
    .concat(['ktx_1', 'ktx_2', 'ktx_3', 'ktx_all', 'gen_1', 'gen_2', 'gen_3', 'gen_all'].map(n => 'audio/pack/' + n + '.m4a'));
  const urls = {}, site = {};   // urls: 이 브라우저에 저장한 파일, site: 사이트에 올라와 있는 파일
  const open = () => new Promise((ok, no) => { const r = indexedDB.open('korailMusic', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (mode, run) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('f', mode), q = run(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
  const setUrl = (path, blob) => { if (urls[path]) URL.revokeObjectURL(urls[path]); urls[path] = URL.createObjectURL(blob); };
  async function load() {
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
    return PATHS.find(p => p.split('/').pop() === name);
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

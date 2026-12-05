/* 온라인판 전용: 코레일체 파일은 사이트에 올리지 않습니다(무단배포 금지). 기기에 설치돼 있으면 그대로 쓰고,
   없으면 사용자가 가진 파일(Korail L·M·B)을 한 번 불러와 이 브라우저(IndexedDB)에만 저장해 씁니다. */
(function () {
  const WEIGHT = { L: '100 400', M: '500 600', B: '700 900' };
  const open = () => new Promise((ok, no) => { const r = indexedDB.open('korailFont', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (mode, run) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('f', mode), q = run(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
  const saved = new Set();
  async function use(w, buf) { const face = new FontFace('Korail', buf, { weight: WEIGHT[w], display: 'swap' }); await face.load(); document.fonts.add(face); saved.add(w); }
  const ready = (async () => { try { for (const w of Object.keys(WEIGHT)) { const b = await tx('readonly', s => s.get(w)); if (b) await use(w, b); } } catch (e) { } })();
  async function add(files) {
    let n = 0;
    for (const f of files) { const m = /([LMB])\.(ttf|otf|woff2?)$/i.exec(f.name); if (!m) continue; const w = m[1].toUpperCase(), buf = await f.arrayBuffer(); await use(w, buf); await tx('readwrite', s => s.put(buf, w)); n++; }
    return n;
  }
  function panel() {
    const box = document.createElement('div'); box.className = 'box';
    box.innerHTML = '<h3>코레일체 서체</h3><div class="sub" style="margin-bottom:10px">서체 파일은 배포가 금지되어 사이트에 올려 두지 않습니다. 이 기기에 코레일체가 설치돼 있으면 자동으로 쓰고, 없으면 가지고 있는 파일(Korail L·M·B)을 한 번 선택하세요. 이 브라우저에만 저장됩니다.</div><div class="row"><label class="b pri">서체 파일 선택<input type="file" accept=".ttf,.otf,.woff,.woff2" multiple hidden></label><button class="b red">저장한 서체 지우기</button></div><div class="sub" style="margin-top:8px;font-weight:700"></div>';
    const input = box.querySelector('input'), rm = box.querySelector('button'), msg = box.lastElementChild;
    const show = () => { msg.textContent = `이 브라우저에 저장한 굵기: ${saved.size ? [...saved].join(' · ') : '없음'}`; };
    input.onchange = async () => { try { if (!await add([...input.files])) { msg.textContent = '알아볼 수 있는 파일이 없습니다(이름이 L · M · B 로 끝나야 합니다).'; return; } show(); } catch (e) { msg.textContent = '불러오지 못했습니다: ' + (e && e.message || e); } };
    rm.onclick = async () => { await tx('readwrite', s => s.clear()); location.reload(); };
    ready.then(show);
    return box;
  }
  window.WebFont = { ready, add, panel };
})();

/* PAL 아카데미 — 폴더 (반마다 폴더 · 공용 폴더 · 파일 올리기 · 자료 연결 · 검색)
 * 저장: data/{aid}/folders/{id}  = { name, parent, at, by }        parent: '' (맨 위) | 폴더 id | 'c_반id'
 *       data/{aid}/files/{id}    = { name, folder, size, type, n, at, by }            올린 파일
 *                                  { name, folder, link:{t,id}, at, by }              문제지 · 발표 자료 · 포스터 · 표 문서 연결
 *       data/{aid}/blobs/{id}/{i} = base64 조각(파일 내용)   data/{aid}/filetext/{id} = 검색용 글(앞부분)
 *   반 폴더(c_반id)는 반마다 저절로 있어요. 반에 지정한 문제지(cid) · 발표 자료(cid)도 그 반 폴더에 보여요. */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, prompt1, fld, busy, db, P, S } = AC;
  const MAX = 10 * 1024 * 1024, MAXPDF = 40 * 1024 * 1024, CH = 700000;
  const maxOf = (f) => (ext(f.name) === 'pdf' ? MAXPDF : MAX);
  const LINKS = { sets: ['문제지', '#/set/'], decks: ['발표 자료', '#/ppt/'], designs: ['포스터 · 디자인', '#/design/'], books: ['표 문서', '#/timetable/'] };
  const by = () => S.user.displayName || S.user.email || '';
  const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : n >= 1024 ? Math.round(n / 1024) + 'KB' : (n || 0) + 'B');
  const ext = (n) => (/\.([a-z0-9]{1,5})$/i.exec(n || '') || [, ''])[1].toLowerCase();
  const ICON = (f) => {
    if (f.link) return { sets: ['프린트', '#2F5F9E'], decks: ['PPT', '#A9532F'], designs: ['포스터', '#7A3FB8'], books: ['표', '#2E7148'] }[f.link.t] || ['링크', '#5B6B7F'];
    const e = ext(f.name);
    if (/^(png|jpe?g|gif|webp|bmp|svg)$/.test(e)) return ['그림', '#2E7F86'];
    if (e === 'pdf') return ['PDF', '#B23B3B']; if (/^(hwp|hwpx)$/.test(e)) return ['한글', '#2F5F9E']; if (/^docx?$/.test(e)) return ['워드', '#2B579A'];
    if (/^(xlsx?|csv)$/.test(e)) return ['엑셀', '#2E7148']; if (/^pptx?$/.test(e)) return ['PPT', '#B7472A']; if (/^(mp3|m4a|wav)$/.test(e)) return ['소리', '#7A4E8C'];
    if (/^(mp4|mov|webm)$/.test(e)) return ['영상', '#9C3D54']; if (/^(zip|7z|rar)$/.test(e)) return ['압축', '#6B7A2E'];
    return [e ? e.toUpperCase() : '파일', '#5B6B7F'];
  };
  const badge = (f) => { const [t, c] = ICON(f); return el('span', { class: 'fd-ic', style: { background: c } }, t); };

  /* ---------- 데이터 ---------- */
  async function loadAll() {
    const [folders, files, sets, decks, designs, books] = await Promise.all(['folders', 'files', 'sets', 'decks', 'designs', 'books'].map((k) => db().get(P(k)).catch(() => null)));
    const D = { folders: AC.list(folders), files: AC.list(files), docs: {} };
    const slim = (o) => { const r = {}; Object.keys(o || {}).forEach((id) => { const x = o[id] || {}; r[id] = { title: x.title || '제목 없음', cid: x.cid || '', updatedAt: x.updatedAt || 0 }; }); return r; };
    D.docs = { sets: slim(sets), decks: slim(decks), designs: slim(designs), books: slim(books) };
    return D;
  }
  const classFolders = () => AC.classList().map((c) => ({ id: 'c_' + c.id, name: c.name, cls: c.id, color: c.color, virtual: true }));
  const folderOf = (D, id) => (id && id.startsWith('c_') ? classFolders().find((f) => f.id === id) : D.folders.find((f) => f.id === id));
  const pathOf = (D, id) => { const out = []; let f = folderOf(D, id), n = 0; while (f && n++ < 20) { out.unshift(f); f = f.parent ? folderOf(D, f.parent) : null; } return out; };
  function itemsIn(D, fid) {
    const subs = D.folders.filter((f) => (f.parent || '') === (fid || '')).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    const files = D.files.filter((f) => (f.folder || '') === (fid || ''));
    const auto = [];
    if (fid && fid.startsWith('c_')) {
      const cid = fid.slice(2);
      ['sets', 'decks'].forEach((t) => Object.keys(D.docs[t]).forEach((id) => { if (D.docs[t][id].cid === cid && !files.some((f) => f.link && f.link.t === t && f.link.id === id)) auto.push({ id: 'auto_' + t + id, name: D.docs[t][id].title, link: { t, id }, at: D.docs[t][id].updatedAt, auto: true }); }));
    }
    const fl = files.concat(auto).map((f) => (f.link ? Object.assign({}, f, { name: ((D.docs[f.link.t] || {})[f.link.id] || {}).title || f.name || '(지운 자료)' }) : f));
    return { subs, files: fl.sort((a, b) => (b.at || 0) - (a.at || 0)) };
  }

  /* ---------- 파일 올리기 · 받기 ---------- */
  const b64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  async function textOf(file) {
    const e = ext(file.name);
    try {
      if (/^(txt|csv|md)$/.test(e)) return (await file.text()).slice(0, 20000);
      if (/^(docx|hwpx)$/.test(e) && AC.office) return String(await AC.office.readText(file)).slice(0, 20000);
      if (e === 'pdf' && AC.pdfText) return String(await AC.pdfText(await file.arrayBuffer(), 6)).slice(0, 20000);
      if (e === 'xlsx' && AC.office) { const sh = await AC.office.readXlsx(file); return sh.map((s) => s.name + ' ' + Object.values(s.cells || {}).map((c) => c.v).join(' ')).join('\n').slice(0, 20000); }
    } catch (err) { /* 글을 못 읽어도 이름으로는 찾을 수 있어요 */ }
    return '';
  }
  async function upload(files, folder, onDone) {
    if (!AC.need('folders')) return [];
    const list = Array.from(files || []); if (!list.length) return [];
    const big = list.filter((f) => f.size > maxOf(f)); if (big.length) toast(`너무 큰 파일은 올릴 수 없어요 (PDF 40MB · 다른 파일 10MB): ${big.map((f) => f.name).join(', ')}`, 'err');
    const ok = list.filter((f) => f.size <= maxOf(f)); let done = 0; const ids = [];
    for (const f of ok) {
      toast(`올리는 중… ${f.name} (${done + 1}/${ok.length})`);
      const id = AC.rid(12); const data = b64(await f.arrayBuffer()); const n = Math.ceil(data.length / CH) || 1;
      for (let i = 0; i < n; i++) { await db().set(P(`blobs/${id}/${i}`), data.slice(i * CH, (i + 1) * CH)); if (n > 3) toast(`올리는 중… ${f.name} ${Math.round(((i + 1) / n) * 100)}%`); }
      const text = await textOf(f); if (text) await db().set(P('filetext/' + id), text);
      await db().set(P('files/' + id), { name: f.name.slice(0, 160), folder: folder || '', size: f.size, type: f.type || '', n, at: Date.now(), by: by() });
      done++; ids.push(id);
    }
    if (done) toast(`${done}개 파일을 올렸어요`, 'ok');
    if (onDone) onDone();
    return ids;
  }
  async function blobOf(f) {
    const parts = []; for (let i = 0; i < (f.n || 1); i++) parts.push((await db().get(P(`blobs/${f.id}/${i}`))) || '');
    const bin = atob(parts.join('')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: f.type || 'application/octet-stream' });
  }
  async function openFile(f, how) {
    if (f.link) { AC.go(LINKS[f.link.t][1] + f.link.id); return; }
    const w = how === 'view' ? g.open('', '_blank') : null;
    try {
      const b = await blobOf(f);
      if (w) { w.location.href = URL.createObjectURL(b); return; }
      AC.download(f.name, b);
    } catch (e) { if (w) w.close(); toast('파일을 열지 못했어요: ' + (e.message || e), 'err'); }
  }
  const viewable = (f) => !f.link && /^(png|jpe?g|gif|webp|svg|pdf|txt|mp3|mp4|m4a|webm)$/.test(ext(f.name));
  const isPdf = (f) => !f.link && ext(f.name) === 'pdf';
  const isHwp = (f) => !f.link && /^(hwp|hwpx)$/.test(ext(f.name));
  const isWord = (f) => !f.link && ext(f.name) === 'docx';
  const isDoc = (f) => isHwp(f) || isWord(f);
  /** 이미 올린 파일 내용 바꿔 저장 (한글 · 워드 고치기) */
  async function replace(f, bytes, type) {
    if (!AC.need('folders')) throw new Error('파일 권한이 없어요.');
    if (bytes.length > MAX) throw new Error(`${Math.round(MAX / 1048576)}MB보다 커서 저장할 수 없어요.`);
    const data = b64(bytes), n = Math.ceil(data.length / CH) || 1;
    for (let i = 0; i < n; i++) await db().set(P(`blobs/${f.id}/${i}`), data.slice(i * CH, (i + 1) * CH));
    for (let i = n; i < (f.n || 1); i++) await db().remove(P(`blobs/${f.id}/${i}`));
    const at = Date.now(); await db().update(P('files/' + f.id), Object.assign({ size: bytes.length, n, at, by: by() }, type ? { type } : {}));
    Object.assign(f, { size: bytes.length, n, at });
    const text = await textOf(new File([bytes], f.name, { type: type || '' })); if (text) await db().set(P('filetext/' + f.id), text);
  }
  async function ensureFolder(name) {
    const all = AC.list(await db().get(P('folders')));
    const hit = all.find((x) => !x.parent && x.name === name); if (hit) return hit.id;
    const id = AC.rid(10); await db().set(P('folders/' + id), { name, parent: '', at: Date.now(), by: by() }); return id;
  }
  /** 파일 지우기 (확인 창 포함) → 지웠으면 true */
  async function removeFile(f) {
    if (!AC.need('folders')) return false;
    if (!(await confirmBox('삭제', `"${f.name}" 파일을 삭제할까요? 되돌릴 수 없어요.`, '삭제', true))) return false;
    try { await db().remove(P('files/' + f.id)); await db().remove(P('blobs/' + f.id)); await db().remove(P('filetext/' + f.id)); toast('지웠어요', 'ok'); return true; }
    catch (e) { toast('지우지 못했어요: ' + (e.message || e), 'err'); return false; }
  }
  AC.fileStore = { remove: removeFile, upload, blobOf, loadAll, ext, size, isPdf, isHwp, isWord, isDoc, replace, ensureFolder, MAX, MAXPDF };

  /* ---------- 고르기 창 ---------- */
  function pickFolder(D, title, exclude) {
    const sel = el('select', {}, el('option', { value: '' }, '맨 위 (폴더 밖)'));
    const add = (parent, depth) => {
      const kids = parent === '' ? classFolders().concat(D.folders.filter((f) => !f.parent)) : D.folders.filter((f) => f.parent === parent);
      kids.forEach((f) => { if (f.id === exclude) return; sel.appendChild(el('option', { value: f.id }, '　'.repeat(depth) + (f.virtual ? '반 · ' : '') + f.name)); add(f.id, depth + 1); });
    };
    add('', 0);
    return modal(title, fld('폴더', sel), [{ label: '취소' }, { label: '확인', primary: true }]).then((v) => (v === '확인' ? sel.value : null));
  }
  async function linkDocs(D, folder, onDone) {
    let t = 'sets'; const box = el('div', { class: 'fd-pick' }); const picked = new Set();
    const tabsBox = el('div');
    const draw = () => {
      mount(tabsBox, AC.tabs(Object.entries(LINKS).map(([k, [n]]) => [k, n]), t, (k) => { t = k; picked.clear(); draw(); }));
      const docs = Object.entries(D.docs[t]).sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
      mount(box, docs.length ? docs.map(([id, x]) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: picked.has(id), onchange: (e) => { if (e.target.checked) picked.add(id); else picked.delete(id); } }), el('span', { class: 'grow' }, x.title), el('span', { class: 'faint' }, x.cid && S.classes[x.cid] ? S.classes[x.cid].name + ' · ' : '', AC.fmtDT(x.updatedAt))))
        : el('p', { class: 'muted' }, '아직 없어요.'));
    };
    draw();
    const v = await modal('자료 연결', el('div', {}, tabsBox, box, el('p', { class: 'faint', style: 'font-size:.84rem;margin-top:8px' }, '자료는 복사되지 않고 바로가기로 들어가요. 고치면 폴더에서도 바뀐 내용으로 열려요.')), [{ label: '취소' }, { label: '넣기', primary: true }], { wide: true });
    if (v !== '넣기' || !picked.size) return;
    const up = {}; picked.forEach((id) => { up[AC.rid(12)] = { name: D.docs[t][id].title, folder: folder || '', link: { t, id }, at: Date.now(), by: by() }; });
    await db().update(P('files'), up); toast(`${picked.size}개를 넣었어요`, 'ok'); onDone();
  }

  /* ---------- 화면 ---------- */
  async function view(host, fid, opt) {
    opt = opt || {};
    let D = await loadAll(); let q = ''; let texts = null; let mode = localStorage.getItem('palacademy:fdview') || 'grid';
    const body = el('div'); const crumbs = el('div', { class: 'fd-crumb' });
    const reload = async () => { D = await loadAll(); texts = null; draw(); };
    const go = (id) => { if (opt.embed) { fid = id; draw(); } else AC.go('#/folders' + (id ? '/' + id : '')); };
    const fileIn = el('input', { type: 'file', multiple: true, hidden: true, onchange: (e) => { upload(e.target.files, fid, reload); e.target.value = ''; } });
    const search = el('input', { type: 'search', class: 'fd-search', placeholder: opt.embed ? '이 반 폴더에서 찾기' : '모든 폴더에서 찾기 (파일 이름 · 내용 · 자료 제목)', oninput: async (e) => { q = e.target.value.trim(); if (q && !texts) { texts = (await db().get(P('filetext'))) || {}; } draw(); } });
    const menu = (f, isFolder) => el('div', { class: 'fd-menu' },
      isFolder ? null : (viewable(f) ? el('button', { type: 'button', title: '새 창에서 보기', onclick: (e) => { e.stopPropagation(); openFile(f, 'view'); } }, '보기') : null),
      !isFolder && isPdf(f) ? el('button', { type: 'button', title: 'PDF 도구 (쪽 뽑기 · 고치기 · 문제 가져오기)', onclick: (e) => { e.stopPropagation(); AC.go('#/pdf/' + f.id); } }, 'PDF 도구') : null,
      !isFolder && isDoc(f) ? el('button', { type: 'button', title: isHwp(f) ? '한글 파일 보기 · 고치기' : '워드 파일 보기 · 고치기', onclick: (e) => { e.stopPropagation(); AC.go((isHwp(f) ? '#/hwp/' : '#/word/') + f.id); } }, '고치기') : null,
      isFolder || f.link ? null : el('button', { type: 'button', title: '내려받기', onclick: (e) => { e.stopPropagation(); openFile(f); } }, '받기'),
      f.virtual || f.auto ? null : el('button', { type: 'button', title: '이름 바꾸기', onclick: async (e) => { e.stopPropagation(); const n = await prompt1('이름 바꾸기', '이름', f.name); if (n) { await db().update(P((isFolder ? 'folders/' : 'files/') + f.id), { name: n.slice(0, 160) }); reload(); } } }, '이름'),
      f.virtual || f.auto ? null : el('button', { type: 'button', title: '옮기기', onclick: async (e) => { e.stopPropagation(); const to = await pickFolder(D, '어디로 옮길까요?', isFolder ? f.id : null); if (to === null) return; if (isFolder && pathOf(D, to).some((x) => x.id === f.id)) return toast('자기 안으로는 옮길 수 없어요', 'err'); await db().update(P((isFolder ? 'folders/' : 'files/') + f.id), isFolder ? { parent: to } : { folder: to }); reload(); } }, '옮기기'),
      f.virtual || f.auto ? null : el('button', { type: 'button', class: 'del', title: '삭제', onclick: async (e) => {
        e.stopPropagation();
        if (isFolder) { const it = itemsIn(D, f.id); if (it.subs.length || it.files.some((x) => !x.auto)) return toast('폴더 안을 먼저 비워 주세요', 'err'); if (!(await confirmBox('폴더 삭제', `"${f.name}" 폴더를 삭제할까요?`, '삭제', true))) return; await db().remove(P('folders/' + f.id)); return reload(); }
        if (!(await confirmBox('삭제', f.link ? `"${f.name}" 바로가기를 폴더에서 뺄까요? (원래 자료는 그대로 있어요)` : `"${f.name}" 파일을 삭제할까요? 되돌릴 수 없어요.`, '삭제', true))) return;
        await db().remove(P('files/' + f.id)); if (!f.link) { await db().remove(P('blobs/' + f.id)); await db().remove(P('filetext/' + f.id)); } reload();
      } }, '삭제'));
    const fileRow = (f, showPath) => el('div', { class: 'fd-item', title: f.name, onclick: () => (isPdf(f) ? AC.go('#/pdf/' + f.id) : isHwp(f) ? AC.go('#/hwp/' + f.id) : isWord(f) ? AC.go('#/word/' + f.id) : f.link || !viewable(f) ? openFile(f) : openFile(f, 'view')) },
      badge(f), el('div', { class: 'fd-nm' }, el('b', {}, f.name), el('span', { class: 'faint' }, showPath ? pathOf(D, f.folder).map((x) => x.name).join(' › ') || '맨 위' : f.link ? LINKS[f.link.t][0] + (f.auto ? ' · 반 지정' : '') : size(f.size), ' · ', AC.fmtDate(f.at))), menu(f, false));
    const folderRow = (f, showPath) => el('div', { class: 'fd-item folder', onclick: () => go(f.id) },
      el('span', { class: 'fd-ic fold', style: f.color ? { color: f.color } : null, html: '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M3 6h6l2 2h10v11H3z" fill="currentColor"/></svg>' }),
      el('div', { class: 'fd-nm' }, el('b', {}, f.name), el('span', { class: 'faint' }, showPath ? pathOf(D, f.parent).map((x) => x.name).join(' › ') || '맨 위' : f.virtual ? '반 폴더' : '폴더')), menu(f, true));
    const draw = () => {
      const path = pathOf(D, fid);
      mount(crumbs, opt.embed && fid === opt.root ? null : [el('a', { href: '#', onclick: (e) => { e.preventDefault(); go(opt.embed ? opt.root : ''); } }, opt.embed ? '반 폴더' : '폴더')].concat((opt.embed ? path.filter((x) => x.id !== opt.root) : path).flatMap((x) => [' › ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); go(x.id); } }, x.name)])));
      if (q) {
        const k = q.toLowerCase(); const inScope = (folder) => !opt.embed || pathOf(D, folder).some((x) => x.id === opt.root);
        const fs = D.folders.concat(opt.embed ? [] : classFolders()).filter((f) => f.name.toLowerCase().includes(k) && (!opt.embed || inScope(f.parent)));
        let all = D.files.map((f) => (f.link ? Object.assign({}, f, { name: ((D.docs[f.link.t] || {})[f.link.id] || {}).title || f.name }) : f));
        classFolders().forEach((cf) => { if (!opt.embed || cf.id === opt.root) itemsIn(D, cf.id).files.filter((x) => x.auto).forEach((x) => all.push(Object.assign({ folder: cf.id }, x))); });
        const hit = all.filter((f) => inScope(f.folder) && (f.name.toLowerCase().includes(k) || (texts && texts[f.id] && String(texts[f.id]).toLowerCase().includes(k))));
        mount(body, el('p', { class: 'muted fd-found' }, `"${q}" 찾은 결과 ${fs.length + hit.length}개`), fs.length + hit.length ? el('div', { class: 'fd-list list' }, fs.map((f) => folderRow(f, true)), hit.map((f) => fileRow(f, true))) : el('div', { class: 'card empty' }, '찾는 파일이 없어요.'));
        return;
      }
      const { subs, files } = itemsIn(D, fid);
      const top = !fid ? classFolders() : [];
      const cnt = top.length + subs.length + files.length;
      mount(body,
        !fid ? el('h3', { class: 'fd-h' }, '반 폴더') : null,
        !fid ? (top.length ? el('div', { class: 'fd-list ' + mode }, top.map((f) => folderRow(f))) : el('p', { class: 'muted' }, '반을 만들면 반마다 폴더가 저절로 생겨요.')) : null,
        !fid ? el('h3', { class: 'fd-h' }, '공용 폴더 · 파일') : null,
        subs.length + files.length ? el('div', { class: 'fd-list ' + mode }, subs.map((f) => folderRow(f)), files.map((f) => fileRow(f))) : (fid || !top.length ? el('div', { class: 'card empty fd-drop-hint' }, cnt ? '' : '비어 있어요. 파일을 끌어다 놓거나 [파일 올리기]를 누르세요.') : el('p', { class: 'muted' }, '공용 폴더가 없어요. [새 폴더]로 만들 수 있어요.')));
    };
    const toggleView = el('button', { class: 'btn btn-ghost btn-sm', title: '보기 방식', onclick: () => { mode = mode === 'grid' ? 'list' : 'grid'; localStorage.setItem('palacademy:fdview', mode); toggleView.textContent = mode === 'grid' ? '목록 보기' : '아이콘 보기'; draw(); } }, mode === 'grid' ? '목록 보기' : '아이콘 보기');
    const tools = el('div', { class: 'fd-tools' }, search, el('span', { class: 'grow' }), toggleView,
      el('button', { class: 'btn btn-ghost', onclick: async () => { const n = await prompt1('새 폴더', '폴더 이름', '', '예: 1단원 · 기출 · 숙제'); if (n) { await db().set(P('folders/' + AC.rid(10)), { name: n.slice(0, 60), parent: fid || '', at: Date.now(), by: by() }); reload(); } } }, '새 폴더'),
      el('button', { class: 'btn btn-ghost', onclick: () => linkDocs(D, fid, reload) }, '자료 연결'),
      el('button', { class: 'btn btn-ghost', title: '빈 한글 문서를 만들어 바로 고쳐요', onclick: () => AC.go('#/hwp/new' + (fid && !fid.startsWith('c_') ? '?f=' + fid : '')) }, '새 한글'),
      el('button', { class: 'btn btn-ghost', title: '빈 워드 문서를 만들어 바로 고쳐요', onclick: () => AC.go('#/word/new' + (fid && !fid.startsWith('c_') ? '?f=' + fid : '')) }, '새 워드'),
      el('button', { class: 'btn btn-primary', onclick: () => fileIn.click() }, '파일 올리기'), fileIn);
    const wrap = el('div', { class: 'fd-wrap', ondragover: (e) => { if (Array.from(e.dataTransfer.types || []).includes('Files')) { e.preventDefault(); wrap.classList.add('drag'); } }, ondragleave: (e) => { if (!wrap.contains(e.relatedTarget)) wrap.classList.remove('drag'); }, ondrop: (e) => { e.preventDefault(); wrap.classList.remove('drag'); upload(e.dataTransfer.files, fid, reload); } }, crumbs, body);
    mount(host, opt.embed ? null : AC.head('', '폴더'), tools, wrap,
      el('p', { class: 'faint fd-foot' }, '파일 하나에 10MB(PDF는 40MB)까지 올릴 수 있어요. PDF를 누르면 PDF 도구(쪽 뽑기 · 고치기 · 문제 가져오기)가, 한글(hwp · hwpx)·워드(docx)를 누르면 바로 고칠 수 있는 편집 화면이 열려요. 한글(hwpx) · 워드 · 엑셀 · PDF는 내용으로도 찾을 수 있어요.'));
    draw();
  }

  AC.route('folders', async (main, [fid]) => view(main, fid || ''));
  AC.folderView = (host, cid) => view(host, 'c_' + cid, { embed: true, root: 'c_' + cid });
})(window);

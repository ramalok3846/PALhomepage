/* PAL 아카데미 — PDF 도구 · 교재 · 기출
 * #/pdf/{파일id}[?m=view|pick|edit|import&exam=시험id]  PDF 도구 — 보기 · 쪽 뽑기 · 고치기 · 문제 가져오기
 * #/library[/exams]                                     교재 · 기출 — 교재 PDF 모아 보기 · 모의고사 · 수능 10년 목록
 * 저장: PDF 는 폴더 파일(data/{aid}/files · blobs) 그대로예요. 고친 PDF 는 새 파일로 저장하거나 원본을 바꿔요.
 *       data/{aid}/exams/{시험id}/files/{id} = { fid, kind: 'q'|'a'|'etc', label, at, by }   시험id 예: 2025-g3-06 (2025년 고3 6월)
 *   시험지 PDF 는 저작권(한국교육과정평가원 · 시도 교육청) 때문에 PAL 이 미리 넣어 두지 않아요.
 *   공식 사이트(EBSi · 평가원)에서 받은 파일을 학원이 시험 칸에 올려 연결해요.
 * 그리기는 pdf.js, 새 PDF 만들기는 pdf-lib (palacademy/vendor 에 있고 필요할 때만 불러와요). */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, prompt1, fld, busy, db, P, S, esc } = AC;
  const by = () => S.user.displayName || S.user.email || '';
  const BASE = (() => { try { return new URL('../vendor/', document.currentScript.src).href; } catch (e) { return location.origin + '/palacademy/vendor/'; } })();
  const CHUNK = 700000, A4 = [595.28, 841.89];
  const FONT = "'Malgun Gothic','맑은 고딕','Apple SD Gothic Neo','Noto Sans KR',sans-serif";
  const r1 = (v) => Math.round(v * 10) / 10;

  /* ---------- 도구 불러오기 (처음 쓸 때 한 번) ---------- */
  let jsP = null, libP = null;
  const pdfjs = () => jsP || (jsP = import(BASE + 'pdfjs/pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = BASE + 'pdfjs/pdf.worker.min.mjs'; return m; })
    .catch((e) => { jsP = null; throw new Error('PDF 도구를 불러오지 못했어요. 새로고침해 주세요. (' + (e.message || e) + ')'); }));
  function pdflib() {
    if (g.PDFLib) return Promise.resolve(g.PDFLib);
    return libP || (libP = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = BASE + 'pdf-lib/pdf-lib.min.js';
      s.onload = () => (g.PDFLib ? res(g.PDFLib) : rej(new Error('PDF 만들기 도구를 불러오지 못했어요.')));
      s.onerror = () => { libP = null; s.remove(); rej(new Error('PDF 만들기 도구를 불러오지 못했어요.')); };
      document.head.appendChild(s);
    }));
  }
  async function openDoc(bytes) {
    const lib = await pdfjs();
    try {
      return await lib.getDocument({ data: bytes.slice(), cMapUrl: BASE + 'pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: BASE + 'pdfjs/standard_fonts/', wasmUrl: BASE + 'pdfjs/wasm/', iccUrl: BASE + 'pdfjs/iccs/', isEvalSupported: false }).promise;
    } catch (e) {
      if (e && e.name === 'PasswordException') throw new Error('암호가 걸린 PDF예요. 암호를 푼 파일을 올려 주세요.');
      throw new Error('PDF를 열지 못했어요: ' + ((e && e.message) || e));
    }
  }
  const closeDoc = (doc) => { try { const t = doc && doc.loadingTask; Promise.resolve(t ? t.destroy() : doc.destroy()).catch(() => null); } catch (e) { /* 이미 닫힘 */ } };
  async function pageText(doc, no) { const tc = await (await doc.getPage(no)).getTextContent(); return tc.items.map((x) => (x.str || '') + (x.hasEOL ? '\n' : '')).join(''); }
  /** PDF 앞쪽 글자 (폴더 검색용) */
  AC.pdfText = async (buf, max) => {
    const doc = await openDoc(new Uint8Array(buf)); let out = '';
    try { for (let i = 1; i <= Math.min(doc.numPages, max || 6); i++) out += (await pageText(doc, i)) + '\n'; } finally { closeDoc(doc); }
    return out;
  };

  /* ---------- 이 기기에 PDF 보관 (다시 열 때 빨라요) ---------- */
  let idbP = null;
  const idb = () => idbP || (idbP = new Promise((res) => { try { const r = indexedDB.open('palacademy-cache', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); } catch (e) { res(null); } }));
  const idbDo = async (mode, fn) => { const d = await idb(); if (!d) return null; return new Promise((res) => { try { const rq = fn(d.transaction('files', mode).objectStore('files')); rq.onsuccess = () => res(rq.result === undefined ? null : rq.result); rq.onerror = () => res(null); } catch (e) { res(null); } }); };
  const CK = 'palacademy:pdfcache';
  const cacheGet = (key) => idbDo('readonly', (st) => st.get(key));
  async function cachePut(key, buf) {
    if (!buf || buf.byteLength > 60 * 1024 * 1024) return;
    let keys = []; try { keys = JSON.parse(localStorage.getItem(CK) || '[]'); } catch (e) { keys = []; }
    keys = keys.filter((k) => k !== key); keys.push(key);
    while (keys.length > 8) { const old = keys.shift(); idbDo('readwrite', (st) => st.delete(old)); }
    try { localStorage.setItem(CK, JSON.stringify(keys)); } catch (e) { /* 보관 목록만 못 남겨요 */ }
    await idbDo('readwrite', (st) => st.put(buf, key));
  }

  /* ---------- 파일 읽기 · 저장 ---------- */
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  async function bytesOf(f, onProg) {
    const key = `${S.aid}:${f.id}:${f.at || 0}`;
    const hit = await cacheGet(key); if (hit) return new Uint8Array(hit);
    const n = f.n || 1, parts = new Array(n); let done = 0;
    for (let i = 0; i < n; i += 4) {
      await Promise.all(Array.from({ length: Math.min(4, n - i) }, async (_, k) => { parts[i + k] = (await db().get(P(`blobs/${f.id}/${i + k}`))) || ''; done++; if (onProg) onProg(done / n); }));
    }
    const bin = atob(parts.join('')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    cachePut(key, u.buffer);
    return u;
  }
  async function saveNew(bytes, name, folder) {
    const ids = await AC.fileStore.upload([new File([bytes], name, { type: 'application/pdf' })], folder || '');
    return ids[0] || null;
  }
  async function replaceOriginal(f, bytes) {
    if (bytes.length > AC.fileStore.MAXPDF) throw new Error('40MB보다 커져서 저장할 수 없어요. 쪽을 나눠 저장해 주세요.');
    const data = b64(bytes); const n = Math.ceil(data.length / CHUNK) || 1;
    for (let i = 0; i < n; i++) { await db().set(P(`blobs/${f.id}/${i}`), data.slice(i * CHUNK, (i + 1) * CHUNK)); if (n > 3) toast(`저장하는 중… ${Math.round(((i + 1) / n) * 100)}%`); }
    for (let i = n; i < (f.n || 1); i++) await db().remove(P(`blobs/${f.id}/${i}`));
    const at = Date.now(); await db().update(P('files/' + f.id), { size: bytes.length, n, at, by: by() });
    Object.assign(f, { size: bytes.length, n, at });
    await cachePut(`${S.aid}:${f.id}:${at}`, bytes.slice().buffer);
  }
  const fileName = (s) => String(s || 'PDF').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  async function ensureFolder(name) {
    const all = AC.list(await db().get(P('folders')));
    const hit = all.find((x) => !x.parent && x.name === name); if (hit) return hit.id;
    const id = AC.rid(10); await db().set(P('folders/' + id), { name, parent: '', at: Date.now(), by: by() }); return id;
  }

  /* ---------- 쪽 그리기 ---------- */
  // 한꺼번에 너무 많이 그리지 않게 줄 세워요 (동시에 2쪽)
  const queue = (() => { const q = []; let n = 0; const next = () => { while (n < 2 && q.length) { const job = q.shift(); n++; job().finally(() => { n--; next(); }); } }; return (fn) => new Promise((res, rej) => { q.push(() => Promise.resolve().then(fn).then(res, rej)); next(); }); })();
  async function dims(W, no) { if (!W.dims[no]) { const v = (await W.doc.getPage(no)).getViewport({ scale: 1 }); W.dims[no] = { w: v.width, h: v.height }; } return W.dims[no]; }
  /** no 쪽을 cssW 너비로 그려요. rot = 더 돌린 각도. → 보이는 크기(pt) */
  async function paint(doc, no, cv, cssW, rot, hi) {
    const page = await doc.getPage(no);
    const r = ((((page.rotate || 0) + (rot || 0)) % 360) + 360) % 360;
    const v1 = page.getViewport({ scale: 1, rotation: r });
    const k = Math.min(hi || 2, Math.max(1, g.devicePixelRatio || 1));
    const v = page.getViewport({ scale: (cssW / v1.width) * k, rotation: r });
    if (cv._rt) { const old = cv._rt; try { old.cancel(); } catch (e) { /* 이미 끝남 */ } try { await old.promise; } catch (e) { /* 그만둠 */ } }
    cv.width = Math.max(1, Math.floor(v.width)); cv.height = Math.max(1, Math.floor(v.height));
    cv.style.width = cssW + 'px'; cv.style.height = (cssW * v1.height) / v1.width + 'px';
    const rt = page.render({ canvas: cv, viewport: v }); cv._rt = rt;
    try { await rt.promise; } finally { if (cv._rt === rt) cv._rt = null; }
    return { w: v1.width, h: v1.height, r };
  }
  const quiet = (e) => { if (!/cancel/i.test(String((e && e.name) || '') + String((e && e.message) || ''))) console.warn(e); };
  function lazy(onIn, onOut, margin) {
    if (!('IntersectionObserver' in g)) return { watch: (n) => onIn(n), stop() {} };
    const io = new IntersectionObserver((ents) => ents.forEach((e) => (e.isIntersecting ? onIn(e.target) : onOut && onOut(e.target))), { rootMargin: margin || '500px' });
    return { watch: (n) => io.observe(n), stop: () => io.disconnect() };
  }

  /* ---------- 쪽 범위 (1-3, 7) ---------- */
  function parseRange(s, n) {
    const out = [];
    String(s || '').replace(/\s*[-~–]\s*/g, '-').split(/[,\s]+/).forEach((t) => {
      const m = /^(\d+)(?:-(\d+))?$/.exec(t); if (!m) return;
      let a = Number(m[1]), b = m[2] ? Number(m[2]) : a; if (a > b) [a, b] = [b, a];
      for (let i = Math.max(1, a); i <= Math.min(n, b); i++) if (!out.includes(i)) out.push(i);
    });
    return out;
  }
  function toRange(list) { const out = []; for (let i = 0; i < list.length; i++) { let j = i; while (j + 1 < list.length && list[j + 1] === list[j] + 1) j++; out.push(j > i ? `${list[i]}-${list[j]}` : String(list[i])); i = j; } return out.join(', '); }

  /* ---------- 고친 내용 그리기 (화면 · 저장 같은 함수) ----------
   * 쪽에 그린 것(ann): 보이는 쪽 기준 좌표(pt, 왼쪽 위가 0,0)
   *   {t:'text', x, y, w, s, c, b, bg, text} · {t:'rect'|'hl'|'box', x, y, w, h, c, lw} · {t:'pen', pts:[[x,y]…], c, lw} · {t:'img', x, y, w, h, src} */
  const IMGS = new Map();
  function imgOf(src, onload) {
    let im = IMGS.get(src);
    if (!im) { im = new Image(); if (onload) im.addEventListener('load', onload, { once: true }); im.src = src; IMGS.set(src, im); if (IMGS.size > 80) IMGS.delete(IMGS.keys().next().value); }
    else if (!im.complete && onload) im.addEventListener('load', onload, { once: true });
    return im;
  }
  const loadImg = (src) => new Promise((res, rej) => { const im = imgOf(src); if (im.complete && im.naturalWidth) return res(im); im.addEventListener('load', () => res(im), { once: true }); im.addEventListener('error', () => rej(new Error('그림을 읽지 못했어요')), { once: true }); });
  function textLines(c, a) {
    c.font = `${a.b ? '700 ' : ''}${a.s}px ${FONT}`;
    const out = []; const maxW = a.w || 1e9;
    String(a.text || '').split('\n').forEach((para) => {
      let line = '';
      for (const ch of para) { const t = line + ch; if (line && c.measureText(t).width > maxW) { out.push(line); line = ch === ' ' ? '' : ch; } else line = t; }
      out.push(line);
    });
    return out;
  }
  const MEAS = document.createElement('canvas').getContext('2d');
  const textH = (a) => Math.max(1, textLines(MEAS, a).length) * a.s * 1.3;
  function paintAnn(c, a, onImg) {
    c.save();
    if (a.t === 'rect') { c.fillStyle = a.c || '#fff'; c.fillRect(a.x, a.y, a.w, a.h); }
    else if (a.t === 'hl') { c.globalAlpha = 0.38; c.fillStyle = a.c || '#FFE14D'; c.fillRect(a.x, a.y, a.w, a.h); }
    else if (a.t === 'box') { c.strokeStyle = a.c || '#D03B3B'; c.lineWidth = a.lw || 2; c.strokeRect(a.x, a.y, a.w, a.h); }
    else if (a.t === 'pen') {
      c.strokeStyle = a.c || '#D03B3B'; c.lineWidth = a.lw || 2; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
      a.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (a.pts.length === 1) c.lineTo(a.pts[0][0] + 0.01, a.pts[0][1]); c.stroke();
    } else if (a.t === 'text') {
      const ls = textLines(c, a), lh = a.s * 1.3;
      if (a.bg) { c.fillStyle = a.bg; c.fillRect(a.x - 2, a.y - 1, (a.w || Math.max(...ls.map((l) => c.measureText(l).width))) + 4, ls.length * lh + 2); }
      c.fillStyle = a.c || '#111'; c.textBaseline = 'top'; ls.forEach((l, i) => c.fillText(l, a.x, a.y + i * lh + (lh - a.s) / 2));
    } else if (a.t === 'img') { const im = imgOf(a.src, onImg); if (im.complete && im.naturalWidth) c.drawImage(im, a.x, a.y, a.w, a.h); }
    c.restore();
  }
  function bbox(a) {
    if (a.t === 'pen') { const xs = a.pts.map((p) => p[0]), ys = a.pts.map((p) => p[1]), m = (a.lw || 2) / 2 + 2; const x = Math.min(...xs) - m, y = Math.min(...ys) - m; return { x, y, w: Math.max(...xs) + m - x, h: Math.max(...ys) + m - y }; }
    if (a.t === 'text') return { x: a.x, y: a.y, w: a.w, h: textH(a) };
    return { x: a.x, y: a.y, w: a.w, h: a.h };
  }
  /** 쪽을 시계 방향(cw) 또는 반대로 90° 돌릴 때 그린 것도 같이 옮겨요. D = 돌리기 전 보이는 크기 */
  function rotAnn(a, D, cw) {
    const T = cw ? ([x, y]) => [D.h - y, x] : ([x, y]) => [y, D.w - x];
    if (a.t === 'pen') { a.pts = a.pts.map((p) => T(p).map(r1)); return; }
    if (a.t === 'rect' || a.t === 'hl' || a.t === 'box') { const [x1, y1] = T([a.x, a.y]), [x2, y2] = T([a.x + a.w, a.y + a.h]); Object.assign(a, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) }); return; }
    const h = a.t === 'text' ? textH(a) : a.h; const [cx, cy] = T([a.x + a.w / 2, a.y + h / 2]); a.x = cx - a.w / 2; a.y = cy - h / 2;
  }
  async function annPng(ann, Dw, Dh) {
    const k = Math.min(3, Math.sqrt(16e6 / (Dw * Dh)));
    for (const a of ann) if (a.t === 'img') await loadImg(a.src).catch(() => null);
    const cv = document.createElement('canvas'); cv.width = Math.ceil(Dw * k); cv.height = Math.ceil(Dh * k);
    const c = cv.getContext('2d'); c.scale(k, k); ann.forEach((a) => paintAnn(c, a));
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  }

  /** 새 PDF 만들기. items = [{i: 원래 쪽(0부터) | null(빈 쪽), rot, ann, w, h}] */
  async function buildPdf(W, items) {
    const L = await pdflib();
    let src;
    try { src = await L.PDFDocument.load(W.bytes, { ignoreEncryption: true, updateMetadata: false }); } catch (e) { throw new Error('이 PDF는 쪽을 옮겨 담을 수 없어요 (' + (e.message || e) + ')'); }
    const out = await L.PDFDocument.create();
    const idx = items.filter((x) => x.i != null).map((x) => x.i);
    const copied = idx.length ? await out.copyPages(src, idx) : [];
    let k = 0;
    for (const it of items) {
      let page, R;
      if (it.i == null) { page = out.addPage([it.w || A4[0], it.h || A4[1]]); R = (((it.rot || 0) % 360) + 360) % 360; }
      else { page = out.addPage(copied[k++]); R = (((page.getRotation().angle || 0) + (it.rot || 0)) % 360 + 360) % 360; }
      if (R || it.rot) page.setRotation(L.degrees(R));
      if (it.ann && it.ann.length) {
        const b = page.getCropBox(), W0 = b.width, H0 = b.height, sw = R % 180 !== 0;
        const Dw = sw ? H0 : W0, Dh = sw ? W0 : H0;
        const img = await out.embedPng(await annPng(it.ann, Dw, Dh));
        const [x, y] = { 0: [b.x, b.y], 90: [b.x + W0, b.y], 180: [b.x + W0, b.y + H0], 270: [b.x, b.y + H0] }[R];
        page.drawImage(img, { x, y, width: Dw, height: Dh, rotate: L.degrees(R) });
      }
    }
    return out.save();
  }
  function openPdfTab(bytes) {
    const w = g.open('', '_blank'); if (!w) { toast('팝업을 허용해 주세요', 'err'); return; }
    w.location.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  }

  /* ---------- 문제지에 넣기 ---------- */
  const p2h = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\r?\n/g, '<br>');
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
  const toProb = (p, extra) => {
    const o = { id: uid(), section: p.section || '', type: p.type || '단답형', stem: p2h(p.stem || ''), choices: (p.choices || []).map(p2h), answer: p2h(String(p.answer == null ? '' : p.answer)), sols: (p.sols && p.sols.length ? p.sols : p.solution ? [{ title: '풀이', body: p.solution }] : []).filter((x) => x && (x.body || x.title)).map((x) => ({ title: x.title || '', body: p2h(x.body || '') })), note: p2h(p.note || ''), difficulty: p.difficulty || 3, unit: p.unit || '', source: p.source || '', points: p.points || 0 };
    Object.keys(extra || {}).forEach((k) => { if (extra[k] !== undefined && extra[k] !== '') o[k] = extra[k]; });
    return o;
  };
  function setJson(raw) {
    let j; try { j = JSON.parse((raw && raw.json) || '{"fmt":"html","problems":[]}'); } catch (e) { j = { fmt: 'html', problems: [] }; }
    if (Array.isArray(j)) j = { problems: j };
    j.problems = Array.isArray(j.problems) ? j.problems : [];
    if (j.fmt !== 'html') { // 옛 글 형식 → 지금 형식
      j.notice = p2h(j.notice || ''); if (j.concept) j.concept = { title: j.concept.title || '', body: p2h(j.concept.body || '') };
      j.problems = j.problems.map((p) => toProb(p, { id: p.id, fig: p.fig, bank: p.bank })); j.fmt = 'html';
    }
    return j;
  }
  const SET_MAX = 760000;
  /** probs 를 문제지에 덧붙여요. 너무 커지면 "(2)" 문제지로 이어서 만들어요. → [{id, title, n}] */
  async function appendToSet(target, probs, meta) {
    const raw = target.id ? await db().get(P('sets/' + target.id)) : null;
    if (target.id && !raw) throw new Error('고른 문제지가 없어요. 다시 골라 주세요.');
    const baseTitle = raw ? raw.title || '제목 없음' : target.title || '가져온 문제';
    let cur = { id: target.id || AC.rid(10), title: baseTitle, j: setJson(raw), raw, added: 0 };
    const out = []; let part = 1;
    const write = async (c) => {
      const json = JSON.stringify(c.j); const now = Date.now();
      if (c.raw) await db().update(P('sets/' + c.id), { json, n: c.j.problems.length, updatedAt: now, by: by() });
      else await db().set(P('sets/' + c.id), { title: c.title.slice(0, 120), subject: meta.subject || '', grade: meta.grade || '', cid: (c.raw && c.raw.cid) || '', n: c.j.problems.length, json, updatedAt: now, by: by() });
      out.push({ id: c.id, title: c.title, n: c.added });
    };
    for (const p of probs) {
      cur.j.problems.push(p); cur.added++;
      if (JSON.stringify(cur.j).length > SET_MAX) {
        cur.j.problems.pop(); cur.added--;
        if (!cur.j.problems.length) { toast('그림이 너무 커서 한 문항을 건너뛰었어요', 'err'); continue; }
        await write(cur); part++;
        cur = { id: AC.rid(10), title: `${baseTitle} (${part})`, j: { fmt: 'html', problems: [p] }, raw: null, added: 1 };
        if (JSON.stringify(cur.j).length > SET_MAX) { cur.j.problems = []; cur.added = 0; toast('그림이 너무 커서 한 문항을 건너뛰었어요', 'err'); }
      }
    }
    if (cur.added || !out.length) await write(cur);
    return out;
  }

  /* ================= PDF 도구 화면 ================= */
  const MODES = [['view', '보기'], ['pick', '쪽 뽑기'], ['edit', '고치기'], ['import', '문제 가져오기']];
  AC.route('pdf', async (main, [fid]) => {
    const qs = new URLSearchParams(location.hash.split('?')[1] || '');
    const raw = await db().get(P('files/' + fid));
    if (!raw || raw.link) return mount(main, el('div', { class: 'card empty' }, '없는 PDF예요. ', el('a', { href: '#/library' }, '교재 · 기출로 가기')));
    const f = Object.assign({ id: fid }, raw);
    let alive = true; const cleanups = []; AC.onLeave(() => { alive = false; cleanups.forEach((fn) => { try { fn(); } catch (e) { /* 정리만 */ } }); });
    const bar = el('p', { class: 'muted' }, 'PDF를 불러오는 중…');
    mount(main, AC.head('PDF 도구', f.name), el('div', { class: 'card empty' }, bar));
    const bytes = await bytesOf(f, (p) => { bar.textContent = `PDF를 불러오는 중… ${Math.round(p * 100)}%`; });
    if (!alive) return;
    const doc = await openDoc(bytes);
    if (!alive) { closeDoc(doc); return; }
    cleanups.push(() => closeDoc(doc));
    const ex = qs.get('exam') ? examById(qs.get('exam')) : null;
    const W = { f, bytes, doc, n: doc.numPages, dims: {}, base: f.name.replace(/\.pdf$/i, ''), label: ex ? ex.src : f.name.replace(/\.pdf$/i, ''), exam: ex };
    let mode = MODES.some((m) => m[0] === qs.get('m')) ? qs.get('m') : 'view';
    let stop = null;
    const host = el('div', { class: 'pdf-host' });
    const tabsBox = el('div');
    const setMode = (m) => {
      if (stop) { stop(); stop = null; }
      mode = m; history.replaceState(null, '', location.pathname + location.search + '#/pdf/' + fid + '?m=' + m + (ex ? '&exam=' + ex.id : ''));
      mount(tabsBox, AC.tabs(MODES, mode, setMode)); mount(host, null);
      stop = ({ view: viewMode, pick: pickMode, edit: editMode, import: importMode })[m](host, W) || null;
    };
    cleanups.push(() => { if (stop) stop(); });
    const back = f.folder ? '#/folders/' + f.folder : '#/folders';
    mount(main, AC.head(ex ? '모의고사 · 수능' : 'PDF 도구', f.name,
      el('span', { class: 'faint' }, `${W.n}쪽 · ${AC.fileStore.size(f.size)}`),
      el('a', { class: 'btn btn-ghost btn-sm', href: ex ? '#/library/exams' : back }, ex ? '기출 목록' : '폴더'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => AC.download(f.name, new Blob([W.bytes], { type: 'application/pdf' })) }, '내려받기')),
    tabsBox, host);
    setMode(mode);
  });

  /* ---------- 보기 ---------- */
  function viewMode(host, W) {
    let zoom = Number(localStorage.getItem('palacademy:pdfzoom')) || 0; // 0 = 폭 맞춤
    const pages = el('div', { class: 'pdf-pages' });
    const found = el('div', { class: 'pdf-found' });
    let slots = [], io = null, texts = {};
    const widthFor = (d) => (zoom ? Math.round(d.w * zoom * (96 / 72)) : Math.max(280, Math.min((host.clientWidth || 860) - 8, 980)));
    async function layout(keep) {
      const d1 = await dims(W, 1);
      if (io) io.stop(); slots = []; mount(pages, null);
      io = lazy((n) => draw(n._s), (n) => free(n._s), '900px');
      for (let no = 1; no <= W.n; no++) {
        const d = W.dims[no] || d1, w = widthFor(d);
        const box = el('div', { class: 'pdf-pg', style: { width: w + 'px', height: Math.round((w * d.h) / d.w) + 'px' } }, el('canvas'), el('span', { class: 'pdf-no' }, String(no)));
        box._s = { no, box, cv: box.firstChild, done: false, busy: false }; slots.push(box._s); pages.appendChild(box); io.watch(box);
      }
      if (keep) go(keep, true);
    }
    async function draw(s) {
      if (s.done || s.busy) return; s.busy = true;
      try { await queue(async () => { if (!s.box.isConnected) return; const w = parseFloat(s.box.style.width); const r = await paint(W.doc, s.no, s.cv, w); s.box.style.height = (w * r.h) / r.w + 'px'; s.done = true; }); }
      catch (e) { quiet(e); } finally { s.busy = false; }
    }
    function free(s) { if (!s.done || s.busy) return; s.cv.width = 0; s.cv.height = 0; s.done = false; }
    const curPage = () => { const s = slots.find((x) => x.box.getBoundingClientRect().bottom > 80); return s ? s.no : 1; };
    const go = (no, instant) => { const s = slots[Math.max(1, Math.min(W.n, no)) - 1]; if (s) s.box.scrollIntoView({ block: 'start', behavior: instant ? 'auto' : 'smooth' }); };
    const findIn = el('input', { type: 'search', class: 'pdf-find', placeholder: '글자 찾기', onkeydown: (e) => { if (e.key === 'Enter') find(); } });
    async function find() {
      const q = findIn.value.replace(/\s+/g, '').toLowerCase(); if (!q) { mount(found, null); return; }
      mount(found, el('span', { class: 'faint' }, '찾는 중…')); const hits = [];
      for (let no = 1; no <= W.n; no++) { if (texts[no] == null) texts[no] = (await pageText(W.doc, no)).replace(/\s+/g, '').toLowerCase(); if (texts[no].includes(q)) hits.push(no); }
      mount(found, hits.length ? [el('span', { class: 'muted' }, `"${findIn.value.trim()}" — ${hits.length}쪽에 있어요 `), hits.slice(0, 80).map((no) => el('button', { class: 'btn btn-ghost btn-xs', onclick: () => go(no) }, no + '쪽'))]
        : el('span', { class: 'muted' }, '찾지 못했어요. (스캔한 그림 PDF는 글자를 찾을 수 없어요)'));
    }
    const jump = el('input', { type: 'number', min: 1, max: W.n, class: 'pdf-jump', placeholder: '쪽', 'aria-label': '쪽으로 가기', onkeydown: (e) => { if (e.key === 'Enter') go(Number(e.target.value) || 1); } });
    const zoomSel = el('select', { 'aria-label': '크기', onchange: (e) => { const keep = curPage(); zoom = Number(e.target.value); localStorage.setItem('palacademy:pdfzoom', String(zoom)); layout(keep); } },
      [[0, '폭 맞춤'], [0.5, '50%'], [0.75, '75%'], [1, '100%'], [1.25, '125%'], [1.5, '150%'], [2, '200%']].map(([v, t]) => el('option', { value: v, selected: v === zoom }, t)));
    mount(host, el('div', { class: 'pdf-bar' }, jump, el('span', { class: 'faint' }, '/ ' + W.n + '쪽'), zoomSel, findIn, el('button', { class: 'btn btn-ghost btn-sm', onclick: find }, '찾기'), el('span', { class: 'grow' }),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => openPdfTab(W.bytes) }, '인쇄용으로 열기')), found, pages);
    layout();
    return () => { if (io) io.stop(); };
  }

  /* ---------- 쪽 뽑기 ---------- */
  function pickMode(host, W) {
    let picked = [];
    const cnt = el('b', {}, '0');
    const rangeIn = el('input', { type: 'text', class: 'pdf-range', placeholder: '예: 1-3, 7, 10-12', oninput: () => { picked = parseRange(rangeIn.value, W.n); paintSel(); } });
    const io = lazy((n) => { if (n._done) return; n._done = true; queue(() => paint(W.doc, n._no, n.querySelector('canvas'), 132, 0, 1.5)).catch(() => { n._done = false; }); });
    const cells = [];
    for (let no = 1; no <= W.n; no++) {
      const cell = el('button', { type: 'button', class: 'pdf-cell', title: no + '쪽', onclick: () => toggle(no) }, el('div', { class: 'pdf-cv' }, el('canvas')), el('span', { class: 'pdf-cn' }, no + '쪽'), el('span', { class: 'pdf-ck' }));
      cell._no = no; cells.push(cell); io.watch(cell);
    }
    const toggle = (no) => { const i = picked.indexOf(no); if (i >= 0) picked.splice(i, 1); else { picked.push(no); picked.sort((a, b) => a - b); } rangeIn.value = toRange(picked); paintSel(); };
    const setAll = (fn) => { picked = []; for (let no = 1; no <= W.n; no++) if (fn(no)) picked.push(no); rangeIn.value = toRange(picked); paintSel(); };
    function paintSel() { cells.forEach((c) => { const k = picked.indexOf(c._no); c.classList.toggle('on', k >= 0); c.lastChild.textContent = k >= 0 ? String(k + 1) : ''; }); cnt.textContent = String(picked.length); }
    const make = async () => { if (!picked.length) throw new Error('뽑을 쪽을 먼저 고르세요.'); return buildPdf(W, picked.map((no) => ({ i: no - 1, rot: 0 }))); };
    const outName = () => fileName(`${W.base} (${toRange(picked).replace(/,\s*/g, '_')}쪽).pdf`);
    mount(host,
      el('div', { class: 'pdf-bar' }, el('label', { class: 'pdf-lbl' }, '쪽', rangeIn), el('span', { class: 'muted' }, cnt, '쪽 고름'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => setAll(() => true) }, '전체'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => setAll((n) => n % 2 === 1) }, '홀수 쪽'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => setAll((n) => n % 2 === 0) }, '짝수 쪽'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => setAll(() => false) }, '지우기'),
        el('span', { class: 'grow' }),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => { const w = g.open('', '_blank'); busy(e.currentTarget, async () => { try { const b = await make(); if (w) w.location.href = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })); } catch (err) { if (w) w.close(); throw err; } }); } }, '인쇄용으로 열기'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, async () => { const b = await make(); const id = await saveNew(b, outName(), W.f.folder); if (id) toast('같은 폴더에 새 PDF로 저장했어요', 'ok'); }) }, '폴더에 저장'),
        el('button', { class: 'btn btn-primary btn-sm', onclick: (e) => busy(e.currentTarget, async () => { const b = await make(); AC.download(outName(), new Blob([b], { type: 'application/pdf' })); }) }, 'PDF 내려받기')),
      el('p', { class: 'faint pdf-tip' }, '쪽을 눌러 고르거나 위 칸에 범위를 적으세요. 고른 순서(번호)대로 새 PDF가 만들어져요. 원본은 그대로 있어요.'),
      el('div', { class: 'pdf-grid' }, cells));
    return () => io.stop();
  }

  /* ---------- 고치기 ---------- */
  const TOOLS = [['sel', '선택', '고른 것을 옮기거나 크기를 바꿔요 (두 번 누르면 글자 고치기)'], ['text', '글자', '누른 곳에 글자를 써요'], ['rect', '가리기', '흰 상자로 원래 내용을 가려요'], ['hl', '형광펜', '끌어서 칠해요'], ['pen', '펜', '자유롭게 그려요'], ['box', '상자', '테두리 상자'], ['img', '그림', '그림 파일을 넣어요']];
  function editMode(host, W) {
    const E = W.E = W.E || { items: Array.from({ length: W.n }, (_, i) => ({ k: 'p' + (i + 1), i, rot: 0, ann: [] })), cur: 0, tool: 'sel', zoom: localStorage.getItem('palacademy:pezoom') || 'width', ink: '#D03B3B', hl: '#FFE14D', fs: 16, lw: 2, bg: false, sel: -1, undo: [], dirty: false };
    const dpr = Math.min(2, Math.max(1, g.devicePixelRatio || 1));
    let D = { w: A4[0], h: A4[1] }, k = 1, drag = null, editing = null, showing = 0;
    const cur = () => E.items[E.cur];
    const itemDims = async (it) => { const d = it.i == null ? { w: it.w, h: it.h } : await dims(W, it.i + 1); return it.rot % 180 ? { w: d.h, h: d.w } : { w: d.w, h: d.h }; };
    const snap = () => { E.undo.push(JSON.stringify({ items: E.items, cur: E.cur })); if (E.undo.length > 40) E.undo.shift(); };
    const onUnload = (e) => { if (E.dirty) { e.preventDefault(); e.returnValue = ''; } };
    g.addEventListener('beforeunload', onUnload);
    const dirty = () => { E.dirty = true; saveState.textContent = '저장하지 않은 고침이 있어요'; };
    const undo = () => { const s = E.undo.pop(); if (!s) return toast('되돌릴 것이 없어요'); const o = JSON.parse(s); E.items = o.items; E.cur = Math.min(o.cur, E.items.length - 1); E.sel = -1; dirty(); showPage(); drawSide(); };

    /* 도구 막대 */
    const toolBtns = TOOLS.map(([t, label, tip]) => el('button', { type: 'button', class: 'btn btn-ghost btn-sm' + (E.tool === t ? ' on' : ''), title: tip, onclick: () => setTool(t) }, label));
    const color = el('input', { type: 'color', value: E.ink, title: '색', 'aria-label': '색', oninput: (e) => { if (E.tool === 'hl') E.hl = e.target.value; else E.ink = e.target.value; const a = selA(); if (a && a.t !== 'rect' && a.t !== 'img') { a.c = e.target.value; dirty(); redraw(); refreshThumb(); } } });
    const fsSel = el('select', { title: '글자 크기', 'aria-label': '글자 크기', onchange: (e) => { E.fs = Number(e.target.value); const a = selA(); if (a && a.t === 'text') { snap(); a.s = E.fs; dirty(); redraw(); refreshThumb(); } } }, [9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48].map((v) => el('option', { value: v, selected: v === E.fs }, v + 'pt')));
    const lwSel = el('select', { title: '굵기', 'aria-label': '굵기', onchange: (e) => { E.lw = Number(e.target.value); const a = selA(); if (a && (a.t === 'pen' || a.t === 'box')) { snap(); a.lw = E.lw; dirty(); redraw(); refreshThumb(); } } }, [[1, '얇게'], [2, '보통'], [3.5, '굵게'], [6, '아주 굵게'], [12, '형광펜 굵기']].map(([v, t]) => el('option', { value: v, selected: v === E.lw }, t)));
    const bgChk = el('label', { class: 'pe-chk', title: '글자 뒤를 흰색으로 칠해 원래 글자를 가려요' }, el('input', { type: 'checkbox', checked: E.bg, onchange: (e) => { E.bg = e.target.checked; const a = selA(); if (a && a.t === 'text') { snap(); a.bg = E.bg ? '#ffffff' : ''; dirty(); redraw(); refreshThumb(); } } }), '흰 바탕');
    const boldChk = el('label', { class: 'pe-chk' }, el('input', { type: 'checkbox', onchange: (e) => { const a = selA(); if (a && a.t === 'text') { snap(); a.b = e.target.checked; dirty(); redraw(); refreshThumb(); } } }), '굵게');
    const imgIn = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: (e) => { const fl = e.target.files[0]; e.target.value = ''; if (fl) addImage(fl); } });
    const saveState = el('span', { class: 'faint pe-state' }, E.dirty ? '저장하지 않은 고침이 있어요' : '');
    const delBtn = el('button', { class: 'btn btn-ghost btn-sm', title: '고른 것 지우기 (Delete)', onclick: () => delSel() }, '지우기');
    function setTool(t) {
      if (t === 'img') { imgIn.click(); return; }
      commitText(); E.tool = t; toolBtns.forEach((b, i) => b.classList.toggle('on', TOOLS[i][0] === t));
      color.value = t === 'hl' ? E.hl : E.ink;
      fsSel.hidden = t !== 'text' && !(selA() && selA().t === 'text'); bgChk.hidden = fsSel.hidden; lwSel.hidden = !(t === 'pen' || t === 'box');
      ov.style.cursor = t === 'sel' ? 'default' : t === 'text' ? 'text' : 'crosshair';
      if (t !== 'sel') { E.sel = -1; redraw(); }
    }
    const selA = () => (E.sel >= 0 ? cur().ann[E.sel] || null : null);
    function syncProps() {
      const a = selA(); const isT = !!(a && a.t === 'text');
      fsSel.hidden = !(isT || E.tool === 'text'); bgChk.hidden = fsSel.hidden; boldChk.hidden = !isT; lwSel.hidden = !((a && (a.t === 'pen' || a.t === 'box')) || E.tool === 'pen' || E.tool === 'box');
      if (isT) { fsSel.value = String(a.s); bgChk.firstChild.checked = !!a.bg; boldChk.firstChild.checked = !!a.b; }
      if (a && a.c && a.t !== 'rect') color.value = a.c;
      delBtn.disabled = !a;
    }

    /* 쪽 화면 */
    const cv = el('canvas'), ov = el('canvas', { class: 'pe-ov' }), ta = el('textarea', { class: 'pe-ta', hidden: true, spellcheck: false });
    const pageBox = el('div', { class: 'pdf-pg pe-pg' }, cv, ov, ta);
    const stage = el('div', { class: 'pe-stage' }, pageBox);
    const showPage = () => doShow().catch(quiet);
    async function doShow() {
      commitText(); const it = cur(); const my = ++showing;
      D = await itemDims(it);
      const avail = Math.max(300, (stage.clientWidth || 820) - 24);
      const cssW = E.zoom === 'page' ? Math.max(260, Math.min(avail, ((g.innerHeight || 900) - 150) * (D.w / D.h))) : E.zoom === 'width' ? Math.min(avail, 900) : Math.round(D.w * Number(E.zoom) * (96 / 72));
      k = cssW / D.w; const cssH = D.h * k;
      if (it.i == null) { cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px'; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); }
      else { await queue(() => paint(W.doc, it.i + 1, cv, cssW, it.rot)); }
      if (my !== showing) return;
      pageBox.style.width = cssW + 'px'; pageBox.style.height = cssH + 'px';
      ov.width = Math.round(cssW * dpr); ov.height = Math.round(cssH * dpr); ov.style.width = cssW + 'px'; ov.style.height = cssH + 'px';
      pageNo.textContent = `${E.cur + 1} / ${E.items.length}쪽`;
      redraw(); syncProps();
    }
    function redraw() {
      const c = ov.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, ov.width, ov.height); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
      cur().ann.forEach((a) => { if (a !== editing) paintAnn(c, a, redraw); });
      const a = selA();
      if (a && a !== editing) { const b = bbox(a); c.save(); c.strokeStyle = '#2F5F9E'; c.lineWidth = 1 / k; c.setLineDash([4 / k, 3 / k]); c.strokeRect(b.x - 2 / k, b.y - 2 / k, b.w + 4 / k, b.h + 4 / k); c.setLineDash([]); if (a.t !== 'pen') { c.fillStyle = '#2F5F9E'; const hs = 9 / k; c.fillRect(b.x + b.w - hs / 2, b.y + b.h - hs / 2, hs, hs); } c.restore(); }
    }
    const pt = (e) => { const r = ov.getBoundingClientRect(); return [r1(((e.clientX - r.left) / r.width) * D.w), r1(((e.clientY - r.top) / r.height) * D.h)]; };
    const onHandle = (a, x, y) => { if (!a || a.t === 'pen') return false; const b = bbox(a), hs = 10 / k; return Math.abs(x - (b.x + b.w)) <= hs && Math.abs(y - (b.y + b.h)) <= hs; };
    const hitTest = (x, y) => { const ann = cur().ann, m = 4 / k; for (let i = ann.length - 1; i >= 0; i--) { const b = bbox(ann[i]); if (x >= b.x - m && x <= b.x + b.w + m && y >= b.y - m && y <= b.y + b.h + m) return i; } return -1; };
    ov.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return; if (editing) { commitText(); return; }
      const [x, y] = pt(e), it = cur(), T = E.tool;
      try { ov.setPointerCapture(e.pointerId); } catch (err) { /* 일부 브라우저 */ }
      if (T === 'sel') {
        const s = selA();
        if (s && onHandle(s, x, y)) { snap(); drag = { kind: 'size', a: s, x0: x, y0: y, o: JSON.parse(JSON.stringify(s)) }; return; }
        E.sel = hitTest(x, y); syncProps(); redraw();
        if (E.sel >= 0) { snap(); drag = { kind: 'move', a: it.ann[E.sel], x0: x, y0: y, o: JSON.parse(JSON.stringify(it.ann[E.sel])) }; }
        return;
      }
      snap();
      if (T === 'text') { e.preventDefault(); const a = { t: 'text', x, y: r1(y - E.fs * 0.6), w: r1(Math.max(40, Math.min(280, D.w - x - 6))), s: E.fs, c: E.ink, b: false, bg: E.bg ? '#ffffff' : '', text: '' }; it.ann.push(a); E.sel = it.ann.length - 1; editText(a); return; }
      if (T === 'pen') { const a = { t: 'pen', c: E.ink, lw: E.lw, pts: [[x, y]] }; it.ann.push(a); E.sel = -1; drag = { kind: 'pen', a }; redraw(); return; }
      const a = { t: T, x, y, w: 0, h: 0, c: T === 'rect' ? '#ffffff' : T === 'hl' ? E.hl : E.ink, lw: E.lw }; it.ann.push(a); drag = { kind: 'rect', a, x0: x, y0: y };
    });
    ov.addEventListener('pointermove', (e) => {
      if (!drag) { if (E.tool === 'sel') { const [x, y] = pt(e); ov.style.cursor = onHandle(selA(), x, y) ? 'nwse-resize' : hitTest(x, y) >= 0 ? 'move' : 'default'; } return; }
      const [x, y] = pt(e), a = drag.a;
      if (drag.kind === 'pen') { const l = a.pts[a.pts.length - 1]; if (Math.hypot(x - l[0], y - l[1]) > 1.2 / k) a.pts.push([x, y]); }
      else if (drag.kind === 'rect') Object.assign(a, { x: Math.min(x, drag.x0), y: Math.min(y, drag.y0), w: r1(Math.abs(x - drag.x0)), h: r1(Math.abs(y - drag.y0)) });
      else if (drag.kind === 'move') { const dx = x - drag.x0, dy = y - drag.y0; if (a.t === 'pen') a.pts = drag.o.pts.map(([px, py]) => [r1(px + dx), r1(py + dy)]); else { a.x = r1(drag.o.x + dx); a.y = r1(drag.o.y + dy); } }
      else if (drag.kind === 'size') {
        if (a.t === 'text') a.w = r1(Math.max(24, drag.o.w + x - drag.x0));
        else if (a.t === 'img') { a.w = r1(Math.max(12, drag.o.w + x - drag.x0)); a.h = r1((a.w * drag.o.h) / drag.o.w); }
        else { a.w = r1(Math.max(3, drag.o.w + x - drag.x0)); a.h = r1(Math.max(3, drag.o.h + y - drag.y0)); }
      }
      redraw();
    });
    const endDrag = () => {
      if (!drag) return; const it = cur(), d = drag; drag = null;
      if (d.kind === 'rect') { if (d.a.w < 3 || d.a.h < 3) { it.ann.splice(it.ann.indexOf(d.a), 1); E.undo.pop(); } else { E.sel = it.ann.indexOf(d.a); dirty(); } }
      else if ((d.kind === 'move' || d.kind === 'size') && JSON.stringify(d.a) === JSON.stringify(d.o)) E.undo.pop();
      else dirty();
      syncProps(); redraw(); refreshThumb();
    };
    ov.addEventListener('pointerup', endDrag); ov.addEventListener('pointercancel', endDrag);
    ov.addEventListener('dblclick', (e) => { const [x, y] = pt(e); const i = hitTest(x, y); if (i >= 0 && cur().ann[i].t === 'text') { E.sel = i; snap(); editText(cur().ann[i]); } });
    function editText(a) {
      editing = a; ta.hidden = false; ta.value = a.text || '';
      Object.assign(ta.style, { left: a.x * k + 'px', top: a.y * k + 'px', width: Math.max(40, a.w * k) + 'px', fontSize: a.s * k + 'px', color: a.c || '#111', fontWeight: a.b ? '700' : '400', background: a.bg || 'rgba(255,255,255,.75)' });
      autoH(); redraw(); syncProps(); ta.focus({ preventScroll: true }); setTimeout(() => { if (editing === a && document.activeElement !== ta) ta.focus({ preventScroll: true }); }, 0);
    }
    const autoH = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; };
    ta.addEventListener('input', autoH);
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); commitText(); } });
    ta.addEventListener('blur', () => commitText());
    function commitText() {
      if (!editing) return; const a = editing; editing = null; ta.hidden = true;
      const it = E.items.find((x) => x.ann.includes(a)) || cur();
      a.text = ta.value.replace(/\s+$/, '');
      if (!a.text.trim()) { const i = it.ann.indexOf(a); if (i >= 0) it.ann.splice(i, 1); E.sel = -1; } else dirty();
      syncProps(); redraw(); refreshThumb();
    }
    function delSel() { const a = selA(); if (!a) return; snap(); cur().ann.splice(E.sel, 1); E.sel = -1; dirty(); syncProps(); redraw(); refreshThumb(); }
    async function addImage(fl) {
      if (!/^image\//.test(fl.type)) return toast('그림 파일만 넣을 수 있어요', 'err');
      const url = URL.createObjectURL(fl);
      try {
        const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('그림을 읽지 못했어요')); i.src = url; });
        const s = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
        const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
        const png = fl.type === 'image/png' ? c.toDataURL('image/png') : ''; const src = png && png.length < 900000 ? png : c.toDataURL('image/jpeg', 0.9);
        const w = Math.min(D.w * 0.5, (im.naturalWidth * 72) / 96), h = (w * c.height) / c.width;
        snap(); cur().ann.push({ t: 'img', x: r1((D.w - w) / 2), y: r1((D.h - h) / 2), w: r1(w), h: r1(h), src }); E.sel = cur().ann.length - 1;
        setTool('sel'); E.sel = cur().ann.length - 1; dirty(); syncProps(); redraw(); refreshThumb();
      } catch (e) { toast(e.message || String(e), 'err'); } finally { URL.revokeObjectURL(url); }
    }
    const onKey = (e) => {
      if (editing || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || document.querySelector('.m-wrap')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      const a = selA(); if (!a) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delSel(); return; }
      const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (mv) { e.preventDefault(); const s = e.shiftKey ? 10 : 1; snap(); if (a.t === 'pen') a.pts = a.pts.map(([x, y]) => [x + mv[0] * s, y + mv[1] * s]); else { a.x += mv[0] * s; a.y += mv[1] * s; } dirty(); redraw(); refreshThumb(); }
    };
    document.addEventListener('keydown', onKey);

    /* 쪽 목록 */
    const side = el('div', { class: 'pe-side' });
    let rows = [], sio = null;
    async function thumb(it, c) {
      const d = await itemDims(it), w = 96;
      if (it.i == null) { c.width = w; c.height = Math.round((w * d.h) / d.w); c.style.width = w + 'px'; c.style.height = c.height + 'px'; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
      else await queue(() => paint(W.doc, it.i + 1, c, w, it.rot, 1.5));
      if (it.ann.length) { const x = c.getContext('2d'); const s = c.width / d.w; x.save(); x.setTransform(s, 0, 0, s, 0, 0); it.ann.forEach((a) => paintAnn(x, a)); x.restore(); }
    }
    function refreshThumb() { const r = rows[E.cur]; if (r && r._seen) thumb(cur(), r.querySelector('canvas')).catch(() => null); if (r) r.classList.toggle('edited', cur().ann.length > 0); }
    const opBtn = (t, tip, fn) => el('button', { type: 'button', class: 'pe-op', title: tip, 'aria-label': tip, onclick: (e) => { e.stopPropagation(); fn(); } }, t);
    function drawSide() {
      if (sio) sio.stop(); sio = lazy((n) => { if (n._seen) return; n._seen = true; thumb(n._it, n.querySelector('canvas')).catch(() => { n._seen = false; }); });
      rows = E.items.map((it, idx) => {
        const r = el('div', { class: 'pe-th' + (idx === E.cur ? ' on' : '') + (it.ann.length ? ' edited' : ''), onclick: () => { if (E.cur === idx) return; E.cur = idx; E.sel = -1; showPage(); rows.forEach((x, j) => x.classList.toggle('on', j === idx)); } },
          el('div', { class: 'pe-thc' }, el('canvas')),
          el('div', { class: 'pe-thb' }, el('span', { class: 'pe-thn' }, String(idx + 1), it.i == null ? el('small', {}, ' 빈 쪽') : it.i !== idx ? el('small', {}, ` (원래 ${it.i + 1})`) : null),
            el('span', { class: 'pe-ops' }, opBtn('⟲', '왼쪽으로 돌리기', () => rotate(idx, false)), opBtn('⟳', '오른쪽으로 돌리기', () => rotate(idx, true)), opBtn('↑', '앞으로', () => move(idx, -1)), opBtn('↓', '뒤로', () => move(idx, 1)), opBtn('✕', '이 쪽 빼기', () => delPage(idx)))));
        r._it = it; sio.watch(r); return r;
      });
      mount(side, el('div', { class: 'pe-side-h' }, el('b', {}, `${E.items.length}쪽`), el('button', { class: 'btn btn-ghost btn-xs', title: '지금 쪽 뒤에 빈 쪽 넣기', onclick: addBlank }, '+ 빈 쪽')), rows);
    }
    async function rotate(idx, cw) { const it = E.items[idx]; snap(); const d = await itemDims(it); it.ann.forEach((a) => rotAnn(a, d, cw)); it.rot = (it.rot + (cw ? 90 : 270)) % 360; dirty(); if (idx === E.cur) { E.sel = -1; showPage(); } drawSide(); }
    function move(idx, dir) { const j = idx + dir; if (j < 0 || j >= E.items.length) return; snap(); const t = E.items[idx]; E.items[idx] = E.items[j]; E.items[j] = t; if (E.cur === idx) E.cur = j; else if (E.cur === j) E.cur = idx; dirty(); drawSide(); showPage(); }
    function delPage(idx) { if (E.items.length < 2) return toast('쪽이 하나는 있어야 해요', 'err'); snap(); E.items.splice(idx, 1); if (E.cur >= E.items.length) E.cur = E.items.length - 1; else if (E.cur > idx) E.cur--; E.sel = -1; dirty(); drawSide(); showPage(); }
    async function addBlank() { snap(); const d = await itemDims(cur()); E.items.splice(E.cur + 1, 0, { k: 'b' + AC.rid(6), i: null, rot: 0, w: d.w, h: d.h, ann: [] }); E.cur++; E.sel = -1; dirty(); drawSide(); showPage(); }

    /* 저장 */
    const exportBytes = () => { commitText(); return buildPdf(W, E.items.map((it) => ({ i: it.i, rot: it.rot, ann: it.ann, w: it.w, h: it.h }))); };
    const saved = () => { E.dirty = false; E.undo = []; saveState.textContent = '저장했어요'; };
    const outName = () => fileName(`${W.base} (고침).pdf`);
    const pageNo = el('span', { class: 'muted pe-pno' });
    const zoomSel = el('select', { 'aria-label': '크기', class: 'pe-zoom', onchange: (e) => { commitText(); E.zoom = e.target.value; localStorage.setItem('palacademy:pezoom', E.zoom); showPage(); } },
      [['page', '쪽 맞춤'], ['width', '폭 맞춤'], ['1', '100%'], ['1.5', '150%'], ['2', '200%']].map(([v, t]) => el('option', { value: v, selected: v === String(E.zoom) }, t)));
    const prev = el('button', { class: 'btn btn-ghost btn-sm', title: '앞 쪽', onclick: () => { if (E.cur > 0) { E.cur--; E.sel = -1; showPage(); rows.forEach((x, j) => x.classList.toggle('on', j === E.cur)); } } }, '◀');
    const next = el('button', { class: 'btn btn-ghost btn-sm', title: '다음 쪽', onclick: () => { if (E.cur < E.items.length - 1) { E.cur++; E.sel = -1; showPage(); rows.forEach((x, j) => x.classList.toggle('on', j === E.cur)); } } }, '▶');
    mount(host,
      el('div', { class: 'pdf-bar pe-bar' }, el('div', { class: 'pe-tools' }, toolBtns), color, fsSel, lwSel, bgChk, boldChk, imgIn,
        el('button', { class: 'btn btn-ghost btn-sm', title: '되돌리기 (Ctrl+Z)', onclick: undo }, '되돌리기'), delBtn, el('span', { class: 'grow' }), saveState,
        el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, async () => { AC.download(outName(), new Blob([await exportBytes()], { type: 'application/pdf' })); }) }, '내려받기'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, async () => { const id = await saveNew(await exportBytes(), outName(), W.f.folder); if (!id) return; saved(); if (await confirmBox('새 파일로 저장했어요', `같은 폴더에 "${outName()}"(으)로 저장했어요. 새 파일을 열까요?`, '열기')) { W.E = null; AC.go('#/pdf/' + id + '?m=edit'); } }) }, '새 파일로 저장'),
        el('button', { class: 'btn btn-primary btn-sm', onclick: (e) => busy(e.currentTarget, async () => {
          if (!AC.need('folders')) return;
          if (!(await confirmBox('원본 바꾸기', `"${W.f.name}" 원본을 고친 내용으로 바꿀까요? 되돌릴 수 없어요. (원본을 남기려면 [새 파일로 저장])`, '원본 바꾸기', true))) return;
          await replaceOriginal(W.f, await exportBytes()); saved(); W.E = null; toast('원본을 바꿨어요', 'ok'); AC.render();
        }) }, '원본 바꾸기')),
      el('div', { class: 'pe-wrap' }, side, el('div', { class: 'pe-main' }, el('div', { class: 'pe-nav' }, prev, pageNo, next, zoomSel, el('span', { class: 'faint' }, '글자는 [글자]로 누른 곳에 쓰고, 원래 글자를 바꾸려면 [가리기]로 덮은 뒤 쓰세요.')), stage)));
    drawSide(); setTool(E.tool); showPage();
    return () => { commitText(); if (sio) sio.stop(); document.removeEventListener('keydown', onKey); g.removeEventListener('beforeunload', onUnload); };
  }

  /* ---------- 문제 가져오기 ---------- */
  function importMode(host, W) {
    const I = W.I = W.I || { cur: 1, crops: [], sel: -1, how: 'ai', withFig: true, target: '', title: (W.exam ? W.exam.src : W.base) + ' 문제' };
    const dpr = Math.min(2, Math.max(1, g.devicePixelRatio || 1));
    let D = { w: A4[0], h: A4[1] }, k = 1, drag = null, showing = 0, sets = null;
    const cv = el('canvas'), ov = el('canvas', { class: 'pe-ov' });
    const pageBox = el('div', { class: 'pdf-pg pe-pg' }, cv, ov);
    const stage = el('div', { class: 'pe-stage' }, pageBox);
    const pageNo = el('span', { class: 'muted pe-pno' });
    const list = el('div', { class: 'pi-list' });
    const status = el('p', { class: 'faint pi-status' });
    const showPage = () => doShow().catch(quiet);
    async function doShow() {
      const my = ++showing; D = await dims(W, I.cur);
      const cssW = Math.max(300, Math.min((stage.clientWidth || 760) - 24, 860)); k = cssW / D.w;
      await queue(() => paint(W.doc, I.cur, cv, cssW));
      if (my !== showing) return;
      pageBox.style.width = cssW + 'px'; pageBox.style.height = D.h * k + 'px';
      ov.width = Math.round(cssW * dpr); ov.height = Math.round(D.h * k * dpr); ov.style.width = cssW + 'px'; ov.style.height = D.h * k + 'px';
      pageNo.textContent = `${I.cur} / ${W.n}쪽`; jump.value = I.cur; redraw();
    }
    function redraw() {
      const c = ov.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, ov.width, ov.height); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
      I.crops.forEach((r, i) => {
        if (r.p !== I.cur) return; const on = i === I.sel;
        c.fillStyle = on ? 'rgba(47,95,158,.16)' : 'rgba(47,95,158,.08)'; c.fillRect(r.x, r.y, r.w, r.h);
        c.strokeStyle = '#2F5F9E'; c.lineWidth = (on ? 2.2 : 1.4) / k; c.strokeRect(r.x, r.y, r.w, r.h);
        const lbl = String(i + 1), fs = 13 / k; c.font = `700 ${fs}px ${FONT}`; const tw = c.measureText(lbl).width + 8 / k;
        c.fillStyle = '#2F5F9E'; c.fillRect(r.x, r.y, tw, fs + 6 / k); c.fillStyle = '#fff'; c.textBaseline = 'top'; c.fillText(lbl, r.x + 4 / k, r.y + 3 / k);
      });
    }
    const pt = (e) => { const r = ov.getBoundingClientRect(); return [r1(((e.clientX - r.left) / r.width) * D.w), r1(((e.clientY - r.top) / r.height) * D.h)]; };
    const hit = (x, y) => { for (let i = I.crops.length - 1; i >= 0; i--) { const r = I.crops[i]; if (r.p === I.cur && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i; } return -1; };
    ov.style.cursor = 'crosshair';
    ov.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return; const [x, y] = pt(e); try { ov.setPointerCapture(e.pointerId); } catch (err) { /* 일부 브라우저 */ }
      const i = hit(x, y);
      if (i >= 0) { I.sel = i; drag = { kind: 'move', r: I.crops[i], x0: x, y0: y, o: Object.assign({}, I.crops[i]) }; redraw(); drawList(); return; }
      const r = { id: AC.rid(6), p: I.cur, x, y, w: 0, h: 0 }; I.crops.push(r); I.sel = I.crops.length - 1; drag = { kind: 'new', r, x0: x, y0: y };
    });
    ov.addEventListener('pointermove', (e) => {
      if (!drag) { const [x, y] = pt(e); ov.style.cursor = hit(x, y) >= 0 ? 'move' : 'crosshair'; return; }
      const [x, y] = pt(e), r = drag.r;
      if (drag.kind === 'new') Object.assign(r, { x: Math.max(0, Math.min(x, drag.x0)), y: Math.max(0, Math.min(y, drag.y0)), w: r1(Math.min(D.w, Math.max(x, drag.x0)) - Math.max(0, Math.min(x, drag.x0))), h: r1(Math.min(D.h, Math.max(y, drag.y0)) - Math.max(0, Math.min(y, drag.y0))) });
      else { r.x = r1(Math.max(0, Math.min(D.w - r.w, drag.o.x + x - drag.x0))); r.y = r1(Math.max(0, Math.min(D.h - r.h, drag.o.y + y - drag.y0))); }
      redraw();
    });
    const endDrag = () => { if (!drag) return; const d = drag; drag = null; if (d.kind === 'new' && (d.r.w < 8 || d.r.h < 8)) { I.crops.splice(I.crops.indexOf(d.r), 1); I.sel = -1; } redraw(); drawList(); };
    ov.addEventListener('pointerup', endDrag); ov.addEventListener('pointercancel', endDrag);
    const onKey = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || document.querySelector('.m-wrap')) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && I.sel >= 0) { e.preventDefault(); I.crops.splice(I.sel, 1); I.sel = -1; redraw(); drawList(); }
      if (e.key === 'PageDown') { e.preventDefault(); goPage(I.cur + 1); } if (e.key === 'PageUp') { e.preventDefault(); goPage(I.cur - 1); }
    };
    document.addEventListener('keydown', onKey);
    const goPage = (no) => { no = Math.max(1, Math.min(W.n, no)); if (no === I.cur) return; I.cur = no; I.sel = -1; showPage(); };
    const jump = el('input', { type: 'number', min: 1, max: W.n, class: 'pdf-jump', 'aria-label': '쪽으로 가기', onchange: (e) => goPage(Number(e.target.value) || 1) });

    function drawList() {
      mount(list, I.crops.length ? I.crops.map((r, i) => el('div', { class: 'pi-item' + (i === I.sel ? ' on' : ''), onclick: () => { I.sel = i; if (r.p !== I.cur) { I.cur = r.p; showPage(); } else redraw(); drawList(); } },
        el('b', { class: 'pi-n' }, String(i + 1)), el('span', { class: 'grow' }, `${r.p}쪽`, r.w >= D.w - 1 && r.h >= D.h - 1 ? ' · 쪽 전체' : ''),
        el('button', { type: 'button', class: 'pe-op', title: '앞으로', onclick: (e) => { e.stopPropagation(); if (i > 0) { const t = I.crops[i - 1]; I.crops[i - 1] = r; I.crops[i] = t; I.sel = i - 1; redraw(); drawList(); } } }, '↑'),
        el('button', { type: 'button', class: 'pe-op', title: '빼기', onclick: (e) => { e.stopPropagation(); I.crops.splice(i, 1); I.sel = -1; redraw(); drawList(); } }, '✕')))
        : el('p', { class: 'muted pi-empty' }, '쪽 위에서 문제 하나를 끌어서 상자로 묶으세요. 여러 개를 묶을 수 있어요.'));
      runBtn.textContent = I.crops.length ? `${I.crops.length}개 가져오기` : '가져오기';
    }
    // 가져올 곳 · 방법
    const targetSel = el('select', { onchange: (e) => { I.target = e.target.value; titleIn.closest('.fld').hidden = !!I.target; } }, el('option', { value: '' }, '새 문제지 만들기'));
    const titleIn = el('input', { type: 'text', value: I.title, oninput: (e) => { I.title = e.target.value; } });
    (async () => { const all = AC.list(await db().get(P('sets'))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); sets = all; all.forEach((s) => targetSel.appendChild(el('option', { value: s.id, selected: s.id === I.target }, `${s.title || '제목 없음'} (${s.n || 0}문항)`))); titleIn.closest('.fld').hidden = !!I.target; })().catch(() => null);
    const HOW = [['ai', 'AI로 옮겨 쓰기', '문제 · 보기 · 정답 · 풀이를 글로 옮겨요 (상자 하나에 AI 1번)'], ['fig', '그림 그대로', '잘라낸 그림을 문항에 넣어요 (AI를 쓰지 않아요)'], ['text', 'PDF 글자 그대로', '글자가 들어 있는 PDF만 돼요 (스캔본은 안 돼요)']];
    const howBox = el('div', { class: 'pi-how' }, HOW.map(([v, t, d]) => el('label', { class: 'pi-opt' }, el('input', { type: 'radio', name: 'pi-how', value: v, checked: I.how === v, onchange: () => { I.how = v; figChk.hidden = v !== 'ai'; } }), el('span', {}, el('b', {}, t), el('small', { class: 'faint' }, d)))));
    const figChk = el('label', { class: 'pe-chk', hidden: I.how !== 'ai' }, el('input', { type: 'checkbox', checked: I.withFig, onchange: (e) => { I.withFig = e.target.checked; } }), '잘라낸 그림도 같이 넣기 (그래프 · 도형 문제에 좋아요)');
    const runBtn = el('button', { class: 'btn btn-primary wfull', onclick: (e) => busy(e.currentTarget, run) }, '가져오기');

    async function cropCanvas(c, cache) {
      const d = await dims(W, c.p); const sc = Math.min(2.6, Math.sqrt(16e6 / (d.w * d.h)));
      // 작게 묶은 상자는 쪽 전체 배율로 잘라내면 흐려져요 — 그 부분만 더 높은 배율로 다시 그려요
      if (c.w * c.h * sc * sc < 630000) {
        const sc2 = Math.min(6, Math.sqrt(630000 / (c.w * c.h)));
        const page = await W.doc.getPage(c.p); const v = page.getViewport({ scale: sc2 });
        const out = document.createElement('canvas'); out.width = Math.max(1, Math.round(c.w * sc2)); out.height = Math.max(1, Math.round(c.h * sc2));
        const x = out.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, out.width, out.height);
        await page.render({ canvas: out, viewport: v, transform: [1, 0, 0, 1, -c.x * sc2, -c.y * sc2] }).promise;
        return out;
      }
      if (cache.no !== c.p) { const page = await W.doc.getPage(c.p); const v = page.getViewport({ scale: sc }); const pc = document.createElement('canvas'); pc.width = Math.ceil(v.width); pc.height = Math.ceil(v.height); await page.render({ canvas: pc, viewport: v }).promise; Object.assign(cache, { no: c.p, cv: pc }); }
      const out = document.createElement('canvas'); out.width = Math.max(1, Math.round(c.w * sc)); out.height = Math.max(1, Math.round(c.h * sc));
      const x = out.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, out.width, out.height); x.drawImage(cache.cv, -c.x * sc, -c.y * sc); return out;
    }
    const shrink = (src, maxW, q) => { const s = Math.min(1, maxW / src.width, 1400 / src.height); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(src.width * s)); c.height = Math.max(1, Math.round(src.height * s)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
    async function cropText(c) {
      const page = await W.doc.getPage(c.p); const v = page.getViewport({ scale: 1 }); const tc = await page.getTextContent(); const its = [];
      tc.items.forEach((it) => {
        if (!it.str || !it.str.trim()) return; const [x, y] = v.convertToViewportPoint(it.transform[4], it.transform[5]); const fs = Math.hypot(it.transform[2], it.transform[3]) || 10;
        const cx = x + (it.width || 0) / 2, cy = y - fs * 0.4; if (cx >= c.x && cx <= c.x + c.w && cy >= c.y && cy <= c.y + c.h) its.push({ x, y, s: it.str, w: it.width || 0, fs });
      });
      its.sort((a, b) => a.y - b.y); const lines = [];
      its.forEach((t) => { const L = lines[lines.length - 1]; if (L && Math.abs(t.y - L.y) <= Math.max(2, t.fs * 0.45)) L.items.push(t); else lines.push({ y: t.y, items: [t] }); });
      return lines.map((L) => { L.items.sort((a, b) => a.x - b.x); let s = '', lx = null; L.items.forEach((t) => { if (lx !== null && t.x - lx > t.fs * 0.25) s += ' '; s += t.s; lx = t.x + t.w; }); return s; }).join('\n').trim();
    }
    async function run() {
      if (!AC.need('materials')) return;
      if (!I.crops.length) throw new Error('먼저 쪽 위에서 문제를 상자로 묶어 주세요.');
      if (!I.target && !I.title.trim()) throw new Error('새 문제지 이름을 적어 주세요.');
      const target = I.target ? (sets || []).find((s) => s.id === I.target) : null;
      const meta = { subject: (target && target.subject) || (W.exam ? '수학' : AC.subjects()[0] || ''), grade: (target && target.grade) || (W.exam ? W.exam.grade : '') };
      const how = I.how, probs = [], cache = { no: 0, cv: null }; let aiFail = 0, lastErr = '', textEmpty = 0;
      for (let i = 0; i < I.crops.length; i++) {
        const c = I.crops[i], src = `${W.label} ${c.p}쪽`;
        status.textContent = `${i + 1} / ${I.crops.length} 처리하는 중…`;
        if (how === 'text') { const t = await cropText(c); if (!t) textEmpty++; probs.push(toProb({ stem: t, source: src })); continue; }
        const big = await cropCanvas(c, cache);
        const fig = how === 'fig' || I.withFig ? shrink(big, 900, 0.8) : '';
        if (how === 'fig' || aiFail >= 2) { probs.push(toProb({ stem: '', source: src }, { fig: fig || shrink(big, 900, 0.8) })); continue; }
        try {
          const r = await AC.ai('problems', { opts: { mode: 'extract', subject: meta.subject, grade: meta.grade, instruction: `문제마다 source(출처)는 "${src} N번"처럼 적어 줘. 문제 번호가 안 보이면 "${src}"만 적어. 그림이 있으면 지문에 [그림]이라고만 적어.` }, file: { mime: 'image/jpeg', data: shrink(big, 1600, 0.88).split(',')[1] } });
          const ps = (r && r.problems) || []; aiFail = 0;
          if (!ps.length) probs.push(toProb({ stem: '', source: src }, { fig: fig || shrink(big, 900, 0.8) }));
          ps.forEach((p, j) => probs.push(toProb(Object.assign({}, p, { source: p.source || src }), j === 0 && fig ? { fig } : null)));
        } catch (e) { aiFail++; lastErr = e.message || String(e); probs.push(toProb({ stem: '', source: src }, { fig: fig || shrink(big, 900, 0.8) })); }
      }
      status.textContent = '문제지에 넣는 중…';
      const out = await appendToSet(I.target ? { id: I.target } : { title: I.title.trim() }, probs, meta);
      status.textContent = '';
      const total = out.reduce((s, x) => s + x.n, 0);
      I.crops = []; I.sel = -1; redraw(); drawList();
      if (!I.target && out[0]) { I.target = out[0].id; targetSel.appendChild(el('option', { value: out[0].id }, out[0].title)); targetSel.value = out[0].id; titleIn.closest('.fld').hidden = true; sets = (sets || []).concat([{ id: out[0].id, title: out[0].title, subject: meta.subject, grade: meta.grade }]); }
      const notes = [];
      if (aiFail || lastErr) notes.push(`AI가 읽지 못한 상자는 그림으로 넣었어요. (${lastErr})`);
      if (textEmpty) notes.push(`${textEmpty}개 상자는 글자를 찾지 못했어요 — 스캔한 PDF면 [AI로 옮겨 쓰기]나 [그림 그대로]를 쓰세요.`);
      const v = await modal('문제를 가져왔어요', el('div', {}, el('p', {}, `${total}문항을 넣었어요: `, out.map((x) => `"${x.title}"`).join(', ')), out.length > 1 ? el('p', { class: 'muted' }, '문제지 하나가 너무 커져서 나눠 담았어요.') : null, notes.map((t) => el('p', { class: 'faint' }, t))), [{ label: '계속 가져오기' }, { label: '문제지 열기', primary: true }]);
      if (v === '문제지 열기') AC.go('#/set/' + out[0].id);
    }
    mount(host,
      el('div', { class: 'pdf-bar' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => goPage(I.cur - 1) }, '◀'), jump, pageNo, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => goPage(I.cur + 1) }, '▶'),
        el('button', { class: 'btn btn-ghost btn-sm', title: '이 쪽 전체를 상자 하나로', onclick: () => { I.crops.push({ id: AC.rid(6), p: I.cur, x: 0, y: 0, w: r1(D.w), h: r1(D.h) }); I.sel = I.crops.length - 1; redraw(); drawList(); } }, '쪽 전체'),
        el('button', { class: 'btn btn-ghost btn-sm', title: '이 쪽 상자 모두 빼기', onclick: () => { I.crops = I.crops.filter((r) => r.p !== I.cur); I.sel = -1; redraw(); drawList(); } }, '이 쪽 상자 지우기'),
        el('span', { class: 'grow' }), el('span', { class: 'faint' }, '끌어서 상자 · 상자를 끌면 옮겨요 · Delete 로 빼기')),
      el('div', { class: 'pi-wrap' }, el('div', { class: 'pe-main' }, stage),
        el('aside', { class: 'card pi-side' }, el('h3', {}, '묶은 문제'), list,
          el('h3', {}, '어떻게 가져올까요?'), howBox, figChk,
          el('h3', {}, '어디에 넣을까요?'), fld('문제지', targetSel), fld('새 문제지 이름', titleIn),
          runBtn, status, el('p', { class: 'faint', style: 'font-size:.8rem' }, '출처는 "', W.label, ' 쪽"으로 적혀요. 가져온 문항은 문제지에서 고칠 수 있어요.'))));
    drawList(); showPage();
    return () => document.removeEventListener('keydown', onKey);
  }

  /* ================= 교재 · 기출 ================= */
  const GR = { g3: '고3', g2: '고2', g1: '고1' };
  const SESS = { g3: [[3, 'edu'], [4, 'edu'], [6, 'kice'], [7, 'edu'], [9, 'kice'], [10, 'edu'], [11, 'csat']], g2: [[3, 'edu'], [6, 'edu'], [9, 'edu'], [11, 'edu']], g1: [[3, 'edu'], [6, 'edu'], [9, 'edu'], [11, 'edu']] };
  const KIND = { q: '문제지', a: '정답 · 해설', etc: '기타' };
  const LINKS = [['EBSi (기출문제 · 해설 강의)', 'https://www.ebsi.co.kr'], ['한국교육과정평가원 수능 · 모의평가 자료', 'https://www.suneung.re.kr']];
  const yearsList = () => { const y = new Date().getFullYear(); return Array.from({ length: 10 }, (_, i) => y - i); };
  /** 시험 정보: y = 시행 연도, m = 시행 달 */
  function examInfo(y, gr, m, kind) {
    const id = `${y}-${gr}-${String(m).padStart(2, '0')}`;
    const name = kind === 'csat' ? `${y + 1}학년도 대학수학능력시험` : kind === 'kice' ? `${y + 1}학년도 ${m}월 모의평가` : `${y}년 ${m}월 ${GR[gr]} 전국연합학력평가`;
    const short = kind === 'csat' ? '수능' : kind === 'kice' ? `${m}월 모평` : `${m}월 학평`;
    const src = kind === 'csat' ? `${y + 1}학년도 수능` : kind === 'kice' ? `${y + 1}학년도 ${m}월 모평` : `${y}년 ${m}월 ${GR[gr]} 학평`;
    const org = kind === 'edu' ? '시 · 도 교육청 (전국연합학력평가)' : '한국교육과정평가원';
    const math = gr !== 'g3' ? '수학' : y <= 2020 ? '수학 가형 · 나형' : '수학 공통(수학Ⅰ · 수학Ⅱ) + 선택(확률과 통계 · 미적분 · 기하)';
    const soon = new Date(y, m - 1, 25) > new Date();
    return { id, y, gr, m, kind, name, short, src, org, math, soon, grade: GR[gr] };
  }
  function examById(id) {
    const m = /^(\d{4})-(g[123])-(\d{2})$/.exec(id || ''); if (!m) return null;
    const s = (SESS[m[2]] || []).find((x) => x[0] === Number(m[3])); return s ? examInfo(Number(m[1]), m[2], s[0], s[1]) : null;
  }
  /** 파일 이름에서 시험 알아맞히기 (예: "2025학년도 6월 모의평가 수학 정답.pdf", "2024년 고2 9월 학력평가 수학 문제.pdf") */
  function guessExam(name) {
    const s = String(name || '').replace(/[_\-.]+/g, ' ');
    const ky = /(20\d{2})\s*학년도/.exec(s), cy = /(20\d{2})\s*년?/.exec(s);
    const csat = /수능|대학수학능력/.test(s), kice = /모의\s*평가|평가원/.test(s);
    let m = (/(\d{1,2})\s*월/.exec(s) || [])[1]; m = m ? Number(m) : csat ? 11 : 0;
    const gm = /고\s*([123])|(?:^|[^\d])([123])\s*학년(?!도)/.exec(s) || [];
    const gr = csat || kice ? 'g3' : gm[1] || gm[2] ? 'g' + (gm[1] || gm[2]) : 'g3';
    const y = ky ? Number(ky[1]) - (gr === 'g3' ? 1 : 0) : cy ? Number(cy[1]) : 0;
    if (csat) m = 11;
    const kind = /정답|해설|답지|풀이|답안/.test(s) ? 'a' : 'q';
    const label = (/(가형|나형|미적분|확률과\s*통계|확통|기하|공통)/.exec(s) || [])[1] || '';
    const ok = y && (SESS[gr] || []).some((x) => x[0] === m);
    return { y: y || new Date().getFullYear(), gr, m: ok ? m : (SESS[gr] || SESS.g3)[0][0], kind, label: label === '확통' ? '확률과 통계' : label, sure: !!ok };
  }

  /* ---------- 공용 자료실 (PAL 제공 · 사이트 관리자만 올려요) ----------
   * palacademy/shared/exams/{시험id}/files/{id} = { fid, kind, label, name, size, n, at, by }   palacademy/shared/blobs/{fid}/{i} = base64 조각
   * 읽기: 로그인한 모두 / 쓰기: admins/{uid} === true (database.rules.all.json) */
  const SH = 'palacademy/shared', SHCH = 700000;
  const isSiteAdmin = async () => !!(S.user && S.user.uid && (await db().get('admins/' + S.user.uid).catch(() => null)) === true);
  const sharedFiles = (sh, ex) => AC.list(((sh[ex.id] || {}).files) || {}).sort((a, b) => (a.kind === b.kind ? (a.at || 0) - (b.at || 0) : a.kind === 'q' ? -1 : b.kind === 'q' ? 1 : a.kind === 'a' ? -1 : 1));
  async function sharedChunks(x) { const parts = []; for (let i = 0; i < (x.n || 1); i++) parts.push((await db().get(`${SH}/blobs/${x.fid}/${i}`)) || ''); return parts; }
  async function sharedBlob(x) {
    const bin = atob((await sharedChunks(x)).join('')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: 'application/pdf' });
  }
  /** 공용 PDF 를 우리 학원 폴더에 담고 이 시험에 연결해요 → 내 PDF 처럼 쪽 뽑기 · 고치기 · 문제 가져오기 */
  async function takeShared(ex, x) {
    if (!AC.need('folders')) return null;
    const folder = await ensureFolder('모의고사 · 수능'), id = AC.rid(12), parts = await sharedChunks(x);
    if (!parts.length || parts.some((c) => !c)) throw new Error('파일을 불러오지 못했어요. 다시 시도해 주세요.');
    for (let i = 0; i < parts.length; i++) await db().set(P(`blobs/${id}/${i}`), parts[i]);
    await db().set(P('files/' + id), { name: x.name || `${ex.name} ${KIND[x.kind] || ''}.pdf`, folder, size: x.size || 0, type: 'application/pdf', n: parts.length, at: Date.now(), by: by() });
    await db().set(P(`exams/${ex.id}/files/${AC.rid(8)}`), { fid: id, kind: x.kind, label: x.label || '', src: x.id, at: Date.now(), by: by() });
    return id;
  }
  async function adminUpload(ex, fl, kind, label) {
    if (!/\.pdf$/i.test(fl.name)) { toast('PDF 파일만 올릴 수 있어요: ' + fl.name, 'err'); return null; }
    if (fl.size > AC.fileStore.MAXPDF) { toast('40MB보다 큰 파일은 올릴 수 없어요: ' + fl.name, 'err'); return null; }
    const id = AC.rid(12), data = b64(new Uint8Array(await fl.arrayBuffer())), n = Math.ceil(data.length / SHCH) || 1;
    for (let i = 0; i < n; i++) await db().set(`${SH}/blobs/${id}/${i}`, data.slice(i * SHCH, (i + 1) * SHCH));
    const nm = fileName(`${ex.name} 수학${label ? ' ' + label : ''} ${kind === 'a' ? '정답 해설' : KIND[kind]}.pdf`);
    await db().set(`${SH}/exams/${ex.id}/files/${AC.rid(8)}`, { fid: id, kind, label: label || '', name: nm, size: fl.size, n, at: Date.now(), by: by() });
    return id;
  }

  AC.route('admin', async (main, [tab]) => {
    if (!(await isSiteAdmin())) return mount(main, el('div', { class: 'card empty' }, el('b', {}, '사이트 관리자만 열 수 있어요.'), el('p', { class: 'muted' }, '평가원 · 교육청 공용 자료와 공용 교재는 관리자 계정으로 로그인했을 때만 올릴 수 있어요.')));
    tab = tab === 'exams' ? 'exams' : 'books';
    const body = el('div');
    mount(main, AC.head('PAL 관리자', tab === 'books' ? '공용 교재' : '공용 기출 자료실'), AC.tabs([['books', '공용 교재 (PDF · 한글 · 워드)'], ['exams', '공용 기출 (모의고사 · 수능)']], tab, (k) => AC.go('#/admin' + (k === 'books' ? '' : '/' + k))),
      tab === 'exams' ? el('div', { class: 'card ex-info' }, el('b', {}, '여기에 올린 PDF는 모든 학원이 받아 갈 수 있어요'),
        el('p', { class: 'muted' }, '평가원 · 교육청 시험지와 정답 PDF를 시험 칸에 올려 주세요. 학원 선생님은 [교재 · 문제지 › 모의고사 · 수능]에서 "PAL 자료"를 내 학원에 담거나 받을 수 있어요. 올리기 전에 이용 조건(저작권)을 꼭 확인해 주세요.')) : null, body);
    if (tab === 'exams') await examsTab(body, true); else await AC.adminBooks(body);
  });

  AC.route('library', async (main, [tab]) => {
    tab = ['sets', 'pdf', 'exams', 'docs', 'pal'].includes(tab) ? tab : 'all';
    const body = el('div');
    mount(main, AC.head('교재 · 문제지', { all: '전체 · 한 번에 찾기', sets: '문제지', exams: '모의고사 · 수능 기출', docs: '한글 · 워드 문서', pal: 'PAL 교재', pdf: '교재 PDF' }[tab]), AC.tabs([['all', '전체'], ['sets', '문제지'], ['pdf', '교재 PDF'], ['docs', '한글 · 워드'], ['pal', 'PAL 교재'], ['exams', '모의고사 · 수능']], tab, (k) => AC.go('#/library' + (k === 'all' ? '' : '/' + k))), body);
    if (tab === 'exams') await examsTab(body); else if (tab === 'docs') await AC.docsTab(body); else if (tab === 'pal') await AC.palBooksTab(body); else if (tab === 'sets') await AC.setsTab(body); else if (tab === 'pdf') await pdfTab(body); else await allTab(body);
  });

  // 전체: 문제지 · PDF · 한글 · 워드를 한 목록에서 이름 · 코드로 찾고 바로 열어요
  async function allTab(body) {
    const [D, sraw] = await Promise.all([AC.fileStore.loadAll(), db().get(P('sets'))]);
    const sets = await AC.setCodes(AC.list(sraw));
    const items = [];
    sets.forEach((x) => items.push({ t: 'set', name: x.title || '제목 없음', sub: [x.subject, x.grade, (x.n || 0) + '문항'].filter(Boolean).join(' · '), code: x.code || '', at: x.updatedAt || 0, href: '#/set/' + x.id }));
    D.files.filter((f) => !f.link).forEach((f) => {
      const fs = AC.fileStore;
      if (fs.isPdf(f)) items.push({ t: 'pdf', name: f.name.replace(/\.pdf$/i, ''), sub: 'PDF · ' + fs.size(f.size), at: f.at || 0, href: '#/pdf/' + f.id });
      else if (fs.isHwp(f)) items.push({ t: 'hwp', name: f.name.replace(/\.hwpx?$/i, ''), sub: fs.size(f.size), at: f.at || 0, href: '#/hwp/' + f.id });
      else if (fs.isWord(f)) items.push({ t: 'word', name: f.name.replace(/\.docx$/i, ''), sub: fs.size(f.size), at: f.at || 0, href: '#/word/' + f.id });
    });
    items.sort((a, b) => b.at - a.at);
    const KIND = { set: ['문제지', 'wd', '문'], pdf: ['PDF', 'pd', 'P'], hwp: ['한글', 'hw', '한'], word: ['워드', 'wd', 'W'] };
    let q = '', only = localStorage.getItem('palacademy:libonly') || '';
    const listBox = el('div'), chips = el('div', { class: 'chips lib-chips' });
    const draw = () => {
      const k = q.toLowerCase();
      const rows = items.filter((i) => (!only || i.t === only) && (!k || (i.name + ' ' + i.code + ' ' + i.sub).toLowerCase().includes(k)));
      mount(chips, [['', '전체 ' + items.length], ['set', '문제지'], ['pdf', 'PDF'], ['hwp', '한글'], ['word', '워드']].map(([v, t]) => el('button', { type: 'button', class: 'chip' + (only === v ? ' on' : ''), onclick: () => { only = v; localStorage.setItem('palacademy:libonly', v); draw(); } }, v ? `${t} ${items.filter((i) => i.t === v).length}` : t)));
      mount(listBox, rows.length ? el('div', { class: 'fd-list list' }, rows.slice(0, 200).map((i) => el('a', { class: 'fd-item', href: i.href, title: i.name },
        el('span', { class: 'doc-ic ' + KIND[i.t][1] }, KIND[i.t][2]),
        el('div', { class: 'fd-nm' }, el('b', {}, i.name, i.code ? el('span', { class: 'code-tag', style: 'margin-left:8px' }, i.code) : null), el('span', { class: 'faint' }, KIND[i.t][0], ' · ', i.sub, ' · ', AC.fmtDate(i.at)))))) : el('div', { class: 'card empty' }, items.length ? '찾는 자료가 없어요.' : '아직 자료가 없어요. [새 문제지]를 만들거나 [PDF 올리기]로 교재를 올려 보세요.'));
    };
    const fileIn = el('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true, onchange: async (e) => {
      const fl = Array.from(e.target.files || []).filter((x) => /\.pdf$/i.test(x.name)); e.target.value = ''; if (!fl.length) return toast('PDF 파일만 올릴 수 있어요', 'err');
      if (!AC.need('folders')) return; const ids = await AC.fileStore.upload(fl, await ensureFolder('교재 PDF')); if (ids.length) AC.render();
    } });
    mount(body,
      el('div', { class: 'fd-tools' }, el('input', { type: 'search', class: 'fd-search', placeholder: '문제지 · 교재 · 문서 이름이나 코드로 찾기', oninput: (e) => { q = e.target.value.trim(); draw(); } }), el('span', { class: 'grow' }),
        el('a', { class: 'btn btn-ghost', href: '#/code' }, '코드로 정답 찾기'), el('button', { class: 'btn btn-ghost', onclick: () => fileIn.click() }, 'PDF 올리기'), fileIn,
        el('a', { class: 'btn btn-primary', href: '#/library/sets?new=1' }, '새 문제지')),
      chips, listBox);
    draw();
  }

  async function pdfTab(body) {
    const D = await AC.fileStore.loadAll();
    const pdfs = D.files.filter(AC.fileStore.isPdf).sort((a, b) => (b.at || 0) - (a.at || 0));
    const where = (id) => (!id ? '맨 위' : id.startsWith('c_') ? '반 · ' + (AC.className(id.slice(2)) || '반') : (D.folders.find((x) => x.id === id) || {}).name || '폴더');
    let q = '';
    const listBox = el('div');
    const fileIn = el('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true, onchange: async (e) => {
      const fs = Array.from(e.target.files || []).filter((x) => /\.pdf$/i.test(x.name)); e.target.value = ''; if (!fs.length) return toast('PDF 파일만 올릴 수 있어요', 'err');
      if (!AC.need('folders')) return; const ids = await AC.fileStore.upload(fs, await ensureFolder('교재 PDF')); if (ids.length) AC.render();
    } });
    const draw = () => {
      const k = q.toLowerCase(); const rows = pdfs.filter((f) => !k || f.name.toLowerCase().includes(k));
      mount(listBox, rows.length ? el('div', { class: 'fd-list list' }, rows.map((f) => el('div', { class: 'fd-item', title: f.name, onclick: () => AC.go('#/pdf/' + f.id) },
        el('span', { class: 'fd-ic', style: { background: '#B23B3B' } }, 'PDF'),
        el('div', { class: 'fd-nm' }, el('b', {}, f.name), el('span', { class: 'faint' }, where(f.folder), ' · ', AC.fileStore.size(f.size), ' · ', AC.fmtDate(f.at))),
        el('div', { class: 'fd-menu lib-menu' }, [['pick', '쪽 뽑기'], ['edit', '고치기'], ['import', '문제 가져오기']].map(([m, t]) => el('button', { type: 'button', onclick: (e) => { e.stopPropagation(); AC.go('#/pdf/' + f.id + '?m=' + m); } }, t))))))
        : el('div', { class: 'card empty' }, pdfs.length ? '찾는 PDF가 없어요.' : '아직 PDF가 없어요. [PDF 올리기]로 교재 · 기출 PDF를 올려 보세요.'));
    };
    mount(body,
      el('div', { class: 'fd-tools' }, el('input', { type: 'search', class: 'fd-search', placeholder: '교재 이름으로 찾기', oninput: (e) => { q = e.target.value.trim(); draw(); } }), el('span', { class: 'grow' }),
        el('a', { class: 'btn btn-ghost', href: '#/folders' }, '폴더에서 보기'), el('button', { class: 'btn btn-primary', onclick: () => fileIn.click() }, 'PDF 올리기'), fileIn),
      el('div', { class: 'lib-help' }, [['보기', '쪽 넘기기 · 크게 보기 · 글자 찾기'], ['쪽 뽑기', '필요한 쪽만 골라 새 PDF · 인쇄'], ['고치기', '글자 쓰기 · 가리기 · 형광펜 · 펜 · 그림 · 쪽 돌리기 · 순서 바꾸기'], ['문제 가져오기', '문제를 상자로 묶어 문제지로 (AI · 그림 · 글자)']].map(([t, d]) => el('div', {}, el('b', {}, t), el('span', { class: 'faint' }, d)))),
      listBox,
      el('p', { class: 'faint fd-foot' }, `PDF는 한 파일에 ${Math.round(AC.fileStore.MAXPDF / 1048576)}MB까지 올릴 수 있어요. 한 번 연 PDF는 이 기기에 보관돼서 다음에 더 빨리 열려요.`));
    draw();
  }

  async function examsTab(body, adm) {
    let gr = localStorage.getItem('palacademy:exgr') || 'g3';
    const loadData = () => Promise.all([db().get(adm ? SH + '/exams' : P('exams')), adm ? { files: [] } : AC.fileStore.loadAll(), adm ? {} : db().get(SH + '/exams').catch(() => null)]);
    let [data, D, sh] = await loadData();
    data = data || {}; sh = sh || {};
    const fileById = (id) => D.files.find((x) => x.id === id);
    const reload = async () => { [data, D, sh] = await loadData(); data = data || {}; sh = sh || {}; draw(); };
    const grid = el('div');
    const filesOf = (ex) => AC.list(((data[ex.id] || {}).files) || {}).sort((a, b) => (a.kind === b.kind ? (a.at || 0) - (b.at || 0) : a.kind === 'q' ? -1 : b.kind === 'q' ? 1 : a.kind === 'a' ? -1 : 1));
    let only = localStorage.getItem('palacademy:exonly') === '1';
    const TAG = { csat: '수능', kice: '모평', edu: '학평' };
    function draw() {
      const years = yearsList(); let linked = 0, all = 0;
      const cards = years.map((y) => {
        let has = 0, done = 0;
        const items = SESS[gr].map(([m, kind]) => {
          const ex = examInfo(y, gr, m, kind), fs = filesOf(ex), q = fs.some((x) => x.kind === 'q'), a = fs.some((x) => x.kind === 'a');
          const shn = adm ? 0 : sharedFiles(sh, ex).length;
          if (!ex.soon) { all++; done++; } if (fs.length) { linked++; has++; }
          if (only && !fs.length && !shn) return null;
          const title = kind === 'csat' ? '대학수학능력시험' : `${m}월 ${kind === 'kice' ? '모의평가' : '학력평가'}`;
          const st = ex.soon ? el('span', { class: 'ex-stat soon' }, '예정') : fs.length ? el('span', { class: 'ex-stat ok' }, [q ? '문제' : null, a ? '정답' : null, !q && !a ? '파일 ' + fs.length : null].filter(Boolean).join(' · ')) : shn ? el('span', { class: 'ex-stat pal' }, 'PAL 자료 있음') : el('span', { class: 'ex-stat' }, 'PDF 없음');
          return el('button', { type: 'button', class: 'ex-row' + (ex.soon ? ' soon' : ''), title: ex.name, onclick: () => (adm ? adminModal(ex) : examModal(ex)) },
            el('span', { class: 'ex-tag ' + kind }, kind === 'csat' ? '수능' : m + '월'),
            el('span', { class: 'ex-tt' }, el('b', {}, title), el('small', {}, kind === 'edu' ? '교육청' : '평가원')),
            st, el('span', { class: 'ex-chev', 'aria-hidden': 'true' }));
        }).filter(Boolean);
        if (only && !items.length) return null;
        return el('section', { class: 'ex-year' },
          el('header', {}, el('b', {}, `${y}년`), gr === 'g3' ? el('span', {}, `${y + 1}학년도`) : null, el('span', { class: 'grow' }), done ? el('span', { class: 'ex-cnt' + (has ? ' on' : '') }, `${has}/${done}`) : null),
          el('div', { class: 'ex-rows' }, items));
      }).filter(Boolean);
      mount(grid,
        el('div', { class: 'ex-bar' },
          el('div', { class: 'ex-seg', role: 'tablist', 'aria-label': '학년' }, ['g3', 'g2', 'g1'].map((k) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(k === gr), class: k === gr ? 'on' : '', onclick: () => { gr = k; localStorage.setItem('palacademy:exgr', k); draw(); } }, GR[k]))),
          el('label', { class: 'ex-only' }, el('input', { type: 'checkbox', checked: only, onchange: (e) => { only = e.target.checked; localStorage.setItem('palacademy:exonly', only ? '1' : '0'); draw(); } }), ' 올린 시험만'),
          el('span', { class: 'grow' }),
          el('span', { class: 'ex-sum' }, `${linked}/${all}개 연결`),
          el('button', { class: 'btn btn-primary btn-sm', onclick: () => { if (AC.need('folders')) bulkIn.click(); } }, 'PDF 올리기'), bulkIn),
        cards.length ? el('div', { class: 'ex-years' }, cards) : el('div', { class: 'card empty' }, '아직 올린 시험 PDF가 없어요.'),
        el('p', { class: 'faint ex-note' }, gr === 'g3' ? '고3 — 3 · 4 · 7 · 10월 교육청 학력평가, 6 · 9월 평가원 모의평가, 11월 수능. 수학은 2021학년도까지 가형 · 나형, 2022학년도부터 공통 + 선택이에요.' : `${GR[gr]} — 3 · 6 · 9 · 11월 교육청 전국연합학력평가예요.`));
    }
    async function upload(ex, fl, kind, label) {
      if (adm) return adminUpload(ex, fl, kind, label);
      if (!/\.pdf$/i.test(fl.name)) { toast('PDF 파일만 올릴 수 있어요: ' + fl.name, 'err'); return null; }
      if (!AC.need('folders')) return null;
      const nm = fileName(`${ex.name} 수학${label ? ' ' + label : ''} ${KIND[kind] === '정답 · 해설' ? '정답 해설' : KIND[kind]}.pdf`);
      const [fid] = await AC.fileStore.upload([new File([fl], nm, { type: 'application/pdf' })], await ensureFolder('모의고사 · 수능'));
      if (!fid) return null;
      await db().set(P(`exams/${ex.id}/files/${AC.rid(8)}`), { fid, kind, label: label || '', at: Date.now(), by: by() });
      return fid;
    }
    async function examModal(ex) {
      const box = el('div');
      const kindSel = el('select', {}, Object.entries(KIND).map(([k, t]) => el('option', { value: k }, t)));
      const labelIn = el('input', { type: 'text', placeholder: ex.gr === 'g3' ? (ex.y <= 2020 ? '예: 가형' : '예: 미적분 (없으면 비워 두기)') : '(없으면 비워 두기)' });
      const fileIn = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, onchange: async (e) => { const fl = e.target.files[0]; e.target.value = ''; if (!fl) return; if (await upload(ex, fl, kindSel.value, labelIn.value.trim())) { labelIn.value = ''; await reload(); drawBox(); } } });
      const drawBox = () => {
        const fs = filesOf(ex), pal = sharedFiles(sh, ex);
        mount(box,
          el('p', { class: 'muted' }, ex.org, ' · ', ex.math),
          pal.length ? el('div', { class: 'ex-pal' }, el('b', {}, 'PAL 자료'), el('p', { class: 'faint' }, '관리자가 올린 공용 PDF예요. 내 학원에 담으면 내 PDF처럼 쪽 뽑기 · 고치기 · 문제 가져오기를 할 수 있어요.'),
            pal.map((x) => { const have = fs.some((y) => y.src === x.id);
              return el('div', { class: 'ex-file' }, el('span', { class: 'pill' }, KIND[x.kind] || '파일'), el('b', { class: 'grow' }, x.label || x.name || '공용 PDF', el('small', { class: 'faint' }, ' ' + AC.fileStore.size(x.size))),
                have ? el('span', { class: 'faint' }, '담았어요') : el('button', { class: 'btn btn-primary btn-xs', onclick: (e) => busy(e.currentTarget, async () => { try { await takeShared(ex, x); toast('내 학원에 담았어요', 'ok'); await reload(); drawBox(); } catch (err) { toast(err.message || String(err), 'err'); } }) }, '내 학원에 담기'),
                el('button', { class: 'btn btn-ghost btn-xs', onclick: (e) => busy(e.currentTarget, async () => { try { AC.download(x.name || 'PAL 기출.pdf', await sharedBlob(x)); } catch (err) { toast('받지 못했어요: ' + (err.message || err), 'err'); } }) }, '받기')); })) : null,
          fs.length ? el('div', { class: 'ex-files' }, fs.map((x) => { const f = fileById(x.fid); return el('div', { class: 'ex-file' },
            el('span', { class: 'pill' }, KIND[x.kind] || '파일'), el('b', { class: 'grow' }, x.label || (f ? f.name : '(지운 파일)')),
            f ? el('button', { class: 'btn btn-ghost btn-xs', onclick: () => { m.close(); AC.go(`#/pdf/${x.fid}?exam=${ex.id}`); } }, '열기') : null,
            f && x.kind === 'q' ? el('button', { class: 'btn btn-ghost btn-xs', onclick: () => { m.close(); AC.go(`#/pdf/${x.fid}?m=import&exam=${ex.id}`); } }, '문제 가져오기') : null,
            el('button', { class: 'btn btn-ghost btn-xs', title: '연결 빼기 (파일은 폴더에 남아요)', onclick: async () => { await db().remove(P(`exams/${ex.id}/files/${x.id}`)); await reload(); drawBox(); } }, '빼기')); }))
            : el('p', { class: 'muted ex-none' }, ex.soon ? '아직 치르지 않은 시험이에요.' : '아직 연결한 PDF가 없어요.'),
          el('div', { class: 'ex-up' }, fld('종류', kindSel), fld('이름 (선택)', labelIn),
            el('button', { class: 'btn btn-primary', onclick: () => fileIn.click() }, 'PDF 올리기'), el('button', { class: 'btn btn-ghost', onclick: () => pickExisting() }, '올린 PDF에서 고르기'), fileIn),
          el('div', { class: 'ex-links' }, el('span', { class: 'faint' }, '시험지 받는 곳: '), LINKS.filter((l, i) => i === 0 || ex.kind !== 'edu').map(([t, u]) => el('a', { href: u, target: '_blank', rel: 'noopener' }, t, ' ↗'))),
          el('p', { class: 'faint', style: 'font-size:.8rem' }, 'PAL 자료에 없는 시험은 공식 사이트에서 받은 PDF를 직접 올려 주세요. 올린 PDF는 이 학원 선생님만 볼 수 있고, 바로 열어 쪽 뽑기 · 문제 가져오기를 할 수 있어요.'));
      };
      async function pickExisting() {
        const pdfs = D.files.filter(AC.fileStore.isPdf).sort((a, b) => (b.at || 0) - (a.at || 0));
        if (!pdfs.length) return toast('올린 PDF가 없어요', 'err');
        const sel = el('select', { size: 8, class: 'wfull' }, pdfs.map((f, i) => el('option', { value: f.id, selected: i === 0 }, f.name)));
        const kSel = el('select', {}, Object.entries(KIND).map(([k, t]) => el('option', { value: k, selected: k === kindSel.value }, t)));
        const v = await modal('올린 PDF에서 고르기', el('div', {}, fld('PDF', sel), fld('종류', kSel)), [{ label: '취소' }, { label: '연결', primary: true }]);
        if (v !== '연결' || !sel.value) return;
        await db().set(P(`exams/${ex.id}/files/${AC.rid(8)}`), { fid: sel.value, kind: kSel.value || 'q', label: labelIn.value.trim(), at: Date.now(), by: by() }); await reload(); drawBox();
      }
      drawBox();
      const m = modal(`${ex.name}${ex.kind === 'edu' ? '' : ' · ' + ex.grade} 수학`, box, [{ label: '닫기', primary: true }], { wide: true });
    }
    function adminModal(ex) {
      const box = el('div');
      const kindSel = el('select', {}, Object.entries(KIND).map(([k, t]) => el('option', { value: k }, t)));
      const labelIn = el('input', { type: 'text', placeholder: ex.gr === 'g3' ? (ex.y <= 2020 ? '예: 가형' : '예: 미적분 (없으면 비워 두기)') : '(없으면 비워 두기)' });
      const fileIn = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, onchange: async (e) => { const fl = e.target.files[0]; e.target.value = ''; if (!fl) return; toast('올리는 중… ' + fl.name); try { if (await upload(ex, fl, kindSel.value, labelIn.value.trim())) { labelIn.value = ''; toast('올렸어요', 'ok'); await reload(); drawBox(); } } catch (err) { toast(err.message || String(err), 'err'); } } });
      const drawBox = () => {
        const fs = filesOf(ex);
        mount(box, el('p', { class: 'muted' }, ex.org, ' · ', ex.math),
          fs.length ? el('div', { class: 'ex-files' }, fs.map((x) => el('div', { class: 'ex-file' }, el('span', { class: 'pill' }, KIND[x.kind] || '파일'), el('b', { class: 'grow' }, x.label || x.name || '공용 PDF', el('small', { class: 'faint' }, ' ' + AC.fileStore.size(x.size))),
            el('button', { class: 'btn btn-ghost btn-xs', onclick: (e) => busy(e.currentTarget, async () => { AC.download(x.name || 'PAL 기출.pdf', await sharedBlob(x)); }) }, '받기'),
            el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (!(await confirmBox('공용 자료 지우기', '모든 학원에서 이 자료가 사라져요. (이미 내 학원에 담은 파일은 그대로예요)', '지우기', true))) return; await db().remove(`${SH}/exams/${ex.id}/files/${x.id}`); await db().remove(`${SH}/blobs/${x.fid}`); await reload(); drawBox(); } }, '지우기'))))
            : el('p', { class: 'muted ex-none' }, '아직 올린 공용 PDF가 없어요.'),
          el('div', { class: 'ex-up' }, fld('종류', kindSel), fld('이름 (선택)', labelIn), el('button', { class: 'btn btn-primary', onclick: () => fileIn.click() }, 'PDF 올리기'), fileIn));
      };
      drawBox();
      modal(`${ex.name} · 공용 자료`, box, [{ label: '닫기', primary: true }], { wide: true });
    }
    const bulkIn = el('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true, onchange: (e) => { const fs = Array.from(e.target.files || []); e.target.value = ''; bulkUpload(fs).catch((err) => toast(err.message || String(err), 'err')); } });
    async function bulkUpload(picked) {
      const files = (picked || []).filter((x) => /\.pdf$/i.test(x.name)); if (!files.length) return toast('PDF 파일만 올릴 수 있어요', 'err');
      const years = yearsList();
      const rows = files.map((fl) => {
        const gss = guessExam(fl.name);
        const yS = el('select', {}, years.map((y) => el('option', { value: y, selected: y === gss.y }, y + '년')));
        const gS = el('select', {}, ['g3', 'g2', 'g1'].map((k) => el('option', { value: k, selected: k === gss.gr }, GR[k])));
        const mS = el('select'); const fillM = () => { const cur = Number(mS.value) || gss.m; mount(mS, SESS[gS.value].map(([m, kind]) => el('option', { value: m, selected: m === cur }, kind === 'csat' ? '수능' : `${m}월 ${kind === 'kice' ? '모평' : '학평'}`))); }; gS.onchange = fillM; fillM();
        const kS = el('select', {}, Object.entries(KIND).map(([k, t]) => el('option', { value: k, selected: k === gss.kind }, t)));
        const lI = el('input', { type: 'text', value: gss.label, placeholder: '이름', style: 'width:90px' });
        const on = el('input', { type: 'checkbox', checked: true });
        return { fl, yS, gS, mS, kS, lI, on, tr: el('tr', { class: gss.sure ? '' : 'ex-unsure' }, el('td', {}, on), el('td', { class: 'ex-fn', title: fl.name }, fl.name), el('td', {}, yS), el('td', {}, gS), el('td', {}, mS), el('td', {}, kS), el('td', {}, lI)) };
      });
      const v = await modal('여러 시험 PDF 올리기', el('div', {}, el('p', { class: 'muted' }, '파일 이름으로 시험을 알아맞혔어요. 노란 줄은 확인이 필요해요. 맞게 고친 뒤 [올리기]를 누르세요.'),
        el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl ex-bulk' }, el('thead', {}, el('tr', {}, ['', '파일', '연도', '학년', '시험', '종류', '이름'].map((t) => el('th', {}, t)))), el('tbody', {}, rows.map((r) => r.tr))))), [{ label: '취소' }, { label: '올리기', primary: true }], { wide: true, sticky: true });
      if (v !== '올리기') return;
      let n = 0;
      for (const r of rows) {
        if (!r.on.checked) continue; const gr2 = r.gS.value, mm = Number(r.mS.value); const s = SESS[gr2].find((x) => x[0] === mm); if (!s) continue;
        if (await upload(examInfo(Number(r.yS.value), gr2, mm, s[1]), r.fl, r.kS.value, r.lI.value.trim())) n++;
      }
      toast(`${n}개 시험 PDF를 연결했어요`, 'ok'); await reload();
    }
    mount(body, grid,
      el('div', { class: 'ex-links ex-foot' }, el('span', { class: 'faint' }, '시험지 받기'), LINKS.map(([t, u]) => el('a', { href: u, target: '_blank', rel: 'noopener' }, t.replace(/ \(.*\)$/, ''), ' ↗')), el('span', { class: 'faint' }, '· 받은 PDF를 한 번 올리면 학원 선생님 모두 바로 열고 쪽 뽑기 · 문제 가져오기를 할 수 있어요.')));
    draw();
  }

  AC.pdf = { bytesOf, openDoc, buildPdf, parseRange, toRange, guessExam, examById, examInfo };
})(window);

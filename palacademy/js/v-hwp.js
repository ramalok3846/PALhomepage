/* PAL 아카데미 — 한글(HWP · HWPX) 문서 보기 · 고치기
 * 엔진: rhwp(WASM, MIT) — palacademy/vendor/rhwp 에 내장(외부 서버 · API 없이 이 브라우저 안에서만 처리해요).
 * 쓰는 법: 한글 프로그램처럼 쪽 위를 눌러 커서를 놓고 바로 쓰기 · 드래그/Shift+방향키 선택 · 한글 조합 입력 · 글꼴 · 크기 · 굵게 · 기울임 · 밑줄 · 색 · 형광펜 · 첨자 · 맞춤 · 줄간격 · 들여쓰기 · 표 넣기/줄·칸 넣기·지우기 · 그림 · 쪽 나누기 · 복사/붙이기 · 되돌리기 · 찾아 바꾸기 → 저장 · HWP/HWPX 받기 · 인쇄 · 삭제.
 * 라우트: #/hwp/{파일id} · #/hwp/new (빈 문서) */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, confirmBox, db, P } = AC;
  const BASE = '/palacademy/vendor/rhwp/';
  const MIME = { hwp: 'application/x-hwp', hwpx: 'application/hwp+zip' };

  /* ---------- 엔진 불러오기 (처음 열 때 한 번 · wasm 은 gzip 으로 줄여 둔 파일) ---------- */
  let engP = null;
  function engine(onProg) {
    if (engP) return engP;
    engP = (async () => {
      if (!g.DecompressionStream) throw new Error('이 브라우저는 한글 엔진을 쓸 수 없어요. 최신 크롬 · 엣지 · 사파리를 써 주세요.');
      let ctx = null, last = '';
      g.measureTextWidth = (font, text) => { if (!ctx) ctx = document.createElement('canvas').getContext('2d'); if (font !== last) { ctx.font = font; last = font; } return ctx.measureText(text).width; };
      const r = await fetch(BASE + 'rhwp_bg.wasm.gz.bin'); if (!r.ok) throw new Error('한글 엔진 파일을 받지 못했어요 (' + r.status + ')');
      const total = Number(r.headers.get('content-length')) || 11200000, rd = r.body.getReader(), parts = []; let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (onProg) onProg(Math.min(0.95, got / total)); }
      const wasm = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      const mod = await import(BASE + 'rhwp.js');
      await mod.default({ module_or_path: wasm });
      return mod;
    })();
    engP.catch(() => { engP = null; });
    return engP;
  }
  AC.hwpEngine = engine;

  // 크기는 칸에 맞게(width · height 제거), 글자 늘림은 글자 모양 대신 자간만 맞춰서 글꼴이 달라도 안 찌그러지게
  const svgFit = (svg) => svg.replace(/<svg([^>]*?)\swidth="[^"]*"([^>]*?)\sheight="[^"]*"/, '<svg$1$2').replace(/lengthAdjust="spacingAndGlyphs"/g, 'lengthAdjust="spacing"');
  const J = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
  const okOf = (s) => { const r = typeof s === 'string' ? J(s) : s; return !r || r.ok !== false; };
  const FONTS = ['함초롬바탕', '함초롬돋움', '맑은 고딕', '나눔고딕', '나눔명조', '바탕', '돋움', '굴림', '궁서', 'Arial', 'Times New Roman'];
  const SIZES = [8, 9, 10, 10.5, 11, 12, 13, 14, 15, 16, 18, 20, 24, 28, 32, 36, 48, 72];
  const WORD_RE = /[A-Za-z0-9_가-힣ㄱ-ㅎㅏ-ㅣ]/;

  /* ---------- 편집 화면 (진짜 한글처럼: 쪽 위에서 바로 커서 · 드래그 · 키보드로 고쳐요) ----------
   * 위치(pos): 본문 {sec, para, off} · 표 칸 안 {sec, pp(표가 든 문단), path(칸 경로), para(칸 안 문단), off} */
  async function editor(main, f, mod, bytes, isNew) {
    const ext = isNew ? 'hwpx' : AC.fileStore.ext(f.name) === 'hwp' ? 'hwp' : 'hwpx';
    let d = isNew ? mod.HwpDocument.createEmpty() : new mod.HwpDocument(bytes);
    if (isNew) d.createBlankDocument();
    let dirty = !!isNew, zoom = Number(localStorage.getItem('palacademy:hwpzoom')) || 1;
    let pos = { sec: 0, para: 0, off: 0 }, anchor = null, pref = null, pending = null, comp = null, drag = false;
    const rendered = new Set();

    /* ---- 위치 도구 ---- */
    const isCell = (p) => p.pp != null;
    const ps = (p) => JSON.stringify(p.path);
    const clone = (p) => Object.assign({}, p, p.path ? { path: p.path.map((x) => Object.assign({}, x)) } : {});
    const cellP = (p, para, off) => { const path = p.path.map((x) => Object.assign({}, x)); path[path.length - 1].cellParaIndex = para; return { sec: p.sec, pp: p.pp, path, para, off }; };
    const bodyP = (sec, para, off) => ({ sec, para, off });
    const withOff = (p, off) => Object.assign(clone(p), { off });
    const withPar = (p, para, off) => (isCell(p) ? cellP(p, para, off) : bodyP(p.sec, para, off));
    const ctxKey = (p) => (isCell(p) ? `${p.sec}|${p.pp}|${JSON.stringify(p.path.slice(0, -1))}|${p.path[p.path.length - 1].controlIndex}|${p.path[p.path.length - 1].cellIndex}` : `b${p.sec}`);
    const same = (a, b) => ctxKey(a) === ctxKey(b);
    const cmp = (a, b) => (a.para - b.para) || (a.off - b.off);
    const eq = (a, b) => same(a, b) && cmp(a, b) === 0;
    const fromHit = (h) => (h.cellPath && h.cellPath.length ? { sec: h.sectionIndex, pp: h.parentParaIndex, path: h.cellPath.map((x) => Object.assign({}, x)), para: h.cellPath[h.cellPath.length - 1].cellParaIndex, off: h.charOffset } : { sec: h.sectionIndex, para: h.paragraphIndex, off: h.charOffset });
    const plen = (p) => (isCell(p) ? d.getCellParagraphLengthByPath(p.sec, p.pp, ps(p)) : d.getParagraphLength(p.sec, p.para));
    const pcount = (p) => (isCell(p) ? d.getCellParagraphCountByPath(p.sec, p.pp, ps(p)) : d.getParagraphCount(p.sec));
    const textRange = (p, off, n) => (n > 0 ? (isCell(p) ? d.getTextInCellByPath(p.sec, p.pp, ps(p), off, n) : d.getTextRange(p.sec, p.para, off, n)) : '');
    const rectOf = (p) => J(isCell(p) ? d.getCursorRectByPath(p.sec, p.pp, ps(p), p.off) : d.getCursorRect(p.sec, p.para, p.off));
    const order = () => { if (!anchor || !same(anchor, pos) || eq(anchor, pos)) return null; return cmp(anchor, pos) <= 0 ? [anchor, pos] : [pos, anchor]; };

    /* ---- 되돌리기 (엔진 안 스냅샷 · 같은 글쓰기는 한 번에 묶어요) ---- */
    let undoS = [], redoS = [], lastKind = '', lastT = 0;
    const dropSnap = (s) => { try { d.discardSnapshot(s.id); } catch (e) { /* 이미 없음 */ } };
    const beginEdit = (kind) => {
      const now = Date.now();
      if (kind === 'type' && lastKind === 'type' && now - lastT < 1200 && undoS.length) { lastT = now; return; }
      lastKind = kind; lastT = now;
      try { undoS.push({ id: d.saveSnapshot(), pos: clone(pos) }); } catch (e) { return; }
      if (undoS.length > 60) dropSnap(undoS.shift());
      redoS.forEach(dropSnap); redoS = [];
    };
    const restore = (from, to) => {
      const s = from.pop(); if (!s) return;
      try { to.push({ id: d.saveSnapshot(), pos: clone(pos) }); d.restoreSnapshot(s.id); } catch (e) { return toast('되돌리지 못했어요', 'err'); }
      dropSnap(s); pos = s.pos; anchor = null; pending = null; lastKind = ''; setDirty(true); afterEdit(true);
    };
    const undo = () => restore(undoS, redoS), redo = () => restore(redoS, undoS);

    const setDirty = (v) => { dirty = v; stat.textContent = dirty ? '저장 안 됨' : '저장됨'; stat.className = 'hwp-stat' + (dirty ? ' dirty' : ''); };
    const prevUnload = g.onbeforeunload; g.onbeforeunload = () => (dirty ? '저장하지 않은 변경이 있어요.' : undefined);
    AC.onLeave(() => { alive = false; g.onbeforeunload = prevUnload; try { d.free(); } catch (e) { /* 이미 해제 */ } });
    let alive = true;

    const pagesBox = el('div', { class: 'hwp-pages' });
    const stat = el('span', { class: 'hwp-stat' }, '저장됨');
    const info = el('span', { class: 'faint' });
    const input = el('textarea', { class: 'hwp-in', 'aria-label': '글 입력', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, rows: 1 });
    let scroller = null, io = null;

    /* ---- 쪽 그리기 ---- */
    function renderPage(i, wrap) {
      let svg = ''; try { svg = d.renderPageSvg(i); } catch (e) { wrap.firstChild.textContent = '이 쪽을 그리지 못했어요: ' + (e.message || e); return; }
      const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) || [0, 794, 1123];
      wrap._W = Number(m[1]); wrap._H = Number(m[2]); wrap.style.aspectRatio = m[1] + ' / ' + m[2];
      wrap.firstChild.innerHTML = svgFit(svg); wrap._done = true; rendered.add(wrap);
    }
    function draw() {
      if (io) io.disconnect(); rendered.clear();
      const n = d.pageCount(); const top = scroller ? scroller.scrollTop : 0;
      mount(pagesBox, Array.from({ length: n }, (_, i) => el('div', { class: 'hwp-pagewrap' }, el('div', { class: 'hwp-page', 'data-i': i, style: 'aspect-ratio:210/297' }, el('div', { class: 'hwp-svg' }), el('div', { class: 'hwp-ov' })), el('div', { class: 'hwp-pn' }, `${i + 1} / ${n}`))));
      pagesBox.style.setProperty('--z', zoom);
      io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && !e.target._done) { renderPage(Number(e.target.dataset.i), e.target); paint(); } }), { rootMargin: '700px 0px' });
      pagesBox.querySelectorAll('.hwp-page').forEach((p) => io.observe(p));
      if (scroller) scroller.scrollTop = top;
      pageTotal = n; refreshInfo();
    }
    let pageTotal = 0;
    const wrapOf = (i) => pagesBox.querySelector(`.hwp-page[data-i="${i}"]`);
    const refreshInfo = () => { let pg = 0; try { const r = rectOf(pos); pg = r ? r.pageIndex + 1 : 0; } catch (e) { /* 위치 없음 */ } info.textContent = `${pg ? pg + ' / ' : ''}${pageTotal}쪽 · ${ext.toUpperCase()}`; };
    let raf = 0;
    const afterEdit = (reflow) => {
      setDirty(true);
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0; if (!alive) return;
        if (d.pageCount() !== pageTotal || reflow) { draw(); } else { rendered.forEach((w) => { try { renderPage(Number(w.dataset.i), w); } catch (e) { /* 다음에 다시 */ } }); }
        paint(true);
      });
    };

    /* ---- 커서 · 선택 그리기 ---- */
    const pct = (w, x, y, ww, hh) => `left:${(x / w._W) * 100}%;top:${(y / w._H) * 100}%;width:${(ww / w._W) * 100}%;height:${(hh / w._H) * 100}%`;
    let caretEl = null;
    function paint(scroll) {
      pagesBox.querySelectorAll('.hwp-caret,.hwp-selbox').forEach((n) => n.remove()); caretEl = null;
      let r = null; try { r = rectOf(pos); } catch (e) { r = null; }
      const o = order();
      if (o) {
        let rs = null; try { rs = J(isCell(o[0]) ? d.getSelectionRectsInCellByPath(o[0].sec, o[0].pp, ps(o[0]), o[0].para, o[0].off, o[1].para, o[1].off) : d.getSelectionRects(o[0].sec, o[0].para, o[0].off, o[1].para, o[1].off)); } catch (e) { rs = null; }
        (rs || []).forEach((q) => { const w = wrapOf(q.pageIndex); if (w && w._W) w.querySelector('.hwp-ov').appendChild(el('div', { class: 'hwp-selbox', style: pct(w, q.x, q.y, q.width, q.height) })); });
      }
      if (r) {
        const w = wrapOf(r.pageIndex);
        if (w && w._W) { caretEl = el('div', { class: 'hwp-caret' + (o ? ' sel' : ''), style: pct(w, r.x, r.y, 1.4, r.height) }); w.querySelector('.hwp-ov').appendChild(caretEl); }
        if (scroll && caretEl) { const cr = caretEl.getBoundingClientRect(), sr = scroller.getBoundingClientRect(); if (cr.top < sr.top + 40) scroller.scrollTop -= sr.top + 80 - cr.top; else if (cr.bottom > sr.bottom - 40) scroller.scrollTop += cr.bottom - sr.bottom + 100; }
        if (caretEl) { const cr = caretEl.getBoundingClientRect(); input.style.left = Math.max(0, cr.left) + 'px'; input.style.top = Math.max(0, cr.top) + 'px'; }
      }
      refreshInfo(); syncTools();
    }
    const focusIn = () => { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } };

    /* ---- 글자 · 문단 모양 ---- */
    const charAt = (p) => J(isCell(p) ? d.getCellCharPropertiesAtByPath(p.sec, p.pp, ps(p), Math.max(0, p.off > 0 ? p.off - 1 : 0)) : d.getCharPropertiesAt(p.sec, p.para, Math.max(0, p.off > 0 ? p.off - 1 : 0))) || {};
    const paraAt = (p) => J(isCell(p) ? d.getCellParaPropertiesAtByPath(p.sec, p.pp, ps(p)) : d.getParaPropertiesAt(p.sec, p.para)) || {};
    /** 선택(없으면 커서 문단)이 걸친 문단마다 [문단, 시작, 끝] */
    function spans(whole) {
      const o = order();
      if (!o) { const n = plen(pos); return [[pos.para, 0, n]]; }
      const out = [];
      for (let k = o[0].para; k <= o[1].para; k++) { const base = withPar(o[0], k, 0); const n = plen(base); out.push([k, k === o[0].para ? o[0].off : 0, k === o[1].para ? o[1].off : n]); }
      return whole ? out.map((x) => [x[0], 0, plen(withPar(o[0], x[0], 0))]) : out;
    }
    function applyChar(props) {
      const o = order();
      if (!o) { pending = Object.assign(pending || {}, props); syncTools(); return; }
      beginEdit('cmd');
      const js = JSON.stringify(props); let any = false;
      spans().forEach(([k, a, b]) => { if (b <= a) return; const p = withPar(pos, k, 0); any = okOf(isCell(p) ? d.applyCharFormatInCellByPath(p.sec, p.pp, ps(p), a, b, js) : d.applyCharFormat(p.sec, p.para, a, b, js)) || any; });
      if (any) afterEdit(); paint();
    }
    function applyPara(props) {
      beginEdit('cmd'); const js = JSON.stringify(props);
      spans(true).forEach(([k]) => { const p = withPar(pos, k, 0); okOf(isCell(p) ? d.applyParaFormatInCellByPath(p.sec, p.pp, ps(p), js) : d.applyParaFormat(p.sec, p.para, js)); });
      afterEdit(); paint();
    }
    const flag = (key) => { const o = order(); const cur = !!(o ? charAt(o[0].off < plen(o[0]) ? withOff(o[0], o[0].off + 1) : o[0]) : Object.assign(charAt(pos), pending || {}))[key]; applyChar({ [key]: !cur }); };

    /* ---- 글 넣기 · 지우기 ---- */
    function delSel() {
      const o = order(); if (!o) return false;
      const [a, b] = o;
      if (isCell(a)) d.deleteRangeInCellByPath(a.sec, a.pp, ps(a), a.para, a.off, b.para, b.off); else d.deleteRange(a.sec, a.para, a.off, b.para, b.off);
      pos = clone(a); anchor = null; return true;
    }
    function insLine(text) {
      if (!text) return;
      const r = J(isCell(pos) ? d.insertTextInCellByPath(pos.sec, pos.pp, ps(pos), pos.off, text) : d.insertText(pos.sec, pos.para, pos.off, text));
      const start = pos.off; pos = withOff(pos, r && r.charOffset != null ? r.charOffset : pos.off + text.length);
      if (pending) { const js = JSON.stringify(pending); try { isCell(pos) ? d.applyCharFormatInCellByPath(pos.sec, pos.pp, ps(pos), start, pos.off, js) : d.applyCharFormat(pos.sec, pos.para, start, pos.off, js); } catch (e) { /* 모양만 못 입혀요 */ } }
    }
    function enter() {
      const r = J(isCell(pos) ? d.splitParagraphInCellByPath(pos.sec, pos.pp, ps(pos), pos.off) : d.splitParagraph(pos.sec, pos.para, pos.off));
      pos = isCell(pos) ? cellP(pos, r && r.cellParaIndex != null ? r.cellParaIndex : pos.para + 1, 0) : bodyP(pos.sec, r && r.paraIdx != null ? r.paraIdx : pos.para + 1, 0);
    }
    function typeText(text) {
      beginEdit('type'); delSel();
      const lines = String(text).split(/\r\n|\r|\n/);
      lines.forEach((ln, i) => { if (i) enter(); insLine(ln); });
      anchor = null; pref = null; afterEdit(); paint(true);
    }
    function backspace() {
      if (order()) { beginEdit('cmd'); delSel(); afterEdit(true); paint(true); return; }
      beginEdit('del');
      if (pos.off > 0) { d.deleteText && (isCell(pos) ? d.deleteTextInCellByPath(pos.sec, pos.pp, ps(pos), pos.off - 1, 1) : d.deleteText(pos.sec, pos.para, pos.off - 1, 1)); pos = withOff(pos, pos.off - 1); }
      else if (pos.para > 0) { const r = J(isCell(pos) ? d.mergeParagraphInCellByPath(pos.sec, pos.pp, ps(pos)) : d.mergeParagraph(pos.sec, pos.para)); pos = withPar(pos, pos.para - 1, r && r.charOffset != null ? r.charOffset : 0); }
      pref = null; afterEdit(); paint(true);
    }
    function del() {
      if (order()) { beginEdit('cmd'); delSel(); afterEdit(true); paint(true); return; }
      beginEdit('del');
      if (pos.off < plen(pos)) { isCell(pos) ? d.deleteTextInCellByPath(pos.sec, pos.pp, ps(pos), pos.off, 1) : d.deleteText(pos.sec, pos.para, pos.off, 1); }
      else if (pos.para + 1 < pcount(pos)) { isCell(pos) ? d.mergeParagraphInCellByPath(pos.sec, pos.pp, ps(withPar(pos, pos.para + 1, 0))) : d.mergeParagraph(pos.sec, pos.para + 1); }
      afterEdit(); paint(true);
    }

    /* ---- 움직이기 ---- */
    function moveTo(np, extend) {
      if (extend) { if (!anchor) anchor = clone(pos); if (!same(anchor, np)) return; } else anchor = null;
      pos = np; pending = null; paint(true);
    }
    function horiz(dir, extend, word) {
      let p = clone(pos);
      if (!extend && order()) { const o = order(); return moveTo(clone(dir < 0 ? o[0] : o[1]), false); }
      if (word) { const t = textRange(p, 0, plen(p)); let i = p.off; if (dir < 0) { while (i > 0 && !WORD_RE.test(t[i - 1])) i--; while (i > 0 && WORD_RE.test(t[i - 1])) i--; } else { while (i < t.length && WORD_RE.test(t[i])) i++; while (i < t.length && !WORD_RE.test(t[i])) i++; } if (i !== p.off) return moveTo(withOff(p, i), extend); }
      if (dir < 0) { if (p.off > 0) p.off--; else if (p.para > 0) p = withPar(p, p.para - 1, plen(withPar(p, p.para - 1, 0))); }
      else if (p.off < plen(p)) p.off++; else if (p.para + 1 < pcount(p)) p = withPar(p, p.para + 1, 0);
      pref = null; moveTo(p, extend);
    }
    function vert(dir, extend) {
      let r = null; try { r = rectOf(pos); } catch (e) { return; }
      if (pref == null) pref = r.x;
      let h = null;
      try { h = J(isCell(pos) ? d.moveVerticalByPath(pos.sec, pos.pp, ps(pos), pos.off, dir, pref) : d.moveVertical(pos.sec, pos.para, pos.off, dir, pref, -1, -1, -1, -1)); } catch (e) { h = null; }
      if (!h || h.sectionIndex == null) return;
      const np = fromHit(h);
      if (extend && anchor && !same(anchor, np)) return;
      if (extend) { if (!anchor) anchor = clone(pos); } else anchor = null;
      pos = np; pending = null; paint(true);
    }
    function lineEdge(end, extend) {
      let li = null; try { li = J(isCell(pos) ? d.getLineInfoInCell(pos.sec, pos.pp, pos.path[pos.path.length - 1].controlIndex, pos.path[pos.path.length - 1].cellIndex, pos.para, pos.off) : d.getLineInfo(pos.sec, pos.para, pos.off)); } catch (e) { li = null; }
      if (!li) return; const last = li.lineIndex >= li.lineCount - 1;
      pref = null; moveTo(withOff(pos, end ? (last ? li.charEnd : Math.max(li.charStart, li.charEnd - 1)) : li.charStart), extend);
    }
    function docEdge(end, extend) {
      let p; if (isCell(pos)) p = end ? withPar(pos, pcount(pos) - 1, plen(withPar(pos, pcount(pos) - 1, 0))) : withPar(pos, 0, 0);
      else { const n = d.getParagraphCount(pos.sec); p = end ? bodyP(pos.sec, n - 1, d.getParagraphLength(pos.sec, n - 1)) : bodyP(pos.sec, 0, 0); }
      pref = null; moveTo(p, extend);
    }
    function selectAll() {
      let a, b;
      if (isCell(pos)) { const n = pcount(pos); a = withPar(pos, 0, 0); b = withPar(pos, n - 1, plen(withPar(pos, n - 1, 0))); }
      else { const n = d.getParagraphCount(pos.sec); a = bodyP(pos.sec, 0, 0); b = bodyP(pos.sec, n - 1, d.getParagraphLength(pos.sec, n - 1)); }
      anchor = a; pos = b; paint();
    }
    function selText() {
      const o = order(); if (!o) return '';
      const out = [];
      for (let k = o[0].para; k <= o[1].para; k++) { const base = withPar(o[0], k, 0); const n = plen(base); const a = k === o[0].para ? o[0].off : 0, b = k === o[1].para ? o[1].off : n; out.push(textRange(base, a, b - a)); }
      return out.join('\n');
    }

    /* ---- 마우스 ---- */
    function hitAt(ev) {
      const el2 = document.elementFromPoint(ev.clientX, ev.clientY); const w = el2 && el2.closest ? el2.closest('.hwp-page') : null;
      if (!w || !w._W) return null;
      const rc = w.getBoundingClientRect();
      const x = ((ev.clientX - rc.left) / rc.width) * w._W, y = ((ev.clientY - rc.top) / rc.height) * w._H;
      let h = null; try { h = J(d.hitTest(Number(w.dataset.i), x, y)); } catch (e) { h = null; }
      return h && h.sectionIndex != null ? fromHit(h) : null;
    }
    const wordAt = (p) => { const t = textRange(p, 0, plen(p)); let a = p.off, b = p.off; while (a > 0 && WORD_RE.test(t[a - 1])) a--; while (b < t.length && WORD_RE.test(t[b])) b++; return [a, b]; };
    pagesBox.addEventListener('mousedown', (ev) => {
      if (ev.button !== 0) return;
      const p = hitAt(ev); if (!p) return;
      ev.preventDefault();
      if (ev.detail >= 3) { anchor = withOff(p, 0); pos = withOff(p, plen(p)); }
      else if (ev.detail === 2) { const [a, b] = wordAt(p); anchor = withOff(p, a); pos = withOff(p, b); if (a === b) anchor = null; }
      else if (ev.shiftKey && anchor == null) { anchor = clone(pos); if (same(anchor, p)) pos = p; }
      else if (ev.shiftKey && anchor && same(anchor, p)) pos = p;
      else { anchor = null; pos = p; drag = true; }
      pending = null; pref = null; paint(); focusIn();
      if (drag) { anchor = clone(pos); }
    });
    g.addEventListener('mousemove', (ev) => { if (!drag) return; const p = hitAt(ev); if (p && same(anchor, p)) { pos = p; paint(); } });
    g.addEventListener('mouseup', () => { if (!drag) return; drag = false; if (anchor && eq(anchor, pos)) anchor = null; paint(); focusIn(); });
    AC.onLeave(() => { /* 창 이벤트는 drag 값만 보고 아무 것도 안 해요 */ });

    /* ---- 키보드 · 한글 입력(IME) ---- */
    input.addEventListener('compositionstart', () => { beginEdit('type'); delSel(); comp = { at: clone(pos), len: 0 }; });
    const compSet = (text) => {
      if (!comp) return;
      pos = clone(comp.at);
      if (comp.len) { isCell(pos) ? d.deleteTextInCellByPath(pos.sec, pos.pp, ps(pos), pos.off, comp.len) : d.deleteText(pos.sec, pos.para, pos.off, comp.len); }
      pos = clone(comp.at); insLine(text); comp.len = text.length; afterEdit(); paint(true);
    };
    input.addEventListener('compositionupdate', (e) => compSet(e.data || ''));
    input.addEventListener('compositionend', (e) => { compSet(e.data != null ? e.data : input.value); comp = null; input.value = ''; pending = null; });
    input.addEventListener('input', (e) => {
      if (comp) { return; }
      const t = input.value; input.value = ''; if (!t) return;
      if (e.inputType === 'insertFromPaste') return;
      typeText(t);
    });
    input.addEventListener('keydown', (e) => {
      if (comp || e.isComposing || e.keyCode === 229) return;
      const c = e.ctrlKey || e.metaKey, s = e.shiftKey; const k = e.key;
      const stop = () => { e.preventDefault(); };
      try {
        if (c && !e.altKey) {
          const lk = k.toLowerCase();
          if (lk === 'z') { stop(); return s ? redo() : undo(); }
          if (lk === 'y') { stop(); return redo(); }
          if (lk === 'a') { stop(); return selectAll(); }
          if (lk === 'b') { stop(); return flag('bold'); }
          if (lk === 'i') { stop(); return flag('italic'); }
          if (lk === 'u') { stop(); return flag('underline'); }
          if (lk === 's') { stop(); return save(); }
          if (lk === 'f') { stop(); return openFind(); }
          if (lk === 'p') { stop(); return printAll(); }
          if (lk === 'enter') { stop(); return pageBreak(); }
          if (k === 'Home') { stop(); return docEdge(false, s); }
          if (k === 'End') { stop(); return docEdge(true, s); }
          if (k === 'ArrowLeft') { stop(); return horiz(-1, s, true); }
          if (k === 'ArrowRight') { stop(); return horiz(1, s, true); }
          return; // 복사 · 잘라내기 · 붙이기는 아래 이벤트에서
        }
        if (k === 'ArrowLeft') { stop(); return horiz(-1, s); }
        if (k === 'ArrowRight') { stop(); return horiz(1, s); }
        if (k === 'ArrowUp') { stop(); return vert(-1, s); }
        if (k === 'ArrowDown') { stop(); return vert(1, s); }
        if (k === 'PageUp') { stop(); scroller.scrollTop -= scroller.clientHeight * 0.85; return; }
        if (k === 'PageDown') { stop(); scroller.scrollTop += scroller.clientHeight * 0.85; return; }
        if (k === 'Home') { stop(); return lineEdge(false, s); }
        if (k === 'End') { stop(); return lineEdge(true, s); }
        if (k === 'Backspace') { stop(); return backspace(); }
        if (k === 'Delete') { stop(); return del(); }
        if (k === 'Enter') { stop(); beginEdit('cmd'); delSel(); enter(); anchor = null; pref = null; afterEdit(true); paint(true); return; }
        if (k === 'Tab') { stop(); return typeText('\t'); }
        if (k === 'Escape') { anchor = null; pending = null; paint(); }
      } catch (er) { toast('이 동작은 지금 위치에서 할 수 없어요', 'err'); }
    });
    input.addEventListener('copy', (e) => { const t = selText(); if (!t) return; e.preventDefault(); e.clipboardData.setData('text/plain', t); try { const o = order(); if (o && !isCell(o[0])) d.copySelection(o[0].sec, o[0].para, o[0].off, o[1].para, o[1].off); else if (o) d.copySelectionInCellByPath(o[0].sec, o[0].pp, ps(o[0]), o[0].para, o[0].off, o[1].para, o[1].off); } catch (er) { /* 글만 복사돼요 */ } });
    input.addEventListener('cut', (e) => { const t = selText(); if (!t) return; e.preventDefault(); e.clipboardData.setData('text/plain', t); try { const o = order(); if (o && !isCell(o[0])) d.copySelection(o[0].sec, o[0].para, o[0].off, o[1].para, o[1].off); } catch (er) { /* 글만 */ } beginEdit('cmd'); delSel(); afterEdit(true); paint(true); });
    input.addEventListener('paste', (e) => {
      e.preventDefault(); const t = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
      try {
        if (t && d.hasInternalClipboard() && d.getClipboardText() === t) {
          beginEdit('cmd'); delSel();
          const r = J(isCell(pos) ? d.pasteInternalInCellByPath(pos.sec, pos.pp, ps(pos), pos.off) : d.pasteInternal(pos.sec, pos.para, pos.off));
          if (r && r.ok !== false) { if (r.paraIdx != null && !isCell(pos)) pos = bodyP(pos.sec, r.paraIdx, r.charOffset || 0); else if (r.charOffset != null) pos = withOff(pos, r.charOffset); anchor = null; afterEdit(true); paint(true); return; }
        }
      } catch (er) { /* 글로 붙여요 */ }
      if (t) typeText(t);
    });

    /* ---- 넣기: 표 · 그림 · 쪽 나누기 ---- */
    function pageBreak() { if (isCell(pos)) return toast('표 안에서는 쪽을 나눌 수 없어요', 'err'); beginEdit('cmd'); delSel(); const r = J(d.insertPageBreak(pos.sec, pos.para, pos.off)); if (r && r.paraIdx != null) pos = bodyP(pos.sec, r.paraIdx, r.charOffset || 0); afterEdit(true); paint(true); }
    async function insertTable() {
      if (isCell(pos)) return toast('표 안에는 표를 넣을 수 없어요. 표 밖에 커서를 두세요.', 'err');
      const r = el('input', { type: 'number', min: 1, max: 30, value: 3, class: 'input' }), c = el('input', { type: 'number', min: 1, max: 12, value: 3, class: 'input' });
      const ok = await AC.modal('표 넣기', el('div', { class: 'row', style: 'gap:10px;align-items:center' }, el('label', {}, '줄 ', r), el('label', {}, '칸 ', c)), [{ label: '취소' }, { label: '넣기', primary: true }]);
      if (ok !== '넣기') return focusIn();
      const nr = Math.min(30, Math.max(1, Number(r.value) || 3)), nc = Math.min(12, Math.max(1, Number(c.value) || 3));
      beginEdit('cmd'); delSel();
      try { d.createTable(pos.sec, pos.para, pos.off, nr, nc); } catch (e) { return toast('표를 넣지 못했어요: ' + (e.message || e), 'err'); }
      afterEdit(true); paint(true); focusIn();
    }
    function tableOp(kind) {
      if (!isCell(pos)) return toast('표 안에 커서를 두고 눌러 주세요', 'err');
      const last = pos.path[pos.path.length - 1], info2 = J(d.getCellInfoByPath(pos.sec, pos.pp, ps(pos))) || {};
      beginEdit('cmd');
      try {
        if (kind === 'rowAbove') d.insertTableRow(pos.sec, pos.pp, last.controlIndex, info2.row, false);
        else if (kind === 'rowBelow') d.insertTableRow(pos.sec, pos.pp, last.controlIndex, info2.row, true);
        else if (kind === 'colLeft') d.insertTableColumn(pos.sec, pos.pp, last.controlIndex, info2.col, false);
        else if (kind === 'colRight') d.insertTableColumn(pos.sec, pos.pp, last.controlIndex, info2.col, true);
        else if (kind === 'delRow') d.deleteTableRow(pos.sec, pos.pp, last.controlIndex, info2.row);
        else if (kind === 'delCol') d.deleteTableColumn(pos.sec, pos.pp, last.controlIndex, info2.col);
        else if (kind === 'delTable') { d.deleteTableControl(pos.sec, pos.pp, last.controlIndex); pos = bodyP(pos.sec, Math.max(0, pos.pp - 1), 0); }
      } catch (e) { return toast('표를 고치지 못했어요: ' + (e.message || e), 'err'); }
      if (kind !== 'delTable') pos = withOff(withPar(pos, 0, 0), 0);
      anchor = null; afterEdit(true); paint(true); focusIn();
    }
    const pickImage = () => { const fi = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/bmp' }); fi.onchange = async () => {
      const file = fi.files[0]; if (!file) return;
      try {
        const buf = new Uint8Array(await file.arrayBuffer()); const url = URL.createObjectURL(file);
        const dim = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res([im.naturalWidth, im.naturalHeight]); im.onerror = () => rej(new Error('그림을 읽지 못했어요')); im.src = url; });
        URL.revokeObjectURL(url);
        const maxW = 560, sc = Math.min(1, maxW / dim[0]), wpx = dim[0] * sc, hpx = dim[1] * sc;
        const ex = /png/.test(file.type) ? 'png' : /jpe?g/.test(file.type) ? 'jpg' : /gif/.test(file.type) ? 'gif' : 'bmp';
        beginEdit('cmd'); delSel();
        d.insertPicture(pos.sec, isCell(pos) ? pos.pp : pos.para, pos.off, isCell(pos) ? ps(pos) : '', buf, Math.round(wpx * 75), Math.round(hpx * 75), dim[0], dim[1], ex, file.name);
        afterEdit(true); paint(true);
      } catch (e) { toast('그림을 넣지 못했어요: ' + (e.message || e), 'err'); }
      focusIn();
    }; fi.click(); };

    /* ---- 저장 · 받기 · 인쇄 ---- */
    const serialize = () => (ext === 'hwp' ? d.exportHwp() : d.exportHwpx());
    async function save() {
      try {
        const rep = ext === 'hwp' ? d.exportHwpWithReport() : d.exportHwpxWithReport();
        const loss = rep.contentLoss ? J(rep.contentLoss()) : null;
        const bytes = rep.takeBytes ? rep.takeBytes() : serialize();
        if (loss && ((Array.isArray(loss) && loss.length) || (loss && loss.lost && loss.lost.length))) toast('일부 서식은 저장 때 바뀔 수 있어요. 한글에서 한 번 확인해 주세요.', 'err');
        if (isNew && !f.id) {
          const ids = await AC.fileStore.upload([new File([bytes], f.name, { type: MIME[ext] })], f.folder || await AC.fileStore.ensureFolder('한글 · 워드 문서'));
          if (!ids[0]) return; f.id = ids[0]; isNew = false; history.replaceState(null, '', location.pathname + location.search + '#/hwp/' + f.id); toast('저장했어요', 'ok');
        } else { await AC.fileStore.replace(f, bytes, MIME[ext]); toast('저장했어요', 'ok'); }
        setDirty(false);
      } catch (e) { toast('저장하지 못했어요: ' + (e.message || e), 'err'); }
    }
    const base = f.name.replace(/\.(hwpx?|HWPX?)$/, '');
    const getAs = (as) => { try { return as === 'hwp' ? d.exportHwp() : d.exportHwpx(); } catch (e) { toast('내보내지 못했어요: ' + (e.message || e), 'err'); return null; } };
    const printAll = () => {
      const w = g.open('', '_blank'); if (!w) return toast('팝업을 허용해 주세요', 'err');
      const n = d.pageCount(); let h = '';
      for (let i = 0; i < n; i++) { const svg = svgFit(d.renderPageSvg(i)); h += `<div class="pg">${svg}</div>`; }
      w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${AC.esc(base)}</title><style>@page{size:A4;margin:0}body{margin:0}.pg{width:210mm;height:297mm;page-break-after:always;overflow:hidden}.pg svg{width:100%;height:100%;display:block}</style></head><body>${h}</body></html>`);
      w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 400);
    };

    /* ---- 찾기 · 바꾸기 ---- */
    const findIn = el('input', { type: 'text', class: 'hwp-fi', placeholder: '찾을 글' }), repIn = el('input', { type: 'text', class: 'hwp-fi', placeholder: '바꿀 글' });
    const find = el('div', { class: 'hwp-find', hidden: true });
    function openFind() { find.hidden = false; findIn.focus(); findIn.select(); }
    function findNext(fwd) {
      const q = findIn.value; if (!q) return;
      const o = order(); const from = o ? (fwd ? o[1] : o[0]) : pos;
      let r = null; try { r = J(d.searchText(q, from.sec, isCell(from) ? from.pp : from.para, isCell(from) ? 0 : from.off, fwd, false, true)); } catch (e) { r = null; }
      if (!r || !r.found) { try { const n = d.getParagraphCount(0); r = J(fwd ? d.searchText(q, 0, 0, 0, true, false, true) : d.searchText(q, 0, n - 1, d.getParagraphLength(0, n - 1), false, false, true)); } catch (e) { r = null; } }
      if (!r || !r.found) return toast('찾는 글이 없어요', 'err');
      const cc = r.cellContext; let a;
      if (cc) a = { sec: r.sec, pp: cc.parentPara, path: [{ controlIndex: cc.ctrlIdx, cellIndex: cc.cellIdx, cellParaIndex: cc.cellPara }], para: cc.cellPara, off: r.charOffset };
      else a = bodyP(r.sec, r.para, r.charOffset);
      anchor = a; pos = withOff(a, a.off + r.length); pref = null; paint(true);
    }
    function replaceOne() { const o = order(); if (o && selText() === findIn.value) { beginEdit('cmd'); delSel(); insLine(repIn.value); afterEdit(true); } findNext(true); }
    function replaceAll() {
      if (!findIn.value) return; beginEdit('cmd');
      let n = 0; try { const r = J(d.replaceAll(findIn.value, repIn.value, false)); n = r ? (r.count != null ? r.count : r.replaced != null ? r.replaced : 0) : 0; } catch (e) { return toast('바꾸지 못했어요: ' + (e.message || e), 'err'); }
      toast(n ? `${n}곳을 바꿨어요` : '바꿀 글을 찾지 못했어요', n ? 'ok' : 'err');
      if (n) { anchor = null; afterEdit(true); paint(); } else { undoS.pop(); }
    }
    findIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findNext(!e.shiftKey); } if (e.key === 'Escape') { find.hidden = true; focusIn(); } });
    repIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); replaceOne(); } if (e.key === 'Escape') { find.hidden = true; focusIn(); } });
    mount(find, findIn, repIn,
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => findNext(false) }, '이전'), el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => findNext(true) }, '다음'),
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: replaceOne }, '바꾸기'), el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: replaceAll }, '모두 바꾸기'),
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { find.hidden = true; focusIn(); } }, '닫기'));

    /* ---- 도구 막대 ---- */
    const nofocus = (e) => e.preventDefault();
    const tbtn = (label, title, fn, cls) => el('button', { type: 'button', class: 'btn btn-ghost btn-xs hwp-tb' + (cls ? ' ' + cls : ''), title, onmousedown: nofocus, onclick: () => { try { fn(); } catch (e) { toast('이 동작은 지금 위치에서 할 수 없어요', 'err'); } focusIn(); } }, label);
    const fontSel = el('select', { class: 'hwp-sel', title: '글꼴', onchange: () => { const id = d.findOrCreateFontId(fontSel.value); if (id >= 0) applyChar({ fontId: id }); focusIn(); } }, FONTS.map((n) => el('option', { value: n }, n)));
    const sizeSel = el('select', { class: 'hwp-sel sm', title: '글자 크기(pt)', onchange: () => { applyChar({ fontSize: Math.round(Number(sizeSel.value) * 100) }); focusIn(); } }, SIZES.map((n) => el('option', { value: n }, String(n))));
    const lsSel = el('select', { class: 'hwp-sel sm', title: '줄 간격(%)', onchange: () => { applyPara({ lineSpacing: Number(lsSel.value) }); focusIn(); } }, [100, 115, 130, 150, 160, 180, 200, 250, 300].map((n) => el('option', { value: n }, n + '%')));
    const colorIn = el('input', { type: 'color', class: 'hwp-color', value: '#000000', title: '글자 색', onchange: () => { applyChar({ textColor: colorIn.value }); focusIn(); } });
    const shadeIn = el('input', { type: 'color', class: 'hwp-color', value: '#ffff00', title: '형광펜(글자 배경)', onchange: () => { applyChar({ shadeColor: shadeIn.value }); focusIn(); } });
    const btns = {};
    const fl = (key, label, title, cls) => { btns[key] = tbtn(label, title, () => flag(key), cls); return btns[key]; };
    const al = (v, label, title) => { btns['al' + v] = tbtn(label, title, () => applyPara({ alignment: v })); return btns['al' + v]; };
    const tblBtns = ['rowAbove', 'rowBelow', 'colLeft', 'colRight', 'delRow', 'delCol'].map((k) => tbtn({ rowAbove: '위에 줄', rowBelow: '아래 줄', colLeft: '왼쪽 칸', colRight: '오른쪽 칸', delRow: '줄 지움', delCol: '칸 지움' }[k], { rowAbove: '현재 줄 위에 줄 넣기', rowBelow: '현재 줄 아래에 줄 넣기', colLeft: '현재 칸 왼쪽에 칸 넣기', colRight: '현재 칸 오른쪽에 칸 넣기', delRow: '현재 줄 지우기', delCol: '현재 칸 지우기' }[k], () => tableOp(k)));
    const tblDel = tbtn('표 지움', '이 표 전체 지우기', () => tableOp('delTable'), 'del');
    const tblGrp = el('div', { class: 'hwp-grp', hidden: true }, el('span', { class: 'hwp-gl' }, '표'), tblBtns, tblDel);
    const undoBtn = tbtn('되돌리기', '되돌리기 (Ctrl+Z)', undo), redoBtn = tbtn('다시', '다시 하기 (Ctrl+Y)', redo);
    function syncTools() {
      try {
        const o = order(); const c = Object.assign(charAt(o ? o[0] : pos), pending || {});
        if (c.fontFamily && FONTS.indexOf(c.fontFamily) < 0) { if (![...fontSel.options].some((x) => x.value === c.fontFamily)) fontSel.appendChild(el('option', { value: c.fontFamily }, c.fontFamily)); }
        if (c.fontFamily) fontSel.value = c.fontFamily;
        const pt = Math.round((c.fontSize || 1000)) / 100; if (![...sizeSel.options].some((x) => Number(x.value) === pt)) sizeSel.appendChild(el('option', { value: pt }, String(pt))); sizeSel.value = String(pt);
        ['bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript'].forEach((k) => { if (btns[k]) btns[k].classList.toggle('on', !!c[k]); });
        if (c.textColor) colorIn.value = c.textColor.length === 7 ? c.textColor : '#000000';
        const p = paraAt(pos); ['left', 'center', 'right', 'justify'].forEach((v) => btns['al' + v] && btns['al' + v].classList.toggle('on', p.alignment === v));
        if (p.lineSpacing) { const ls = Math.round(p.lineSpacing); if (![...lsSel.options].some((x) => Number(x.value) === ls)) lsSel.appendChild(el('option', { value: ls }, ls + '%')); lsSel.value = String(ls); }
      } catch (e) { /* 도구 모양만 못 바꿔요 */ }
      tblGrp.hidden = !isCell(pos);
      undoBtn.disabled = !undoS.length; redoBtn.disabled = !redoS.length;
    }

    const zoomBtn = (label, dz) => el('button', { type: 'button', class: 'btn btn-ghost btn-xs', onclick: () => { zoom = Math.min(2, Math.max(0.5, Math.round((zoom + dz) * 10) / 10)); localStorage.setItem('palacademy:hwpzoom', zoom); pagesBox.style.setProperty('--z', zoom); zl.textContent = Math.round(zoom * 100) + '%'; setTimeout(() => paint(), 50); } }, label);
    const zl = el('span', { class: 'faint' }, Math.round(zoom * 100) + '%');
    const back = f.folder ? '#/folders/' + f.folder : '#/library/docs';
    scroller = el('div', { class: 'hwp-scroll' }, pagesBox);
    scroller.addEventListener('scroll', () => { if (caretEl) { const cr = caretEl.getBoundingClientRect(); input.style.left = Math.max(0, cr.left) + 'px'; input.style.top = Math.max(0, cr.top) + 'px'; } });

    mount(main, AC.head('한글 문서', f.name, info, el('a', { class: 'btn btn-ghost btn-sm', href: back, onclick: async (e) => { if (dirty && !(await confirmBox('나가기', '저장하지 않은 변경이 있어요. 그래도 나갈까요?', '나가기', true))) e.preventDefault(); } }, '목록')),
      el('div', { class: 'hwp-ribbon' },
        el('div', { class: 'hwp-row' },
          undoBtn, redoBtn, el('span', { class: 'hwp-sep' }), fontSel, sizeSel,
          fl('bold', '가', '굵게 (Ctrl+B)', 'b'), fl('italic', '가', '기울임 (Ctrl+I)', 'i'), fl('underline', '가', '밑줄 (Ctrl+U)', 'u'), fl('strikethrough', '가', '취소선', 's'),
          fl('superscript', '가¹', '위 첨자'), fl('subscript', '가₁', '아래 첨자'),
          el('label', { class: 'hwp-cl', title: '글자 색' }, 'A', colorIn), el('label', { class: 'hwp-cl hl', title: '형광펜' }, '▮', shadeIn),
          tbtn('형광펜 없음', '형광펜 지우기', () => applyChar({ shadeColor: '#ffffff' })),
          el('span', { class: 'hwp-sep' }), al('left', '왼쪽', '왼쪽 맞춤'), al('center', '가운데', '가운데 맞춤'), al('right', '오른쪽', '오른쪽 맞춤'), al('justify', '양쪽', '양쪽 맞춤'), lsSel,
          tbtn('들여쓰기', '문단 왼쪽 여백 늘리기', () => applyPara({ marginLeft: Math.round((paraAt(pos).marginLeftRaw || 0) + 1000) })), tbtn('내어쓰기', '문단 왼쪽 여백 줄이기', () => applyPara({ marginLeft: Math.max(0, Math.round((paraAt(pos).marginLeftRaw || 0) - 1000)) }))),
        el('div', { class: 'hwp-row' },
          tbtn('표 넣기', '표 넣기', insertTable), tbtn('그림 넣기', '그림 넣기', pickImage), tbtn('쪽 나누기', '쪽 나누기 (Ctrl+Enter)', pageBreak),
          el('span', { class: 'hwp-sep' }), tbtn('찾기·바꾸기', '찾기 · 바꾸기 (Ctrl+F)', openFind), tblGrp,
          el('span', { class: 'grow' }), zoomBtn('−', -0.1), zl, zoomBtn('+', 0.1), el('span', { class: 'hwp-sep' }), stat,
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: printAll }, '인쇄'),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: '내 컴퓨터로 받기', onclick: () => { const b = getAs('hwp'); if (b) AC.download(base + '.hwp', new Blob([b], { type: MIME.hwp })); } }, 'HWP 받기'),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { const b = getAs('hwpx'); if (b) AC.download(base + '.hwpx', new Blob([b], { type: MIME.hwpx })); } }, 'HWPX 받기'),
          el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: save }, '저장'),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm del', title: '이 문서 파일을 지워요', onclick: async () => { if (!f.id) { if (await confirmBox('버리기', '저장하지 않은 새 문서를 버릴까요?', '버리기', true)) { dirty = false; AC.go(back); } return; } if (await AC.fileStore.remove(f)) { dirty = false; AC.go(back); } } }, '삭제'))),
      find,
      el('div', { class: 'hwp-wrap' }, scroller, input),
      el('p', { class: 'faint fd-foot' }, '쪽을 눌러 커서를 놓고 바로 쓰세요. 드래그로 범위를 잡고, 글꼴 · 크기 · 색 · 맞춤을 바꿀 수 있어요. Ctrl+Z 되돌리기 · Ctrl+S 저장. 이 화면은 한글 문서를 이 브라우저 안에서 직접 읽고 고치며 외부로 보내지 않아요. 글꼴이 없는 컴퓨터에서는 줄 바꿈이 조금 다르게 보일 수 있어요.'));
    draw(); setTimeout(() => { paint(); focusIn(); }, 100);
    if (isNew) save();
  }

  AC.route('hwp', async (main, [fid]) => {
    const qs = new URLSearchParams(location.hash.split('?')[1] || '');
    const bar = el('p', { class: 'muted' }, '한글 엔진을 불러오는 중…');
    mount(main, AC.head('한글 문서', fid === 'new' ? '새 한글 문서' : '불러오는 중'), el('div', { class: 'card empty' }, bar));
    let alive = true; AC.onLeave(() => { alive = false; });
    try {
      if (fid === 'new') {
        const mod = await engine((p) => { bar.textContent = `한글 엔진을 불러오는 중… ${Math.round(p * 100)}%`; }); if (!alive) return;
        const nm = '새 한글 문서.hwpx';
        const f = { name: nm, folder: qs.get('f') || '' };
        return editor(main, f, mod, new Uint8Array(0), true);
      }
      const raw = await db().get(P('files/' + fid));
      if (!raw || raw.link || !AC.fileStore.isHwp(raw)) return mount(main, el('div', { class: 'card empty' }, '없는 한글 파일이에요. ', el('a', { href: '#/folders' }, '폴더로 가기')));
      const f = Object.assign({ id: fid }, raw);
      const [mod, blob] = await Promise.all([engine((p) => { bar.textContent = `한글 엔진을 불러오는 중… ${Math.round(p * 100)}%`; }), AC.fileStore.blobOf(f)]);
      if (!alive) return;
      return editor(main, f, mod, new Uint8Array(await blob.arrayBuffer()), false);
    } catch (e) {
      mount(main, AC.head('한글 문서', '열지 못했어요'), el('div', { class: 'card empty' }, el('b', {}, '한글 파일을 열지 못했어요'), el('p', { class: 'muted' }, String((e && e.message) || e)), el('p', { class: 'faint' }, '암호가 걸렸거나 손상된 파일일 수 있어요. 한글에서 암호를 풀고 다시 저장해 올려 보세요.')));
    }
  });
})(window);

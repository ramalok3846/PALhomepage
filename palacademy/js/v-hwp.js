/* PAL 아카데미 — 한글(HWP · HWPX) 문서 보기 · 고치기
 * 엔진: rhwp(WASM, MIT) — palacademy/vendor/rhwp 에 내장(외부 서버 · API 없이 이 브라우저 안에서만 처리해요).
 * 쓰는 법: 쪽에서 고칠 글(문단)을 누르면 아래 편집 칸이 열려요 → 글 고치기 · 굵게 · 기울임 · 밑줄 · 크기 · 정렬 · 문단 넣기/지우기 · 모두 바꾸기 → 저장 · HWP/HWPX 받기 · 인쇄.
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
  const okOf = (s) => { const r = J(s); return !r || r.ok !== false; };
  const keyOf = (t) => (t.cell ? `c${t.sec}|${t.pp}|${t.path}` : `b${t.sec}|${t.para}`);
  const withPara = (pathStr, k) => { const a = J(pathStr) || []; if (a.length) a[a.length - 1].cellParaIndex += k; return JSON.stringify(a); };

  /* ---------- 편집 화면 ---------- */
  async function editor(main, f, mod, bytes, isNew) {
    const ext = isNew ? 'hwpx' : AC.fileStore.ext(f.name) === 'hwp' ? 'hwp' : 'hwpx';
    let d = isNew ? mod.HwpDocument.createEmpty() : new mod.HwpDocument(bytes);
    if (isNew) d.createBlankDocument();
    let dirty = !!isNew, zoom = Number(localStorage.getItem('palacademy:hwpzoom')) || 1, sel = null, alive = true;
    const hist = [];
    const serialize = () => (ext === 'hwp' ? d.exportHwp() : d.exportHwpx());
    const snap = () => { try { const b = serialize(); if (b.length < 12e6) { hist.push(b); if (hist.length > 8) hist.shift(); } } catch (e) { /* 되돌리기 기록만 못 남겨요 */ } undoBtn.disabled = !hist.length; };
    const setDirty = (v) => { dirty = v; stat.textContent = dirty ? '저장 안 됨' : '저장됨'; stat.className = 'hwp-stat' + (dirty ? ' dirty' : ''); };
    const prevUnload = g.onbeforeunload; g.onbeforeunload = () => (dirty ? '저장하지 않은 변경이 있어요.' : undefined);
    AC.onLeave(() => { alive = false; g.onbeforeunload = prevUnload; try { d.free(); } catch (e) { /* 이미 해제 */ } });

    const pagesBox = el('div', { class: 'hwp-pages' });
    const dock = el('div', { class: 'hwp-dock', hidden: true });
    const stat = el('span', { class: 'hwp-stat' }, '저장됨');
    const undoBtn = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', disabled: true, onclick: () => undo() }, '되돌리기');
    let io = null;

    /* 문단 읽기 · 쓰기 */
    const lenOf = (t) => (t.cell ? d.getCellParagraphLengthByPath(t.sec, t.pp, t.path) : d.getParagraphLength(t.sec, t.para));
    const textOf = (t) => { const n = lenOf(t); return n ? (t.cell ? d.getTextInCellByPath(t.sec, t.pp, t.path, 0, n) : d.getTextRange(t.sec, t.para, 0, n)) : ''; };
    const setText = (t, v) => {
      const n = lenOf(t); const lines = String(v).split(/\r?\n/);
      const put = (tt, len, s) => (tt.cell ? d.replaceTextAtCellCaretByPath(tt.sec, tt.pp, tt.path, 0, len, s) : d.replaceText(tt.sec, tt.para, 0, len, s));
      put(t, n, lines[0]);
      let cur = lines[0].length, prev = t;
      for (let i = 1; i < lines.length; i++) {
        const nx = t.cell ? Object.assign({}, t, { path: withPara(t.path, i) }) : Object.assign({}, t, { para: t.para + i });
        if (t.cell) d.splitParagraphInCellByPath(t.sec, t.pp, prev.path, cur); else d.splitParagraph(t.sec, prev.para, cur);
        if (lines[i]) (nx.cell ? d.insertTextInCellByPath(nx.sec, nx.pp, nx.path, 0, lines[i]) : d.insertText(nx.sec, nx.para, 0, lines[i]));
        cur = lines[i].length; prev = nx;
      }
    };
    const charProps = (t) => J(t.cell ? d.getCellCharPropertiesAtByPath(t.sec, t.pp, t.path, 0) : d.getCharPropertiesAt(t.sec, t.para, 0)) || {};
    const applyChar = (t, props) => { const n = lenOf(t); if (!n) return false; const js = JSON.stringify(props); return okOf(t.cell ? d.applyCharFormatInCellByPath(t.sec, t.pp, t.path, 0, n, js) : d.applyCharFormat(t.sec, t.para, 0, n, js)); };
    const applyPara = (t, props) => { const js = JSON.stringify(props); return okOf(t.cell ? d.applyParaFormatInCellByPath(t.sec, t.pp, t.path, js) : d.applyParaFormat(t.sec, t.para, js)); };

    /* 쪽 그리기 */
    function overlay(page, wrap, W, H) {
      const L = J(d.getPageTextLayout(page)); if (!L || !L.runs) return;
      const seen = new Set();
      L.runs.forEach((r) => {
        const t = r.cellPath ? { cell: true, sec: r.secIdx, pp: r.parentParaIdx, path: JSON.stringify(r.cellPath) } : { cell: false, sec: r.secIdx, para: r.paraIdx };
        const k = keyOf(t); const w = Math.max(r.w, 18);
        const b = el('div', { class: 'hwp-run', 'data-k': k, style: `left:${(r.x / W) * 100}%;top:${(r.y / H) * 100}%;width:${(w / W) * 100}%;height:${(Math.max(r.h, 12) / H) * 100}%`, title: r.text ? '눌러서 고치기' : '빈 칸 — 눌러서 쓰기', onclick: () => select(t) });
        wrap.appendChild(b); seen.add(k);
      });
      if (sel) wrap.querySelectorAll('.hwp-run').forEach((n) => n.classList.toggle('on', n.getAttribute('data-k') === keyOf(sel)));
    }
    function renderPage(i, wrap) {
      if (wrap._done) return; wrap._done = true;
      let svg = ''; try { svg = d.renderPageSvg(i); } catch (e) { wrap.textContent = '이 쪽을 그리지 못했어요: ' + (e.message || e); return; }
      const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) || [0, 794, 1123];
      wrap.innerHTML = svgFit(svg); wrap.style.aspectRatio = m[1] + ' / ' + m[2];
      overlay(i, wrap, Number(m[1]), Number(m[2]));
    }
    function draw() {
      if (io) io.disconnect();
      const n = d.pageCount();
      const top = pagesBox.parentElement ? pagesBox.parentElement.scrollTop : 0;
      mount(pagesBox, Array.from({ length: n }, (_, i) => el('div', { class: 'hwp-pagewrap' }, el('div', { class: 'hwp-page', 'data-i': i, style: 'aspect-ratio:210/297' }), el('div', { class: 'hwp-pn' }, `${i + 1} / ${n}`))));
      pagesBox.style.setProperty('--z', zoom);
      io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) renderPage(Number(e.target.dataset.i), e.target); }), { rootMargin: '600px 0px' });
      pagesBox.querySelectorAll('.hwp-page').forEach((p) => io.observe(p));
      if (pagesBox.parentElement) pagesBox.parentElement.scrollTop = top;
      info.textContent = `${n}쪽 · ${ext.toUpperCase()}`;
    }

    /* 문단 고르기 → 편집 칸 */
    function select(t) {
      sel = t; pagesBox.querySelectorAll('.hwp-run').forEach((n) => n.classList.toggle('on', n.getAttribute('data-k') === keyOf(t)));
      let cur; try { cur = textOf(t); } catch (e) { return toast('이 부분은 아직 고칠 수 없어요', 'err'); }
      const ta = el('textarea', { rows: 3, class: 'hwp-ta', placeholder: '여기에 글을 쓰거나 고치세요. 줄을 바꾸면 새 문단이 돼요.' }); ta.value = cur;
      const props = charProps(t);
      const tog = (label, key, title) => el('button', { type: 'button', class: 'btn btn-ghost btn-xs' + (props[key] ? ' on' : ''), title, onclick: () => change(() => applyChar(t, { [key]: !props[key] }), true) }, label);
      const al = (label, v) => el('button', { type: 'button', class: 'btn btn-ghost btn-xs', onclick: () => change(() => applyPara(t, { alignment: v }), true) }, label);
      const apply = () => change(() => { if (ta.value === cur) return false; setText(t, ta.value); return true; }, false);
      mount(dock, el('div', { class: 'hwp-dock-in' },
        el('div', { class: 'hwp-dock-h' }, el('b', {}, t.cell ? '표 안 글 고치기' : '문단 고치기'), el('span', { class: 'faint' }, '고친 뒤 [적용]을 누르세요 (Ctrl+Enter)'), el('span', { class: 'grow' }),
          el('button', { type: 'button', class: 'btn btn-ghost btn-xs', onclick: () => { dock.hidden = true; sel = null; pagesBox.querySelectorAll('.hwp-run.on').forEach((n) => n.classList.remove('on')); } }, '닫기')),
        ta,
        el('div', { class: 'hwp-dock-b' },
          tog('굵게', 'bold', '문단 전체 굵게'), tog('기울임', 'italic', '문단 전체 기울임'), tog('밑줄', 'underline', '문단 전체 밑줄'),
          el('button', { type: 'button', class: 'btn btn-ghost btn-xs', title: '글자 크기 1pt 줄이기', onclick: () => change(() => applyChar(t, { fontSize: Math.max(600, Math.round((props.fontSize || 1000) - 100)) }), true) }, '가−'),
          el('span', { class: 'faint' }, Math.round((props.fontSize || 1000) / 100) + 'pt'),
          el('button', { type: 'button', class: 'btn btn-ghost btn-xs', title: '글자 크기 1pt 키우기', onclick: () => change(() => applyChar(t, { fontSize: Math.min(7200, Math.round((props.fontSize || 1000) + 100)) }), true) }, '가+'),
          al('왼쪽', 'left'), al('가운데', 'center'), al('오른쪽', 'right'), al('양쪽', 'justify'),
          el('span', { class: 'grow' }),
          t.cell ? null : el('button', { type: 'button', class: 'btn btn-ghost btn-xs', onclick: () => change(() => { d.splitParagraph(t.sec, t.para, lenOf(t)); sel = Object.assign({}, t, { para: t.para + 1 }); return true; }, true) }, '아래에 문단 넣기'),
          t.cell ? null : el('button', { type: 'button', class: 'btn btn-ghost btn-xs', onclick: () => change(() => { d.splitParagraph(t.sec, t.para, 0); sel = Object.assign({}, t, { para: t.para }); return true; }, true) }, '위에 문단 넣기'),
          el('button', { type: 'button', class: 'btn btn-ghost btn-xs del', onclick: () => change(() => { if (t.cell) setText(t, ''); else if (d.getParagraphCount(t.sec) > 1) d.deleteParagraph(t.sec, t.para); else setText(t, ''); sel = null; return true; }, false, true) }, '문단 지우기'),
          el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: apply }, '적용'))));
      ta.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); apply(); } });
      dock.hidden = false; setTimeout(() => ta.focus(), 0);
    }
    /** 고치는 동작 한 번: 되돌리기 기록 → 실행 → 다시 그리기 */
    function change(fn, keepOpen, closeAfter) {
      snap();
      let changed = false;
      try { changed = fn() !== false; } catch (e) { hist.pop(); undoBtn.disabled = !hist.length; return toast('고치지 못했어요: ' + (e.message || e), 'err'); }
      if (!changed) { hist.pop(); undoBtn.disabled = !hist.length; if (!keepOpen) dock.hidden = true; return; }
      setDirty(true); draw();
      if (sel && keepOpen) select(sel); else { dock.hidden = true; sel = null; }
      if (closeAfter) { dock.hidden = true; sel = null; }
    }
    function undo() {
      const b = hist.pop(); undoBtn.disabled = !hist.length; if (!b) return;
      try { d.free(); } catch (e) { /* 이미 해제 */ }
      d = new mod.HwpDocument(b); setDirty(true); sel = null; dock.hidden = true; draw();
    }

    /* 저장 · 받기 · 인쇄 */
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

    /* 찾아 바꾸기 */
    const findIn = el('input', { type: 'text', class: 'hwp-fi', placeholder: '찾을 글' }), repIn = el('input', { type: 'text', class: 'hwp-fi', placeholder: '바꿀 글' });
    const find = el('div', { class: 'hwp-find', hidden: true }, findIn, repIn,
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
        if (!findIn.value) return;
        try { const r = J(d.searchText(findIn.value, 0, 0, 0, true, false, true)); toast(r && (r.found || r.ok) ? '문서에 있어요' : '찾는 글이 없어요', r && (r.found || r.ok) ? 'ok' : 'err'); } catch (e) { toast('찾지 못했어요: ' + (e.message || e), 'err'); }
      } }, '있는지 보기'),
      el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => {
        if (!findIn.value) return;
        change(() => { const r = J(d.replaceAll(findIn.value, repIn.value, false)); const n = r ? (r.count != null ? r.count : r.replaced != null ? r.replaced : 0) : 0; toast(n ? `${n}곳을 바꿨어요` : '바꿀 글을 찾지 못했어요', n ? 'ok' : 'err'); return n > 0; }, false);
      } }, '모두 바꾸기'));
    const info = el('span', { class: 'faint' });
    const zoomBtn = (label, dz) => el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { zoom = Math.min(2, Math.max(0.5, Math.round((zoom + dz) * 10) / 10)); localStorage.setItem('palacademy:hwpzoom', zoom); pagesBox.style.setProperty('--z', zoom); zl.textContent = Math.round(zoom * 100) + '%'; } }, label);
    const zl = el('span', { class: 'faint' }, Math.round(zoom * 100) + '%');
    const back = f.folder ? '#/folders/' + f.folder : '#/library/docs';

    mount(main, AC.head('한글 문서', f.name, info, el('a', { class: 'btn btn-ghost btn-sm', href: back, onclick: async (e) => { if (dirty && !(await confirmBox('나가기', '저장하지 않은 변경이 있어요. 그래도 나갈까요?', '나가기', true))) e.preventDefault(); } }, '목록')),
      el('div', { class: 'hwp-bar' }, undoBtn,
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { find.hidden = !find.hidden; if (!find.hidden) findIn.focus(); } }, '찾아 바꾸기'),
        zoomBtn('−', -0.1), zl, zoomBtn('+', 0.1), el('span', { class: 'grow' }), stat,
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: printAll }, '인쇄'),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: '내 컴퓨터로 받기', onclick: () => { const b = getAs('hwp'); if (b) AC.download(base + '.hwp', new Blob([b], { type: MIME.hwp })); } }, 'HWP 받기'),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { const b = getAs('hwpx'); if (b) AC.download(base + '.hwpx', new Blob([b], { type: MIME.hwpx })); } }, 'HWPX 받기'),
        el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: save }, '저장')),
      find,
      el('div', { class: 'hwp-wrap' }, el('div', { class: 'hwp-scroll' }, pagesBox), dock),
      el('p', { class: 'faint fd-foot' }, '글을 누르면 아래에서 고칠 수 있어요. 표 안의 글도 같아요. 이 화면은 한글 문서를 이 브라우저 안에서 직접 읽고 고치며 외부로 보내지 않아요. 글꼴이 없는 컴퓨터에서는 줄 바꿈이 조금 다르게 보일 수 있어요.'));
    draw();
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

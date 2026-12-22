/* PAL Edu Book — AI 없이 글자 읽기 (OCR · Tesseract.js, 브라우저 안에서 · 무료 · AI 사용 횟수 안 씀)
 *  읽은 글을 규칙으로 나눠요: 단어장(단어 – 뜻 줄) · 번호 붙은 문제(보기 ①~⑤) · 지문/대본 · 답지(번호 정답)
 *  나눈 결과는 저장 전에 보고 고칠 수 있어요. 수식 · 표 · 그림은 잘 못 읽어요 (그럴 땐 AI 정리). */
(function (g) {
  'use strict';
  const PEB = g.PEB, { el, mount, toast, modal, arr } = PEB;
  const V = '/paledubook/vendor/tesseract/';

  /* ---------- 도구 불러오기 (처음 한 번 약 8MB) ---------- */
  let wp = null, onLog = null;
  const load = () => new Promise((res, rej) => { if (g.Tesseract) return res(); const s = document.createElement('script'); s.src = V + 'tesseract.min.js'; s.onload = res; s.onerror = () => rej(new Error('글자 읽기 도구를 불러오지 못했어요')); document.head.appendChild(s); });
  function worker() {
    if (!wp) wp = (async () => { await load(); return g.Tesseract.createWorker(['kor', 'eng'], 1, { workerPath: V + 'worker.min.js', corePath: V, langPath: V + 'lang', gzip: true, logger: (m) => onLog && onLog(m) }); })();
    wp.catch(() => { wp = null; });
    return wp;
  }
  async function stop() { if (!wp) return; const p = wp; wp = null; try { (await p).terminate(); } catch (e) {} }
  /* ---------- 읽기 전 그림 손보기 (그림자 펴기 · 작은 글자 키우기) ---------- */
  const toCanvas = (src) => new Promise((res, rej) => {
    if (src && src.getContext) return res(src);
    const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); res(c); };
    im.onerror = () => rej(new Error('그림을 읽지 못했어요')); im.src = src;
  });
  /** 쪽 그림 → 읽기 좋은 회색 그림. ① 너무 작으면 키워요(가로 약 1800px 까지, 최대 3배) · 너무 크면 줄여요(3000px 넘으면)
   *  ② 칸(약 24px)마다 밝은 쪽 90% 값으로 종이 밝기 지도를 만들고 부드럽게 한 뒤 나눠서 그림자 · 누런 종이를 없애요 ③ 글자(어두운 쪽)를 진하게 */
  function prep(src) {
    const w0 = src.width, h0 = src.height; let k = 1;
    if (w0 < 1600) k = Math.min(3, 1800 / w0); else if (w0 > 3000) k = 2600 / w0;
    const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high'; cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(src, 0, 0, w, h);
    const im = cx.getImageData(0, 0, w, h), d = im.data, g = new Uint8ClampedArray(w * h);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    const C = 24, gw = Math.ceil(w / C), gh = Math.ceil(h / C), bg = new Float32Array(gw * gh), hist = new Uint32Array(256);
    for (let by = 0; by < gh; by++) for (let bx = 0; bx < gw; bx++) {
      hist.fill(0); let n = 0; const y1 = Math.min(h, (by + 1) * C), x1 = Math.min(w, (bx + 1) * C);
      for (let y = by * C; y < y1; y++) for (let x = bx * C; x < x1; x++) { hist[g[y * w + x]]++; n++; }
      let acc = 0, t = Math.floor(n * 0.9), v = 255; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > t) { v = i; break; } }
      bg[by * gw + bx] = v;
    }
    const sm = new Float32Array(gw * gh); // 3×3 평균 두 번으로 부드럽게
    let a = bg; for (let r = 0; r < 2; r++) { for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) { s += a[yy * gw + xx]; c++; } } sm[y * gw + x] = s / c; } a = Float32Array.from(sm); }
    const out = cx.createImageData(w, h), o = out.data;
    for (let y = 0; y < h; y++) {
      const fy = Math.min(gh - 1, Math.max(0, y / C - 0.5)), y0 = Math.floor(fy), y1b = Math.min(gh - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < w; x++) {
        const fx = Math.min(gw - 1, Math.max(0, x / C - 0.5)), x0 = Math.floor(fx), x1b = Math.min(gw - 1, x0 + 1), tx = fx - x0;
        const b = (a[y0 * gw + x0] * (1 - tx) + a[y0 * gw + x1b] * tx) * (1 - ty) + (a[y1b * gw + x0] * (1 - tx) + a[y1b * gw + x1b] * tx) * ty;
        let v = (g[y * w + x] / Math.max(40, b)) * 255; v = v >= 255 ? 255 : v < 0 ? 0 : v;
        v = v < 160 ? v * 0.75 : v; // 글자(어두운 쪽)는 더 진하게
        const j = (y * w + x) * 4; o[j] = o[j + 1] = o[j + 2] = v; o[j + 3] = 255;
      }
    }
    cx.putImageData(out, 0, 0); return cv;
  }
  /** 그림(주소 · canvas) → 글. opt.raw 이면 손보지 않고 그대로 읽어요 */
  async function read(src, log, opt) { onLog = log; const w = await worker(); const cv = await toCanvas(src); const r = await w.recognize((opt && opt.raw) ? cv : prep(cv)); onLog = null; return tidy(r.data.text || ''); }

  /* ---------- 글 다듬기 ---------- */
  const H = /[가-힣]/;
  function tidy(t) {
    return String(t).replace(/\r/g, '').replace(/[|¦]/g, ' ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
      .replace(/[ \t]+/g, ' ').split('\n').map((l) => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  const CIRC = '①②③④⑤⑥⑦⑧';
  const circNum = (s) => String(s || '').replace(/[①-⑧]/g, (c) => String(CIRC.indexOf(c) + 1));

  /* ---------- 단어장: "abate [əˈbeɪt] v. 줄어들다" · 다음 줄 예문 · 해석 ---------- */
  const POS = /^(?:n|v|vt|vi|a|adj|ad|adv|prep|conj|pron|int|aux|phr|det)\.?$/i;
  function parseWords(text) {
    const out = []; let cur = null;
    for (let ln of String(text).split('\n')) {
      ln = ln.replace(/^[•·\-*□■☐▢◻✓✔]+\s*/, '').trim(); if (!ln) continue;
      const hi = ln.search(H), left = (hi < 0 ? ln : ln.slice(0, hi)).trim(), right = hi < 0 ? '' : ln.slice(hi).trim();
      let L = left.replace(/^\d{1,4}\s*[.)]?\s+/, '');
      let pron = ''; L = L.replace(/(\[[^\]]{1,40}\]|\/[^/]{1,40}\/)/, (m) => { pron = m; return ' '; }).trim();
      L = L.replace(/\s*[:：=\-–—]+\s*$/, '');                                                    // "apple: 사과" · "apple - 사과" · "apple = 사과"
      const toks = L.split(/\s+/).filter(Boolean); const pos = [];
      while (toks.length > 1 && POS.test(toks[toks.length - 1])) pos.unshift(toks.pop().replace(/\.?$/, '.'));
      const head = toks.join(' ');
      const isHead = /^[A-Za-z][A-Za-z'\-]*(?: [A-Za-z][A-Za-z'\-]*){0,3}$/.test(head) && (right || pron || pos.length || toks.length <= 2);
      if (isHead && (right || pron || pos.length)) { cur = { word: head, pron, pos: pos.join(' '), meaning: right.replace(/^[:：\-–]\s*/, ''), example: '', exampleKo: '', etym: '', syn: [], ant: [], unit: '' }; out.push(cur); continue; }
      if (!cur) { if (isHead) { cur = { word: head, pron: '', pos: '', meaning: '', example: '', exampleKo: '', etym: '', syn: [], ant: [], unit: '' }; out.push(cur); } continue; }
      if (!cur.meaning && right && !left) { cur.meaning = right; continue; }                       // 뜻이 다음 줄에
      if (left.split(/\s+/).length >= 3 && /[a-z]/.test(left)) {                                    // 영어 문장 = 예문 (뒤에 해석이 붙기도)
        if (!cur.example) { cur.example = left; if (right) cur.exampleKo = right; } else cur.example += ' ' + left; continue; }
      if (right && !left) { if (cur.example && !cur.exampleKo) cur.exampleKo = right; else if (/^(유|동|반|=|↔)/.test(right)) continue; else if (!cur.example) cur.meaning += (cur.meaning ? '; ' : '') + right; continue; }
      if (isHead) { cur = { word: head, pron: '', pos: '', meaning: '', example: '', exampleKo: '', etym: '', syn: [], ant: [], unit: '' }; out.push(cur); }
    }
    return out.filter((w) => w.word && (w.meaning || w.example));
  }

  /* ---------- 문제: "12. 다음 중 …" + ①~⑤ ---------- */
  const QSTART = /^(?:\[?\s*(\d{1,3})\s*\]|(\d{1,3})\s*[.)]|Q\s*(\d{1,3})[.):]?)\s+/;
  // 보기 표시: ①~⑥ · (1)~(6) — 글자 읽기가 ①을 ©·®·@ 로 잘못 읽는 일이 많아서 그것도 보기 표시로 봐요
  const MARK = /[①-⑥]|\(\s*[1-6@©®]\s*\)|\(\s*[@©®]|[©®@]\s*\)?/g;
  /** 글자 읽기가 ①②③ 을 엉뚱하게 읽은 것(B · D · Q · (3) · 8) · B® · @®)을 '@'(번호 모르는 보기 표시)로 통일해요.
   *  ①~⑥ · @ · © · ® 처럼 믿을 만한 표시가 2개 이상 있는 글에서만 바꿔요(보통 문장 속 B · D 를 건드리지 않도록). */
  const SURE = /[①-⑥@©®]/g, NT = '\\(\\s*[0-9BDOQ]\\s*\\)|[0-9BDOQ]\\)|\\(\\s*[BDOQ]|[BDQ]|B®|@®|\\(\\s*[0-9]{2,3}\\s*\\)';
  const NOISE = new RegExp('(^|[\\s(])(?:' + NT + ')(?=\\s|$)', 'g');
  // 첫 보기 표시 앞(문제 끝)에서는 문장 끝(. ? ! : _ ) 줄바꿈) 바로 뒤에 있고 뒤에 말이 8단어 이하일 때만 보기 표시로 봐요
  const HEAD = new RegExp('((?:^|[.?!:_)\\n])[ \\t]*)(?:' + NT + '|0\\d{2,3})(?=\\s)', 'g');
  function fixMarks(t) {
    t = String(t); const m0 = t.search(/[①-⑥@©®]/); if ((t.match(SURE) || []).length < 2) return t;
    let head = t.slice(0, m0), tail = t.slice(m0).replace(NOISE, (m, pre) => pre.replace('(', '') + '@'), last = null, m;
    HEAD.lastIndex = 0; while ((m = HEAD.exec(head))) last = m;
    if (last && head.slice(last.index + last[0].length).trim().split(/\s+/).filter(Boolean).length <= 8) head = head.slice(0, last.index) + last[1] + '@' + head.slice(last.index + last[0].length);
    return head + tail;
  }
  function splitChoices(t) {
    t = fixMarks(t);
    const ms = []; let m; MARK.lastIndex = 0; while ((m = MARK.exec(t))) ms.push({ i: m.index, n: m[0].length, k: circNum(m[0]).replace(/[^1-6]/g, '') });
    // 번호가 보이면 1부터 차례로 이어지는 것만, 번호를 못 읽은 표시(©·@)는 순서대로 채워요
    const seq = []; ms.forEach((x) => { if (!x.k || Number(x.k) === seq.length + 1) seq.push(x); else if (seq.length && Number(x.k) === seq.length) seq.push(x); });
    if (seq.length < 2 || seq.length > 6) return { stem: t.trim(), choices: [] };
    return { stem: t.slice(0, seq[0].i).trim(), choices: seq.map((x, j) => t.slice(x.i + x.n, j + 1 < seq.length ? seq[j + 1].i : undefined).replace(/\s+/g, ' ').trim()) };
  }
  /** → { before(첫 문제 앞 글), problems[Q] } */
  function parseProblems(text) {
    const lines = String(text).split('\n'); const before = [], qs = []; let cur = null;
    lines.forEach((ln) => {
      let m = QSTART.exec(ln);
      // 마침표가 빠졌거나 쉼표로 읽힌 번호("5 다음 중…" · "3, 밑줄…")도 바로 다음 번호이고 뒤에 한글·대문자가 오면 받아요
      if (!m) { const L = /^(\d{1,3})\s*[,.]?\s*(?=[가-힣A-Z])/.exec(ln), want = cur ? Number(cur.no) + 1 : 1; if (L && Number(L[1]) === want) m = [L[0], L[1]]; }
      const mn = m && Number(m[1] || m[2] || m[3]);
      // 보기 줄 맨 앞 ①이 "0)" · "3)" 처럼 읽혀 새 문제로 오해하는 것을 막아요: 다음 번호가 아니고 믿을 만한 보기 표시가 2개 이상이면 이어지는 줄
      const cont = m && cur && mn !== Number(cur.no) + 1 && (ln.match(SURE) || []).length >= 2;
      if (m && !cont) { cur = { no: m[1] || m[2] || m[3], body: [ln.slice(m[0].length)] }; qs.push(cur); }
      else if (cur) cur.body.push(ln); else before.push(ln);
    });
    return { before: before.join('\n').trim(), problems: qs.map((q) => { const t = q.body.join('\n').replace(/\n(?!\n)/g, ' ').replace(/\n{2,}/g, '\n').trim(); const c = splitChoices(t); return { no: q.no, stem: c.stem, choices: c.choices, answer: '', explain: '' }; }).filter((q) => q.stem) };
  }

  /* ---------- 답지: "1 ③ 2 ④ 3 have lived" ---------- */
  function parseAnswers(text) {
    const list = []; const re = /(?:^|\s)(\d{1,3})\s*[.)]?\s*([①-⑧]|[^\s①-⑧][^\n]*?)(?=\s+\d{1,3}\s*[.)]?\s|\n|$)/g; let m;
    String(text).split('\n').forEach((ln) => { re.lastIndex = 0; while ((m = re.exec(ln))) list.push({ no: m[1], answer: circNum(m[2].trim()), explain: '' }); });
    return list.length ? [{ label: '답지', list }] : [];
  }

  /** 영역에 맞게 나누기 → [[area, d]] */
  function parse(area, text) {
    text = String(text || '').trim(); if (!text) return [];
    const first = text.split('\n')[0].trim(), title = first.length <= 40 ? first : '';
    if (area === 'word') return parseWords(text).map((d) => ['word', d]);
    if (area === 'answer') return parseAnswers(text).map((d) => ['answer', d]);
    const P = parseProblems(text);
    if (title && P.before.startsWith(first)) P.before = P.before.slice(first.length).trim(); // 첫 줄(제목)은 본문에서 빼요
    if (area === 'problem' || area === 'math') return P.problems.map((q) => ['problem', Object.assign(q, { unit: '', difficulty: 3 })]).concat(area === 'math' && P.before.length > 30 ? [['concept', { title, unit: '', body: P.before, formulas: [], examples: [], tips: [] }]] : []);
    if (area === 'concept') return [['concept', { title, unit: '', body: text, formulas: [], examples: [], tips: [] }]];
    if (area === 'grammar') return [['grammar', { title, point: '', explanation: P.before || text, table: [], examples: [], tips: [], questions: P.problems }]];
    if (area === 'listening') return [['listening', { title, kind: 'other', script: P.before || text, scriptKo: '', keywords: [], questions: P.problems }]];
    // reading: 빈 줄로 문단
    return [['reading', { title, passage: (P.before || text).replace(/([^\n])\n(?!\n)/g, '$1 '), passageKo: '', keywords: [], questions: P.problems }]];
  }

  /* ---------- 화면: 쪽마다 읽기 → 읽은 글 고치기 · 나눈 결과 보기 → 저장 ---------- */
  /** run({ b, pages, area, areas, save(p, area, rows) }) */
  function run(o) {
    let area = o.area; const st = o.pages.map((p) => ({ p, area, text: '', rows: [], state: 'wait' }));
    const areaSel = el('select', { style: 'width:auto' }, o.areas.map((k) => el('option', { value: k, selected: k === area }, PEB.AREAS[k])));
    const info = el('div', { class: 'faint', style: 'margin:6px 0' }), list = el('div', { class: 'oc-list' });
    let stopped = false;
    const prev = (s, box) => { const n = s.rows.length; mount(box, el('div', { class: 'row between' }, el('b', {}, n ? `나눈 결과 ${n}개` : '나눈 결과 없음'), n ? null : el('span', { class: 'faint' }, s.area === 'word' ? '“단어 뜻” 줄을 찾지 못했어요' : '번호(1. 2. …)가 붙은 문제를 찾지 못했어요')),
      s.rows.slice(0, 6).map(([a, d]) => PEB.items.itemNode({ area: a, d })), n > 6 ? el('div', { class: 'faint' }, `… 외 ${n - 6}개`) : null); };
    const blocks = st.map((s) => {
      const ta = el('textarea', { rows: 9, class: 'oc-text', placeholder: '읽는 중…', disabled: true }), pv = el('div', { class: 'oc-prev' }), tag = el('span', { class: 'pill' }, '기다리는 중');
      let tm = 0; ta.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { s.text = ta.value; s.rows = parse(s.area, s.text); prev(s, pv); }, 300); });
      const sel = el('select', { class: 'oc-area', title: '이 쪽만 다르게 나누기', onchange: () => { s.area = sel.value; if (s.state === 'done') { s.rows = parse(s.area, s.text); prev(s, pv); } } }, o.areas.map((k) => el('option', { value: k, selected: k === s.area }, PEB.AREAS[k])));
      s.ui = { ta, pv, tag, sel };
      return el('div', { class: 'card sec oc-page' }, el('div', { class: 'row between' }, el('div', { class: 'row', style: 'gap:8px' }, el('b', {}, `${s.p.ord}쪽`), sel), tag), el('div', { class: 'oc-grid' }, el('div', {}, el('div', { class: 'faint', style: 'font-size:.8rem' }, '읽은 글 (고치면 바로 다시 나눠요)'), ta), pv));
    });
    areaSel.addEventListener('change', () => { area = areaSel.value; st.forEach((s) => { s.area = area; s.ui.sel.value = area; if (s.state === 'done') { s.rows = parse(area, s.text); prev(s, s.ui.pv); } }); });
    mount(list, blocks);
    const body = el('div', {}, el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' }, el('span', {}, '모든 쪽 나누는 방식'), areaSel, el('span', { class: 'faint' }, 'AI 없이 브라우저에서 읽어요 · 무료 · 처음 한 번 도구(약 8MB)를 받아요')),
      el('p', { class: 'faint', style: 'font-size:.82rem;margin:4px 0' }, '인쇄된 한글 · 영어를 읽어요. 수식 · 표 · 그림 · 손글씨는 잘 못 읽어요 — 그런 쪽은 "AI 돌리기"가 정확해요.'), info, list);
    (async () => {
      for (let i = 0; i < st.length && !stopped; i++) {
        const s = st[i]; s.state = 'run'; s.ui.tag.textContent = '읽는 중'; s.ui.tag.className = 'pill live';
        try {
          const url = await PEB.imageUrl(s.p.id, o.b.space); if (!url) throw new Error('페이지 그림이 없어요');
          s.text = await read(url, (m) => { info.textContent = `${s.p.ord}쪽 · ${m.status === 'recognizing text' ? '글자 읽는 중' : /load|init/.test(m.status) ? '도구 준비 중' : m.status} ${m.progress ? Math.round(m.progress * 100) + '%' : ''}`; });
          s.rows = parse(s.area, s.text); s.state = 'done'; s.ui.ta.value = s.text; s.ui.ta.disabled = false; s.ui.tag.textContent = '다 읽음'; s.ui.tag.className = 'pill'; prev(s, s.ui.pv);
        } catch (e) { s.state = 'fail'; s.ui.tag.textContent = '실패'; s.ui.tag.className = 'pill c-neg'; mount(s.ui.pv, el('span', { class: 'c-neg' }, e.message)); }
      }
      info.textContent = stopped ? '' : `${st.filter((s) => s.state === 'done').length}/${st.length}쪽 읽었어요. 읽은 글을 고치면 결과가 바로 바뀌어요. 확인한 뒤 "저장"을 눌러요.`;
    })();
    return modal('글자 읽기 (AI 없이)', body, [{ label: '닫기' }, { label: '저장', primary: true, onclick: async () => {
      const ready = st.filter((s) => s.state === 'done' && s.rows.length);
      if (!ready.length) { toast(st.some((s) => s.state !== 'done' && s.state !== 'fail') ? '아직 읽는 중이에요' : '저장할 내용이 없어요', 'warn'); return false; }
      let n = 0; for (const s of ready) { await o.save(s.p, s.area, s.rows); n += s.rows.length; }
      toast(`${ready.length}쪽에서 ${n}개를 저장했어요`, 'ok');
    } }], { wide: true, sticky: true, nofocus: true }).then((v) => { stopped = true; stop(); return v; });
  }

  PEB.ocr = { read, prep, parse, parseWords, parseProblems, parseAnswers, run, stop };
})(window);

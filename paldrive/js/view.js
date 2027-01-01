/* PAL Drive 미리보기 — 내 드라이브(app.js)와 공유 링크(share.js)가 같이 써요. 파일 내용은 태그의 src 나 textContent 로만 넣어요.
 *   PalDriveView(box, { kind, url, name, size }) */
(function (g) {
  'use strict';
  const MAX_DOC_FILE = 50 * 1048576;
  const node = (tag, props) => { const n = document.createElement(tag); Object.entries(props || {}).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
  const note = (text) => { const p = node('p'); p.textContent = text; return p; };
  const u16 = (b, o) => b[o] | (b[o + 1] << 8), u32 = (b, o) => (u16(b, o) | (u16(b, o + 2) << 16)) >>> 0;

  /** 옛 워드(.doc): OLE 안의 조각표(piece table)를 따라 본문 글만 읽어요 */
  function docText(u8) {
    let c; try { c = g.PalFileText._t.cfbOpen(u8); } catch (e) { throw new Error('워드(.doc) 파일 형식이 아니에요.'); }
    const top = c.kids(0).map((i) => c.ents[i]), find = (n) => top.find((e) => e.name === n);
    const main = find('WordDocument'); if (!main) throw new Error('워드 본문을 찾지 못했어요.');
    const w = c.read(main), flags = u16(w, 10);
    if (flags & 0x0100) throw new Error('암호가 걸린 문서는 볼 수 없어요.');
    const te = find(flags & 0x0200 ? '1Table' : '0Table'); if (!te) throw new Error('워드 본문을 찾지 못했어요.');
    const t = c.read(te), ccp = u32(w, 0x4c); let p = u32(w, 0x1a2); const end = p + u32(w, 0x1a6);
    while (p < end && t[p] === 1) p += 3 + u16(t, p + 1);
    if (t[p] !== 2) throw new Error('이 .doc 은 읽지 못해요.');
    const n = Math.floor((u32(t, p + 1) - 4) / 12), cp = p + 5, pcd = cp + (n + 1) * 4;
    const wide = new TextDecoder('utf-16le'), narrow = new TextDecoder('windows-1252');
    let out = '';
    for (let k = 0; k < n && out.length < 200000; k++) {
      const from = u32(t, cp + k * 4), len = Math.min(u32(t, cp + k * 4 + 4), ccp) - from; if (len <= 0) continue;
      const fc = u32(t, pcd + k * 8 + 2), packed = fc & 0x40000000, at = packed ? (fc & 0x3fffffff) / 2 : fc & 0x3fffffff;
      out += (packed ? narrow : wide).decode(w.subarray(at, at + (packed ? len : len * 2)));
    }
    return out.replace(/\x13[^\x13\x14\x15]*\x14?/g, '').replace(/\x15/g, '').replace(/\x07/g, '\t').replace(/[\r\x0b\x0c]/g, '\n').replace(/[\x00-\x08\x0e-\x1f]/g, '').trim();
  }

  const V = '/paldrive/vendor/', HWP_WASM = '/palacademy/vendor/rhwp-studio/assets/rhwp_bg-C2qpuzHU.wasm.gz.bin', FONTS = '/palacademy/vendor/rhwp-studio/fonts/';
  const MAX_PAGES = 50, MAX_ROWS = 2000, MAX_CHARS = 1000000;
  const extOf = (n) => { const k = n.lastIndexOf('.'); return k < 0 ? '' : n.slice(k + 1).toLowerCase(); };
  const add = (tag, text, cls) => { const n = node(tag, cls ? { class: cls } : {}); if (text != null) n.textContent = text; return n; };
  const loaded = {};
  const script = (src) => loaded[src] || (loaded[src] = new Promise((ok, no) => { const s = node('script', { src }); s.onload = ok; s.onerror = () => { delete loaded[src]; s.remove(); no(new Error('미리보기 도구를 불러오지 못했어요.')); }; document.head.append(s); }));

  async function bytesOf(o) {
    if (o.size > MAX_DOC_FILE) throw new Error('50MB가 넘는 문서는 내려받아서 열어 주세요.');
    let r;
    try { r = await fetch(o.url); } catch (e) { throw new Error('저장소에서 읽지 못했어요. 내려받아서 열어 주세요.'); }
    if (!r.ok) throw new Error('저장소에서 읽지 못했어요.');
    return new Uint8Array(await r.arrayBuffer());
  }

  /** 남이 만든 문서를 넣는 틀: 스크립트가 절대 돌지 않는 iframe (allow-scripts 를 넣지 마세요) */
  function paper(box, css) {
    return new Promise((ok) => {
      const f = node('iframe', { sandbox: 'allow-same-origin', title: '문서 미리보기', class: 'paper', srcdoc: `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src 'self' data: blob:"><style>${css}</style><body></body>` });
      f.onload = () => ok(f.contentDocument); box.replaceChildren(f);
    });
  }

  /* ---------- 한글 (hwp · hwpx): rhwp 로 쪽 모양 그대로 ---------- */
  const SERIF = ['함초롬바탕', 'HCR Batang', '바탕', '바탕체', 'Batang', '궁서', '신명조', 'HY신명조', '휴먼명조', '명조'], SANS = ['함초롬돋움', 'HCR Dotum', '돋움', '돋움체', '굴림', '굴림체', '맑은 고딕', 'Malgun Gothic', 'HY중고딕', '중고딕', '고딕'];
  const fontCss = () => [[SERIF, 'NanumMyeongjo'], [SANS, 'NanumGothic']].map(([names, file]) => names.map((n) => ['Regular', 'Bold'].map((w) => `@font-face{font-family:"${n}";font-weight:${w === 'Bold' ? 700 : 400};src:local("${n}"),url("${location.origin}${FONTS}${file}-${w}.woff2") format("woff2")}`).join('')).join('')).join('');
  let hwpReady = null;
  function hwpCore() {
    return hwpReady || (hwpReady = (async () => {
      const css = node('style'); css.textContent = fontCss(); document.head.append(css);
      await Promise.all([SERIF[0], SANS[0]].map((n) => document.fonts.load(`16px "${n}"`, '가A').catch(() => {}))); // 글자 폭을 재기 전에 글꼴이 있어야 줄이 맞아요
      let ctx = null, last = '';
      g.measureTextWidth = g.measureTextWidth || ((font, text) => { if (!ctx) ctx = document.createElement('canvas').getContext('2d'); if (font !== last) { ctx.font = font; last = font; } return ctx.measureText(text).width; });
      const [core, r] = await Promise.all([import(V + 'rhwp.js'), fetch(HWP_WASM)]);
      if (!r.ok) throw new Error('한글 미리보기 도구를 불러오지 못했어요.');
      const u8 = new Uint8Array(await r.arrayBuffer()), gz = u8[0] === 0x1f && u8[1] === 0x8b; // 서버가 이미 풀어서 줬을 수도 있어요
      await core.default({ module_or_path: gz ? await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : u8 });
      return core;
    })().catch((e) => { hwpReady = null; throw e; }));
  }
  async function hwp(box, u8) {
    const core = await hwpCore(), doc = new core.HwpDocument(u8);
    try {
      const n = doc.pageCount(); if (!n) throw new Error('빈 문서예요.');
      const d = await paper(box, fontCss() + 'body{margin:0;padding:16px;background:#e9e7f2}svg{display:block;width:100%;max-width:860px;height:auto;margin:0 auto 16px;background:#fff;box-shadow:0 1px 6px #0003}p{text-align:center;color:#555;font:14px sans-serif}');
      for (let i = 0; i < Math.min(n, MAX_PAGES); i++) {
        if (!box.isConnected || !d.defaultView) return; // 창을 닫았어요
        const t = d.createElement('template'); t.innerHTML = doc.renderPageSvg(i);
        const svg = t.content.querySelector('svg'); if (!svg) continue;
        if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${parseFloat(svg.getAttribute('width'))} ${parseFloat(svg.getAttribute('height'))}`);
        svg.removeAttribute('width'); svg.removeAttribute('height'); d.body.append(svg);
        if (i % 3 === 2) await new Promise((ok) => setTimeout(ok)); // 쪽이 많아도 화면이 멈추지 않게
      }
      if (n > MAX_PAGES) { const p = d.createElement('p'); p.textContent = `${n}쪽 중 앞 ${MAX_PAGES}쪽만 보여 줘요.`; d.body.append(p); }
    } finally { doc.free(); }
  }

  /* ---------- 워드 (docx) ---------- */
  async function docx(box, u8) {
    await script(V + 'jszip.min.js'); await script(V + 'docx-preview.min.js');
    const d = await paper(box, 'body{margin:0}');
    await g.docx.renderAsync(new Blob([u8]), d.body, d.head, { inWrapper: true, renderAltChunks: false, useBase64URL: true, ignoreLastRenderedPageBreak: false });
    const s = d.createElement('style'); s.textContent = '.docx-wrapper{background:#e9e7f2!important;padding:16px!important}.docx-wrapper>section.docx{max-width:100%;box-sizing:border-box;box-shadow:0 1px 6px #0003!important}@media(max-width:700px){.docx-wrapper>section.docx{padding:24px 16px!important}}'; d.head.append(s);
    if (!d.body.querySelector('section')) throw new Error('빈 문서예요.');
  }

  /* ---------- 표 (xlsx · ods · csv · tsv) ---------- */
  function csvRows(t, sep) { // 따옴표 안의 쉼표 · 줄바꿈까지
    const rows = []; let row = [], c = '', q = false;
    for (let i = 0; i < t.length && rows.length <= MAX_ROWS; i++) {
      const x = t[i];
      if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
      else if (x === '"' && !c) q = true; else if (x === sep) { row.push(c); c = ''; } else if (x === '\n') { row.push(c.replace(/\r$/, '')); rows.push(row); row = []; c = ''; } else c += x;
    }
    if (c || row.length) { row.push(c); rows.push(row); }
    return rows;
  }
  function table(rows) {
    const wrap = add('div', null, 'sheet'), t = node('table'), cols = Math.min(100, rows.slice(0, MAX_ROWS).reduce((a, r) => Math.max(a, r.length), 0));
    const name = (i) => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
    const top = node('tr'); top.append(add('th')); for (let i = 0; i < cols; i++) top.append(add('th', name(i))); t.append(top);
    rows.slice(0, MAX_ROWS).forEach((r, i) => { const tr = node('tr'); tr.append(add('th', String(i + 1))); for (let k = 0; k < cols; k++) { const v = r[k] || ''; tr.append(add('td', v, /^-?[\d,]+(\.\d+)?%?$/.test(v) ? 'num' : '')); } t.append(tr); });
    wrap.append(t); if (rows.length > MAX_ROWS) wrap.append(note(`앞 ${MAX_ROWS}줄만 보여 줘요.`)); return wrap;
  }
  function tabs(list) { // [[이름, 만드는 함수]]
    const bar = add('div', null, 'sheet-tabs'), body = add('div', null, 'sheet-body');
    list.forEach(([label, make], i) => { const b = node('button', { type: 'button' }); b.textContent = label; b.onclick = () => { [...bar.children].forEach((x) => x.setAttribute('aria-current', String(x === b))); body.replaceChildren(make()); }; bar.append(b); if (!i) setTimeout(() => b.click()); });
    return [body, ...(list.length > 1 ? [bar] : [])];
  }
  function sheets(text) {
    const list = []; let cur = null;
    text.split('\n').forEach((l) => { const m = /^\[시트 (.+)\]$/.exec(l); if (m) { cur = [m[1], []]; list.push(cur); } else { if (!cur) { cur = ['시트 1', []]; list.push(cur); } cur[1].push(l.split('\t')); } });
    list.forEach((x) => { while (x[1].length && !x[1][x[1].length - 1].join('')) x[1].pop(); });
    return tabs(list.map(([n, rows]) => [n, () => (rows.length ? table(rows) : note('빈 시트예요.'))]));
  }

  /* ---------- 마크다운: HTML 로 바꾸지 않고 요소를 직접 만들어요 ---------- */
  function inline(n, t) {
    t.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/).forEach((x) => {
      const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(x);
      if (link) { const a = node('a', { href: link[2], target: '_blank', rel: 'noopener noreferrer nofollow' }); a.textContent = link[1]; n.append(a); }
      else if (/^`.+`$/.test(x)) n.append(add('code', x.slice(1, -1))); else if (/^\*\*.+\*\*$/.test(x)) n.append(add('b', x.slice(2, -2))); else n.append(x);
    }); return n;
  }
  function markdown(text) {
    const out = add('article', null, 'md'); let code = null, list = null;
    text.split('\n').forEach((l) => {
      if (/^\s*```/.test(l)) { if (code) code = null; else { code = add('pre'); out.append(code); } list = null; return; }
      if (code) { code.append(l + '\n'); return; }
      const h = /^(#{1,6})\s+(.*)/.exec(l), li = /^\s*([-*+]|\d+\.)\s+(.*)/.exec(l);
      if (li) { const tag = /\d/.test(li[1]) ? 'ol' : 'ul'; if (!list || list.localName !== tag) { list = add(tag); out.append(list); } list.append(inline(add('li'), li[2])); return; }
      list = null;
      if (h) out.append(inline(add('h' + h[1].length), h[2])); else if (/^\s*([-*_])\1{2,}\s*$/.test(l)) out.append(add('hr')); else if (/^>\s?/.test(l)) out.append(inline(add('blockquote'), l.replace(/^>\s?/, ''))); else if (l.trim()) out.append(inline(add('div'), l)); else out.append(add('br'));
    }); return out;
  }

  /* ---------- MCP 설정(mcp.json · .mcp) · MCP 묶음(.mcpb · .dxt) ---------- */
  function mcpCard(j) {
    const box = add('section', null, 'mcp'), str = (v) => (typeof v === 'string' ? v : '');
    const line = (k, v) => { if (!v) return; const p = add('p'); p.append(add('b', k + ' '), v); box.append(p); };
    const servers = j.mcpServers || j.servers;
    if (servers && typeof servers === 'object') {
      box.append(add('h3', `MCP 서버 ${Object.keys(servers).length}개`));
      Object.entries(servers).forEach(([name, s]) => { s = s || {}; box.append(add('h4', name)); line('실행', [str(s.command), ...(Array.isArray(s.args) ? s.args.map(String) : [])].filter(Boolean).join(' ')); line('주소', str(s.url)); line('환경변수', Object.keys(s.env || {}).join(', ')); });
    } else {
      box.append(add('h3', str(j.display_name) || str(j.name) || 'MCP 서버')); line('버전', str(j.version)); line('만든 곳', str(j.author && j.author.name)); line('설명', str(j.description));
      line('도구', (Array.isArray(j.tools) ? j.tools : []).map((t) => str(t && t.name)).filter(Boolean).join(', '));
    }
    return box;
  }
  const isMcp = (j) => !!j && typeof j === 'object' && !Array.isArray(j) && !!(j.mcpServers || (j.servers && typeof j.servers === 'object') || j.mcpb_version || j.dxt_version || (j.manifest_version && j.server));

  async function zip(box, u8) {
    await script(V + 'jszip.min.js');
    let z; try { z = await g.JSZip.loadAsync(u8); } catch (e) { throw new Error('압축 파일을 읽지 못했어요. 암호가 걸렸거나 손상됐을 수 있어요.'); }
    const all = Object.values(z.files), out = add('div', null, 'zip'), man = z.file('manifest.json');
    if (man) { try { const j = JSON.parse(await man.async('string')); if (isMcp(j)) out.append(mcpCard(j)); } catch (e) { /* 목록만 보여 줘요 */ } }
    out.append(add('h3', `압축 안의 파일 ${all.filter((f) => !f.dir).length}개`)); const ul = add('ul');
    all.slice(0, 1000).forEach((f) => ul.append(add('li', f.name))); out.append(ul); if (all.length > 1000) out.append(note('앞 1000개만 보여 줘요.'));
    box.replaceChildren(out);
  }

  const plain = (text) => add('pre', text.length > MAX_CHARS ? text.slice(0, MAX_CHARS) + '\n\n… 길어서 여기까지만 보여 줘요.' : text || '(내용이 없어요)');
  async function textOf(u8, name) { return (await g.PalFileText.extract(new File([u8], name))).text; }
  function textView(box, u8, e) {
    const raw = g.PalFileText._t.decodeText(u8).replace(/^\ufeff/, '');
    if (e === 'csv' || e === 'tsv') return box.replaceChildren(table(csvRows(raw, e === 'tsv' ? '\t' : ',')));
    if (e === 'md' || e === 'markdown') return box.replaceChildren(...tabs([['보기', () => markdown(raw.slice(0, MAX_CHARS))], ['원문', () => plain(raw)]]));
    if (e === 'json' || e === 'mcp') { let j = null; try { j = JSON.parse(raw); } catch (x) { /* 원문 그대로 */ } if (j) return box.replaceChildren(...(isMcp(j) ? [mcpCard(j)] : []), plain(JSON.stringify(j, null, 2))); }
    return box.replaceChildren(plain(raw));
  }
  async function docView(box, u8, name, e) {
    const fancy = { hwp, hwpx: hwp, docx, docm: docx, dotx: docx }[e];
    if (fancy) { try { return await fancy(box, u8); } catch (x) { console.warn('모양 미리보기 실패, 글만 보여 줘요', x); } }
    if (e === 'doc') return box.replaceChildren(plain(docText(u8)), note('글만 보여 줘요. 원래 모양은 내려받아서 확인하세요.'));
    const text = await textOf(u8, name);
    if (/^(xlsx|xlsm|xltx|ods)$/.test(e)) return box.replaceChildren(...sheets(text));
    box.replaceChildren(plain(text), note('글만 보여 줘요. 원래 모양은 내려받아서 확인하세요.'));
  }

  async function view(box, o) {
    if (o.kind === 'image') return box.replaceChildren(node('img', { src: o.url, alt: o.name }));
    if (o.kind === 'pdf') return box.replaceChildren(node('iframe', { src: o.url, title: o.name }));
    if (o.kind === 'video' || o.kind === 'audio') {
      const m = node(o.kind, { src: o.url, controls: '', preload: 'metadata', ...(o.kind === 'video' ? { playsinline: '' } : {}) });
      m.addEventListener('error', () => box.replaceChildren(note('이 브라우저에서는 재생할 수 없는 형식이에요. 내려받아서 열어 주세요.')));
      return box.replaceChildren(m);
    }
    box.replaceChildren(note('읽는 중이에요…'));
    try {
      const u8 = await bytesOf(o), e = extOf(o.name);
      if (o.kind === 'zip') await zip(box, u8);
      else if (o.kind === 'text' && e !== 'rtf') textView(box, u8, e);
      else await docView(box, u8, o.name, e);
    } catch (e) { box.replaceChildren(note(e.message || '이 파일은 미리 볼 수 없어요. 내려받아서 열어 주세요.')); }
  }
  view.docText = docText;
  g.PalDriveView = view;
})(window);

/* PAL 아카데미 — 문서 도구: ZIP 읽기/쓰기 · 워드(DOCX)·한글(HWPX) 글 읽기 · 워드(DOCX) 문제지 만들기
 *   AC.office.readText(file)      → Promise<string>   .docx · .hwpx · .txt (옛 .hwp 바이너리는 못 읽어요 → HWPX/PDF 로 저장해서 올리기)
 *   AC.office.docx(set, kind, opts) → Blob  kind: exam(시험지) · work(학습지) · answers(답지) · sols(풀이), opts: { withAnswers, academy }
 *   AC.office.pptx(deck)          → Blob  파워포인트 (표지 + 내용 슬라이드)
 *   AC.office.xlsx(sheet)         → Blob  엑셀 (색 칠한 칸·병합 — 시간표 내려받기)
 *   AC.office.tex2txt(s)          → '$x^2+\\frac{1}{2}$' 같은 수식을 워드에서 읽을 수 있는 글자로 (x²+1/2)
 * 워드 파일은 한글(HWP 2014 이상)에서도 그대로 열려요. */
(function (g) {
  'use strict';
  const AC = g.AC;

  /* ---------- CRC32 · ZIP ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const enc = new TextEncoder();
  function zip(files) { // [{name, data: string|Uint8Array}] → Blob (압축 없이 저장)
    const parts = [], cd = []; let off = 0;
    const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of files) {
      const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      cd.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    const cdSize = cd.reduce((a, x) => a + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cd, new Uint8Array(e.buffer)], { type: 'application/zip' });
  }
  async function inflate(u8) {
    if (!g.DecompressionStream) throw new Error('이 브라우저는 압축 파일을 풀 수 없어요. 최신 크롬·엣지·사파리를 써 주세요.');
    const ds = new DecompressionStream('deflate-raw');
    return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer());
  }
  async function unzip(buf) { // ArrayBuffer → { name: Uint8Array getter }
    const u8 = new Uint8Array(buf), v = new DataView(buf);
    let eo = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { eo = i; break; }
    if (eo < 0) throw new Error('올바른 파일이 아니에요(압축 구조를 찾지 못함).');
    const n = v.getUint16(eo + 10, true); let p = v.getUint32(eo + 16, true);
    const dec = new TextDecoder(), out = {};
    for (let k = 0; k < n; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      const ds = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
      const raw = u8.subarray(ds, ds + csize);
      out[name] = () => (method === 0 ? Promise.resolve(raw) : method === 8 ? inflate(raw) : Promise.reject(new Error('지원하지 않는 압축 방식이에요.')));
      p += 46 + nl + xl + cl;
    }
    return out;
  }

  /* ---------- 글 읽기 ---------- */
  function xmlParas(xml, pTag, handle) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const ps = Array.from(doc.getElementsByTagName('*')).filter((n) => n.localName === pTag && !(n.parentNode && n.parentNode.closest && n.parentNode.closest(pTag)));
    return ps.map(handle).join('\n');
  }
  function docxPara(p) {
    let s = '';
    const walk = (n) => { for (const c of n.childNodes) { if (c.nodeType !== 1) continue; const ln = c.localName; if (ln === 't') s += c.textContent; else if (ln === 'tab') s += '\t'; else if (ln === 'br' || ln === 'cr') s += '\n'; else if (ln === 'oMath' || ln === 'oMathPara') { s += ' [수식: ' + Array.from(c.getElementsByTagName('*')).filter((x) => x.localName === 't').map((x) => x.textContent).join('') + '] '; } else walk(c); } };
    walk(p); return s;
  }
  function hwpxPara(p) {
    let s = '';
    const walk = (n) => { for (const c of n.childNodes) { if (c.nodeType !== 1) continue; const ln = c.localName; if (ln === 't') s += c.textContent; else if (ln === 'tab') s += '\t'; else if (ln === 'lineBreak') s += '\n'; else if (ln === 'equation') { const sc = Array.from(c.getElementsByTagName('*')).find((x) => x.localName === 'script'); s += ' [수식: ' + (sc ? sc.textContent : '') + '] '; } else if (ln === 'p') { /* 표 안 문단은 따로 */ s += '\n' + hwpxPara(c); } else walk(c); } };
    walk(p); return s;
  }
  async function readText(file) {
    const name = file.name.toLowerCase();
    if (/\.(txt|md|csv)$/.test(name)) return file.text();
    if (/\.hwp$/.test(name)) throw new Error('옛 한글 파일(.hwp)은 바로 읽을 수 없어요. 한글에서 "다른 이름으로 저장 → 한글 문서(*.hwpx)" 또는 PDF로 저장해서 올려 주세요.');
    const files = await unzip(await file.arrayBuffer());
    const dec = new TextDecoder();
    if (/\.docx$/.test(name)) {
      if (!files['word/document.xml']) throw new Error('워드 문서 내용을 찾지 못했어요.');
      return xmlParas(dec.decode(await files['word/document.xml']()), 'p', docxPara).replace(/\n{3,}/g, '\n\n').trim();
    }
    if (/\.hwpx$/.test(name)) {
      const secs = Object.keys(files).filter((k) => /^Contents\/section\d+\.xml$/i.test(k)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
      if (!secs.length) throw new Error('한글 문서 내용을 찾지 못했어요.');
      const out = []; for (const k of secs) out.push(xmlParas(dec.decode(await files[k]()), 'p', hwpxPara));
      return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    }
    throw new Error('지원하지 않는 파일이에요. (.docx · .hwpx · .txt · .pdf · 사진)');
  }

  /* ---------- 번호로 문제 나누기 (AI 없이) ---------- */
  function splitProblems(text) {
    const lines = String(text).split('\n'); const out = []; let cur = null;
    const startRe = /^\s*(?:문제\s*)?(\d{1,3})\s*[.)번]\s*(.*)$/;
    const choiceRe = /^\s*([①②③④⑤]|\(\s*[1-5]\s*\))\s*(.+)$/;
    for (const l of lines) {
      const m = startRe.exec(l);
      if (m) { cur = { type: '단답형', stem: m[2], choices: [], answer: '', solution: '', difficulty: 3, unit: '', points: 0 }; out.push(cur); continue; }
      if (!cur) continue;
      const parts = l.split(/(?=[①②③④⑤])/).map((x) => x.trim()).filter(Boolean);
      if (parts.length && choiceRe.test(parts[0])) { parts.forEach((pp) => { const c = choiceRe.exec(pp); if (c) cur.choices.push(c[2].trim()); }); cur.type = '객관식'; continue; }
      if (l.trim()) cur.stem += (cur.stem ? '\n' : '') + l.trim();
    }
    return out;
  }

  /* ---------- 수식 → 글자 ---------- */
  const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', x: 'ˣ', y: 'ʸ', a: 'ᵃ', b: 'ᵇ', k: 'ᵏ', m: 'ᵐ', i: 'ⁱ' };
  const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎', n: 'ₙ', a: 'ₐ', x: 'ₓ', k: 'ₖ', m: 'ₘ', i: 'ᵢ' };
  const SYM = { times: '×', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', cdot: '·', cdots: '⋯', ldots: '…', dots: '…', pi: 'π', theta: 'θ', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', lambda: 'λ', mu: 'μ', sigma: 'σ', Sigma: 'Σ', omega: 'ω', phi: 'φ', infty: '∞', angle: '∠', triangle: '△', circ: '°', degree: '°', sim: '∼', approx: '≈', equiv: '≡', therefore: '∴', because: '∵', perp: '⊥', parallel: '∥', in: '∈', notin: '∉', cup: '∪', cap: '∩', subset: '⊂', subseteq: '⊆', emptyset: '∅', varnothing: '∅', rightarrow: '→', to: '→', leftarrow: '←', Rightarrow: '⇒', Leftrightarrow: '⇔', sum: 'Σ', int: '∫', prod: 'Π', lim: 'lim', log: 'log', ln: 'ln', sin: 'sin', cos: 'cos', tan: 'tan', quad: '  ', qquad: '    ', ',': ' ', ';': ' ', ':': ' ', '!': '', '{': '{', '}': '}', '%': '%', '$': '$', '#': '#', '&': '&', '|': '‖', square: '□', box: '□', bigcirc: '○', star: '★', prime: '′', vert: '|', mid: '|', lt: '<', gt: '>', neg: '¬', exists: '∃', forall: '∀', nabla: '∇', partial: '∂' };
  function tex(s) {
    let i = 0;
    const group = () => { // { ... } 또는 한 글자/명령
      while (s[i] === ' ') i++;
      if (s[i] === '{') { let d = 1, j = i + 1; while (j < s.length && d) { if (s[j] === '\\') { j += 2; continue; } if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; } const inner = s.slice(i + 1, j - 1); i = j; return tex(inner); }
      if (s[i] === '\\') { const m = /^\\([A-Za-z]+|.)/.exec(s.slice(i)); i += m[0].length; return cmd(m[1]); }
      return s[i++] || '';
    };
    const wrap = (t) => (t.length > 1 && !/^[\w.]+$/.test(t) ? '(' + t + ')' : t);
    const cmd = (c) => {
      if (c === 'frac' || c === 'dfrac' || c === 'tfrac') { const a = group(), b = group(); return wrap(a) + '/' + wrap(b); }
      if (c === 'sqrt') { let n = ''; if (s[i] === '[') { const j = s.indexOf(']', i); n = s.slice(i + 1, j); i = j + 1; } const a = group(); return (n ? (SUP[n] || n) : '') + '√' + wrap(a); }
      if (['text', 'mathrm', 'mathbf', 'textbf', 'mathit', 'operatorname', 'boldsymbol', 'displaystyle'].includes(c)) return c === 'displaystyle' ? '' : group();
      if (c === 'pmod') { const a = group(); return ' (mod ' + a + ')'; }
      if (c === 'mod' || c === 'bmod') return ' mod ';
      if (c === 'binom') { const a = group(), b = group(); return 'C(' + a + ', ' + b + ')'; }
      if (c === 'overline' || c === 'bar') { const a = group(); return a + '̅'; }
      if (c === 'overrightarrow' || c === 'vec') { const a = group(); return a + '⃗'; }
      if (c === 'left' || c === 'right' || c === 'big' || c === 'Big' || c === 'bigg') { const ch = s[i] === '\\' ? (i++, s[i++]) : s[i++]; return ch === '.' ? '' : ch; }
      return Object.prototype.hasOwnProperty.call(SYM, c) ? SYM[c] : c;
    };
    let out = '';
    while (i < s.length) {
      const ch = s[i];
      if (ch === '\\') { out += group(); continue; }
      if (ch === '^' || ch === '_') { i++; const t = group(); const map = ch === '^' ? SUP : SUB; out += [...t].every((x) => map[x]) ? [...t].map((x) => map[x]).join('') : (ch + (t.length > 1 ? '(' + t + ')' : t)); continue; }
      if (ch === '{' || ch === '}') { if (ch === '{') out += group(); else i++; continue; }
      out += ch; i++;
    }
    return out;
  }
  const tex2txt = (s) => String(s || '').replace(/\$\$([\s\S]+?)\$\$|\$([^$]+?)\$|\\\(([\s\S]+?)\\\)/g, (_, a, b, c) => tex(a || b || c).replace(/\s{2,}/g, ' '));

  /* ---------- 워드(DOCX) 만들기 — 시험지 · 학습지 · 답지 · 풀이 ---------- */
  const xe = (s) => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const W = 9864; // A4 본문 폭(dxa)
  const run = (t, o) => { o = o || {}; const rpr = (o.b ? '<w:b/>' : '') + (o.i ? '<w:i/>' : '') + (o.color ? `<w:color w:val="${o.color}"/>` : '') + (o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : '') + (o.u ? '<w:u w:val="single"/>' : '') + (o.va ? `<w:vertAlign w:val="${o.va}"/>` : ''); return String(t).split('\n').map((ln, k) => (k ? '<w:r><w:br/></w:r>' : '') + `<w:r>${rpr ? '<w:rPr>' + rpr + '</w:rPr>' : ''}<w:t xml:space="preserve">${xe(ln)}</w:t></w:r>`).join(''); };
  // **굵게** 표시를 살린 글 (수식은 글자로)
  // 편집기 형식(fmt:'html'): b·i·u·sup·sub·br·글자색 → 워드 글자 단위
  let HTML = false;
  const richH = (h, o) => {
    const tpl = document.createElement('template'); tpl.innerHTML = String(h || ''); let out = '';
    const walk = (n, st) => n.childNodes.forEach((c) => {
      if (c.nodeType === 3) { const t = c.nodeValue.replace(/\u200b/g, ''); if (t) out += run(tex2txt(t), st); return; }
      if (c.nodeType !== 1) return; const t = c.tagName.toLowerCase();
      if (t === 'br') { out += '<w:r><w:br/></w:r>'; return; }
      const ns = Object.assign({}, st);
      if (t === 'b' || t === 'strong') ns.b = true; if (t === 'i' || t === 'em') ns.i = true; if (t === 'u') ns.u = true;
      if (t === 'sup') ns.va = 'superscript'; if (t === 'sub') ns.va = 'subscript';
      const cm = /color:\s*#([0-9a-f]{6})/i.exec(c.getAttribute('style') || ''); if (cm) ns.color = cm[1].toUpperCase();
      walk(c, ns);
    });
    walk(tpl.content, Object.assign({}, o)); return out;
  };
  const rich = (t, o) => (HTML ? richH(t, o) : richP(t, o));
  const richP = (t, o) => String(tex2txt(t || '')).split(/(\*\*[^*]+\*\*)/).map((x) => (/^\*\*.+\*\*$/.test(x) ? run(x.slice(2, -2), Object.assign({}, o, { b: true })) : x ? run(x, o) : '')).join('');
  const para = (runs, o) => { o = o || {}; return `<w:p><w:pPr>${o.keep ? '<w:keepNext/>' : ''}${o.bottom ? `<w:pBdr><w:bottom w:val="single" w:sz="${o.bottom}" w:space="4" w:color="111111"/></w:pBdr>` : ''}${o.tabR ? `<w:tabs><w:tab w:val="right" w:pos="${o.tabR}"/></w:tabs>` : ''}<w:spacing w:before="${o.before || 0}" w:after="${o.after === undefined ? 60 : o.after}"/>${o.ind ? `<w:ind w:left="${o.ind}"${o.hang ? ` w:hanging="${o.hang}"` : ''}/>` : ''}${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}</w:pPr>${runs || ''}</w:p>`; };
  let NOSEP = false; // 워드 편집기(세로 구분선을 쪽 전체에 그려서 어색함)로 열 때는 구분선을 빼요
  const sect = (cols, last) => `<w:sectPr><w:type w:val="continuous"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1021" w:right="1021" w:bottom="1021" w:left="1021" w:header="567" w:footer="567" w:gutter="0"/><w:cols w:num="${cols}" w:space="567"${cols > 1 && !NOSEP ? ' w:sep="1"' : ''}/></w:sectPr>`;
  const endSect = (cols) => `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/>${sect(cols)}</w:pPr></w:p>`;
  const B = (sz, color) => `w:val="single" w:sz="${sz || 8}" w:space="0" w:color="${color || '333333'}"`;
  // cells: [{xml, w, fill, left}]  — 테두리 있는 표 (상자·나란히 풀이·정보 칸)
  function table(cells, o) {
    o = o || {}; const total = cells.reduce((a, c) => a + c.w, 0), gap = o.gap || 0;
    const tc = (c) => `<w:tc><w:tcPr><w:tcW w:w="${c.w}" w:type="dxa"/><w:tcBorders>${c.noBorder ? '<w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/>' : c.left ? `<w:top w:val="nil"/><w:left ${B(36, '111111')}/><w:bottom w:val="nil"/><w:right w:val="nil"/>` : `<w:top ${B()}/><w:left ${B()}/><w:bottom ${B()}/><w:right ${B()}/>`}</w:tcBorders>${c.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.fill}"/>` : ''}</w:tcPr>${c.xml || para('')}</w:tc>`;
    const row = gap ? cells.map((c, i) => (i ? tc({ w: gap, noBorder: true }) : '') + tc(c)).join('') : cells.map(tc).join('');
    const grid = gap ? cells.map((c, i) => (i ? `<w:gridCol w:w="${gap}"/>` : '') + `<w:gridCol w:w="${c.w}"/>`).join('') : cells.map((c) => `<w:gridCol w:w="${c.w}"/>`).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="${total + gap * (cells.length - 1)}" w:type="dxa"/>${o.center ? '<w:jc w:val="center"/>' : ''}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${row}</w:tr></w:tbl>` + para('', { after: 40 });
  }
  const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
  const ansOf = (p) => { const a = String(p.answer || '').replace(/<[^>]+>/g, '').trim(); if (p.type === '객관식' && /^\d(\s*,\s*\d)*$/.test(a)) return a.split(',').map((x) => CIRC[Number(x) - 1] || x.trim()).join(', '); return p.answer || (p.type === '증명' ? '증명' : ''); };
  const choicesX = (p, ind) => (p.type === '객관식' && p.choices && p.choices.length ? para(p.choices.filter((c) => c !== '').map((c, k) => run(`${CIRC[k]} `) + rich(c) + run('    ')).join(''), { ind: ind || 300, after: 60 }) : p.type === 'OX' ? para(run('(  O  /  X  )'), { ind: ind || 300 }) : '');
  function answersX(set, groups) {
    let x = para(run('정답', { b: true, sz: 30 }), { jc: 'center', after: 40 });
    if (set.problems.some((p) => p.type === '증명')) x += para(run('증명 문제는 ‘증명’으로 표시했습니다.', { sz: 18, color: '555555' }), { jc: 'center', after: 160 });
    x += endSect(1);
    groups.forEach((gr) => { if (gr.sec) x += para(run(gr.sec, { b: true }), { before: 80, keep: true }); gr.items.forEach(({ p, n }) => { x += para(run(`${n}.\t`) + rich(ansOf(p)), { ind: 520, hang: 520, after: 0 }); }); });
    return x;
  }
  /* 그림(문항 그림 → PNG) — opts.figs = { 문항 id: [{ data: Uint8Array, w, h }] } */
  let MEDIA = [], FIGS = {};
  const pic = (f, maxW) => {
    const n = MEDIA.length + 1, rid = 'rIdImg' + n; MEDIA.push({ name: `word/media/image${n}.png`, data: f.data, rid, target: `media/image${n}.png` });
    const k = Math.min(1, maxW / f.w), cx = Math.round(f.w * k * 9525), cy = Math.round(f.h * k * 9525);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="그림 ${n}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  const figX = (p, ind, maxW) => { const fs = FIGS[p.id]; if (!fs || !fs.length) return ''; return para(fs.map((f) => pic(f, maxW)).join(run('   ')), { ind, after: 60 }); };
  function docx(set, kind, opts) {
    opts = opts || {}; kind = kind || 'exam'; NOSEP = !!opts.noSep; HTML = set.fmt === 'html'; MEDIA = []; FIGS = opts.figs || {};
    const S = AC.sheets; const ps = (set.problems || []).map(S.norm); set = Object.assign({}, set, { problems: ps });
    const groups = S.groups(ps), ac = opts.academy || '';
    const tot = set.total || ps.reduce((a, p) => a + (Number(p.points) || 0), 0) || '';
    let body = '';
    if (kind === 'exam') {
      body += para(run(`${ac && !String(set.title).includes(ac) ? ac + ' ' : ''}${set.title || '시험지'}`, { b: true, sz: 36 }), { jc: 'center', after: 40 });
      if (set.subtitle) body += para(run(set.subtitle, { sz: 26 }), { jc: 'center', after: 100 });
      if (set.code) body += para(run('코드 ' + set.code, { sz: 18, color: '666666' }), { jc: 'right', after: 20 });
      body += table([{ w: 2200, xml: para(run('이름:', { sz: 20 }), { after: 0 }) }, { w: 2200, xml: para(run('반:', { sz: 20 }), { after: 0 }) }, { w: 2200, xml: para(run(`점수:        / ${tot}`, { sz: 20 }), { after: 0 }) }], { center: true });
      if (set.notice) body += para(rich(set.notice, { sz: 19 }), { after: 60 });
      body += para('', { bottom: 12, after: 120 });
      if (!groups.length) { body += endSect(1) + para(run('1.  ', { b: true }) + run('문제를 입력하세요.', { color: '999999' }), { ind: 400, hang: 400, before: 60, after: 40 }) + para('', { after: 0 }); }
      groups.forEach((gr) => {
        if (gr.sec) { body += para(run(gr.sec, { b: true, sz: 28 }), { jc: 'center', before: 120, after: 0, keep: true }); if (set.secNotes && set.secNotes[gr.sec]) body += para(run(set.secNotes[gr.sec], { sz: 18, color: '444444' }), { jc: 'center', after: 120 }); }
        body += endSect(1);
        gr.items.forEach(({ p, n }) => {
          body += para(run(`${n}.  `, { b: true }) + rich(p.stem) + (p.points ? run(` [${p.points}점]`, { sz: 18, color: '666666' }) : ''), { ind: 400, hang: 400, before: 60, after: 40, keep: true });
          body += figX(p, 400, 290);
          body += choicesX(p, 400);
          if (p.source) body += para(run(p.source, { sz: 16, color: '333333' }), { jc: 'right', after: 40 });
          const blank = p.type === '서술형' || p.type === '증명' ? 6 : 3; for (let i = 0; i < blank; i++) body += para('', { after: 0 });
        });
        body += endSect(2);
      });
      if (opts.withAnswers) body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' + answersX(set, groups);
    } else {
      body += para(run([ac, set.subject].filter(Boolean).join(' · '), { sz: 18, color: '333333' }), { after: 0 });
      if (set.code) body += para(run('코드 ' + set.code, { sz: 18, color: '666666' }), { jc: 'right', after: 20 });
      body += para(run((set.title || '학습지') + (kind === 'answers' ? ' — 정답' : kind === 'sols' && !/풀이|해설/.test(set.title || '') ? ' — 풀이' : ''), { b: true, sz: 34 }) + (kind === 'answers' ? '' : run('\t이름: ____________', { sz: 20 })), { bottom: 24, tabR: W, after: 160 });
      if (set.subtitle) body += para(run(set.subtitle, { color: '555555' }), { after: 120 });
      if (kind === 'answers') { body += answersX(set, groups); }
      else {
        if (set.concept && (set.concept.title || set.concept.body)) body += para((set.concept.title ? run(set.concept.title + '   ', { b: true }) : '') + rich(set.concept.body), { after: 160 });
        groups.forEach((gr) => {
          if (gr.sec) body += para(run(gr.sec, { b: true, sz: 26 }), { before: 160, after: 60, keep: true });
          gr.items.forEach(({ p, n }) => {
            const tags = [p.unit, p.source].filter(Boolean).map((t) => run(`  [${t}]`, { sz: 17, color: '444444' })).join('');
            body += table([{ w: W, xml: para(run(`${n}.  `, { b: true }) + rich(p.stem) + (p.points ? run(` [${p.points}점]`, { sz: 18, color: '666666' }) : '') + tags, { after: 20 }) + figX(p, 300, 560) + choicesX(p, 300) }]);
            if (kind === 'work') { for (let i = 0; i < 7; i++) body += para('', { after: 0 }); return; }
            if (p.answer && p.type !== '증명') body += para(run('답: ', { b: true }) + rich(ansOf(p), { b: true }), { after: 60 });
            const sols = (p.sols || []).slice(0, 2);
            const solX = (s) => (s.title ? para(run(s.title, { b: true }), { bottom: 8, after: 60 }) : '') + (HTML ? [s.body || ''] : String(s.body || '').split('\n')).map((ln) => para(rich(ln), { after: 30 })).join('');
            if (sols.length === 2) body += table(sols.map((s) => ({ w: 4700, xml: solX(s) })), { gap: 464 });
            else if (sols.length === 1) body += table([{ w: W, xml: solX(sols[0]) }]);
            if (p.note) body += table([{ w: W, left: true, fill: 'F1F1F1', xml: para(run(sols.length > 1 ? '비교  ' : '포인트  ', { b: true }) + rich(p.note), { after: 0 }) }]);
            body += para('', { after: 120 });
          });
        });
      }
    }
    const last = kind === 'exam' || kind === 'answers' ? 2 : 1;
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}${sect(last)}</w:body></w:document>`;
    return pack('word', set.title || '문제지', doc, MEDIA);
  }
  function pack(kindOf, title, doc, media) {
    media = media || [];
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Malgun Gothic" w:hAnsi="Malgun Gothic" w:eastAsia="맑은 고딕" w:cs="Malgun Gothic"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-US" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
    return zip([
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
      { name: 'docProps/core.xml', data: core(title) },
      { name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' + media.map((m) => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.target}"/>`).join('') + '</Relationships>' },
      { name: 'word/styles.xml', data: styles },
      { name: 'word/document.xml', data: doc },
    ].concat(media.map((m) => ({ name: m.name, data: m.data }))));
  }
  const core = (title) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(title)}</dc:title><dc:creator>PAL 아카데미</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`;

  /* ---------- 파워포인트(PPTX) 만들기 ----------
   * deck = { title, subtitle, academy, theme:{bg, accent}, slides:[{title, bullets:[], notes, kind:'title'|'content'|'problem'}] } */
  const EMU = 12700; // 1pt
  function pptx(deck) {
    const NAVY = (deck.theme && deck.theme.bg) || '16284A', ACC = (deck.theme && deck.theme.accent) || 'F5A25D';
    const SW = 12192000, SH = 6858000; let sid = 2;
    const rPr = (o) => `<a:rPr lang="ko-KR" sz="${o.sz || 2400}"${o.b ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${o.color || '1B2B52'}"/></a:solidFill><a:latin typeface="Malgun Gothic"/><a:ea typeface="Malgun Gothic"/></a:rPr>`;
    const rect = (x, y, w, h, fill) => `<p:sp><p:nvSpPr><p:cNvPr id="${sid++}" name="R${sid}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
    const tbox = (x, y, w, h, paras, o) => { o = o || {}; return `<p:sp><p:nvSpPr><p:cNvPr id="${sid++}" name="T${sid}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" rIns="91440" tIns="45720" bIns="45720" anchor="${o.anchor || 't'}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras.map((p) => `<a:p><a:pPr${p.bullet ? ' marL="400050" indent="-400050"' : ''}${o.algn ? ` algn="${o.algn}"` : ''}><a:lnSpc><a:spcPct val="115000"/></a:lnSpc><a:spcBef><a:spcPts val="${p.bullet ? 900 : 0}"/></a:spcBef>${p.bullet ? `<a:buClr><a:srgbClr val="${ACC}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="●"/>` : '<a:buNone/>'}</a:pPr><a:r>${rPr(p)}<a:t>${xe(tex2txt(p.t))}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`; };
    const slides = [];
    // 표지
    slides.push(rect(0, 0, SW, SH, NAVY) + rect(0, SH - 120000, SW, 120000, ACC) + tbox(800000, 1500000, SW - 1600000, 500000, [{ t: deck.academy || '', sz: 2200, b: true, color: ACC }]) + tbox(800000, 2050000, SW - 1600000, 1800000, [{ t: deck.title || '', sz: 4800, b: true, color: 'FFFFFF' }], { anchor: 'b' }) + tbox(800000, 4000000, SW - 1600000, 900000, [{ t: deck.subtitle || '', sz: 2200, color: 'D6DCEA' }]));
    (deck.slides || []).forEach((s, i) => {
      const lines = (s.bullets || []).flatMap((b) => String(b).split('\n')).filter((b) => b.trim());
      const big = s.kind === 'problem';
      let x = rect(0, 0, SW, 1050000, NAVY) + tbox(560000, 160000, SW - 2400000, 760000, [{ t: s.title || '', sz: 3000, b: true, color: 'FFFFFF' }], { anchor: 'ctr' }) + tbox(SW - 1900000, 300000, 1500000, 500000, [{ t: String(i + 2), sz: 1400, color: ACC, b: true }], { algn: 'r', anchor: 'ctr' });
      x += tbox(700000, 1350000, SW - 1400000, SH - 2050000, lines.length ? lines.map((t) => ({ t, sz: big ? 2400 : (lines.length > 6 ? 2000 : 2400), bullet: !big })) : [{ t: '' }]);
      x += tbox(560000, SH - 520000, SW - 1120000, 380000, [{ t: deck.academy || '', sz: 1200, color: '8A93A8' }]);
      slides.push(x);
    });
    const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const tree = (inner) => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${inner}</p:spTree>`;
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const rels = (list) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, t, target]) => `<Relationship Id="${id}" Type="${REL}/${t}" Target="${target}"/>`).join('')}</Relationships>`;
    const theme = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PAL"><a:themeElements><a:clrScheme name="PAL"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="${NAVY}"/></a:dk2><a:lt2><a:srgbClr val="EEF1F7"/></a:lt2><a:accent1><a:srgbClr val="${NAVY}"/></a:accent1><a:accent2><a:srgbClr val="${ACC}"/></a:accent2><a:accent3><a:srgbClr val="7C5CFC"/></a:accent3><a:accent4><a:srgbClr val="2FA67E"/></a:accent4><a:accent5><a:srgbClr val="E0457B"/></a:accent5><a:accent6><a:srgbClr val="3B82F6"/></a:accent6><a:hlink><a:srgbClr val="3B82F6"/></a:hlink><a:folHlink><a:srgbClr val="7C5CFC"/></a:folHlink></a:clrScheme><a:fontScheme name="PAL"><a:majorFont><a:latin typeface="Malgun Gothic"/><a:ea typeface="Malgun Gothic"/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Malgun Gothic"/><a:ea typeface="Malgun Gothic"/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="PAL"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
    const clrMap = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>` },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
      { name: 'docProps/core.xml', data: core(deck.title || '발표') },
      { name: 'ppt/presentation.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 10}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${SW}" cy="${SH}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>` },
      { name: 'ppt/_rels/presentation.xml.rels', data: rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml']].concat(slides.map((_, i) => [`rId${i + 10}`, 'slide', `slides/slide${i + 1}.xml`]))) },
      { name: 'ppt/theme/theme1.xml', data: theme },
      { name: 'ppt/slideMasters/slideMaster1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>${tree('')}</p:cSld>${clrMap}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>` },
      { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]) },
      { name: 'ppt/slideLayouts/slideLayout1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank">${tree('')}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` },
      { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]) },
    ];
    slides.forEach((inner, i) => {
      files.push({ name: `ppt/slides/slide${i + 1}.xml`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld ${NS}><p:cSld>${tree(inner)}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>` });
      files.push({ name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, data: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]) });
    });
    return zip(files);
  }

  /* ---------- 엑셀(XLSX) 만들기 ----------
   * sheet = { name, cols:[너비], rows:[[{v, s:{fill, color, b, sz, align, wrap, border}} | 문자열]], merges:['A1:G1'], heights:{행번호: pt} } */
  const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  function xlsx(sheet) {
    const fonts = ['<font><sz val="11"/><name val="맑은 고딕"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>', '<border><left style="thin"><color rgb="FFC9CEDA"/></left><right style="thin"><color rgb="FFC9CEDA"/></right><top style="thin"><color rgb="FFC9CEDA"/></top><bottom style="thin"><color rgb="FFC9CEDA"/></bottom><diagonal/></border>'], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    const keyOf = {}; const idx = (arr, x) => { let i = arr.indexOf(x); if (i < 0) { arr.push(x); i = arr.length - 1; } return i; };
    const style = (s) => { if (!s) return 0; const k = JSON.stringify(s); if (keyOf[k] !== undefined) return keyOf[k];
      const f = idx(fonts, `<font>${s.b ? '<b/>' : ''}<sz val="${s.sz || 11}"/><color rgb="FF${s.color || '000000'}"/><name val="맑은 고딕"/></font>`);
      const fl = s.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
      const bd = s.border === false ? 0 : 1;
      xfs.push(`<xf numFmtId="0" fontId="${f}" fillId="${fl}" borderId="${bd}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${s.align || 'center'}" vertical="center"${s.wrap !== false ? ' wrapText="1"' : ''}/></xf>`);
      return (keyOf[k] = xfs.length - 1); };
    const rowsX = sheet.rows.map((row, r) => `<row r="${r + 1}"${sheet.heights && sheet.heights[r + 1] ? ` ht="${sheet.heights[r + 1]}" customHeight="1"` : ''}>${row.map((c, k) => { if (c === null || c === undefined) return ''; const o = typeof c === 'object' ? c : { v: c }; const ref = colName(k) + (r + 1), st = style(o.s); return o.v === undefined || o.v === '' ? `<c r="${ref}" s="${st}"/>` : typeof o.v === 'number' ? `<c r="${ref}" s="${st}"><v>${o.v}</v></c>` : `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xe(o.v)}</t></is></c>`; }).join('')}</row>`).join('');
    const ws = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="16.5"/><cols>${(sheet.cols || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rowsX}</sheetData>${sheet.merges && sheet.merges.length ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToHeight="1" fitToWidth="1"/></worksheet>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    return zip([
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xe(String(sheet.name || 'Sheet1').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/worksheets/sheet1.xml', data: ws },
      { name: 'xl/styles.xml', data: styles },
    ]);
  }
  /** 엑셀(xlsx) 첫 시트를 [[셀 글자]] 로 읽기 (시간표 가져오기용) */
  async function readXlsx(file) {
    const files = await unzip(await file.arrayBuffer()), dec = new TextDecoder();
    const ss = files['xl/sharedStrings.xml'] ? Array.from(new DOMParser().parseFromString(dec.decode(await files['xl/sharedStrings.xml']()), 'application/xml').getElementsByTagName('si')).map((si) => Array.from(si.getElementsByTagName('t')).map((t) => t.textContent).join('')) : [];
    const name = Object.keys(files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0]; if (!name) throw new Error('시트를 찾지 못했어요.');
    const doc = new DOMParser().parseFromString(dec.decode(await files[name]()), 'application/xml'); const out = [];
    Array.from(doc.getElementsByTagName('c')).forEach((c) => { const ref = c.getAttribute('r') || ''; const m = /^([A-Z]+)(\d+)$/.exec(ref); if (!m) return; const col = [...m[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1, row = Number(m[2]) - 1; const t = c.getAttribute('t'); const v = c.getElementsByTagName('v')[0]; let val = t === 's' ? ss[Number(v && v.textContent)] : t === 'inlineStr' ? Array.from(c.getElementsByTagName('t')).map((x) => x.textContent).join('') : v ? v.textContent : ''; (out[row] = out[row] || [])[col] = val; });
    return out.map((r) => Array.from(r || [], (x) => (x === undefined ? '' : x)));
  }

  AC.office = { zip, unzip, crc32, readText, readXlsx, splitProblems, tex2txt, docx, pptx, xlsx, colName };
})(window);

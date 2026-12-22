/* PAL 파일 → 글 바꾸기 (브라우저 안에서만 · 서버에 올리지 않아요)
 *   PalFileText.extract(file, { onProgress(msg) }) → Promise<{ text, kind, notes[] }>
 *   받는 것: 글(txt md csv tsv json html xml rtf) · 워드(docx) · 파워포인트(pptx) · 엑셀(xlsx) · 한글(hwpx · hwp) · 오픈오피스(odt odp ods)
 *            · PDF(글자가 있으면 그대로, 스캔본이면 글자 읽기) · 사진/그림(png jpg jpeg webp gif bmp — 글자 읽기)
 *   못 받는 것: 구형 doc · ppt · xls(→ 새 형식으로 저장), 소리 · 영상(mp3 mp4 mkv …: 글이 없는 파일)
 * 글자 읽기(OCR)는 /paledubook/vendor/tesseract(한국어+영어), PDF 는 /palacademy/vendor/pdfjs 를 써요(같은 사이트 안 파일).
 * 시험: node js/tests/pal-filetext.test.mjs */
(function (g) {
  'use strict';
  const MB = 1048576, MAX_FILE = 60 * MB, MAX_TEXT = 200000;
  const KINDS = { text: ['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'rtf', 'log', 'tex'], docx: ['docx', 'dotx', 'docm'], pptx: ['pptx', 'potx', 'ppsx', 'pptm'], xlsx: ['xlsx', 'xltx', 'xlsm'], odf: ['odt', 'odp', 'ods'], hwpx: ['hwpx'], hwp: ['hwp'], pdf: ['pdf'], image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tif', 'tiff', 'avif'], legacy: ['doc', 'ppt', 'xls', 'dot', 'pps'], media: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'mp4', 'mkv', 'mov', 'avi', 'webm', 'wmv'] };
  const extOf = (name) => { const m = /\.([A-Za-z0-9]+)$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; };
  const kindOf = (name, type) => { const e = extOf(name); for (const k of Object.keys(KINDS)) if (KINDS[k].includes(e)) return k; if (/^image\//.test(type || '')) return 'image'; if (/^(audio|video)\//.test(type || '')) return 'media'; if (/^text\//.test(type || '')) return 'text'; return ''; };
  /** input accept 에 넣을 확장자 목록 (못 읽는 형식은 빼요) */
  const ACCEPT = [].concat(KINDS.text, KINDS.docx, KINDS.pptx, KINDS.xlsx, KINDS.odf, KINDS.hwpx, KINDS.hwp, KINDS.pdf, KINDS.image).map((e) => '.' + e).join(',');

  /* ---------- 공통 ---------- */
  const dec = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-fA-F]+);/g, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, '&');
  const tidy = (t) => String(t).replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const u16 = (b, o) => b[o] | (b[o + 1] << 8), u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  async function inflateRaw(u8) { const r = new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))); return new Uint8Array(await r.arrayBuffer()); }
  /** 글 파일: UTF-8 이 아니면 한국어 윈도우 글(CP949)로 읽어요 */
  function decodeText(u8) {
    if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) u8 = u8.subarray(3);
    if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2));
    if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { try { return new TextDecoder('euc-kr').decode(u8); } catch (e2) { return new TextDecoder('utf-8').decode(u8); } }
  }

  /* ---------- 압축 파일(zip) 읽기 — docx pptx xlsx odt hwpx 가 모두 zip 이에요 ---------- */
  async function unzip(u8) {
    let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 5 && u8[i + 3] === 6) { e = i; break; }
    if (e < 0) throw new Error('압축 파일 형식이 아니에요(깨졌거나 암호가 걸린 파일일 수 있어요)');
    const n = u16(u8, e + 10); let p = u32(u8, e + 16); const files = new Map(), jobs = [];
    for (let k = 0; k < n; k++) {
      if (u32(u8, p) !== 0x02014b50) break;
      const method = u16(u8, p + 10), csize = u32(u8, p + 20), nl = u16(u8, p + 28), xl = u16(u8, p + 30), cl = u16(u8, p + 32), off = u32(u8, p + 42), name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl; if (name.endsWith('/')) continue;
      const lo = off + 30 + u16(u8, off + 26) + u16(u8, off + 28), data = u8.subarray(lo, lo + csize);
      jobs.push((async () => { if (method === 0) files.set(name, data); else if (method === 8) files.set(name, await inflateRaw(data)); })());
    }
    await Promise.all(jobs); return files;
  }
  const str = (files, name) => (files.has(name) ? new TextDecoder().decode(files.get(name)) : '');
  const byNum = (a, b) => (parseInt(/(\d+)\D*$/.exec(a)[1], 10) || 0) - (parseInt(/(\d+)\D*$/.exec(b)[1], 10) || 0);

  /* ---------- 문서별 글 뽑기 (XML 을 글자 단위로 훑어요) ---------- */
  function docxText(files) {
    const xml = str(files, 'word/document.xml'); if (!xml) throw new Error('워드 문서 안에서 본문을 찾지 못했어요');
    let out = ''; const re = /<(w:t|m:t)(?:\s[^>]*)?>([^<]*)<\/\1>|<\/w:p>|<w:tab\/>|<w:br\/>|<\/w:tc>|<\/w:tr>/g; let m;
    while ((m = re.exec(xml))) { if (m[2] !== undefined) out += dec(m[2]); else if (m[0] === '</w:p>' || m[0] === '<w:br/>') out += '\n'; else if (m[0] === '</w:tc>') out = out.replace(/\n$/, '') + '\t'; else if (m[0] === '</w:tr>') out = out.replace(/\t$/, '') + '\n'; else out += '\t'; }
    return out;
  }
  function pptxText(files) {
    const slides = Array.from(files.keys()).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort(byNum); if (!slides.length) throw new Error('슬라이드를 찾지 못했어요');
    return slides.map((k, i) => { let out = ''; const re = /<a:t>([^<]*)<\/a:t>|<\/a:p>/g; let m; const xml = str(files, k); while ((m = re.exec(xml))) out += m[1] !== undefined ? dec(m[1]) : '\n'; return `[슬라이드 ${i + 1}]\n${out}`; }).join('\n');
  }
  function xlsxText(files) {
    const sst = []; const sx = str(files, 'xl/sharedStrings.xml'); (sx.match(/<si>[\s\S]*?<\/si>/g) || []).forEach((si) => sst.push(dec((si.match(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join(''))));
    const names = []; (str(files, 'xl/workbook.xml').match(/<sheet\b[^>]*>/g) || []).forEach((s) => { const n = /name="([^"]*)"/.exec(s); names.push(n ? dec(n[1]) : ''); });
    const sheets = Array.from(files.keys()).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort(byNum); if (!sheets.length) throw new Error('엑셀 시트를 찾지 못했어요');
    return sheets.map((k, i) => { const xml = str(files, k), rows = [];
      (xml.match(/<row\b[\s\S]*?<\/row>/g) || []).forEach((row) => { const cells = []; const re = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let m;
        while ((m = re.exec(row))) { const attr = m[1], body = m[2] || '', t = /\bt="(\w+)"/.exec(attr), r = /\br="([A-Z]+)\d+"/.exec(attr); let v = '';
          if (t && t[1] === 's') { const x = /<v>([^<]*)<\/v>/.exec(body); v = x ? sst[Number(x[1])] || '' : ''; } else if (t && t[1] === 'inlineStr') v = dec((body.match(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g) || []).map((x) => x.replace(/<[^>]+>/g, '')).join('')); else { const x = /<v>([^<]*)<\/v>/.exec(body); v = x ? dec(x[1]) : ''; }
          const col = r ? r[1].split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1 : cells.length; while (cells.length < col) cells.push(''); cells[col] = v; }
        if (cells.some((c) => c !== '')) rows.push(cells.join('\t').replace(/\t+$/, '')); });
      return (sheets.length > 1 ? `[시트 ${names[i] || i + 1}]\n` : '') + rows.join('\n'); }).join('\n\n');
  }
  function odfText(files) {
    const xml = str(files, 'content.xml'); if (!xml) throw new Error('오픈오피스 문서 안에서 본문을 찾지 못했어요');
    return dec(xml.replace(/<text:s(?:\s+text:c="(\d+)")?\s*\/>/g, (m, c) => ' '.repeat(Number(c) || 1)).replace(/<text:tab\/>|<\/table:table-cell>/g, '\t').replace(/<text:line-break\/>|<\/text:p>|<\/text:h>|<\/table:table-row>/g, '\n').replace(/<[^>]+>/g, ''));
  }
  function hwpxText(files) {
    const secs = Array.from(files.keys()).filter((k) => /^Contents\/section\d+\.xml$/i.test(k)).sort(byNum); if (!secs.length) throw new Error('한글(hwpx) 문서 안에서 본문을 찾지 못했어요');
    return secs.map((k) => { let out = ''; const re = /<hp:t(?:\s[^>]*)?>([\s\S]*?)<\/hp:t>|<hp:script>([\s\S]*?)<\/hp:script>|<hp:tab\/>|<\/hp:p>/g; let m; const xml = str(files, k);
      while ((m = re.exec(xml))) { if (m[1] !== undefined) out += dec(m[1].replace(/<hp:tab\/>/g, '\t').replace(/<[^>]+>/g, '')); else if (m[2] !== undefined) out += ' [수식: ' + dec(m[2]).trim() + '] '; else if (m[0] === '<hp:tab/>') out += '\t'; else out += '\n'; }
      return out; }).join('\n');
  }
  function htmlText(s) { return dec(String(s).replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<\/t[dh]>/gi, '\t').replace(/<[^>]+>/g, '')); }
  function rtfText(s) { return String(s).replace(/\\par[d]? ?/g, '\n').replace(/\\tab/g, '\t').replace(/\\'([0-9a-f]{2})/gi, (m, h) => { try { return new TextDecoder('euc-kr').decode(new Uint8Array([parseInt(h, 16)])); } catch (e) { return ''; } }).replace(/\\u(-?\d+)\??/g, (m, n) => String.fromCharCode(Number(n) < 0 ? Number(n) + 65536 : Number(n))).replace(/\{\\\*[^{}]*\}/g, '').replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, ''); }

  /* ---------- 한글 hwp (옛 형식, OLE 복합 문서) ---------- */
  function cfbOpen(b) {
    const SIG = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]; if (b.length < 512 || SIG.some((x, i) => b[i] !== x)) throw new Error('한글(hwp) 파일 형식이 아니에요');
    const ss = 1 << u16(b, 30), ms = 1 << u16(b, 32), dirStart = u32(b, 48), cutoff = u32(b, 56), mfStart = u32(b, 60), nDifat = u32(b, 72); let difatStart = u32(b, 68);
    const sec = (i) => b.subarray((i + 1) * ss, (i + 2) * ss), FREE = 0xFFFFFFFF, END = 0xFFFFFFFE;
    const difat = []; for (let i = 0; i < 109; i++) { const v = u32(b, 76 + i * 4); if (v !== FREE) difat.push(v); }
    for (let k = 0, s = difatStart; k < nDifat && s < 0xFFFFFFF0; k++) { const d = sec(s); for (let i = 0; i < ss / 4 - 1; i++) { const v = u32(d, i * 4); if (v !== FREE) difat.push(v); } s = u32(d, ss - 4); }
    const fat = []; difat.forEach((s) => { const d = sec(s); for (let i = 0; i < ss / 4; i++) fat.push(u32(d, i * 4)); });
    const chain = (s, tbl) => { const out = []; const seen = new Set(); while (s < 0xFFFFFFF0 && !seen.has(s) && out.length < 1e6) { seen.add(s); out.push(s); s = tbl[s]; } return out; };
    const concat = (parts, size) => { const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; parts.forEach((p) => { out.set(p, o); o += p.length; }); return size === undefined ? out : out.subarray(0, size); };
    const readBig = (s, size) => concat(chain(s, fat).map(sec), size);
    const dirBytes = readBig(dirStart), ents = []; for (let i = 0; i + 128 <= dirBytes.length; i += 128) { const nl = u16(dirBytes, i + 64); ents.push({ name: new TextDecoder('utf-16le').decode(dirBytes.subarray(i, i + Math.max(0, nl - 2))), type: dirBytes[i + 66], left: u32(dirBytes, i + 68), right: u32(dirBytes, i + 72), child: u32(dirBytes, i + 76), start: u32(dirBytes, i + 116), size: u32(dirBytes, i + 120) }); }
    let mini = null, miniFat = null;
    const readMini = (s, size) => { if (!mini) { mini = readBig(ents[0].start, ents[0].size); const mf = readBig(mfStart); miniFat = []; for (let i = 0; i + 4 <= mf.length; i += 4) miniFat.push(u32(mf, i)); } return concat(chain(s, miniFat).map((x) => mini.subarray(x * ms, (x + 1) * ms)), size); };
    const read = (e) => (e.size < cutoff ? readMini(e.start, e.size) : readBig(e.start, e.size));
    const kids = (i) => { const out = []; const walk = (x) => { if (x === 0xFFFFFFFF || x >= ents.length || out.length > 2000) return; walk(ents[x].left); out.push(x); walk(ents[x].right); }; walk(ents[i].child); return out; };
    return { ents, read, kids };
  }
  async function hwpText(u8) {
    const c = cfbOpen(u8), root = c.ents[0], top = c.kids(0).map((i) => c.ents[i]);
    const head = top.find((e) => e.name === 'FileHeader'); const flags = head ? u32(c.read(head), 36) : 1;
    if (flags & 2) throw new Error('암호가 걸린 한글 파일은 읽을 수 없어요(암호를 풀고 저장한 파일을 올려 주세요)');
    const body = top.find((e) => e.name === 'BodyText' && e.type === 1); if (!body) throw new Error('한글 본문을 찾지 못했어요(배포용 문서이거나 손상된 파일일 수 있어요)');
    const secs = c.kids(c.ents.indexOf(body)).map((i) => c.ents[i]).filter((e) => /^Section\d+$/.test(e.name)).sort((a, b) => byNum(a.name, b.name)); let out = '';
    for (const e of secs) {
      let d = c.read(e); if (flags & 1) d = await inflateRaw(d);
      for (let p = 0; p + 4 <= d.length;) {
        const h = u32(d, p); p += 4; const tag = h & 0x3ff; let size = h >>> 20; if (size === 0xfff) { size = u32(d, p); p += 4; }
        if (tag === 67) { // 문단 글자
          const t = d.subarray(p, p + size); let i = 0;
          while (i + 2 <= t.length) { const ch = u16(t, i);
            if (ch >= 32) { out += String.fromCharCode(ch); i += 2; } else if (ch === 13 || ch === 10) { out += '\n'; i += 2; } else if (ch === 9) { out += '\t'; i += 16; } else if (ch === 24) { out += '-'; i += 2; } else if (ch === 30 || ch === 31) { out += ' '; i += 2; } else if (ch === 0 || (ch >= 25 && ch <= 29)) i += 2; else i += 16; }
        }
        p += size;
      }
    }
    return out;
  }

  /* ---------- 사진 · 스캔 PDF 글자 읽기 (Tesseract, 한국어+영어) ---------- */
  const V = '/paledubook/vendor/tesseract/'; let wp = null, onLog = null;
  const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('글자 읽기 도구를 불러오지 못했어요')); document.head.append(s); });
  function ocrWorker() { if (!wp) { wp = (async () => { if (!g.Tesseract) await loadScript(V + 'tesseract.min.js'); return g.Tesseract.createWorker(['kor', 'eng'], 1, { workerPath: V + 'worker.min.js', corePath: V, langPath: V + 'lang', gzip: true, logger: (m) => onLog && onLog(m) }); })(); wp.catch(() => { wp = null; }); } return wp; }
  /** 그림자 · 누런 종이 펴기 + 작은 글자 키우기 (paledubook/js/ocr.js 의 prep 과 같은 방식) */
  function prep(src) {
    const w0 = src.width, h0 = src.height; let k = 1; if (w0 < 1600) k = Math.min(3, 1800 / w0); else if (w0 > 3000) k = 2600 / w0;
    const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k)), cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high'; cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(src, 0, 0, w, h);
    const im = cx.getImageData(0, 0, w, h), d = im.data, gr = new Uint8ClampedArray(w * h); for (let i = 0, j = 0; i < d.length; i += 4, j++) gr[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    const C = 24, gw = Math.ceil(w / C), gh = Math.ceil(h / C), bg = new Float32Array(gw * gh), hist = new Uint32Array(256);
    for (let by = 0; by < gh; by++) for (let bx = 0; bx < gw; bx++) { hist.fill(0); let n = 0; const y1 = Math.min(h, (by + 1) * C), x1 = Math.min(w, (bx + 1) * C); for (let y = by * C; y < y1; y++) for (let x = bx * C; x < x1; x++) { hist[gr[y * w + x]]++; n++; } let acc = 0, t = Math.floor(n * 0.9), v = 255; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > t) { v = i; break; } } bg[by * gw + bx] = v; }
    let a = bg; const sm = new Float32Array(gw * gh); for (let r = 0; r < 2; r++) { for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) { s += a[yy * gw + xx]; c++; } } sm[y * gw + x] = s / c; } a = Float32Array.from(sm); }
    const out = cx.createImageData(w, h), o = out.data;
    for (let y = 0; y < h; y++) { const fy = Math.min(gh - 1, Math.max(0, y / C - 0.5)), y0 = Math.floor(fy), y1b = Math.min(gh - 1, y0 + 1), ty = fy - y0; for (let x = 0; x < w; x++) { const fx = Math.min(gw - 1, Math.max(0, x / C - 0.5)), x0 = Math.floor(fx), x1b = Math.min(gw - 1, x0 + 1), tx = fx - x0; const b = (a[y0 * gw + x0] * (1 - tx) + a[y0 * gw + x1b] * tx) * (1 - ty) + (a[y1b * gw + x0] * (1 - tx) + a[y1b * gw + x1b] * tx) * ty; let v = (gr[y * w + x] / Math.max(40, b)) * 255; v = v >= 255 ? 255 : v < 0 ? 0 : v; v = v < 160 ? v * 0.75 : v; const j = (y * w + x) * 4; o[j] = o[j + 1] = o[j + 2] = v; o[j + 3] = 255; } }
    cx.putImageData(out, 0, 0); return cv;
  }
  /** 글자 읽기가 ①②③ 을 @ · © · (3) · B 처럼 읽은 줄을 번호 순서대로 ①②③… 로 바로잡아요(한 줄에 표시가 3개 이상일 때만) */
  const MARKTOK = /(^|\s)(?:@[A-Z]?|[©®]|\(\s*[0-9BDOQ]\s*\)|[0-9BDOQ]\)|[①-⑦])(?=\s|$)/g;
  function fixMarks(text) { return String(text).split('\n').map((ln) => { const n = (ln.match(MARKTOK) || []).length; if (n < 3 || n > 7) return ln; let i = 0; return ln.replace(MARKTOK, (m, pre) => pre + '①②③④⑤⑥⑦'[i++]); }).join('\n'); }
  async function ocr(canvas, log) { onLog = log; const w = await ocrWorker(); const r = await w.recognize(prep(canvas)); onLog = null; return fixMarks(String(r.data.text || '').replace(/[|¦]/g, ' ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")); }
  const imgCanvas = (blob) => new Promise((res, rej) => { const url = URL.createObjectURL(blob), im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); URL.revokeObjectURL(url); res(c); }; im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('그림을 읽지 못했어요(지원하지 않는 형식일 수 있어요)')); }; im.src = url; });
  async function pdfText(u8, progress, notes) {
    const pdfjs = await import('/palacademy/vendor/pdfjs/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = '/palacademy/vendor/pdfjs/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: u8.slice(), cMapUrl: '/palacademy/vendor/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/palacademy/vendor/pdfjs/standard_fonts/' }).promise;
    const N = Math.min(doc.numPages, 60); if (doc.numPages > N) notes.push(`PDF 가 ${doc.numPages}쪽이라 앞 ${N}쪽만 읽었어요`); let out = '', scanned = 0;
    for (let i = 1; i <= N; i++) {
      progress(`PDF ${i} / ${N}쪽 읽는 중…`); const page = await doc.getPage(i), tc = await page.getTextContent(), rows = new Map();
      tc.items.forEach((it) => { if (!it.str) return; const y = Math.round(it.transform[5] / 3); (rows.get(y) || rows.set(y, []).get(y)).push([it.transform[4], it.str]); });
      let t = Array.from(rows.entries()).sort((a, b) => b[0] - a[0]).map(([, r]) => r.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(' ')).join('\n');
      if (t.replace(/\s/g, '').length < 20 && scanned < 15) { scanned++; const vp = page.getViewport({ scale: 2 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; progress(`PDF ${i} / ${N}쪽은 스캔본이라 글자를 읽는 중…`); t = await ocr(c, (m) => progress(`PDF ${i}쪽 글자 읽기 ${m.progress ? Math.round(m.progress * 100) + '%' : ''}`)); }
      out += `\n${t}\n`;
    }
    if (scanned) notes.push(`스캔본 ${scanned}쪽은 글자 읽기로 가져왔어요. 수식·표는 틀릴 수 있으니 꼭 확인해 주세요`);
    return out;
  }

  /* ---------- 진입점 ---------- */
  async function extract(file, opt) {
    const progress = (opt && opt.onProgress) || (() => {}), notes = [], kind = kindOf(file.name, file.type);
    if (!kind) throw new Error('지원하지 않는 파일 형식이에요. (가능: ' + ACCEPT.replace(/\./g, '') + ')');
    if (kind === 'media') throw new Error('소리·영상 파일은 글이 없어서 문제로 바꿀 수 없어요. 내용을 글이나 사진·PDF로 정리해 올려 주세요.');
    if (kind === 'legacy') throw new Error('옛 형식(' + extOf(file.name) + ')은 읽지 못해요. 워드/파워포인트/엑셀에서 "다른 이름으로 저장"으로 docx · pptx · xlsx 또는 PDF 로 저장해 올려 주세요.');
    if (file.size > MAX_FILE) throw new Error('파일이 너무 커요(' + Math.round(MAX_FILE / MB) + 'MB 이하)');
    progress('파일 읽는 중…'); const u8 = new Uint8Array(await file.arrayBuffer()); let text = '';
    if (kind === 'text') { const raw = decodeText(u8), e = extOf(file.name); text = /^(html?|xml)$/.test(e) ? htmlText(raw) : e === 'rtf' ? rtfText(raw) : raw; }
    else if (kind === 'hwp') { progress('한글 문서 여는 중…'); text = await hwpText(u8); notes.push('한글(hwp)의 수식·표·그림은 가져오지 못해요. 글만 가져왔어요'); }
    else if (kind === 'pdf') text = await pdfText(u8, progress, notes);
    else if (kind === 'image') { progress('글자 읽는 중…'); text = await ocr(await imgCanvas(file), (m) => progress('글자 읽는 중 ' + (m.progress ? Math.round(m.progress * 100) + '%' : (/load|init/.test(m.status || '') ? '(도구 준비)' : '')))); notes.push('사진에서 읽은 글이라 틀린 글자가 있을 수 있어요. 수식·표·손글씨는 특히 약해요. 꼭 확인해 주세요'); }
    else { progress('문서 여는 중…'); const files = await unzip(u8); text = kind === 'docx' ? docxText(files) : kind === 'pptx' ? pptxText(files) : kind === 'xlsx' ? xlsxText(files) : kind === 'odf' ? odfText(files) : hwpxText(files); if (kind === 'docx' || kind === 'pptx') notes.push('수식·그림은 글로만 가져와요(그림은 빠져요)'); }
    text = tidy(text); if (!text) throw new Error('읽을 수 있는 글이 없어요' + (kind === 'pdf' || kind === 'image' ? ' (글자가 너무 흐리거나 그림뿐일 수 있어요)' : ''));
    if (text.length > MAX_TEXT) { text = text.slice(0, MAX_TEXT); notes.push('글이 너무 길어 앞부분 ' + MAX_TEXT.toLocaleString() + '자만 가져왔어요'); }
    return { text, kind, notes };
  }
  const api = { extract, kindOf, ACCEPT, KINDS, _t: { fixMarks, unzip, docxText, pptxText, xlsxText, odfText, hwpxText, hwpText, htmlText, rtfText, decodeText, cfbOpen } };
  g.PalFileText = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

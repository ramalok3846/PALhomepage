// PAL Design - 파일 가져오기
// HWP · HWPX · DOCX · PPTX · XLSX · PDF · 텍스트류 · 이미지/SVG · 오디오/비디오를
// 디자인 페이지(텍스트 상자 + 이미지)로 바꿔 줍니다. 전부 브라우저 안에서 처리하고 서버로 보내지 않아요.
//
// 결과 형식: { title, w, h, pages:[{id,bg,els}], assets:{id:dataURL}, notes:[문자열] }

import { newEl, uid, ensureFontsCss, FONTS } from './shapes.js';

export const MEDIA_MAX_BYTES = 4.5 * 1024 * 1024;

export const ACCEPT =
  'image/*,.svg,.hwp,.hwpx,.docx,.pptx,.xlsx,.pdf,.txt,.md,.csv,.tsv,.json,.log,.html,.htm,audio/*,video/*,.mp3,.wav,.m4a,.ogg,.mp4,.webm,.mov';

export const SUPPORT_TEXT =
  '이미지 · SVG · HWP/HWPX · Word(.docx) · PowerPoint(.pptx) · Excel(.xlsx) · PDF · 텍스트(txt, md, csv, html) · 오디오/비디오(mp3, mp4 등)';

const ext = (f) => ((f.name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';

export function fileKind(f) {
  const e = ext(f);
  const t = f.type || '';
  if (e === 'hwp') return 'hwp';
  if (e === 'hwpx') return 'hwpx';
  if (e === 'docx') return 'docx';
  if (e === 'pptx') return 'pptx';
  if (e === 'xlsx') return 'xlsx';
  if (e === 'pdf' || t === 'application/pdf') return 'pdf';
  if (['doc', 'ppt', 'xls', 'rtf', 'odt'].includes(e)) return 'legacy';
  if (t.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'ogg', 'aac', 'flac'].includes(e)) return 'audio';
  if (t.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v', 'ogv'].includes(e)) return 'video';
  if (t.startsWith('image/') || ['svg', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif'].includes(e)) return 'image';
  if (['txt', 'md', 'csv', 'tsv', 'json', 'log', 'html', 'htm', 'xml'].includes(e) || t.startsWith('text/')) return 'text';
  return 'unknown';
}

// ================================================================ 바이트 도구
const td16 = new TextDecoder('utf-16le');
const td8 = new TextDecoder('utf-8');
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

export async function inflateRaw(u8) {
  const ds = new DecompressionStream('deflate-raw');
  const w = ds.writable.getWriter();
  w.write(u8).catch(() => {});
  w.close().catch(() => {});
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

// ---------------------------------------------------------------- ZIP 읽기 (docx/pptx/xlsx/hwpx 공용)
export function readZip(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 5 && b[i + 3] === 6) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('올바른 압축 문서(zip) 형식이 아니에요.');
  const n = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  const entries = new Map();
  for (let i = 0; i < n; i++) {
    if (u32(b, p) !== 0x02014b50) break;
    const method = u16(b, p + 10);
    const csize = u32(b, p + 20);
    const usize = u32(b, p + 24);
    const nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32);
    const off = u32(b, p + 42);
    const flags = u16(b, p + 8);
    const name = td8.decode(b.subarray(p + 46, p + 46 + nl));
    entries.set(name, { method, csize, usize, off, enc: !!(flags & 1) });
    p += 46 + nl + xl + cl;
  }
  const zip = {
    names: () => Array.from(entries.keys()),
    has: (name) => entries.has(name),
    async bytes(name) {
      const e = entries.get(name);
      if (!e) return null;
      if (e.enc) throw new Error('암호가 걸린 문서는 열 수 없어요.');
      const nl = u16(b, e.off + 26), xl = u16(b, e.off + 28);
      const start = e.off + 30 + nl + xl;
      const raw = b.subarray(start, start + e.csize);
      if (e.method === 0) return raw;
      if (e.method === 8) return inflateRaw(raw);
      throw new Error('지원하지 않는 압축 방식이에요.');
    },
    async text(name) {
      const r = await zip.bytes(name);
      return r ? td8.decode(r) : null;
    },
    async xml(name) {
      const t = await zip.text(name);
      if (t == null) return null;
      const d = new DOMParser().parseFromString(t.replace(/^﻿/, ''), 'application/xml');
      if (d.getElementsByTagName('parsererror').length) return null;
      return d;
    },
  };
  return zip;
}

// ---------------------------------------------------------------- CFB (HWP 5.x 가 쓰는 OLE 컨테이너) 읽기
export function readCfb(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const sig = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (b.length < 512 || sig.some((v, i) => b[i] !== v)) throw new Error('HWP 5.x 형식(OLE)이 아니에요.');
  const ss = 1 << u16(b, 0x1e);
  const mss = 1 << u16(b, 0x20);
  const nFat = u32(b, 0x2c);
  const dirStart = u32(b, 0x30);
  const cutoff = u32(b, 0x38) || 4096;
  const miniFatStart = u32(b, 0x3c);
  const nMiniFat = u32(b, 0x40);
  const difatStart = u32(b, 0x44);
  const nDifat = u32(b, 0x48);
  const ENDC = 0xfffffffe;
  const sec = (i) => {
    const o = (i + 1) * ss;
    return b.subarray(o, o + ss);
  };
  // DIFAT → FAT 섹터 목록
  const fatSecs = [];
  for (let i = 0; i < 109 && fatSecs.length < nFat; i++) {
    const v = u32(b, 0x4c + i * 4);
    if (v < 0xfffffffa) fatSecs.push(v);
  }
  let dsec = difatStart;
  for (let k = 0; k < nDifat && dsec < 0xfffffffa; k++) {
    const s = sec(dsec);
    for (let i = 0; i < ss / 4 - 1 && fatSecs.length < nFat; i++) {
      const v = u32(s, i * 4);
      if (v < 0xfffffffa) fatSecs.push(v);
    }
    dsec = u32(s, ss - 4);
  }
  const fat = [];
  fatSecs.forEach((fs) => {
    const s = sec(fs);
    for (let i = 0; i < ss / 4; i++) fat.push(u32(s, i * 4));
  });
  const chain = (start, table) => {
    const out = [];
    let c = start;
    let guard = 0;
    while (c < 0xfffffffa && c !== ENDC && guard++ < 1e6) {
      out.push(c);
      c = table[c];
      if (c === undefined) break;
    }
    return out;
  };
  const readChain = (start, size) => {
    const ids = chain(start, fat);
    const out = new Uint8Array(ids.length * ss);
    ids.forEach((id, i) => out.set(sec(id), i * ss));
    return size == null ? out : out.subarray(0, size);
  };
  // 디렉터리
  const dirBytes = readChain(dirStart);
  const ents = [];
  for (let o = 0; o + 128 <= dirBytes.length; o += 128) {
    const nl = u16(dirBytes, o + 64);
    const name = td16.decode(dirBytes.subarray(o, o + Math.max(0, nl - 2)));
    ents.push({
      name,
      type: dirBytes[o + 66],
      left: u32(dirBytes, o + 68),
      right: u32(dirBytes, o + 72),
      child: u32(dirBytes, o + 76),
      start: u32(dirBytes, o + 116),
      size: u32(dirBytes, o + 120),
    });
  }
  // 미니 스트림
  const root = ents[0];
  let miniStream = null;
  let miniFat = null;
  const ensureMini = () => {
    if (miniStream) return;
    miniStream = readChain(root.start, root.size);
    const mf = readChain(miniFatStart, nMiniFat * ss);
    miniFat = [];
    for (let i = 0; i + 4 <= mf.length; i += 4) miniFat.push(u32(mf, i));
  };
  const read = (e) => {
    if (e.size < cutoff) {
      ensureMini();
      const ids = chain(e.start, miniFat);
      const out = new Uint8Array(ids.length * mss);
      ids.forEach((id, i) => out.set(miniStream.subarray(id * mss, id * mss + mss), i * mss));
      return out.subarray(0, e.size);
    }
    return readChain(e.start, e.size);
  };
  // 경로 만들기 (형제 트리 순회)
  const files = new Map();
  const walk = (idx, prefix) => {
    if (idx >= ents.length || idx === 0xffffffff) return;
    const stack = [idx];
    const seen = new Set();
    while (stack.length) {
      const i = stack.pop();
      if (i >= ents.length || seen.has(i)) continue;
      seen.add(i);
      const e = ents[i];
      if (e.left < ents.length) stack.push(e.left);
      if (e.right < ents.length) stack.push(e.right);
      const path = prefix + e.name;
      if (e.type === 2) files.set(path, e);
      else if (e.type === 1 && e.child < ents.length) walk(e.child, path + '/');
    }
  };
  walk(root.child, '');
  return {
    names: () => Array.from(files.keys()),
    has: (n) => files.has(n),
    bytes: (n) => (files.has(n) ? read(files.get(n)) : null),
  };
}

// ================================================================ 블록 → 페이지 배치
// 블록: {t:'p', text, pt, bold, align, color} | {t:'img', src, w, h} | {t:'pb'}
const A4 = { w: 1240, h: 1754 };
const PX_PER_PT = 1240 / 595;

let _mctx = null;
function measurer() {
  if (!_mctx) _mctx = document.createElement('canvas').getContext('2d');
  return _mctx;
}

function wrapLines(text, size, bold, width) {
  const ctx = measurer();
  ctx.font = `${bold ? 700 : 400} ${size}px "Noto Sans KR", sans-serif`;
  const lines = [];
  const paras = String(text).split('\n');
  for (let pi = 0; pi < paras.length; pi++) {
    const para = paras[pi];
    const nl = pi < paras.length - 1 ? '\n' : '';
    if (!para) {
      lines.push(nl);
      continue;
    }
    const tokens = para.match(/\S+\s*|\s+/g) || [para];
    let cur = '';
    const flush = () => {
      lines.push(cur);
      cur = '';
    };
    for (const tk of tokens) {
      if (ctx.measureText((cur + tk).replace(/\s+$/, '')).width <= width) {
        cur += tk;
        continue;
      }
      if (cur) flush();
      if (ctx.measureText(tk.replace(/\s+$/, '')).width <= width) {
        cur = tk;
        continue;
      }
      for (const ch of tk) {
        if (ctx.measureText(cur + ch).width > width && cur) flush();
        cur += ch;
      }
    }
    if (cur || !lines.length) lines.push(cur + nl);
    else if (nl && lines.length) lines[lines.length - 1] += nl;
  }
  return lines;
}

const LH = 1.5;

export async function layoutBlocks(blocks, opts = {}) {
  const W = opts.w || A4.w, H = opts.h || A4.h;
  const M = Math.round(W * 0.075);
  const CW = W - M * 2;
  ensureFontsCss();
  try {
    await Promise.race([document.fonts.load('26px "Noto Sans KR"'), new Promise((r) => setTimeout(r, 2500))]);
  } catch (_) {}
  const pages = [];
  const assets = {};
  let page = null, y = 0;
  const newPage = () => {
    page = { id: 'p' + uid(6), bg: { fill: '#ffffff' }, els: [] };
    pages.push(page);
    y = M;
  };
  newPage();
  for (const bl of blocks) {
    if (bl.t === 'pb') {
      if (page.els.length) newPage();
      continue;
    }
    if (bl.t === 'img') {
      let w = Math.min(CW, bl.w), hgt = (w / bl.w) * bl.h;
      const maxH = H * 0.55;
      if (hgt > maxH) {
        hgt = maxH;
        w = (hgt / bl.h) * bl.w;
      }
      if (y + hgt > H - M && page.els.length) newPage();
      const id = 'a' + uid(8);
      assets[id] = bl.src;
      page.els.push(newEl('image', { img: id, x: Math.round((W - w) / 2), y: Math.round(y), w: Math.round(w), h: Math.round(hgt), fit: 'contain' }));
      y += hgt + 20;
      continue;
    }
    if (bl.t !== 'p') continue;
    const text = String(bl.text || '').replace(/\r/g, '');
    if (!text.trim()) {
      y += 14;
      continue;
    }
    const size = Math.round(Math.max(14, Math.min(120, (bl.pt || 11) * PX_PER_PT)));
    const lines = wrapLines(text, size, bl.bold, CW);
    const lineH = size * LH * 1.04;
    let i = 0;
    while (i < lines.length) {
      let fit = Math.floor((H - M - y) / lineH);
      if (fit < 1) {
        newPage();
        fit = Math.floor((H - M - y) / lineH);
      }
      const take = Math.min(fit, lines.length - i);
      const chunk = lines.slice(i, i + take).join('').replace(/\s+$/, '');
      const hgt = Math.ceil(take * lineH);
      page.els.push(
        newEl('text', {
          text: chunk, x: M, y: Math.round(y), w: CW, h: hgt, size, font: 'Noto Sans KR',
          weight: bl.bold ? 700 : 400, align: bl.align || 'left', color: bl.color || '#1f1b2e', lh: LH,
        })
      );
      y += hgt;
      i += take;
      if (i < lines.length) newPage();
    }
    y += Math.round(size * 0.45);
  }
  const out = pages.filter((p, i) => p.els.length || i === 0);
  return { w: W, h: H, pages: out, assets };
}

// ================================================================ 이미지 압축 (data URL)
function loadImgUrl(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('image decode failed'));
    i.src = src;
  });
}
function hasAlpha(canvas) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d');
  x.drawImage(canvas, 0, 0, 32, 32);
  const d = x.getImageData(0, 0, 32, 32).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
}
/** Blob/Uint8Array 이미지를 1600px 이하의 data URL 로. 못 읽는 형식이면 null */
export async function compressImage(data, mime, maxSide = 1600) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImgUrl(url);
    const w = img.naturalWidth || 512, hh = img.naturalHeight || 512;
    let k = Math.min(1, maxSide / Math.max(w, hh));
    let src = '', alpha = null;
    for (let t = 0; t < 5; t++) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(hh * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      if (alpha === null) alpha = hasAlpha(c);
      if (alpha) {
        src = c.toDataURL('image/webp', 0.86);
        if (!src.startsWith('data:image/webp')) src = c.toDataURL('image/png');
      } else src = c.toDataURL('image/jpeg', 0.86);
      if (src.length < 1.2 * 1024 * 1024) break;
      k *= 0.78;
    }
    return { src, w, h: hh };
  } catch (_) {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function sniffImage(u8) {
  if (u8[0] === 0xff && u8[1] === 0xd8) return 'image/jpeg';
  if (u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e) return 'image/png';
  if (u8[0] === 0x47 && u8[1] === 0x49 && u8[2] === 0x46) return 'image/gif';
  if (u8[0] === 0x42 && u8[1] === 0x4d) return 'image/bmp';
  if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46) return 'image/webp';
  return null;
}
const MIME_BY_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' };
const extOfName = (n) => ((n || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';

// ================================================================ XML 도우미
const kids = (n) => Array.from(n.children || []);
const byLocal = (n, name) => kids(n).filter((c) => c.localName === name);
const firstLocal = (n, name) => kids(n).find((c) => c.localName === name) || null;
function descLocal(n, name) {
  const out = [];
  const all = n.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) if (all[i].localName === name) out.push(all[i]);
  return out;
}
const attr = (n, name) => {
  if (!n) return null;
  for (const a of Array.from(n.attributes)) if (a.localName === name) return a.value;
  return null;
};
function dirOf(p) {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i + 1);
}
function resolvePath(base, target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = (dirOf(base) + target).split('/');
  const out = [];
  parts.forEach((s) => {
    if (s === '..') out.pop();
    else if (s && s !== '.') out.push(s);
  });
  return out.join('/');
}
async function readRels(zip, partPath) {
  const relPath = dirOf(partPath) + '_rels/' + partPath.slice(dirOf(partPath).length) + '.rels';
  const d = await zip.xml(relPath);
  const map = {};
  if (d) descLocal(d, 'Relationship').forEach((r) => (map[r.getAttribute('Id')] = { target: resolvePath(partPath, r.getAttribute('Target') || ''), type: r.getAttribute('Type') || '', mode: r.getAttribute('TargetMode') }));
  return map;
}
async function zipImage(zip, path) {
  try {
    const u8 = await zip.bytes(path);
    if (!u8) return null;
    const mime = sniffImage(u8) || MIME_BY_EXT[extOfName(path)];
    if (!mime) return null;
    return await compressImage(u8, mime);
  } catch (_) {
    return null;
  }
}

// ================================================================ DOCX
async function importDocx(buf, notes) {
  const zip = readZip(buf);
  const doc = await zip.xml('word/document.xml');
  if (!doc) throw new Error('DOCX 본문을 읽을 수 없어요.');
  const rels = await readRels(zip, 'word/document.xml');
  const body = descLocal(doc, 'body')[0];
  const blocks = [];
  const imgCache = {};
  async function imgBlock(rid, cx, cy) {
    const rel = rels[rid];
    if (!rel) return null;
    if (!(rel.target in imgCache)) imgCache[rel.target] = await zipImage(zip, rel.target);
    const im = imgCache[rel.target];
    if (!im) {
      notes.imgSkipped = (notes.imgSkipped || 0) + 1;
      return null;
    }
    const w = cx ? cx / 9525 : im.w, hh = cy ? cy / 9525 : im.h;
    return { t: 'img', src: im.src, w: Math.max(20, w) * 1.9, h: Math.max(20, hh) * 1.9 };
  }
  function runText(r) {
    let s = '';
    for (const c of kids(r)) {
      if (c.localName === 't') s += c.textContent;
      else if (c.localName === 'tab') s += '    ';
      else if (c.localName === 'br' && attr(c, 'type') !== 'page') s += '\n';
    }
    return s;
  }
  function pStyle(p) {
    const ppr = firstLocal(p, 'pPr');
    const st = ppr && firstLocal(ppr, 'pStyle');
    const v = (st && attr(st, 'val')) || '';
    let level = 0;
    const m = v.match(/(?:heading|제목)\s*(\d)/i);
    if (m) level = +m[1];
    else if (/^(title|제목)$/i.test(v)) level = 0.5;
    const jc = ppr && firstLocal(ppr, 'jc');
    const al = jc ? attr(jc, 'val') : '';
    return { level, align: al === 'center' ? 'center' : al === 'right' || al === 'end' ? 'right' : 'left', num: !!(ppr && firstLocal(ppr, 'numPr')) };
  }
  async function para(p, out) {
    const st = pStyle(p);
    let text = '';
    let bold = false, pt = null;
    let pageBreakAfter = false;
    const tail = [];
    for (const r of descLocal(p, 'r')) {
      const rpr = firstLocal(r, 'rPr');
      if (rpr) {
        const b = firstLocal(rpr, 'b');
        if (b && attr(b, 'val') !== '0' && attr(b, 'val') !== 'false' && !text.trim()) bold = true;
        const sz = firstLocal(rpr, 'sz');
        if (sz && pt == null) pt = +attr(sz, 'val') / 2;
      }
      for (const c of kids(r)) if (c.localName === 'br' && attr(c, 'type') === 'page') pageBreakAfter = true;
      text += runText(r);
      for (const bl of descLocal(r, 'blip')) {
        const rid = attr(bl, 'embed');
        let ext = descLocal(r, 'extent')[0];
        tail.push(await imgBlock(rid, ext ? +ext.getAttribute('cx') : 0, ext ? +ext.getAttribute('cy') : 0));
      }
    }
    if (st.num && text.trim()) text = '• ' + text;
    if (text.trim()) {
      const head = st.level ? ({ 0.5: 30, 1: 24, 2: 18, 3: 15, 4: 13 }[st.level] || 13) : null;
      out.push({ t: 'p', text, pt: head || pt || 11, bold: !!st.level || bold, align: st.align });
    } else out.push({ t: 'p', text: '', pt: 11 });
    tail.forEach((b) => b && out.push(b));
    if (pageBreakAfter) out.push({ t: 'pb' });
  }
  async function walk(n, out) {
    for (const c of kids(n)) {
      if (c.localName === 'p') await para(c, out);
      else if (c.localName === 'tbl') {
        for (const tr of byLocal(c, 'tr')) {
          const cells = [];
          for (const tc of byLocal(tr, 'tc')) {
            const tmp = [];
            await walk(tc, tmp);
            cells.push(tmp.filter((b) => b.t === 'p').map((b) => b.text).join(' ').trim());
            tmp.filter((b) => b.t === 'img').forEach((b) => out.push(b));
          }
          if (cells.some(Boolean)) out.push({ t: 'p', text: cells.join('  │  '), pt: 10.5 });
        }
        out.push({ t: 'p', text: '', pt: 8 });
      } else if (c.localName === 'sdt' || c.localName === 'sdtContent') await walk(c, out);
    }
  }
  await walk(body, blocks);
  return { blocks, title: null };
}

// ================================================================ XLSX
async function importXlsx(buf, notes) {
  const zip = readZip(buf);
  const wb = await zip.xml('xl/workbook.xml');
  if (!wb) throw new Error('XLSX 통합 문서를 읽을 수 없어요.');
  const rels = await readRels(zip, 'xl/workbook.xml');
  const sst = await zip.xml('xl/sharedStrings.xml');
  const shared = sst ? descLocal(sst, 'si').map((si) => descLocal(si, 't').map((t) => t.textContent).join('')) : [];
  const blocks = [];
  const sheets = descLocal(wb, 'sheet');
  for (const sh of sheets) {
    const rid = attr(sh, 'id');
    const rel = rels[rid];
    if (!rel) continue;
    const sd = await zip.xml(rel.target);
    if (!sd) continue;
    blocks.push({ t: 'p', text: sh.getAttribute('name') || '시트', pt: 16, bold: true });
    let n = 0;
    for (const row of descLocal(sd, 'row')) {
      if (n++ >= 400) {
        notes.push('시트가 길어서 앞의 400줄만 가져왔어요.');
        break;
      }
      const cells = [];
      for (const c of byLocal(row, 'c')) {
        const v = firstLocal(c, 'v');
        const is = firstLocal(c, 'is');
        let t = '';
        if (c.getAttribute('t') === 's' && v) t = shared[+v.textContent] ?? '';
        else if (is) t = descLocal(is, 't').map((x) => x.textContent).join('');
        else if (v) t = v.textContent;
        cells.push(t);
      }
      while (cells.length && !cells[cells.length - 1]) cells.pop();
      if (cells.length) blocks.push({ t: 'p', text: cells.join('  │  '), pt: 10 });
    }
    blocks.push({ t: 'pb' });
  }
  return { blocks };
}

// ================================================================ PPTX (슬라이드는 위치 그대로 요소로)
const EMU_PT = 12700;
function themeColors(doc) {
  const map = {};
  if (!doc) return map;
  const cs = descLocal(doc, 'clrScheme')[0];
  if (!cs) return map;
  kids(cs).forEach((c) => {
    const k = c.localName;
    const v = kids(c)[0];
    if (!v) return;
    map[k] = v.localName === 'sysClr' ? '#' + (v.getAttribute('lastClr') || '000000') : '#' + v.getAttribute('val');
  });
  const alias = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' };
  Object.entries(alias).forEach(([a, b]) => (map[a] = map[b]));
  return map;
}
function clr(node, theme) {
  if (!node) return null;
  const s = firstLocal(node, 'solidFill');
  if (!s) return null;
  const c = kids(s)[0];
  if (!c) return null;
  if (c.localName === 'srgbClr') return '#' + c.getAttribute('val');
  if (c.localName === 'schemeClr') return theme[c.getAttribute('val')] || null;
  if (c.localName === 'sysClr') return '#' + (c.getAttribute('lastClr') || '000000');
  return null;
}
const PRST = { rect: 'rect', roundRect: 'round', ellipse: 'ellipse', triangle: 'triangle', diamond: 'diamond', pentagon: 'pentagon', hexagon: 'hexagon', star5: 'star', heart: 'heart', plus: 'cross', donut: 'ring' };

function fontFor(name) {
  if (!name) return 'Noto Sans KR';
  const f = FONTS.find((x) => x.name.toLowerCase() === String(name).toLowerCase());
  if (f) return f.name;
  if (/serif|명조|바탕|batang|myeongjo|times/i.test(name) && !/sans/i.test(name)) return 'Noto Serif KR';
  return 'Noto Sans KR';
}

async function importPptx(buf, notes) {
  const zip = readZip(buf);
  const pres = await zip.xml('ppt/presentation.xml');
  if (!pres) throw new Error('PPTX 프레젠테이션을 읽을 수 없어요.');
  const sz = descLocal(pres, 'sldSz')[0];
  const cx = +(sz && sz.getAttribute('cx')) || 12192000;
  const cy = +(sz && sz.getAttribute('cy')) || 6858000;
  const W = 1920, H = Math.round(1920 * (cy / cx));
  const k = W / cx; // EMU → px
  const ptPx = (EMU_PT * W) / cx; // 1pt 가 몇 px 인지
  const presRels = await readRels(zip, 'ppt/presentation.xml');
  let slidePaths = descLocal(pres, 'sldId').map((s) => (presRels[attr(s, 'id')] || {}).target).filter(Boolean);
  if (!slidePaths.length)
    slidePaths = zip.names().filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
  const themeName = zip.names().find((n) => /^ppt\/theme\/theme\d+\.xml$/.test(n));
  const theme = themeColors(themeName ? await zip.xml(themeName) : null);
  const assets = {};
  const pages = [];
  const imgCache = {};
  let skippedImg = 0;

  function xfrmOf(sp) {
    const spPr = firstLocal(sp, 'spPr') || firstLocal(sp, 'grpSpPr');
    const x = spPr && firstLocal(spPr, 'xfrm');
    if (!x) return null;
    const off = firstLocal(x, 'off'), ext = firstLocal(x, 'ext');
    if (!off || !ext) return null;
    return { x: +off.getAttribute('x'), y: +off.getAttribute('y'), w: +ext.getAttribute('cx'), h: +ext.getAttribute('cy'), rot: (+x.getAttribute('rot') || 0) / 60000, flipH: x.getAttribute('flipH') === '1' };
  }
  function phOf(sp) {
    const nv = firstLocal(sp, 'nvSpPr');
    const nvPr = nv && firstLocal(nv, 'nvPr');
    const ph = nvPr && firstLocal(nvPr, 'ph');
    return ph ? { type: ph.getAttribute('type') || 'body', idx: ph.getAttribute('idx') } : null;
  }
  function findInherited(docs, ph) {
    for (const d of docs) {
      if (!d) continue;
      const tree = descLocal(d, 'spTree')[0];
      if (!tree) continue;
      for (const sp of byLocal(tree, 'sp')) {
        const p2 = phOf(sp);
        if (!p2) continue;
        const sameIdx = ph.idx != null && p2.idx === ph.idx;
        const norm = (t) => (t === 'ctrTitle' ? 'title' : t);
        if (sameIdx || (ph.idx == null && norm(p2.type) === norm(ph.type)) || (norm(p2.type) === norm(ph.type) && norm(ph.type) === 'title')) {
          const xf = xfrmOf(sp);
          if (xf) return xf;
        }
      }
    }
    return null;
  }
  function textInfo(sp, theme) {
    const tx = firstLocal(sp, 'txBody');
    if (!tx) return null;
    const paras = byLocal(tx, 'p');
    let text = '';
    let size = null, bold = false, italic = false, color = null, font = null, align = 'left';
    paras.forEach((p, i) => {
      let line = '';
      for (const c of kids(p)) {
        if (c.localName === 'r' || c.localName === 'fld') {
          const t = firstLocal(c, 't');
          line += t ? t.textContent : '';
          const rpr = firstLocal(c, 'rPr');
          if (rpr && size == null && line.trim()) {
            if (rpr.getAttribute('sz')) size = +rpr.getAttribute('sz') / 100;
            bold = rpr.getAttribute('b') === '1';
            italic = rpr.getAttribute('i') === '1';
            color = clr(rpr, theme);
            const lat = firstLocal(rpr, 'latin') || firstLocal(rpr, 'ea');
            font = lat ? lat.getAttribute('typeface') : null;
          }
        } else if (c.localName === 'br') line += '\n';
      }
      const ppr = firstLocal(p, 'pPr');
      if (i === 0 || !text.trim()) {
        const al = ppr && ppr.getAttribute('algn');
        align = al === 'ctr' ? 'center' : al === 'r' ? 'right' : 'left';
      }
      if (ppr && firstLocal(ppr, 'buChar') && line.trim()) line = '• ' + line;
      text += (i ? '\n' : '') + line;
    });
    if (!text.trim()) return null;
    const bp = firstLocal(tx, 'bodyPr');
    return { text: text.replace(/\n+$/, ''), size, bold, italic, color, font, align, anchor: bp ? bp.getAttribute('anchor') : null };
  }

  for (const sp of slidePaths) {
    const sd = await zip.xml(sp);
    if (!sd) continue;
    const rels = await readRels(zip, sp);
    const layoutPath = Object.values(rels).find((r) => /slideLayout$/.test(r.type))?.target;
    const layoutDoc = layoutPath ? await zip.xml(layoutPath) : null;
    let masterDoc = null;
    if (layoutPath) {
      const lr = await readRels(zip, layoutPath);
      const mp = Object.values(lr).find((r) => /slideMaster$/.test(r.type))?.target;
      masterDoc = mp ? await zip.xml(mp) : null;
    }
    const page = { id: 'p' + uid(6), bg: { fill: '#ffffff' }, els: [] };
    // 배경
    for (const d of [sd, layoutDoc, masterDoc]) {
      if (!d) continue;
      const bg = descLocal(d, 'bg')[0];
      const bgPr = bg && firstLocal(bg, 'bgPr');
      const c = bgPr && clr(bgPr, theme);
      if (c) {
        page.bg = { fill: c };
        break;
      }
    }
    const tree = descLocal(sd, 'spTree')[0];
    const addImage = async (blip, box) => {
      const rid = attr(blip, 'embed');
      const rel = rels[rid];
      if (!rel) return;
      if (!(rel.target in imgCache)) imgCache[rel.target] = await zipImage(zip, rel.target);
      const im = imgCache[rel.target];
      if (!im) {
        skippedImg++;
        return;
      }
      let id = Object.keys(assets).find((a) => assets[a] === im.src);
      if (!id) {
        id = 'a' + uid(8);
        assets[id] = im.src;
      }
      page.els.push(newEl('image', { img: id, ...box, fit: 'cover' }));
    };
    async function walk(parent, tf) {
      for (const n of kids(parent)) {
        const ln = n.localName;
        if (ln === 'grpSp') {
          const gp = firstLocal(n, 'grpSpPr');
          const x = gp && firstLocal(gp, 'xfrm');
          let t2 = tf;
          if (x) {
            const off = firstLocal(x, 'off'), ext = firstLocal(x, 'ext'), co = firstLocal(x, 'chOff'), ce = firstLocal(x, 'chExt');
            if (off && ext && co && ce && +ce.getAttribute('cx') && +ce.getAttribute('cy')) {
              const sx = +ext.getAttribute('cx') / +ce.getAttribute('cx'), sy = +ext.getAttribute('cy') / +ce.getAttribute('cy');
              t2 = {
                sx: tf.sx * sx, sy: tf.sy * sy,
                tx: tf.tx + (+off.getAttribute('x') - +co.getAttribute('x') * sx) * tf.sx,
                ty: tf.ty + (+off.getAttribute('y') - +co.getAttribute('y') * sy) * tf.sy,
              };
            }
          }
          await walk(n, t2);
          continue;
        }
        if (ln !== 'sp' && ln !== 'pic' && ln !== 'graphicFrame' && ln !== 'cxnSp') continue;
        let xf = null;
        if (ln === 'graphicFrame') {
          const x = firstLocal(n, 'xfrm');
          const off = x && firstLocal(x, 'off'), ext = x && firstLocal(x, 'ext');
          if (off && ext) xf = { x: +off.getAttribute('x'), y: +off.getAttribute('y'), w: +ext.getAttribute('cx'), h: +ext.getAttribute('cy'), rot: 0 };
        } else xf = xfrmOf(n);
        let inherited = false;
        if (!xf && ln === 'sp') {
          const ph = phOf(n);
          if (ph) {
            xf = findInherited([layoutDoc, masterDoc], ph);
            inherited = true;
          }
        }
        if (!xf) continue;
        const box = {
          x: Math.round((tf.tx + xf.x * tf.sx) * k), y: Math.round((tf.ty + xf.y * tf.sy) * k),
          w: Math.max(2, Math.round(xf.w * tf.sx * k)), h: Math.max(2, Math.round(xf.h * tf.sy * k)), rot: Math.round(xf.rot || 0),
        };
        if (ln === 'pic') {
          const bf = firstLocal(n, 'blipFill');
          const blip = bf && firstLocal(bf, 'blip');
          if (blip) await addImage(blip, box);
          continue;
        }
        if (ln === 'graphicFrame') {
          const rows = descLocal(n, 'tr').map((tr) => byLocal(tr, 'tc').map((tc) => descLocal(tc, 't').map((t) => t.textContent).join('')).join('  │  ')).filter((s) => s.trim());
          if (rows.length)
            page.els.push(newEl('text', { ...box, text: rows.join('\n'), size: Math.round(14 * ptPx), font: 'Noto Sans KR', weight: 400, color: '#1f1b2e', lh: 1.4 }));
          continue;
        }
        if (ln === 'cxnSp') {
          const sppr = firstLocal(n, 'spPr');
          const lnn = sppr && firstLocal(sppr, 'ln');
          page.els.push(newEl('line', { ...box, h: Math.max(box.h, 4), stroke: clr(lnn, theme) || '#444444', strokeW: Math.max(2, Math.round(((+(lnn && lnn.getAttribute('w')) || 12700) / EMU_PT) * ptPx)) }));
          continue;
        }
        // sp: 도형 + 글
        const spPr = firstLocal(n, 'spPr');
        const geom = spPr && firstLocal(spPr, 'prstGeom');
        const prst = geom ? geom.getAttribute('prst') : null;
        const fill = spPr ? clr(spPr, theme) : null;
        const lnN = spPr && firstLocal(spPr, 'ln');
        const stroke = lnN ? clr(lnN, theme) : null;
        const blipFill = spPr && firstLocal(spPr, 'blipFill');
        if (blipFill && firstLocal(blipFill, 'blip')) {
          await addImage(firstLocal(blipFill, 'blip'), box);
        } else if (!inherited && (fill || stroke) && prst !== 'line') {
          page.els.push(
            newEl(PRST[prst] || 'rect', {
              ...box, fill: fill || 'none', stroke: stroke || '#000000',
              strokeW: stroke ? Math.max(1, Math.round(((+lnN.getAttribute('w') || 9525) / EMU_PT) * ptPx)) : 0,
              rr: (PRST[prst] || 'rect') === 'round' ? 0.2 : undefined, ring: PRST[prst] === 'ring' ? 0.3 : undefined,
            })
          );
        }
        const ti = textInfo(n, theme);
        if (ti) {
          const ph0 = phOf(n);
          const phSize = ph0 ? (/title/i.test(ph0.type) ? (ph0.type === 'subTitle' ? 24 : 40) : 24) : 18;
          const size = Math.round((ti.size || phSize) * ptPx);
          const inset = Math.round(0.1 * 72 * ptPx);
          const w = Math.max(10, box.w - inset * 2);
          let ty = box.y + Math.round(0.05 * 72 * ptPx);
          if (ti.anchor === 'ctr' || ti.anchor === 'b') {
            const nLines = wrapLines(ti.text, size, ti.bold, w).length;
            const est = nLines * size * 1.2;
            ty = ti.anchor === 'ctr' ? box.y + (box.h - est) / 2 : box.y + box.h - est - inset / 2;
          }
          page.els.push(
            newEl('text', {
              x: box.x + inset, y: Math.round(ty), w, h: Math.round(size * 1.3), rot: box.rot,
              text: ti.text, size, font: fontFor(ti.font), weight: ti.bold || (ph0 && /title/i.test(ph0.type) && ph0.type !== 'subTitle') ? 700 : 400, italic: ti.italic,
              align: ti.align, color: ti.color || (phOf(n) && theme.tx1) || '#1f1b2e', lh: 1.25,
            })
          );
        }
      }
    }
    await walk(tree, { sx: 1, sy: 1, tx: 0, ty: 0 });
    pages.push(page);
  }
  if (skippedImg) notes.push(`${skippedImg}개의 이미지(EMF 등)는 브라우저가 열 수 없어 건너뛰었어요.`);
  if (!pages.length) throw new Error('슬라이드를 찾지 못했어요.');
  return { slides: { w: W, h: H, pages, assets } };
}

// ================================================================ HWPX
async function importHwpx(buf, notes) {
  const zip = readZip(buf);
  const sections = zip.names().filter((n) => /^Contents\/section\d+\.xml$/i.test(n)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
  if (!sections.length) throw new Error('HWPX 본문(Contents/section*.xml)을 찾지 못했어요.');
  const binNames = zip.names().filter((n) => /^BinData\//i.test(n));
  const binFor = (ref) => {
    if (!ref) return null;
    return binNames.find((n) => n.replace(/^BinData\//i, '').replace(/\.[^.]+$/, '') === ref) || binNames.find((n) => n.toLowerCase().includes(String(ref).toLowerCase())) || null;
  };
  const blocks = [];
  const imgCache = {};
  async function pText(p) {
    let s = '';
    const visit = (n) => {
      for (const c of Array.from(n.childNodes)) {
        if (c.nodeType === 3) {
          s += c.nodeValue;
          continue;
        }
        if (c.nodeType !== 1) continue;
        const l = c.localName;
        if (l === 'p' || l === 'tbl' || l === 'pic' || l === 'rect' || l === 'ellipse' || l === 'container' || l === 'drawText' || l === 'subList') continue;
        if (l === 'lineBreak') s += '\n';
        else if (l === 'tab') s += '    ';
        else if (l === 'fwSpace' || l === 'nbSpace') s += ' ';
        else visit(c);
      }
    };
    visit(p);
    return s;
  }
  async function walk(n) {
    for (const c of kids(n)) {
      const l = c.localName;
      if (l === 'p') {
        const t = await pText(c);
        if (t.trim()) blocks.push({ t: 'p', text: t, pt: 11 });
        await walk(c);
      } else if (l === 'tr') {
        const cells = [];
        for (const tc of byLocal(c, 'tc')) {
          const texts = [];
          for (const p of descLocal(tc, 'p')) {
            const t = (await pText(p)).trim();
            if (t) texts.push(t);
          }
          cells.push(texts.join(' '));
        }
        if (cells.some(Boolean)) blocks.push({ t: 'p', text: cells.join('  │  '), pt: 10.5 });
      } else if (l === 'img') {
        const name = binFor(attr(c, 'binaryItemIDRef'));
        if (name) {
          if (!(name in imgCache)) imgCache[name] = await zipImage(zip, name);
          const im = imgCache[name];
          if (im) blocks.push({ t: 'img', src: im.src, w: im.w, h: im.h });
          else notes.imgSkipped = (notes.imgSkipped || 0) + 1;
        }
      } else await walk(c);
    }
  }
  for (const s of sections) {
    const d = await zip.xml(s);
    if (d) await walk(d.documentElement);
  }
  return { blocks };
}

// ================================================================ HWP 5.x (바이너리)
function parseRecords(u8, cb) {
  let p = 0;
  while (p + 4 <= u8.length) {
    const hd = u32(u8, p);
    p += 4;
    const tag = hd & 0x3ff;
    const level = (hd >>> 10) & 0x3ff;
    let size = hd >>> 20;
    if (size === 0xfff) {
      if (p + 4 > u8.length) break;
      size = u32(u8, p);
      p += 4;
    }
    if (p + size > u8.length) break;
    cb(tag, level, u8.subarray(p, p + size));
    p += size;
  }
}
const TAG_BIN_DATA = 0x10 + 2;
const TAG_PARA_TEXT = 0x10 + 51;
const TAG_PICTURE = 0x10 + 69;

export function parseHwpParaText(rec) {
  let s = '';
  for (let i = 0; i + 1 < rec.length; ) {
    const c = u16(rec, i);
    if (c >= 32) {
      if (!(c >= 0xe000 && c <= 0xf8ff)) s += String.fromCharCode(c);
      i += 2;
      continue;
    }
    if (c === 10) s += '\n';
    else if (c === 24) s += '-';
    else if (c === 30 || c === 31) s += ' ';
    if (c === 0 || c === 10 || c === 13 || (c >= 24 && c <= 31)) {
      i += 2;
      continue;
    }
    if (c === 9) s += '    ';
    i += 16; // 확장 컨트롤: 문자 1 + 정보 7 (WCHAR 8개)
  }
  return s.replace(/\n+$/, '');
}

async function importHwp(buf, notes) {
  const cfb = readCfb(buf);
  const fh = cfb.bytes('FileHeader');
  if (!fh || td8.decode(fh.subarray(0, 17)) !== 'HWP Document File') throw new Error('HWP 파일 헤더를 확인할 수 없어요.');
  const flags = u32(fh, 36);
  const compressed = !!(flags & 1);
  if (flags & 2) throw new Error('암호가 설정된 HWP 문서는 가져올 수 없어요. 암호를 해제한 뒤 다시 시도해 주세요.');
  if (flags & 4) throw new Error('배포용(읽기 전용) HWP 문서는 가져올 수 없어요. 한글에서 일반 문서로 저장한 뒤 다시 시도해 주세요.');
  const maybeInflate = async (u8) => {
    if (!compressed) return u8;
    try {
      return await inflateRaw(u8);
    } catch (_) {
      return u8;
    }
  };
  // DocInfo: BinData 번호 → 스트림 이름
  const binIds = [];
  const docInfo = cfb.bytes('DocInfo');
  if (docInfo) {
    parseRecords(await maybeInflate(docInfo), (tag, lvl, rec) => {
      if (tag !== TAG_BIN_DATA) return;
      const attrs = u16(rec, 0);
      const type = attrs & 0xf;
      if (type === 1 || type === 2) {
        const id = u16(rec, 2);
        let e = '';
        if (type === 1 && rec.length >= 6) {
          const n = u16(rec, 4);
          e = td16.decode(rec.subarray(6, 6 + n * 2));
        }
        binIds.push({ id, ext: e });
      } else binIds.push(null);
    });
  }
  const binStreams = cfb.names().filter((n) => /^BinData\//i.test(n));
  const imgCache = {};
  async function binImage(itemId) {
    const nameWanted = 'BIN' + itemId.toString(16).toUpperCase().padStart(4, '0');
    const name = binStreams.find((n) => n.slice(8).toUpperCase().startsWith(nameWanted)) || null;
    if (!name) return null;
    if (name in imgCache) return imgCache[name];
    let u8 = cfb.bytes(name);
    let mime = sniffImage(u8);
    if (!mime) {
      try {
        u8 = await inflateRaw(u8);
        mime = sniffImage(u8);
      } catch (_) {}
    }
    mime = mime || MIME_BY_EXT[extOfName(name)];
    imgCache[name] = mime && sniffImage(u8) ? await compressImage(u8, mime) : null;
    return imgCache[name];
  }
  const sections = cfb.names().filter((n) => /^BodyText\/Section\d+$/i.test(n)).sort((a, b) => parseInt(a.match(/\d+$/)[0]) - parseInt(b.match(/\d+$/)[0]));
  if (!sections.length) throw new Error('HWP 본문을 찾지 못했어요. (HWP 3.x 같은 옛 형식은 지원하지 않아요)');
  const blocks = [];
  const usedPics = new Set();
  let paraCount = 0;
  for (const s of sections) {
    const data = await maybeInflate(cfb.bytes(s));
    const pending = [];
    parseRecords(data, (tag, lvl, rec) => {
      if (tag === TAG_PARA_TEXT) {
        const t = parseHwpParaText(rec);
        if (t.trim()) {
          blocks.push({ t: 'p', text: t, pt: 11 });
          paraCount++;
        }
      } else if (tag === TAG_PICTURE && rec.length >= 73) {
        pending.push(blocks.length);
        blocks.push({ t: 'pic', id: u16(rec, 71) });
      }
    });
  }
  // 그림 자리 표시 → 실제 이미지 블록
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].t !== 'pic') continue;
    const im = await binImage(blocks[i].id);
    if (im) {
      usedPics.add(blocks[i].id);
      blocks[i] = { t: 'img', src: im.src, w: im.w, h: im.h };
    } else {
      blocks[i] = { t: 'p', text: '', pt: 1 };
      notes.imgSkipped = (notes.imgSkipped || 0) + 1;
    }
  }
  // 그림 위치를 찾지 못했다면 BinData 이미지를 끝에 모아 붙임
  if (!usedPics.size && binStreams.length) {
    const found = [];
    for (const n of binStreams) {
      const m = n.slice(8).match(/^BIN([0-9A-F]{4})/i);
      if (!m) continue;
      const im = await binImage(parseInt(m[1], 16));
      if (im) found.push({ t: 'img', src: im.src, w: im.w, h: im.h });
    }
    if (found.length) {
      blocks.push({ t: 'pb' });
      found.forEach((b) => blocks.push(b));
      notes.push('그림이 놓인 위치를 알 수 없어 문서 끝에 모아 붙였어요.');
    }
  }
  if (!paraCount && !blocks.length) {
    const pv = cfb.bytes('PrvText');
    if (pv) {
      td16.decode(pv).split(/\r?\n/).forEach((l) => blocks.push({ t: 'p', text: l, pt: 11 }));
      notes.push('본문을 읽지 못해 미리보기 텍스트(첫 부분)만 가져왔어요.');
    }
  }
  if (!blocks.length) throw new Error('HWP 문서에서 가져올 내용을 찾지 못했어요.');
  notes.push('표와 글상자는 줄 단위 글로 풀어서 가져와요. 글꼴·서식은 새 디자인에서 다시 꾸밀 수 있어요.');
  return { blocks };
}

// ================================================================ 텍스트 / HTML
function textBlocks(txt, name) {
  const e = extOfName(name);
  const blocks = [];
  if (e === 'html' || e === 'htm') {
    const d = new DOMParser().parseFromString(txt, 'text/html');
    d.querySelectorAll('script,style,noscript').forEach((n) => n.remove());
    const els = d.body.querySelectorAll('h1,h2,h3,h4,p,li,pre,tr,blockquote');
    els.forEach((n) => {
      if (n.closest('li') !== n && n.tagName === 'P' && n.closest('li')) return;
      let t;
      if (n.tagName === 'TR') t = Array.from(n.children).map((c) => c.textContent.trim()).join('  │  ');
      else t = n.textContent.replace(/\s+/g, ' ').trim();
      if (!t) return;
      const lv = /^H([1-4])$/.exec(n.tagName);
      blocks.push({ t: 'p', text: n.tagName === 'LI' ? '• ' + t : t, pt: lv ? [26, 20, 16, 13][+lv[1] - 1] : 11, bold: !!lv });
    });
    if (!blocks.length) blocks.push({ t: 'p', text: d.body.textContent.trim(), pt: 11 });
    return blocks;
  }
  const lines = txt.replace(/\r\n?/g, '\n').split('\n');
  let buf = [];
  const flush = () => {
    if (buf.length) blocks.push({ t: 'p', text: buf.join('\n'), pt: 11 });
    buf = [];
  };
  for (const ln of lines) {
    if (e === 'md') {
      const m = /^(#{1,4})\s+(.*)$/.exec(ln);
      if (m) {
        flush();
        blocks.push({ t: 'p', text: m[2], pt: [28, 22, 17, 14][m[1].length - 1], bold: true });
        continue;
      }
    }
    let l = ln;
    if (e === 'csv') l = ln.split(',').join('  │  ');
    if (e === 'tsv') l = ln.split('\t').join('  │  ');
    if (!l.trim()) flush();
    else buf.push(l);
  }
  flush();
  return blocks;
}

// ================================================================ PDF (pdf.js 로 페이지를 그림으로)
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
let pdfLoading = null;
function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!pdfLoading)
    pdfLoading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = PDFJS;
      s.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
        res(window.pdfjsLib);
      };
      s.onerror = () => {
        pdfLoading = null;
        rej(new Error('PDF 읽기 도구를 불러오지 못했어요. 네트워크를 확인해 주세요.'));
      };
      document.head.appendChild(s);
    });
  return pdfLoading;
}
async function importPdf(buf, notes, progress) {
  const lib = await loadPdfJs();
  const task = lib.getDocument({ data: new Uint8Array(buf) });
  let pdf;
  try {
    pdf = await task.promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new Error('암호가 걸린 PDF는 가져올 수 없어요.');
    throw new Error('PDF를 열 수 없어요.');
  }
  const total = pdf.numPages;
  const max = Math.min(total, 30);
  if (total > max) notes.push(`PDF가 ${total}쪽이라 앞의 ${max}쪽만 가져왔어요.`);
  const assets = {};
  const pages = [];
  let W = 1240, H = 1754;
  let quality = 0.82, bytes = 0;
  for (let i = 1; i <= max; i++) {
    if (progress) progress(`PDF ${i}/${max}쪽 처리 중…`);
    const page = await pdf.getPage(i);
    const v1 = page.getViewport({ scale: 1 });
    if (i === 1) {
      W = 1240;
      H = Math.round(1240 * (v1.height / v1.width));
    }
    const vp = page.getViewport({ scale: 1240 / v1.width });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    let src = c.toDataURL('image/jpeg', quality);
    bytes += src.length;
    if (bytes > 5.5 * 1024 * 1024 && quality > 0.5) quality = 0.55;
    if (bytes > 7.5 * 1024 * 1024) {
      notes.push(`용량 한계 때문에 ${i}쪽까지만 가져왔어요.`);
      break;
    }
    const id = 'a' + uid(8);
    assets[id] = src;
    const w = W, hh = Math.round(W * (vp.height / vp.width));
    pages.push({ id: 'p' + uid(6), bg: { fill: '#ffffff' }, els: [newEl('image', { img: id, x: 0, y: Math.round((H - hh) / 2), w, h: hh, fit: 'cover', locked: false })] });
  }
  notes.push('PDF는 각 쪽을 그림으로 가져와요. 글자를 고치려면 그 위에 텍스트 상자를 올려 주세요.');
  return { slides: { w: W, h: H, pages, assets } };
}

// ================================================================ 오디오 / 비디오
function readAsDataUrl(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
}
/** 오디오/비디오를 '미디어 요소'용 에셋으로. {media, poster, w, h, name, kind, duration} */
export async function prepareMedia(file) {
  const kind = fileKind(file);
  if (file.size > MEDIA_MAX_BYTES) {
    throw new Error(`“${file.name}”은(는) ${(file.size / 1048576).toFixed(1)}MB예요. 저장 용량 한계 때문에 오디오/영상은 ${(MEDIA_MAX_BYTES / 1048576).toFixed(1)}MB까지만 넣을 수 있어요.`);
  }
  const url = URL.createObjectURL(file);
  let poster = null, w = 640, h = 360, duration = 0;
  try {
    if (kind === 'video') {
      const v = document.createElement('video');
      v.muted = true;
      v.preload = 'auto';
      v.playsInline = true;
      v.src = url;
      await new Promise((res, rej) => {
        v.onloadeddata = res;
        v.onerror = () => rej(new Error('영상을 읽을 수 없어요. 브라우저가 지원하는 형식(mp4, webm)인지 확인해 주세요.'));
        setTimeout(() => rej(new Error('영상을 읽는 데 너무 오래 걸려요.')), 15000);
      });
      duration = v.duration || 0;
      w = v.videoWidth || 640;
      h = v.videoHeight || 360;
      try {
        v.currentTime = Math.min(0.2, duration / 2 || 0);
        await new Promise((res) => {
          v.onseeked = res;
          setTimeout(res, 1500);
        });
      } catch (_) {}
      const k = Math.min(1, 800 / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      poster = c.toDataURL('image/jpeg', 0.8);
    } else {
      const a = document.createElement('audio');
      a.preload = 'metadata';
      a.src = url;
      await new Promise((res, rej) => {
        a.onloadedmetadata = res;
        a.onerror = () => rej(new Error('오디오를 읽을 수 없어요. 브라우저가 지원하는 형식(mp3, wav, m4a, ogg)인지 확인해 주세요.'));
        setTimeout(res, 4000);
      });
      duration = isFinite(a.duration) ? a.duration : 0;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
  const media = await readAsDataUrl(file);
  return { kind, media, poster, vw: w, vh: h, name: file.name, duration, mime: file.type };
}

// ================================================================ 총괄
const readBuf = (f) => f.arrayBuffer();

function singleResult(layout, title, notes) {
  return { title, w: layout.w, h: layout.h, pages: layout.pages, assets: layout.assets, notes };
}

/** 파일 하나 → 결과. (media 는 별도 처리: 호출한 쪽에서 prepareMedia 사용) */
export async function importOne(file, progress) {
  const kind = fileKind(file);
  const title = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || '가져온 문서';
  const notes = [];
  if (kind === 'legacy')
    throw new Error(`“${file.name}”은(는) 옛 형식이라 읽을 수 없어요. ${ext(file) === 'rtf' ? '' : 'docx / pptx / xlsx 로 저장하거나 '}PDF로 내보내서 올려 주세요.`);
  if (kind === 'unknown') throw new Error(`“${file.name}”은(는) 지원하지 않는 형식이에요.`);
  if (progress) progress(`“${file.name}” 읽는 중…`);
  let out;
  if (kind === 'hwp') out = await importHwp(await readBuf(file), notes);
  else if (kind === 'hwpx') out = await importHwpx(await readBuf(file), notes);
  else if (kind === 'docx') out = await importDocx(await readBuf(file), notes);
  else if (kind === 'xlsx') out = await importXlsx(await readBuf(file), notes);
  else if (kind === 'pptx') out = await importPptx(await readBuf(file), notes);
  else if (kind === 'pdf') out = await importPdf(await readBuf(file), notes, progress);
  else if (kind === 'text') out = { blocks: textBlocks(await file.text(), file.name) };
  else if (kind === 'image') {
    const im = await compressImage(file, file.type || MIME_BY_EXT[ext(file)], 2000);
    if (!im) throw new Error(`“${file.name}” 이미지를 열 수 없어요.`);
    const k = Math.min(1, 2400 / Math.max(im.w, im.h));
    const W = Math.max(50, Math.round(im.w * k)), H = Math.max(50, Math.round(im.h * k));
    const id = 'a' + uid(8);
    return { title, w: W, h: H, pages: [{ id: 'p' + uid(6), bg: { fill: '#ffffff' }, els: [newEl('image', { img: id, x: 0, y: 0, w: W, h: H, fit: 'cover' })] }], assets: { [id]: im.src }, notes };
  } else throw new Error('이 형식은 문서로 가져올 수 없어요.');
  let res;
  if (out.slides) res = { title, w: out.slides.w, h: out.slides.h, pages: out.slides.pages, assets: out.slides.assets, notes };
  else {
    if (progress) progress('페이지에 배치하는 중…');
    res = singleResult(await layoutBlocks(out.blocks), title, notes);
  }
  if (notes.imgSkipped) {
    notes.push(`${notes.imgSkipped}개의 그림은 브라우저가 열 수 없는 형식이라 건너뛰었어요.`);
    delete notes.imgSkipped;
  }
  return res;
}

/** 결과를 목표 크기에 맞춰 줄이고/넓혀서 가운데 정렬 */
export function fitResult(res, W, H) {
  if (res.w === W && res.h === H) return res;
  const k = Math.min(W / res.w, H / res.h);
  const ox = (W - res.w * k) / 2, oy = (H - res.h * k) / 2;
  const r1 = (v) => Math.round(v * 10) / 10;
  res.pages.forEach((p) => {
    p.els.forEach((e) => {
      e.x = r1(ox + e.x * k);
      e.y = r1(oy + e.y * k);
      e.w = r1(e.w * k);
      e.h = r1(e.h * k);
      if (e.size) e.size = Math.max(6, Math.round(e.size * k));
      if (e.strokeW) e.strokeW = r1(e.strokeW * k);
    });
  });
  return { ...res, w: W, h: H };
}

/** 여러 파일 → 하나의 결과(첫 문서의 크기 기준, 또는 target 크기). 오디오/비디오는 포함하지 않음 */
export async function importFiles(files, opts = {}) {
  const list = Array.from(files).filter((f) => !['audio', 'video'].includes(fileKind(f)));
  const results = [];
  const errors = [];
  for (const f of list) {
    try {
      results.push(await importOne(f, opts.progress));
    } catch (e) {
      console.error(e);
      errors.push((e && e.message) || `“${f.name}”을(를) 가져오지 못했어요.`);
    }
  }
  if (!results.length) return { result: null, errors };
  const W = opts.w || results[0].w, H = opts.h || results[0].h;
  const merged = { title: results[0].title, w: W, h: H, pages: [], assets: {}, notes: [] };
  results.forEach((r0) => {
    const r = fitResult(r0, W, H);
    merged.pages.push(...r.pages);
    Object.assign(merged.assets, r.assets);
    merged.notes.push(...r.notes);
  });
  return { result: merged, errors };
}

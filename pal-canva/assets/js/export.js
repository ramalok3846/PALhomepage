// PAL Design - 내보내기 (캔버스 렌더러 → PNG / JPG / PDF / ZIP, 썸네일)
// DOM 렌더러와 같은 규칙(geometry, 글꼴, 줄바꿈)으로 직접 캔버스에 그립니다.

import { geometry, gradLine, filterCss, fontSpec } from './shapes.js';
import { safeName } from './ui.js';

// ---------------------------------------------------------------- 준비
export async function loadDocFonts(doc, pageIdxs) {
  const jobs = [];
  (pageIdxs || doc.pages.map((_, i) => i)).forEach((i) => {
    doc.pages[i].els.forEach((el) => {
      if (el.type === 'text' && !el.hidden) jobs.push(document.fonts.load(fontSpec(el), el.text || 'Aa가'));
    });
  });
  await Promise.allSettled(jobs);
  try {
    await document.fonts.ready;
  } catch (_) {}
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// ---------------------------------------------------------------- 글자 그리기
function wrapLines(ctx, text, maxW) {
  const lines = [];
  String(text).split('\n').forEach((para) => {
    if (para === '') {
      lines.push('');
      return;
    }
    const words = para.split(' ');
    let line = '';
    let started = false;
    for (const word of words) {
      const test = started ? line + ' ' + word : word;
      if (ctx.measureText(test).width <= maxW) {
        line = test;
        started = true;
        continue;
      }
      if (started) {
        lines.push(line);
        line = '';
        started = false;
      }
      if (ctx.measureText(word).width <= maxW) {
        line = word;
        started = true;
        continue;
      }
      let chunk = '';
      for (const ch of Array.from(word)) {
        if (chunk && ctx.measureText(chunk + ch).width > maxW) {
          lines.push(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      line = chunk;
      started = true;
    }
    lines.push(line);
  });
  return lines;
}

function drawText(ctx, el) {
  ctx.font = fontSpec(el);
  if ('letterSpacing' in ctx) ctx.letterSpacing = ((el.ls || 0) / 100) * el.size + 'px';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const lines = wrapLines(ctx, el.text || '', el.w);
  const lineH = el.size * (el.lh || 1.25);
  const m = ctx.measureText('Mg');
  const asc = m.fontBoundingBoxAscent ?? el.size * 0.88;
  const desc = m.fontBoundingBoxDescent ?? el.size * 0.12;
  lines.forEach((ln, i) => {
    const lw = ctx.measureText(ln).width;
    const x = el.align === 'center' ? (el.w - lw) / 2 : el.align === 'right' ? el.w - lw : 0;
    const base = i * lineH + (lineH - (asc + desc)) / 2 + asc;
    if (el.strokeW > 0) {
      ctx.lineWidth = el.strokeW;
      ctx.strokeStyle = el.stroke || '#fff';
      ctx.lineJoin = 'round';
      ctx.strokeText(ln, x, base);
    }
    ctx.fillStyle = el.color || '#000';
    ctx.fillText(ln, x, base);
    if (el.underline && ln) {
      ctx.fillRect(x, base + el.size * 0.1, lw, Math.max(1, el.size * 0.06));
    }
  });
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

// ---------------------------------------------------------------- 요소 그리기
function setShadow(ctx, sh, rotDeg, scale) {
  if (!sh) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    return;
  }
  const a = (rotDeg * Math.PI) / 180;
  const dx = sh.x * Math.cos(a) - sh.y * Math.sin(a);
  const dy = sh.x * Math.sin(a) + sh.y * Math.cos(a);
  ctx.shadowColor = sh.color;
  ctx.shadowBlur = sh.blur * scale;
  ctx.shadowOffsetX = dx * scale;
  ctx.shadowOffsetY = dy * scale;
}

function fillStyleFor(ctx, el, w, h) {
  if (!el.fill || el.fill === 'none') return null;
  if (el.fill2) {
    const l = gradLine(el.angle ?? 135, w, h);
    const g = ctx.createLinearGradient(l.x1, l.y1, l.x2, l.y2);
    g.addColorStop(0, el.fill);
    g.addColorStop(1, el.fill2);
    return g;
  }
  return el.fill;
}

function drawPlayBadge(ctx, el) {
  const r = Math.max(14, Math.min(el.w, el.h) * 0.11);
  ctx.save();
  ctx.fillStyle = 'rgba(31,27,46,0.62)';
  ctx.beginPath();
  ctx.arc(el.w / 2, el.h / 2, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(el.w / 2 - r * 0.28, el.h / 2 - r * 0.45);
  ctx.lineTo(el.w / 2 + r * 0.5, el.h / 2);
  ctx.lineTo(el.w / 2 - r * 0.28, el.h / 2 + r * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawElement(ctx, el, imgs, scale) {
  ctx.save();
  ctx.translate(el.x + el.w / 2, el.y + el.h / 2);
  if (el.rot) ctx.rotate((el.rot * Math.PI) / 180);
  if (el.flip && el.type !== 'text') ctx.scale(-1, 1);
  ctx.translate(-el.w / 2, -el.h / 2);
  ctx.globalAlpha = el.opacity ?? 1;

  if (el.type === 'text') {
    setShadow(ctx, el.shadow, el.rot || 0, scale);
    drawText(ctx, el);
  } else if (el.type === 'media' && !(el.kind !== 'audio' && imgs[el.img])) {
    // 포스터가 없는 비디오 / 오디오: 카드로 그림
    const r = Math.min(el.w, el.h) * 0.5 * (el.rr || 0);
    const path = new Path2D(geometry({ type: 'rect', w: el.w, h: el.h, strokeW: 0, rr: el.rr || 0 }).d);
    const g = ctx.createLinearGradient(0, 0, el.w, el.h);
    g.addColorStop(0, el.kind === 'audio' ? '#7b5cf0' : '#2a2540');
    g.addColorStop(1, el.kind === 'audio' ? '#ff6b8b' : '#1f1b2e');
    ctx.fillStyle = g;
    setShadow(ctx, el.shadow, el.rot || 0, scale);
    ctx.fill(path);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (el.kind === 'audio') {
      ctx.font = `700 ${Math.max(18, Math.min(el.w, el.h) * 0.36)}px sans-serif`;
      ctx.fillText('♪', el.w / 2, el.h * 0.42);
      ctx.font = `700 ${Math.max(11, Math.min(el.h * 0.12, 26))}px "Noto Sans KR", sans-serif`;
      ctx.fillText(String(el.name || '오디오').slice(0, 40), el.w / 2, el.h * 0.78, el.w * 0.9);
    } else drawPlayBadge(ctx, el);
    void r;
  } else if (el.type === 'media' || el.type === 'image') {
    const img = imgs[el.img];
    if (img) {
      // 둥근 모서리/맞춤을 먼저 임시 캔버스에 그린 뒤, 그 결과를 그림자와 함께 올린다
      const tmp = document.createElement('canvas');
      tmp.width = Math.max(1, Math.ceil(el.w * scale));
      tmp.height = Math.max(1, Math.ceil(el.h * scale));
      const t = tmp.getContext('2d');
      t.scale(tmp.width / el.w, tmp.height / el.h);
      t.clip(new Path2D(geometry({ type: 'rect', w: el.w, h: el.h, strokeW: 0, rr: el.rr || 0 }).d));
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const s = el.fit === 'contain' ? Math.min(el.w / iw, el.h / ih) : Math.max(el.w / iw, el.h / ih);
      const dw = iw * s, dh = ih * s;
      const f = filterCss(el.filt);
      if (f && 'filter' in t) t.filter = f;
      t.drawImage(img, (el.w - dw) / 2, (el.h - dh) / 2, dw, dh);
      setShadow(ctx, el.shadow, el.rot || 0, scale);
      ctx.drawImage(tmp, 0, 0, el.w, el.h);
      if (el.type === 'media') {
        ctx.shadowColor = 'transparent';
        drawPlayBadge(ctx, el);
      }
    }
  } else {
    const g = geometry(el);
    if (g.kind === 'line') {
      setShadow(ctx, el.shadow, el.rot || 0, scale);
      ctx.strokeStyle = el.stroke || '#000';
      ctx.lineWidth = g.sw;
      ctx.lineCap = g.cap;
      ctx.setLineDash(g.dash ? g.dash.split(' ').map(Number) : []);
      ctx.stroke(new Path2D(g.lineD));
      ctx.setLineDash([]);
      ctx.fillStyle = el.stroke || '#000';
      g.heads.forEach((d) => ctx.fill(new Path2D(d)));
    } else {
      const path = new Path2D(g.d);
      const fs = fillStyleFor(ctx, el, el.w, el.h);
      const rule = g.evenodd ? 'evenodd' : 'nonzero';
      if (fs) {
        setShadow(ctx, el.shadow, el.rot || 0, scale);
        ctx.fillStyle = fs;
        ctx.fill(path, rule);
      }
      if (el.strokeW > 0) {
        setShadow(ctx, fs ? null : el.shadow, el.rot || 0, scale);
        ctx.strokeStyle = el.stroke || '#000';
        ctx.lineWidth = el.strokeW;
        ctx.lineJoin = 'round';
        ctx.stroke(path);
      }
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 페이지 → 캔버스
export async function renderPage(doc, pageIdx, scale = 1, opts = {}) {
  const page = doc.pages[pageIdx];
  const s = Math.min(scale, 8000 / Math.max(doc.w, doc.h));
  await loadDocFonts(doc, [pageIdx]);

  const ids = new Set();
  page.els.forEach((e) => (e.type === 'image' || e.type === 'media') && e.img && !e.hidden && ids.add(e.img));
  if (page.bg && page.bg.img) ids.add(page.bg.img);
  const imgs = {};
  await Promise.all(
    Array.from(ids).map(async (id) => {
      if (doc.assets[id]) imgs[id] = await loadImage(doc.assets[id]);
    })
  );

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(doc.w * s));
  canvas.height = Math.max(1, Math.round(doc.h * s));
  const ctx = canvas.getContext('2d');
  ctx.scale(s, s);

  if (!opts.transparent) {
    const b = page.bg || { fill: '#ffffff' };
    const fill = b.fill && b.fill !== 'none' ? b.fill : '#ffffff';
    if (b.fill2) {
      const l = gradLine(b.angle ?? 135, doc.w, doc.h);
      const g = ctx.createLinearGradient(l.x1, l.y1, l.x2, l.y2);
      g.addColorStop(0, fill);
      g.addColorStop(1, b.fill2);
      ctx.fillStyle = g;
    } else ctx.fillStyle = fill;
    ctx.fillRect(0, 0, doc.w, doc.h);
    const bi = b.img && imgs[b.img];
    if (bi) {
      const sc = Math.max(doc.w / bi.naturalWidth, doc.h / bi.naturalHeight);
      const dw = bi.naturalWidth * sc, dh = bi.naturalHeight * sc;
      ctx.drawImage(bi, (doc.w - dw) / 2, (doc.h - dh) / 2, dw, dh);
    }
  }

  page.els.forEach((el) => {
    if (!el.hidden) drawElement(ctx, el, imgs, s);
  });
  return canvas;
}

export function canvasToBlob(canvas, type = 'image/png', q = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), type, q);
  });
}

export async function makeThumb(doc, maxW = 360) {
  const c = await renderPage(doc, 0, maxW / doc.w);
  return c.toDataURL('image/jpeg', 0.72);
}

// ---------------------------------------------------------------- ZIP (무압축)
let CRC_TABLE = null;
function crc32(u8) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < u8.length; i++) crc = CRC_TABLE[(crc ^ u8[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function makeZip(files) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  const dosDate = ((2024 - 1980) << 9) | (1 << 5) | 1;
  files.forEach((f) => {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true);
    lh.setUint16(10, 0, true);
    lh.setUint16(12, dosDate, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, f.data.length, true);
    lh.setUint32(22, f.data.length, true);
    lh.setUint16(26, name.length, true);
    lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true);
    ch.setUint16(12, 0, true);
    ch.setUint16(14, dosDate, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, f.data.length, true);
    ch.setUint32(24, f.data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + f.data.length;
  });
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

// ---------------------------------------------------------------- PDF (페이지마다 JPEG 한 장)
export function makePdf(pages) {
  // pages: [{ jpg: Uint8Array, w, h (이미지 픽셀), pw, ph (PDF 포인트) }]
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const offsets = {};
  const push = (d) => {
    const u = typeof d === 'string' ? enc.encode(d) : d;
    chunks.push(u);
    offset += u.length;
  };
  const begin = (n) => {
    offsets[n] = offset;
    push(`${n} 0 obj\n`);
  };
  const end = () => push('\nendobj\n');
  push('%PDF-1.4\n');
  begin(1);
  push('<< /Type /Catalog /Pages 2 0 R >>');
  end();
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  begin(2);
  push(`<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>`);
  end();
  pages.forEach((p, i) => {
    const po = 3 + i * 3, co = 4 + i * 3, io = 5 + i * 3;
    const pw = +p.pw.toFixed(2), ph = +p.ph.toFixed(2);
    begin(po);
    push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${io} 0 R >> >> /Contents ${co} 0 R >>`);
    end();
    const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    begin(co);
    push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    end();
    begin(io);
    push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpg.length} >>\nstream\n`);
    push(p.jpg);
    push('\nendstream');
    end();
  });
  const total = 2 + pages.length * 3;
  const xref = offset;
  let x = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
  for (let n = 1; n <= total; n++) x += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  x += `trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  push(x);
  return new Blob(chunks, { type: 'application/pdf' });
}

// ---------------------------------------------------------------- 한 번에 내보내기
/**
 * opts: { format:'png'|'jpg'|'pdf', scale:1|2|3, pages:'all'|number, transparent }
 * 반환: { blob, filename }
 */
export async function exportDesign(doc, opts, onProgress) {
  const { format = 'png', scale = 1, pages = 'all', transparent = false } = opts;
  const idxs = pages === 'all' ? doc.pages.map((_, i) => i) : [pages];
  const base = safeName(doc.title);
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';

  if (format === 'pdf') {
    const items = [];
    for (let k = 0; k < idxs.length; k++) {
      onProgress && onProgress(k, idxs.length);
      const c = await renderPage(doc, idxs[k], Math.max(1, scale));
      const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
      items.push({
        jpg: new Uint8Array(await blob.arrayBuffer()),
        w: c.width,
        h: c.height,
        pw: doc.w * 0.75,
        ph: doc.h * 0.75,
      });
    }
    return { blob: makePdf(items), filename: `${base}.pdf` };
  }

  const files = [];
  for (let k = 0; k < idxs.length; k++) {
    onProgress && onProgress(k, idxs.length);
    const c = await renderPage(doc, idxs[k], scale, { transparent: format === 'png' && transparent });
    const blob = await canvasToBlob(c, mime, 0.93);
    const ext = format === 'png' ? 'png' : 'jpg';
    files.push({ name: idxs.length > 1 ? `${base}-${idxs[k] + 1}.${ext}` : `${base}.${ext}`, blob });
  }
  if (files.length === 1) return { blob: files[0].blob, filename: files[0].name };
  const zipFiles = [];
  for (const f of files) zipFiles.push({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) });
  return { blob: makeZip(zipFiles), filename: `${base}.zip` };
}

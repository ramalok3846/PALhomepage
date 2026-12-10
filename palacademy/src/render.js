// 슬라이드 · 포스터 · 표 → PNG (화면 요소 모델을 캔버스에 직접 그려요: 글 · 도형 · 선 · 그림 · 표)
import { toHex } from './lib.js';

const tex = (s) => (window.AC && window.AC.office && window.AC.office.tex2txt ? window.AC.office.tex2txt(s) : s);
const FAM = (f) => `'${f || '맑은 고딕'}', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
const font = (r, sz, base) => `${r.i || base.i ? 'italic ' : ''}${r.b || base.b ? 700 : 400} ${sz}px ${FAM(base.font)}`;

/** 간단 HTML(b·i·u·sup·sub·br·색) → 문단[ 글조각{t,b,i,u,sup,sub,color} ] */
export function parseRuns(html) {
  const box = document.createElement('div'); box.innerHTML = String(html || '');
  const paras = [[]];
  const walk = (n, st) => n.childNodes.forEach((c) => {
    if (c.nodeType === 3) { const t = c.nodeValue.replace(/​/g, ''); if (t) paras[paras.length - 1].push(Object.assign({ t: tex(t) }, st)); return; }
    if (c.nodeType !== 1) return;
    const tg = c.tagName; if (tg === 'BR') { paras.push([]); return; }
    const s2 = Object.assign({}, st);
    if (tg === 'B' || tg === 'STRONG') s2.b = true; if (tg === 'I' || tg === 'EM') s2.i = true; if (tg === 'U') s2.u = true;
    if (tg === 'SUP') s2.sup = true; if (tg === 'SUB') s2.sub = true;
    if (c.style && c.style.color) s2.color = toHex(c.style.color).replace('#', '');
    if (c.classList && c.classList.contains('eq')) { paras[paras.length - 1].push(Object.assign({ t: tex('$' + (c.getAttribute('data-tex') || '') + '$') }, s2)); return; }
    if (tg === 'DIV' || tg === 'P') { if (paras[paras.length - 1].length) paras.push([]); walk(c, s2); paras.push([]); return; }
    walk(c, s2);
  });
  walk(box, {});
  while (paras.length > 1 && !paras[paras.length - 1].length) paras.pop();
  return paras;
}

/** 글 상자 그리기: x,y,w,h 안에 st(크기·정렬·줄간격·글머리) 대로 */
function drawText(cx, html, x, y, w, h, st, clip) {
  const sz = st.sz || 18, lh = (st.lh || 1.2) * sz, bul = !!st.bullet, ind = bul ? 1.1 * sz : 0;
  const padX = 7.2, padY = 3.6, inner = w - padX * 2;
  const lines = []; // { items:[{t, r, x}], w, para, first }
  parseRuns(html).forEach((runs, pi) => {
    const maxW = inner - ind; let cur = { items: [], w: 0, para: pi, first: true };
    const push = () => { lines.push(cur); cur = { items: [], w: 0, para: pi, first: false }; };
    runs.forEach((r) => {
      const fs = r.sup || r.sub ? sz * 0.7 : sz; cx.font = font(r, fs, st);
      r.t.split(/(\s+)/).filter((t) => t !== '').forEach((tok) => {
        let tw = cx.measureText(tok).width;
        if (/^\s+$/.test(tok) && !cur.items.length && !cur.first) return;
        if (cur.w + tw <= maxW || (!cur.items.length && tw <= maxW)) { cur.items.push({ t: tok, r, fs, x: cur.w }); cur.w += tw; return; }
        if (/^\s+$/.test(tok)) { push(); return; }
        if (tw <= maxW) { push(); cur.items.push({ t: tok, r, fs, x: 0 }); cur.w = tw; return; }
        for (const ch of tok) { const cw = cx.measureText(ch).width; if (cur.w + cw > maxW && cur.items.length) push(); cur.items.push({ t: ch, r, fs, x: cur.w }); cur.w += cw; }
      });
    });
    push();
  });
  const gap = bul ? 0.35 * sz : 0;
  const total = lines.reduce((a, l, i) => a + lh + (bul && l.first && i > 0 ? gap : 0), 0);
  const va = st.va || 'top';
  let yy = va === 'middle' ? y + (h - total) / 2 : va === 'bottom' ? y + h - padY - total : y + padY;
  cx.save();
  if (clip) { cx.beginPath(); cx.rect(x, y, w, h); cx.clip(); }
  cx.textBaseline = 'alphabetic';
  lines.forEach((l, i) => {
    if (bul && l.first && i > 0) yy += gap;
    const avail = inner - ind, al = st.align || 'left';
    const ox = x + padX + ind + (al === 'center' ? (avail - l.w) / 2 : al === 'right' ? avail - l.w : 0);
    const base = yy + (lh - sz) / 2 + sz * 0.86;
    if (bul && l.first) { cx.font = font({}, sz, st); cx.fillStyle = '#' + (st.color || '000000'); cx.fillText('•', x + padX + 0.1 * sz, base); }
    l.items.forEach((it) => {
      cx.font = font(it.r, it.fs, st); cx.fillStyle = '#' + (it.r.color || st.color || '000000');
      const by = base + (it.r.sup ? -sz * 0.35 : it.r.sub ? sz * 0.15 : 0);
      cx.fillText(it.t, ox + it.x, by);
      if ((it.r.u || st.u) && !/^\s+$/.test(it.t)) { const tw = cx.measureText(it.t).width; cx.fillRect(ox + it.x, by + Math.max(1, sz * 0.08), tw, Math.max(1, sz / 18)); }
    });
    yy += lh;
  });
  cx.restore();
}

/** 표 그리기 (el.tb = { rows:[[{v,b,i,fill,color,align}]], merges:[{r,c,rs,cs}], cw:[], rh:[] }) */
export function tableGeom(tb, w, h) {
  const cw = tb.cw && tb.cw.length ? tb.cw : (tb.rows[0] || []).map(() => 1), rh = tb.rh && tb.rh.length ? tb.rh : tb.rows.map(() => 1);
  const sw = cw.reduce((a, b) => a + b, 0) || 1, shh = rh.reduce((a, b) => a + b, 0) || 1;
  const xs = [0], ys = [0]; cw.forEach((v, i) => xs.push(xs[i] + (v / sw) * w)); rh.forEach((v, i) => ys.push(ys[i] + (v / shh) * h));
  return { xs, ys };
}
function drawTable(cx, el) {
  const tb = el.tb || { rows: [] }, st = el.st || {}; const { xs, ys } = tableGeom(tb, el.w, el.h);
  const covered = new Set(); (tb.merges || []).forEach((m) => { for (let r = m.r; r < m.r + m.rs; r++) for (let c = m.c; c < m.c + m.cs; c++) if (r !== m.r || c !== m.c) covered.add(r + ',' + c); });
  cx.save(); cx.translate(el.x, el.y);
  tb.rows.forEach((row, r) => row.forEach((cell, c) => {
    if (covered.has(r + ',' + c)) return;
    const m = (tb.merges || []).find((q) => q.r === r && q.c === c); const r1 = m ? r + m.rs : r + 1, c1 = m ? c + m.cs : c + 1;
    const x = xs[c], y = ys[r], w = xs[Math.min(c1, xs.length - 1)] - x, h = ys[Math.min(r1, ys.length - 1)] - y;
    const fill = cell.fill || (st.head && r === 0 ? st.head : st.cell || null);
    if (fill) { cx.fillStyle = '#' + fill; cx.fillRect(x, y, w, h); }
    if (st.line !== '') { cx.strokeStyle = '#' + (st.line || '333333'); cx.lineWidth = st.lw || 1; cx.strokeRect(x, y, w, h); }
    if (cell.v !== '' && cell.v != null) drawText(cx, esc(String(cell.v)).replace(/\n/g, '<br>'), x, y, w, h, { sz: st.sz || 14, color: cell.color || st.color || '222222', b: cell.b || (st.headB && r === 0), i: cell.i, align: cell.align || 'center', va: 'middle', lh: 1.15, font: st.font }, true);
  }));
  cx.restore();
}
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const loadImg = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

/** 한 장(슬라이드·포스터 쪽) → 캔버스 */
export async function renderPage(page, W, H, scale) {
  scale = scale || 2;
  const cv = document.createElement('canvas'); cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  const cx = cv.getContext('2d'); cx.scale(scale, scale);
  if (page.bg !== null) { cx.fillStyle = '#' + (page.bg || 'FFFFFF'); cx.fillRect(0, 0, W, H); }
  if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) { /* 무시 */ } }
  for (const el of page.els || []) {
    const st = el.st || {}; cx.save(); cx.globalAlpha = st.op == null ? 1 : st.op;
    if (el.t === 'image') { const im = await loadImg(el.src); if (im) { if (st.rad) { rrect(cx, el.x, el.y, el.w, el.h, st.rad); cx.clip(); } cx.drawImage(im, el.x, el.y, el.w, el.h); } }
    else if (el.t === 'line') { cx.strokeStyle = '#' + (st.line || '000000'); cx.lineWidth = st.lw || 2; cx.beginPath(); cx.moveTo(el.x, el.flip ? el.y + el.h : el.y); cx.lineTo(el.x + el.w, el.flip ? el.y : el.y + el.h); cx.stroke(); }
    else if (el.t === 'table') drawTable(cx, el);
    else if (el.t === 'video') { // 그림으로 저장할 때는 재생 표시만 (유튜브 그림은 다른 사이트라 캔버스에 못 그려요)
      cx.fillStyle = '#16181C'; cx.fillRect(el.x, el.y, el.w, el.h);
      const r = Math.min(el.w, el.h) * 0.13, mx = el.x + el.w / 2, my = el.y + el.h / 2;
      cx.fillStyle = 'rgba(255,255,255,.92)'; cx.beginPath(); cx.arc(mx, my, r, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = '#16181C'; cx.beginPath(); cx.moveTo(mx - r * 0.32, my - r * 0.45); cx.lineTo(mx + r * 0.5, my); cx.lineTo(mx - r * 0.32, my + r * 0.45); cx.closePath(); cx.fill();
      cx.fillStyle = 'rgba(255,255,255,.75)'; cx.font = `${Math.max(10, Math.round(el.h * 0.06))}px 'Malgun Gothic', sans-serif`; cx.textAlign = 'center'; cx.fillText(el.v && el.v.kind === 'yt' ? 'YouTube 동영상' : '동영상', mx, my + r + Math.max(14, el.h * 0.09));
    }
    else {
      if (el.t === 'rect' || el.t === 'ellipse' || st.fill || st.line) {
        cx.beginPath();
        if (el.t === 'ellipse') cx.ellipse(el.x + el.w / 2, el.y + el.h / 2, el.w / 2, el.h / 2, 0, 0, Math.PI * 2); else rrect(cx, el.x, el.y, el.w, el.h, st.rad || 0);
        if (st.fill) { cx.fillStyle = '#' + st.fill; cx.fill(); }
        if (st.line) { cx.strokeStyle = '#' + st.line; cx.lineWidth = st.lw || 1; cx.stroke(); }
      }
      if (el.html) drawText(cx, el.html, el.x, el.y, el.w, el.h, st, el.t !== 'text');
    }
    cx.restore();
  }
  return cv;
}
function rrect(cx, x, y, w, h, r) { r = Math.min(r || 0, w / 2, h / 2); cx.beginPath(); if (!r) { cx.rect(x, y, w, h); return; } cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
export const canvasBlob = (cv, type) => new Promise((ok) => cv.toBlob(ok, type || 'image/png', 0.92));
export async function pagePng(page, W, H, scale) { return canvasBlob(await renderPage(page, W, H, scale)); }
/** 표만 → PNG (엑셀 범위를 그림으로) */
export async function tablePng(tb, opt) {
  opt = opt || {}; const cw = tb.cw || [], rh = tb.rh || []; const w = cw.reduce((a, b) => a + b, 0) || 400, h = rh.reduce((a, b) => a + b, 0) || 200;
  const pad = opt.pad == null ? 8 : opt.pad;
  return pagePng({ bg: 'FFFFFF', els: [{ t: 'table', x: pad, y: pad, w, h, tb, st: Object.assign({ sz: 13 }, opt.st) }] }, w + pad * 2, h + pad * 2, opt.scale || 2);
}
export async function blobToDataUrl(b) { return new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(b); }); }

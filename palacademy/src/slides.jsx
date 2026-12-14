// 발표 자료 편집기 (파워포인트처럼): 슬라이드 목록 · 개체 선택/이동/크기 · 글상자 · 도형 · 그림 · 테마 · 슬라이드 쇼 · .pptx 내려받기
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AC, clone, esc, fileForAi, fmt, fromDom, html2plain, insertEq, insertText, plain2html, renderEq, toDom, uid, useAutosave, useUndo } from './lib.js';
import { Big, Btn, ColorBtn, Dialog, Drop, EqDialog, Field, Frame, Group, Icon, MenuItem, Row, Small, Stack, SYMBOLS, Zoom, toast } from './ui.jsx';
import { pptx } from './ooxml.js';
import { AiPanel, AiToggle, aiPanelDefault, rememberAiPanel } from './assist.jsx';
import { blobToDataUrl, canvasBlob, renderPage, tableGeom } from './render.js';
import { blankTable, SheetPick, tableBox, tsvTable, TableEdit } from './tablepick.jsx';
import { PosterSide, scaleEls, sizeName, templatePage } from './poster.jsx';

const SW = 960, SH = 540;
export const sizeOf = (d) => (d && d.size && d.size.w ? d.size : { w: SW, h: SH });
export const THEMES = {
  white: { name: '흰색', bg: 'FFFFFF', title: '1F1F1F', text: '262626', sub: '595959', accent: '2F5597' },
  paper: { name: '미색', bg: 'F6F3EA', title: '2B2B2B', text: '333333', sub: '6B6355', accent: '8C6D3F' },
  gray: { name: '회색', bg: 'E9EBEE', title: '1F2329', text: '2E333A', sub: '5B6370', accent: '2E5E8C' },
  navy: { name: '남색', bg: '1E2A42', title: 'FFFFFF', text: 'E4E8EF', sub: 'AEB8C8', accent: 'C9A227' },
  board: { name: '칠판', bg: '23372D', title: 'FFFFFF', text: 'E8EEE8', sub: 'B5C4B8', accent: 'E3C565' },
  black: { name: '검정', bg: '111111', title: 'FFFFFF', text: 'E6E6E6', sub: 'A6A6A6', accent: '4F9BD9' },
};
const FONTS = ['맑은 고딕', '굴림', '돋움', '바탕', '궁서', 'Arial', 'Times New Roman'];
const SIZES = [10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 72];
export const LAYOUTS = [['title', '제목 슬라이드'], ['content', '제목 및 내용'], ['two', '콘텐츠 2개'], ['section', '구역 머리글'], ['titleOnly', '제목만'], ['blank', '빈 화면']];
const TXT = ['text', 'rect', 'ellipse'];
const STY = TXT.concat('table');
const R = (n) => Math.round(n * 2) / 2;

const T = (x, y, w, h, html, st, extra) => Object.assign({ id: uid(), t: 'text', x, y, w, h, html: html || '', st: Object.assign({ sz: 18, align: 'left', va: 'top', lh: 1.2 }, st) }, extra);
function layoutEls(kind, th, c) {
  c = c || {};
  const tt = (x, y, w, h, sz, align, va) => T(x, y, w, h, c.title || '', { sz, b: true, align, va, color: th.title }, { role: 'title', ph: '제목을 입력하세요' });
  const body = (x, y, w, h, html) => T(x, y, w, h, html || '', { sz: c.sz || 20, bullet: c.bullet !== false, color: th.text, lh: 1.3 }, { role: 'body', ph: '텍스트를 입력하세요' });
  switch (kind) {
    case 'title': return [tt(80, 150, 800, 130, 40, 'center', 'bottom'), T(80, 296, 800, 84, c.sub || '', { sz: 20, align: 'center', color: th.sub }, { role: 'sub', ph: '부제목을 입력하세요' })];
    case 'section': return [tt(80, 180, 800, 110, 36, 'left', 'bottom'), T(80, 300, 800, 64, c.sub || '', { sz: 18, color: th.sub }, { role: 'sub', ph: '텍스트를 입력하세요' })];
    case 'two': return [tt(48, 28, 864, 80, 30, 'left', 'middle'), body(48, 124, 420, 380, c.body), body(492, 124, 420, 380, c.body2)];
    case 'titleOnly': return [tt(48, 28, 864, 80, 30, 'left', 'middle')];
    case 'blank': return [];
    default: return [tt(48, 28, 864, 80, 30, 'left', 'middle'), body(48, 124, 864, 380, c.body)];
  }
}
export const newSlide = (kind, theme, c) => { const th = THEMES[theme] || THEMES.white; return { id: uid(), layout: kind, bg: th.bg, els: layoutEls(kind, th, c), notes: (c && c.notes) || '' }; };

/** 개요(제목 + 글머리표) → 슬라이드 */
export function deckFromOutline({ title, subtitle, academy, slides, theme }) {
  theme = theme || 'white';
  const H = (s) => plain2html(String(s == null ? '' : s));
  const out = [newSlide('title', theme, { title: H(title), sub: [subtitle, academy].filter(Boolean).map(H).join('<br>') })];
  (slides || []).forEach((s) => out.push(outlineSlide(s, theme)));
  return { v: 2, theme, slides: out };
}
function outlineSlide(s, theme) {
  const H = (x) => plain2html(String(x == null ? '' : x));
  const bl = (s.bullets || []).map(String); while (bl.length && !bl[bl.length - 1].trim()) bl.pop();
  const chars = bl.join('').length;
  return newSlide('content', theme, { title: H(s.title), body: bl.map(H).join('<br>'), bullet: s.kind !== 'problem', sz: bl.length > 8 || chars > 380 ? 16 : bl.length > 6 || chars > 260 ? 18 : 20, notes: s.notes || '' });
}
/** 저장된 발표(옛 형식 포함) → 편집용 */
export function loadDeck(raw, academy) {
  let j = null; try { j = JSON.parse(raw.json || 'null'); } catch (e) {}
  if (j && !Array.isArray(j) && Array.isArray(j.slides)) return Object.assign({ v: 2, theme: 'white' }, j);
  return deckFromOutline({ title: raw.title, subtitle: raw.subtitle, academy, slides: Array.isArray(j) ? j : [] });
}
const outlineOf = (sl) => {
  const t = sl.els.find((e) => e.role === 'title'); const body = sl.els.filter((e) => TXT.includes(e.t) && e.role !== 'title' && e.html);
  return { title: t ? html2plain(t.html) : '', bullets: body.flatMap((e) => html2plain(e.html).split('\n')), notes: sl.notes || '' };
};

function themeDeck(d, key) {
  const nt = THEMES[key], old = THEMES[d.theme] || THEMES.white; d.theme = key;
  d.slides.forEach((sl) => { if (!sl.bg || sl.bg === old.bg) sl.bg = nt.bg; sl.els.forEach((e) => {
    const st = e.st || (e.st = {});
    if (e.t === 'line') { if (st.line === old.title) st.line = nt.title; return; }
    if (!TXT.includes(e.t)) return;
    if (e.t !== 'text') { if (st.fill === old.accent) st.fill = nt.accent; return; }
    if (e.role === 'title' || st.color === old.title) st.color = nt.title; else if (e.role === 'sub' || st.color === old.sub) st.color = nt.sub; else if (!st.color || st.color === old.text) st.color = nt.text;
  }); });
  return d;
}

/* AI 도우미 명령 실행: 번호는 실행 전 기준 */
function applySlideOps(d, ops) {
  let n = 0, go = null; const ids = d.slides.map((x) => x.id); const idOf = (no) => ids[Math.floor(Number(no)) - 1];
  const at = (id) => d.slides.findIndex((x) => x.id === id);
  const H = (x) => plain2html(String(x == null ? '' : x));
  const arr = (v) => (Array.isArray(v) ? v.map((x) => String(x == null ? '' : x)) : null);
  for (const o of ops) {
    if (o.op === 'add' && Array.isArray(o.slides) && o.slides.length) {
      const ns = o.slides.slice(0, 40).map((x) => { const bl = arr(x.bullets) || []; const lay = x.layout === 'title' || x.layout === 'section' ? x.layout : 'content';
        const sl = lay === 'content' ? outlineSlide({ title: x.title, bullets: bl, notes: x.notes }, d.theme) : newSlide(lay, d.theme, { title: H(x.title), sub: bl.map(H).join('<br>') });
        sl.notes = String(x.notes || ''); return sl; });
      let i = d.slides.length;
      if (o.after !== undefined && o.after !== null && o.after !== '') { const a = Number(o.after); if (a <= 0) i = 0; else { const k = at(idOf(a)); if (k >= 0) i = k + 1; } }
      d.slides.splice(i, 0, ...ns); n += ns.length; if (go === null) go = i;
    } else if (o.op === 'update') {
      const k = at(idOf(o.no)); if (k < 0) continue; const sl = d.slides[k]; const th = THEMES[d.theme] || THEMES.white;
      if (typeof o.title === 'string') { let t = sl.els.find((e) => e.role === 'title'); if (!t) { t = layoutEls('titleOnly', th)[0]; sl.els.unshift(t); } t.html = H(o.title); }
      const bl = arr(o.bullets);
      if (bl) { let b = sl.els.find((e) => e.role === 'body') || sl.els.find((e) => e.role === 'sub') || sl.els.find((e) => e.t === 'text' && e.role !== 'title');
        if (!b) { b = layoutEls('content', th)[1]; sl.els.push(b); }
        b.html = bl.map(H).join('<br>'); const chars = bl.join('').length; if (b.role === 'body') b.st = Object.assign({}, b.st, { sz: bl.length > 8 || chars > 380 ? 16 : bl.length > 6 || chars > 260 ? 18 : 20 }); }
      if (typeof o.notes === 'string') sl.notes = o.notes;
      n++; if (go === null) go = k;
    } else if (o.op === 'delete' && Array.isArray(o.nos)) {
      const del = o.nos.map(idOf).filter(Boolean); const keep = d.slides.filter((x) => !del.includes(x.id));
      if (keep.length && keep.length < d.slides.length) { n += d.slides.length - keep.length; d.slides = keep; }
    } else if (o.op === 'move') {
      const k = at(idOf(o.no)); if (k < 0) continue; const [x] = d.slides.splice(k, 1); const to = Math.min(d.slides.length, Math.max(0, Math.floor(Number(o.to)) - 1)); d.slides.splice(to, 0, x); n++; go = to;
    } else if (o.op === 'theme' && THEMES[o.theme]) { themeDeck(d, o.theme); n++; }
    else if (o.op === 'shape' && ['rect', 'ellipse', 'line'].includes(o.kind)) {
      const k = at(idOf(o.no)); if (k < 0) continue; const sl = d.slides[k]; const th = THEMES[d.theme] || THEMES.white;
      const pct = (v, max, dflt) => { const num = Number(v); return Number.isFinite(num) ? R(Math.max(0, Math.min(100, num)) / 100 * max) : dflt; };
      const x = pct(o.x, SW, SW / 2 - 100), y = pct(o.y, SH, SH / 2 - 60);
      const w = pct(o.w, SW, o.kind === 'line' ? 300 : 200), h = o.kind === 'line' ? 0 : pct(o.h, SH, o.kind === 'ellipse' ? 160 : 120);
      const color = /^[0-9a-fA-F]{6}$/.test(String(o.color || '')) ? o.color : th.accent;
      const shape = o.kind === 'line' ? { id: uid(), t: 'line', x, y, w, h: 0, st: { line: color, lw: 2 } }
        : { id: uid(), t: o.kind, x, y, w, h, html: o.text ? H(String(o.text)) : '', st: { sz: 18, align: 'center', va: 'middle', color: 'FFFFFF', fill: color, lh: 1.2 } };
      sl.els.push(shape); n++; if (go === null) go = k;
    } else if (o.op === 'go') { const k = at(idOf(o.no)); if (k >= 0) go = k; }
  }
  return { d, n, go };
}
const SLIDE_HINTS = ['이 주제로 수업용 슬라이드 8장을 만들어 줘: ', '지금 슬라이드 글을 더 짧게 줄여 줘', '마지막에 정리 슬라이드를 추가해 줘', '모든 슬라이드에 발표자 메모를 써 줘'];

/* ---------- 그리기 ---------- */
function paraDom(node, html) {
  if (!html) { node.replaceChildren(); return; }
  const tmp = document.createElement('div'); toDom(tmp, html, { color: true });
  const out = []; let cur = document.createElement('div');
  Array.from(tmp.childNodes).forEach((n) => { if (n.nodeName === 'BR') { out.push(cur); cur = document.createElement('div'); } else cur.appendChild(n); });
  out.push(cur); out.forEach((d) => { if (!d.childNodes.length) d.appendChild(document.createElement('br')); });
  node.replaceChildren(...out);
}
const txtStyle = (st) => ({ fontSize: st.sz || 18, color: '#' + (st.color || '000000'), fontFamily: `'${st.font || '맑은 고딕'}', 'Malgun Gothic', sans-serif`, fontWeight: st.b ? 700 : 400, fontStyle: st.i ? 'italic' : 'normal', textDecoration: st.u ? 'underline' : 'none', textAlign: st.align || 'left', lineHeight: st.lh || 1.2, justifyContent: { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[st.va || 'top'] });

function TextBody({ el, editing, onText }) {
  const ref = useRef(null), last = useRef(null);
  useLayoutEffect(() => { if (ref.current && el.html !== last.current) { paraDom(ref.current, el.html); last.current = el.html; } }, [el.html]);
  useLayoutEffect(() => {
    const n = ref.current; if (!n) return;
    if (!editing) { if (!el.html) n.replaceChildren(); return; }
    if (!n.childNodes.length) n.innerHTML = '<div><br></div>';
    n.focus({ preventScroll: true });
    let r = null;
    if (editing.pt && document.caretRangeFromPoint) { r = document.caretRangeFromPoint(editing.pt.x, editing.pt.y); if (r && !n.contains(r.startContainer)) r = null; }
    if (!r) { r = document.createRange(); r.selectNodeContents(n); if (editing.all) {} else r.collapse(false); }
    const s = document.getSelection(); s.removeAllRanges(); s.addRange(r);
  }, [!!editing]);
  const st = el.st || {};
  return <div className={'sx' + (st.bullet ? ' bul' : '')} style={txtStyle(st)}>
    <div ref={ref} className="sx-in" data-ph={el.ph || ''} contentEditable={!!editing} suppressContentEditableWarning spellCheck={false}
      onInput={() => { const v = fromDom(ref.current, { color: true }); last.current = v; onText && onText(v, ref.current.scrollHeight); }}
      onKeyDown={(e) => { const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && ['b', 'i', 'u'].includes(k)) { e.preventDefault(); document.execCommand({ b: 'bold', i: 'italic', u: 'underline' }[k]); ref.current.dispatchEvent(new Event('input', { bubbles: true })); } }}
      onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); }}
      onDoubleClick={(e) => { const q = e.target.closest && e.target.closest('.eq'); if (q) window.dispatchEvent(new CustomEvent('ac-eq-edit', { detail: q })); }} />
  </div>;
}
/** 동영상 주소 → {kind:'yt', id, start} | {kind:'file', url}  (유튜브 주소 · 공유 주소 · 쇼츠 · 11자 아이디 · mp4/webm 주소) */
export function parseVideo(s) {
  s = String(s || '').trim(); if (!s) return null;
  const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/.exec(s) || (/^[\w-]{11}$/.test(s) ? [s, s] : null);
  if (m) {
    let start = 0; const q = /[?&#](?:t|start)=([\dhms]+)/.exec(s);
    if (q) { const v = q[1]; if (/^\d+$/.test(v)) start = Number(v); else { const g = (u) => { const r = new RegExp('(\\d+)' + u).exec(v); return r ? Number(r[1]) : 0; }; start = g('h') * 3600 + g('m') * 60 + g('s'); } }
    return { kind: 'yt', id: m[1], start };
  }
  if (/^https?:\/\/\S+\.(mp4|webm|ogv|ogg|mov|m4v)(\?\S*)?$/i.test(s)) return { kind: 'file', url: s };
  return null;
}
const ytThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const ytEmbed = (v, auto) => `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&playsinline=1&modestbranding=1${v.start ? '&start=' + v.start : ''}${auto ? '&autoplay=1' : ''}`;
function VideoView({ o, box, play }) {
  const v = o.v || {};
  if (play) return <div data-el={o.id} className="sl-el vid live" style={box} onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
    {v.kind === 'yt' ? <iframe src={ytEmbed(v, (o.st || {}).auto)} title="동영상" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : <video src={v.url} controls playsInline autoPlay={!!(o.st || {}).auto} />}
  </div>;
  return <div data-el={o.id} className="sl-el vid" style={box}>
    {v.kind === 'yt' ? <img src={ytThumb(v.id)} alt="" draggable={false} /> : <video src={v.url ? v.url + '#t=0.5' : undefined} preload="metadata" muted playsInline />}
    <span className="vid-play" aria-hidden="true" /><span className="vid-tag">{v.kind === 'yt' ? 'YouTube' : '동영상'}</span>
  </div>;
}
function ElView({ el, editing, onText, live, play }) {
  const o = live ? Object.assign({}, el, live) : el; const st = o.st || {};
  const box = { left: o.x, top: o.y, width: o.w, height: o.h };
  if (o.t === 'line') {
    const y1 = o.flip ? o.h : 0, y2 = o.flip ? 0 : o.h;
    return <svg data-el={o.id} className="sl-el line" style={Object.assign(box, { overflow: 'visible' })} width={Math.max(1, o.w)} height={Math.max(1, o.h)}><line x1="0" y1={y1} x2={o.w} y2={y2} stroke="transparent" strokeWidth="14" /><line x1="0" y1={y1} x2={o.w} y2={y2} stroke={'#' + (st.line || '000000')} strokeWidth={st.lw || 2} /></svg>;
  }
  if (st.op != null && st.op < 1) box.opacity = st.op;
  if (o.t === 'image') return <div data-el={o.id} className="sl-el img" style={Object.assign(box, st.rad ? { borderRadius: st.rad, overflow: 'hidden' } : {})}><img src={o.src} alt="" draggable={false} /></div>;
  if (o.t === 'table') return <div data-el={o.id} className="sl-el tbl" style={box}><TableView el={o} /></div>;
  if (o.t === 'video') return <VideoView o={o} box={box} play={play} />;
  const shape = o.t !== 'text';
  const sty = Object.assign(box, { background: st.fill ? '#' + st.fill : 'transparent', border: st.line ? `${st.lw || 1}px solid #${st.line}` : 'none', borderRadius: o.t === 'ellipse' ? '50%' : st.rad || 0 });
  return <div data-el={o.id} className={'sl-el ' + o.t + (editing ? ' editing' : '') + (shape ? ' shape' : '')} style={sty}><TextBody el={o} editing={editing} onText={onText} /></div>;
}
/** 표 개체 (엑셀에서 가져온 표) */
function TableView({ el }) {
  const tb = el.tb || { rows: [] }, st = el.st || {}; const { xs, ys } = tableGeom(tb, el.w, el.h);
  const covered = new Set(); (tb.merges || []).forEach((m) => { for (let r = m.r; r < m.r + m.rs; r++) for (let c = m.c; c < m.c + m.cs; c++) if (r !== m.r || c !== m.c) covered.add(r + ',' + c); });
  const ln = st.line === '' ? 'none' : `${st.lw || 1}px solid #${st.line || '333333'}`; const out = [];
  tb.rows.forEach((row, r) => row.forEach((cell, c) => {
    if (covered.has(r + ',' + c)) return;
    const m = (tb.merges || []).find((q) => q.r === r && q.c === c); const r1 = Math.min(m ? r + m.rs : r + 1, ys.length - 1), c1 = Math.min(m ? c + m.cs : c + 1, xs.length - 1);
    const fill = cell.fill || (st.head && r === 0 ? st.head : st.cell || null); const al = cell.align || 'center';
    out.push(<div key={r + ',' + c} className="tc" style={{ left: xs[c], top: ys[r], width: xs[c1] - xs[c], height: ys[r1] - ys[r], background: fill ? '#' + fill : undefined, border: ln, justifyContent: al === 'left' ? 'flex-start' : al === 'right' ? 'flex-end' : 'center', textAlign: al, fontWeight: cell.b || (st.headB && r === 0) ? 700 : 400, fontStyle: cell.i ? 'italic' : undefined, color: '#' + (cell.color || st.color || '222222') }}>{cell.v}</div>);
  }));
  return <div className="tbv" style={{ fontSize: st.sz || 14, fontFamily: `'${st.font || '맑은 고딕'}', 'Malgun Gothic', sans-serif` }}>{out}</div>;
}
export function SlideView({ slide, scale, size, play }) {
  const z = size || { w: SW, h: SH };
  return <div className="sl-view" style={{ width: z.w * scale, height: z.h * scale }}>
    <div className="sl-slide" style={{ width: z.w, height: z.h, background: '#' + (slide.bg || 'FFFFFF'), transform: `scale(${scale})` }}>{slide.els.map((el) => <ElView key={el.id} el={el} play={play} />)}</div>
  </div>;
}

/* ---------- 이동 · 크기 ---------- */
function snapMove(orig, dx, dy, others, th, SW, SH) {
  const x0 = Math.min(...orig.map((o) => o.x)), y0 = Math.min(...orig.map((o) => o.y)), x1 = Math.max(...orig.map((o) => o.x + o.w)), y1 = Math.max(...orig.map((o) => o.y + o.h));
  const tx = [0, SW / 2, SW], ty = [0, SH / 2, SH];
  others.forEach((o) => { tx.push(o.x, o.x + o.w / 2, o.x + o.w); ty.push(o.y, o.y + o.h / 2, o.y + o.h); });
  const best = (edges, targets, d) => { let b = null; edges.forEach((e) => targets.forEach((t) => { const diff = t - (e + d); if (Math.abs(diff) <= th && (!b || Math.abs(diff) < Math.abs(b.diff))) b = { diff, t }; })); return b; };
  const bx = best([x0, (x0 + x1) / 2, x1], tx, dx), by = best([y0, (y0 + y1) / 2, y1], ty, dy);
  return { dx: dx + (bx ? bx.diff : 0), dy: dy + (by ? by.diff : 0), guides: { x: bx ? bx.t : null, y: by ? by.t : null } };
}
function resizeBox(o, dir, dx, dy, keep) {
  let { x, y, w, h } = o;
  if (dir.includes('e')) w = o.w + dx; if (dir.includes('s')) h = o.h + dy;
  if (dir.includes('w')) { w = o.w - dx; x = o.x + dx; } if (dir.includes('n')) { h = o.h - dy; y = o.y + dy; }
  if (keep && dir.length === 2 && o.w > 0 && o.h > 0) { const r = o.w / o.h; if (w / Math.max(1, h) > r) w = h * r; else h = w / r; if (dir.includes('w')) x = o.x + o.w - w; if (dir.includes('n')) y = o.y + o.h - h; }
  const min = o.t === 'line' ? 0 : 10;
  if (w < min) { if (dir.includes('w')) x = o.x + o.w - min; w = min; }
  if (h < min) { if (dir.includes('n')) y = o.y + o.h - min; h = min; }
  return { x: R(x), y: R(y), w: R(w), h: R(h) };
}
function shrinkImage(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      const w0 = img.naturalWidth, h0 = img.naturalHeight, k = Math.min(1, 1600 / Math.max(w0, h0));
      const fin = (src) => { URL.revokeObjectURL(url); ok({ src, w: w0, h: h0 }); };
      if (k === 1 && file.size < 450000 && /image\/(png|jpeg|gif)/.test(file.type)) { const fr = new FileReader(); fr.onload = () => fin(fr.result); fr.onerror = no; fr.readAsDataURL(file); return; }
      const cv = document.createElement('canvas'); cv.width = Math.round(w0 * k); cv.height = Math.round(h0 * k);
      const g = cv.getContext('2d'); if (file.type !== 'image/png') { g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); }
      g.drawImage(img, 0, 0, cv.width, cv.height); fin(cv.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('그림 파일을 읽지 못했습니다.')); };
    img.src = url;
  });
}

/* ---------- 발표 자료 편집기 ---------- */
export function SlidesEditor({ initial, title0, academy, onBack, onSave, onDelete, openAi, variant }) {
  const U = useUndo(initial);
  const deck = U.value; const slides = deck.slides;
  const poster = variant === 'poster'; const Z = sizeOf(deck); const SW = Z.w, SH = Z.h;
  const [title, setTitle] = useState(title0 || '');
  const [tab, setTab] = useState('home');
  const [side, setSide] = useState(poster ? 'tpl' : null);
  const [cur, setCur] = useState(0);
  const [sel, setSel] = useState([]);
  const [editing, setEditing] = useState(null); // {id, pt}
  const [live, setLive] = useState(null); const liveRef = useRef(null);
  const [guides, setGuides] = useState(null);
  const [marq, setMarq] = useState(null);
  const [zoom, setZoom] = useState(null); // null = 창에 맞춤
  const [fit, setFit] = useState(0.8);
  const [notesOn, setNotesOn] = useState(!poster);
  const [show, setShow] = useState(null);
  const [dlg, setDlg] = useState(openAi && !poster ? 'new' : null);
  const [pick, setPick] = useState(null); const [tedit, setTedit] = useState(null);
  const [eq, setEq] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [dropAt, setDropAt] = useState(null);
  const [aiOn, setAiOn] = useState(aiPanelDefault); const latest = useRef(null);
  const work = useRef(null), slideRef = useRef(null), imgIn = useRef(null), dragIdx = useRef(null), drag = useRef(null), area = useRef('canvas'), clip = useRef(null), printRef = useRef(null);
  const [saveState, flush] = useAutosave((v) => onSave(v.title, v.deck), useMemo(() => ({ title, deck }), [title, deck]));
  const ci = Math.min(cur, slides.length - 1); const slide = slides[ci];
  const s = zoom ? zoom / 100 : fit;
  const th = THEMES[deck.theme] || THEMES.white;
  const setDeck = useCallback((fn, key) => U.set((d) => fn(clone(d)), key), [U.set]);
  latest.current = { deck, ci };
  const toggleAi = () => setAiOn((v) => { rememberAiPanel(!v); return !v; });
  useEffect(() => { const h = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); toggleAi(); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);
  const aiContext = () => { const L = latest.current; return { theme: L.deck.theme, themes: Object.keys(THEMES), current: L.ci + 1, slides: L.deck.slides.map((x, i) => Object.assign({ no: i + 1, layout: x.layout || '' }, outlineOf(x))) }; };
  const aiApply = (ops) => { const r = applySlideOps(clone(latest.current.deck), ops); if (!r.n && r.go === null) return 0; if (r.n) U.set(r.d); setSel([]); setEditing(null); if (r.go !== null) setCur(r.go); return r.n; };
  const setSlide = (fn, key) => setDeck((d) => { const i = Math.min(cur, d.slides.length - 1); d.slides[i] = fn(d.slides[i]) || d.slides[i]; return d; }, key);
  const updEls = (ids, fn, key) => setSlide((sl) => { sl.els.forEach((e) => { if (ids.includes(e.id)) fn(e); }); return sl; }, key);
  const selEls = slide ? slide.els.filter((e) => sel.includes(e.id)) : [];
  const targets = editing ? [editing.id] : sel;
  const first = slide && slide.els.find((e) => e.id === (targets[0] || '')); const fst = (first && first.st) || {};
  const S = useRef({}); S.current = { slide, s, sel, editing, slides, cur: ci, W: SW, H: SH };

  useEffect(() => { if (cur > slides.length - 1) setCur(Math.max(0, slides.length - 1)); }, [slides.length]);
  useEffect(() => { setSel([]); setEditing(null); }, [ci]);
  useLayoutEffect(() => {
    const el = work.current; if (!el) return;
    const ro = new ResizeObserver(() => setFit(Math.max(0.05, Math.min((el.clientWidth - 56) / SW, (el.clientHeight - 48) / SH))));
    ro.observe(el); return () => ro.disconnect();
  }, [SW, SH]);
  useEffect(() => { const h = (e) => setEq({ span: e.detail, tex: e.detail.getAttribute('data-tex') }); window.addEventListener('ac-eq-edit', h); return () => window.removeEventListener('ac-eq-edit', h); }, []);

  /* ----- 슬라이드 ----- */
  const addSlide = (kind, at) => { const i = at == null ? ci + 1 : at; setDeck((d) => { d.slides.splice(i, 0, poster ? { id: uid(), layout: 'poster', bg: (d.slides[ci] || {}).bg || 'FFFFFF', els: [], notes: '' } : newSlide(kind || (i === 0 ? 'title' : 'content'), d.theme)); return d; }); setCur(i); };
  const dupSlide = (i = ci) => { setDeck((d) => { const c = clone(d.slides[i]); c.id = uid(); c.els.forEach((e) => { e.id = uid(); }); d.slides.splice(i + 1, 0, c); return d; }); setCur(i + 1); };
  const delSlide = (i = ci) => { if (slides.length <= 1) return toast('슬라이드가 하나 이상 있어야 합니다.', 'err'); setDeck((d) => { d.slides.splice(i, 1); return d; }); setCur(Math.max(0, i - 1)); };
  const moveSlide = (from, to) => { if (to === from || to === from + 1) return; setDeck((d) => { const [x] = d.slides.splice(from, 1); d.slides.splice(to > from ? to - 1 : to, 0, x); return d; }); setCur(to > from ? to - 1 : to); };
  const relayout = (kind) => setSlide((sl) => {
    const t = sl.els.find((e) => e.role === 'title'); const bodies = sl.els.filter((e) => e.role === 'body' || e.role === 'sub');
    const keep = sl.els.filter((e) => !e.role);
    const els = layoutEls(kind, th, { title: t ? t.html : '', body: bodies[0] ? bodies[0].html : '', body2: bodies[1] ? bodies[1].html : '', sub: bodies[0] ? bodies[0].html : '' });
    if (kind === 'title' || kind === 'section') { const extra = bodies.slice(1).filter((b) => b.html); if (extra.length) keep.push(...extra); }
    return Object.assign(sl, { layout: kind, els: els.concat(keep) });
  });

  /* ----- 개체 ----- */
  const addEl = (el, edit) => { setSlide((sl) => { sl.els.push(el); return sl; }); setSel([el.id]); if (edit) setEditing({ id: el.id }); area.current = 'canvas'; };
  const K = Math.min(SW / 960, SH / 540); const KR = (n) => R(n * K);
  const addText = () => addEl(T(R(SW / 2 - KR(180)), R(SH / 2 - KR(22)), KR(360), KR(44), '', { sz: Math.round(18 * K), color: th.text }), true);
  const addShape = (t) => addEl(t === 'line' ? { id: uid(), t: 'line', x: R(SW / 2 - KR(150)), y: R(SH / 2), w: KR(300), h: 0, st: { line: th.title, lw: 2 } } : { id: uid(), t, x: R(SW / 2 - KR(100)), y: R(SH / 2 - KR(60)), w: KR(200), h: KR(t === 'ellipse' ? 160 : 120), html: '', st: { sz: Math.round(18 * K), align: 'center', va: 'middle', color: 'FFFFFF', fill: th.accent, lh: 1.2 } });
  const addTable = (tb, o) => {
    o = o || {}; const b = tableBox(tb, SW * 0.86, SH * 0.72);
    addEl({ id: uid(), t: 'table', x: R((SW - b.w) / 2), y: R((SH - b.h) / 2), w: b.w, h: b.h, tb, st: { sz: Math.max(10, Math.min(40, Math.round((b.k ? 14 * b.k : 16 * K)))), line: '555555', lw: 1, color: '222222', cell: 'FFFFFF', head: o.head ? 'DCE6F2' : '', headB: !!o.head } });
  };
  const fitPage = (fn) => setSlide((sl) => fn(sl) || sl);
  const [vidDlg, setVidDlg] = useState(false);
  const addVideo = (v, auto) => { const w = R(SW * 0.62), h = R(w * 9 / 16); addEl({ id: uid(), t: 'video', x: R((SW - w) / 2), y: R(Math.max(KR(20), (SH - h) / 2 + KR(30))), w, h, v, st: auto ? { auto: true } : {} }); };
  const addImage = async (file) => {
    if (!file || !/^image\//.test(file.type)) return;
    try { const im = await shrinkImage(file); let w = im.w, h = im.h; const k = Math.min(1, SW * 0.66 / w, SH * 0.74 / h); w = R(w * k); h = R(h * k); addEl({ id: uid(), t: 'image', x: R((SW - w) / 2), y: R((SH - h) / 2), w, h, src: im.src, st: {} }); }
    catch (e) { toast(e.message, 'err'); }
  };
  const delEls = () => { if (!sel.length) return; setSlide((sl) => { sl.els = sl.els.filter((e) => !sel.includes(e.id)); return sl; }); setSel([]); };
  const dupEls = (list, dx = 16) => { const add = (list || selEls).map((e) => Object.assign(clone(e), { id: uid(), x: e.x + dx, y: e.y + dx, role: undefined, ph: undefined })); if (!add.length) return; setSlide((sl) => { sl.els.push(...add); return sl; }); setSel(add.map((e) => e.id)); };
  const order = (how) => setSlide((sl) => {
    const ids = sel; const inS = sl.els.filter((e) => ids.includes(e.id)), out = sl.els.filter((e) => !ids.includes(e.id));
    if (how === 'front') sl.els = out.concat(inS); else if (how === 'back') sl.els = inS.concat(out);
    else { const a = sl.els.slice(); const idx = a.map((e, i) => (ids.includes(e.id) ? i : -1)).filter((i) => i >= 0); (how === 'fwd' ? idx.reverse() : idx).forEach((i) => { const j = how === 'fwd' ? i + 1 : i - 1; if (j < 0 || j >= a.length || ids.includes(a[j].id)) return; [a[i], a[j]] = [a[j], a[i]]; }); sl.els = a; }
    return sl;
  });
  const alignEls = (how) => { if (!selEls.length) return; const one = selEls.length === 1; const x0 = one ? 0 : Math.min(...selEls.map((e) => e.x)), x1 = one ? SW : Math.max(...selEls.map((e) => e.x + e.w)), y0 = one ? 0 : Math.min(...selEls.map((e) => e.y)), y1 = one ? SH : Math.max(...selEls.map((e) => e.y + e.h)); updEls(sel, (e) => { if (how === 'l') e.x = x0; if (how === 'c') e.x = R((x0 + x1 - e.w) / 2); if (how === 'r') e.x = x1 - e.w; if (how === 't') e.y = y0; if (how === 'm') e.y = R((y0 + y1 - e.h) / 2); if (how === 'b') e.y = y1 - e.h; }); };
  const stPatch = (patch, key) => targets.length && updEls(targets, (e) => { e.st = Object.assign({}, e.st, typeof patch === 'function' ? patch(e.st || {}) : patch); }, key);
  const inline = (cmd, val, k) => { if (editing) fmt(cmd, val); else if (k) stPatch((st) => ({ [k]: !st[k] })); };

  /* ----- 글 편집 ----- */
  const startEdit = (id, pt) => { const e = slide.els.find((x) => x.id === id); if (e && e.t === 'table') { setSel([id]); setTedit(id); return; } if (!e || !TXT.includes(e.t)) return; setSel([id]); setEditing({ id, pt }); };
  const endEdit = () => {
    const id = editing && editing.id; setEditing(null); if (!id) return;
    const e = slide.els.find((x) => x.id === id);
    if (e && e.t === 'text' && !e.ph && !html2plain(e.html).trim() && !/\$/.test(e.html)) { setSlide((sl) => { sl.els = sl.els.filter((x) => x.id !== id); return sl; }); setSel([]); }
  };
  const onText = (id) => (v, sh) => setSlide((sl) => { const e = sl.els.find((x) => x.id === id); if (e) { e.html = v; if (e.t === 'text' && sh + 8 > e.h) e.h = R(sh + 8); } return sl; }, 'txt' + id);

  /* ----- 마우스 ----- */
  const toSlide = (e) => { const r = slideRef.current.getBoundingClientRect(); return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }; };
  const onDown = (e) => {
    if (e.button !== 0 || !slideRef.current) return;
    area.current = 'canvas';
    const hd = e.target.closest('[data-h]'); const node = e.target.closest('[data-el]');
    if (editing && node && node.getAttribute('data-el') === editing.id) return;
    if (editing) endEdit();
    const p = toSlide(e);
    if (hd) { e.preventDefault(); const id = hd.getAttribute('data-for'); drag.current = { mode: 'resize', dir: hd.getAttribute('data-h'), id, p0: p, orig: clone(slide.els.find((x) => x.id === id)) }; return; }
    if (node) {
      e.preventDefault(); const id = node.getAttribute('data-el');
      let ns = sel; if (e.shiftKey || e.ctrlKey || e.metaKey) ns = sel.includes(id) ? sel.filter((x) => x !== id) : sel.concat(id); else if (!sel.includes(id)) ns = [id];
      setSel(ns); drag.current = { mode: 'move', p0: p, ids: ns, orig: slide.els.filter((x) => ns.includes(x.id)).map(clone) }; return;
    }
    e.preventDefault(); setSel([]); drag.current = { mode: 'marquee', p0: p };
  };
  useEffect(() => {
    const mv = (e) => {
      const d = drag.current; if (!d) return; const p = toSlide(e); let dx = p.x - d.p0.x, dy = p.y - d.p0.y; const sc = S.current.s;
      if (d.mode === 'move') {
        if (!d.moved && Math.abs(dx) * sc < 3 && Math.abs(dy) * sc < 3) return; d.moved = true;
        if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        const sn = e.altKey ? { dx, dy, guides: null } : snapMove(d.orig, dx, dy, S.current.slide.els.filter((x) => !d.ids.includes(x.id)), 6 / sc, S.current.W, S.current.H);
        const lv = {}; d.orig.forEach((o) => { lv[o.id] = { x: R(o.x + sn.dx), y: R(o.y + sn.dy) }; }); liveRef.current = lv; setLive(lv); setGuides(sn.guides);
      } else if (d.mode === 'resize') { const lv = { [d.id]: resizeBox(d.orig, d.dir, dx, dy, e.shiftKey || d.orig.t === 'image' || d.orig.t === 'video') }; liveRef.current = lv; setLive(lv); }
      else setMarq({ x: Math.min(d.p0.x, p.x), y: Math.min(d.p0.y, p.y), w: Math.abs(dx), h: Math.abs(dy) });
    };
    const up = () => {
      const d = drag.current; drag.current = null; if (!d) return;
      const lv = liveRef.current; liveRef.current = null; setLive(null); setGuides(null);
      if (lv && (d.mode === 'move' || d.mode === 'resize')) setSlide((sl) => { sl.els.forEach((x) => { if (lv[x.id]) Object.assign(x, lv[x.id]); }); return sl; });
      if (d.mode === 'marquee') { setMarq((m) => { if (m && m.w > 2 && m.h > 2) setSel(S.current.slide.els.filter((x) => x.x >= m.x && x.y >= m.y && x.x + x.w <= m.x + m.w && x.y + x.h <= m.y + m.h).map((x) => x.id)); return null; }); }
    };
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
    return () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); };
  }, [cur]);

  /* ----- 키보드 · 클립보드 ----- */
  useEffect(() => {
    const isField = (t) => t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]');
    const kd = (e) => {
      if (show || document.querySelector('.dlg-wrap')) return;
      const k = e.key, ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && k.toLowerCase() === 's') { e.preventDefault(); flush(); return; }
      if (k === 'F5' && !poster) { e.preventDefault(); setShow({ start: e.shiftKey || e.altKey ? ci : 0, presenter: e.altKey }); return; }
      if (editing) { if (k === 'Escape') { e.preventDefault(); endEdit(); } return; }
      if (isField(e.target)) return;
      if (ctrl && (k.toLowerCase() === 'z' || k.toLowerCase() === 'y')) { e.preventDefault(); if (k.toLowerCase() === 'y' || e.shiftKey) U.redo(); else U.undo(); return; }
      if (area.current === 'thumbs') {
        if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); delSlide(); }
        else if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); setCur(Math.max(0, Math.min(slides.length - 1, ci + (k === 'ArrowDown' ? 1 : -1)))); }
        else if (ctrl && k.toLowerCase() === 'd') { e.preventDefault(); dupSlide(); }
        else if (k === 'Enter') { e.preventDefault(); addSlide(); }
        return;
      }
      if (ctrl && k.toLowerCase() === 'a') { e.preventDefault(); setSel(slide.els.map((x) => x.id)); return; }
      if (ctrl && k.toLowerCase() === 'd') { e.preventDefault(); dupEls(); return; }
      if (ctrl && ['b', 'i', 'u'].includes(k.toLowerCase()) && sel.length) { e.preventDefault(); stPatch((st) => ({ [k.toLowerCase()]: !st[k.toLowerCase()] })); return; }
      if (k === 'Escape') { setSel([]); return; }
      if ((k === 'Delete' || k === 'Backspace') && sel.length) { e.preventDefault(); delEls(); return; }
      if ((k === 'Enter' || k === 'F2') && sel.length === 1) { e.preventDefault(); startEdit(sel[0]); return; }
      if (k.startsWith('Arrow')) {
        e.preventDefault(); const n = e.shiftKey ? 10 : 1;
        if (!sel.length) { if (k === 'ArrowDown' || k === 'ArrowRight') setCur(Math.min(slides.length - 1, ci + 1)); else setCur(Math.max(0, ci - 1)); return; }
        updEls(sel, (x) => { if (k === 'ArrowLeft') x.x -= n; if (k === 'ArrowRight') x.x += n; if (k === 'ArrowUp') x.y -= n; if (k === 'ArrowDown') x.y += n; }, 'nudge');
        return;
      }
      if (k === 'PageDown') setCur(Math.min(slides.length - 1, ci + 1)); if (k === 'PageUp') setCur(Math.max(0, ci - 1));
    };
    const cp = (e) => {
      if (editing || isField(e.target) || show) return;
      if (area.current === 'thumbs') { clip.current = { slide: clone(slide) }; e.clipboardData.setData('text/plain', '[PAL 슬라이드]'); e.preventDefault(); if (e.type === 'cut') delSlide(); return; }
      if (!selEls.length) return;
      clip.current = { els: clone(selEls), n: 0 }; e.clipboardData.setData('text/plain', selEls.map((x) => html2plain(x.html || '')).join('\n') || '[PAL 개체]'); e.preventDefault();
      if (e.type === 'cut') delEls();
    };
    const ps = (e) => {
      if (editing || isField(e.target) || show) return;
      const cd = e.clipboardData; const f = Array.from(cd.files || []).find((x) => /^image\//.test(x.type));
      if (f) { e.preventDefault(); addImage(f); return; }
      const t = cd.getData('text/plain'); const c = clip.current;
      if (c && c.slide && t === '[PAL 슬라이드]') { e.preventDefault(); const ns = clone(c.slide); ns.id = uid(); ns.els.forEach((x) => { x.id = uid(); }); setDeck((d) => { d.slides.splice(ci + 1, 0, ns); return d; }); setCur(ci + 1); return; }
      if (c && c.els && (t === '[PAL 개체]' || t === c.els.map((x) => html2plain(x.html || '')).join('\n'))) { e.preventDefault(); c.n++; dupEls(c.els, 16 * c.n); return; }
      const tbl = tsvTable(t); if (tbl) { e.preventDefault(); addTable(tbl, { head: true }); return; }
      if (t && t.trim()) { e.preventDefault(); const h = plain2html(t.trim()); addEl(T(R(SW * 0.125), R(SH * 0.26), R(SW * 0.75), KR(60), h, { sz: Math.round(18 * K), color: th.text })); }
    };
    document.addEventListener('keydown', kd); document.addEventListener('copy', cp); document.addEventListener('cut', cp); document.addEventListener('paste', ps);
    return () => { document.removeEventListener('keydown', kd); document.removeEventListener('copy', cp); document.removeEventListener('cut', cp); document.removeEventListener('paste', ps); };
  });

  /* ----- 테마 ----- */
  const applyTheme = (key) => setDeck((d) => themeDeck(d, key));


  /* ----- 내보내기 ----- */
  const exportDeck = async () => {
    const out = [];
    for (const sl of slides) {
      const els = [];
      for (const e of sl.els) {
        if (e.t === 'text' && !e.html) continue;
        if (e.t === 'table') { const cv = await renderPage({ bg: null, els: [Object.assign({}, e, { x: 0, y: 0 })] }, Math.max(1, e.w), Math.max(1, e.h), 2); els.push({ id: e.id, t: 'image', x: e.x, y: e.y, w: e.w, h: e.h, src: await blobToDataUrl(await canvasBlob(cv)), st: {} }); continue; }
        els.push(e);
      }
      out.push({ bg: sl.bg, els });
    }
    return { title, size: Z, slides: out };
  };
  const download = async () => { await flush(); try { AC().download(`${title || '발표'}.pptx`, pptx(await exportDeck())); } catch (e) { toast('파일을 만들지 못했습니다: ' + e.message, 'err'); } };
  const pngScale = Math.max(SW, SH) <= 1300 ? 2 : 1;
  const fname = (i) => `${title || (poster ? '디자인' : '발표')}${slides.length > 1 ? '-' + (i + 1) : ''}.png`;
  const savePng = async (all) => {
    await flush();
    try { const list = all ? slides.map((_, i) => i) : [ci]; for (const i of list) { const cv = await renderPage(slides[i], SW, SH, pngScale); AC().download(fname(i), await canvasBlob(cv)); } }
    catch (e) { toast('그림을 만들지 못했습니다: ' + e.message, 'err'); }
  };
  const copyPng = async () => {
    try {
      if (!navigator.clipboard || !window.ClipboardItem) throw new Error('이 브라우저는 그림 복사를 지원하지 않습니다. [PNG 저장]을 써 주세요.');
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': renderPage(slides[ci], SW, SH, pngScale).then((cv) => canvasBlob(cv)) })]);
      toast('그림을 복사했습니다. 캔바 · 카카오톡 등에 Ctrl+V 로 붙여 넣으세요.');
    } catch (e) { toast(e.message || String(e), 'err'); }
  };
  const pk = poster ? 1 : 1.3333, pmm = { w: Math.round(SW * pk * 25.4 / 96 * 100) / 100, h: Math.round(SH * pk * 25.4 / 96 * 100) / 100 };
  useEffect(() => {
    if (!printing || !printRef.current) return;
    const html = printRef.current.innerHTML; setPrinting(false);
    const w = window.open('', '_blank'); if (!w) return toast('팝업 차단을 해제해 주세요.', 'err');
    const css = Array.from(document.querySelectorAll('link[rel=stylesheet]')).map((l) => `<link rel="stylesheet" href="${l.href}">`).join('');
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title>${css}<style>@page{size:${pmm.w}mm ${pmm.h}mm;margin:0}html,body{margin:0;background:#fff}.sl-view{break-after:page;overflow:hidden;width:${pmm.w}mm!important;height:${pmm.h}mm!important}.sl-view .sl-slide{transform:scale(${pk})!important}.sl-view:last-child{break-after:auto}.sx-in:empty:before{content:none!important}</style></head><body>${html}<script>onload=function(){setTimeout(function(){print()},300)}<\/script></body></html>`);
    w.document.close();
  }, [printing]);

  /* ----- AI ----- */
  const onAi = (r, how) => {
    const ns = (r.slides || []).map((x) => outlineSlide(x, deck.theme));
    if (how === 'replace') { setDeck((d) => { d.slides = [newSlide('title', d.theme, { title: plain2html(r.title || title), sub: [r.subtitle, academy].filter(Boolean).map(plain2html).join('<br>') })].concat(ns); return d; }); setCur(0); if (r.title) setTitle(r.title); }
    else { setDeck((d) => { d.slides.splice(ci + 1, 0, ...ns); return d; }); setCur(ci + 1); }
  };

  /* ----- 포스터 ----- */
  const onTemplate = (k) => { setSel([]); setEditing(null); setSlide((sl) => Object.assign(sl, templatePage(k, Z), { id: sl.id })); };
  const onSize = (z) => { if (z.w === SW && z.h === SH) return; setSel([]); setEditing(null); setDeck((d) => { const kx = z.w / SW, ky = z.h / SH; d.slides.forEach((sl) => { sl.els = scaleEls(sl.els, kx, ky); }); d.size = { w: z.w, h: z.h }; return d; }); setZoom(null); };
  const onDropFile = (e) => { const f = Array.from((e.dataTransfer && e.dataTransfer.files) || []).find((x) => /^image\//.test(x.type)); if (f) { e.preventDefault(); addImage(f); } };

  /* ----- 리본 ----- */
  const sizeNow = fst.sz || 18;
  const step = (dir) => { const i = SIZES.findIndex((n) => n >= sizeNow); const j = Math.max(0, Math.min(SIZES.length - 1, (i < 0 ? SIZES.length - 1 : i) + dir)); stPatch({ sz: SIZES[j] }); };
  const canTxt = targets.length > 0 && slide && slide.els.some((e) => targets.includes(e.id) && STY.includes(e.t));
  const layoutMenu = (fn) => LAYOUTS.map(([k, l]) => <MenuItem key={k} icon="slide" label={l} onClick={() => fn(k)} />);
  const shapes = <><Small icon="text" title="텍스트 상자" onClick={addText} /><Small icon="rect" title="사각형" onClick={() => addShape('rect')} /><Small icon="ellipse" title="타원" onClick={() => addShape('ellipse')} /><Small icon="line" title="선" onClick={() => addShape('line')} /></>;
  const symDrop = <Drop button={<Big icon="omega" label="기호 ▾" />}><div className="sym-grid">{SYMBOLS.map((x) => <button key={x} type="button" onClick={() => { if (!editing || !insertText(x)) toast('글상자 안을 먼저 클릭하세요.', 'err'); }}>{x}</button>)}</div></Drop>;
  const ribbon = {
    file: poster ? <>
      <Group label="그림으로 저장"><Big icon="image" label="PNG (이 페이지)" onClick={() => savePng(false)} /><Stack><Small icon="download" label="모든 페이지 PNG" disabled={slides.length < 2} onClick={() => savePng(true)} /><Small icon="copy" label="그림으로 복사" onClick={copyPng} /></Stack></Group>
      <Group label="인쇄 · 파일"><Big icon="print" label="인쇄 · PDF" onClick={async () => { await flush(); setPrinting(true); }} /><Big icon="ppt" label="파워포인트 (.pptx)" onClick={download} /></Group>
      <Group label="안내"><div className="rb-note">PNG 그림은 캔바 · PAL 디자인 · 블로그 · 카카오톡에 그대로 올릴 수 있습니다.<br />[그림으로 복사] 후 캔바에서 Ctrl+V 하면 바로 들어갑니다.</div></Group>
      {onDelete ? <Group label="문서"><Big icon="trash" label="삭제" onClick={onDelete} /></Group> : null}
    </> : <>
      <Group label="내려받기"><Big icon="ppt" label="파워포인트 (.pptx)" onClick={download} /><Big icon="print" label="인쇄 · PDF" onClick={async () => { await flush(); setPrinting(true); }} /></Group>
      <Group label="그림"><Big icon="image" label="PNG (이 슬라이드)" onClick={() => savePng(false)} /><Stack><Small icon="download" label="모든 슬라이드 PNG" onClick={() => savePng(true)} /><Small icon="copy" label="그림으로 복사" onClick={copyPng} /></Stack></Group>
      <Group label="안내"><div className="rb-note">발표자 메모는 .pptx 파일에 들어가지 않습니다.<br />수식은 글자로 바뀌어 들어갑니다.</div></Group>
      <Group label="문서"><Big icon="trash" label="삭제" onClick={onDelete} /></Group>
    </>,
    home: <>
      <Group label="실행 취소"><Stack><Small icon="undo" label="실행 취소" disabled={!U.canUndo} onClick={U.undo} /><Small icon="redo" label="다시 실행" disabled={!U.canRedo} onClick={U.redo} /></Stack></Group>
      {poster ? <Group label="페이지"><Big icon="slideNew" label="새 페이지" onClick={() => addSlide()} /><Stack><Small icon="copy" label="복제" onClick={() => dupSlide()} /><Small icon="trash" label="삭제" onClick={() => delSlide()} /></Stack></Group>
        : <Group label="슬라이드"><Drop button={<Big icon="slideNew" label="새 슬라이드 ▾" />}>{layoutMenu((k) => addSlide(k))}</Drop><Stack><Drop button={<Small icon="slide" label="레이아웃 ▾" />}>{layoutMenu(relayout)}</Drop><Small icon="copy" label="복제" onClick={() => dupSlide()} /><Small icon="trash" label="삭제" onClick={() => delSlide()} /></Stack></Group>}
      <Group label="글꼴"><div className="rb-col">
        <Row><select className="rb-sel wide" value={fst.font || '맑은 고딕'} disabled={!canTxt} onChange={(e) => stPatch({ font: e.target.value })} aria-label="글꼴">{FONTS.map((f) => <option key={f}>{f}</option>)}</select><select className="rb-sel" value={sizeNow} disabled={!canTxt} onChange={(e) => stPatch({ sz: Number(e.target.value) })} aria-label="글자 크기">{(SIZES.includes(sizeNow) ? SIZES : SIZES.concat(sizeNow).sort((a, b) => a - b)).map((n) => <option key={n} value={n}>{n}</option>)}</select><Small text="가↑" title="글꼴 크기 크게" disabled={!canTxt} onClick={() => step(1)} /><Small text="가↓" title="글꼴 크기 작게" disabled={!canTxt} onClick={() => step(-1)} /></Row>
        <Row><Small text="가" title="굵게 (Ctrl+B)" active={!editing && fst.b} disabled={!canTxt} onClick={() => inline('bold', null, 'b')} /><Small text="가" title="기울임꼴 (Ctrl+I)" active={!editing && fst.i} disabled={!canTxt} onClick={() => inline('italic', null, 'i')} /><Small text="가" title="밑줄 (Ctrl+U)" active={!editing && fst.u} disabled={!canTxt} onClick={() => inline('underline', null, 'u')} /><Small text="x²" title="위 첨자" disabled={!editing} onClick={() => fmt('superscript')} /><Small text="x₂" title="아래 첨자" disabled={!editing} onClick={() => fmt('subscript')} /><ColorBtn icon="text" label="글꼴 색" value={fst.color} onPick={(c) => { if (editing) fmt('foreColor', '#' + (c || '000000')); else stPatch({ color: c || '000000' }); }} /><Small icon="clear" title="서식 지우기" disabled={!canTxt} onClick={() => { if (editing) fmt('removeFormat'); else updEls(targets, (x) => { if (x.html) x.html = x.html.replace(/<(?!br)[^>]+>/g, ''); x.st = Object.assign({}, x.st, { b: false, i: false, u: false }); }); }} /></Row>
      </div></Group>
      <Group label="단락"><div className="rb-col">
        <Row><Small icon="bullet" title="글머리 기호" active={!!fst.bullet} disabled={!canTxt} onClick={() => stPatch((st) => ({ bullet: !st.bullet }))} /><Small icon="alignL" title="왼쪽 맞춤" active={(fst.align || 'left') === 'left'} disabled={!canTxt} onClick={() => stPatch({ align: 'left' })} /><Small icon="alignC" title="가운데 맞춤" active={fst.align === 'center'} disabled={!canTxt} onClick={() => stPatch({ align: 'center' })} /><Small icon="alignR" title="오른쪽 맞춤" active={fst.align === 'right'} disabled={!canTxt} onClick={() => stPatch({ align: 'right' })} /></Row>
        <Row><Small icon="vTop" title="위쪽 맞춤" active={(fst.va || 'top') === 'top'} disabled={!canTxt} onClick={() => stPatch({ va: 'top' })} /><Small icon="vMid" title="중간 맞춤" active={fst.va === 'middle'} disabled={!canTxt} onClick={() => stPatch({ va: 'middle' })} /><Small icon="vBot" title="아래쪽 맞춤" active={fst.va === 'bottom'} disabled={!canTxt} onClick={() => stPatch({ va: 'bottom' })} /><select className="rb-sel" value={fst.lh || 1.2} disabled={!canTxt} onChange={(e) => stPatch({ lh: Number(e.target.value) })} aria-label="줄 간격">{[1, 1.2, 1.3, 1.5, 2].map((n) => <option key={n} value={n}>줄 {n}</option>)}</select></Row>
      </div></Group>
      <Group label="그리기"><div className="rb-col">
        <Row>{shapes}</Row>
        <Row><ColorBtn icon="fill" label="도형 채우기" value={fst.fill} none="채우기 없음" onPick={(c) => stPatch({ fill: c })} /><ColorBtn icon="border" label="도형 윤곽선" value={fst.line} none="윤곽선 없음" onPick={(c) => stPatch({ line: c })} /><select className="rb-sel" value={fst.lw || 1} disabled={!targets.length} onChange={(e) => stPatch({ lw: Number(e.target.value) })} aria-label="선 굵기">{[0.75, 1, 1.5, 2, 3, 4.5, 6].map((n) => <option key={n} value={n}>{n}pt</option>)}</select></Row>
      </div></Group>
      {poster && <Group label="모양"><div className="rb-col">
        <Row><span className="rb-lbl">모서리</span><select className="rb-sel" value={fst.rad || 0} disabled={!targets.length} onChange={(e) => stPatch({ rad: Number(e.target.value) || undefined })} aria-label="모서리 둥글게">{[0, 4, 8, 12, 16, 24, 32, 48, 999].map((n) => <option key={n} value={n}>{n === 999 ? '최대' : n}</option>)}</select></Row>
        <Row><span className="rb-lbl">투명도</span><select className="rb-sel" value={fst.op == null ? 1 : fst.op} disabled={!targets.length} onChange={(e) => stPatch({ op: Number(e.target.value) === 1 ? undefined : Number(e.target.value) })} aria-label="불투명도">{[1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2].map((n) => <option key={n} value={n}>{Math.round((1 - n) * 100)}%</option>)}</select></Row>
      </div></Group>}
      <Group label="정렬"><Stack><Small icon="front" label="맨 앞으로" disabled={!sel.length} onClick={() => order('front')} /><Small icon="backward" label="맨 뒤로" disabled={!sel.length} onClick={() => order('back')} />
        <Drop button={<Small icon="alignC" label="맞춤 ▾" disabled={!sel.length} />}>{[['l', '왼쪽 맞춤'], ['c', '가운데 맞춤'], ['r', '오른쪽 맞춤'], ['t', '위쪽 맞춤'], ['m', '중간 맞춤'], ['b', '아래쪽 맞춤']].map(([k, l]) => <MenuItem key={k} label={l} onClick={() => alignEls(k)} />)}<MenuItem label="앞으로 가져오기" onClick={() => order('fwd')} /><MenuItem label="뒤로 보내기" onClick={() => order('bwd')} /></Drop></Stack></Group>
    </>,
    insert: <>
      {poster ? <Group label="페이지"><Big icon="slideNew" label="새 페이지" onClick={() => addSlide()} /></Group> : <Group label="슬라이드"><Drop button={<Big icon="slideNew" label="새 슬라이드 ▾" />}>{layoutMenu((k) => addSlide(k))}</Drop></Group>}
      <Group label="텍스트"><Big icon="text" label="텍스트 상자" onClick={addText} /></Group>
      <Group label="일러스트레이션"><Big icon="image" label="그림" onClick={() => imgIn.current && imgIn.current.click()} /><Stack><Small icon="rect" label="사각형" onClick={() => addShape('rect')} /><Small icon="ellipse" label="타원" onClick={() => addShape('ellipse')} /><Small icon="line" label="선" onClick={() => addShape('line')} /></Stack></Group>
      <Group label="표"><Big icon="excel" label="엑셀 표" onClick={() => setPick(true)} /><Small icon="table" label="빈 표" onClick={() => addTable(blankTable(3, 4), { head: true })} /></Group>
      {!poster && <Group label="미디어"><Big icon="video" label="동영상" title="유튜브 · 동영상 주소 넣기" onClick={() => setVidDlg(true)} /></Group>}
      <Group label="기호">{symDrop}<Big icon="eq" label="수식" onClick={() => { if (!editing) return toast('글상자 안을 먼저 클릭하세요.', 'err'); setEq({ insert: true }); }} /></Group>
    </>,
    design: <>
      <Group label="테마"><div className="th-list">{Object.entries(THEMES).map(([k, t]) => <button key={k} type="button" className={'th-btn' + (deck.theme === k ? ' on' : '')} onClick={() => applyTheme(k)} title={t.name} style={{ background: '#' + t.bg }}><b style={{ color: '#' + t.title }}>가나</b><i style={{ background: '#' + t.accent }} /><span>{t.name}</span></button>)}</div></Group>
      <Group label="배경"><ColorBtn icon="fill" label="배경 색 (현재 슬라이드)" value={slide && slide.bg} onPick={(c) => setSlide((sl) => Object.assign(sl, { bg: c || 'FFFFFF' }))} /><Small label="모든 슬라이드에 적용" onClick={() => setDeck((d) => { d.slides.forEach((x) => { x.bg = slide.bg; }); return d; })} /></Group>
    </>,
    show: <>
      <Group label="슬라이드 쇼 시작"><Big icon="play" label="처음부터" onClick={() => setShow({ start: 0 })} /><Big icon="slide" label="현재 슬라이드부터" onClick={() => setShow({ start: ci })} /><Big icon="presenter" label="발표자 보기" title="발표자 보기 (Alt+F5): 현재 · 다음 슬라이드, 노트, 타이머. 청중 화면은 새 창으로 열어 프로젝터에 띄워요." onClick={() => setShow({ start: ci, presenter: true })} /></Group>
      <Group label="안내"><div className="rb-note">F5 처음부터 · Shift+F5 현재 슬라이드부터<br />→ · Space 다음, ← 이전, Esc 끝내기</div></Group>
    </>,
    view: <>
      {!poster && <Group label="표시"><label className="rb-chk"><input type="checkbox" checked={notesOn} onChange={(e) => setNotesOn(e.target.checked)} /> 슬라이드 노트</label></Group>}
      <Group label="확대/축소"><Big icon="find" label="창에 맞춤" active={!zoom} onClick={() => setZoom(null)} /><Big icon="pct" label="100%" active={zoom === 100} onClick={() => setZoom(100)} /></Group>
    </>,
    auto: <>
      <Group label="도우미"><Big icon="spark" label="AI 도우미" onClick={() => { if (!aiOn) toggleAi(); }} /></Group>
      <Group label="만들기"><Big icon="auto" label="주제로 만들기" onClick={() => setDlg('new')} /><Big icon="clear" label="전체 고치기" onClick={() => setDlg('edit')} /></Group>
    </>,
  };
  const tabs = poster ? [{ id: 'file', label: '파일' }, { id: 'home', label: '홈' }, { id: 'insert', label: '삽입' }, { id: 'view', label: '보기' }]
    : [{ id: 'file', label: '파일' }, { id: 'home', label: '홈' }, { id: 'insert', label: '삽입' }, { id: 'design', label: '디자인' }, { id: 'show', label: '슬라이드 쇼' }, { id: 'view', label: '보기' }, { id: 'auto', label: 'AI' }];

  const handles = (e) => { const o = live && live[e.id] ? Object.assign({}, e, live[e.id]) : e; const inv = 1 / s; return <div key={'h' + e.id} className={'sl-selbox' + (editing && editing.id === e.id ? ' ed' : '')} style={{ left: o.x, top: o.y, width: o.w, height: o.h, '--inv': inv }}>{(!editing || editing.id !== e.id) && sel.length === 1 && ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].filter((d) => o.t !== 'line' || d.length === 1 || true).map((d) => <i key={d} className={'hd ' + d} data-h={d} data-for={e.id} />)}</div>; };

  const thumbScale = poster ? Math.min(0.17, 86 / SH, 150 / SW) : 0.17;
  const thumbList = slides.map((sl, i) => <div key={sl.id} className={'sl-th' + (i === ci ? ' on' : '') + (dropAt === i ? ' drop-before' : '') + (dropAt === i + 1 && i === slides.length - 1 ? ' drop-after' : '')} draggable
    onDragStart={(e) => { dragIdx.current = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }}
    onDragOver={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setDropAt(i + ((poster ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2) ? 1 : 0)); }}
    onDrop={(e) => { e.preventDefault(); if (dragIdx.current != null && dropAt != null) moveSlide(dragIdx.current, dropAt); dragIdx.current = null; setDropAt(null); }}
    onDragEnd={() => { dragIdx.current = null; setDropAt(null); }}
    onClick={() => setCur(i)} onDoubleClick={() => { if (!poster) setShow({ start: i }); }}>
    <span className="n">{i + 1}</span><SlideView slide={sl} scale={thumbScale} size={Z} />
  </div>);
  const thumbHandlers = { onMouseDown: () => { area.current = 'thumbs'; if (editing) endEdit(); }, onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDropAt(null); } };

  return <Frame app={poster ? 'ppt ofc-poster' : 'ppt'} appName={poster ? '디자인' : '프레젠테이션'} title={title} onTitle={setTitle} saveState={saveState} onBack={onBack}
    titleRight={poster ? null : <AiToggle on={aiOn} onClick={toggleAi} />}
    sideRight={poster ? null : <AiPanel app="slides" open={aiOn} onClose={toggleAi} getContext={aiContext} apply={aiApply} undo={U.undo} hints={SLIDE_HINTS} placeholder="예: 3번 슬라이드 뒤에 예제 풀이 슬라이드 2장 넣어 줘" />}
    quick={<><button type="button" className="tq" title="저장 (Ctrl+S)" onClick={flush}><Icon n="save" size={15} /></button><button type="button" className="tq" title="실행 취소" disabled={!U.canUndo} onClick={U.undo}><Icon n="undo" size={15} /></button><button type="button" className="tq" title="다시 실행" disabled={!U.canRedo} onClick={U.redo}><Icon n="redo" size={15} /></button>{poster ? <button type="button" className="tq" title="PNG 로 저장" onClick={() => savePng(false)}><Icon n="download" size={15} /></button> : <button type="button" className="tq" title="처음부터 슬라이드 쇼 (F5)" onClick={() => setShow({ start: 0 })}><Icon n="play" size={15} /></button>}</>}
    tabs={tabs} tab={tab} onTab={setTab} ribbon={ribbon[tab]}
    status={<>{poster ? <><span>페이지 {ci + 1} / {slides.length}</span><span>{sizeName(Z)} · {SW}×{SH}</span><span className="grow" /></> : <><span>슬라이드 {ci + 1} / {slides.length}</span><span>{th.name}</span><span className="grow" /><button type="button" className={'st-btn' + (notesOn ? ' on' : '')} onClick={() => setNotesOn(!notesOn)}>노트</button><button type="button" className="st-btn" title="슬라이드 쇼" onClick={() => setShow({ start: ci })}><Icon n="play" size={13} /></button></>}<Zoom value={Math.round(s * 100)} onChange={(v) => setZoom(v)} min={20} max={300} /><button type="button" className="st-btn" title="창에 맞춤" onClick={() => setZoom(null)}><Icon n="fullscreen" size={13} /></button></>}>
    <div className={'sl-main' + (poster ? ' pz' : '')}>
      {poster ? <PosterSide tab={side} setTab={setSide} size={Z} bg={slide && slide.bg} onAdd={(el) => { addEl(el); if (el.t === 'text') setEditing({ id: el.id, all: true }); }} onImage={addImage} onTemplate={onTemplate}
        onBg={(c) => setSlide((sl) => Object.assign(sl, { bg: c }))} onBgAll={() => setDeck((d) => { d.slides.forEach((x) => { x.bg = slide.bg; }); return d; })} onSize={onSize}
        onSheet={() => setPick(true)} onBlankTable={() => addTable(blankTable(3, 4), { head: true })} />
        : <div className="sl-thumbs" {...thumbHandlers}>
        {thumbList}
        <button type="button" className="sl-add" onClick={() => addSlide(null, slides.length)}><Icon n="plus" size={14} /> 새 슬라이드</button>
      </div>}
      <div className="sl-center">
        <div className="sl-work" ref={work} onMouseDown={onDown} onDragOver={(e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); }} onDrop={onDropFile} onDoubleClick={(e) => { const n = e.target.closest('[data-el]'); if (n && (!editing || editing.id !== n.getAttribute('data-el'))) startEdit(n.getAttribute('data-el'), { x: e.clientX, y: e.clientY }); }}>
          {slide && <div className="sl-stage" style={{ width: SW * s, height: SH * s }}>
            <div className="sl-slide sl-edit" ref={slideRef} style={{ width: SW, height: SH, background: '#' + (slide.bg || 'FFFFFF'), transform: `scale(${s})` }}>
              {slide.els.map((el) => <ElView key={el.id} el={el} live={live && live[el.id]} editing={editing && editing.id === el.id ? editing : null} onText={onText(el.id)} />)}
              <div className="sl-over">
                {selEls.map(handles)}
                {guides && guides.x != null && <i className="guide v" style={{ left: guides.x }} />}
                {guides && guides.y != null && <i className="guide h" style={{ top: guides.y }} />}
                {marq && <i className="marq" style={{ left: marq.x, top: marq.y, width: marq.w, height: marq.h }} />}
              </div>
            </div>
          </div>}
        </div>
        {poster && <div className="pz-pages" {...thumbHandlers}>{thumbList}<button type="button" className="pz-addp" title="새 페이지" onClick={() => addSlide(null, slides.length)}><Icon n="plus" size={18} /></button></div>}
        {notesOn && !poster && slide && <textarea className="sl-notes" value={slide.notes || ''} placeholder="슬라이드 노트를 입력하려면 클릭하세요" onMouseDown={() => { area.current = 'notes'; }} onChange={(e) => { const v = e.target.value; setSlide((sl) => Object.assign(sl, { notes: v }), 'notes' + slide.id); }} />}
      </div>
    </div>
    <input ref={imgIn} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={(e) => { addImage(e.target.files[0]); e.target.value = ''; }} />
    {printing && createPortal(<div ref={printRef} className="sl-print-src">{slides.map((sl) => <SlideView key={sl.id} slide={sl} scale={1} size={Z} />)}</div>, document.body)}
    {show && !show.presenter && <Show slides={slides} size={Z} start={show.start} onClose={(i) => { setShow(null); if (i != null) setCur(Math.min(i, slides.length - 1)); }} />}
    {show && show.presenter && <Presenter slides={slides} size={Z} start={show.start} title={title} onClose={(i) => { setShow(null); if (i != null) setCur(Math.min(i, slides.length - 1)); }} />}
    {vidDlg && <VideoDialog onClose={() => setVidDlg(false)} onOk={(v, auto) => { addVideo(v, auto); setVidDlg(false); }} />}
    {eq && <EqDialog initial={eq.tex || ''} onClose={() => setEq(null)} onOk={(tex) => { if (eq.span) { eq.span.setAttribute('data-tex', tex); renderEq(eq.span, tex); const ed = eq.span.closest('[contenteditable="true"]'); if (ed) ed.dispatchEvent(new Event('input', { bubbles: true })); } else if (!insertEq(tex)) toast('글상자 안을 먼저 클릭하세요.', 'err'); }} />}
    {pick && <SheetPick onClose={() => setPick(false)} onPick={(tb, o) => addTable(tb, o)} />}
    {tedit && slide && slide.els.find((x) => x.id === tedit) && <TableEdit el={slide.els.find((x) => x.id === tedit)} onClose={() => setTedit(null)} onOk={(tb, st) => updEls([tedit], (x) => { x.tb = tb; x.st = st; })} />}
    {dlg && <AiSlides kind={dlg} title={title} slides={slides} onClose={() => setDlg(null)} onResult={onAi} />}
  </Frame>;
}

/* ---------- 슬라이드 쇼 ---------- */
function Show({ slides, size, start, onClose }) {
  const [i, setI] = useState(start || 0); const ref = useRef(null);
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const iRef = useRef(i); iRef.current = i;
  useEffect(() => {
    const el = ref.current; el.focus();
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    const rs = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    const fs = () => { if (!document.fullscreenElement) onClose(iRef.current); };
    window.addEventListener('resize', rs); document.addEventListener('fullscreenchange', fs);
    return () => { window.removeEventListener('resize', rs); document.removeEventListener('fullscreenchange', fs); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, []);
  const go = (d) => setI((x) => { const n = x + d; if (n > slides.length) { onClose(slides.length - 1); return x; } return Math.max(0, n); });
  const key = (e) => {
    const k = e.key; e.preventDefault();
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'].includes(k)) go(1);
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(k)) go(-1);
    else if (k === 'Home') setI(0); else if (k === 'End') setI(slides.length - 1);
    else if (k === 'Escape') onClose(Math.min(i, slides.length - 1));
  };
  const sc = Math.min(vp.w / size.w, vp.h / size.h);
  return createPortal(<div className="sl-show" ref={ref} tabIndex={-1} onKeyDown={key} onClick={() => go(1)} onContextMenu={(e) => { e.preventDefault(); go(-1); }}>
    {i < slides.length ? <SlideView key={i} slide={slides[i]} scale={sc} size={size} play /> : <div className="sl-end">슬라이드 쇼를 마쳤습니다. 클릭하면 끝냅니다.</div>}
    <div className="sl-show-n">{Math.min(i + 1, slides.length)} / {slides.length}</div>
  </div>, document.body);
}

/* ---------- 동영상 넣기 ---------- */
function VideoDialog({ onOk, onClose }) {
  const [url, setUrl] = useState(''); const [auto, setAuto] = useState(false);
  const v = parseVideo(url);
  const ok = () => { if (v) onOk(v, auto); };
  return <Dialog title="동영상 넣기" onClose={onClose} width={520} buttons={<><Btn onClick={onClose}>취소</Btn><Btn primary disabled={!v} onClick={ok}>넣기</Btn></>}>
    <Field label="유튜브 주소 또는 동영상 파일 주소" hint="예: https://youtu.be/… · youtube.com/watch?v=… · 쇼츠 · …&t=90 (90초부터) · https://…/video.mp4">
      <input className="inp" autoFocus value={url} placeholder="https://www.youtube.com/watch?v=" onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ok(); }} />
    </Field>
    {url.trim() && !v && <p className="vd-err">유튜브 주소나 mp4 · webm 주소가 아니에요.</p>}
    {v && <div className="vd-prev">{v.kind === 'yt' ? <img src={ytThumb(v.id)} alt="" /> : <video src={v.url} controls preload="metadata" />}<div><b>{v.kind === 'yt' ? 'YouTube' : '동영상 파일'}</b>{v.start ? <span> · {Math.floor(v.start / 60)}분 {v.start % 60}초부터</span> : null}</div></div>}
    <label className="rb-chk" style={{ marginTop: 10 }}><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> 슬라이드 쇼에서 이 슬라이드가 나오면 바로 재생</label>
    <p className="vd-note">편집 화면에서는 미리보기 그림으로 보이고, 슬라이드 쇼 · 발표자 보기에서 재생돼요. 인터넷이 연결돼 있어야 해요.</p>
  </Dialog>;
}

/* ---------- 발표자 보기 ---------- */
// 이 창: 현재 · 다음 슬라이드, 노트, 경과 시간, 슬라이드 목록. 청중 화면은 새 창으로 열어 프로젝터(두 번째 화면)로 옮긴 뒤 클릭하면 전체 화면이 돼요.
const two = (n) => String(n).padStart(2, '0');
const hms = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)); return (t >= 3600 ? Math.floor(t / 3600) + ':' : '') + two(Math.floor(t / 60) % 60) + ':' + two(t % 60); };
function Presenter({ slides, size, start, title, onClose }) {
  const n = slides.length;
  const [i, setI] = useState(Math.min(start || 0, n - 1)); const iRef = useRef(i); iRef.current = i;
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [aud, setAud] = useState(null); const audRef = useRef(null); audRef.current = aud;
  const [avp, setAvp] = useState({ w: 1280, h: 720 });
  const [black, setBlack] = useState(false);
  const [t0, setT0] = useState(Date.now()); const [paused, setPaused] = useState(null); const [now, setNow] = useState(Date.now());
  const [fz, setFz] = useState(() => Number(localStorage.getItem('pal:presenterFont')) || 20);
  const ref = useRef(null); const thumbs = useRef(null);
  const go = (d) => setI((x) => Math.max(0, Math.min(n - 1, x + d)));
  const keyRef = useRef(null);
  keyRef.current = (e) => {
    const k = e.key; if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'].includes(k)) { e.preventDefault(); go(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(k)) { e.preventDefault(); go(-1); }
    else if (k === 'Home') setI(0); else if (k === 'End') setI(n - 1);
    else if (k === 'b' || k === 'B' || k === '.') setBlack((b) => !b);
    else if (k === 'Escape') onClose(iRef.current);
  };
  useEffect(() => {
    if (ref.current) ref.current.focus();
    const tick = setInterval(() => setNow(Date.now()), 500);
    const rs = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    const kd = (e) => keyRef.current(e);
    window.addEventListener('resize', rs); window.addEventListener('keydown', kd);
    return () => { clearInterval(tick); window.removeEventListener('resize', rs); window.removeEventListener('keydown', kd); const a = audRef.current; if (a && !a.w.closed) a.w.close(); };
  }, []);
  useEffect(() => { const b = thumbs.current && thumbs.current.children[i]; if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [i]);
  const openAud = () => {
    if (aud && !aud.w.closed) { aud.w.focus(); return; }
    const w = window.open('', 'pal-audience', 'popup=yes,width=1280,height=720');
    if (!w) { toast('팝업이 막혔어요. 주소창 오른쪽에서 이 사이트의 팝업을 허용해 주세요.', 'err'); return; }
    const d = w.document; d.open(); d.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>' + esc(title || '슬라이드 쇼') + ' - 청중 화면</title><base href="' + esc(location.href) + '"></head><body></body></html>'); d.close();
    document.querySelectorAll('link[rel="stylesheet"], style').forEach((x) => d.head.appendChild(d.importNode(x, true)));
    d.body.style.cssText = 'margin:0;background:#000;overflow:hidden;height:100vh';
    const root = d.createElement('div'); root.className = 'sl-aud'; d.body.appendChild(root);
    const rs = () => setAvp({ w: w.innerWidth, h: w.innerHeight }); rs();
    w.addEventListener('resize', rs);
    w.addEventListener('keydown', (e) => keyRef.current(e));
    w.addEventListener('click', () => { if (!d.fullscreenElement && d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(() => {}); });
    w.addEventListener('pagehide', () => setAud(null));
    setAud({ w, root });
  };
  const closeAud = () => { if (aud && !aud.w.closed) aud.w.close(); setAud(null); };
  const elapsed = (paused || now) - t0;
  const pauseBtn = () => { if (paused) { setT0(t0 + (Date.now() - paused)); setPaused(null); } else setPaused(Date.now()); };
  const setFont = (v) => { const x = Math.max(12, Math.min(44, v)); setFz(x); try { localStorage.setItem('pal:presenterFont', String(x)); } catch (e) { /* 무시 */ } };
  const live = !!(aud && !aud.w.closed);
  // 크기: 위 막대 52, 아래 목록 96
  const bodyH = vp.h - 52 - 104, curW = Math.max(240, vp.w * 0.6 - 36), sideW = Math.max(200, vp.w * 0.4 - 36);
  const sc = Math.min(curW / size.w, (bodyH - 40) / size.h), nsc = Math.min(sideW / size.w, (bodyH * 0.42) / size.h);
  const asc = Math.min(avp.w / size.w, avp.h / size.h);
  const cur = slides[i], next = slides[i + 1];
  return createPortal(<div className="sl-pres" ref={ref} tabIndex={-1}>
    <div className="pr-top">
      <div className="pr-timer"><b>{hms(elapsed)}</b><button type="button" onClick={pauseBtn}>{paused ? '계속' : '일시 정지'}</button><button type="button" onClick={() => { setT0(Date.now()); setPaused(paused ? Date.now() : null); }}>처음부터</button></div>
      <div className="pr-clock">{two(new Date(now).getHours())}:{two(new Date(now).getMinutes())}</div>
      <div className="grow" />
      <button type="button" className={'pr-btn' + (black ? ' on' : '')} title="청중 화면 검게 (B)" onClick={() => setBlack(!black)}>화면 가리기</button>
      {live ? <button type="button" className="pr-btn on" onClick={closeAud}>청중 화면 닫기</button> : <button type="button" className="pr-btn pri" onClick={openAud}>청중 화면 열기</button>}
      <button type="button" className="pr-btn" onClick={() => onClose(i)}>끝내기</button>
    </div>
    <div className="pr-body" style={{ height: bodyH }}>
      <div className="pr-cur">
        <div className="pr-cap">현재 슬라이드 {i + 1} / {n}{live ? '' : ' · 청중 화면을 열면 프로젝터로 보낼 수 있어요'}</div>
        <div className={'pr-frame' + (black ? ' dim' : '')}><SlideView slide={cur} scale={sc} size={size} play={!live} /></div>
        <div className="pr-nav"><button type="button" disabled={i === 0} onClick={() => go(-1)}>◀ 이전</button><span>{i + 1} / {n}</span><button type="button" disabled={i >= n - 1} onClick={() => go(1)}>다음 ▶</button></div>
      </div>
      <div className="pr-side">
        <div className="pr-cap">다음 슬라이드</div>
        {next ? <div className="pr-next" onClick={() => go(1)}><SlideView slide={next} scale={nsc} size={size} /></div> : <div className="pr-end" style={{ height: size.h * nsc, width: size.w * nsc }}>마지막 슬라이드예요</div>}
        <div className="pr-cap row">노트<span className="grow" /><button type="button" title="글자 작게" onClick={() => setFont(fz - 2)}>가-</button><button type="button" title="글자 크게" onClick={() => setFont(fz + 2)}>가+</button></div>
        <div className="pr-notes" style={{ fontSize: fz }}>{(cur.notes || '').trim() ? cur.notes : <span className="faint">이 슬라이드에는 노트가 없어요.</span>}</div>
      </div>
    </div>
    <div className="pr-thumbs" ref={thumbs}>{slides.map((sl, k) => <button type="button" key={sl.id} className={k === i ? 'on' : ''} onClick={() => setI(k)} title={'슬라이드 ' + (k + 1)}><SlideView slide={sl} scale={128 / size.w} size={size} /><span>{k + 1}</span></button>)}</div>
    {live && createPortal(black ? <div className="sl-aud-black" /> : <div className="sl-aud-in"><SlideView slide={cur} scale={asc} size={size} play /></div>, aud.root)}
  </div>, document.body);
}

/* ---------- 자동 작성 ---------- */
function AiSlides({ kind, title, slides, onClose, onResult }) {
  const [f, setF] = useState({ topic: kind === 'new' && !/^새 /.test(title) ? title : '', aud: '', n: 10, ins: '', set: '', how: slides.length <= 1 ? 'replace' : 'append' });
  const [file, setFile] = useState(null); const [busy, setBusy] = useState(false); const [sets, setSets] = useState([]);
  useEffect(() => { if (kind !== 'new') return; AC().db().get(AC().P('sets')).then((v) => setSets(AC().list(v).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)))).catch(() => {}); }, []);
  const up = (k) => (e) => setF(Object.assign({}, f, { [k]: e.target.value }));
  const run = async () => {
    setBusy(true);
    try {
      let r;
      if (kind === 'edit') {
        if (!f.ins.trim()) throw new Error('어떻게 고칠지 입력하세요.');
        const outline = slides.map(outlineOf);
        r = await AC().ai('slides', { opts: { topic: title, count: slides.length, instruction: '아래 슬라이드를 이 요청대로 고쳐 줘 (첫 장은 표지): ' + f.ins.trim() }, text: JSON.stringify({ title, slides: outline }) });
        if (!r.slides || !r.slides.length) throw new Error('결과가 비어 있습니다.');
        if (r.slides.length && outline[0] && r.slides[0].title === outline[0].title) r.slides = r.slides.slice(1);
        onResult(r, 'replace');
      } else {
        if (!f.topic.trim() && !file && !f.set) throw new Error('주제를 입력하거나 파일·문제지를 고르세요.');
        let text = '', fl = null;
        if (file) { const x = await fileForAi(file); if (x.file) fl = x.file; else text = x.text.slice(0, 40000); }
        if (f.set) { const st = await AC().db().get(AC().P('sets/' + f.set)); try { const j = JSON.parse(st.json || '[]'); const ps = (Array.isArray(j) ? j : j.problems || []).map((p) => ({ stem: html2plain(p.stem), choices: (p.choices || []).map(html2plain), answer: html2plain(p.answer), sols: (p.sols || []).map((so) => html2plain(so.body)) })); text += '\n[문제지] ' + st.title + '\n' + JSON.stringify(ps).slice(0, 30000); } catch (e) {} }
        r = await AC().ai('slides', Object.assign({ opts: { topic: f.topic.trim() || (f.set ? '문제지 풀이 수업' : '첨부 자료 수업'), audience: f.aud, count: Math.min(30, Number(f.n) || 10), instruction: f.ins } }, fl ? { file: fl } : {}, text ? { text } : {}));
        if (!r.slides || !r.slides.length) throw new Error('결과가 비어 있습니다. 주제를 더 자세히 입력하세요.');
        onResult(r, f.how);
      }
      onClose();
    } catch (e) { toast(e.message || String(e), 'err'); } finally { setBusy(false); }
  };
  return <Dialog title={kind === 'edit' ? '전체 고치기' : '주제로 슬라이드 만들기'} onClose={onClose} width={540} buttons={<><Btn onClick={onClose}>취소</Btn><Btn primary busy={busy} onClick={run}>실행</Btn></>}>
    {kind === 'new' ? <>
      <Field label="주제"><textarea rows={2} value={f.topic} onChange={up('topic')} placeholder="예: 일차함수의 그래프 — 기울기와 y절편" autoFocus /></Field>
      <div className="fd-row"><Field label="대상"><input value={f.aud} onChange={up('aud')} placeholder="중2" /></Field><Field label="장수"><input type="number" min="3" max="30" value={f.n} onChange={up('n')} /></Field><Field label="넣는 방법"><select value={f.how} onChange={up('how')}><option value="append">현재 슬라이드 뒤에</option><option value="replace">전체 바꾸기</option></select></Field></div>
      <Field label="참고 파일 (선택)"><input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.hwpx,.txt" onChange={(e) => setFile(e.target.files[0] || null)} /></Field>
      <Field label="문제지 내용으로 (선택)"><select value={f.set} onChange={up('set')}><option value="">선택 안 함</option>{sets.map((x) => <option key={x.id} value={x.id}>{x.title || '제목 없음'}</option>)}</select></Field>
      <Field label="추가 요청 (선택)"><input value={f.ins} onChange={up('ins')} placeholder="예: 예제 2개, 마지막 장은 숙제 안내" /></Field>
    </> : <Field label="고칠 내용"><textarea rows={3} value={f.ins} onChange={up('ins')} placeholder="예: 중학생 눈높이로 쉽게 / 8장으로 줄여 줘 / 예제를 더 넣어 줘" autoFocus /></Field>}
  </Dialog>;
}

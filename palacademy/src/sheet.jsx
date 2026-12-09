// 표 편집기 (엑셀처럼): 셀 선택 · 입력 · 계산식 · 서식 · 병합 · 테두리 · 행/열 · 시트 탭 · 복사/붙여넣기 · 채우기 핸들 · 엑셀 파일 열기/저장
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AC, clone, fileForAi, uid, useAutosave, useUndo } from './lib.js';
import { Big, Btn, ColorBtn, Dialog, Drop, Field, Frame, Group, Icon, MenuItem, Row, Small, Stack, Zoom, toast } from './ui.jsx';
import { colIndex, colName, display, FUNCS, isErr, isNum, makeCalc, mapRefs, numLike, parseRef, refName, shiftFormula } from './formula.js';
import { readXlsx, xlsx } from './ooxml.js';
import { tablePng } from './render.js';
import { AiPanel, AiToggle, aiPanelDefault, rememberAiPanel } from './assist.jsx';

const DW = 80, DH = 24, HW = 44, HH = 22;
const K = (r, c) => r + ',' + c;
const rng = (s) => ({ r0: Math.min(s.ar, s.fr), r1: Math.max(s.ar, s.fr), c0: Math.min(s.ac, s.fc), c1: Math.max(s.ac, s.fc) });
const inR = (g, r, c) => r >= g.r0 && r <= g.r1 && c >= g.c0 && c <= g.c1;
const blankSheet = (name) => ({ id: uid(6), name: name || 'Sheet1', cells: {}, cw: {}, rh: {}, merges: [], rows: 100, cols: 26 });
export const blankBook = () => ({ sheets: [blankSheet('Sheet1')], active: 0 });
const mergeAt = (sh, r, c) => (sh.merges || []).find((m) => r >= m.r && r < m.r + m.rs && c >= m.c && c < m.c + m.cs);
function expand(sh, g) {
  let ch = true; g = Object.assign({}, g);
  while (ch) { ch = false; for (const m of sh.merges || []) { if (m.r <= g.r1 && m.r + m.rs - 1 >= g.r0 && m.c <= g.c1 && m.c + m.cs - 1 >= g.c0) { const n = { r0: Math.min(g.r0, m.r), r1: Math.max(g.r1, m.r + m.rs - 1), c0: Math.min(g.c0, m.c), c1: Math.max(g.c1, m.c + m.cs - 1) }; if (n.r0 !== g.r0 || n.r1 !== g.r1 || n.c0 !== g.c0 || n.c1 !== g.c1) { g = n; ch = true; } } } }
  return g;
}
const used = (sh) => { let r1 = -1, c1 = -1; Object.keys(sh.cells).forEach((k) => { const [r, c] = k.split(',').map(Number); const x = sh.cells[k]; if (x && (x.v !== '' || (x.s && (x.s.fill || x.s.bd)))) { r1 = Math.max(r1, r); c1 = Math.max(c1, c); } }); (sh.merges || []).forEach((m) => { r1 = Math.max(r1, m.r + m.rs - 1); c1 = Math.max(c1, m.c + m.cs - 1); }); return { r1, c1 }; };

/* ---------- 시트 바꾸기 (불변) ---------- */
const withCells = (sh, fn) => { const cells = Object.assign({}, sh.cells); fn(cells); return Object.assign({}, sh, { cells }); };
const putVal = (cells, r, c, v) => { const k = K(r, c), o = cells[k]; if ((v === '' || v == null) && (!o || !o.s)) delete cells[k]; else cells[k] = Object.assign({}, o, { v: v == null ? '' : v }); };
const putStyle = (cells, r, c, fn) => { const k = K(r, c), o = cells[k] || { v: '' }; const s = fn(Object.assign({}, o.s)); Object.keys(s).forEach((x) => { if (s[x] === undefined || s[x] === null || s[x] === false) delete s[x]; }); if (!Object.keys(s).length && (o.v === '' || o.v == null)) delete cells[k]; else cells[k] = Object.keys(s).length ? Object.assign({}, o, { s }) : { v: o.v }; };
function styleRange(sh, g, fn) { return withCells(sh, (cells) => { for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) putStyle(cells, r, c, fn); }); }
function borderRange(sh, g, kind) {
  return withCells(sh, (cells) => {
    for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) putStyle(cells, r, c, (s) => {
      let bd = Object.assign({}, s.bd);
      if (kind === 'none') bd = {};
      else if (kind === 'all') bd = { t: 'thin', r: 'thin', b: 'thin', l: 'thin' };
      else if (kind === 'outer' || kind === 'thick') { const w = kind === 'thick' ? 'thick' : 'thin'; if (r === g.r0) bd.t = w; if (r === g.r1) bd.b = w; if (c === g.c0) bd.l = w; if (c === g.c1) bd.r = w; }
      else if (kind === 'bottom') { if (r === g.r1) bd.b = 'thin'; }
      else if (kind === 'bottomThick') { if (r === g.r1) bd.b = 'thick'; }
      else if (kind === 'top') { if (r === g.r0) bd.t = 'thin'; }
      s.bd = Object.keys(bd).length ? bd : undefined; return s;
    });
  });
}
function shiftAll(sh, axis, at, n) { // axis 'r'|'c', n>0 끼우기, n<0 지우기(at..at-n-1)
  const del = n < 0 ? -n : 0; const move = (i) => (n > 0 ? (i >= at ? i + n : i) : i >= at + del ? i - del : i >= at ? null : i);
  const cells = {};
  Object.keys(sh.cells).forEach((k) => { const [r, c] = k.split(',').map(Number); const nr = axis === 'r' ? move(r) : r, nc = axis === 'c' ? move(c) : c; if (nr === null || nc === null) return; const x = sh.cells[k]; cells[K(nr, nc)] = typeof x.v === 'string' && x.v[0] === '=' ? Object.assign({}, x, { v: mapRefs(x.v, (rr, cc) => { const a = axis === 'r' ? move(rr) : rr, b = axis === 'c' ? move(cc) : cc; return a === null || b === null ? null : [a, b]; }) }) : x; });
  const remap = (o) => { const out = {}; Object.keys(o || {}).forEach((i) => { const j = move(Number(i)); if (j !== null) out[j] = o[i]; }); return out; };
  const merges = (sh.merges || []).map((m) => {
    const s = axis === 'r' ? m.r : m.c, len = axis === 'r' ? m.rs : m.cs; let a = s, b = s + len - 1;
    if (n > 0) { if (at <= a) { a += n; b += n; } else if (at <= b) b += n; }
    else { const d0 = at, d1 = at + del - 1; const keep = []; for (let i = a; i <= b; i++) if (i < d0 || i > d1) keep.push(i > d1 ? i - del : i); if (!keep.length) return null; a = keep[0]; b = keep[keep.length - 1]; }
    return axis === 'r' ? Object.assign({}, m, { r: a, rs: b - a + 1 }) : Object.assign({}, m, { c: a, cs: b - a + 1 });
  }).filter((m) => m && (m.rs > 1 || m.cs > 1));
  return Object.assign({}, sh, { cells, merges, rh: axis === 'r' ? remap(sh.rh) : sh.rh, cw: axis === 'c' ? remap(sh.cw) : sh.cw, rows: axis === 'r' ? Math.max(20, (sh.rows || 100) + n) : sh.rows, cols: axis === 'c' ? Math.max(5, (sh.cols || 26) + n) : sh.cols });
}

/* ---------- 시간표 만들기 (반 시간 · AI 결과 → 표) ---------- */
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const CAT_FILL = ['DDEBF7', 'E2EFDA', 'FCE4D6', 'FFF2CC', 'EDEDED', 'D9E1F2', 'F8CBAD', 'C6E0B4'];
const tm = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const hm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
export function timetableSheet({ title, sub, blocks, name }) {
  const sh = blankSheet(name || '시간표'); const cells = sh.cells; const merges = [];
  const bs = (blocks || []).map((b) => Object.assign({}, b, { sm: tm(b.s), em: tm(b.e), d: Number(b.d) })).filter((b) => b.sm !== null && b.em > b.sm);
  const usedDays = [1, 2, 3, 4, 5, 6, 0].filter((d) => d !== 0 || bs.some((b) => b.d === 0));
  let start = bs.length ? Math.floor(Math.min(...bs.map((b) => b.sm)) / 60) * 60 : 14 * 60, end = bs.length ? Math.ceil(Math.max(...bs.map((b) => b.em)) / 60) * 60 : 22 * 60;
  const step = bs.some((b) => b.sm % 60 || b.em % 60) ? 30 : 60;
  if (bs.some((b) => (b.sm % 30) || (b.em % 30))) { /* 10분 단위 시간은 30분 칸에 맞춰 반올림 */ }
  // 요일마다 겹치는 수업은 옆 칸(레인)으로
  const lanes = {}; usedDays.forEach((d) => { const ls = []; bs.filter((b) => b.d === d).sort((a, b) => a.sm - b.sm).forEach((b) => { let i = ls.findIndex((e) => e <= b.sm); if (i < 0) { ls.push(0); i = ls.length - 1; } ls[i] = b.em; b.lane = i; }); lanes[d] = Math.max(1, ls.length); });
  const colOf = {}; let c = 1; usedDays.forEach((d) => { colOf[d] = c; c += lanes[d]; }); const lastC = c - 1;
  const S = (o) => o;
  cells[K(0, 0)] = { v: title || '주간 시간표', s: S({ b: true, sz: 16, align: 'center' }) }; merges.push({ r: 0, c: 0, rs: 1, cs: lastC + 1 });
  if (sub) { cells[K(1, 0)] = { v: sub, s: { align: 'right', color: '595959' } }; merges.push({ r: 1, c: 0, rs: 1, cs: lastC + 1 }); }
  const H = 3; const all = { t: 'thin', r: 'thin', b: 'thin', l: 'thin' };
  cells[K(H, 0)] = { v: '시간', s: { b: true, align: 'center', fill: 'F2F2F2', bd: all } };
  usedDays.forEach((d) => { cells[K(H, colOf[d])] = { v: DAYS[d], s: { b: true, align: 'center', fill: 'F2F2F2', bd: all, color: d === 0 ? 'C00000' : d === 6 ? '0070C0' : undefined } }; if (lanes[d] > 1) merges.push({ r: H, c: colOf[d], rs: 1, cs: lanes[d] }); });
  const rowOf = (m) => H + 1 + Math.round((m - start) / step);
  const nRows = Math.round((end - start) / step);
  for (let i = 0; i < nRows; i++) { const r = H + 1 + i; cells[K(r, 0)] = { v: hm(start + i * step), s: { align: 'center', color: '595959', bd: all, va: 'top' } }; for (let k = 1; k <= lastC; k++) cells[K(r, k)] = { v: '', s: { bd: all } }; sh.rh[r] = step === 30 ? 26 : 40; }
  const cats = [...new Set(bs.map((b) => b.cat || ''))];
  bs.forEach((b) => {
    const r0 = rowOf(b.sm), r1 = Math.max(r0, rowOf(b.em) - 1), cc = colOf[b.d] + (b.lane || 0); if (cc === undefined || isNaN(cc)) return;
    const fill = CAT_FILL[cats.indexOf(b.cat || '') % CAT_FILL.length];
    cells[K(r0, cc)] = { v: [b.title, b.sub, `${hm(b.sm)}~${hm(b.em)}`].filter(Boolean).join('\n'), s: { align: 'center', wrap: true, fill, bd: all, sz: 10 } };
    for (let r = r0; r <= r1; r++) if (r !== r0) cells[K(r, cc)] = { v: '', s: { fill, bd: all } };
    if (r1 > r0) merges.push({ r: r0, c: cc, rs: r1 - r0 + 1, cs: 1 });
  });
  sh.cw[0] = 64; for (let k = 1; k <= lastC; k++) sh.cw[k] = lastC > 8 ? 90 : 110; sh.rh[0] = 34;
  sh.merges = merges; sh.rows = Math.max(100, H + nRows + 20);
  return sh;
}
/** 예전 시간표(그림 시간표) → 표 */
export function fromOldTimetable(doc) {
  return { sheets: [timetableSheet({ title: doc.title, sub: [doc.brand, doc.phone].filter(Boolean).join(' · ') + (doc.banner ? '  ' + doc.banner : ''), blocks: doc.blocks, name: '시간표' })], active: 0 };
}

/* ---------- 화면: 셀 ---------- */
const Cells = memo(function Cells({ sh, calc, colX, rowY, rw, cw, rh, win, grid }) {
  const out = [];
  const merges = sh.merges || [];
  const covered = new Set(); merges.forEach((m) => { for (let r = m.r; r < m.r + m.rs; r++) for (let c = m.c; c < m.c + m.cs; c++) if (r !== m.r || c !== m.c) covered.add(K(r, c)); });
  const draw = (r, c, w, h) => {
    const x = sh.cells[K(r, c)]; const s = (x && x.s) || {}; const v = x ? calc(r, c) : '';
    const txt = x && x.v !== '' ? display(v, s) : '';
    const num = isNum(v) || typeof v === 'boolean';
    const align = s.align || (isErr(v) || typeof v === 'boolean' ? 'center' : num ? 'right' : 'left');
    let tw = w;
    if (txt && !s.wrap && align === 'left' && !num) { let k = c + 1; while (k < c + 12 && k < rw && !sh.cells[K(r, k)]?.v && !covered.has(K(r, k)) && !merges.some((m) => m.r === r && m.c === k)) { tw += cw(k); k++; } }
    const st = { left: colX[c], top: rowY[r], width: w, height: h };
    if (s.fill) st.background = '#' + s.fill;
    const bd = s.bd || {}; const B = (v2) => (v2 ? (v2 === 'thick' ? '2px solid #000' : '1px solid #000') : undefined);
    st.borderTop = B(bd.t); st.borderRight = B(bd.r); st.borderBottom = B(bd.b); st.borderLeft = B(bd.l);
    const ts = { textAlign: align, justifyContent: s.va === 'top' ? 'flex-start' : s.va === 'bottom' ? 'flex-end' : 'center', fontWeight: s.b ? 700 : undefined, fontStyle: s.i ? 'italic' : undefined, textDecoration: s.u ? 'underline' : undefined, color: s.color ? '#' + s.color : isErr(v) ? '#C00000' : undefined, fontSize: s.sz ? s.sz * 1.333 + 'px' : undefined, whiteSpace: s.wrap ? 'pre-wrap' : 'pre', width: s.wrap ? w : tw };
    out.push(<div key={K(r, c)} className={'xc' + (s.fill ? ' f' : '') + (grid ? '' : ' ng')} style={st} data-r={r} data-c={c}>{txt !== '' && <div className="xt" style={ts}>{txt}</div>}</div>);
  };
  for (let r = win[0]; r <= win[1]; r++) for (let c = 0; c < rw; c++) {
    if (covered.has(K(r, c))) continue;
    const m = merges.find((mm) => mm.r === r && mm.c === c);
    if (m) draw(r, c, colX[c + m.cs] - colX[c], rowY[r + m.rs] - rowY[r]); else draw(r, c, cw(c), rh(r));
  }
  merges.forEach((m) => { if (m.r < win[0] && m.r + m.rs - 1 >= win[0]) draw(m.r, m.c, colX[m.c + m.cs] - colX[m.c], rowY[m.r + m.rs] - rowY[m.r]); });
  return out;
});

/* ---------- 표 편집기 ---------- */
/* AI 도우미 명령 실행 */
const HEX = (v) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(v || '')); return m ? m[1].toUpperCase() : undefined; };
function parseRange(t) { const [a, b] = String(t || '').split(':'); const p = parseRef(a), q = b ? parseRef(b) : p; if (!p || !q) return null; return { r0: Math.min(p.r, q.r), r1: Math.min(Math.max(p.r, q.r), p.r + 2000), c0: Math.min(p.c, q.c), c1: Math.min(Math.max(p.c, q.c), p.c + 200) }; }
function applySheetOps(b, ops) {
  let n = 0, cells = 0;
  const uniq = (name) => { name = String(name || '').replace(/[\\/?*:[\]]/g, ' ').trim().slice(0, 31) || 'Sheet' + (b.sheets.length + 1); let k = 2, out = name; while (b.sheets.some((x) => x.name === out)) out = name.slice(0, 27) + ' (' + k++ + ')'; return out; };
  for (const o of ops) {
    if (o.op === 'addSheet') { const i = b.sheets.findIndex((x) => x.name === String(o.name || '')); if (i >= 0) { b.active = i; continue; } b.sheets.push(blankSheet(uniq(o.name))); b.active = b.sheets.length - 1; n++; continue; }
    if (o.op === 'timetable') {
      const blocks = (Array.isArray(o.blocks) ? o.blocks : []).slice(0, 150).map((x) => ({ d: Math.min(6, Math.max(0, Math.floor(Number(x && x.d)) || 0)), s: String((x && x.s) || '').padStart(5, '0'), e: String((x && x.e) || '').padStart(5, '0'), title: String((x && x.title) || '').slice(0, 60), sub: String((x && x.sub) || '').slice(0, 160), cat: String((x && (x.cat || x.title)) || '').slice(0, 30) })).filter((x) => /^\d\d:\d\d$/.test(x.s) && /^\d\d:\d\d$/.test(x.e) && x.e > x.s && x.title);
      if (!blocks.length) continue;
      const ns = timetableSheet({ title: String(o.title || '주간 시간표').slice(0, 80), sub: String(o.sub || '').slice(0, 160), blocks, name: uniq(o.name || o.title || '시간표') }); ns.name = uniq(ns.name);
      b.sheets.push(ns); b.active = b.sheets.length - 1; n++; continue;
    }
    let i = o.sheet ? b.sheets.findIndex((x) => x.name === String(o.sheet)) : Math.min(b.active || 0, b.sheets.length - 1);
    if (i < 0) { b.sheets.push(blankSheet(uniq(o.sheet))); i = b.sheets.length - 1; }
    const sh = b.sheets[i] = Object.assign({}, b.sheets[i], { cells: Object.assign({}, b.sheets[i].cells), merges: (b.sheets[i].merges || []).slice(), cw: Object.assign({}, b.sheets[i].cw) });
    b.active = i;
    if (o.op === 'write' && Array.isArray(o.rows)) {
      const a = parseRef(o.at || 'A1'); if (!a) continue;
      o.rows.slice(0, 1000).forEach((row, dr) => (Array.isArray(row) ? row : [row]).slice(0, 100).forEach((v, dc) => { if (v === null || v === undefined || cells > 20000) return; cells++; putVal(sh.cells, a.r + dr, a.c + dc, typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v).slice(0, 5000)); }));
      n++;
    } else if (o.op === 'clear') {
      const g = parseRange(o.range); if (!g) continue;
      for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) putVal(sh.cells, r, c, '');
      n++;
    } else if (o.op === 'style') {
      const g = parseRange(o.range); if (!g) continue;
      for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) putStyle(sh.cells, r, c, (st) => {
        ['b', 'i', 'u', 'wrap'].forEach((k) => { if (k in o) st[k] = !!o[k] || undefined; });
        if ('fill' in o) st.fill = HEX(o.fill); if ('color' in o) st.color = HEX(o.color);
        if ('align' in o) st.align = ['left', 'center', 'right'].includes(o.align) ? o.align : undefined;
        if ('sz' in o) { const z = Number(o.sz); st.sz = z >= 6 && z <= 72 ? z : undefined; }
        if ('fmt' in o) st.fmt = ['comma', 'won', 'pct'].includes(o.fmt) ? o.fmt : undefined;
        return st; });
      if (['all', 'outer', 'thick', 'bottom', 'none'].includes(o.border)) { const nb = borderRange(sh, g, o.border); sh.cells = nb.cells; }
      n++;
    } else if (o.op === 'merge') {
      const g = parseRange(o.range); if (!g || (g.r0 === g.r1 && g.c0 === g.c1)) continue;
      sh.merges = sh.merges.filter((m) => !(m.r <= g.r1 && m.r + m.rs - 1 >= g.r0 && m.c <= g.c1 && m.c + m.cs - 1 >= g.c0));
      sh.merges.push({ r: g.r0, c: g.c0, rs: g.r1 - g.r0 + 1, cs: g.c1 - g.c0 + 1 }); n++;
    } else if (o.op === 'width') {
      const c = /^[A-Za-z]{1,3}$/.test(String(o.col || '')) ? colIndex(o.col) : -1; const px = Number(o.px);
      if (c >= 0 && px >= 16 && px <= 800) { sh.cw[c] = Math.round(px); n++; }
    }
  }
  return { b, n };
}
function sheetContext(book, sel) {
  const ai = Math.min(book.active || 0, book.sheets.length - 1);
  const grid = (sh, maxR, maxC) => { const u = used(sh); const R1 = Math.min(u.r1, maxR - 1), C1 = Math.min(u.c1, maxC - 1); const rows = []; for (let r = 0; r <= R1; r++) { const row = []; for (let c = 0; c <= C1; c++) { const x = sh.cells[K(r, c)]; row.push(x && x.v !== '' && x.v != null ? x.v : ''); } rows.push(row); } return { used: u.r1 < 0 ? '' : 'A1:' + refName(u.r1, u.c1), rows, merges: (sh.merges || []).slice(0, 80).map((m) => refName(m.r, m.c) + ':' + refName(m.r + m.rs - 1, m.c + m.cs - 1)) }; };
  const g = rng(sel); const sh = book.sheets[ai];
  return { sheets: book.sheets.map((x) => x.name), active: sh.name, selection: refName(g.r0, g.c0) + (g.r0 !== g.r1 || g.c0 !== g.c1 ? ':' + refName(g.r1, g.c1) : ''), current: grid(sh, 150, 30), others: book.sheets.filter((x, i) => i !== ai).slice(0, 6).map((x) => Object.assign({ name: x.name }, grid(x, 15, 15))) };
}
const SHEET_HINTS = ['반 수업 시간으로 주간 시간표 시트를 만들어 줘', '학생 이름 · 국어 · 수학 · 영어 · 평균 성적표 틀을 만들어 줘', '선택한 표 아래에 합계와 평균 행을 넣어 줘', '첫 행을 머리글처럼 꾸며 줘'];

/** 시트 범위 → 표 개체용 데이터 { rows:[[{v,b,i,fill,color,align}]], merges, cw, rh } (포스터 · 발표 자료에 넣거나 그림으로 저장할 때) */
export function sheetTable(sh, g) {
  if (!g) { const u = used(sh); if (u.r1 < 0) return null; g = { r0: 0, r1: u.r1, c0: 0, c1: u.c1 }; }
  g = { r0: g.r0, c0: g.c0, r1: Math.min(g.r1, g.r0 + 59), c1: Math.min(g.c1, g.c0 + 19) };
  const calc = makeCalc(sh.cells); const rows = [];
  for (let r = g.r0; r <= g.r1; r++) { const row = []; for (let c = g.c0; c <= g.c1; c++) {
    const x = sh.cells[K(r, c)]; const st = (x && x.s) || {}; const v = x ? calc(r, c) : ''; const txt = x && x.v !== '' ? String(display(v, st)) : '';
    const o = { v: txt }; if (st.b) o.b = true; if (st.i) o.i = true; if (st.fill) o.fill = st.fill; if (st.color) o.color = st.color;
    o.align = st.align || (isNum(v) ? 'right' : txt.length <= 6 ? 'center' : 'left'); row.push(o);
  } rows.push(row); }
  const merges = (sh.merges || []).filter((m) => m.r >= g.r0 && m.c >= g.c0 && m.r <= g.r1 && m.c <= g.c1).map((m) => ({ r: m.r - g.r0, c: m.c - g.c0, rs: Math.min(m.rs, g.r1 - m.r + 1), cs: Math.min(m.cs, g.c1 - m.c + 1) })).filter((m) => m.rs > 1 || m.cs > 1);
  const cw = [], rh = []; for (let c = g.c0; c <= g.c1; c++) cw.push((sh.cw && sh.cw[c]) || DW); for (let r = g.r0; r <= g.r1; r++) rh.push(Math.max(26, (sh.rh && sh.rh[r]) || DH));
  return { rows, merges, cw, rh };
}
export const usedRange = (sh) => { const u = used(sh); return u.r1 < 0 ? null : { r0: 0, c0: 0, r1: u.r1, c1: u.c1 }; };
export { parseRange, refName as cellName };

export function SheetEditor({ id, initial, title0, onBack, onSave, onDelete }) {
  const H = useUndo(initial);
  const book = H.value; const ai = Math.min(book.active || 0, book.sheets.length - 1); const sh = book.sheets[ai];
  const [title, setTitle] = useState(title0);
  const [tab, setTab] = useState('home');
  const [sel, setSel] = useState({ ar: 0, ac: 0, fr: 0, fc: 0 });
  const [edit, setEdit] = useState(null); // {r,c,draft,mode,bar}
  const [zoom, setZoom] = useState(100);
  const [dlg, setDlg] = useState(null);
  const [scroll, setScroll] = useState({ top: 0, h: 800 });
  const [renaming, setRenaming] = useState(-1);
  const [aiOn, setAiOn] = useState(aiPanelDefault); const latest = useRef(null);
  const clip = useRef(null);
  const wrap = useRef(null), scroller = useRef(null), editor = useRef(null), barIn = useRef(null);
  const [saveState] = useAutosave((v) => onSave(v.title, v.book), useMemo(() => ({ title, book }), [title, book]));

  const setSheet = useCallback((fn, key) => H.set((b) => { const i = Math.min(b.active || 0, b.sheets.length - 1); const sheets = b.sheets.slice(); sheets[i] = fn(sheets[i]); return Object.assign({}, b, { sheets }); }, key), [H.set]);
  latest.current = { book, sel };
  const toggleAi = () => setAiOn((v) => { rememberAiPanel(!v); return !v; });
  useEffect(() => { const h = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); toggleAi(); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);
  const aiContext = () => sheetContext(latest.current.book, latest.current.sel);
  const aiApply = (ops) => { const r = applySheetOps(clone(latest.current.book), ops); if (!r.n) return 0; setEdit(null); H.set(r.b); return r.n; };
  const calc = useMemo(() => makeCalc(sh.cells), [sh.cells]);
  const u = useMemo(() => used(sh), [sh]);
  const rw = Math.max(sh.cols || 26, u.c1 + 6, sel.fc + 2), rows = Math.max(sh.rows || 100, u.r1 + 20, sel.fr + 10);
  const cw = useCallback((c) => (sh.cw && sh.cw[c]) || DW, [sh.cw]), rh = useCallback((r) => (sh.rh && sh.rh[r]) || DH, [sh.rh]);
  const colX = useMemo(() => { const a = [0]; for (let c = 0; c < rw; c++) a.push(a[c] + cw(c)); return a; }, [rw, cw]);
  const rowY = useMemo(() => { const a = [0]; for (let r = 0; r < rows; r++) a.push(a[r] + rh(r)); return a; }, [rows, rh]);
  const z = zoom / 100;
  const win = useMemo(() => { const t = scroll.top / z, b = t + scroll.h / z; let r0 = 0; while (r0 < rows - 1 && rowY[r0 + 1] < t) r0++; let r1 = r0; while (r1 < rows - 1 && rowY[r1] < b) r1++; return [Math.max(0, r0 - 4), Math.min(rows - 1, r1 + 4)]; }, [scroll, rowY, rows, z]);
  const G = rng(sel);
  const cur = sh.cells[K(sel.ar, sel.ac)];
  const curS = (cur && cur.s) || {};

  /* ----- 선택 · 이동 ----- */
  const go = (r, c, extend) => {
    r = Math.max(0, r); c = Math.max(0, c);
    if (extend) { const e = expand(sh, rng({ ar: sel.ar, ac: sel.ac, fr: r, fc: c })); setSel({ ar: sel.ar, ac: sel.ac, fr: r === sel.ar ? r : r > sel.ar ? e.r1 : e.r0, fc: c === sel.ac ? c : c > sel.ac ? e.c1 : e.c0 }); }
    else { const m = mergeAt(sh, r, c); if (m) setSel({ ar: m.r, ac: m.c, fr: m.r + m.rs - 1, fc: m.c + m.cs - 1 }); else setSel({ ar: r, ac: c, fr: r, fc: c }); }
    scrollTo(r, c);
  };
  const scrollTo = (r, c) => { const el = scroller.current; if (!el) return; const x = colX[Math.min(c, colX.length - 1)] * z, y = rowY[Math.min(r, rowY.length - 1)] * z, w = cw(c) * z, h = rh(r) * z; const vw = el.clientWidth - HW * z, vh = el.clientHeight - HH * z; if (x < el.scrollLeft) el.scrollLeft = x; else if (x + w > el.scrollLeft + vw) el.scrollLeft = x + w - vw; if (y < el.scrollTop) el.scrollTop = y; else if (y + h > el.scrollTop + vh) el.scrollTop = y + h - vh; };
  const focusGrid = () => setTimeout(() => { const t = editor.current || wrap.current; if (t) t.focus({ preventScroll: true }); }, 0);
  const moveFrom = (dr, dc) => { const m = mergeAt(sh, sel.ar, sel.ac); let r = sel.ar + dr, c = sel.ac + dc; if (m) { if (dr > 0) r = m.r + m.rs; if (dc > 0) c = m.c + m.cs; } go(r, c); };

  /* ----- 값 입력 ----- */
  const commit = (r, c, raw) => {
    let v = raw; if (typeof v === 'string' && v[0] === '=' && v.length > 1) { v = '=' + v.slice(1).replace(/([A-Za-z]+)\(/g, (m, f) => f.toUpperCase() + '(').replace(/\b([a-z]{1,3})(\d+)\b/g, (m, a, b) => a.toUpperCase() + b); const open = (v.match(/\(/g) || []).length - (v.match(/\)/g) || []).length; if (open > 0) v += ')'.repeat(open); }
    setSheet((s) => withCells(s, (cells) => putVal(cells, r, c, v)));
  };
  const startEdit = (initial, mode) => { const raw = cur ? String(cur.v == null ? '' : cur.v) : ''; setEdit({ r: sel.ar, c: sel.ac, draft: initial !== undefined ? initial : raw, mode: mode || 'edit' }); };
  const finishEdit = (move) => { if (!edit) return; commit(edit.r, edit.c, edit.draft); setEdit(null); if (move) moveFrom(move[0], move[1]); focusGrid(); };
  const cancelEdit = () => { setEdit(null); focusGrid(); };
  useEffect(() => { focusGrid(); }, []);
  useLayoutEffect(() => { if (edit && !edit.bar && editor.current) { const t = editor.current; if (document.activeElement !== t) { t.focus(); t.selectionStart = t.selectionEnd = t.value.length; } } }, [edit && edit.r, edit && edit.c, edit && edit.bar]);

  const clearRange = (what) => setSheet((s) => withCells(s, (cells) => { for (let r = G.r0; r <= G.r1; r++) for (let c = G.c0; c <= G.c1; c++) { const k = K(r, c); if (!cells[k]) continue; if (what === 'all') delete cells[k]; else if (what === 'format') { if (cells[k].v === '') delete cells[k]; else cells[k] = { v: cells[k].v }; } else putVal(cells, r, c, ''); } }));
  const style = (fn) => setSheet((s) => styleRange(s, G, fn));
  const toggle = (k) => { const on = !curS[k]; style((s) => { s[k] = on || undefined; return s; }); };

  /* ----- 복사 · 붙여넣기 ----- */
  const tsvOf = (g) => { const lines = []; for (let r = g.r0; r <= g.r1; r++) { const row = []; for (let c = g.c0; c <= g.c1; c++) { const x = sh.cells[K(r, c)]; row.push(x ? display(calc(r, c), x.s) : ''); } lines.push(row.join('\t')); } return lines.join('\n'); };
  const doCopy = (cut) => { const g = G; const cells = {}; for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) { const x = sh.cells[K(r, c)]; if (x) cells[K(r - g.r0, c - g.c0)] = clone(x); } const merges = (sh.merges || []).filter((m) => inR(g, m.r, m.c)).map((m) => Object.assign({}, m, { r: m.r - g.r0, c: m.c - g.c0 })); const tsv = tsvOf(g); clip.current = { tsv, cells, merges, g, cut, sheet: sh.id }; return tsv; };
  const doPaste = (text) => {
    const ic = clip.current; const g = G;
    if (ic && text !== undefined && text.replace(/\r/g, '') === ic.tsv) {
      const h = ic.g.r1 - ic.g.r0 + 1, w = ic.g.c1 - ic.g.c0 + 1;
      setSheet((s) => { let ns = s; if (ic.cut && ic.sheet === s.id) ns = withCells(ns, (cells) => { for (let r = ic.g.r0; r <= ic.g.r1; r++) for (let c = ic.g.c0; c <= ic.g.c1; c++) delete cells[K(r, c)]; }); ns = withCells(ns, (cells) => { for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const x = ic.cells[K(r, c)]; const k = K(g.r0 + r, g.c0 + c); if (!x) { delete cells[k]; continue; } cells[k] = typeof x.v === 'string' && x.v[0] === '=' && !ic.cut ? Object.assign({}, x, { v: shiftFormula(x.v, g.r0 - ic.g.r0, g.c0 - ic.g.c0) }) : clone(x); } }); const area = { r0: g.r0, r1: g.r0 + h - 1, c0: g.c0, c1: g.c0 + w - 1 }; const keep = (ns.merges || []).filter((m) => !(m.r <= area.r1 && m.r + m.rs - 1 >= area.r0 && m.c <= area.c1 && m.c + m.cs - 1 >= area.c0) && !(ic.cut && inR(ic.g, m.r, m.c))); return Object.assign({}, ns, { merges: keep.concat(ic.merges.map((m) => Object.assign({}, m, { r: m.r + g.r0, c: m.c + g.c0 }))) }); });
      if (ic.cut) clip.current = null;
      setSel({ ar: g.r0, ac: g.c0, fr: g.r0 + h - 1, fc: g.c0 + w - 1 }); return;
    }
    if (!text) return;
    const rowsT = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t'));
    if (rowsT.length === 1 && rowsT[0].length === 1 && (G.r1 > G.r0 || G.c1 > G.c0)) { setSheet((s) => withCells(s, (cells) => { for (let r = G.r0; r <= G.r1; r++) for (let c = G.c0; c <= G.c1; c++) putVal(cells, r, c, rowsT[0][0]); })); return; }
    setSheet((s) => withCells(s, (cells) => rowsT.forEach((row, i) => row.forEach((v, j) => putVal(cells, g.r0 + i, g.c0 + j, v.trim())))));
    setSel({ ar: g.r0, ac: g.c0, fr: g.r0 + rowsT.length - 1, fc: g.c0 + Math.max(...rowsT.map((x) => x.length)) - 1 });
  };

  /* ----- 키보드 ----- */
  const onKey = (e) => {
    if (edit) return;
    if (e.nativeEvent && (e.nativeEvent.isComposing || e.keyCode === 229)) return; // 한글 입력(IME) 중
    const ctrl = e.ctrlKey || e.metaKey, k = e.key;
    if (ctrl && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? H.redo() : H.undo(); return; }
    if (ctrl && k.toLowerCase() === 'y') { e.preventDefault(); H.redo(); return; }
    if (ctrl && ['b', 'i', 'u'].includes(k.toLowerCase())) { e.preventDefault(); toggle(k.toLowerCase()); return; }
    if (ctrl && k.toLowerCase() === 'a') { e.preventDefault(); setSel({ ar: 0, ac: 0, fr: Math.max(u.r1, 0), fc: Math.max(u.c1, 0) }); return; }
    const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[k]) {
      e.preventDefault(); const [dr, dc] = arrows[k];
      const base = e.shiftKey ? { r: sel.fr, c: sel.fc } : { r: sel.ar, c: sel.ac };
      let r = base.r + dr, c = base.c + dc;
      if (ctrl) { const has = (rr, cc) => !!(sh.cells[K(rr, cc)] && sh.cells[K(rr, cc)].v !== ''); r = base.r; c = base.c; const lim = dr ? rows - 1 : rw - 1; if (has(r + dr, c + dc)) { while (r + dr >= 0 && c + dc >= 0 && r + dr <= (dr ? lim : r) && c + dc <= (dc ? lim : c) && has(r + dr, c + dc)) { r += dr; c += dc; } } else { do { r += dr; c += dc; } while (r >= 0 && c >= 0 && r < rows && c < rw && !has(r, c) && (dr ? r < u.r1 + 1 : c < u.c1 + 1) && r > 0 && c > 0); } r = Math.max(0, Math.min(r, rows - 1)); c = Math.max(0, Math.min(c, rw - 1)); }
      if (e.shiftKey) go(r, c, true); else if (!ctrl) moveFrom(dr, dc); else go(r, c);
      return;
    }
    if (k === 'Tab') { e.preventDefault(); moveFrom(0, e.shiftKey ? -1 : 1); return; }
    if (k === 'Enter') { e.preventDefault(); if (e.shiftKey) moveFrom(-1, 0); else moveFrom(1, 0); return; }
    if (k === 'Home') { e.preventDefault(); go(ctrl ? 0 : sel.ar, 0); return; }
    if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); go(sel.ar + (k === 'PageDown' ? 20 : -20), sel.ac); return; }
    if (k === 'F2') { e.preventDefault(); startEdit(undefined, 'edit'); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); clearRange('contents'); return; }
    if (k === 'Escape') { clip.current = null; return; }
    // 글자 키는 막지 않아요: 아래 입력 칸(textarea)에 들어가면서 입력 모드로 바뀌어요 (한글 조합 포함)
  };
  const onEditKey = (e) => {
    const k = e.key;
    if (e.nativeEvent && (e.nativeEvent.isComposing || e.keyCode === 229)) return;
    if (k === 'Enter' && !e.altKey) { e.preventDefault(); finishEdit(e.shiftKey ? [-1, 0] : [1, 0]); return; }
    if (k === 'Enter' && e.altKey) { e.preventDefault(); const t = e.target; const a = t.selectionStart; const v = edit.draft.slice(0, a) + '\n' + edit.draft.slice(t.selectionEnd); setEdit(Object.assign({}, edit, { draft: v, mode: 'edit' })); setTimeout(() => { t.selectionStart = t.selectionEnd = a + 1; }, 0); return; }
    if (k === 'Tab') { e.preventDefault(); finishEdit([0, e.shiftKey ? -1 : 1]); return; }
    if (k === 'Escape') { e.preventDefault(); cancelEdit(); return; }
    if (edit.mode === 'enter' && !edit.bar && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k) && !(edit.draft[0] === '=')) { e.preventDefault(); finishEdit({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k]); }
  };

  /* ----- 마우스 ----- */
  const drag = useRef(null);
  const cellAt = (e) => { const t = e.target.closest && e.target.closest('.xc'); return t ? { r: Number(t.dataset.r), c: Number(t.dataset.c) } : null; };
  const onDown = (e) => {
    if (e.button !== 0) return;
    const p = cellAt(e); if (!p) return;
    if (edit && edit.draft[0] === '=' && !(p.r === edit.r && p.c === edit.c)) { // 식 입력 중: 셀을 누르면 참조 넣기
      e.preventDefault(); const t = edit.bar ? barIn.current : editor.current; const a = t ? t.selectionStart : edit.draft.length, b = t ? t.selectionEnd : a; const ref = refName(p.r, p.c);
      const v = edit.draft.slice(0, a) + ref + edit.draft.slice(b); setEdit(Object.assign({}, edit, { draft: v, refAt: a, refStart: p })); drag.current = { formula: true, a, p }; setTimeout(() => { if (t) { t.focus(); t.selectionStart = t.selectionEnd = a + ref.length; } }, 0); return;
    }
    if (edit) finishEdit();
    e.preventDefault(); focusGrid();
    if (e.shiftKey) go(p.r, p.c, true); else go(p.r, p.c);
    drag.current = { sel: true };
  };
  const onMove = (e) => {
    if (!drag.current || !(e.buttons & 1)) return; const p = cellAt(e); if (!p) return;
    if (drag.current.formula && edit) { const a = drag.current.a, s0 = drag.current.p; const txt = s0.r === p.r && s0.c === p.c ? refName(p.r, p.c) : refName(Math.min(s0.r, p.r), Math.min(s0.c, p.c)) + ':' + refName(Math.max(s0.r, p.r), Math.max(s0.c, p.c)); const prev = drag.current.len || refName(s0.r, s0.c).length; setEdit((ed) => Object.assign({}, ed, { draft: ed.draft.slice(0, a) + txt + ed.draft.slice(a + prev) })); drag.current.len = txt.length; return; }
    if (drag.current.fill) { drag.current.to = p; setFillTo(p); return; }
    if (drag.current.sel) { const e2 = expand(sh, rng({ ar: sel.ar, ac: sel.ac, fr: p.r, fc: p.c })); setSel((s) => ({ ar: s.ar, ac: s.ac, fr: p.r >= s.ar ? e2.r1 : e2.r0, fc: p.c >= s.ac ? e2.c1 : e2.c0 })); }
  };
  useEffect(() => { const up = () => { if (drag.current && drag.current.fill && drag.current.to) doFill(drag.current.to); drag.current = null; setFillTo(null); }; document.addEventListener('mouseup', up); return () => document.removeEventListener('mouseup', up); });

  /* ----- 채우기 핸들 ----- */
  const [fillTo, setFillTo] = useState(null);
  const fillRange = (p) => { if (!p) return null; const dv = p.r > G.r1 ? p.r - G.r1 : p.r < G.r0 ? p.r - G.r0 : 0, dh = p.c > G.c1 ? p.c - G.c1 : p.c < G.c0 ? p.c - G.c0 : 0; if (!dv && !dh) return null; if (Math.abs(dv) >= Math.abs(dh)) return dv > 0 ? { r0: G.r1 + 1, r1: p.r, c0: G.c0, c1: G.c1, dir: 'down' } : { r0: p.r, r1: G.r0 - 1, c0: G.c0, c1: G.c1, dir: 'up' }; return dh > 0 ? { r0: G.r0, r1: G.r1, c0: G.c1 + 1, c1: p.c, dir: 'right' } : { r0: G.r0, r1: G.r1, c0: p.c, c1: G.c0 - 1, dir: 'left' }; };
  const doFill = (p) => {
    const f = fillRange(p); if (!f) return; const vert = f.dir === 'down' || f.dir === 'up';
    setSheet((s) => withCells(s, (cells) => {
      const lines = vert ? Array.from({ length: G.c1 - G.c0 + 1 }, (_, i) => G.c0 + i) : Array.from({ length: G.r1 - G.r0 + 1 }, (_, i) => G.r0 + i);
      lines.forEach((ln) => {
        const src = vert ? Array.from({ length: G.r1 - G.r0 + 1 }, (_, i) => [G.r0 + i, ln]) : Array.from({ length: G.c1 - G.c0 + 1 }, (_, i) => [ln, G.c0 + i]);
        const vals = src.map(([r, c]) => s.cells[K(r, c)]); const nums = vals.map((x) => (x && numLike(x.v) ? Number(x.v) : null));
        const series = nums.length >= 2 && nums.every((n) => n !== null) ? nums[1] - nums[0] : null; const linear = series !== null && nums.every((n, i) => !i || Math.abs(n - nums[i - 1] - series) < 1e-9);
        const targets = vert ? Array.from({ length: f.r1 - f.r0 + 1 }, (_, i) => (f.dir === 'down' ? [f.r0 + i, ln] : [f.r1 - i, ln])) : Array.from({ length: f.c1 - f.c0 + 1 }, (_, i) => (f.dir === 'right' ? [ln, f.c0 + i] : [ln, f.c1 - i]));
        targets.forEach(([r, c], i) => {
          const back = f.dir === 'up' || f.dir === 'left'; const si = back ? (src.length - 1 - (i % src.length)) : i % src.length; const [sr, sc] = src[si]; const x = vals[si];
          if (linear) { const n = back ? nums[0] - series * (i + 1) : nums[nums.length - 1] + series * (i + 1); cells[K(r, c)] = Object.assign({}, x, { v: String(Number(n.toPrecision(12))) }); return; }
          if (!x) { delete cells[K(r, c)]; return; }
          cells[K(r, c)] = typeof x.v === 'string' && x.v[0] === '=' ? Object.assign({}, x, { v: shiftFormula(x.v, r - sr, c - sc) }) : clone(x);
        });
      });
    }));
    setSel((s0) => { const g = { r0: Math.min(G.r0, f.r0), r1: Math.max(G.r1, f.r1), c0: Math.min(G.c0, f.c0), c1: Math.max(G.c1, f.c1) }; return { ar: s0.ar, ac: s0.ac, fr: s0.ar === g.r0 ? g.r1 : g.r0, fc: s0.ac === g.c0 ? g.c1 : g.c0 }; });
  };

  /* ----- 열 너비 · 행 높이 ----- */
  const resize = (e, axis, i) => {
    e.preventDefault(); e.stopPropagation(); const start = axis === 'c' ? e.clientX : e.clientY, w0 = axis === 'c' ? cw(i) : rh(i); let last = w0;
    const ghost = document.createElement('div'); ghost.className = 'xs-ghost ' + axis; document.body.appendChild(ghost);
    const mv = (ev) => { last = Math.max(axis === 'c' ? 16 : 14, Math.round(w0 + ((axis === 'c' ? ev.clientX : ev.clientY) - start) / z)); if (axis === 'c') { ghost.style.left = ev.clientX + 'px'; } else ghost.style.top = ev.clientY + 'px'; };
    const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); ghost.remove(); const targets = axis === 'c' && G.r0 === 0 && G.r1 >= rows - 1 && inR({ r0: 0, r1: rows, c0: G.c0, c1: G.c1 }, 0, i) ? Array.from({ length: G.c1 - G.c0 + 1 }, (_, k) => G.c0 + k) : [i]; setSheet((s) => Object.assign({}, s, axis === 'c' ? { cw: Object.assign({}, s.cw, Object.fromEntries(targets.map((t) => [t, last]))) } : { rh: Object.assign({}, s.rh, { [i]: last }) })); };
    mv(e); document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
  };
  const autoFit = (c) => { let w = 40; const cvs = document.createElement('canvas').getContext('2d'); for (const k of Object.keys(sh.cells)) { const [r, cc] = k.split(',').map(Number); if (cc !== c || mergeAt(sh, r, cc)) continue; const x = sh.cells[k]; const t = display(calc(r, cc), x.s); cvs.font = `${x.s && x.s.b ? 'bold ' : ''}${(x.s && x.s.sz ? x.s.sz * 1.333 : 14.7)}px "Malgun Gothic"`; String(t).split('\n').forEach((ln) => { w = Math.max(w, cvs.measureText(ln).width + 14); }); } setSheet((s) => Object.assign({}, s, { cw: Object.assign({}, s.cw, { [c]: Math.min(500, Math.ceil(w)) }) })); };

  /* ----- 병합 · 행/열 · 정렬 ----- */
  const mergeCells = (center) => setSheet((s) => {
    const g = expand(s, G); const ex = (s.merges || []).find((m) => m.r === g.r0 && m.c === g.c0 && m.rs === g.r1 - g.r0 + 1 && m.cs === g.c1 - g.c0 + 1);
    if (ex) return Object.assign({}, s, { merges: s.merges.filter((m) => m !== ex) });
    if (g.r0 === g.r1 && g.c0 === g.c1) return s;
    const keep = (s.merges || []).filter((m) => !(m.r >= g.r0 && m.r + m.rs - 1 <= g.r1 && m.c >= g.c0 && m.c + m.cs - 1 <= g.c1));
    let first = null; for (let r = g.r0; r <= g.r1 && !first; r++) for (let c = g.c0; c <= g.c1 && !first; c++) { const x = s.cells[K(r, c)]; if (x && x.v !== '') first = x; }
    let ns = withCells(s, (cells) => { for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) if (r !== g.r0 || c !== g.c0) putVal(cells, r, c, ''); if (first) cells[K(g.r0, g.c0)] = Object.assign({}, cells[K(g.r0, g.c0)], { v: first.v }); });
    if (center) ns = withCells(ns, (cells) => putStyle(cells, g.r0, g.c0, (st) => Object.assign(st, { align: 'center' })));
    return Object.assign({}, ns, { merges: keep.concat([{ r: g.r0, c: g.c0, rs: g.r1 - g.r0 + 1, cs: g.c1 - g.c0 + 1 }]) });
  });
  const unmerge = () => setSheet((s) => Object.assign({}, s, { merges: (s.merges || []).filter((m) => !(m.r <= G.r1 && m.r + m.rs - 1 >= G.r0 && m.c <= G.c1 && m.c + m.cs - 1 >= G.c0)) }));
  const insRows = () => setSheet((s) => shiftAll(s, 'r', G.r0, G.r1 - G.r0 + 1));
  const delRows = () => { setSheet((s) => shiftAll(s, 'r', G.r0, -(G.r1 - G.r0 + 1))); };
  const insCols = () => setSheet((s) => shiftAll(s, 'c', G.c0, G.c1 - G.c0 + 1));
  const delCols = () => setSheet((s) => shiftAll(s, 'c', G.c0, -(G.c1 - G.c0 + 1)));
  const sortRange = (desc) => {
    let g = G; if (g.r0 === g.r1) { toast('정렬할 행을 두 줄 이상 선택하세요.', 'err'); return; }
    if ((sh.merges || []).some((m) => m.r <= g.r1 && m.r + m.rs - 1 >= g.r0 && m.c <= g.c1 && m.c + m.cs - 1 >= g.c0 && m.rs > 1)) { toast('병합된 셀이 있는 범위는 정렬할 수 없습니다.', 'err'); return; }
    const kc = sel.ac;
    setSheet((s) => { const rowsD = []; for (let r = g.r0; r <= g.r1; r++) { const row = []; for (let c = g.c0; c <= g.c1; c++) row.push(s.cells[K(r, c)]); rowsD.push({ row, key: calc(r, kc) }); } rowsD.sort((a, b) => { const x = a.key, y = b.key; const ex = x === '' || x == null, ey = y === '' || y == null; if (ex || ey) return ex - ey; const res = isNum(x) && isNum(y) ? x - y : String(x).localeCompare(String(y), 'ko'); return desc ? -res : res; }); return withCells(s, (cells) => rowsD.forEach((d, i) => d.row.forEach((x, j) => { const k = K(g.r0 + i, g.c0 + j); if (x) cells[k] = x; else delete cells[k]; }))); });
  };
  const autoSum = (fn) => {
    const r = sel.ar, c = sel.ac; let r0 = r - 1; while (r0 >= 0 && isNum(calc(r0, c))) r0--; r0++;
    let f; if (r0 < r) f = `=${fn}(${refName(r0, c)}:${refName(r - 1, c)})`; else { let c0 = c - 1; while (c0 >= 0 && isNum(calc(r, c0))) c0--; c0++; f = c0 < c ? `=${fn}(${refName(r, c0)}:${refName(r, c - 1)})` : `=${fn}()`; }
    setEdit({ r, c, draft: f, mode: 'edit' });
  };

  /* ----- 시트 탭 ----- */
  const setActive = (i) => { if (edit) finishEdit(); H.set((b) => Object.assign({}, b, { active: i }), 'tab'); setSel({ ar: 0, ac: 0, fr: 0, fc: 0 }); };
  const addSheet = (sheet) => H.set((b) => { const names = b.sheets.map((s) => s.name); let n = b.sheets.length + 1; while (names.includes('Sheet' + n)) n++; const ns = sheet || blankSheet('Sheet' + n); if (names.includes(ns.name)) ns.name = ns.name + ' (' + n + ')'; return Object.assign({}, b, { sheets: b.sheets.concat([ns]), active: b.sheets.length }); });
  const delSheet = (i) => { if (book.sheets.length < 2) return toast('시트가 하나뿐이라 지울 수 없습니다.', 'err'); if (!confirm(`'${book.sheets[i].name}' 시트를 삭제할까요?`)) return; H.set((b) => Object.assign({}, b, { sheets: b.sheets.filter((_, k) => k !== i), active: Math.max(0, Math.min(b.active, b.sheets.length - 2)) })); };
  const renameSheet = (i, name) => { name = String(name || '').replace(/[\\/?*[\]:]/g, '').trim().slice(0, 31); setRenaming(-1); if (!name) return; H.set((b) => { const sheets = b.sheets.slice(); sheets[i] = Object.assign({}, sheets[i], { name }); return Object.assign({}, b, { sheets }); }); };

  /* ----- 파일 ----- */
  const download = () => AC().download(`${title || '통합 문서'}.xlsx`, xlsx(book, title));
  // 그림(PNG): 범위를 골랐으면 그 범위, 아니면 쓴 곳 전체
  const picTable = () => { const one = G.r0 === G.r1 && G.c0 === G.c1; const tb = sheetTable(sh, one ? null : G); if (!tb) throw new Error('그림으로 만들 내용이 없습니다.'); return tb; };
  const picBlob = async () => { const tb = picTable(); const anyFill = tb.rows.some((r) => r.some((x) => x.fill)); return tablePng(tb, { st: { sz: 14.5, head: anyFill ? '' : 'E8EEF8', headB: !anyFill, line: '9A9A9A' } }); };
  const savePic = async () => { try { AC().download(`${title || '표'}.png`, await picBlob()); } catch (e) { toast(e.message, 'err'); } };
  const copyPic = async () => {
    try {
      if (!navigator.clipboard || !window.ClipboardItem) throw new Error('이 브라우저는 그림 복사를 지원하지 않습니다. [그림으로 저장]을 써 주세요.');
      picTable(); await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': picBlob() })]);
      toast('표를 그림으로 복사했습니다. 캔바 · 포스터 · 카카오톡에 Ctrl+V 로 붙여 넣으세요.');
    } catch (e) { toast(e.message || String(e), 'err'); }
  };
  const csv = () => { const { r1, c1 } = used(sh); const lines = []; for (let r = 0; r <= r1; r++) { const row = []; for (let c = 0; c <= c1; c++) { const x = sh.cells[K(r, c)]; const t = x ? display(calc(r, c), x.s) : ''; row.push(/[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t); } lines.push(row.join(',')); } AC().download(`${title || '통합 문서'}_${sh.name}.csv`, '﻿' + lines.join('\r\n'), 'text/csv'); };
  const printSheet = () => {
    const { r1, c1 } = used(sh); if (r1 < 0) return toast('인쇄할 내용이 없습니다.', 'err');
    const covered = new Set(); (sh.merges || []).forEach((m) => { for (let r = m.r; r < m.r + m.rs; r++) for (let c = m.c; c < m.c + m.cs; c++) if (r !== m.r || c !== m.c) covered.add(K(r, c)); });
    const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
    let h = `<table style="border-collapse:collapse;table-layout:fixed"><colgroup>${Array.from({ length: c1 + 1 }, (_, c) => `<col style="width:${cw(c)}px">`).join('')}</colgroup>`;
    for (let r = 0; r <= r1; r++) { h += `<tr style="height:${rh(r)}px">`; for (let c = 0; c <= c1; c++) { if (covered.has(K(r, c))) continue; const m = (sh.merges || []).find((mm) => mm.r === r && mm.c === c); const x = sh.cells[K(r, c)]; const s = (x && x.s) || {}; const v = x ? calc(r, c) : ''; const bd = s.bd || {}; const b = (w) => (w ? (w === 'thick' ? '2px solid #000' : '1px solid #000') : 'none'); h += `<td${m ? ` rowspan="${m.rs}" colspan="${m.cs}"` : ''} style="border-top:${b(bd.t)};border-right:${b(bd.r)};border-bottom:${b(bd.b)};border-left:${b(bd.l)};${s.fill ? 'background:#' + s.fill + ';' : ''}${s.b ? 'font-weight:bold;' : ''}${s.i ? 'font-style:italic;' : ''}${s.u ? 'text-decoration:underline;' : ''}${s.color ? 'color:#' + s.color + ';' : ''}${s.sz ? 'font-size:' + s.sz + 'pt;' : ''}text-align:${s.align || (isNum(v) ? 'right' : 'left')};vertical-align:${s.va === 'top' ? 'top' : s.va === 'bottom' ? 'bottom' : 'middle'};white-space:${s.wrap ? 'pre-wrap' : 'pre'};padding:1px 4px;overflow:hidden">${x ? esc(display(v, s)) : ''}</td>`; } h += '</tr>'; }
    h += '</table>';
    const w = window.open('', '_blank'); if (!w) return toast('팝업 차단을 해제해 주세요.', 'err');
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A4 ${sh.landscape ? 'landscape' : 'portrait'};margin:12mm}body{margin:0;font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:11pt}</style></head><body>${h}<script>onload=function(){setTimeout(function(){print()},200)}<\/script></body></html>`); w.document.close();
  };
  const openFile = async (f) => {
    if (!f) return; try {
      if (/\.csv$/i.test(f.name)) { const t = await f.text(); const s = blankSheet(f.name.replace(/\.csv$/i, '').slice(0, 31)); t.replace(/\r/g, '').split('\n').forEach((line, r) => { const vals = []; let cur2 = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur2 += '"'; i++; } else if (ch === '"') q = false; else cur2 += ch; } else if (ch === '"') q = true; else if (ch === ',') { vals.push(cur2); cur2 = ''; } else cur2 += ch; } vals.push(cur2); vals.forEach((v, c) => { if (v !== '') s.cells[K(r, c)] = { v }; }); }); addSheet(s); }
      else { const shs = await readXlsx(f); if (!shs.length) throw new Error('시트를 찾지 못했습니다.'); shs.forEach((s) => addSheet(Object.assign(blankSheet(s.name), s))); }
    } catch (err) { toast(err.message || String(err), 'err'); }
  };

  /* ----- 가져오기: 반 시간표 · 학생 명단 ----- */
  const fromClasses = () => { const blocks = []; AC().classList().forEach((c) => (c.sched || []).forEach((x) => blocks.push({ d: Number(x.d), s: x.s, e: x.e, title: c.name, sub: [c.room, c.teacher].filter(Boolean).join(' · '), cat: c.subject || '' }))); if (!blocks.length) return toast('수업 시간이 정해진 반이 없습니다.', 'err'); const A = AC().S.academy || {}; addSheet(timetableSheet({ title: (A.name || '') + ' 주간 시간표', sub: A.phone ? '문의 ' + A.phone : '', blocks, name: '반 시간표' })); };
  const roster = () => { const st = AC().studentList(null); if (!st.length) return toast('등록된 학생이 없습니다.', 'err'); const s = blankSheet('학생 명단'); const head = ['번호', '이름', '학교', '학년', '반', '학생 연락처', '학부모 연락처', '상태']; const all = { t: 'thin', r: 'thin', b: 'thin', l: 'thin' }; head.forEach((h, c) => { s.cells[K(0, c)] = { v: h, s: { b: true, fill: 'D9E1F2', align: 'center', bd: all } }; }); st.forEach((x, i) => { [String(i + 1), x.name, x.school, x.grade, Object.keys(x.classes || {}).map((cid) => AC().className(cid)).filter(Boolean).join(', '), x.phone, x.parentPhone, (AC().STATUS || {})[x.status || 'active'] || ''].forEach((v, c) => { s.cells[K(i + 1, c)] = { v: v || '', s: { bd: all, align: c === 0 ? 'center' : undefined } }; }); }); s.cw = { 0: 44, 1: 80, 2: 90, 3: 54, 4: 140, 5: 120, 6: 120, 7: 54 }; addSheet(s); };

  /* ----- 상태 표시줄 ----- */
  const stats = useMemo(() => { if (G.r0 === G.r1 && G.c0 === G.c1) return null; let n = 0, cnt = 0, sum = 0; for (let r = G.r0; r <= Math.min(G.r1, G.r0 + 2000); r++) for (let c = G.c0; c <= G.c1; c++) { const x = sh.cells[K(r, c)]; if (!x || x.v === '') continue; cnt++; const v = calc(r, c); if (isNum(v)) { n++; sum += v; } } return { n, cnt, sum }; }, [G.r0, G.r1, G.c0, G.c1, sh.cells, calc]);
  const nameBox = G.r0 === G.r1 && G.c0 === G.c1 ? refName(sel.ar, sel.ac) : `${refName(G.r0, G.c0)}:${refName(G.r1, G.c1)}`;
  const [nameDraft, setNameDraft] = useState(null);

  /* ----- 리본 ----- */
  const ribbon = {
    file: <>
      <Group label="저장"><Big icon="excel" label="엑셀로 내려받기" onClick={download} /><Stack><Small icon="download" label="CSV (현재 시트)" onClick={csv} /><Small icon="print" label="인쇄 · PDF" onClick={printSheet} /></Stack></Group>
      <Group label="그림 (캔바 · 포스터용)"><Big icon="image" label="그림으로 저장 (PNG)" onClick={savePic} /><Stack><Small icon="copy" label="그림으로 복사" onClick={copyPic} /><div className="rb-note sm">범위를 고르면 그 부분만,<br />아니면 표 전체를 그림으로</div></Stack></Group>
      <Group label="열기"><label className="rb-big file"><Icon n="open" size={26} /><span>파일 열기</span><input type="file" accept=".xlsx,.csv" onChange={(e) => { openFile(e.target.files[0]); e.target.value = ''; }} /></label></Group>
      <Group label="페이지"><Stack><Small icon="page" label="세로" active={!sh.landscape} onClick={() => setSheet((s) => Object.assign({}, s, { landscape: false }))} /><Small icon="slide" label="가로" active={!!sh.landscape} onClick={() => setSheet((s) => Object.assign({}, s, { landscape: true }))} /></Stack></Group>
      <Group label="문서"><Big icon="trash" label="삭제" onClick={onDelete} /></Group>
    </>,
    home: <>
      <Group label="클립보드"><Big icon="copy" label="붙여넣기" onClick={async () => { try { doPaste(await navigator.clipboard.readText()); } catch (e) { toast('Ctrl+V 로 붙여넣으세요.'); } }} /><Stack><Small icon="clear" label="잘라내기" onClick={() => { const t = doCopy(true); navigator.clipboard && navigator.clipboard.writeText(t).catch(() => {}); }} /><Small icon="copy" label="복사" onClick={() => { const t = doCopy(false); navigator.clipboard && navigator.clipboard.writeText(t).catch(() => {}); }} /></Stack></Group>
      <Group label="글꼴"><div className="rb-col">
        <Row><select className="rb-sel" value={curS.sz || 11} onChange={(e) => style((s) => Object.assign(s, { sz: Number(e.target.value) === 11 ? undefined : Number(e.target.value) }))} aria-label="글꼴 크기">{[8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          <Small text="가↑" title="글꼴 크기 크게" onClick={() => style((s) => Object.assign(s, { sz: Math.min(72, (s.sz || 11) + 1) }))} /><Small text="가↓" title="글꼴 크기 작게" onClick={() => style((s) => Object.assign(s, { sz: Math.max(6, (s.sz || 11) - 1) }))} /></Row>
        <Row><Small text="가" title="굵게 (Ctrl+B)" active={!!curS.b} onClick={() => toggle('b')} /><Small text="가" title="기울임꼴 (Ctrl+I)" active={!!curS.i} onClick={() => toggle('i')} /><Small text="가" title="밑줄 (Ctrl+U)" active={!!curS.u} onClick={() => toggle('u')} />
          <Drop button={<button type="button" className="rb-sm" title="테두리"><Icon n="border" size={16} /><span className="caret">▾</span></button>}>
            {[['all', '모든 테두리'], ['outer', '바깥쪽 테두리'], ['thick', '굵은 바깥쪽 테두리'], ['bottom', '아래쪽 테두리'], ['bottomThick', '굵은 아래쪽 테두리'], ['top', '위쪽 테두리'], ['none', '테두리 없음']].map(([k, l]) => <MenuItem key={k} icon="border" label={l} onClick={() => setSheet((s) => borderRange(s, G, k))} />)}
          </Drop>
          <ColorBtn icon="fill" label="채우기 색" value={curS.fill} none="채우기 없음" onPick={(c) => style((s) => Object.assign(s, { fill: c || undefined }))} />
          <ColorBtn icon="text" label="글꼴 색" value={curS.color || '000000'} none="자동" onPick={(c) => style((s) => Object.assign(s, { color: c && c !== '000000' ? c : undefined }))} /></Row>
      </div></Group>
      <Group label="맞춤"><div className="rb-col">
        <Row><Small icon="vTop" title="위쪽 맞춤" active={curS.va === 'top'} onClick={() => style((s) => Object.assign(s, { va: 'top' }))} /><Small icon="vMid" title="가운데 맞춤" active={!curS.va} onClick={() => style((s) => Object.assign(s, { va: undefined }))} /><Small icon="vBot" title="아래쪽 맞춤" active={curS.va === 'bottom'} onClick={() => style((s) => Object.assign(s, { va: 'bottom' }))} /><Small icon="wrap" label="자동 줄 바꿈" active={!!curS.wrap} onClick={() => toggle('wrap')} /></Row>
        <Row><Small icon="alignL" title="왼쪽 맞춤" active={curS.align === 'left'} onClick={() => style((s) => Object.assign(s, { align: s.align === 'left' ? undefined : 'left' }))} /><Small icon="alignC" title="가운데 맞춤" active={curS.align === 'center'} onClick={() => style((s) => Object.assign(s, { align: s.align === 'center' ? undefined : 'center' }))} /><Small icon="alignR" title="오른쪽 맞춤" active={curS.align === 'right'} onClick={() => style((s) => Object.assign(s, { align: s.align === 'right' ? undefined : 'right' }))} />
          <Drop button={<button type="button" className="rb-sm wide"><Icon n="merge" size={16} /><span>병합하고 가운데 맞춤</span><span className="caret">▾</span></button>}><MenuItem icon="merge" label="병합하고 가운데 맞춤" onClick={() => mergeCells(true)} /><MenuItem icon="merge" label="셀 병합" onClick={() => mergeCells(false)} /><MenuItem icon="merge" label="셀 분할" onClick={unmerge} /></Drop></Row>
      </div></Group>
      <Group label="표시 형식"><div className="rb-col">
        <Row><select className="rb-sel wide" value={curS.fmt || ''} onChange={(e) => style((s) => Object.assign(s, { fmt: e.target.value || undefined }))} aria-label="표시 형식"><option value="">일반</option><option value="comma">숫자 (쉼표)</option><option value="won">통화 (₩)</option><option value="pct">백분율</option></select></Row>
        <Row><Small icon="comma" title="쉼표 스타일" onClick={() => style((s) => Object.assign(s, { fmt: 'comma' }))} /><Small icon="pct" title="백분율" onClick={() => style((s) => Object.assign(s, { fmt: 'pct' }))} /><Small text=".0" title="자릿수 늘림" onClick={() => style((s) => Object.assign(s, { dec: Math.min(6, (s.dec === undefined ? 0 : s.dec) + 1) }))} /><Small text=".00" title="자릿수 줄임" onClick={() => style((s) => Object.assign(s, { dec: s.dec ? s.dec - 1 : undefined }))} /></Row>
      </div></Group>
      <Group label="셀"><Stack><Drop button={<Small icon="rowIns" label="삽입 ▾" />}><MenuItem icon="rowIns" label="시트 행 삽입" onClick={insRows} /><MenuItem icon="colIns" label="시트 열 삽입" onClick={insCols} /><MenuItem icon="sheet" label="시트 삽입" onClick={() => addSheet()} /></Drop><Drop button={<Small icon="rowDel" label="삭제 ▾" />}><MenuItem icon="rowDel" label="시트 행 삭제" onClick={delRows} /><MenuItem icon="colDel" label="시트 열 삭제" onClick={delCols} /><MenuItem icon="trash" label="시트 삭제" onClick={() => delSheet(ai)} /></Drop><Small icon="colIns" label="열 너비 맞춤" onClick={() => { for (let c = G.c0; c <= G.c1; c++) autoFit(c); }} /></Stack></Group>
      <Group label="편집"><Stack><Drop button={<Small icon="sum" label="자동 합계 ▾" />}>{[['SUM', '합계'], ['AVERAGE', '평균'], ['COUNT', '숫자 개수'], ['MAX', '최대값'], ['MIN', '최소값']].map(([f, l]) => <MenuItem key={f} label={l} hint={f} onClick={() => autoSum(f)} />)}</Drop><Drop button={<Small icon="clear" label="지우기 ▾" />}><MenuItem label="모두 지우기" onClick={() => clearRange('all')} /><MenuItem label="서식 지우기" onClick={() => clearRange('format')} /><MenuItem label="내용 지우기" hint="Delete" onClick={() => clearRange('contents')} /></Drop><Drop button={<Small icon="sortA" label="정렬 ▾" />}><MenuItem icon="sortA" label="오름차순 정렬" onClick={() => sortRange(false)} /><MenuItem icon="sortD" label="내림차순 정렬" onClick={() => sortRange(true)} /></Drop></Stack></Group>
    </>,
    insert: <>
      <Group label="양식"><Big icon="table" label="반 시간표" onClick={fromClasses} /><Big icon="sheet" label="학생 명단" onClick={roster} /><Big icon="sheet" label="빈 시트" onClick={() => addSheet()} /></Group>
      <Group label="함수"><Drop button={<Big icon="sum" label="함수 ▾" />}>{FUNCS.map((f) => <MenuItem key={f} label={f} onClick={() => setEdit({ r: sel.ar, c: sel.ac, draft: `=${f}(`, mode: 'edit' })} />)}</Drop></Group>
    </>,
    view: <>
      <Group label="표시"><Stack><label className="rb-chk"><input type="checkbox" checked={sh.grid !== false} onChange={(e) => setSheet((s) => Object.assign({}, s, { grid: e.target.checked }))} /> 눈금선</label></Stack></Group>
      <Group label="확대/축소"><Big icon="find" label="100%" onClick={() => setZoom(100)} /><Stack><Small label="75%" onClick={() => setZoom(75)} /><Small label="125%" onClick={() => setZoom(125)} /></Stack></Group>
    </>,
    auto: <>
      <Group label="도우미"><Big icon="spark" label="AI 도우미" onClick={() => { if (!aiOn) toggleAi(); }} /></Group>
      <Group label="자동 작성"><Big icon="auto" label="설명으로 시간표 만들기" onClick={() => setDlg('ai')} /></Group>
    </>,
  };
  const tabs = [{ id: 'file', label: '파일' }, { id: 'home', label: '홈' }, { id: 'insert', label: '삽입' }, { id: 'view', label: '보기' }, { id: 'auto', label: 'AI' }];

  /* ----- 렌더 ----- */
  const sx = colX[G.c0], sy = rowY[G.r0], sw = colX[G.c1 + 1] - colX[G.c0], shh = rowY[G.r1 + 1] - rowY[G.r0];
  const am = mergeAt(sh, sel.ar, sel.ac); const acx = colX[sel.ac], acy = rowY[sel.ar], acw = am ? colX[am.c + am.cs] - colX[am.c] : cw(sel.ac), ach = am ? rowY[am.r + am.rs] - rowY[am.r] : rh(sel.ar);
  const fr = fillRange(fillTo);
  const eRect = edit ? (() => { const m = mergeAt(sh, edit.r, edit.c); return { left: colX[edit.c], top: rowY[edit.r], minWidth: m ? colX[m.c + m.cs] - colX[m.c] : cw(edit.c), minHeight: m ? rowY[m.r + m.rs] - rowY[m.r] : rh(edit.r) }; })() : null;
  const es = edit ? ((sh.cells[K(edit.r, edit.c)] || {}).s || {}) : {};
  const barValue = edit ? edit.draft : cur ? String(cur.v == null ? '' : cur.v) : '';

  return <Frame app="sheet" appName="표" title={title} onTitle={setTitle} saveState={saveState} onBack={onBack}
    titleRight={<AiToggle on={aiOn} onClick={toggleAi} />}
    sideRight={<AiPanel app="sheet" open={aiOn} onClose={toggleAi} getContext={aiContext} apply={aiApply} undo={H.undo} hints={SHEET_HINTS} placeholder="예: B열 점수의 평균을 맨 아래에 넣어 줘" />}
    quick={<><button type="button" className="tq" title="실행 취소 (Ctrl+Z)" disabled={!H.canUndo} onClick={H.undo}><Icon n="undo" size={15} /></button><button type="button" className="tq" title="다시 실행 (Ctrl+Y)" disabled={!H.canRedo} onClick={H.redo}><Icon n="redo" size={15} /></button></>}
    tabs={tabs} tab={tab} onTab={setTab} ribbon={ribbon[tab]}
    status={<><span>{edit ? (edit.mode === 'enter' ? '입력' : '편집') : '준비'}</span><span className="grow" />{stats && <span className="st-sum">{stats.n ? `평균: ${display(stats.sum / stats.n)}   ` : ''}개수: {stats.cnt}{stats.n ? `   합계: ${display(stats.sum)}` : ''}</span>}<Zoom value={zoom} onChange={setZoom} /></>}>
    <div className="xs">
      <div className="xs-bar">
        <input className="xs-name" value={nameDraft !== null ? nameDraft : nameBox} onFocus={(e) => { setNameDraft(nameBox); setTimeout(() => e.target.select(), 0); }} onChange={(e) => setNameDraft(e.target.value)} onBlur={() => setNameDraft(null)} onKeyDown={(e) => { if (e.key === 'Enter') { const [a, b] = nameDraft.split(':').map(parseRef); if (a) { setSel({ ar: a.r, ac: a.c, fr: (b || a).r, fc: (b || a).c }); scrollTo(a.r, a.c); } setNameDraft(null); focusGrid(); } if (e.key === 'Escape') { setNameDraft(null); focusGrid(); } }} aria-label="이름 상자" />
        <span className="xs-fx">fx</span>
        <input ref={barIn} className="xs-formula" value={barValue} aria-label="수식 입력줄"
          onFocus={() => { if (!edit) setEdit({ r: sel.ar, c: sel.ac, draft: barValue, mode: 'edit', bar: true }); else setEdit(Object.assign({}, edit, { bar: true })); }}
          onChange={(e) => setEdit(Object.assign({}, edit || { r: sel.ar, c: sel.ac, mode: 'edit' }, { draft: e.target.value, bar: true }))}
          onKeyDown={(e) => { if (!edit) return; if (e.key === 'Enter') { e.preventDefault(); finishEdit([1, 0]); } else if (e.key === 'Escape') { e.preventDefault(); cancelEdit(); } else if (e.key === 'Tab') { e.preventDefault(); finishEdit([0, 1]); } }} />
      </div>
      <div className="xs-grid" ref={wrap} tabIndex={-1} onFocus={(e) => { if (e.target === wrap.current) focusGrid(); }}
        onCopy={(e) => { if (edit) return; e.preventDefault(); e.clipboardData.setData('text/plain', doCopy(false)); }}
        onCut={(e) => { if (edit) return; e.preventDefault(); e.clipboardData.setData('text/plain', doCopy(true)); }}
        onPaste={(e) => { if (edit) return; e.preventDefault(); doPaste(e.clipboardData.getData('text/plain')); }}>
        <div className="xs-scroll" ref={scroller} onScroll={(e) => setScroll({ top: e.currentTarget.scrollTop, h: e.currentTarget.clientHeight })}>
          <div className="xs-zoom" style={{ zoom: z }}>
            <div className="xs-inner" style={{ width: HW + colX[rw], height: HH + rowY[rows] }}>
              <div className="xs-colh" style={{ height: HH }}>
                <div className="xs-corner" style={{ width: HW, height: HH }} onMouseDown={(e) => { e.preventDefault(); setSel({ ar: 0, ac: 0, fr: rows - 1, fc: rw - 1 }); focusGrid(); }} />
                <div className="xs-colh-in" style={{ width: colX[rw] }}>
                  {Array.from({ length: rw }, (_, c) => <div key={c} className={'xh' + (c >= G.c0 && c <= G.c1 ? ' on' : '') + (G.r0 === 0 && G.r1 >= rows - 1 && c >= G.c0 && c <= G.c1 ? ' all' : '')} style={{ left: colX[c], width: cw(c) }}
                    onMouseDown={(e) => { e.preventDefault(); if (edit) finishEdit(); if (e.shiftKey) setSel((s) => ({ ar: 0, ac: s.ac, fr: rows - 1, fc: c })); else setSel({ ar: 0, ac: c, fr: rows - 1, fc: c }); focusGrid(); }}>{colName(c)}<i className="rz c" onMouseDown={(e) => resize(e, 'c', c)} onDoubleClick={(e) => { e.stopPropagation(); autoFit(c); }} /></div>)}
                </div>
              </div>
              <div className="xs-body">
                <div className="xs-rowh" style={{ width: HW, height: rowY[rows] }}>
                  {Array.from({ length: win[1] - win[0] + 1 }, (_, i) => win[0] + i).map((r) => <div key={r} className={'xh r' + (r >= G.r0 && r <= G.r1 ? ' on' : '')} style={{ top: rowY[r], height: rh(r) }}
                    onMouseDown={(e) => { e.preventDefault(); if (edit) finishEdit(); if (e.shiftKey) setSel((s) => ({ ar: s.ar, ac: 0, fr: r, fc: rw - 1 })); else setSel({ ar: r, ac: 0, fr: r, fc: rw - 1 }); focusGrid(); }}>{r + 1}<i className="rz r" onMouseDown={(e) => resize(e, 'r', r)} /></div>)}
                </div>
                <div className="xs-cells" style={{ width: colX[rw], height: rowY[rows] }} onMouseDown={onDown} onMouseMove={onMove} onDoubleClick={(e) => { const p = cellAt(e); if (p) startEdit(undefined, 'edit'); }}>
                  <Cells sh={sh} calc={calc} colX={colX} rowY={rowY} rw={rw} cw={cw} rh={rh} win={win} grid={sh.grid !== false} />
                  <div className="xs-sel" style={{ left: sx, top: sy, width: sw, height: shh }}>{(G.r0 !== G.r1 || G.c0 !== G.c1) && <div className="xs-selfill" />}</div>
                  <div className="xs-act" style={{ left: acx, top: acy, width: acw, height: ach }} />
                  {!edit && <div className="xs-handle" style={{ left: sx + sw - 4, top: sy + shh - 4 }} onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); drag.current = { fill: true }; }} />}
                  {fr && <div className="xs-fillto" style={{ left: colX[fr.c0], top: rowY[fr.r0], width: colX[fr.c1 + 1] - colX[fr.c0], height: rowY[fr.r1 + 1] - rowY[fr.r0] }} />}
                  {clip.current && clip.current.sheet === sh.id && <div className="xs-ants" style={{ left: colX[clip.current.g.c0], top: rowY[clip.current.g.r0], width: colX[clip.current.g.c1 + 1] - colX[clip.current.g.c0], height: rowY[clip.current.g.r1 + 1] - rowY[clip.current.g.r0] }} />}
                  {(() => { const on = !!(edit && !edit.bar); const R0 = on ? eRect : { left: colX[sel.ac], top: rowY[sel.ar], minWidth: cw(sel.ac), minHeight: rh(sel.ar) }; const draft = on ? edit.draft : '';
                    return <textarea ref={editor} className={'xs-edit' + (on ? '' : ' sink')} value={draft} spellCheck={false} aria-label="셀 입력"
                      style={Object.assign({}, R0, on ? { fontWeight: es.b ? 700 : undefined, fontStyle: es.i ? 'italic' : undefined, fontSize: es.sz ? es.sz * 1.333 + 'px' : undefined, textAlign: es.align || 'left', width: Math.max(R0.minWidth, Math.min(420, 12 + Math.max(...draft.split('\n').map((l) => l.length)) * 9)), height: Math.max(R0.minHeight, draft.split('\n').length * 18 + 6) } : { width: R0.minWidth, height: R0.minHeight })}
                      onCompositionStart={() => { if (!edit) setEdit({ r: sel.ar, c: sel.ac, draft: '', mode: 'enter' }); }}
                      onChange={(e) => { const v = e.target.value; if (!edit) setEdit({ r: sel.ar, c: sel.ac, draft: v, mode: 'enter' }); else setEdit(Object.assign({}, edit, { draft: v, bar: false })); }}
                      onKeyDown={(e) => (edit ? onEditKey(e) : onKey(e))}
                      onBlur={(e) => { if (e.relatedTarget && e.relatedTarget === barIn.current) return; if (drag.current && drag.current.formula) return; }} />; })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="xs-tabs">
        <button type="button" className="xs-addtab" title="새 시트" onClick={() => addSheet()}>+</button>
        {book.sheets.map((s, i) => renaming === i
          ? <input key={s.id} className="xs-tab-in" autoFocus defaultValue={s.name} onBlur={(e) => renameSheet(i, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') renameSheet(i, e.target.value); if (e.key === 'Escape') setRenaming(-1); }} />
          : <button key={s.id} type="button" className={'xs-tab' + (i === ai ? ' on' : '')} onClick={() => setActive(i)} onDoubleClick={() => setRenaming(i)} onContextMenu={(e) => { e.preventDefault(); const name = prompt('시트 이름', s.name); if (name !== null) renameSheet(i, name); }} title="두 번 눌러 이름 바꾸기">{s.name}</button>)}
        {book.sheets.length > 1 && <button type="button" className="xs-deltab" title="현재 시트 삭제" onClick={() => delSheet(ai)}><Icon n="trash" size={13} /></button>}
      </div>
    </div>
    {dlg === 'ai' && <AiTimetable onClose={() => setDlg(null)} onDone={(r) => { addSheet(timetableSheet({ title: r.title || '시간표', sub: [r.banner, r.note].filter(Boolean).join('  '), blocks: r.blocks, name: (r.title || '시간표').slice(0, 31) })); }} />}
  </Frame>;
}

function AiTimetable({ onClose, onDone }) {
  const [text, setText] = useState(''); const [file, setFile] = useState(null); const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!text.trim() && !file) return toast('내용을 입력하거나 파일을 고르세요.', 'err');
    setBusy(true);
    try { const extra = file ? await fileForAi(file) : {}; const r = await AC().ai('timetable', Object.assign({ instruction: text.trim() || '첨부한 시간표를 그대로 옮겨 줘' }, extra.file ? { file: extra.file } : {}, extra.text ? { instruction: (text.trim() + '\n' + extra.text).slice(0, 3000) } : {})); if (!r.blocks || !r.blocks.length) throw new Error('수업을 찾지 못했습니다. 요일·시간을 더 자세히 적어 주세요.'); onDone(r); onClose(); }
    catch (e) { toast(e.message || String(e), 'err'); } finally { setBusy(false); }
  };
  return <Dialog title="설명으로 시간표 만들기" onClose={onClose} width={520} buttons={<><Btn onClick={onClose}>취소</Btn><Btn primary busy={busy} onClick={run}>만들기</Btn></>}>
    <Field label="수업 설명"><textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'예)\n월 19:00~21:00 화학 세페이드 2F\n수 17:00~19:00 물리학\n토 14:00~16:00 기하대수'} /></Field>
    <Field label="참고 파일 (사진 · PDF · 엑셀, 선택)"><input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,.xlsx,.csv,.txt" onChange={(e) => setFile(e.target.files[0] || null)} /></Field>
    <small className="muted">결과는 새 시트로 추가됩니다. 사용량은 학원별 하루 한도에 포함됩니다.</small>
  </Dialog>;
}

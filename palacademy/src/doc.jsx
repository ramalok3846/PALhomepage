// 문서 편집기 (워드처럼): A4 쪽 위에서 바로 고치기 · 리본 · 시험지/학습지/답지/풀이 보기 · 쪽 나눔 · 수식 · 워드/PDF 내려받기
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AC, CIRC, clone, esc, fileForAi, fmt, html2plain, insertEq, insertText, plain2html, renderEq, uid, useAutosave, useUndo } from './lib.js';
import { Big, Btn, Dialog, Drop, EqDialog, Editable, Field, Frame, Group, Icon, MenuItem, Rich, Row, Small, Stack, SYMBOLS, Zoom, toast } from './ui.jsx';
import { deckFromOutline } from './slides.jsx';
import { AiPanel, AiToggle, aiPanelDefault, rememberAiPanel } from './assist.jsx';
import { EnBankDialog } from './enbank.jsx';
import { EduBookDialog } from './edubook.jsx';
import { AllBankDialog } from './allbank.jsx';
import { BankDialog, Fig, figToPngs, gradeLabel, pickFromBank, shrinkFig } from './bank.jsx';

export const TYPES = ['객관식', '단답형', '서술형', '증명', 'OX'];
const VIEWS = [['exam', '시험지'], ['work', '학습지'], ['answers', '답지'], ['sols', '풀이']];
const PW = 794, PH = 1123, PX = 60, PT = 64, PB = 64;
const CH = PH - PT - PB; // 본문 높이
const blankP = (type, section) => ({ id: uid(), section: section || '', type: type || '단답형', stem: '', choices: type === '객관식' ? ['', '', '', '', ''] : [], answer: '', sols: [], note: '', difficulty: 3, unit: '', source: '', points: 0 });
const ansText = (p) => { const a = String(html2plain(p.answer)).trim(); if (p.type === '객관식' && /^\d(\s*,\s*\d)*$/.test(a)) return a.split(',').map((x) => CIRC[Number(x) - 1] || x.trim()).join(', '); return p.answer || (p.type === '증명' ? '증명' : ''); };

/** 저장된 문제지(옛 글 형식 포함) → 편집용 */
export function loadSet(raw) {
  const set = { title: raw.title || '', subject: raw.subject || '', grade: raw.grade || '', cid: raw.cid || '', subtitle: '', notice: '', concept: { title: '', body: '' }, secNotes: {}, total: 0, view: 'exam', cols: 2, fs: 10.5, withAnswers: false, problems: [] };
  let j = []; try { j = JSON.parse(raw.json || '[]'); } catch (e) {}
  if (Array.isArray(j)) set.problems = j; else Object.assign(set, j, { problems: j.problems || [] });
  const html = set.fmt === 'html';
  const H = (s) => (html ? s || '' : plain2html(s || ''));
  set.notice = H(set.notice); set.concept = { title: (set.concept && set.concept.title) || '', body: H(set.concept && set.concept.body) };
  set.problems = set.problems.map((p) => fromPlain(p, html));
  set.fmt = 'html';
  return set;
}
export function fromPlain(p, html) {
  const H = (s) => (html ? s || '' : plain2html(s || ''));
  p = Object.assign({ section: '', type: '단답형', stem: '', choices: [], answer: '', sols: [], note: '', difficulty: 3, unit: '', source: '', points: 0 }, p);
  if ((!p.sols || !p.sols.length) && p.solution) p.sols = [{ title: '풀이', body: p.solution }];
  delete p.solution;
  return Object.assign(p, { id: p.id || uid(), stem: H(p.stem), choices: (p.choices || []).map(H), answer: H(String(p.answer == null ? '' : p.answer)), sols: (p.sols || []).filter((x) => x && (x.body || x.title)).map((x) => ({ title: x.title || '', body: H(x.body) })), note: H(p.note) });
}
const forAi = (p) => ({ section: p.section, type: p.type, stem: html2plain(p.stem), choices: (p.choices || []).map(html2plain), answer: html2plain(p.answer), sols: (p.sols || []).map((s) => ({ title: s.title, body: html2plain(s.body) })), note: html2plain(p.note), difficulty: p.difficulty, unit: p.unit, source: p.source, points: p.points });

/* ---------- 블록 ---------- */
function blocksOf(d) {
  const out = []; const v = d.view; const ps = d.problems;
  out.push({ key: 'head', k: 'head', full: true });
  if (v === 'answers') { out.push({ key: 'anshead', k: 'anshead', full: true }); groups(ps).forEach((g) => { if (g.sec) out.push({ key: 'as:' + g.sec + g.items[0].p.id, k: 'anssec', sec: g.sec }); g.items.forEach(({ p, n }) => out.push({ key: 'a:' + p.id, k: 'ans', p, n })); }); return out; }
  if (v !== 'exam' && (d.concept.title || html2plain(d.concept.body).trim())) out.push({ key: 'concept', k: 'concept', full: true });
  groups(ps).forEach((g) => { if (g.sec) out.push({ key: 's:' + g.sec + g.items[0].p.id, k: 'sec', sec: g.sec, first: g.items[0].p }); g.items.forEach(({ p, n }) => out.push({ key: 'p:' + p.id, k: 'prob', p, n })); });
  if (!ps.length) out.push({ key: 'empty', k: 'empty' });
  if (v === 'exam' && d.withAnswers && ps.length) { out.push({ key: 'brk', k: 'break' }); out.push({ key: 'anshead', k: 'anshead', full: true }); ps.forEach((p, i) => out.push({ key: 'a:' + p.id, k: 'ans', p, n: i + 1 })); }
  return out;
}
function groups(ps) { const out = []; ps.forEach((p, i) => { const sec = p.section || ''; if (!out.length || out[out.length - 1].sec !== sec) out.push({ sec, items: [] }); out[out.length - 1].items.push({ p, n: i + 1 }); }); return out; }
function paginate(blocks, heights, ncol) {
  const pages = []; let pg = null, col = 0, used = 0;
  const newPage = () => { pg = { full: [], cols: Array.from({ length: ncol }, () => []), fullH: 0 }; pages.push(pg); col = 0; used = 0; };
  newPage();
  blocks.forEach((b) => {
    const h = heights[b.key] || 40;
    if (b.k === 'break') { newPage(); return; }
    if (b.full) { if (pg.cols.some((c) => c.length)) newPage(); pg.full.push(b); pg.fullH += h; used = 0; return; }
    const avail = CH - pg.fullH;
    if (used + h > avail && used > 0) { col++; used = 0; if (col >= ncol) newPage(); }
    pg.cols[col].push(b); used += h;
  });
  return pages;
}

/* ---------- 문서 편집기 ---------- */
/* AI 도우미 명령 실행: 번호는 실행 전 문서 기준 */
const PFIELDS = ['section', 'type', 'stem', 'choices', 'answer', 'sols', 'note', 'difficulty', 'unit', 'source', 'points'];
function applyDocOps(x, ops) {
  let n = 0; const ids = x.problems.map((p) => p.id); const idOf = (no) => ids[Math.floor(Number(no)) - 1];
  const at = (id) => x.problems.findIndex((q) => q.id === id);
  const meta = {};
  for (const o of ops) {
    if (o.op === 'add' && Array.isArray(o.problems) && o.problems.length) {
      const ps = o.problems.map((p) => (o.ready ? Object.assign({}, p, { id: uid() }) : fromPlain(p, false)));
      let i = x.problems.length;
      if (o.after !== undefined && o.after !== null && o.after !== '') { const a = Number(o.after); if (a <= 0) i = 0; else { const k = at(idOf(a)); if (k >= 0) i = k + 1; } }
      x.problems.splice(i, 0, ...ps); n += ps.length; meta.first = meta.first || ps[0].id;
    } else if (o.op === 'update' && o.set && typeof o.set === 'object') {
      const k = at(idOf(o.no)); if (k < 0) continue;
      const p = x.problems[k]; const keys = Object.keys(o.set).filter((f) => PFIELDS.includes(f)); if (!keys.length) continue;
      const np = fromPlain(Object.assign(forAi(p), o.set), false);
      keys.forEach((f) => { p[f] = np[f]; }); if (!TYPES.includes(p.type)) p.type = '단답형'; if (p.type !== '객관식') p.choices = []; p.difficulty = Math.min(5, Math.max(1, Number(p.difficulty) || 3)); p.points = Math.max(0, Number(p.points) || 0);
      n++; meta.first = meta.first || p.id;
    } else if (o.op === 'delete' && Array.isArray(o.nos)) {
      const del = o.nos.map(idOf).filter(Boolean); const before = x.problems.length; x.problems = x.problems.filter((q) => !del.includes(q.id)); n += before - x.problems.length;
    } else if (o.op === 'move') {
      const k = at(idOf(o.no)); if (k < 0) continue; const [p] = x.problems.splice(k, 1); const to = Math.min(x.problems.length, Math.max(0, Math.floor(Number(o.to)) - 1)); x.problems.splice(to, 0, p); n++;
    } else if (o.op === 'doc' && o.set && typeof o.set === 'object') {
      const m = o.set;
      if (typeof m.title === 'string' && m.title.trim()) meta.title = m.title.trim().slice(0, 120);
      ['subtitle', 'subject', 'grade'].forEach((f) => { if (typeof m[f] === 'string') x[f] = m[f].slice(0, 120); });
      if (typeof m.notice === 'string') x.notice = plain2html(m.notice);
      if (m.concept && typeof m.concept === 'object') x.concept = { title: String(m.concept.title || '').slice(0, 80), body: plain2html(String(m.concept.body || '')) };
      n++;
    } else if (o.op === 'view' && VIEWS.some((v) => v[0] === o.view)) { x.view = o.view; n++; }
  }
  return { x, n, meta };
}
const DOC_HINTS = ['문제은행에서 중2 일차함수 문제 5개 넣어 줘', '모든 문항에 풀이를 달아 줘', '1번을 더 어렵게 바꿔 줘', '배점을 합계 100점이 되게 나눠 줘'];

const subjOpts = (cur) => { const l = (window.AC && window.AC.subjects ? window.AC.subjects() : ['국어', '수학', '과학', '영어']); return cur && !l.includes(cur) ? l.concat([cur]) : l; };

export function DocEditor({ pid, initial, academy, onBack, onSave, onDelete, openAi, openBank }) {
  const U = useUndo(initial);
  const d = U.value;
  const [title, setTitle] = useState(initial.title || '');
  const [tab, setTab] = useState('home');
  const [selId, setSelId] = useState(null);
  const [zoom, setZoom] = useState(100);
  const [heights, setHeights] = useState({});
  const [, remeasure] = useState(0);
  const [frozen, setFrozen] = useState(false);
  const [dlg, setDlg] = useState(openAi ? 'new' : null);
  const [eq, setEq] = useState(null); // {span}
  const refs = useRef({});
  const [aiOn, setAiOn] = useState(aiPanelDefault); const latest = useRef(null);
  const [bankOn, setBankOn] = useState(!!openBank); const [bankKind, setBankKind] = useState(''); const figIn = useRef(null);
  const [saveState, flush] = useAutosave((v) => onSave(v.title, v.d), useMemo(() => ({ title, d }), [title, d]));
  const set = useCallback((fn, key) => U.set((x) => fn(clone(x)), key), [U.set]);
  latest.current = { d, title, selId };
  const toggleAi = () => setAiOn((v) => { rememberAiPanel(!v); return !v; });
  useEffect(() => { const h = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); toggleAi(); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);
  const aiContext = () => { const L = latest.current, x = L.d; const si = x.problems.findIndex((p) => p.id === L.selId); return { title: L.title, subtitle: x.subtitle, subject: x.subject, grade: x.grade, view: x.view, notice: html2plain(x.notice), concept: { title: x.concept.title, body: html2plain(x.concept.body) }, selected: si >= 0 ? si + 1 : null, problems: x.problems.map((p, i) => Object.assign({ no: i + 1 }, forAi(p), p.fig ? { figure: true } : {})) }; };
  const aiApply = async (ops) => {
    let note = '', g0 = '';
    ops = await Promise.all(ops.map(async (o) => { if (o.op !== 'bank') return o; try { const r = await pickFromBank(o, latest.current.d.grade); if (!r.problems.length) { note = '문제은행에서 조건에 맞는 문제를 찾지 못했습니다.'; return null; } g0 = g0 || gradeLabel(r.level, r.grade); return { op: 'add', after: o.after, ready: true, problems: r.problems }; } catch (e) { note = e.message || String(e); return null; } }));
    const n = aiApplySync(ops.filter(Boolean), g0);
    return note ? { n, note } : n;
  };
  const aiApplySync = (ops, g0) => { const r = applyDocOps(clone(latest.current.d), ops); if (g0 && r.n && !r.x.grade) { r.x.grade = g0; r.x.subject = r.x.subject || '수학'; } if (!r.n) return 0; U.set(r.x); if (r.meta.title) setTitle(r.meta.title); if (r.meta.first) setTimeout(() => { setSelId(r.meta.first); const el = refs.current['p:' + r.meta.first]; if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60); return r.n; };
  const updP = (id, patch, key) => set((x) => { const p = x.problems.find((q) => q.id === id); if (p) Object.assign(p, typeof patch === 'function' ? patch(p) : patch); return x; }, key);
  const sel = d.problems.find((p) => p.id === selId) || null;
  const ncol = d.view === 'exam' || d.view === 'answers' ? (d.view === 'exam' ? d.cols || 2 : 2) : 1;
  const blocks = useMemo(() => blocksOf(d), [d]);
  const pages = useMemo(() => paginate(blocks, heights, ncol), [blocks, heights, ncol]);
  const z = zoom / 100;
  useLayoutEffect(() => {
    if (frozen) return;
    const next = {}; let ch = false;
    blocks.forEach((b) => { const el = refs.current[b.key]; if (!el) return; const h = Math.ceil(el.getBoundingClientRect().height / z); next[b.key] = h; if (Math.abs((heights[b.key] || 0) - h) > 1) ch = true; });
    if (ch) setHeights((o) => Object.assign({}, o, next));
  });
  useEffect(() => { const h = (e) => setEq({ span: e.detail, tex: e.detail.getAttribute('data-tex') }); window.addEventListener('ac-eq-edit', h); return () => window.removeEventListener('ac-eq-edit', h); }, []);
  useEffect(() => { const h = (e) => { const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); flush(); } if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y') && !(e.target.closest && e.target.closest('[contenteditable="true"],input,textarea'))) { e.preventDefault(); if (k === 'y' || e.shiftKey) U.redo(); else U.undo(); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, [U.undo, U.redo, flush]);
  useEffect(() => { if (tab === 'item' && !sel) setTab('home'); }, [sel, tab]);

  /* ----- 문항 다루기 ----- */
  const addP = (type) => set((x) => { const at = sel ? x.problems.findIndex((q) => q.id === sel.id) + 1 : x.problems.length; const prev = x.problems[at - 1]; const p = blankP(type, prev ? prev.section : ''); x.problems.splice(at, 0, p); setTimeout(() => { setSelId(p.id); const el = refs.current['p:' + p.id]; const ed = el && el.querySelector('.stem'); if (ed) { ed.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 60); return x; });
  const moveP = (dir) => sel && set((x) => { const i = x.problems.findIndex((q) => q.id === sel.id), j = i + dir; if (j < 0 || j >= x.problems.length) return x; [x.problems[i], x.problems[j]] = [x.problems[j], x.problems[i]]; return x; });
  const dupP = () => sel && set((x) => { const i = x.problems.findIndex((q) => q.id === sel.id); const c = Object.assign(clone(x.problems[i]), { id: uid() }); x.problems.splice(i + 1, 0, c); return x; });
  const delP = () => sel && set((x) => { x.problems = x.problems.filter((q) => q.id !== sel.id); return x; });
  const insertBank = (list, info) => { if (!list.length) return; set((x) => { const at = sel ? x.problems.findIndex((q) => q.id === sel.id) + 1 : x.problems.length; const ps = list.map((p) => Object.assign({}, p, { id: uid(), section: sel ? sel.section : (x.problems[at - 1] || {}).section || '' })); x.problems.splice(at, 0, ...ps); if (!x.grade && info) x.grade = gradeLabel(info.level, info.grade); if (!x.subject) x.subject = (info && info.subject) || '수학'; return x; }); setBankOn(false); };
  const setFig = (file) => { if (!file || !sel) return; shrinkFig(file).then((url) => updP(sel.id, { fig: url })).catch((e) => toast(e.message || String(e), 'err')); };
  const addProblems = (list, replace) => set((x) => { const ps = list.map((p) => fromPlain(p, false)); if (replace && replace.length) { const i = x.problems.findIndex((q) => q.id === replace[0]); const old = x.problems.filter((q) => replace.includes(q.id)); if (old.length === ps.length) ps.forEach((p, k) => { if (old[k].fig) p.fig = old[k].fig; if (old[k].bank) p.bank = old[k].bank; }); x.problems = x.problems.filter((q) => !replace.includes(q.id)); x.problems.splice(Math.max(0, i), 0, ...ps); } else x.problems = x.problems.concat(ps); return x; });
  const applyMeta = (r) => set((x) => { if (r.subtitle && !x.subtitle) x.subtitle = r.subtitle; if (r.concept && r.concept.body && !html2plain(x.concept.body).trim()) x.concept = { title: r.concept.title || '', body: plain2html(r.concept.body) }; return x; });

  /* ----- 내보내기 ----- */
  const meta = () => Object.assign({}, d, { title, fmt: 'html' });
  const docx = async () => { const figs = {}; for (const p of d.problems) if (p.fig) { try { figs[p.id] = await figToPngs(p.fig); } catch (e) { /* 그림만 빠져요 */ } } AC().download(`${title || '문제지'}_${VIEWS.find((v) => v[0] === d.view)[1]}.docx`, AC().office.docx(meta(), d.view, { academy, withAnswers: d.withAnswers, figs })); };
  const print = async () => {
    const pagesEl = document.querySelector('.wd-pages'); if (!pagesEl) return;
    let html = pagesEl.innerHTML.replace(/contenteditable="(true|false)"/g, '').replace(/data-ph="[^"]*"/g, '');
    const saved = AC().docDesigns ? await AC().docDesigns().catch(() => []) : [];
    const design = saved.length ? await AC().pickDocDesign(saved) : null;
    if (design === undefined) return; // 취소
    const extraCss = design ? AC().docDesignCss(design) : '';
    if (design) html = AC().applyDocFooter(html, design);
    const w = window.open('', '_blank'); if (!w) return toast('팝업 차단을 해제해 주세요.', 'err');
    const css = Array.from(document.querySelectorAll('link[rel=stylesheet]')).map((l) => `<link rel="stylesheet" href="${l.href}">`).join('');
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title>${css}<style>@page{size:A4;margin:0}html,body{margin:0;background:#fff}.wd-pages{display:block;padding:0;gap:0}.pg{box-shadow:none!important;margin:0!important;break-after:page}.pg:last-child{break-after:auto}.blk.sel{outline:none!important}.ed:empty:before{content:none!important}${extraCss}</style></head><body class="wd-print" style="--fs:${d.fs}pt"><div class="wd-pages">${html}</div><script>function ready(sel){return Array.from(document.querySelectorAll(sel)).map(function(e){return e.sheet||e.complete?Promise.resolve():new Promise(function(res){e.addEventListener('load',res);e.addEventListener('error',res)})})}function go(){Promise.race([Promise.all(ready('link[rel=stylesheet]').concat(ready('img'))),new Promise(function(res){setTimeout(res,4000)})]).then(function(){print()})}if(document.readyState==='complete')go();else window.addEventListener('load',go)<\/script></body></html>`);
    w.document.close();
  };
  // 문제지를 워드 문서로 저장하고 워드 편집기에서 바로 열어요 (문제은행 · AI 도우미 · 서식 편집)
  const toWord = async () => {
    try {
      const figs = {}; for (const p of d.problems) if (p.fig) { try { figs[p.id] = await figToPngs(p.fig); } catch (e) { /* 그림만 빠져요 */ } }
      const blob = AC().office.docx(meta(), d.view, { academy, withAnswers: d.withAnswers, figs, noSep: true });
      const file = new File([blob], `${title || '문제지'}_${VIEWS.find((v) => v[0] === d.view)[1]}.docx`, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
      const ids = await AC().fileStore.upload([file], await AC().fileStore.ensureFolder('문제지'));
      if (ids && ids[0]) { toast('문제지 목록에 저장하고 워드 편집기로 열어요', 'ok'); AC().go('#/word/' + ids[0] + '?from=sets'); }
    } catch (e) { toast('워드로 열지 못했어요: ' + (e.message || e), 'err'); }
  };
  const toPpt = async () => {
    await flush();
    const slides = [];
    if (html2plain(d.concept.body).trim()) slides.push({ title: d.concept.title || '개념 정리', bullets: html2plain(d.concept.body).split('\n') });
    const figAt = [];
    d.problems.forEach((p, i) => {
      if (p.fig) figAt.push([slides.length + 1, p.fig]);
      slides.push({ kind: 'problem', title: `${i + 1}번${p.unit ? ' · ' + p.unit : ''}`, bullets: [html2plain(p.stem)].concat(p.type === '객관식' ? (p.choices || []).map(html2plain).filter(Boolean).map((c, k) => CIRC[k] + ' ' + c) : []) });
      (p.sols || []).forEach((so) => slides.push({ title: `${i + 1}번 ${so.title || '풀이'}`, bullets: html2plain(so.body).split('\n') }));
      if (html2plain(p.answer)) slides.push({ title: `${i + 1}번 정답`, bullets: ['답: ' + html2plain(ansText(p))].concat(html2plain(p.note) ? ['', html2plain(p.note)] : []) });
    });
    const deck = deckFromOutline({ title, subtitle: [d.subtitle, d.subject, d.grade].filter(Boolean).join(' · '), academy, slides });
    for (const [si, fig] of figAt) {
      try {
        const [f] = await figToPngs(fig); const sl = deck.slides[si]; if (!f || !sl) continue;
        let b64 = ''; for (let k = 0; k < f.data.length; k += 0x8000) b64 += String.fromCharCode.apply(null, f.data.subarray(k, k + 0x8000));
        const body = sl.els.find((e) => e.role === 'body'); if (body) body.w = 500;
        const k = Math.min(340 / f.w, 380 / f.h, 2.2), w = Math.round(f.w * k), h = Math.round(f.h * k);
        sl.els.push({ id: uid(), t: 'image', x: 570 + Math.round((340 - w) / 2), y: 124, w, h, src: 'data:image/png;base64,' + btoa(b64), st: {} });
      } catch (e) { /* 그림만 빠져요 */ }
    }
    const id = AC().rid(10);
    await AC().db().set(AC().P('decks/' + id), { title, subtitle: d.subtitle || '', json: JSON.stringify(deck), v: 2, updatedAt: Date.now(), from: pid });
    AC().go('#/ppt/' + id);
  };

  /* ----- 블록 그리기 ----- */
  const total = d.total || d.problems.reduce((a, p) => a + (Number(p.points) || 0), 0) || '';
  const choicesEl = (p) => (p.type === '객관식' ? <div className={'ch' + ((p.choices || []).some((c) => html2plain(c).length > 14) ? ' long' : '')}>{(p.choices && p.choices.length ? p.choices : ['', '', '', '', '']).map((c, k) => <span key={k} className="chi"><b>{CIRC[k]}</b><Editable single value={c} placeholder="보기" onChange={(v) => updP(p.id, (q) => { const ch = (q.choices && q.choices.length ? q.choices : ['', '', '', '', '']).slice(); ch[k] = v; return { choices: ch }; }, 'ch' + p.id + k)} /></span>)}</div> : p.type === 'OX' ? <div className="ch"><span>( O / X )</span></div> : null);
  const tags = (p) => [p.unit, p.source].filter(Boolean).map((t, i) => <span key={i} className="tagb">{t}</span>);
  const pts = (p) => (p.points ? <span className="pts">[{p.points}점]</span> : null);
  const ansEl = (p) => (p.type === '객관식' ? <Rich className="ansv" html={ansText(p) || '—'} /> : <Editable single className="ansv" value={p.answer} placeholder="정답" onChange={(v) => updP(p.id, { answer: v }, 'ans' + p.id)} />);
  const head = () => {
    if (d.view === 'exam') return <div className="hd-exam">
      <div className="ttl"><Editable single tag="span" value={esc(title)} placeholder="제목" onChange={(v) => setTitle(html2plain(v))} /></div>
      <div className="sub"><Editable single tag="span" value={esc(d.subtitle)} placeholder="부제 (선택)" onChange={(v) => set((x) => Object.assign(x, { subtitle: html2plain(v) }), 'sub')} /></div>
      <table className="info"><tbody><tr><td>이름:</td><td>반:</td><td>점수: &nbsp;&nbsp;&nbsp; / {total}</td>{d.code && <td>코드: {d.code}</td>}</tr></tbody></table>
      <Editable className="notice" value={d.notice} placeholder="안내문 (선택)" onChange={(v) => set((x) => Object.assign(x, { notice: v }), 'notice')} />
      <hr />
    </div>;
    return <div className="hd-work">
      <div className="top">{[academy, d.subject, d.code ? '코드 ' + d.code : ''].filter(Boolean).join(' · ')}</div>
      <div className="ttl"><span><Editable single tag="span" value={esc(title)} placeholder="제목" onChange={(v) => setTitle(html2plain(v))} />{d.view === 'answers' ? ' — 정답' : d.view === 'sols' && !/풀이|해설/.test(title) ? ' — 풀이' : ''}</span>{d.view !== 'answers' && <span className="nm">이름: ____________</span>}</div>
      <div className="sub"><Editable single tag="span" value={esc(d.subtitle)} placeholder="부제 (선택)" onChange={(v) => set((x) => Object.assign(x, { subtitle: html2plain(v) }), 'sub')} /></div>
    </div>;
  };
  const block = (b) => {
    const p = b.p;
    const selCls = p && p.id === selId ? ' sel' : '';
    const wrap = (inner, extra) => <div key={b.key} className={'blk ' + b.k + selCls + (extra || '')} ref={(el) => { if (el) refs.current[b.key] = el; else delete refs.current[b.key]; }} onMouseDown={p ? () => setSelId(p.id) : undefined}>{inner}</div>;
    if (b.k === 'head') return wrap(head());
    if (b.k === 'empty') return wrap(<div className="empty-doc">문항이 없습니다. [삽입] 탭에서 문항을 추가하거나 [자동 작성]으로 만드세요.</div>);
    if (b.k === 'concept') return wrap(<div className="concept"><Editable single tag="b" value={esc(d.concept.title)} placeholder="개념" onChange={(v) => set((x) => { x.concept.title = html2plain(v); return x; }, 'ct')} /> <Editable value={d.concept.body} placeholder="개념 내용" onChange={(v) => set((x) => { x.concept.body = v; return x; }, 'cb')} /></div>);
    if (b.k === 'sec') return wrap(<div className="sech"><Editable single tag="b" value={esc(b.sec)} onChange={(v) => { const nv = html2plain(v).trim(); set((x) => { x.problems.forEach((q) => { if (q.section === b.sec) q.section = nv; }); if (x.secNotes && x.secNotes[b.sec]) { x.secNotes[nv] = x.secNotes[b.sec]; delete x.secNotes[b.sec]; } return x; }, 'sec'); }} />{d.view === 'exam' && <Editable single className="secnote" value={esc((d.secNotes || {})[b.sec] || '')} placeholder="단원 설명 (선택)" onChange={(v) => set((x) => { x.secNotes = Object.assign({}, x.secNotes, { [b.sec]: html2plain(v) }); return x; }, 'sn')} />}</div>);
    if (b.k === 'anshead') return wrap(<div className="anshead"><b>정답</b>{d.problems.some((q) => q.type === '증명') && <small>증명 문제는 '증명'으로 표시했습니다.</small>}</div>);
    if (b.k === 'anssec') return wrap(<b>{b.sec}</b>);
    if (b.k === 'ans') return wrap(<div className="ansrow"><b>{b.n}.</b>{ansEl(p)}</div>);
    if (b.k === 'prob') {
      const stem = <Editable className="stem" value={p.stem} placeholder="문제를 입력하세요" onChange={(v) => updP(p.id, { stem: v }, 'stem' + p.id)} />;
      if (d.view === 'exam') return wrap(<><div className="q"><span className="no">{b.n}.</span><div className="bd"><div className="stemrow">{stem}{pts(p)}</div>{p.fig && <Fig src={p.fig} />}{choicesEl(p)}</div></div><div className={'space ' + (p.type === '서술형' || p.type === '증명' ? 'big' : '')} /></>);
      if (d.view === 'work') return wrap(<><div className="box"><span className="no">{b.n}.</span><div className="stemrow">{stem}{pts(p)}</div>{p.fig && <Fig src={p.fig} />}{tags(p)}{choicesEl(p)}</div><div className="write" /></>);
      return wrap(<>
        <div className="box"><span className="no">{b.n}.</span><div className="stemrow">{stem}{pts(p)}</div>{p.fig && <Fig src={p.fig} />}{tags(p)}{choicesEl(p)}</div>
        {p.type !== '증명' && <div className="answer"><b>답: </b>{ansEl(p)}</div>}
        {(p.sols || []).length > 0 && <div className={'sols' + (p.sols.length === 1 ? ' one' : '')}>{p.sols.slice(0, 2).map((s, k) => <div key={k} className="sol"><Editable single tag="h4" value={esc(s.title)} placeholder="풀이" onChange={(v) => updP(p.id, (q) => { const so = clone(q.sols); so[k].title = html2plain(v); return { sols: so }; }, 'st' + p.id + k)} /><Editable className="b" value={s.body} placeholder="풀이 과정" onChange={(v) => updP(p.id, (q) => { const so = clone(q.sols); so[k].body = v; return { sols: so }; }, 'sb' + p.id + k)} /></div>)}</div>}
        {(html2plain(p.note) || p.showNote) && <div className="note"><b>{p.sols && p.sols.length > 1 ? '비교' : '포인트'}</b><Editable value={p.note} placeholder="비교 · 포인트" onChange={(v) => updP(p.id, { note: v }, 'note' + p.id)} /></div>}
      </>);
    }
    return null;
  };

  /* ----- 리본 ----- */
  const fmtBtns = <><Small text="가" title="굵게 (Ctrl+B)" onClick={() => fmt('bold')} /><Small text="가" title="기울임꼴 (Ctrl+I)" onClick={() => fmt('italic')} /><Small text="가" title="밑줄 (Ctrl+U)" onClick={() => fmt('underline')} /><Small text="x²" title="위 첨자" onClick={() => fmt('superscript')} /><Small text="x₂" title="아래 첨자" onClick={() => fmt('subscript')} /><Small icon="clear" title="서식 지우기" onClick={() => fmt('removeFormat')} /></>;
  const symDrop = <Drop button={<Big icon="omega" label="기호 ▾" />}><div className="sym-grid">{SYMBOLS.map((s) => <button key={s} type="button" onClick={() => insertText(s)}>{s}</button>)}</div></Drop>;
  const newDrop = (big) => <Drop button={big ? <Big icon="plus" label="새 문항 ▾" /> : <Small icon="plus" label="새 문항 ▾" />}>{TYPES.map((t) => <MenuItem key={t} label={t} onClick={() => addP(t)} />)}</Drop>;
  const secs = [...new Set(d.problems.map((p) => p.section).filter(Boolean))];
  const ribbon = {
    file: <>
      <Group label="내려받기"><Big icon="word" label="워드 (.docx)" onClick={docx} /><Big icon="print" label="인쇄 · PDF" onClick={print} /><Stack><Small icon="word" label="워드 편집기로 열기" onClick={toWord} /><Small icon="ppt" label="발표 자료로 만들기" onClick={toPpt} /><Small icon="download" label="JSON" onClick={() => AC().download(`${title || '문제지'}.json`, JSON.stringify({ title, subject: d.subject, grade: d.grade, problems: d.problems.map(forAi) }, null, 2), 'application/json')} /></Stack></Group>
      <Group label="문서 정보"><div className="rb-col"><Row><label className="rb-lab">과목</label><select className="rb-sel" value={d.subject} onChange={(e) => set((x) => Object.assign(x, { subject: e.target.value }))}><option value="">-</option>{subjOpts(d.subject).map((s) => <option key={s}>{s}</option>)}</select><label className="rb-lab">학년</label><input className="rb-in sm" value={d.grade} onChange={(e) => set((x) => Object.assign(x, { grade: e.target.value }), 'grade')} /></Row><Row><label className="rb-lab">반</label><select className="rb-sel wide" value={d.cid} onChange={(e) => set((x) => Object.assign(x, { cid: e.target.value }))}><option value="">지정 안 함</option>{AC().classList().map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Row></div></Group>
      <Group label="문서"><Big icon="trash" label="삭제" onClick={onDelete} /></Group>
    </>,
    home: <>
      <Group label="실행 취소"><Stack><Small icon="undo" label="실행 취소" disabled={!U.canUndo} onClick={U.undo} /><Small icon="redo" label="다시 실행" disabled={!U.canRedo} onClick={U.redo} /></Stack></Group>
      <Group label="글꼴"><div className="rb-col"><Row><select className="rb-sel" value={d.fs} onChange={(e) => set((x) => Object.assign(x, { fs: Number(e.target.value) }))} aria-label="본문 글자 크기">{[9, 9.5, 10, 10.5, 11, 12, 13].map((n) => <option key={n} value={n}>{n}pt</option>)}</select></Row><Row>{fmtBtns}</Row></div></Group>
      <Group label="삽입">{symDrop}<Big icon="eq" label="수식" onClick={() => setEq({ insert: true })} /></Group>
      <Group label="문항">{newDrop(true)}<Big icon="bank" label="문제은행" onClick={() => setBankOn(true)} /><Stack><Small icon="up" label="위로" disabled={!sel} onClick={() => moveP(-1)} /><Small icon="down" label="아래로" disabled={!sel} onClick={() => moveP(1)} /><Small icon="trash" label="삭제" disabled={!sel} onClick={delP} /></Stack></Group>
      <Group label="보기">{VIEWS.map(([k, l]) => <Big key={k} icon={k === 'answers' ? 'notes' : k === 'sols' ? 'box' : k === 'work' ? 'cols1' : 'cols2'} label={l} active={d.view === k} onClick={() => set((x) => Object.assign(x, { view: k }))} />)}</Group>
    </>,
    insert: <>
      <Group label="문제은행"><Big icon="bank" label="문제은행" onClick={() => setBankOn(true)} /></Group>
      <Group label="문항">{TYPES.map((t) => <Big key={t} icon="box" label={t} onClick={() => addP(t)} />)}</Group>
      <Group label="구성"><Stack>
        <Small icon="heading" label="대단원 제목" onClick={() => { const name = prompt('대단원 이름 (선택한 문항부터 적용)', sel ? sel.section : ''); if (name === null) return; set((x) => { const i = sel ? x.problems.findIndex((q) => q.id === sel.id) : 0; const old = x.problems[i] ? x.problems[i].section : ''; for (let k = i; k < x.problems.length && (k === i || x.problems[k].section === old); k++) x.problems[k].section = name.trim(); return x; }); }} />
        <Small icon="box" label="개념 상자" onClick={() => set((x) => { if (!x.concept.title && !html2plain(x.concept.body)) x.concept = { title: '개념', body: '' }; if (x.view === 'exam') x.view = 'work'; return x; })} />
        <Small icon="notes" label="안내문" onClick={() => set((x) => { if (!html2plain(x.notice)) x.notice = '모든 문제는 풀이 과정을 쓰세요.'; x.view = 'exam'; return x; })} />
      </Stack></Group>
      <Group label="기호">{symDrop}<Big icon="eq" label="수식" onClick={() => setEq({ insert: true })} /></Group>
    </>,
    layout: <>
      <Group label="문서 종류">{VIEWS.map(([k, l]) => <Big key={k} icon={k === 'answers' ? 'notes' : k === 'sols' ? 'box' : k === 'work' ? 'cols1' : 'cols2'} label={l} active={d.view === k} onClick={() => set((x) => Object.assign(x, { view: k }))} />)}</Group>
      <Group label="단 (시험지)"><Big icon="cols1" label="1단" active={d.view === 'exam' && d.cols === 1} onClick={() => set((x) => Object.assign(x, { cols: 1, view: 'exam' }))} /><Big icon="cols2" label="2단" active={d.view === 'exam' && d.cols !== 1} onClick={() => set((x) => Object.assign(x, { cols: 2, view: 'exam' }))} /></Group>
      <Group label="정답"><Stack><label className="rb-chk"><input type="checkbox" checked={!!d.withAnswers} onChange={(e) => set((x) => Object.assign(x, { withAnswers: e.target.checked }))} /> 시험지 끝에 정답 쪽</label><Row><label className="rb-lab">총점</label><input className="rb-in sm" type="number" min="0" value={d.total || ''} placeholder={String(d.problems.reduce((a, p) => a + (Number(p.points) || 0), 0))} onChange={(e) => set((x) => Object.assign(x, { total: Number(e.target.value) || 0 }), 'total')} /></Row><Small label="배점 한 번에" onClick={() => { const v = prompt('총점 (문항 수로 나눠 배점)', '100'); const t = Number(v); if (!t) return; set((x) => { const n = x.problems.length; if (!n) return x; const base = Math.floor(t / n), rest = t - base * n; x.problems.forEach((q, i) => { q.points = base + (i >= n - rest ? 1 : 0); }); return x; }); }} /></Stack></Group>
    </>,
    auto: <>
      <Group label="도우미"><Big icon="spark" label="AI 도우미" onClick={() => { if (!aiOn) toggleAi(); }} /><Big icon="bank" label="문제은행" onClick={() => setBankOn(true)} /></Group>
      <Group label="문항 만들기"><Big icon="auto" label="새 문항 생성" onClick={() => setDlg('new')} /><Big icon="open" label="파일에서 가져오기" onClick={() => setDlg('file')} /><Big icon="copy" label="비슷한 문항" disabled={!sel} onClick={() => setDlg('similar')} /></Group>
      <Group label="고치기"><Big icon="clear" label={sel ? '선택 문항 고치기' : '전체 고치기'} onClick={() => setDlg('edit')} /></Group>
    </>,
    item: sel && <>
      <Group label="유형"><div className="rb-col"><Row><select className="rb-sel wide" value={sel.type} onChange={(e) => updP(sel.id, (q) => ({ type: e.target.value, choices: e.target.value === '객관식' && !(q.choices && q.choices.length) ? ['', '', '', '', ''] : q.choices }))}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Row><Row><label className="rb-lab">난이도</label><select className="rb-sel" value={sel.difficulty || 3} onChange={(e) => updP(sel.id, { difficulty: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></Row></div></Group>
      <Group label="정답 · 배점"><div className="rb-col"><Row><label className="rb-lab">정답</label><input className="rb-in" value={html2plain(sel.answer)} placeholder={sel.type === '객관식' ? '번호' : ''} onChange={(e) => updP(sel.id, { answer: esc(e.target.value) }, 'ansI' + sel.id)} /></Row><Row><label className="rb-lab">배점</label><input className="rb-in sm" type="number" min="0" value={sel.points || ''} onChange={(e) => updP(sel.id, { points: Math.max(0, Number(e.target.value) || 0) }, 'pt' + sel.id)} /></Row></div></Group>
      <Group label="분류"><div className="rb-col"><Row><label className="rb-lab">대단원</label><input className="rb-in" list="dl-secs" value={sel.section} onChange={(e) => updP(sel.id, { section: e.target.value }, 'sec' + sel.id)} /><datalist id="dl-secs">{secs.map((s) => <option key={s} value={s} />)}</datalist></Row><Row><label className="rb-lab">단원</label><input className="rb-in" value={sel.unit} onChange={(e) => updP(sel.id, { unit: e.target.value }, 'unit' + sel.id)} /><label className="rb-lab">출처</label><input className="rb-in" value={sel.source} onChange={(e) => updP(sel.id, { source: e.target.value }, 'src' + sel.id)} /></Row></div></Group>
      <Group label="풀이"><Stack><Small icon="plus" label="풀이 추가" disabled={(sel.sols || []).length >= 3} onClick={() => { updP(sel.id, (q) => ({ sols: (q.sols || []).concat([{ title: (q.sols || []).length ? '다른 풀이' : '풀이', body: '' }]) })); set((x) => Object.assign(x, { view: 'sols' })); }} /><Small icon="trash" label="풀이 삭제" disabled={!(sel.sols || []).length} onClick={() => updP(sel.id, (q) => ({ sols: q.sols.slice(0, -1) }))} /><Small icon="notes" label="비교 · 포인트" onClick={() => { updP(sel.id, (q) => ({ showNote: !q.showNote, note: q.showNote ? '' : q.note })); set((x) => Object.assign(x, { view: 'sols' })); }} /></Stack></Group>
      <Group label="그림"><Big icon="image" label={sel && sel.fig ? '그림 바꾸기' : '그림 넣기'} onClick={() => figIn.current && figIn.current.click()} /><Stack><Small icon="trash" label="그림 빼기" disabled={!sel || !sel.fig} onClick={() => updP(sel.id, { fig: '' })} /></Stack><input ref={figIn} type="file" hidden accept="image/*" onChange={(e) => { setFig(e.target.files[0]); e.target.value = ''; }} /></Group>
      <Group label="문항"><Stack><Small icon="up" label="위로" onClick={() => moveP(-1)} /><Small icon="down" label="아래로" onClick={() => moveP(1)} /><Small icon="copy" label="복제" onClick={dupP} /></Stack><Big icon="trash" label="삭제" onClick={delP} /></Group>
    </>,
  };
  const tabs = [{ id: 'file', label: '파일' }, { id: 'home', label: '홈' }, { id: 'insert', label: '삽입' }, { id: 'layout', label: '레이아웃' }, { id: 'auto', label: 'AI' }].concat(sel ? [{ id: 'item', label: '문항', ctx: true }] : []);
  const totalPts = d.problems.reduce((a, p) => a + (Number(p.points) || 0), 0);

  return <Frame app="doc" appName="문서" title={title} onTitle={setTitle} saveState={saveState} onBack={onBack}
    titleRight={<AiToggle on={aiOn} onClick={toggleAi} />}
    sideRight={<AiPanel app="doc" open={aiOn} onClose={toggleAi} getContext={aiContext} apply={aiApply} undo={U.undo} hints={DOC_HINTS} placeholder="예: 3번과 비슷한 문제 2개를 뒤에 넣어 줘" />}
    quick={<><button type="button" className="tq" title="저장 (Ctrl+S)" onClick={flush}><Icon n="save" size={15} /></button><button type="button" className="tq" title="실행 취소" disabled={!U.canUndo} onClick={U.undo}><Icon n="undo" size={15} /></button><button type="button" className="tq" title="다시 실행" disabled={!U.canRedo} onClick={U.redo}><Icon n="redo" size={15} /></button></>}
    tabs={tabs} tab={tab} onTab={setTab} ribbon={ribbon[tab]}
    status={<><span>{pages.length}쪽</span><span>문항 {d.problems.length}개</span><span>배점 합계 {totalPts}점</span><span>{VIEWS.find((v) => v[0] === d.view)[1]}</span><span className="grow" /><Zoom value={zoom} onChange={setZoom} /></>}>
    <div className="wd-scroll" onMouseDown={(e) => { if (e.target === e.currentTarget || e.target.classList.contains('wd-pages')) setSelId(null); }}>
      <div className="wd-zoom" style={{ zoom: z }}>
        <div className="wd-pages" style={{ '--fs': d.fs + 'pt' }} onFocusCapture={() => setFrozen(true)} onBlurCapture={() => setTimeout(() => setFrozen(false), 0)} onLoadCapture={() => remeasure((t) => t + 1)}>
          {pages.map((pg, i) => <div key={i} className={'pg v-' + d.view} style={{ width: PW, height: PH, padding: `${PT}px ${PX}px ${PB}px` }}>
            <div className="pg-hd">{i > 0 && <><span>{[academy, title].filter(Boolean).join(' ')}</span><span>{d.subtitle}</span></>}</div>
            {pg.full.map(block)}
            {pg.cols.some((c) => c.length) && <div className={'pg-cols n' + ncol}>{pg.cols.map((c, k) => <div key={k} className="pg-col">{c.map(block)}</div>)}</div>}
            <div className="pg-ft">- {i + 1} -</div>
          </div>)}
        </div>
      </div>
    </div>
    {eq && <EqDialog initial={eq.tex || ''} onClose={() => setEq(null)} onOk={(tex) => { if (eq.span) { eq.span.setAttribute('data-tex', tex); renderEq(eq.span, tex); const ed = eq.span.closest('[contenteditable="true"]'); if (ed) ed.dispatchEvent(new Event('input', { bubbles: true })); } else if (!insertEq(tex)) toast('수식을 넣을 위치를 먼저 클릭하세요.', 'err'); }} />}
    {bankOn && bankKind === 'all' ? <AllBankDialog have={d.problems.map((p) => p.bank).filter(Boolean)} kind="all" onKind={setBankKind} onClose={() => setBankOn(false)} onInsert={insertBank} />
      : bankOn && bankKind === 'eb' ? <EduBookDialog have={d.problems.map((p) => p.bank).filter(Boolean)} kind="eb" onKind={setBankKind} onClose={() => setBankOn(false)} onInsert={insertBank} />
      : bankOn && (bankKind || (d.subject === '영어' ? 'en' : 'math')) === 'en'
      ? <EnBankDialog have={d.problems.map((p) => p.bank).filter(Boolean)} kind="en" onKind={setBankKind} onClose={() => setBankOn(false)} onInsert={insertBank} />
      : bankOn && <BankDialog grade={d.grade || ''} have={d.problems.map((p) => p.bank).filter(Boolean)} kind="math" onKind={setBankKind} onClose={() => setBankOn(false)} onInsert={insertBank} />}
    {dlg && <AiDoc kind={dlg} d={d} sel={sel} onClose={() => setDlg(null)} onResult={(r, mode) => { if (mode === 'edit') { addProblems(r.problems, sel ? [sel.id] : d.problems.map((p) => p.id)); } else { applyMeta(r); addProblems(r.problems); } if (r.title && /^새 문서|^새 문제지|^제목 없음/.test(title)) setTitle(r.title); }} />}
  </Frame>;
}

/* ---------- 자동 작성 대화상자 ---------- */
function AiDoc({ kind, d, sel, onClose, onResult }) {
  const [f, setF] = useState({ grade: d.grade || '', subject: d.subject || AC().subjects()[0] || '수학', unit: '', difficulty: '3 보통', types: '객관식+단답형', style: d.view === 'sols' ? '풀이 (교과 풀이와 다른 풀이 비교)' : d.view === 'work' ? '학습지 (개념 정리 + 문제)' : '시험지 (대단원 묶음)', count: 10, instruction: '', n: 1 });
  const [file, setFile] = useState(null); const [busy, setBusy] = useState(false);
  const up = (k) => (e) => setF(Object.assign({}, f, { [k]: e.target.value }));
  const T = { new: '새 문항 생성', file: '파일에서 가져오기', similar: '비슷한 문항 만들기', edit: sel ? '선택 문항 고치기' : '전체 문항 고치기' }[kind];
  const run = async () => {
    setBusy(true);
    try {
      let r;
      if (kind === 'new') { if (!f.unit.trim()) throw new Error('단원·범위를 입력하세요.'); r = await AC().ai('problems', { opts: { mode: 'new', grade: f.grade, subject: f.subject, unit: f.unit, difficulty: f.difficulty, types: f.types, style: f.style, count: Math.min(30, Number(f.count) || 10), instruction: f.instruction } }); }
      else if (kind === 'file') {
        if (!file) throw new Error('파일을 고르세요.'); const x = await fileForAi(file);
        if (f.n === 'plain') { if (!x.text) throw new Error('PDF·사진은 자동 작성으로만 읽을 수 있습니다.'); const ps = AC().office.splitProblems(x.text); if (!ps.length) throw new Error('문제 번호(1. 2. …)를 찾지 못했습니다.'); onResult({ problems: ps }, 'add'); onClose(); return; }
        r = await AC().ai('problems', Object.assign({ opts: { mode: 'extract', subject: d.subject, grade: d.grade, instruction: f.instruction } }, x.file ? { file: x.file } : { text: x.text.slice(0, 60000) }));
      }
      else if (kind === 'similar') { if (!sel) throw new Error('문항을 먼저 선택하세요.'); r = await AC().ai('problems', { opts: { mode: 'similar', count: Number(f.n) || 1, subject: d.subject, grade: d.grade, instruction: f.instruction }, text: JSON.stringify([forAi(sel)]) }); }
      else { if (!f.instruction.trim()) throw new Error('어떻게 고칠지 입력하세요.'); const src = sel ? [sel] : d.problems; if (!src.length) throw new Error('고칠 문항이 없습니다.'); if (src.length > 30) throw new Error('한 번에 30문항까지 고칠 수 있습니다.'); r = await AC().ai('edit', { problems: src.map(forAi), instruction: f.instruction.trim() }); }
      if (!r.problems || !r.problems.length) throw new Error('결과가 비어 있습니다. 내용을 바꿔 다시 시도하세요.');
      onResult(r, kind === 'edit' ? 'edit' : 'add'); onClose();
    } catch (e) { toast(e.message || String(e), 'err'); } finally { setBusy(false); }
  };
  return <Dialog title={T} onClose={onClose} width={540} buttons={<><Btn onClick={onClose}>취소</Btn><Btn primary busy={busy} onClick={run}>실행</Btn></>}>
    {kind === 'new' && <>
      <div className="fd-row"><Field label="학년"><input value={f.grade} onChange={up('grade')} placeholder="중2" /></Field><Field label="과목"><select value={f.subject} onChange={up('subject')}>{subjOpts(f.subject).map((s) => <option key={s}>{s}</option>)}</select></Field><Field label="문항 수"><input type="number" min="1" max="30" value={f.count} onChange={up('count')} /></Field></div>
      <Field label="단원 · 범위"><input value={f.unit} onChange={up('unit')} placeholder="예: 일차함수의 그래프와 기울기" autoFocus /></Field>
      <div className="fd-row"><Field label="난이도"><select value={f.difficulty} onChange={up('difficulty')}>{['1 쉬움', '2 기본', '3 보통', '4 어려움', '5 최상위', '섞어서 (쉬움→어려움)'].map((x) => <option key={x}>{x}</option>)}</select></Field><Field label="유형"><select value={f.types} onChange={up('types')}>{['객관식', '객관식+단답형', '객관식+서술형', '단답형', '서술형', '증명', 'OX', '섞어서'].map((x) => <option key={x}>{x}</option>)}</select></Field></div>
      <Field label="형태"><select value={f.style} onChange={up('style')}>{['시험지 (대단원 묶음)', '학습지 (개념 정리 + 문제)', '풀이 (교과 풀이와 다른 풀이 비교)', '내신 대비', '경시 대비'].map((x) => <option key={x}>{x}</option>)}</select></Field>
    </>}
    {kind === 'file' && <>
      <Field label="파일 (PDF · 사진 3MB 이하, 한글 HWPX · 워드 DOCX · 텍스트)"><input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.hwpx,.txt" onChange={(e) => setFile(e.target.files[0] || null)} /></Field>
      <Field label="방식"><select value={f.n} onChange={up('n')}><option value={1}>자동 작성으로 문항 나누기 (정답·풀이 포함)</option><option value="plain">번호로만 나누기 (자동 작성 안 씀)</option></select></Field>
      <small className="muted">옛 한글 파일(.hwp)은 한글에서 HWPX 또는 PDF로 저장한 뒤 올리세요.</small>
    </>}
    {kind === 'similar' && <Field label="만들 개수"><select value={f.n} onChange={up('n')}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}개</option>)}</select></Field>}
    <Field label={kind === 'edit' ? '고칠 내용' : '추가 요청 (선택)'}><textarea rows={3} value={f.instruction} onChange={up('instruction')} placeholder={kind === 'edit' ? '예: 숫자를 바꿔 줘 / 난이도를 한 단계 올려 줘 / 풀이를 더 자세히' : '예: 실생활 문제 위주, 그래프 해석 포함'} /></Field>
  </Dialog>;
}

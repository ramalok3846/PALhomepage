// PAL Design - 에디터 (상태 · 히스토리 · 저장 · 페이지 · 선택/이동/크기/회전 · 글자 편집)
// 화면 구성(패널, 속성창, 상단바, 단축키)은 이 파일 아래쪽에 이어집니다.

import { requireUser, authApi, isPermissionError, RULES_HELP } from './firebase.js';
import * as store from './store.js';
import {
  FONTS, PRESETS, PALETTE, GRADIENTS, SHAPE_LIST, SHAPE_TYPES, EMOJI_SETS,
  newEl, uid, ensureFontsCss, geometry,
} from './shapes.js';
import { applyPageBg, createElementNode, syncElementNode, buildPreview } from './render.js';
import { TEMPLATES } from './templates.js';
import { makeThumb } from './export.js';
import { showExportModal } from './exportui.js';
import { isProTemplate } from './billing.js';
import { gateTemplate, proBadge } from './billingui.js';
import { ACCEPT, SUPPORT_TEXT, fileKind, importFiles, fitResult, prepareMedia } from './importers.js';
import { $, h, icon, toast, modal, confirmBox, promptBox, debounce, clamp, copyText, userInitial } from './ui.js';

ensureFontsCss();

const user = await requireUser();
const designId = new URLSearchParams(location.search).get('id');
const never = () => new Promise(() => {});
if (!designId) {
  location.replace('/pal-canva/dashboard/');
  await never();
}
let loaded = null;
try {
  loaded = await store.loadDesign(user.uid, designId);
} catch (e) {
  console.error(e);
}
if (!loaded) {
  document.body.innerHTML =
    '<div style="min-height:100vh;display:grid;place-items:center;font-family:sans-serif;text-align:center;color:#6b6685"><div><h2 style="color:#241f3a">디자인을 불러오지 못했어요</h2><p>삭제되었거나 권한이 없는 디자인일 수 있어요.</p><a href="/pal-canva/dashboard/" style="color:#7b5cf0;font-weight:700">내 디자인으로 돌아가기</a></div></div>';
  await never();
}

// ================================================================ 상태
const S = {
  doc: loaded.doc,
  shareId: loaded.meta.shareId || null,
  sel: [],
  page: 0,
  zoom: 1,
  fit: true,
  tab: 'templates',
  clip: null,
  pasteN: 0,
  hist: [],
  hi: -1,
  dirty: false,
  saving: false,
  editing: null,
  saveLabel: 'saved',
  bgPick: false, // 파일 선택창이 배경 이미지용인지
};

const topEl = $('#top');
const railEl = $('#rail');
const panelEl = $('#panel');
const bodyEl = $('#body');
const canvasEl = $('#canvas');
const pagesEl = $('#pages');
const insEl = $('#inspector');
const fileInput = $('#fileInput');
let PG = []; // 페이지별 DOM 묶음

const curPage = () => S.doc.pages[S.page];
function find(id) {
  for (let pi = 0; pi < S.doc.pages.length; pi++) {
    const el = S.doc.pages[pi].els.find((e) => e.id === id);
    if (el) return { el, pi };
  }
  return null;
}
function selEls() {
  const page = curPage();
  return S.sel.map((id) => page.els.find((e) => e.id === id)).filter(Boolean);
}
function bbox(els) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  els.forEach((e) => {
    x1 = Math.min(x1, e.x); y1 = Math.min(y1, e.y);
    x2 = Math.max(x2, e.x + e.w); y2 = Math.max(y2, e.y + e.h);
  });
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}
const r1 = (v) => Math.round(v * 10) / 10;
const clone = (o) => JSON.parse(JSON.stringify(o));
const sizeK = () => clamp(Math.min(S.doc.w, S.doc.h) / 1080, 0.35, 2);

// ================================================================ 히스토리
function snapshot() {
  return JSON.stringify({ w: S.doc.w, h: S.doc.h, pages: S.doc.pages });
}
function commit() {
  const s = snapshot();
  if (S.hist[S.hi] === s) return;
  S.hist = S.hist.slice(0, S.hi + 1);
  S.hist.push(s);
  if (S.hist.length > 80) S.hist.shift();
  S.hi = S.hist.length - 1;
  markDirty();
  updateTopState();
  if (typeof collapsed !== 'undefined' && !collapsed && S.tab === 'layers') renderPanel(true);
}
function restore(s) {
  const o = JSON.parse(s);
  S.doc.w = o.w;
  S.doc.h = o.h;
  S.doc.pages = o.pages;
  if (S.page >= S.doc.pages.length) S.page = S.doc.pages.length - 1;
  const page = curPage();
  S.sel = S.sel.filter((id) => page.els.some((e) => e.id === id));
  S.editing = null;
  buildPages();
  refreshUI();
  markDirty();
}
function undo() {
  if (S.editing) return;
  if (S.hi > 0) {
    S.hi--;
    restore(S.hist[S.hi]);
  }
}
function redo() {
  if (S.editing) return;
  if (S.hi < S.hist.length - 1) {
    S.hi++;
    restore(S.hist[S.hi]);
  }
}

// ================================================================ 저장
const autosave = debounce(() => save(), 1500);
let retryTimer = null;
function markDirty() {
  S.dirty = true;
  setSaveState('dirty');
  autosave();
}
function setSaveState(st) {
  S.saveLabel = st;
  const el = $('#saveState');
  if (!el) return;
  const map = {
    saved: ['', icon('cloud', 14) + '저장됨'],
    dirty: ['', '변경됨…'],
    saving: ['saving', '저장 중…'],
    error: ['err', '저장 실패 · 다시 시도 중'],
    large: ['err', '용량이 너무 커서 저장할 수 없어요'],
  };
  const [cls, html] = map[st] || map.saved;
  el.className = 'save-state hide-sm ' + cls;
  el.innerHTML = html;
}
async function save(force) {
  if (S.saving) {
    S.dirty = true;
    return;
  }
  if (!S.dirty && !force) return;
  if (S.editing) return autosave();
  S.saving = true;
  S.dirty = false;
  setSaveState('saving');
  try {
    let thumb;
    try {
      thumb = await makeThumb(S.doc);
    } catch (e) {
      console.warn('thumb', e);
    }
    await store.saveDesign(user.uid, designId, S.doc, thumb);
    if (S.shareId) await store.publishShare(user.uid, designId, S.doc, S.shareId);
    setSaveState(S.dirty ? 'dirty' : 'saved');
  } catch (e) {
    console.error(e);
    S.dirty = true;
    if (e && e.code === 'too-large') {
      setSaveState('large');
      toast('이미지 용량이 너무 커요. 사진을 줄이거나 몇 장 삭제해 주세요.', 'error', 5000);
    } else if (isPermissionError(e)) {
      setSaveState('error');
      toast(RULES_HELP, 'error', 9000);
    } else {
      setSaveState('error');
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => save(), 6000);
    }
  }
  S.saving = false;
  if (S.dirty && S.saveLabel !== 'large' && S.saveLabel !== 'error') autosave();
}
window.addEventListener('beforeunload', (e) => {
  if (S.dirty || S.saving) {
    e.preventDefault();
    e.returnValue = '';
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && S.dirty) save();
});

// ================================================================ 줌
function applyZoom() {
  PG.forEach((pg) => {
    pg.wrap.style.width = S.doc.w * S.zoom + 'px';
    pg.wrap.style.height = S.doc.h * S.zoom + 'px';
    pg.page.style.width = S.doc.w + 'px';
    pg.page.style.height = S.doc.h + 'px';
    pg.page.style.transform = `scale(${S.zoom})`;
    pg.overlay.style.width = S.doc.w + 'px';
    pg.overlay.style.height = S.doc.h + 'px';
    pg.overlay.style.transform = `scale(${S.zoom})`;
    pg.overlay.style.setProperty('--iz', String(1 / S.zoom));
  });
  const z = $('#zoomLabel');
  if (z) z.textContent = Math.round(S.zoom * 100) + '%';
}
function fitZoom() {
  const small = window.innerWidth <= 820;
  const aw = canvasEl.clientWidth - (small ? 28 : 84);
  const ah = canvasEl.clientHeight - 120;
  S.zoom = clamp(Math.min(aw / S.doc.w, ah / S.doc.h), 0.05, 2);
  S.fit = true;
  applyZoom();
}
function setZoom(z) {
  S.zoom = clamp(z, 0.1, 4);
  S.fit = false;
  applyZoom();
}
window.addEventListener('resize', () => {
  if (S.fit) fitZoom();
});
canvasEl.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom(S.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    }
  },
  { passive: false }
);

// ================================================================ 페이지 DOM
function pageHead(i) {
  const total = S.doc.pages.length;
  const b = (ic, title, fn, dis) => {
    const btn = h('button', { class: 'icon-btn', type: 'button', title, 'aria-label': title, html: icon(ic, 15), onclick: (e) => { e.stopPropagation(); fn(); } });
    if (dis) btn.disabled = true, (btn.style.opacity = '0.35');
    return btn;
  };
  return h('div', { class: 'pc-pagehead' },
    h('span', { class: 'pn', onclick: () => setActivePage(i) }, `페이지 ${i + 1}`),
    b('up', '위로 이동', () => movePage(i, -1), i === 0),
    b('down', '아래로 이동', () => movePage(i, 1), i === total - 1),
    b('copy', '페이지 복제', () => dupPage(i)),
    b('trash', '페이지 삭제', () => delPage(i), total < 2),
    b('plus', '아래에 페이지 추가', () => addPage(i))
  );
}

function buildPages() {
  pagesEl.innerHTML = '';
  PG = [];
  S.doc.pages.forEach((page, i) => {
    const head = pageHead(i);
    const pageEl = h('div', { class: 'pc-page' });
    const layer = h('div', { class: 'pc-layer' });
    pageEl.appendChild(layer);
    const ui = h('div', { style: { position: 'absolute', inset: '0' } });
    const guides = h('div', { style: { position: 'absolute', inset: '0' } });
    const overlay = h('div', { class: 'pc-overlay' }, ui, guides);
    const wrap = h('div', { class: 'pc-wrap', dataset: { i } }, pageEl, overlay);
    const box = h('div', { class: 'pc-pagebox' + (i === S.page ? ' active' : '') }, head, wrap);
    pagesEl.appendChild(box);
    PG[i] = { box, wrap, page: pageEl, layer, overlay, ui, guides, nodes: new Map() };
  });
  pagesEl.appendChild(
    h('button', { class: 'btn soft add-page', type: 'button', html: icon('plus', 16) + '페이지 추가', onclick: () => addPage(S.doc.pages.length - 1) })
  );
  applyZoom();
  S.doc.pages.forEach((_, i) => syncPage(i));
  redrawOverlay();
}

function syncPage(i) {
  const pg = PG[i], page = S.doc.pages[i];
  if (!pg) return;
  applyPageBg(pg.page, page, S.doc.assets);
  const keep = new Set(page.els.map((e) => e.id));
  for (const [id, node] of pg.nodes) {
    if (!keep.has(id)) {
      node.remove();
      pg.nodes.delete(id);
    }
  }
  page.els.forEach((el, idx) => {
    let node = pg.nodes.get(el.id);
    if (!node) {
      node = createElementNode(el);
      pg.nodes.set(el.id, node);
    }
    if (pg.layer.children[idx] !== node) pg.layer.insertBefore(node, pg.layer.children[idx] || null);
    syncElementNode(node, el, S.doc.assets);
  });
}
function syncElement(el, pi = S.page) {
  const node = PG[pi] && PG[pi].nodes.get(el.id);
  if (node) syncElementNode(node, el, S.doc.assets);
}
function syncSel() {
  selEls().forEach((el) => syncElement(el));
}
function setActivePage(i) {
  if (i === S.page) return;
  S.page = i;
  S.sel = [];
  PG.forEach((pg, k) => pg.box.classList.toggle('active', k === i));
  refreshUI();
}
function scrollToPage(i) {
  PG[i] && PG[i].box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// 글꼴이 늦게 도착하면 글자 높이가 달라지므로 다시 잰다
function remeasureAll() {
  S.doc.pages.forEach((_, i) => syncPage(i));
  redrawOverlay();
}
if (document.fonts) {
  document.fonts.addEventListener('loadingdone', remeasureAll);
  document.fonts.ready.then(remeasureAll);
}

// ================================================================ 선택 표시 (프레임/핸들)
function redrawOverlay() {
  PG.forEach((pg) => (pg.ui.innerHTML = ''));
  const pg = PG[S.page];
  if (!pg) return;
  const els = selEls();
  if (!els.length) return;
  const ui = pg.ui;
  const mkFrame = (x, y, w, hh, rot, cls) =>
    h('div', { class: 'pc-frame ' + (cls || ''), style: { left: x + 'px', top: y + 'px', width: w + 'px', height: hh + 'px', transform: rot ? `rotate(${rot}deg)` : '' } });
  const pos = {
    nw: [0, 0], n: [50, 0], ne: [100, 0], e: [100, 50], se: [100, 100], s: [50, 100], sw: [0, 100], w: [0, 50],
  };
  const mkHandle = (name) => {
    const [px, py] = pos[name];
    return h('div', { class: 'pc-handle' + (name.length === 1 ? ' edge' : ''), dataset: { h: name }, style: { left: px + '%', top: py + '%' } });
  };
  if (els.length === 1) {
    const el = els[0];
    const fr = mkFrame(el.x, el.y, el.w, el.h, el.rot);
    if (S.editing) {
      ui.appendChild(fr);
      return;
    }
    if (el.locked) {
      const badge = h('div', { class: 'pc-lockbadge', html: icon('lock', 14), style: { left: '50%', top: 'calc(-20px * var(--iz))', marginLeft: 'calc(-12px * var(--iz))' } });
      fr.appendChild(badge);
    } else {
      let names;
      if (el.type === 'text') names = ['nw', 'ne', 'se', 'sw', 'e', 'w'];
      else if (el.type === 'line') names = ['e', 'w'];
      else names = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
      names.forEach((n) => fr.appendChild(mkHandle(n)));
      const rot = h('div', { class: 'pc-handle rot', dataset: { h: 'rot' }, style: { left: '50%', top: 'calc(-34px * var(--iz))' } });
      const line = h('div', { class: 'pc-rotline', style: { left: '50%', top: 'calc(-34px * var(--iz))', height: 'calc(34px * var(--iz))' } });
      fr.append(line, rot);
    }
    ui.appendChild(fr);
  } else {
    els.forEach((el) => ui.appendChild(mkFrame(el.x, el.y, el.w, el.h, el.rot, 'multi')));
    const b = bbox(els);
    const fr = mkFrame(b.x, b.y, b.w, b.h, 0);
    if (!els.every((e) => e.locked)) ['nw', 'ne', 'se', 'sw'].forEach((n) => fr.appendChild(mkHandle(n)));
    ui.appendChild(fr);
  }
}

function showGuides(pi, guides) {
  const g = PG[pi].guides;
  g.innerHTML = '';
  guides.forEach((gd) => {
    g.appendChild(
      gd.x !== undefined
        ? h('div', { class: 'pc-guide v', style: { left: gd.x + 'px' } })
        : h('div', { class: 'pc-guide hz', style: { top: gd.y + 'px' } })
    );
  });
}

// ================================================================ 좌표 / 스냅
function pagePt(e, pi) {
  const r = PG[pi].wrap.getBoundingClientRect();
  return { x: (e.clientX - r.left) / S.zoom, y: (e.clientY - r.top) / S.zoom };
}
function snapTargets(pi, excl) {
  const W = S.doc.w, H = S.doc.h;
  const xs = [0, W / 2, W], ys = [0, H / 2, H];
  S.doc.pages[pi].els.forEach((o) => {
    if (excl.includes(o.id) || o.hidden) return;
    xs.push(o.x, o.x + o.w / 2, o.x + o.w);
    ys.push(o.y, o.y + o.h / 2, o.y + o.h);
  });
  return { xs, ys };
}
function snapBox(b, t) {
  const thr = 6 / S.zoom;
  const cx = [b.x, b.x + b.w / 2, b.x + b.w];
  const cy = [b.y, b.y + b.h / 2, b.y + b.h];
  const one = (cs, ts) => {
    let best = thr + 1, d0 = 0;
    cs.forEach((c) => ts.forEach((x) => {
      const d = x - c;
      if (Math.abs(d) < best) {
        best = Math.abs(d);
        d0 = d;
      }
    }));
    if (best > thr) return { d: 0, lines: [] };
    const lines = new Set();
    cs.forEach((c) => ts.forEach((x) => Math.abs(x - (c + d0)) < 0.5 && lines.add(Math.round(x * 10) / 10)));
    return { d: d0, lines: [...lines] };
  };
  const sx = one(cx, t.xs), sy = one(cy, t.ys);
  return {
    dx: sx.d,
    dy: sy.d,
    guides: [...sx.lines.map((x) => ({ x })), ...sy.lines.map((y) => ({ y }))],
  };
}

// ================================================================ 포인터 상호작용
function groupIds(el) {
  if (!el.g) return [el.id];
  return curPage().els.filter((e) => e.g === el.g).map((e) => e.id);
}
function setSel(ids) {
  S.sel = ids;
  refreshUI();
}

function bindDrag(onMove, onUp) {
  const mv = (ev) => onMove(ev);
  const up = (ev) => {
    document.removeEventListener('pointermove', mv);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', up);
    onUp(ev);
  };
  document.addEventListener('pointermove', mv);
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
}

pagesEl.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.target.closest('.pc-pagehead') || e.target.closest('.add-page')) return;
  const wrap = e.target.closest('.pc-wrap');
  if (!wrap) {
    if (S.editing) commitEdit();
    if (S.sel.length) setSel([]);
    return;
  }
  const pi = +wrap.dataset.i;
  if (S.editing) {
    if (e.target.closest('.pc-text[contenteditable]')) return;
    commitEdit();
  }
  if (pi !== S.page) {
    S.page = pi;
    S.sel = [];
    PG.forEach((pg, k) => pg.box.classList.toggle('active', k === pi));
    refreshUI();
  }
  const hnd = e.target.closest('.pc-handle');
  if (hnd) {
    e.preventDefault();
    startHandle(e, pi, hnd.dataset.h);
    return;
  }
  const node = e.target.closest('.pc-el');
  if (node) {
    const found = find(node.dataset.id);
    if (!found) return;
    const el = found.el;
    const ids = groupIds(el);
    if (e.shiftKey) {
      const all = ids.every((i) => S.sel.includes(i));
      setSel(all ? S.sel.filter((i) => !ids.includes(i)) : [...new Set([...S.sel, ...ids])]);
      return;
    }
    const already = ids.every((i) => S.sel.includes(i));
    let pending = null;
    if (!already) S.sel = ids.slice();
    else if (S.sel.length > ids.length) pending = ids.slice();
    refreshUI();
    startMove(e, pi, pending);
  } else {
    startMarquee(e, pi);
  }
});

pagesEl.addEventListener('dblclick', (e) => {
  const node = e.target.closest('.pc-el');
  if (!node) return;
  const f = find(node.dataset.id);
  if (f && f.el.type === 'text') startEdit(f.el.id);
});

function startMove(e, pi, pending) {
  const els = selEls().filter((x) => !x.locked);
  if (!els.length) return;
  const starts = els.map((x) => ({ el: x, x: x.x, y: x.y }));
  const box0 = bbox(els);
  const p0 = pagePt(e, pi);
  const targets = snapTargets(pi, els.map((x) => x.id));
  let moved = false;
  bindDrag(
    (ev) => {
      const p = pagePt(ev, pi);
      let dx = p.x - p0.x, dy = p.y - p0.y;
      if (!moved) {
        if (Math.hypot(dx, dy) * S.zoom < 4) return;
        moved = true;
      }
      if (ev.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      const sn = ev.altKey ? { dx: 0, dy: 0, guides: [] } : snapBox({ x: box0.x + dx, y: box0.y + dy, w: box0.w, h: box0.h }, targets);
      dx += sn.dx;
      dy += sn.dy;
      showGuides(pi, sn.guides);
      starts.forEach((s) => {
        s.el.x = r1(s.x + dx);
        s.el.y = r1(s.y + dy);
        syncElement(s.el, pi);
      });
      redrawOverlay();
      updatePosFields();
    },
    () => {
      showGuides(pi, []);
      if (moved) commit();
      else if (pending) setSel(pending);
    }
  );
}

function startMarquee(e, pi) {
  if (e.pointerType === 'touch') {
    if (S.sel.length) setSel([]);
    return;
  }
  const p0 = pagePt(e, pi);
  const base = e.shiftKey ? S.sel.slice() : [];
  if (!e.shiftKey && S.sel.length) setSel([]);
  const rect = h('div', { class: 'pc-marquee' });
  PG[pi].guides.appendChild(rect);
  let moved = false;
  bindDrag(
    (ev) => {
      const p = pagePt(ev, pi);
      const x = Math.min(p.x, p0.x), y = Math.min(p.y, p0.y);
      const w = Math.abs(p.x - p0.x), hh = Math.abs(p.y - p0.y);
      if (!moved && Math.hypot(w, hh) * S.zoom < 4) return;
      moved = true;
      Object.assign(rect.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: hh + 'px' });
      const hits = [];
      S.doc.pages[pi].els.forEach((el) => {
        if (el.hidden || el.locked) return;
        if (el.x < x + w && el.x + el.w > x && el.y < y + hh && el.y + el.h > y) groupIds(el).forEach((i) => hits.push(i));
      });
      S.sel = [...new Set([...base, ...hits])];
      redrawOverlay();
    },
    () => {
      rect.remove();
      refreshUI();
    }
  );
}

function startHandle(e, pi, name) {
  const els = selEls();
  if (!els.length) return;
  if (name === 'rot') return startRotate(pi, els[0]);
  if (els.length > 1) return startMultiScale(e, pi, els, name);
  const el = els[0];
  const hx = name.includes('e') ? 1 : name.includes('w') ? -1 : 0;
  const hy = name.includes('s') ? 1 : name.includes('n') ? -1 : 0;
  const st = { x: el.x, y: el.y, w: el.w, h: el.h, size: el.size };
  const th = ((el.rot || 0) * Math.PI) / 180;
  const cos = Math.cos(th), sin = Math.sin(th);
  const c0 = { x: st.x + st.w / 2, y: st.y + st.h / 2 };
  const p0 = pagePt(e, pi);
  const isText = el.type === 'text', isLine = el.type === 'line';
  bindDrag(
    (ev) => {
      const p = pagePt(ev, pi);
      const dx = p.x - p0.x, dy = p.y - p0.y;
      const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos;
      let nw = st.w + hx * lx, nh = st.h + hy * ly;
      const corner = hx && hy;
      const minW = isText ? 30 : 10;
      if (corner && (!ev.shiftKey || isText)) {
        const sx = nw / st.w, sy = nh / st.h;
        const s = Math.abs(sx - 1) > Math.abs(sy - 1) ? sx : sy;
        nw = st.w * s;
        nh = st.h * s;
      }
      nw = hx === 0 ? st.w : Math.max(minW, nw);
      nh = hy === 0 ? st.h : Math.max(10, nh);
      if (isLine) nh = st.h;
      if (isText && corner) el.size = Math.max(6, r1(st.size * (nw / st.w)));
      el.w = nw;
      el.h = nh;
      const place = (hEff) => {
        const hyE = isText ? (hy === 0 ? 1 : hy) : hy;
        const ox = (hx * (nw - st.w)) / 2;
        const oy = (hyE * (hEff - st.h)) / 2;
        const cx = c0.x + ox * cos - oy * sin;
        const cy = c0.y + ox * sin + oy * cos;
        el.x = r1(cx - nw / 2);
        el.y = r1(cy - hEff / 2);
      };
      place(nh);
      syncElement(el, pi);
      if (isText) {
        place(el.h);
        syncElement(el, pi);
      }
      redrawOverlay();
      updatePosFields();
    },
    () => commit()
  );
}

function startRotate(pi, el) {
  const c = { x: el.x + el.w / 2, y: el.y + el.h / 2 };
  bindDrag(
    (ev) => {
      const p = pagePt(ev, pi);
      let a = (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90;
      a = ((((a + 180) % 360) + 360) % 360) - 180;
      if (ev.shiftKey) a = Math.round(a / 15) * 15;
      else for (const t of [-180, -135, -90, -45, 0, 45, 90, 135, 180]) if (Math.abs(a - t) < 3) { a = t; break; }
      el.rot = r1(a);
      syncElement(el, pi);
      redrawOverlay();
      updatePosFields();
    },
    () => commit()
  );
}

function startMultiScale(e, pi, els, name) {
  const movable = els.filter((x) => !x.locked);
  if (!movable.length) return;
  const b = bbox(movable);
  const hx = name.includes('e') ? 1 : -1, hy = name.includes('s') ? 1 : -1;
  const ax = hx === 1 ? b.x : b.x + b.w, ay = hy === 1 ? b.y : b.y + b.h;
  const p0 = pagePt(e, pi);
  const starts = movable.map((x) => ({ el: x, x: x.x, y: x.y, w: x.w, h: x.h, size: x.size, sw: x.strokeW }));
  bindDrag(
    (ev) => {
      const p = pagePt(ev, pi);
      const nw = b.w + hx * (p.x - p0.x), nh = b.h + hy * (p.y - p0.y);
      const sx = nw / b.w, sy = nh / b.h;
      let s = Math.abs(sx - 1) > Math.abs(sy - 1) ? sx : sy;
      s = Math.max(0.05, s);
      starts.forEach((t) => {
        t.el.x = r1(ax + (t.x - ax) * s);
        t.el.y = r1(ay + (t.y - ay) * s);
        t.el.w = r1(t.w * s);
        t.el.h = r1(t.h * s);
        if (t.size) t.el.size = Math.max(6, r1(t.size * s));
        if (t.sw) t.el.strokeW = r1(t.sw * s);
        syncElement(t.el, pi);
      });
      redrawOverlay();
    },
    () => commit()
  );
}

// ================================================================ 글자 편집
function startEdit(id) {
  const r = find(id);
  if (!r || r.el.type !== 'text' || r.el.locked) return;
  if (S.page !== r.pi) {
    S.page = r.pi;
    PG.forEach((pg, k) => pg.box.classList.toggle('active', k === r.pi));
  }
  const node = PG[r.pi].nodes.get(id);
  const t = node && node.querySelector('.pc-text');
  if (!t) return;
  S.sel = [id];
  S.editing = id;
  node.dataset.editing = '1';
  t.contentEditable = 'plaintext-only';
  if (t.contentEditable !== 'plaintext-only') t.contentEditable = 'true';
  t.spellcheck = false;
  t.focus();
  const range = document.createRange();
  range.selectNodeContents(t);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
  t.oninput = () => {
    r.el.text = t.innerText.replace(/\n$/, '');
    const hh = Math.ceil(node.offsetHeight);
    if (hh > 10) r.el.h = hh;
    redrawOverlay();
    updatePosFields();
    const ta = $('#insText');
    if (ta && document.activeElement !== ta) ta.value = r.el.text;
  };
  t.onkeydown = (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      t.blur();
    }
    ev.stopPropagation();
  };
  t.onblur = () => commitEdit();
  refreshUI();
}
function commitEdit() {
  if (!S.editing) return;
  const id = S.editing;
  S.editing = null;
  const r = find(id);
  if (!r) return;
  const node = PG[r.pi].nodes.get(id);
  const t = node && node.querySelector('.pc-text');
  if (node) delete node.dataset.editing;
  if (t) {
    r.el.text = t.innerText.replace(/\n$/, '');
    t.oninput = t.onkeydown = t.onblur = null;
    t.removeAttribute('contenteditable');
  }
  window.getSelection().removeAllRanges();
  if (!String(r.el.text).trim()) {
    S.doc.pages[r.pi].els = S.doc.pages[r.pi].els.filter((e) => e.id !== id);
    S.sel = S.sel.filter((i) => i !== id);
  }
  if (node) node._sig = '';
  syncPage(r.pi);
  commit();
  refreshUI();
}

// ================================================================ 요소 조작
function addEl(el) {
  const center = el._center;
  delete el._center;
  curPage().els.push(el);
  syncPage(S.page);
  if (center) {
    el.x = r1((S.doc.w - el.w) / 2);
    el.y = r1((S.doc.h - el.h) / 2);
    syncElement(el);
  }
  S.sel = [el.id];
  commit();
  refreshUI();
  return el;
}
function deleteSel() {
  const ids = new Set(S.sel);
  if (!ids.size) return;
  const page = curPage();
  page.els = page.els.filter((e) => !ids.has(e.id));
  S.sel = [];
  syncPage(S.page);
  commit();
  refreshUI();
}
function copySel() {
  const els = selEls();
  if (!els.length) return false;
  S.clip = clone(els);
  S.pasteN = 0;
  try {
    navigator.clipboard && navigator.clipboard.writeText('[pal-design]').catch(() => {});
  } catch (_) {}
  return true;
}
function pasteClip() {
  if (!S.clip || !S.clip.length) return false;
  S.pasteN++;
  const off = 24 * S.pasteN;
  const gmap = {};
  const copies = S.clip.map((e) => {
    const c = clone(e);
    c.id = 'e' + uid(8);
    if (c.g) {
      gmap[c.g] = gmap[c.g] || 'g' + uid(6);
      c.g = gmap[c.g];
    }
    c.x = r1(c.x + off);
    c.y = r1(c.y + off);
    c.locked = false;
    return c;
  });
  const page = curPage();
  copies.forEach((c) => page.els.push(c));
  S.sel = copies.map((c) => c.id);
  syncPage(S.page);
  commit();
  refreshUI();
  return true;
}
function dupSel() {
  if (copySel()) {
    S.pasteN = 0;
    pasteClip();
  }
}
function moveZ(mode) {
  const page = curPage();
  const ids = new Set(S.sel);
  if (!ids.size) return;
  const els = page.els;
  if (mode === 'front') page.els = [...els.filter((e) => !ids.has(e.id)), ...els.filter((e) => ids.has(e.id))];
  else if (mode === 'back') page.els = [...els.filter((e) => ids.has(e.id)), ...els.filter((e) => !ids.has(e.id))];
  else {
    const a = els.slice();
    if (mode === 'up') {
      for (let i = a.length - 2; i >= 0; i--) if (ids.has(a[i].id) && !ids.has(a[i + 1].id)) [a[i], a[i + 1]] = [a[i + 1], a[i]];
    } else {
      for (let i = 1; i < a.length; i++) if (ids.has(a[i].id) && !ids.has(a[i - 1].id)) [a[i], a[i - 1]] = [a[i - 1], a[i]];
    }
    page.els = a;
  }
  syncPage(S.page);
  commit();
  refreshUI();
}
function alignSel(mode) {
  const els = selEls().filter((e) => !e.locked);
  if (!els.length) return;
  const ref = els.length === 1 ? { x: 0, y: 0, w: S.doc.w, h: S.doc.h } : bbox(els);
  els.forEach((e) => {
    if (mode === 'l') e.x = ref.x;
    else if (mode === 'ch') e.x = ref.x + (ref.w - e.w) / 2;
    else if (mode === 'r') e.x = ref.x + ref.w - e.w;
    else if (mode === 't') e.y = ref.y;
    else if (mode === 'cv') e.y = ref.y + (ref.h - e.h) / 2;
    else e.y = ref.y + ref.h - e.h;
    e.x = r1(e.x);
    e.y = r1(e.y);
  });
  syncSel();
  redrawOverlay();
  updatePosFields();
  commit();
}
function groupSel() {
  const els = selEls();
  if (els.length < 2) return;
  const g = 'g' + uid(6);
  els.forEach((e) => (e.g = g));
  commit();
  refreshUI();
}
function ungroupSel() {
  selEls().forEach((e) => delete e.g);
  commit();
  refreshUI();
}
function toggleLock() {
  const els = selEls();
  if (!els.length) return;
  const v = !els.every((e) => e.locked);
  els.forEach((e) => (e.locked = v));
  syncSel();
  commit();
  refreshUI();
}
function flipSel() {
  selEls().forEach((e) => e.type !== 'text' && (e.flip = !e.flip));
  syncSel();
  commit();
}
function setProps(p, live) {
  selEls().forEach((e) => Object.assign(e, p));
  syncSel();
  redrawOverlay();
  updatePosFields();
  if (!live) commit();
}
function scaleElInPlace(e, k, ox, oy) {
  e.x = r1(e.x * k + ox);
  e.y = r1(e.y * k + oy);
  e.w = r1(e.w * k);
  e.h = r1(e.h * k);
  if (e.type === 'text') e.size = r1(e.size * k);
  if (e.strokeW) e.strokeW = r1(e.strokeW * k);
  if (e.shadow) e.shadow = { ...e.shadow, x: r1(e.shadow.x * k), y: r1(e.shadow.y * k), blur: r1(e.shadow.blur * k) };
}
function updatePosFields() {
  const els = selEls();
  if (els.length !== 1) return;
  const e = els[0];
  const m = { x: e.x, y: e.y, w: e.w, h: e.h, r: e.rot || 0 };
  Object.keys(m).forEach((k) => {
    const inp = document.getElementById('pf-' + k);
    if (inp && document.activeElement !== inp) inp.value = r1(m[k]);
  });
}

// ---------------------------------------------------------------- 추가 도우미
function addShape(type) {
  const k = Math.min(S.doc.w, S.doc.h);
  const base = k * 0.3;
  const dims = { rect: [base * 1.4, base], round: [base * 1.4, base], bubble: [base * 1.2, base], ellipse: [base, base] };
  const [w, hh] = dims[type] || [base, base];
  addEl(newEl(type, { w: r1(w), h: r1(hh), _center: true }));
}
function addLine(opts) {
  const sw = r1(6 * sizeK());
  addEl(newEl('line', { w: r1(S.doc.w * 0.4), h: Math.max(24, sw * 4), strokeW: sw, _center: true, ...opts }));
}
function addTextEl(text, o = {}) {
  const k = sizeK();
  const size = r1((o.size || 64) * k);
  const el = newEl('text', {
    text, w: r1(Math.min(S.doc.w * 0.8, Math.max(S.doc.w * 0.45, size * 8))), size, _center: true, ...o, size,
  });
  if (o.strokeW) el.strokeW = r1(o.strokeW * k);
  addEl(el);
  return el;
}
function addEmoji(ch) {
  const size = r1(Math.min(S.doc.w, S.doc.h) * 0.2);
  addEl(newEl('text', { text: ch, size, weight: 400, lh: 1.15, w: r1(size * 1.4), align: 'center', _center: true }));
}

// ================================================================ 이미지 / 에셋
const ASSET_DIM = {};
function loadImg(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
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
async function fileToAsset(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url);
    const w = img.naturalWidth || 512, hh = img.naturalHeight || 512;
    let k = Math.min(1, 1600 / Math.max(w, hh));
    let src = '', alpha = null;
    for (let t = 0; t < 5; t++) {
      const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(hh * k));
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      c.getContext('2d').drawImage(img, 0, 0, cw, ch);
      if (alpha === null) alpha = hasAlpha(c);
      if (alpha) {
        src = c.toDataURL('image/webp', 0.86);
        if (!src.startsWith('data:image/webp')) src = c.toDataURL('image/png');
      } else src = c.toDataURL('image/jpeg', 0.86);
      if (src.length < 1.4 * 1024 * 1024) break;
      k *= 0.78;
    }
    const id = 'a' + uid(8);
    S.doc.assets[id] = src;
    ASSET_DIM[id] = { w, h: hh };
    return { id, w, h: hh };
  } finally {
    URL.revokeObjectURL(url);
  }
}
function assetBytes() {
  return Object.values(S.doc.assets).reduce((a, s) => a + s.length, 0);
}
function addImageAsset(id, w, hh) {
  const maxW = S.doc.w * 0.6, maxH = S.doc.h * 0.6;
  const k = Math.min(maxW / w, maxH / hh);
  addEl(newEl('image', { img: id, w: r1(w * k), h: r1(hh * k), _center: true }));
}
async function addMediaFile(f) {
  try {
    toast('미디어를 처리하는 중…');
    const m = await prepareMedia(f);
    const mid = 'a' + uid(8);
    S.doc.assets[mid] = m.media;
    let pid = '';
    if (m.poster) {
      pid = 'a' + uid(8);
      S.doc.assets[pid] = m.poster;
    }
    let w, hh;
    if (m.kind === 'audio') {
      w = Math.min(S.doc.w * 0.6, 520);
      hh = Math.round(w * 0.42);
    } else {
      const k = Math.min((S.doc.w * 0.7) / m.vw, (S.doc.h * 0.6) / m.vh);
      w = Math.round(m.vw * k);
      hh = Math.round(m.vh * k);
    }
    addEl(newEl('media', { kind: m.kind, media: mid, img: pid, name: f.name.slice(0, 60), w, h: hh, _center: true }));
    toast(m.kind === 'audio' ? '오디오를 넣었어요. 공유 링크에서 재생할 수 있어요.' : '영상을 넣었어요. 공유 링크에서 재생할 수 있어요.', 'ok');
  } catch (e) {
    console.error(e);
    toast((e && e.message) || `“${f.name}”을(를) 넣을 수 없어요.`, 'error', 5500);
  }
}

async function importDocFiles(files) {
  toast('파일을 읽는 중…', 'info', 4000);
  let out;
  try {
    out = await importFiles(files, { progress: (m) => toast(m, 'info', 4000) });
  } catch (e) {
    out = { result: null, errors: [(e && e.message) || '파일을 가져오지 못했어요.'] };
  }
  const { result, errors } = out;
  if (!result) {
    toast(errors[0] || '가져올 수 있는 내용이 없어요.', 'error', 7000);
    return;
  }
  const notes = Array.from(new Set(result.notes.concat(errors)));
  const hwpLike = Array.from(files).some((f) => /\.hwpx?$/i.test(f.name));
  const body = h('div', {},
    h('p', { style: { margin: '0 0 8px' } }, `${result.pages.length}쪽 분량을 읽었어요. 어떻게 넣을까요?`),
    notes.length ? h('ul', { class: 'hint', style: { margin: '0 0 8px', paddingLeft: '18px' } }, ...notes.map((n) => h('li', {}, n))) : null,
    hwpLike ? h('p', { class: 'hint', style: { margin: 0 } }, '※ 편집한 결과는 PNG · PDF · JPG로 내보낼 수 있어요. .hwp 파일로 다시 저장하는 것은 지원하지 않아요.') : null
  );
  modal({
    title: '파일 가져오기',
    body,
    actions: [
      { label: '취소', kind: 'ghost' },
      {
        label: '새 디자인으로 열기', kind: 'soft',
        onClick: async () => {
          try {
            toast('새 디자인을 만드는 중…');
            const doc = { title: result.title, w: result.w, h: result.h, pages: result.pages, assets: result.assets };
            const id = await store.createDesign(user.uid, doc);
            location.href = `/pal-canva/editor/?id=${encodeURIComponent(id)}`;
          } catch (e) {
            toast(isPermissionError(e) ? RULES_HELP : '만들지 못했어요: ' + ((e && e.message) || ''), 'error', 7000);
          }
        },
      },
      {
        label: '이 디자인에 페이지로 추가', kind: 'primary',
        onClick: () => {
          const r = fitResult(result, S.doc.w, S.doc.h);
          const at = S.page + 1;
          S.doc.pages.splice(at, 0, ...r.pages);
          Object.assign(S.doc.assets, r.assets);
          S.page = at;
          S.sel = [];
          commit();
          buildPages();
          refreshUI();
          scrollToPage(S.page);
          toast(`${r.pages.length}개 페이지를 추가했어요`, 'ok');
          if (assetBytes() > store.MAX_DOC_BYTES * 0.85) toast('용량이 거의 한계예요. 저장이 안 되면 페이지를 줄여 주세요.', 'error', 5000);
        },
      },
    ],
  });
}

async function handleFiles(files, asBg) {
  const all = Array.from(files);
  if (asBg) {
    const imgs = all.filter((f) => fileKind(f) === 'image');
    if (!imgs.length) {
      toast('배경에는 이미지 파일만 쓸 수 있어요.', 'error');
      return;
    }
    return handleImages(imgs, true);
  }
  const imgs = all.filter((f) => fileKind(f) === 'image');
  const media = all.filter((f) => ['audio', 'video'].includes(fileKind(f)));
  const docs = all.filter((f) => !['image', 'audio', 'video'].includes(fileKind(f)));
  if (!all.length) return;
  if (imgs.length) await handleImages(imgs, false);
  for (const f of media) await addMediaFile(f);
  if (docs.length) await importDocFiles(docs);
  if (S.tab === 'uploads') renderPanel(true);
}
async function handleImages(list, asBg) {
  for (const f of list) {
    try {
      toast('이미지를 처리하는 중…');
      const a = await fileToAsset(f);
      if (asBg) {
        const page = curPage();
        page.bg = { ...page.bg, img: a.id };
        syncPage(S.page);
        commit();
        refreshUI();
      } else addImageAsset(a.id, a.w, a.h);
    } catch (e) {
      console.error(e);
      toast(`“${f.name}” 이미지를 열 수 없어요.`, 'error');
    }
  }
  if (assetBytes() > store.MAX_DOC_BYTES * 0.85) toast('이미지 용량이 거의 한계예요. 큰 사진은 줄여 주세요.', 'error', 4500);
  if (S.tab === 'uploads') renderPanel(true);
}
fileInput.addEventListener('change', () => {
  const asBg = S.bgPick;
  S.bgPick = false;
  if (fileInput.files.length) handleFiles(fileInput.files, asBg);
  fileInput.value = '';
});
function pickFile(asBg) {
  S.bgPick = !!asBg;
  fileInput.accept = asBg ? 'image/*' : ACCEPT;
  fileInput.multiple = !asBg;
  fileInput.click();
}
// 끌어다 놓기
let dragDepth = 0;
canvasEl.addEventListener('dragenter', (e) => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
    dragDepth++;
    canvasEl.classList.add('dragging');
  }
});
canvasEl.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) canvasEl.classList.remove('dragging');
});
canvasEl.addEventListener('dragover', (e) => e.preventDefault());
canvasEl.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  canvasEl.classList.remove('dragging');
  if (e.dataTransfer && e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
});
// 붙여넣기
document.addEventListener('paste', (e) => {
  if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"],[contenteditable="plaintext-only"]')) return;
  const files = Array.from((e.clipboardData && e.clipboardData.files) || []).filter((f) => f.type.startsWith('image/'));
  if (files.length) {
    e.preventDefault();
    handleFiles(files);
    return;
  }
  const txt = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
  if (S.clip && (!txt || txt === '[pal-design]')) {
    e.preventDefault();
    pasteClip();
  } else if (txt && txt !== '[pal-design]') {
    e.preventDefault();
    addTextEl(txt.slice(0, 2000), { size: 56, weight: 400 });
  }
});

// ================================================================ 페이지 / 크기 / 템플릿
function addPage(after) {
  S.doc.pages.splice(after + 1, 0, store.blankPage());
  S.page = after + 1;
  S.sel = [];
  commit();
  buildPages();
  refreshUI();
  scrollToPage(S.page);
}
function dupPage(i) {
  const c = clone(S.doc.pages[i]);
  c.id = 'p' + uid(6);
  const gm = {};
  c.els.forEach((e) => {
    e.id = 'e' + uid(8);
    if (e.g) {
      gm[e.g] = gm[e.g] || 'g' + uid(6);
      e.g = gm[e.g];
    }
  });
  S.doc.pages.splice(i + 1, 0, c);
  S.page = i + 1;
  S.sel = [];
  commit();
  buildPages();
  refreshUI();
  scrollToPage(S.page);
}
async function delPage(i) {
  if (S.doc.pages.length < 2) return;
  if (!(await confirmBox('페이지 삭제', `페이지 ${i + 1}을(를) 삭제할까요? (되돌리기로 복구할 수 있어요)`, '삭제', true))) return;
  S.doc.pages.splice(i, 1);
  if (S.page > i) S.page--;
  else if (S.page === i) S.page = Math.min(i, S.doc.pages.length - 1);
  S.sel = [];
  commit();
  buildPages();
  refreshUI();
}
function movePage(i, d) {
  const j = i + d;
  if (j < 0 || j >= S.doc.pages.length) return;
  const a = S.doc.pages;
  [a[i], a[j]] = [a[j], a[i]];
  S.page = j;
  S.sel = [];
  commit();
  buildPages();
  refreshUI();
}
function resizeDoc(w, hh, scaleContent) {
  const ow = S.doc.w, oh = S.doc.h;
  if (scaleContent) {
    const k = Math.min(w / ow, hh / oh);
    const ox = (w - ow * k) / 2, oy = (hh - oh * k) / 2;
    S.doc.pages.forEach((p) => p.els.forEach((e) => scaleElInPlace(e, k, ox, oy)));
  }
  S.doc.w = w;
  S.doc.h = hh;
  commit();
  buildPages();
  if (S.fit) fitZoom();
  refreshUI();
}
async function applyTemplate(t) {
  if (!(await gateTemplate(user.uid, t))) return;
  const page = curPage();
  if (page.els.length) {
    const ok = await confirmBox('템플릿 적용', '현재 페이지의 내용이 템플릿으로 바뀌어요. (되돌리기로 복구할 수 있어요)', '적용');
    if (!ok) return;
  }
  const src = t.make();
  const k = Math.min(S.doc.w / t.w, S.doc.h / t.h);
  const ox = (S.doc.w - t.w * k) / 2, oy = (S.doc.h - t.h * k) / 2;
  src.els.forEach((e) => scaleElInPlace(e, k, ox, oy));
  page.bg = src.bg;
  page.els = src.els;
  S.sel = [];
  syncPage(S.page);
  commit();
  refreshUI();
}
function setBg(bg, all) {
  const targets = all ? S.doc.pages : [curPage()];
  targets.forEach((p) => (p.bg = clone(bg)));
  S.doc.pages.forEach((_, i) => syncPage(i));
  commit();
  renderInspector();
  if (S.tab === 'bg') renderPanel(true);
}

// ================================================================ 왼쪽 패널
const TABS = [
  ['templates', 'template', '템플릿'],
  ['elements', 'shapes', '요소'],
  ['text', 'text', '텍스트'],
  ['uploads', 'upload', '업로드'],
  ['bg', 'bg', '배경'],
  ['layers', 'layers', '레이어'],
  ['size', 'resize', '크기'],
];
let collapsed = false;
let emojiTab = 0;

function buildRail() {
  railEl.innerHTML = '';
  TABS.forEach(([k, ic, label]) =>
    railEl.appendChild(
      h('button', {
        class: 'rail-btn' + (S.tab === k && !collapsed ? ' on' : ''),
        type: 'button',
        dataset: { tab: k },
        html: icon(ic, 22) + '<span>' + label + '</span>',
        onclick: () => setTab(k),
      })
    )
  );
}
function setTab(k) {
  if (S.tab === k) collapsed = !collapsed;
  else {
    S.tab = k;
    collapsed = false;
  }
  bodyEl.classList.toggle('no-panel', collapsed);
  document.querySelectorAll('.rail-btn').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab && !collapsed));
  renderPanel();
  if (S.fit) requestAnimationFrame(fitZoom);
}
function renderPanel(keepScroll) {
  if (collapsed) return;
  const top = panelEl.scrollTop;
  panelEl.innerHTML = '';
  const inner = h('div', { class: 'panel-inner' });
  panelEl.appendChild(inner);
  ({ templates: panelTemplates, elements: panelElements, text: panelText, uploads: panelUploads, bg: panelBg, layers: panelLayers, size: panelSize }[S.tab])(inner);
  if (keepScroll) panelEl.scrollTop = top;
}

function panelTemplates(box) {
  box.append(h('h4', {}, '템플릿'), h('p', { class: 'panel-hint' }, '누르면 현재 페이지에 적용돼요. 크기가 달라도 알아서 맞춰 줘요.'));
  const grid = h('div', { class: 'tpl-grid' });
  TEMPLATES.forEach((t) => {
    const p = t.make();
    const doc = { w: t.w, h: t.h, assets: {}, pages: [p] };
    grid.appendChild(h('div', { class: 'tpl-item', role: 'button', tabindex: '0', onclick: () => applyTemplate(t) }, isProTemplate(t) ? proBadge() : null, buildPreview(doc, p, 128), h('span', {}, t.name)));
  });
  box.appendChild(grid);
}

function shapeThumb(type) {
  const g = geometry({ type, w: 100, h: 100, strokeW: 0, rr: type === 'round' ? 0.35 : 0, ring: 0.3 });
  return `<svg viewBox="0 0 100 100"><path d="${g.d}" fill="#7b5cf0" ${g.evenodd ? 'fill-rule="evenodd"' : ''}/></svg>`;
}
function panelElements(box) {
  box.append(h('h4', {}, '도형'));
  const sg = h('div', { class: 'shape-grid' });
  SHAPE_LIST.forEach((s) => sg.appendChild(h('button', { class: 'shape-btn', type: 'button', title: s.name, 'aria-label': s.name, html: shapeThumb(s.id), onclick: () => addShape(s.id) })));
  box.appendChild(sg);

  box.appendChild(h('h5', {}, '선 · 화살표'));
  const lg = h('div', { class: 'shape-grid' });
  const lineSvg = (dash, arrow) =>
    `<svg viewBox="0 0 100 100"><path d="M10 50H${arrow === 'none' ? 90 : 78}" stroke="#7b5cf0" stroke-width="7" fill="none" ${dash === 'dashed' ? 'stroke-dasharray="14 9"' : ''}/>${arrow !== 'none' ? '<path d="M92 50L76 38V62Z" fill="#7b5cf0"/>' : ''}${arrow === 'both' ? '<path d="M8 50L24 38V62Z" fill="#7b5cf0"/>' : ''}</svg>`;
  [['solid', 'none', '직선'], ['dashed', 'none', '점선'], ['solid', 'end', '화살표'], ['solid', 'both', '양방향 화살표']].forEach(([d, a, n]) =>
    lg.appendChild(h('button', { class: 'shape-btn', type: 'button', title: n, 'aria-label': n, html: lineSvg(d, a), onclick: () => addLine({ dash: d, arrow: a }) }))
  );
  box.appendChild(lg);

  box.appendChild(h('h5', {}, '이모지 스티커'));
  const tabs = h('div', { class: 'emoji-tabs' });
  const grid = h('div', { class: 'emoji-grid' });
  const draw = () => {
    tabs.innerHTML = '';
    EMOJI_SETS.forEach((s, i) => tabs.appendChild(h('button', { type: 'button', class: i === emojiTab ? 'on' : '', onclick: () => { emojiTab = i; draw(); } }, s.name)));
    grid.innerHTML = '';
    EMOJI_SETS[emojiTab].list.forEach((c) => grid.appendChild(h('button', { type: 'button', onclick: () => addEmoji(c) }, c)));
  };
  draw();
  box.append(tabs, grid);
}

const TEXT_PRESETS = [
  { label: '제목 추가', text: '제목을 입력하세요', o: { size: 110, weight: 900 }, pv: 'font-size:22px;font-weight:900' },
  { label: '부제목 추가', text: '부제목을 입력하세요', o: { size: 64, weight: 700 }, pv: 'font-size:17px;font-weight:700' },
  { label: '본문 추가', text: '본문 내용을 입력하세요', o: { size: 40, weight: 400 }, pv: 'font-size:14px' },
];
const TEXT_COMBOS = [
  { label: '오늘의 기록', o: { font: 'Nanum Pen Script', size: 150, weight: 400 } },
  { label: '레트로 감성', o: { font: 'Black Han Sans', size: 130, weight: 400, color: '#ff6b8b', stroke: '#1f1b2e', strokeW: 8 } },
  { label: 'Hello Summer', o: { font: 'Pacifico', size: 110, weight: 400, color: '#ff9f43' } },
  { label: 'BOLD TITLE', o: { font: 'Montserrat', size: 120, weight: 900, ls: 6 } },
  { label: '고요한 아침', o: { font: 'Noto Serif KR', size: 110, weight: 900 } },
  { label: 'BIG SALE', o: { font: 'Bebas Neue', size: 170, weight: 400, color: '#7b5cf0', ls: 4 } },
  { label: '귀여운 제목', o: { font: 'Jua', size: 120, weight: 400, color: '#3b6cf6' } },
  { label: 'Elegant', o: { font: 'Playfair Display', size: 110, weight: 700, italic: true } },
];
function panelText(box) {
  box.append(h('h4', {}, '텍스트'));
  TEXT_PRESETS.forEach((p) =>
    box.appendChild(h('button', { class: 'text-btn', type: 'button', style: { fontFamily: '"Noto Sans KR"' }, onclick: () => addTextEl(p.text, p.o) }, h('span', { style: p.pv }, p.label)))
  );
  box.appendChild(h('h5', {}, '글꼴 조합'));
  TEXT_COMBOS.forEach((c) =>
    box.appendChild(
      h('button', {
        class: 'text-btn', type: 'button',
        style: { fontFamily: `"${c.o.font}"`, fontSize: '22px', fontWeight: c.o.weight, color: c.o.color || '#1f1b2e', fontStyle: c.o.italic ? 'italic' : 'normal' },
        onclick: () => addTextEl(c.label, c.o),
      }, c.label)
    )
  );
}

async function addFromAsset(id) {
  let d = ASSET_DIM[id];
  if (!d) {
    try {
      const im = await loadImg(S.doc.assets[id]);
      d = ASSET_DIM[id] = { w: im.naturalWidth, h: im.naturalHeight };
    } catch (_) {
      return;
    }
  }
  addImageAsset(id, d.w, d.h);
}
function panelUploads(box) {
  box.append(h('h4', {}, '업로드'));
  const drop = h('div', { class: 'drop' }, '파일을 여기로 끌어다 놓거나\n붙여넣기(Ctrl+V)도 돼요', h('br'), h('button', { class: 'btn primary sm', type: 'button', html: icon('upload', 15) + '파일 선택', onclick: () => pickFile(false) }));
  drop.style.whiteSpace = 'pre-line';
  box.appendChild(drop);
  box.appendChild(h('p', { class: 'panel-hint' }, SUPPORT_TEXT + '. 문서는 페이지로, 사진은 요소로 들어가요. 큰 사진은 자동으로 줄여서 저장해요.'));
  const ids = Object.keys(S.doc.assets);
  if (ids.length) {
    box.appendChild(h('h5', {}, '이 디자인의 이미지'));
    const g = h('div', { class: 'up-grid' });
    ids.forEach((id) => g.appendChild(h('button', { type: 'button', onclick: () => addFromAsset(id) }, h('img', { src: S.doc.assets[id], alt: '' }))));
    box.appendChild(g);
  }
}

function panelBg(box) {
  const page = curPage();
  box.append(h('h4', {}, '페이지 배경'), h('h5', {}, '단색'));
  const sw = h('div', { class: 'swatches' });
  PALETTE.forEach((c) => sw.appendChild(h('button', { class: 'swatch' + (page.bg.fill === c && !page.bg.fill2 && !page.bg.img ? ' on' : ''), type: 'button', style: { background: c }, 'aria-label': c, onclick: () => setBg({ fill: c }) })));
  box.appendChild(sw);
  box.appendChild(h('h5', {}, '그라데이션'));
  const gg = h('div', { class: 'grad-grid' });
  GRADIENTS.forEach(([a, b, ang]) => gg.appendChild(h('button', { type: 'button', style: { background: `linear-gradient(${ang}deg, ${a}, ${b})` }, 'aria-label': `${a} → ${b}`, onclick: () => setBg({ fill: a, fill2: b, angle: ang }) })));
  box.appendChild(gg);
  box.appendChild(h('h5', {}, '이미지'));
  box.appendChild(h('button', { class: 'btn soft sm', type: 'button', html: icon('image', 15) + '배경 이미지 올리기', onclick: () => pickFile(true) }));
  if (page.bg.img) box.appendChild(h('button', { class: 'btn ghost sm', style: { marginLeft: '6px' }, type: 'button', onclick: () => { const b = clone(page.bg); delete b.img; setBg(b); } }, '이미지 제거'));
  box.appendChild(h('h5', {}, '모든 페이지에 적용'));
  box.appendChild(h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { setBg(page.bg, true); toast('모든 페이지에 적용했어요', 'ok'); } }, '지금 배경을 전체에 적용'));
}

function layerLabel(el) {
  if (el.type === 'text') return (el.text || '').replace(/\s+/g, ' ').slice(0, 16) || '텍스트';
  if (el.type === 'image') return '이미지';
  if (el.type === 'media') return el.name || (el.kind === 'audio' ? '오디오' : '영상');
  if (el.type === 'line') return el.arrow && el.arrow !== 'none' ? '화살표' : '선';
  return (SHAPE_LIST.find((s) => s.id === el.type) || { name: '도형' }).name;
}
function panelLayers(box) {
  const page = curPage();
  box.append(h('h4', {}, `레이어 · 페이지 ${S.page + 1}`));
  if (!page.els.length) box.appendChild(h('p', { class: 'panel-hint' }, '아직 요소가 없어요.'));
  let dragId = null;
  [...page.els].reverse().forEach((el) => {
    const ic = el.type === 'text' ? 'text' : el.type === 'image' || el.type === 'media' ? 'image' : 'shapes';
    const row = h('div', { class: 'layer-item' + (S.sel.includes(el.id) ? ' on' : ''), draggable: 'true', dataset: { id: el.id } },
      h('span', { class: 'ticon', html: icon(ic, 14) }),
      h('span', { class: 'lname' }, layerLabel(el)),
      h('button', { class: 'icon-btn', type: 'button', title: el.hidden ? '보이기' : '숨기기', html: icon(el.hidden ? 'eyeOff' : 'eye', 15), onclick: (e) => { e.stopPropagation(); el.hidden = !el.hidden; syncPage(S.page); commit(); redrawOverlay(); } }),
      h('button', { class: 'icon-btn', type: 'button', title: el.locked ? '잠금 해제' : '잠그기', html: icon(el.locked ? 'lock' : 'unlock', 15), onclick: (e) => { e.stopPropagation(); el.locked = !el.locked; syncPage(S.page); commit(); refreshUI(); } })
    );
    row.addEventListener('click', (e) => {
      if (e.shiftKey) setSel([...new Set([...S.sel, ...groupIds(el)])]);
      else setSel(groupIds(el));
    });
    row.addEventListener('dragstart', (e) => { dragId = el.id; e.dataTransfer.setData('text/plain', el.id); e.dataTransfer.effectAllowed = 'move'; });
    row.addEventListener('dragover', (e) => { e.preventDefault(); row.classList.add('drag-over'); });
    row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      row.classList.remove('drag-over');
      if (!dragId || dragId === el.id) return;
      const from = page.els.findIndex((x) => x.id === dragId);
      const to = page.els.findIndex((x) => x.id === el.id);
      if (from < 0 || to < 0) return;
      const [m] = page.els.splice(from, 1);
      page.els.splice(to, 0, m);
      syncPage(S.page);
      commit();
      refreshUI();
    });
    box.appendChild(row);
  });
}

function panelSize(box) {
  box.append(h('h4', {}, '크기 조정'), h('p', { class: 'panel-hint' }, `현재 ${S.doc.w} × ${S.doc.h}px`));
  const keep = h('input', { type: 'checkbox', checked: true });
  const wI = h('input', { class: 'field', type: 'number', value: S.doc.w, min: '50', max: '4000' });
  const hI = h('input', { class: 'field', type: 'number', value: S.doc.h, min: '50', max: '4000' });
  box.appendChild(h('label', { class: 'chk' }, keep, '내용도 함께 크기에 맞게 조정'));
  const list = h('div', { class: 'size-list' });
  PRESETS.forEach((p) => list.appendChild(h('button', { class: 'opt' + (p.w === S.doc.w && p.h === S.doc.h ? ' on' : ''), type: 'button', onclick: () => resizeDoc(p.w, p.h, keep.checked) }, p.name, h('small', {}, `${p.w} × ${p.h}`))));
  box.appendChild(list);
  box.appendChild(h('h5', {}, '직접 입력'));
  box.appendChild(h('div', { class: 'row2' }, wI, hI));
  box.appendChild(h('button', {
    class: 'btn primary sm', style: { marginTop: '10px' }, type: 'button',
    onclick: () => {
      const W = Math.round(+wI.value), HH = Math.round(+hI.value);
      if (!(W >= 50 && W <= 4000 && HH >= 50 && HH <= 4000)) return toast('50 ~ 4000px 사이로 입력해 주세요.', 'error');
      resizeDoc(W, HH, keep.checked);
      renderPanel(true);
    },
  }, '크기 적용'));
}

// ================================================================ 오른쪽 속성창
const toHex = (c) => {
  if (!c || c === 'none' || c === 'transparent') return '#ffffff';
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map((x) => x + x).join('');
  const m = String(c).match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (m) return '#' + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, '0')).join('');
  return '#000000';
};
const alphaOf = (c) => {
  const m = /rgba\([^)]*,\s*([\d.]+)\)/.exec(c || '');
  return m ? +m[1] : 1;
};
const toRgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// ---- 작은 컨트롤 만들기
function row(label, ...kids) {
  return h('div', { class: 'row' }, label ? h('label', {}, label) : null, ...kids);
}
function cRange(label, get, min, max, step, live, done, fmt = (v) => v) {
  const inp = h('input', { type: 'range', min, max, step, value: get() });
  const val = h('span', { class: 'val' }, String(fmt(get())));
  inp.addEventListener('input', () => {
    const v = +inp.value;
    live(v);
    val.textContent = String(fmt(v));
  });
  inp.addEventListener('change', () => done && done());
  return row(label, h('div', { class: 'grow' }, inp), val);
}
function cColor(label, get, live, done, swatches) {
  const inp = h('input', { type: 'color', value: toHex(get()) });
  inp.addEventListener('input', () => live(inp.value));
  inp.addEventListener('change', () => done && done());
  const r = row(label, inp);
  if (!swatches) return r;
  const sw = h('div', { class: 'mini-swatches' });
  PALETTE.forEach((c) => sw.appendChild(h('button', { type: 'button', style: { background: c }, 'aria-label': c, onclick: () => { live(c); inp.value = c; done && done(); } })));
  return h('div', {}, r, sw);
}
function cNum(label, id, get, set, { min, max, step = 1, disabled } = {}) {
  const inp = h('input', { type: 'number', id, value: r1(get()), min, max, step });
  if (disabled) inp.disabled = true;
  inp.addEventListener('input', () => {
    const v = parseFloat(inp.value);
    if (!Number.isNaN(v)) set(v, true);
  });
  inp.addEventListener('change', () => {
    const v = parseFloat(inp.value);
    if (!Number.isNaN(v)) set(v, true);
    commit();
  });
  return h('label', {}, h('span', {}, label), inp);
}
function tb(ic, title, onClick, { on, danger, text, disabled } = {}) {
  const b = h('button', { class: 'tbtn' + (on ? ' on' : '') + (danger ? ' danger' : ''), type: 'button', title, 'aria-label': title, html: (ic ? icon(ic, 16) : '') + (text ? `<span>${text}</span>` : ''), onclick: onClick });
  if (disabled) b.disabled = true;
  return b;
}
const btnRow = (...kids) => h('div', { class: 'btn-row' }, ...kids);
const live = (p) => setProps(p, true);
const done = () => commit();

function renderInspector() {
  insEl.innerHTML = '';
  const root = h('div', { class: 'ins' });
  insEl.appendChild(root);
  const els = selEls();
  if (!els.length) return pageInspector(root);

  const first = els[0];
  const same = (t) => els.every((e) => e.type === t);
  const allText = same('text'), allImg = same('image'), allLine = same('line');
  const allShape = els.every((e) => SHAPE_TYPES.has(e.type));
  const grouped = els.length > 1 && els.every((e) => e.g && e.g === first.g);
  const single = els.length === 1;
  root.appendChild(h('h4', {}, els.length > 1 ? `${els.length}개 선택됨` : allText ? '텍스트' : allImg ? '이미지' : allLine ? '선' : '도형'));

  // 빠른 동작
  const acts = [
    tb('copy', '복제 (Ctrl+D)', dupSel),
    tb('trash', '삭제 (Delete)', deleteSel, { danger: true }),
    tb(els.every((e) => e.locked) ? 'lock' : 'unlock', '잠금 / 해제', toggleLock, { on: els.every((e) => e.locked) }),
  ];
  if (!allText) acts.push(tb('flip', '좌우 반전', flipSel, { on: els.every((e) => e.flip) }));
  if (els.length > 1 || first.g) acts.push(tb('group', grouped || (single && first.g) ? '그룹 해제 (Ctrl+Shift+G)' : '그룹 (Ctrl+G)', grouped || (single && first.g) ? ungroupSel : groupSel, { text: grouped || (single && first.g) ? '해제' : '그룹' }));
  root.appendChild(btnRow(...acts));

  // 위치/크기
  if (single) {
    root.appendChild(h('h6', {}, '위치 · 크기'));
    root.appendChild(h('div', { class: 'pos-grid' },
      cNum('X', 'pf-x', () => first.x, (v) => live({ x: v })),
      cNum('Y', 'pf-y', () => first.y, (v) => live({ y: v })),
      cNum('W', 'pf-w', () => first.w, (v) => live({ w: Math.max(5, v) })),
      cNum('H', 'pf-h', () => first.h, (v) => live({ h: Math.max(5, v) }), { disabled: allText || allLine }),
      cNum('∠', 'pf-r', () => first.rot || 0, (v) => live({ rot: v }))
    ));
  }

  // 정렬 / 순서
  root.appendChild(h('h6', {}, single ? '페이지에 정렬' : '선택 영역에 정렬'));
  root.appendChild(btnRow(
    tb('oL', '왼쪽', () => alignSel('l')), tb('oCH', '가운데', () => alignSel('ch')), tb('oR', '오른쪽', () => alignSel('r')),
    tb('oT', '위', () => alignSel('t')), tb('oCV', '중간', () => alignSel('cv')), tb('oB', '아래', () => alignSel('b'))
  ));
  root.appendChild(h('h6', {}, '순서'));
  root.appendChild(btnRow(
    tb('toFront', '맨 앞으로', () => moveZ('front'), { text: '맨 앞' }), tb('up', '앞으로', () => moveZ('up')),
    tb('down', '뒤로', () => moveZ('down')), tb('toBack', '맨 뒤로', () => moveZ('back'), { text: '맨 뒤' })
  ));

  // ---------- 텍스트
  if (allText) {
    root.appendChild(h('h6', {}, '글자'));
    if (single) {
      const ta = h('textarea', { id: 'insText', rows: '3' });
      ta.value = first.text;
      ta.addEventListener('input', () => live({ text: ta.value }));
      ta.addEventListener('change', done);
      root.appendChild(ta);
    }
    const sel = h('select', {});
    FONTS.forEach((f) => sel.appendChild(h('option', { value: f.name, selected: f.name === first.font, style: { fontFamily: `"${f.name}"` } }, f.label)));
    sel.addEventListener('change', () => setProps({ font: sel.value }));
    root.appendChild(row('글꼴', h('div', { class: 'grow' }, sel)));
    const size = h('input', { type: 'number', min: '6', max: '800', value: r1(first.size) });
    size.addEventListener('input', () => { const v = parseFloat(size.value); if (v >= 6) live({ size: v }); });
    size.addEventListener('change', done);
    root.appendChild(row('크기', h('div', { class: 'grow' }, size)));
    root.appendChild(btnRow(
      tb('bold', '굵게', () => { setProps({ weight: first.weight >= 700 ? 400 : 700 }); renderInspector(); }, { on: first.weight >= 700 }),
      tb('italic', '기울임', () => { setProps({ italic: !first.italic }); renderInspector(); }, { on: first.italic }),
      tb('underline', '밑줄', () => { setProps({ underline: !first.underline }); renderInspector(); }, { on: first.underline }),
      tb('alignL', '왼쪽 정렬', () => { setProps({ align: 'left' }); renderInspector(); }, { on: first.align === 'left' || !first.align }),
      tb('alignC', '가운데 정렬', () => { setProps({ align: 'center' }); renderInspector(); }, { on: first.align === 'center' }),
      tb('alignR', '오른쪽 정렬', () => { setProps({ align: 'right' }); renderInspector(); }, { on: first.align === 'right' })
    ));
    root.appendChild(cColor('글자색', () => first.color, (v) => live({ color: v }), done, true));
    root.appendChild(cRange('줄 간격', () => first.lh || 1.25, 0.8, 2.5, 0.05, (v) => live({ lh: v }), done, (v) => (+v).toFixed(2)));
    root.appendChild(cRange('자간', () => first.ls || 0, -10, 60, 1, (v) => live({ ls: v }), done));
    root.appendChild(cRange('외곽선', () => first.strokeW || 0, 0, 30, 1, (v) => live({ strokeW: v }), done));
    if ((first.strokeW || 0) > 0) root.appendChild(cColor('외곽선색', () => first.stroke, (v) => live({ stroke: v }), done));
  }

  // ---------- 도형
  if (allShape) {
    root.appendChild(h('h6', {}, '도형'));
    const noFill = !first.fill || first.fill === 'none';
    root.appendChild(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: noFill, onchange: (e) => { setProps({ fill: e.target.checked ? 'none' : (first.fill2 || '#7b5cf0') }); renderInspector(); } }), '채우기 없음'));
    if (!noFill) {
      root.appendChild(cColor(first.fill2 ? '색 1' : '채우기', () => first.fill, (v) => live({ fill: v }), done, !first.fill2));
      root.appendChild(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!first.fill2, onchange: (e) => { setProps(e.target.checked ? { fill2: '#ff6b8b', angle: first.angle ?? 135 } : { fill2: undefined }); els.forEach((x) => { if (!e.target.checked) delete x.fill2; }); syncSel(); renderInspector(); } }), '그라데이션'));
      if (first.fill2) {
        root.appendChild(cColor('색 2', () => first.fill2, (v) => live({ fill2: v }), done));
        root.appendChild(cRange('각도', () => first.angle ?? 135, 0, 360, 5, (v) => live({ angle: v }), done, (v) => v + '°'));
      }
    }
    root.appendChild(cRange('테두리', () => first.strokeW || 0, 0, 60, 1, (v) => live({ strokeW: v }), done));
    if ((first.strokeW || 0) > 0) root.appendChild(cColor('테두리색', () => first.stroke, (v) => live({ stroke: v }), done));
    if (els.every((e) => e.type === 'rect' || e.type === 'round')) root.appendChild(cRange('둥글기', () => Math.round((first.rr || 0) * 100), 0, 100, 1, (v) => live({ rr: v / 100 }), done, (v) => v + '%'));
    if (els.every((e) => e.type === 'ring')) root.appendChild(cRange('두께', () => Math.round((first.ring || 0.3) * 100), 5, 48, 1, (v) => live({ ring: v / 100 }), done, (v) => v + '%'));
  }

  // ---------- 선
  if (allLine) {
    root.appendChild(h('h6', {}, '선'));
    root.appendChild(cColor('색', () => first.stroke, (v) => live({ stroke: v }), done, true));
    root.appendChild(cRange('굵기', () => first.strokeW || 6, 1, 60, 1, (v) => live({ strokeW: v, h: Math.max(24, v * 4) }), done));
    const dash = h('select', {}, ...[['solid', '실선'], ['dashed', '점선'], ['dotted', '도트']].map(([v, t]) => h('option', { value: v, selected: (first.dash || 'solid') === v }, t)));
    dash.addEventListener('change', () => setProps({ dash: dash.value }));
    root.appendChild(row('모양', h('div', { class: 'grow' }, dash)));
    const ar = h('select', {}, ...[['none', '없음'], ['end', '끝에 화살표'], ['both', '양쪽 화살표']].map(([v, t]) => h('option', { value: v, selected: (first.arrow || 'none') === v }, t)));
    ar.addEventListener('change', () => setProps({ arrow: ar.value }));
    root.appendChild(row('화살표', h('div', { class: 'grow' }, ar)));
  }

  // ---------- 오디오 / 비디오
  if (same('media')) {
    root.appendChild(h('h6', {}, first.kind === 'audio' ? '오디오' : '영상'));
    const srcUrl = S.doc.assets[first.media];
    if (srcUrl && single) {
      const pl = h(first.kind === 'audio' ? 'audio' : 'video', { controls: true, src: srcUrl, style: { width: '100%', borderRadius: '8px' } });
      root.appendChild(pl);
    }
    root.appendChild(h('p', { class: 'hint' }, '디자인 안에서는 미리보기 이미지로 보이고, 공유 링크에서 재생돼요. PNG·PDF로 내보내면 첫 화면만 담겨요.'));
    root.appendChild(cRange('둥글기', () => Math.round((first.rr || 0) * 100), 0, 100, 1, (v) => live({ rr: v / 100 }), done, (v) => v + '%'));
  }

  // ---------- 이미지
  if (allImg) {
    root.appendChild(h('h6', {}, '이미지'));
    root.appendChild(btnRow(
      tb(null, '꽉 채우기', () => { setProps({ fit: 'cover' }); renderInspector(); }, { text: '꽉 채우기', on: (first.fit || 'cover') === 'cover' }),
      tb(null, '맞추기', () => { setProps({ fit: 'contain' }); renderInspector(); }, { text: '맞추기', on: first.fit === 'contain' })
    ));
    root.appendChild(cRange('둥글기', () => Math.round((first.rr || 0) * 100), 0, 100, 1, (v) => live({ rr: v / 100 }), done, (v) => v + '%'));
    const f = () => ({ b: 100, c: 100, s: 100, bl: 0, g: 0, ...(first.filt || {}) });
    const setF = (k) => (v) => live({ filt: { ...f(), [k]: v } });
    root.appendChild(cRange('밝기', () => f().b, 0, 200, 1, setF('b'), done, (v) => v + '%'));
    root.appendChild(cRange('대비', () => f().c, 0, 200, 1, setF('c'), done, (v) => v + '%'));
    root.appendChild(cRange('채도', () => f().s, 0, 200, 1, setF('s'), done, (v) => v + '%'));
    root.appendChild(cRange('흑백', () => f().g, 0, 100, 1, setF('g'), done, (v) => v + '%'));
    root.appendChild(cRange('흐림', () => f().bl, 0, 20, 1, setF('bl'), done, (v) => v + 'px'));
    root.appendChild(btnRow(tb(null, '보정 초기화', () => { setProps({ filt: { b: 100, c: 100, s: 100, bl: 0, g: 0 } }); renderInspector(); }, { text: '보정 초기화' })));
  }

  // ---------- 공통: 투명도 / 그림자
  root.appendChild(h('h6', {}, '효과'));
  root.appendChild(cRange('투명도', () => Math.round((first.opacity ?? 1) * 100), 0, 100, 1, (v) => live({ opacity: v / 100 }), done, (v) => v + '%'));
  const hasSh = els.every((e) => e.shadow);
  root.appendChild(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: hasSh, onchange: (e) => {
    selEls().forEach((x) => { if (e.target.checked) x.shadow = { x: 0, y: 8, blur: 16, color: 'rgba(0,0,0,0.3)' }; else delete x.shadow; });
    syncSel(); commit(); renderInspector();
  } }), '그림자'));
  if (hasSh) {
    const sh = () => first.shadow;
    const apply = (k) => (v) => { selEls().forEach((x) => (x.shadow = { ...x.shadow, [k]: v })); syncSel(); };
    root.appendChild(cRange('X', () => sh().x, -80, 80, 1, apply('x'), done));
    root.appendChild(cRange('Y', () => sh().y, -80, 80, 1, apply('y'), done));
    root.appendChild(cRange('흐림', () => sh().blur, 0, 100, 1, apply('blur'), done));
    const col = h('input', { type: 'color', value: toHex(sh().color) });
    const alpha = h('input', { type: 'range', min: '0', max: '100', value: Math.round(alphaOf(sh().color) * 100) });
    const upd = () => { apply('color')(toRgba(col.value, +alpha.value / 100)); };
    col.addEventListener('input', upd);
    alpha.addEventListener('input', upd);
    col.addEventListener('change', done);
    alpha.addEventListener('change', done);
    root.appendChild(row('색', col, h('div', { class: 'grow' }, alpha)));
  }
}

function pageInspector(root) {
  const page = curPage();
  root.appendChild(h('h4', {}, `페이지 ${S.page + 1}`));
  root.appendChild(h('p', { class: 'empty-note' }, '요소를 눌러 선택하면 속성을 바꿀 수 있어요. 빈 곳을 드래그하면 여러 개를 한 번에 선택해요.'));
  root.appendChild(h('h6', {}, '배경'));
  const bgLive = (p) => { Object.assign(page.bg, p); syncPage(S.page); };
  root.appendChild(cColor(page.bg.fill2 ? '색 1' : '배경색', () => page.bg.fill, (v) => bgLive({ fill: v }), done, !page.bg.fill2));
  root.appendChild(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!page.bg.fill2, onchange: (e) => {
    if (e.target.checked) Object.assign(page.bg, { fill2: '#ff6b8b', angle: page.bg.angle ?? 135 });
    else { delete page.bg.fill2; }
    syncPage(S.page); commit(); renderInspector();
  } }), '그라데이션'));
  if (page.bg.fill2) {
    root.appendChild(cColor('색 2', () => page.bg.fill2, (v) => bgLive({ fill2: v }), done));
    root.appendChild(cRange('각도', () => page.bg.angle ?? 135, 0, 360, 5, (v) => bgLive({ angle: v }), done, (v) => v + '°'));
  }
  root.appendChild(btnRow(
    tb('image', '배경 이미지', () => pickFile(true), { text: '배경 이미지' }),
    page.bg.img ? tb('x', '이미지 제거', () => { const b = clone(page.bg); delete b.img; setBg(b); }, { text: '제거' }) : null
  ));
  root.appendChild(h('h6', {}, '캔버스'));
  root.appendChild(h('p', { class: 'empty-note' }, `${S.doc.w} × ${S.doc.h}px`));
  root.appendChild(btnRow(tb('resize', '크기 조정', () => { S.tab = 'size'; collapsed = false; bodyEl.classList.remove('no-panel'); buildRail(); renderPanel(); }, { text: '크기 조정' })));
}

// ================================================================ 상단바
let openPop = null;
function closePop() {
  if (openPop) openPop.remove();
  openPop = null;
}
document.addEventListener('pointerdown', (e) => {
  if (openPop && !openPop.contains(e.target) && !e.target.closest('[data-popbtn]')) closePop();
});
function popAt(anchor, items) {
  closePop();
  const r = anchor.getBoundingClientRect();
  const pop = h('div', { class: 'pop', style: { position: 'fixed' } }, ...items);
  document.body.appendChild(pop);
  const w = pop.offsetWidth;
  pop.style.top = r.bottom + 6 + 'px';
  pop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
  openPop = pop;
}

async function leaveTo(url) {
  if (S.editing) commitEdit();
  if (S.dirty || S.saving) {
    toast('저장하는 중…');
    S.dirty = true;
    await save(true);
    let n = 0;
    while (S.saving && n++ < 50) await new Promise((r) => setTimeout(r, 100));
  }
  S.dirty = false;
  location.href = url;
}

function buildTop() {
  topEl.innerHTML = '';
  const back = h('a', { class: 'icon-btn', href: '/pal-canva/dashboard/', title: '내 디자인으로', 'aria-label': '내 디자인으로', html: icon('back', 20) });
  back.addEventListener('click', (e) => {
    e.preventDefault();
    leaveTo('/pal-canva/dashboard/');
  });
  const title = h('input', { class: 'ed-title', id: 'titleInput', type: 'text', value: S.doc.title, maxlength: '60', 'aria-label': '디자인 이름' });
  title.addEventListener('change', () => {
    S.doc.title = title.value.trim().slice(0, 60) || '제목 없는 디자인';
    title.value = S.doc.title;
    document.title = `${S.doc.title} – PAL Design`;
    markDirty();
  });
  title.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') title.blur();
  });
  const avatar = h('button', { class: 'avatar', type: 'button', 'aria-label': '내 계정', 'data-popbtn': '1' });
  if (user.photoURL) avatar.appendChild(h('img', { src: user.photoURL, alt: '', referrerpolicy: 'no-referrer' }));
  else avatar.textContent = userInitial(user);
  avatar.onclick = () =>
    popAt(avatar, [
      h('div', { class: 'who' }, user.email || user.displayName || ''),
      h('button', { html: icon('file', 16) + '내 디자인', onclick: () => leaveTo('/pal-canva/dashboard/') }),
      h('button', { html: icon('logout', 16) + '로그아웃', onclick: async () => { await save(true); await authApi.signOut(); location.href = '/pal-canva/'; } }),
    ]);

  topEl.append(
    back,
    h('span', { class: 'brand-mark hide-sm', title: 'PAL Design' }, 'P'),
    title,
    h('span', { class: 'spacer' }),
    h('span', { id: 'saveState', class: 'save-state hide-sm' }),
    h('button', { class: 'icon-btn', id: 'undoBtn', type: 'button', title: '실행 취소 (Ctrl+Z)', 'aria-label': '실행 취소', html: icon('undo', 18), onclick: undo }),
    h('button', { class: 'icon-btn', id: 'redoBtn', type: 'button', title: '다시 실행 (Ctrl+Shift+Z)', 'aria-label': '다시 실행', html: icon('redo', 18), onclick: redo }),
    h('span', { class: 'sep hide-sm' }),
    h('div', { class: 'zoom-box hide-sm' },
      h('button', { class: 'icon-btn', type: 'button', title: '축소', 'aria-label': '축소', html: icon('zoomOut', 16), onclick: () => setZoom(S.zoom / 1.15) }),
      h('span', { id: 'zoomLabel', title: '화면에 맞추기', onclick: fitZoom }, '100%'),
      h('button', { class: 'icon-btn', type: 'button', title: '확대', 'aria-label': '확대', html: icon('zoomIn', 16), onclick: () => setZoom(S.zoom * 1.15) })
    ),
    h('span', { class: 'sep hide-sm' }),
    h('button', { class: 'btn ghost sm', type: 'button', html: icon('share', 16) + '<span class="hide-sm">공유</span>', onclick: openShare }),
    h('button', { class: 'btn primary sm', type: 'button', html: icon('download', 16) + '<span class="hide-sm">다운로드</span>', onclick: () => { if (S.editing) commitEdit(); showExportModal(S.doc, S.page); } }),
    avatar
  );
  setSaveState(S.saveLabel);
}
function updateTopState() {
  const u = $('#undoBtn'), r = $('#redoBtn');
  if (u) u.disabled = S.hi <= 0, (u.style.opacity = S.hi <= 0 ? '0.35' : '');
  if (r) r.disabled = S.hi >= S.hist.length - 1, (r.style.opacity = S.hi >= S.hist.length - 1 ? '0.35' : '');
}

// ---------------------------------------------------------------- 공유
async function openShare() {
  if (S.editing) commitEdit();
  const body = h('div', {});
  modal({ title: '공유', body, width: 480 });
  const draw = () => {
    body.innerHTML = '';
    if (S.shareId) {
      const url = store.shareUrl(S.shareId);
      const input = h('input', { class: 'field', type: 'text', readonly: true, value: url });
      input.addEventListener('focus', () => input.select());
      body.append(
        h('p', { class: 'modal-text' }, '링크를 아는 사람은 누구나 이 디자인을 볼 수 있어요. 내용을 수정하면 링크의 디자인도 자동으로 업데이트돼요.'),
        h('div', { class: 'copybox' }, input, h('button', { class: 'btn primary', type: 'button', onclick: async () => ((await copyText(url)) ? toast('링크를 복사했어요', 'ok') : toast('복사하지 못했어요. 직접 선택해서 복사해 주세요.', 'error')) }, '복사')),
        h('p', { class: 'hint' }, '보는 사람은 다운로드하거나 자기 계정으로 복사해서 편집할 수 있어요.'),
        h('div', { style: { marginTop: '16px' } }, h('button', {
          class: 'btn ghost sm', type: 'button',
          onclick: async () => {
            if (!(await confirmBox('공유 중단', '링크가 즉시 닫히고, 링크를 가진 사람은 더 이상 볼 수 없어요.', '공유 중단', true))) return;
            try {
              await store.unpublishShare(user.uid, designId, S.shareId);
              S.shareId = null;
              toast('공유를 중단했어요');
              draw();
            } catch (e) {
              toast('공유를 중단하지 못했어요.', 'error');
            }
          },
        }, '공유 중단'))
      );
    } else {
      body.append(
        h('p', { class: 'modal-text' }, '공유 링크를 만들면 로그인하지 않은 사람도 이 디자인을 볼 수 있어요. 언제든 공유를 중단할 수 있어요.'),
        h('button', {
          class: 'btn primary', type: 'button',
          onclick: async (e) => {
            const b = e.currentTarget;
            b.disabled = true;
            b.textContent = '만드는 중…';
            try {
              S.dirty = true;
              await save(true);
              S.shareId = await store.publishShare(user.uid, designId, S.doc, null);
              draw();
            } catch (err) {
              console.error(err);
              toast('공유 링크를 만들지 못했어요.', 'error');
              b.disabled = false;
              b.textContent = '공유 링크 만들기';
            }
          },
        }, '공유 링크 만들기')
      );
    }
  };
  draw();
}

// ================================================================ 화면 갱신 / 단축키
function refreshUI() {
  redrawOverlay();
  renderInspector();
  if (!collapsed && (S.tab === 'layers' || S.tab === 'size' || S.tab === 'bg')) renderPanel(true);
  updateTopState();
}

const commitNudge = debounce(() => commit(), 450);
document.addEventListener('keydown', (e) => {
  const typing = e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"],[contenteditable="plaintext-only"]');
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (mod && k === 's') {
    e.preventDefault();
    save(true);
    return;
  }
  if (typing || document.querySelector('.modal-overlay')) return;
  if (mod) {
    if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (k === 'y') { e.preventDefault(); redo(); }
    else if (k === 'c') { copySel(); }
    else if (k === 'x') { if (copySel()) { e.preventDefault(); deleteSel(); } }
    else if (k === 'd') { e.preventDefault(); dupSel(); }
    else if (k === 'a') { e.preventDefault(); setSel(curPage().els.filter((x) => !x.hidden && !x.locked).map((x) => x.id)); }
    else if (k === 'g') { e.preventDefault(); e.shiftKey ? ungroupSel() : groupSel(); }
    else if (k === '=' || k === '+') { e.preventDefault(); setZoom(S.zoom * 1.15); }
    else if (k === '-') { e.preventDefault(); setZoom(S.zoom / 1.15); }
    else if (k === '0') { e.preventDefault(); fitZoom(); }
    else if (k === ']') { e.preventDefault(); moveZ(e.shiftKey ? 'front' : 'up'); }
    else if (k === '[') { e.preventDefault(); moveZ(e.shiftKey ? 'back' : 'down'); }
    return;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (S.sel.length) {
      e.preventDefault();
      deleteSel();
    }
  } else if (e.key === 'Escape') {
    if (S.sel.length) setSel([]);
  } else if (e.key === 'Enter') {
    const els = selEls();
    if (els.length === 1 && els[0].type === 'text') {
      e.preventDefault();
      startEdit(els[0].id);
    }
  } else if (e.key.startsWith('Arrow')) {
    const els = selEls().filter((x) => !x.locked);
    if (!els.length) return;
    e.preventDefault();
    const st = e.shiftKey ? 10 : 1;
    const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0;
    const dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
    els.forEach((x) => {
      x.x = r1(x.x + dx);
      x.y = r1(x.y + dy);
    });
    syncSel();
    redrawOverlay();
    updatePosFields();
    commitNudge();
  }
});

// ================================================================ 시작
function init() {
  document.title = `${S.doc.title} – PAL Design`;
  collapsed = window.innerWidth <= 820;
  bodyEl.classList.toggle('no-panel', collapsed);
  S.tab = S.doc.pages.every((p) => !p.els.length) ? 'templates' : 'elements';
  buildTop();
  buildRail();
  renderPanel();
  buildPages();
  fitZoom();
  S.hist = [snapshot()];
  S.hi = 0;
  updateTopState();
  renderInspector();
  setSaveState('saved');
  setTimeout(fitZoom, 60);
}
init();

// PAL 콘솔 공용 도우미: DOM 만들기 · 서식 · 차트 · 모달 · 토스트
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'value') el.value = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  (function add(list) {
    for (const c of list) {
      if (c == null || c === false) continue;
      if (Array.isArray(c)) add(c);
      else el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
  })(kids);
  return el;
}
export const svg = (tag, attrs, ...kids) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  kids.forEach((c) => c != null && el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
  return el;
};

export const n = (v) => Number(v || 0).toLocaleString('ko-KR');
export const fmtTime = (ts) => { try { return new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ts)); } catch (e) { return String(ts); } };
export const ago = (ts) => {
  if (!ts) return '';
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전'; if (s < 86400 * 30) return Math.floor(s / 86400) + '일 전';
  return new Date(ts).toLocaleDateString('ko-KR');
};
export const bytes = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB');
// 한국 시간 기준 YYYYMMDD (js/pal-analytics.js 와 같은 규칙)
export const dayKey = (t) => { const d = new Date(t + 9 * 3600e3); return d.getUTCFullYear() + ('0' + (d.getUTCMonth() + 1)).slice(-2) + ('0' + d.getUTCDate()).slice(-2); };
export const dayLabel = (k) => k.slice(4, 6) + '/' + k.slice(6, 8);
export const lastDays = (cnt) => { const out = []; for (let i = cnt - 1; i >= 0; i--) out.push(dayKey(Date.now() - i * 86400e3)); return out; };

let toastTimer;
export function toast(msg, kind) {
  const t = $('#toast'); t.textContent = msg; t.dataset.k = kind || ''; t.classList.add('is-on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('is-on'), kind === 'err' ? 5200 : 2600);
}

// 모달: modal({title, body(Node), actions:[{text, primary, danger, onclick(close)}]}) → close()
export function modal({ title, body, actions }) {
  const root = $('#modal');
  $('#m-title').textContent = title || '';
  const b = $('#m-body'); b.textContent = ''; if (body) b.appendChild(typeof body === 'string' ? h('p', { text: body }) : body);
  const a = $('#m-actions'); a.textContent = '';
  const close = () => { root.hidden = true; document.removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  (actions || [{ text: '닫기' }]).forEach((x) => a.appendChild(h('button', { type: 'button', class: 'btn' + (x.primary ? ' btn-primary' : '') + (x.danger ? ' danger' : ''), text: x.text, onclick: () => (x.onclick ? x.onclick(close) : close()) })));
  root.onmousedown = (e) => { if (e.target === root) close(); };
  document.addEventListener('keydown', onKey, true);
  root.hidden = false;
  return close;
}
export const confirmBox = (title, message, okText = '확인', danger = false) => new Promise((res) => {
  modal({ title, body: message, actions: [{ text: '취소', onclick: (c) => { c(); res(false); } }, { text: okText, primary: !danger, danger, onclick: (c) => { c(); res(true); } }] });
});

// ---- 차트 (외부 라이브러리 없이 SVG) ----
export const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)'];
// series: [{label, values:[...]}] labels: x축 이름들
export function lineChart(labels, series, { height = 220 } = {}) {
  const W = 640, H = height, L = 38, R = 24, T = 12, B = 26;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const nice = (m) => { const p = Math.pow(10, Math.floor(Math.log10(m))); const f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
  const top = nice(max);
  const x = (i) => L + (labels.length <= 1 ? 0 : (i * (W - L - R)) / (labels.length - 1));
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const el = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
  for (let i = 0; i <= 4; i++) {
    const v = (top / 4) * i, yy = y(v);
    el.appendChild(svg('line', { x1: L, x2: W - R, y1: yy, y2: yy, class: 'grid-l' }));
    el.appendChild(svg('text', { x: L - 6, y: yy + 4, 'text-anchor': 'end' }, n(Math.round(v))));
  }
  const step = Math.ceil(labels.length / 8);
  labels.forEach((lb, i) => { if (i % step === 0 || i === labels.length - 1) el.appendChild(svg('text', { x: x(i), y: H - 8, 'text-anchor': 'middle' }, lb)); });
  series.forEach((s, si) => {
    const col = COLORS[si % COLORS.length];
    const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    if (si === 0) el.appendChild(svg('polygon', { points: `${x(0)},${y(0)} ${pts.join(' ')} ${x(s.values.length - 1)},${y(0)}`, fill: col, opacity: '.10' }));
    el.appendChild(svg('polyline', { points: pts.join(' '), fill: 'none', stroke: col, 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    s.values.forEach((v, i) => { const c = svg('circle', { cx: x(i), cy: y(v), r: labels.length > 20 ? 1.8 : 3, fill: col }); c.appendChild(svg('title', {}, `${labels[i]} · ${s.label}: ${n(v)}`)); el.appendChild(c); });
  });
  const wrap = h('div', null, el, h('div', { class: 'legend' }, series.map((s, i) => h('span', null, h('i', { style: 'background:' + COLORS[i % COLORS.length] }), s.label))));
  return wrap;
}
export function barChart(labels, values, { height = 160, color = 'var(--c1)' } = {}) {
  const W = 640, H = height, L = 30, B = 22, T = 8, max = Math.max(1, ...values);
  const el = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
  const bw = (W - L) / values.length;
  values.forEach((v, i) => {
    const bh = ((H - T - B) * v) / max;
    const r = svg('rect', { x: L + i * bw + 2, y: H - B - bh, width: Math.max(2, bw - 4), height: Math.max(v ? 2 : 0, bh), rx: 3, fill: color });
    r.appendChild(svg('title', {}, `${labels[i]}: ${n(v)}`)); el.appendChild(r);
    if (values.length <= 31 ? i % Math.ceil(values.length / 12) === 0 : i % 3 === 0) el.appendChild(svg('text', { x: L + i * bw + bw / 2, y: H - 6, 'text-anchor': 'middle' }, labels[i]));
  });
  el.appendChild(svg('text', { x: L - 4, y: T + 8, 'text-anchor': 'end' }, n(max)));
  return el;
}
// 가로 막대 목록: rows [{name, value}]
export function rankList(rows, { total, empty = '데이터가 없어요' } = {}) {
  if (!rows.length) return h('p', { class: 'empty', text: empty });
  const sum = total || rows.reduce((a, r) => a + r.value, 0) || 1, max = Math.max(...rows.map((r) => r.value)) || 1;
  return h('table', { class: 't' }, h('tbody', null, rows.map((r) => h('tr', null,
    h('td', { text: r.name, style: 'max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', title: r.name }),
    h('td', { style: 'width:34%' }, h('div', { class: 'bar' }, h('i', { style: `width:${Math.max(2, (r.value / max) * 100)}%` }))),
    h('td', { class: 'num', text: n(r.value) }), h('td', { class: 'num', style: 'color:var(--faint)', text: Math.round((r.value / sum) * 100) + '%' })))));
}
export const stat = (label, value, sub, tone) => h('div', { class: 'stat' + (tone ? ' ' + tone : '') }, h('small', { text: label }), h('b', { text: String(value) }), sub ? h('em', { text: sub }) : null);
export const page = (title, sub, ...actions) => h('div', { class: 'page-h' }, h('h2', { text: title }), h('span', { class: 'grow' }), actions, sub ? h('p', { class: 'sub', text: sub }) : null);
export const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast('복사했어요'); } catch (e) { toast('복사하지 못했어요', 'err'); } };

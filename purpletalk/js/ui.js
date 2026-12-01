// PAL PurpleTalk — UI 도우미 (DOM 빌더 · 아이콘 · 토스트 · 대화상자 · 시트 · 서식 · 이미지 처리 · 소리)
const SVG = 'http://www.w3.org/2000/svg';
// replaceChildren/append/prepend 에 null · false 가 섞여 들어오면 브라우저가 "null" 글자로 넣어요 → 빈 값은 걸러 내고 배열은 펼쳐요
for (const m of ['replaceChildren', 'append', 'prepend']) { const orig = Element.prototype[m]; Element.prototype[m] = function (...a) { return orig.apply(this, a.flat(Infinity).filter((x) => x != null && x !== false)); }; }

export function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k of Object.keys(attrs)) {
    const v = attrs[k]; if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, ''); else e.setAttribute(k, v);
  }
  (function add(list) { for (const c of list) { if (c == null || c === false) continue; if (Array.isArray(c)) add(c); else e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); } })(kids);
  return e;
}
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
export const mount = (el, ...kids) => { clear(el); kids.flat().forEach((k) => k && el.appendChild(k)); return el; };

// ---------- 아이콘 (24px 선 아이콘) ----------
const P = {
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  users: 'M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.5 4.2a3.5 3.5 0 0 1 0 6.6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  userPlus: 'M15 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 3 18.5V20M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19 8v6M16 11h6',
  hash: 'M5 9h14M5 15h14M10 3L8 21M16 3l-2 18',
  megaphone: 'M3 11v2a1 1 0 0 0 1 1h3l8 4V6L7 10H4a1 1 0 0 0-1 1zM19 9a4 4 0 0 1 0 6',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
  clip: 'M21 11l-9 9a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01',
  image: 'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z',
  phoneOff: 'M10.7 13.3a16 16 0 0 1-2.7-3.4l1.3-1.3a2 2 0 0 0 .5-2.1c-.3-.9-.6-1.8-.7-2.8A2 2 0 0 0 7.1 2h-3A2 2 0 0 0 2.1 4.2 19.8 19.8 0 0 0 5.2 12.8M16 16.5a16 16 0 0 0 3 1.3 2 2 0 0 0 1.7-2M22 2L2 22',
  video: 'M23 7l-7 5 7 5V7zM14 5H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z',
  videoOff: 'M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.7 0H14a2 2 0 0 1 2 2v3.3l1 1L23 7v10M1 1l22 22',
  mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM19 11a7 7 0 0 1-14 0M12 18v4M8 22h8',
  micOff: 'M1 1l22 22M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V6a3 3 0 0 0-5.9-.8M19 11a7 7 0 0 1-1.1 3.8M5 11a7 7 0 0 0 11 5.7M12 18v4M8 22h8',
  screen: 'M20 3H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zM8 21h8M12 17v4',
  flip: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  share: 'M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13',
  copy: 'M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  reply: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 6 6v3',
  forward: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0-6 6v3',
  trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z',
  check: 'M20 6L9 17l-5-5',
  x: 'M18 6L6 18M6 6l12 12',
  back: 'M15 18l-6-6 6-6',
  more: 'M12 12h.01M19 12h.01M5 12h.01',
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2z',
  lock: 'M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM7 11V7a5 5 0 0 1 10 0v4',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  pin: 'M12 17v5M9 3h6l-1 7 3 3H7l3-3-1-7z',
  flag: 'M4 22V4M4 4h12l-2 4 2 4H4',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16v-4M12 8h.01',
  install: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v10M9.5 9.5C9.5 8.4 10.6 8 12 8s2.5.5 2.5 1.6c0 2.4-5 1.2-5 3.8 0 1.1 1.1 1.6 2.5 1.6s2.5-.5 2.5-1.6',
  palette: 'M12 22a10 10 0 1 1 10-10c0 2.5-2 3-4 3h-2a2 2 0 0 0-1.5 3.3c.3.4.5.8.5 1.2 0 1.4-1.5 2.5-3 2.5zM7.5 11h.01M10 7h.01M15 7h.01M17.5 11h.01',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  camera: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  volume: 'M11 5L6 9H2v6h4l5 4V5zM19 5a9 9 0 0 1 0 14M15.5 8.5a5 5 0 0 1 0 7',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14zM20 17v4H6.5',
  cap: 'M22 10L12 5 2 10l10 5 10-5zM6 12v5c3 3 9 3 12 0v-5',
  ball: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18M3 12h18',
  game: 'M6 12h4M8 10v4M15 13h.01M18 11h.01M17.3 5H6.7a4 4 0 0 0-3.9 3.2L2 15a3 3 0 0 0 5 2l1-1.5h8L17 17a3 3 0 0 0 5-2l-.8-6.8A4 4 0 0 0 17.3 5z',
  music: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  leaf: 'M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10zM2 21c0-3 1.9-5.4 5.5-7',
  rocket: 'M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2M12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22 22 0 0 1-4 2zM9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5',
  cup: 'M18 8h1a4 4 0 0 1 0 8h-1M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8zM6 1v3M10 1v3M14 1v3',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z',
  flask: 'M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3',
  bulb: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z',
  bolt: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
  rec: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  cc: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM10.5 10a2.5 2.5 0 1 0 0 4M17.5 10a2.5 2.5 0 1 0 0 4',
  wand: 'M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8L19 13M17.8 6.2L19 5M3 21l9-9M12.2 6.2L11 5',
  keypad: 'M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  speaker: 'M11 5L6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14',
  speakerOff: 'M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6',
  headset: 'M3 14v-2a9 9 0 0 1 18 0v2M3 14h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2v-3zM21 14h-3a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h1a2 2 0 0 0 2-2v-3z',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 15-3.4L23 10M1 14l4.5 4.4A9 9 0 0 0 20.5 15'
};
export function icon(name, size = 20, cls = '') {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'ic' + (cls ? ' ' + cls : ''));
  const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', P[name] || P.info); s.appendChild(p);
  return s;
}
export const ic = icon;
export const btn = (label, cls, onclick, extra) => h('button', Object.assign({ type: 'button', class: 'btn ' + (cls || ''), onclick }, extra || {}), label);
export const iconBtn = (name, label, onclick, cls = '', size = 20) => h('button', { type: 'button', class: 'ibtn ' + cls, 'aria-label': label, title: label, onclick }, icon(name, size));

/** 방·공간 아이콘으로 고를 수 있는 그림 (저장되는 값은 이 이름) */
export const GLYPHS = ['chat', 'book', 'cap', 'ball', 'game', 'music', 'palette', 'leaf', 'rocket', 'sun', 'cup', 'heart', 'flask', 'bulb', 'bolt', 'star', 'globe', 'camera'];

// ---------- 토스트 ----------
let toastBox = null, toastT = 0;
export function toast(text, kind) {
  if (!toastBox) { toastBox = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(toastBox); }
  toastBox.textContent = text; toastBox.className = 'toast on' + (kind === 'err' ? ' err' : '');
  clearTimeout(toastT); toastT = setTimeout(() => toastBox.classList.remove('on'), kind === 'err' ? 4200 : 2600);
}

// ---------- 대화상자 / 시트 / 메뉴 ----------
const openLayers = [];
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openLayers.length) { e.stopPropagation(); openLayers[openLayers.length - 1].close(); } }, true);
function layer(el, onClose, { dismiss = true } = {}) {
  const prev = document.activeElement;
  const ov = h('div', { class: 'ov' }, el);
  const L = { el: ov, close() { const i = openLayers.indexOf(L); if (i >= 0) openLayers.splice(i, 1); ov.remove(); try { prev && prev.focus && prev.focus(); } catch (_) {} onClose && onClose(); } };
  if (dismiss) ov.addEventListener('mousedown', (e) => { if (e.target === ov) L.close(); });
  document.body.appendChild(ov); openLayers.push(L);
  return L;
}
/** 확인/입력 대화상자 → Promise<true|false> */
export function dialog(o) {
  return new Promise((resolve) => {
    const msg = h('div', { class: 'err-line', role: 'alert' });
    const ok = h('button', { type: 'button', class: 'btn ' + (o.danger ? 'danger' : 'pri'), text: o.ok || '확인' });
    const no = h('button', { type: 'button', class: 'btn', text: o.cancel || '취소' });
    const box = h('div', { class: 'dlg', role: 'dialog', 'aria-modal': 'true' }, h('h3', { text: o.title || '' }), o.text ? h('p', { class: 'muted', text: o.text }) : null, o.body || null, msg,
      h('div', { class: 'dlg-act' }, o.noCancel ? null : no, ok));
    let done = false;
    const L = layer(box, () => { if (!done) { done = true; resolve(false); } });
    no.addEventListener('click', () => L.close());
    ok.addEventListener('click', async () => {
      if (o.validate) { const why = o.validate(); if (why) { msg.textContent = why; return; } }
      done = true; L.close(); resolve(true);
    });
    const f = box.querySelector('input,textarea,select'); (f || ok).focus();
  });
}
export const confirmBox = (title, text, ok = '확인', danger = false) => dialog({ title, text, ok, danger });
export const alertBox = (title, text) => dialog({ title, text, ok: '확인', noCancel: true });
/** 아래에서 올라오는 시트(모바일) / 가운데 패널(PC) */
export function sheet(title, body, o = {}) {
  const head = h('div', { class: 'sheet-h' }, h('b', { text: title }), h('button', { type: 'button', class: 'ibtn', 'aria-label': '닫기', onclick: () => L.close() }, icon('x', 18)));
  const box = h('div', { class: 'sheet' + (o.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, head, h('div', { class: 'sheet-b' }, body));
  const L = layer(box, o.onClose);
  return L;
}
/** 점 세 개 메뉴 → items: [{label, icon, onclick, danger}] */
export function menu(anchor, items) {
  const list = h('div', { class: 'menu', role: 'menu' }, items.filter(Boolean).map((it) => it.node ? it.node(() => L.close()) : it.sep ? h('hr') : h('button', { type: 'button', class: 'menu-i' + (it.danger ? ' danger' : ''), role: 'menuitem', onclick: () => { L.close(); it.onclick && it.onclick(); } }, it.icon ? icon(it.icon, 16) : null, it.label)));
  const L = layer(list, null);
  L.el.classList.add('ov-menu');
  const r = anchor.getBoundingClientRect();
  list.style.visibility = 'hidden';
  requestAnimationFrame(() => {
    const w = list.offsetWidth, hh = list.offsetHeight;
    let x = Math.min(innerWidth - w - 8, Math.max(8, r.right - w)), y = r.bottom + 6;
    if (y + hh > innerHeight - 8) y = Math.max(8, r.top - hh - 6);
    list.style.left = x + 'px'; list.style.top = y + 'px'; list.style.visibility = '';
  });
  return L;
}

// ---------- 서식 ----------
const pad = (n) => String(n).padStart(2, '0');
export function fmtTime(ts, o = {}) {
  const d = new Date(ts); let hh = d.getHours();
  if (o.h24) return pad(hh) + ':' + pad(d.getMinutes());
  const ap = hh >= 12 ? '오후' : '오전'; hh = hh % 12 || 12; return ap + ' ' + hh + ':' + pad(d.getMinutes());
}
export function fmtDay(ts) {
  const d = new Date(ts), n = new Date(), w = '일월화수목금토'[d.getDay()];
  if (d.toDateString() === n.toDateString()) return '오늘';
  const y = new Date(n); y.setDate(n.getDate() - 1); if (d.toDateString() === y.toDateString()) return '어제';
  return (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + '년 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + w + '요일';
}
export function fmtAgo(ts) {
  if (!ts) return '';
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전';
  const d = new Date(ts), n = new Date();
  if (d.toDateString() === new Date(n.getTime() - 864e5).toDateString()) return '어제';
  return (d.getMonth() + 1) + '/' + d.getDate();
}
export const fmtDur = (sec) => { sec = Math.max(0, Math.floor(sec)); const m = Math.floor(sec / 60), s = sec % 60; const hr = Math.floor(m / 60); return (hr ? hr + ':' + pad(m % 60) : m) + ':' + pad(s); };
export const fmtSize = (n) => n < 1024 ? n + 'B' : n < 1048576 ? (n / 1024).toFixed(0) + 'KB' : (n / 1048576).toFixed(1) + 'MB';
export const num = (n) => Number(n || 0).toLocaleString('ko-KR');
export const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };

// ---------- 문자 ----------
export const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFC');
export function colorOf(seed) { let x = 0; const s = String(seed || ''); for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) >>> 0; return `hsl(${x % 360} 55% 52%)`; }
export function rid(n = 8) { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; const u = crypto.getRandomValues(new Uint8Array(n)); return Array.from(u, (b) => a[b % a.length]).join(''); }
/** 안전한 링크 변환: http(s) 주소만 <a> 로, @멘션 강조. 사용자 글은 항상 텍스트 노드로 넣어요. */
export function richText(text, myName) {
  const frag = document.createDocumentFragment();
  const re = /(https?:\/\/[^\s<>"']+)|(@[\w가-힣._-]{1,30})/g; let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
    if (m[1]) { let url = m[1], tail = ''; const t = /[.,!?)\]]+$/.exec(url); if (t) { tail = t[0]; url = url.slice(0, -tail.length); }
      frag.appendChild(h('a', { href: url, target: '_blank', rel: 'noopener noreferrer nofollow', text: url })); if (tail) frag.appendChild(document.createTextNode(tail)); }
    else frag.appendChild(h('span', { class: 'mention' + (myName && m[2].slice(1) === myName ? ' me' : ''), text: m[2] }));
    last = re.lastIndex;
  }
  if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
  return frag;
}
export function maskBad(text, words) {
  let t = text; for (const w of words || []) if (w && t.includes(w)) t = t.split(w).join('*'.repeat(Math.min(w.length, 3)));
  return t;
}
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 이미지 / 파일 ----------
export function readFile(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(file); }); }
/** 이미지를 가로세로 max 이내로 줄여 JPEG(또는 투명 PNG→WebP) 데이터 주소로 */
export async function shrinkImage(file, max = 1280, quality = 0.82, square = false) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('이미지를 열 수 없어요.')); i.src = url; });
    let w = img.naturalWidth, hh = img.naturalHeight, sx = 0, sy = 0, sw = w, sh = hh;
    if (square) { const s = Math.min(w, hh); sx = (w - s) / 2; sy = (hh - s) / 2; sw = sh = s; w = hh = Math.min(s, max); }
    else { const k = Math.min(1, max / Math.max(w, hh)); w = Math.round(w * k); hh = Math.round(hh * k); }
    const c = document.createElement('canvas'); c.width = w; c.height = hh;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, hh); g.drawImage(img, sx, sy, sw, sh, 0, 0, w, hh);
    return c.toDataURL('image/jpeg', quality);
  } finally { URL.revokeObjectURL(url); }
}

// ---------- 소리 ----------
let actx = null;
function ctx() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; } catch (_) { return null; } }
export function beep(freq = 880, ms = 120, vol = 0.08) {
  const c = ctx(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = freq; g.gain.value = vol;
  o.connect(g); g.connect(c.destination); o.start(); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + ms / 1000); o.stop(c.currentTime + ms / 1000 + 0.02);
}
export function ding() { beep(988, 90); setTimeout(() => beep(1319, 140), 90); }
/** 벨소리 반복 → stop() */
export function ringtone(kind = 'in') {
  let on = true, t = 0;
  const loop = () => { if (!on) return; if (kind === 'in') { beep(523, 220, 0.1); setTimeout(() => beep(659, 220, 0.1), 260); } else beep(440, 400, 0.05); t = setTimeout(loop, kind === 'in' ? 1600 : 2400); };
  loop(); return () => { on = false; clearTimeout(t); };
}

// ---------- 아바타 ----------
export function avatar(u, size = 36, o = {}) {
  const d = h('span', { class: 'avatar' + (o.cls ? ' ' + o.cls : ''), style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size / 2.3) + 'px' } });
  if (u && u.photo) { const i = h('img', { src: u.photo, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }); i.addEventListener('error', () => { i.remove(); d.textContent = ini(u); d.style.background = colorOf((u && (u.uid || u.name)) || ''); }); d.appendChild(i); }
  else { d.textContent = ini(u); d.style.background = colorOf((u && (u.uid || u.name)) || ''); }
  if (o.dot !== undefined) d.appendChild(h('i', { class: 'dot ' + (o.dot === true ? 'on' : (o.dot === 'on' || o.dot === 'away' || o.dot === 'dnd') ? o.dot : 'off'), title: o.dot === 'away' ? '자리 비움' : o.dot === 'dnd' ? '방해 금지' : '' }));
  if (o.star) d.appendChild(h('i', { class: 'starb', title: '멤버십' }, icon('star', 13)));
  return d;
}
const ini = (u) => ((u && u.name) || '?').trim().charAt(0).toUpperCase() || '?';
/** 방(공간·그룹·오픈채팅) 아이콘: 이모지 + 색 */
export function roomIcon(r, size = 40) {
  const g = r && r.icon, glyph = GLYPHS.includes(g) ? g : '';
  return h('span', { class: 'ricon', style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size / 2) + 'px', background: (r && r.color) || '#7C5CFC' } }, glyph ? icon(glyph, Math.round(size * 0.5)) : (g || ((r && r.name) || '#').charAt(0)));
}

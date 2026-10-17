// PAL Design - 공용 상수 / 도형 경로 / 기본 요소 팩토리
// DOM 렌더러(render.js)와 캔버스 내보내기(export.js)가 같은 경로 데이터를 쓰도록
// 도형은 전부 SVG path 문자열(d)로 만들어 둡니다. (캔버스는 new Path2D(d)로 그대로 그림)

export const ROOT = '/pal-canva';

export function uid(n = 8) {
  const a = new Uint8Array(n);
  (self.crypto || window.crypto).getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join('');
}

// ---------------------------------------------------------------- 글꼴
export const FONTS = [
  { name: 'Noto Sans KR', q: 'Noto+Sans+KR:wght@400;700;900', label: '노토 산스' },
  { name: 'Noto Serif KR', q: 'Noto+Serif+KR:wght@400;700;900', label: '노토 세리프' },
  { name: 'Black Han Sans', q: 'Black+Han+Sans', label: '블랙 한 산스' },
  { name: 'Do Hyeon', q: 'Do+Hyeon', label: '도현' },
  { name: 'Jua', q: 'Jua', label: '주아' },
  { name: 'Gowun Dodum', q: 'Gowun+Dodum', label: '고운 돋움' },
  { name: 'Gowun Batang', q: 'Gowun+Batang:wght@400;700', label: '고운 바탕' },
  { name: 'Nanum Myeongjo', q: 'Nanum+Myeongjo:wght@400;700;800', label: '나눔 명조' },
  { name: 'Nanum Pen Script', q: 'Nanum+Pen+Script', label: '나눔 손글씨 펜' },
  { name: 'Gaegu', q: 'Gaegu:wght@400;700', label: '개구' },
  { name: 'Inter', q: 'Inter:wght@400;700;900', label: 'Inter' },
  { name: 'Poppins', q: 'Poppins:wght@400;700;900', label: 'Poppins' },
  { name: 'Montserrat', q: 'Montserrat:wght@400;700;900', label: 'Montserrat' },
  { name: 'Playfair Display', q: 'Playfair+Display:wght@400;700;900', label: 'Playfair' },
  { name: 'Bebas Neue', q: 'Bebas+Neue', label: 'Bebas Neue' },
  { name: 'Lobster', q: 'Lobster', label: 'Lobster' },
  { name: 'Pacifico', q: 'Pacifico', label: 'Pacifico' },
  { name: 'Dancing Script', q: 'Dancing+Script:wght@400;700', label: 'Dancing Script' },
  { name: 'Roboto Mono', q: 'Roboto+Mono:wght@400;700', label: 'Roboto Mono' },
];

export const FONT_CSS_URL =
  'https://fonts.googleapis.com/css2?' + FONTS.map((f) => 'family=' + f.q).join('&') + '&display=swap';

export function ensureFontsCss() {
  if (document.getElementById('pc-fonts')) return;
  const l = document.createElement('link');
  l.id = 'pc-fonts';
  l.rel = 'stylesheet';
  l.href = FONT_CSS_URL;
  document.head.appendChild(l);
}

// ---------------------------------------------------------------- 크기 프리셋
export const PRESETS = [
  { id: 'ig-post', name: '인스타그램 게시물', w: 1080, h: 1080 },
  { id: 'ig-portrait', name: '인스타그램 세로형 (4:5)', w: 1080, h: 1350 },
  { id: 'ig-story', name: '스토리 · 릴스', w: 1080, h: 1920 },
  { id: 'yt-thumb', name: '유튜브 썸네일', w: 1280, h: 720 },
  { id: 'slide', name: '프레젠테이션 (16:9)', w: 1920, h: 1080 },
  { id: 'a4', name: 'A4 문서 · 포스터', w: 1240, h: 1754 },
  { id: 'card', name: '명함', w: 1050, h: 600 },
  { id: 'fb-cover', name: '페이스북 커버', w: 1640, h: 624 },
  { id: 'logo', name: '로고', w: 500, h: 500 },
];

export const PALETTE = [
  '#1f1b2e', '#ffffff', '#7b5cf0', '#a78bfa', '#ff6b8b', '#ff9f43',
  '#ffd166', '#2ed1a0', '#38bdf8', '#3b6cf6', '#8d8aa0', '#f3efff',
];

export const GRADIENTS = [
  ['#a78bfa', '#7b5cf0', 135],
  ['#ff9a9e', '#fad0c4', 135],
  ['#fbc2eb', '#a6c1ee', 135],
  ['#84fab0', '#8fd3f4', 135],
  ['#ffecd2', '#fcb69f', 135],
  ['#43e97b', '#38f9d7', 135],
  ['#667eea', '#764ba2', 135],
  ['#f093fb', '#f5576c', 135],
  ['#4facfe', '#00f2fe', 135],
  ['#232526', '#414345', 135],
  ['#1f1b2e', '#7b5cf0', 160],
  ['#fdfbfb', '#ebedee', 180],
];

// ---------------------------------------------------------------- 도형 목록
export const SHAPE_LIST = [
  { id: 'rect', name: '사각형' },
  { id: 'round', name: '둥근 사각형' },
  { id: 'ellipse', name: '원' },
  { id: 'triangle', name: '삼각형' },
  { id: 'diamond', name: '마름모' },
  { id: 'pentagon', name: '오각형' },
  { id: 'hexagon', name: '육각형' },
  { id: 'star', name: '별' },
  { id: 'heart', name: '하트' },
  { id: 'cross', name: '십자' },
  { id: 'bubble', name: '말풍선' },
  { id: 'ring', name: '링' },
];

export const SHAPE_TYPES = new Set(SHAPE_LIST.map((s) => s.id));

export const EMOJI_SETS = [
  { name: '표정', list: '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤪 😎 🤓 🥳 🥺 😭 😤 😡 🤯 😱 🤔 🫡 😴 🤗'.split(' ') },
  { name: '하트·기호', list: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💖 💗 💓 💞 💕 ✨ 💫 ⭐ 🌟 ⚡ 🔥 💥 💯 ✅ ❌ ❗ ❓ ➕ ➖ ➡️ ⬅️ ⬆️ ⬇️ 🔔'.split(' ') },
  { name: '동물·자연', list: '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦄 🐝 🦋 🐢 🐙 🐬 🌸 🌼 🌻 🌹 🌲 🍀 🌈 ☀️ 🌙 ☁️ ❄️ 🌊'.split(' ') },
  { name: '음식', list: '🍎 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥑 🍅 🥕 🌽 🍞 🧀 🍳 🥞 🍔 🍟 🍕 🌭 🍣 🍜 🍙 🍰 🧁 🍩 🍪 🍫 🍦 ☕ 🧋'.split(' ') },
  { name: '활동·사물', list: '🎉 🎊 🎈 🎁 🎂 🏆 🥇 🎯 🎮 🎧 🎤 🎸 📷 📱 💻 📚 ✏️ 📌 📎 💡 🔑 🔒 🚀 ✈️ 🚗 🏠 ⚽ 🏀 🎨 🧩 💎 👑'.split(' ') },
];

// ---------------------------------------------------------------- 기본 요소 만들기
export function newEl(type, props = {}) {
  const base = {
    id: 'e' + uid(8),
    type,
    x: 0,
    y: 0,
    w: 240,
    h: 240,
    rot: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    flip: false,
  };
  let d = {};
  if (SHAPE_TYPES.has(type)) {
    d = { fill: '#7b5cf0', stroke: '#1f1b2e', strokeW: 0, rr: type === 'round' ? 0.35 : 0, ring: type === 'ring' ? 0.3 : undefined };
    if (type === 'rect') d.rr = 0;
  } else if (type === 'line') {
    d = { w: 400, h: 24, stroke: '#1f1b2e', strokeW: 6, dash: 'solid', arrow: 'none' };
  } else if (type === 'text') {
    d = {
      w: 520, h: 120, text: '텍스트를 입력하세요', font: 'Noto Sans KR', size: 64, weight: 700,
      italic: false, underline: false, align: 'left', color: '#1f1b2e', lh: 1.25, ls: 0,
      stroke: '#ffffff', strokeW: 0,
    };
  } else if (type === 'image') {
    d = { img: '', fit: 'cover', rr: 0, filt: { b: 100, c: 100, s: 100, bl: 0, g: 0 } };
  } else if (type === 'media') {
    d = { kind: 'video', media: '', img: '', name: '', w: 640, h: 360, fit: 'cover', rr: 0.06 };
  }
  const el = Object.assign(base, d, props);
  Object.keys(el).forEach((k) => el[k] === undefined && delete el[k]);
  return el;
}

// ---------------------------------------------------------------- 도형 경로 (px 단위, 좌표는 inset 만큼 안쪽)
function polyD(pts, ox, oy, bw, bh) {
  // 점들을 박스(bw x bh)에 꽉 차게 정규화
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  pts.forEach(([x, y]) => {
    minx = Math.min(minx, x); maxx = Math.max(maxx, x);
    miny = Math.min(miny, y); maxy = Math.max(maxy, y);
  });
  const sx = bw / (maxx - minx || 1);
  const sy = bh / (maxy - miny || 1);
  return (
    pts
      .map(([x, y], i) => `${i ? 'L' : 'M'}${(ox + (x - minx) * sx).toFixed(2)} ${(oy + (y - miny) * sy).toFixed(2)}`)
      .join('') + 'Z'
  );
}

function regular(n, rot = -90, inner = 0) {
  const pts = [];
  const steps = inner ? n * 2 : n;
  for (let i = 0; i < steps; i++) {
    const r = inner && i % 2 ? inner : 1;
    const a = ((rot + (360 / steps) * i) * Math.PI) / 180;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

function roundRectD(ox, oy, bw, bh, r) {
  r = Math.max(0, Math.min(r, bw / 2, bh / 2));
  if (r < 0.01) return `M${ox} ${oy}H${ox + bw}V${oy + bh}H${ox}Z`;
  const x2 = ox + bw, y2 = oy + bh;
  return (
    `M${ox + r} ${oy}H${x2 - r}A${r} ${r} 0 0 1 ${x2} ${oy + r}V${y2 - r}A${r} ${r} 0 0 1 ${x2 - r} ${y2}` +
    `H${ox + r}A${r} ${r} 0 0 1 ${ox} ${y2 - r}V${oy + r}A${r} ${r} 0 0 1 ${ox + r} ${oy}Z`
  );
}

function ellipseD(ox, oy, bw, bh) {
  const rx = bw / 2, ry = bh / 2, cx = ox + rx, cy = oy + ry;
  return `M${ox} ${cy}A${rx} ${ry} 0 1 1 ${ox + bw} ${cy}A${rx} ${ry} 0 1 1 ${ox} ${cy}Z`;
}

/**
 * 요소의 기하 정보를 돌려줍니다.
 *  - 도형: { kind:'shape', d, evenodd }
 *  - 선:   { kind:'line', lineD, heads:[d...], dash:'a b'|'' , cap }
 */
export function geometry(el) {
  const w = Math.max(1, el.w), h = Math.max(1, el.h);
  if (el.type === 'line') {
    const sw = Math.max(1, el.strokeW || 1);
    const y = h / 2;
    const L = Math.max(sw * 3.2, 12);
    const heads = [];
    let x0 = 0, x1 = w;
    if (el.arrow === 'end' || el.arrow === 'both') {
      heads.push(`M${w} ${y}L${w - L} ${y - L * 0.55}L${w - L} ${y + L * 0.55}Z`);
      x1 = w - L * 0.8;
    }
    if (el.arrow === 'both') {
      heads.push(`M0 ${y}L${L} ${y - L * 0.55}L${L} ${y + L * 0.55}Z`);
      x0 = L * 0.8;
    }
    let dash = '';
    let cap = 'butt';
    if (el.dash === 'dashed') dash = `${sw * 3} ${sw * 2}`;
    if (el.dash === 'dotted') { dash = `0.01 ${sw * 2}`; cap = 'round'; }
    return { kind: 'line', lineD: `M${x0} ${y}L${x1} ${y}`, heads, dash, cap, sw };
  }
  const sw = el.strokeW || 0;
  const i = sw / 2;
  const ox = i, oy = i, bw = Math.max(1, w - sw), bh = Math.max(1, h - sw);
  const m = Math.min(bw, bh) / 2;
  const t = el.type;
  let d = '';
  let evenodd = false;
  if (t === 'rect' || t === 'round') d = roundRectD(ox, oy, bw, bh, (el.rr || 0) * m);
  else if (t === 'ellipse') d = ellipseD(ox, oy, bw, bh);
  else if (t === 'triangle') d = polyD([[0.5, 0], [1, 1], [0, 1]], ox, oy, bw, bh);
  else if (t === 'diamond') d = polyD([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], ox, oy, bw, bh);
  else if (t === 'pentagon') d = polyD(regular(5), ox, oy, bw, bh);
  else if (t === 'hexagon') d = polyD(regular(6, 0), ox, oy, bw, bh);
  else if (t === 'star') d = polyD(regular(5, -90, 0.42), ox, oy, bw, bh);
  else if (t === 'cross') {
    const a = 0.34, b = 0.66;
    d = polyD([[a, 0], [b, 0], [b, a], [1, a], [1, b], [b, b], [b, 1], [a, 1], [a, b], [0, b], [0, a], [a, a]], ox, oy, bw, bh);
  } else if (t === 'heart') {
    const X = (v) => (ox + (v / 100) * bw).toFixed(2);
    const Y = (v) => (oy + (v / 100) * bh).toFixed(2);
    d =
      `M${X(50)} ${Y(96)}C${X(8)} ${Y(64)} ${X(0)} ${Y(36)} ${X(18)} ${Y(16)}C${X(33)} ${Y(1)} ${X(50)} ${Y(10)} ${X(50)} ${Y(27)}` +
      `C${X(50)} ${Y(10)} ${X(67)} ${Y(1)} ${X(82)} ${Y(16)}C${X(100)} ${Y(36)} ${X(92)} ${Y(64)} ${X(50)} ${Y(96)}Z`;
  } else if (t === 'bubble') {
    const bodyH = bh * 0.8;
    const r = Math.min(bw, bodyH) * 0.22;
    const x2 = ox + bw, y2 = oy + bodyH;
    const tx = ox + bw * 0.22;
    d =
      `M${ox + r} ${oy}H${x2 - r}A${r} ${r} 0 0 1 ${x2} ${oy + r}V${y2 - r}A${r} ${r} 0 0 1 ${x2 - r} ${y2}` +
      `H${tx + bw * 0.16}L${tx} ${oy + bh}L${tx + bw * 0.03} ${y2}H${ox + r}A${r} ${r} 0 0 1 ${ox} ${y2 - r}V${oy + r}A${r} ${r} 0 0 1 ${ox + r} ${oy}Z`;
  } else if (t === 'ring') {
    const th = Math.min(0.48, Math.max(0.05, el.ring || 0.3));
    const dx = (bw / 2) * (1 - th * 2) , dy = (bh / 2) * (1 - th * 2);
    d = ellipseD(ox, oy, bw, bh) + ellipseD(ox + (bw - dx * 2) / 2, oy + (bh - dy * 2) / 2, dx * 2, dy * 2);
    evenodd = true;
  } else d = roundRectD(ox, oy, bw, bh, 0);
  return { kind: 'shape', d, evenodd };
}

// ---------------------------------------------------------------- 그라데이션 / 채우기
// CSS linear-gradient(angle) 와 같은 방향의 선분 계산 (SVG, 캔버스 공용)
export function gradLine(angle, w, h) {
  const a = (angle * Math.PI) / 180;
  const sx = Math.sin(a), sy = -Math.cos(a);
  const len = Math.abs(w * sx) + Math.abs(h * sy);
  const cx = w / 2, cy = h / 2;
  return { x1: cx - (sx * len) / 2, y1: cy - (sy * len) / 2, x2: cx + (sx * len) / 2, y2: cy + (sy * len) / 2 };
}

export function fillCss(o) {
  if (!o.fill || o.fill === 'none') return 'transparent';
  if (o.fill2) return `linear-gradient(${o.angle ?? 135}deg, ${o.fill}, ${o.fill2})`;
  return o.fill;
}

export function filterCss(f) {
  if (!f) return '';
  const p = [];
  if (f.b !== undefined && f.b !== 100) p.push(`brightness(${f.b}%)`);
  if (f.c !== undefined && f.c !== 100) p.push(`contrast(${f.c}%)`);
  if (f.s !== undefined && f.s !== 100) p.push(`saturate(${f.s}%)`);
  if (f.g) p.push(`grayscale(${f.g}%)`);
  if (f.bl) p.push(`blur(${f.bl}px)`);
  return p.join(' ');
}

export function shadowCss(sh) {
  if (!sh) return '';
  return `drop-shadow(${sh.x}px ${sh.y}px ${sh.blur}px ${sh.color})`;
}

export function fontSpec(el) {
  return `${el.italic ? 'italic ' : ''}${el.weight || 400} ${el.size}px "${el.font}", sans-serif`;
}

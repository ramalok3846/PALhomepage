// PAL Design - DOM 렌더러 (에디터 · 공유 보기 · 템플릿 미리보기 공용)

import { geometry, gradLine, fillCss, filterCss, shadowCss } from './shapes.js';

const SVGNS = 'http://www.w3.org/2000/svg';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------------------------------------------------------------- 페이지 배경
export function applyPageBg(node, page, assets) {
  const b = page.bg || { fill: '#ffffff' };
  const fill = b.fill || '#ffffff';
  node.style.backgroundColor = fill === 'none' ? 'transparent' : fill;
  const imgSrc = b.img && assets ? assets[b.img] : '';
  if (imgSrc) {
    node.style.backgroundImage = `url("${imgSrc}")`;
    node.style.backgroundSize = 'cover';
    node.style.backgroundPosition = 'center';
    node.style.backgroundRepeat = 'no-repeat';
  } else if (b.fill2) {
    node.style.backgroundImage = `linear-gradient(${b.angle ?? 135}deg, ${fill}, ${b.fill2})`;
    node.style.backgroundSize = '';
    node.style.backgroundPosition = '';
  } else {
    node.style.backgroundImage = 'none';
  }
}

// ---------------------------------------------------------------- 요소 노드
export function createElementNode(el) {
  const node = document.createElement('div');
  node.className = 'pc-el';
  node.dataset.id = el.id;
  const inner = document.createElement('div');
  inner.className = 'pc-inner';
  node.appendChild(inner);
  return node;
}

function sigOf(el, assetKey) {
  const o = [
    el.type, el.w, el.type === 'text' ? 0 : el.h, el.fill, el.fill2, el.angle, el.stroke, el.strokeW, el.rr, el.ring, el.dash, el.arrow,
    el.text, el.font, el.size, el.weight, el.italic, el.underline, el.align, el.color, el.lh, el.ls,
    el.img, assetKey, el.media, el.kind, el.name, el.fit, el.filt, el.shadow, el.flip,
  ];
  return JSON.stringify(o);
}

function buildShapeSvg(el) {
  const w = Math.max(1, el.w), h = Math.max(1, el.h);
  const g = geometry(el);
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('width', w);
  svg.setAttribute('height', h);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.style.display = 'block';
  svg.style.overflow = 'visible';
  if (g.kind === 'line') {
    const p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('d', g.lineD);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', el.stroke || '#000');
    p.setAttribute('stroke-width', g.sw);
    p.setAttribute('stroke-linecap', g.cap);
    if (g.dash) p.setAttribute('stroke-dasharray', g.dash);
    svg.appendChild(p);
    g.heads.forEach((d) => {
      const hd = document.createElementNS(SVGNS, 'path');
      hd.setAttribute('d', d);
      hd.setAttribute('fill', el.stroke || '#000');
      svg.appendChild(hd);
    });
    return svg;
  }
  let fill = el.fill && el.fill !== 'none' ? el.fill : 'none';
  if (fill !== 'none' && el.fill2) {
    const gid = 'g' + el.id;
    const defs = document.createElementNS(SVGNS, 'defs');
    const lg = document.createElementNS(SVGNS, 'linearGradient');
    const l = gradLine(el.angle ?? 135, w, h);
    lg.setAttribute('id', gid);
    lg.setAttribute('gradientUnits', 'userSpaceOnUse');
    lg.setAttribute('x1', l.x1); lg.setAttribute('y1', l.y1);
    lg.setAttribute('x2', l.x2); lg.setAttribute('y2', l.y2);
    [[0, el.fill], [1, el.fill2]].forEach(([o, c]) => {
      const s = document.createElementNS(SVGNS, 'stop');
      s.setAttribute('offset', o);
      s.setAttribute('stop-color', c);
      lg.appendChild(s);
    });
    defs.appendChild(lg);
    svg.appendChild(defs);
    fill = `url(#${gid})`;
  }
  const p = document.createElementNS(SVGNS, 'path');
  p.setAttribute('d', g.d);
  p.setAttribute('fill', fill);
  if (g.evenodd) p.setAttribute('fill-rule', 'evenodd');
  if (el.strokeW > 0) {
    p.setAttribute('stroke', el.stroke || '#000');
    p.setAttribute('stroke-width', el.strokeW);
    p.setAttribute('stroke-linejoin', 'round');
  }
  svg.appendChild(p);
  return svg;
}

function rebuildInner(node, el, assets) {
  const inner = node.firstChild;
  inner.innerHTML = '';
  inner.style.transform = el.flip && el.type !== 'text' ? 'scaleX(-1)' : '';
  inner.style.filter = shadowCss(el.shadow);
  if (el.type === 'text') {
    const t = document.createElement('div');
    t.className = 'pc-text';
    t.style.fontFamily = `"${el.font}", sans-serif`;
    t.style.fontSize = el.size + 'px';
    t.style.fontWeight = el.weight || 400;
    t.style.fontStyle = el.italic ? 'italic' : 'normal';
    t.style.textDecoration = el.underline ? 'underline' : 'none';
    t.style.textAlign = el.align || 'left';
    t.style.color = el.color || '#000';
    t.style.lineHeight = String(el.lh || 1.25);
    t.style.letterSpacing = (el.ls || 0) / 100 + 'em';
    if (el.strokeW > 0) {
      t.style.webkitTextStroke = `${el.strokeW}px ${el.stroke || '#fff'}`;
      t.style.paintOrder = 'stroke fill';
    }
    t.textContent = el.text || '';
    inner.appendChild(t);
  } else if (el.type === 'image') {
    const wrap = document.createElement('div');
    wrap.className = 'pc-imgwrap';
    const m = Math.min(el.w, el.h) / 2;
    wrap.style.borderRadius = (el.rr || 0) * m + 'px';
    const src = assets && el.img ? assets[el.img] : '';
    if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.draggable = false;
      img.alt = '';
      img.style.objectFit = el.fit === 'contain' ? 'contain' : 'cover';
      img.style.filter = filterCss(el.filt);
      wrap.appendChild(img);
    } else {
      wrap.classList.add('pc-imgmissing');
    }
    inner.appendChild(wrap);
  } else if (el.type === 'media') {
    inner.appendChild(buildMedia(el, assets, !!node.closest('.pc-static')));
  } else {
    inner.appendChild(buildShapeSvg(el));
  }
}

function buildMedia(el, assets, interactive) {
  const wrap = document.createElement('div');
  wrap.className = 'pc-media pc-media-' + (el.kind === 'audio' ? 'audio' : 'video');
  wrap.style.borderRadius = (el.rr || 0) * (Math.min(el.w, el.h) / 2) + 'px';
  const poster = el.img && assets ? assets[el.img] : '';
  const src = el.media && assets ? assets[el.media] : '';
  if (poster) {
    const img = document.createElement('img');
    img.src = poster;
    img.alt = '';
    img.draggable = false;
    img.style.objectFit = el.fit === 'contain' ? 'contain' : 'cover';
    wrap.appendChild(img);
  }
  const sz = Math.max(24, Math.min(el.w, el.h) * 0.22);
  if (el.kind === 'audio') {
    const note = document.createElement('div');
    note.className = 'pc-media-note';
    note.textContent = '♪';
    note.style.fontSize = Math.max(18, Math.min(el.w, el.h) * 0.36) + 'px';
    const nm = document.createElement('div');
    nm.className = 'pc-media-name';
    nm.textContent = el.name || '오디오';
    nm.style.fontSize = Math.max(11, Math.min(el.h * 0.12, 26)) + 'px';
    wrap.append(note, nm);
    if (interactive && src) {
      const a = document.createElement('audio');
      a.controls = true;
      a.src = src;
      a.className = 'pc-media-ctl';
      wrap.appendChild(a);
    }
    return wrap;
  }
  const play = document.createElement('div');
  play.className = 'pc-play';
  play.style.width = play.style.height = sz + 'px';
  play.style.fontSize = sz * 0.45 + 'px';
  play.textContent = '▶';
  wrap.appendChild(play);
  if (interactive && src) {
    play.classList.add('live');
    play.addEventListener('click', () => {
      const v = document.createElement('video');
      v.src = src;
      v.controls = true;
      v.autoplay = true;
      v.playsInline = true;
      v.style.objectFit = el.fit === 'contain' ? 'contain' : 'cover';
      wrap.innerHTML = '';
      wrap.appendChild(v);
    });
  }
  return wrap;
}

/**
 * 요소 노드를 요소 데이터에 맞춰 갱신. 텍스트는 높이를 다시 재서 el.h에 기록합니다.
 * 반환값: 텍스트 높이가 바뀌었으면 true
 */
export function syncElementNode(node, el, assets) {
  node.style.left = el.x + 'px';
  node.style.top = el.y + 'px';
  node.style.width = el.w + 'px';
  node.style.height = el.type === 'text' ? 'auto' : el.h + 'px';
  node.style.transform = el.rot ? `rotate(${el.rot}deg)` : '';
  node.style.opacity = el.opacity ?? 1;
  node.style.display = el.hidden ? 'none' : '';
  node.classList.toggle('is-locked', !!el.locked);
  const assetKey = el.img && assets && assets[el.img] ? el.img + ':' + assets[el.img].length : '';
  const sig = sigOf(el, assetKey);
  if (node._sig !== sig && !node.dataset.editing) {
    node._sig = sig;
    rebuildInner(node, el, assets);
  }
  if (el.type === 'text' && !el.hidden) {
    const hgt = Math.max(10, Math.ceil(node.offsetHeight));
    if (hgt > 10 && Math.abs(hgt - el.h) > 0.5) {
      el.h = hgt;
      return true;
    }
  }
  return false;
}

/** 페이지 하나를 읽기 전용 DOM으로 만듭니다 (공유 보기/템플릿 미리보기). */
export function buildStaticPage(doc, page) {
  const root = document.createElement('div');
  root.className = 'pc-page pc-static';
  root.style.width = doc.w + 'px';
  root.style.height = doc.h + 'px';
  applyPageBg(root, page, doc.assets);
  const layer = document.createElement('div');
  layer.className = 'pc-layer';
  root.appendChild(layer);
  page.els.forEach((el) => {
    const n = createElementNode(el);
    layer.appendChild(n);
  });
  // 노드가 DOM에 붙은 뒤에 sync를 해야 텍스트 높이를 잴 수 있으므로 호출자가 mount 후 finish를 부름
  root._finish = () => {
    Array.from(layer.children).forEach((n, i) => syncElementNode(n, page.els[i], doc.assets));
  };
  return root;
}

/** 지정한 너비에 맞게 축소된 미리보기 박스를 만들어 반환 */
export function buildPreview(doc, page, targetW) {
  const scale = targetW / doc.w;
  const box = document.createElement('div');
  box.className = 'pc-preview';
  box.style.width = targetW + 'px';
  box.style.height = doc.h * scale + 'px';
  const pg = buildStaticPage(doc, page);
  pg.style.transformOrigin = '0 0';
  pg.style.transform = `scale(${scale})`;
  box.appendChild(pg);
  // 부모에 붙은 뒤 실행되도록 다음 프레임에
  requestAnimationFrame(() => pg._finish && pg._finish());
  return box;
}
